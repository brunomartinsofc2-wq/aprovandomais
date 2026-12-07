-- 1) Seguidores
CREATE TABLE public.follows (
  follower_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  followee_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  status text NOT NULL DEFAULT 'accepted' CHECK (status IN ('pending', 'accepted')),
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (follower_id, followee_id),
  CONSTRAINT follows_no_self CHECK (follower_id <> followee_id)
);
CREATE INDEX follows_followee_idx ON public.follows (followee_id);

-- 2) Bloqueios
CREATE TABLE public.blocks (
  blocker_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  blocked_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (blocker_id, blocked_id),
  CONSTRAINT blocks_no_self CHECK (blocker_id <> blocked_id)
);
CREATE INDEX blocks_blocked_idx ON public.blocks (blocked_id);

-- 3) Mensagens
CREATE TABLE public.messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  sender_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  recipient_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  body text NOT NULL CHECK (char_length(btrim(body)) BETWEEN 1 AND 2000),
  created_at timestamptz NOT NULL DEFAULT now(),
  read_at timestamptz,
  CONSTRAINT messages_no_self CHECK (sender_id <> recipient_id)
);
CREATE INDEX messages_sender_idx ON public.messages (sender_id, created_at DESC);
CREATE INDEX messages_recipient_idx ON public.messages (recipient_id, created_at DESC);
CREATE INDEX messages_unread_idx ON public.messages (recipient_id) WHERE read_at IS NULL;

-- 4) Permissões e RLS
GRANT SELECT, INSERT, UPDATE, DELETE ON public.follows TO authenticated;
GRANT SELECT, INSERT, DELETE ON public.blocks TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.messages TO authenticated;
GRANT ALL ON public.follows, public.blocks, public.messages TO service_role;

ALTER TABLE public.follows ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.blocks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.messages ENABLE ROW LEVEL SECURITY;

-- 5) Funções auxiliares
CREATE OR REPLACE FUNCTION public.is_blocked_between(a uuid, b uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.blocks
    WHERE (blocker_id = a AND blocked_id = b) OR (blocker_id = b AND blocked_id = a)
  );
$$;

CREATE OR REPLACE FUNCTION public.is_mutual_follow(a uuid, b uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.follows WHERE follower_id = a AND followee_id = b AND status = 'accepted')
     AND EXISTS (SELECT 1 FROM public.follows WHERE follower_id = b AND followee_id = a AND status = 'accepted');
$$;

CREATE OR REPLACE FUNCTION public.can_message(a uuid, b uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT a <> b AND public.is_mutual_follow(a, b) AND NOT public.is_blocked_between(a, b);
$$;

-- 6) Triggers
CREATE OR REPLACE FUNCTION public.follows_before_insert()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_privacy text;
BEGIN
  SELECT coalesce(privacy ->> 'profile', 'public') INTO v_privacy
  FROM public.profiles WHERE id = NEW.followee_id;
  IF v_privacy IS NULL THEN
    RAISE EXCEPTION 'Perfil não encontrado.';
  END IF;
  IF v_privacy = 'private' THEN
    RAISE EXCEPTION 'Este perfil não aceita seguidores.';
  END IF;
  IF public.is_blocked_between(NEW.follower_id, NEW.followee_id) THEN
    RAISE EXCEPTION 'Não é possível seguir este perfil.';
  END IF;
  NEW.status := CASE WHEN v_privacy = 'followers' THEN 'pending' ELSE 'accepted' END;
  RETURN NEW;
END;
$$;
CREATE TRIGGER trg_follows_before_insert BEFORE INSERT ON public.follows
  FOR EACH ROW EXECUTE FUNCTION public.follows_before_insert();

CREATE OR REPLACE FUNCTION public.follows_before_update()
RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  IF NEW.follower_id <> OLD.follower_id OR NEW.followee_id <> OLD.followee_id
     OR NEW.created_at <> OLD.created_at THEN
    RAISE EXCEPTION 'Alteração não permitida.';
  END IF;
  IF OLD.status = 'accepted' AND NEW.status <> 'accepted' THEN
    RAISE EXCEPTION 'Alteração não permitida.';
  END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER trg_follows_before_update BEFORE UPDATE ON public.follows
  FOR EACH ROW EXECUTE FUNCTION public.follows_before_update();

CREATE OR REPLACE FUNCTION public.blocks_after_insert()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  DELETE FROM public.follows
  WHERE (follower_id = NEW.blocker_id AND followee_id = NEW.blocked_id)
     OR (follower_id = NEW.blocked_id AND followee_id = NEW.blocker_id);
  RETURN NEW;
END;
$$;
CREATE TRIGGER trg_blocks_after_insert AFTER INSERT ON public.blocks
  FOR EACH ROW EXECUTE FUNCTION public.blocks_after_insert();

CREATE OR REPLACE FUNCTION public.messages_before_insert()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF (SELECT count(*) FROM public.messages
      WHERE sender_id = NEW.sender_id AND created_at > now() - interval '1 minute') >= 20 THEN
    RAISE EXCEPTION 'Limite de mensagens por minuto atingido.';
  END IF;
  NEW.read_at := NULL;
  RETURN NEW;
END;
$$;
CREATE TRIGGER trg_messages_before_insert BEFORE INSERT ON public.messages
  FOR EACH ROW EXECUTE FUNCTION public.messages_before_insert();

CREATE OR REPLACE FUNCTION public.messages_before_update()
RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  IF NEW.id <> OLD.id OR NEW.sender_id <> OLD.sender_id OR NEW.recipient_id <> OLD.recipient_id
     OR NEW.body <> OLD.body OR NEW.created_at <> OLD.created_at THEN
    RAISE EXCEPTION 'Alteração não permitida.';
  END IF;
  IF OLD.read_at IS NOT NULL AND NEW.read_at IS DISTINCT FROM OLD.read_at THEN
    RAISE EXCEPTION 'Alteração não permitida.';
  END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER trg_messages_before_update BEFORE UPDATE ON public.messages
  FOR EACH ROW EXECUTE FUNCTION public.messages_before_update();

-- 7) Políticas RLS
CREATE POLICY "follows: ver os meus vínculos" ON public.follows FOR SELECT TO authenticated
  USING ((SELECT auth.uid()) IN (follower_id, followee_id));
CREATE POLICY "follows: seguir como eu mesmo" ON public.follows FOR INSERT TO authenticated
  WITH CHECK (follower_id = (SELECT auth.uid()));
CREATE POLICY "follows: aprovar pedido recebido" ON public.follows FOR UPDATE TO authenticated
  USING (followee_id = (SELECT auth.uid())) WITH CHECK (followee_id = (SELECT auth.uid()));
CREATE POLICY "follows: desfazer ou recusar" ON public.follows FOR DELETE TO authenticated
  USING ((SELECT auth.uid()) IN (follower_id, followee_id));

CREATE POLICY "blocks: ver os meus bloqueios" ON public.blocks FOR SELECT TO authenticated
  USING (blocker_id = (SELECT auth.uid()));
CREATE POLICY "blocks: bloquear como eu mesmo" ON public.blocks FOR INSERT TO authenticated
  WITH CHECK (blocker_id = (SELECT auth.uid()));
CREATE POLICY "blocks: desbloquear" ON public.blocks FOR DELETE TO authenticated
  USING (blocker_id = (SELECT auth.uid()));

CREATE POLICY "messages: ler as minhas" ON public.messages FOR SELECT TO authenticated
  USING ((SELECT auth.uid()) IN (sender_id, recipient_id));
CREATE POLICY "messages: enviar só para contato mútuo" ON public.messages FOR INSERT TO authenticated
  WITH CHECK (sender_id = (SELECT auth.uid()) AND public.can_message(sender_id, recipient_id));
CREATE POLICY "messages: marcar como lida" ON public.messages FOR UPDATE TO authenticated
  USING (recipient_id = (SELECT auth.uid())) WITH CHECK (recipient_id = (SELECT auth.uid()));
CREATE POLICY "messages: apagar as que enviei" ON public.messages FOR DELETE TO authenticated
  USING (sender_id = (SELECT auth.uid()));

-- 8) Busca de perfis e cartões
CREATE OR REPLACE FUNCTION public.search_profiles(q text)
RETURNS TABLE (id uuid, name text, username text, avatar text, i_follow text, follows_me text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  WITH s AS (SELECT lower(ltrim(btrim(q), '@')) AS term)
  SELECT p.id, p.name, p.username, p.avatar,
    (SELECT f.status FROM public.follows f WHERE f.follower_id = auth.uid() AND f.followee_id = p.id),
    (SELECT f.status FROM public.follows f WHERE f.follower_id = p.id AND f.followee_id = auth.uid())
  FROM public.profiles p, s
  WHERE auth.uid() IS NOT NULL
    AND char_length(s.term) >= 2
    AND p.id <> auth.uid()
    AND coalesce(p.privacy ->> 'profile', 'public') <> 'private'
    AND NOT public.is_blocked_between(auth.uid(), p.id)
    AND (strpos(lower(p.username), s.term) = 1 OR strpos(lower(p.name), s.term) > 0)
  ORDER BY p.username
  LIMIT 20;
$$;

CREATE OR REPLACE FUNCTION public.profile_cards(ids uuid[])
RETURNS TABLE (id uuid, name text, username text, avatar text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT p.id, p.name, p.username, p.avatar
  FROM public.profiles p
  WHERE auth.uid() IS NOT NULL
    AND p.id = ANY (ids)
    AND cardinality(ids) <= 200
    AND (
      p.id = auth.uid()
      OR coalesce(p.privacy ->> 'profile', 'public') <> 'private'
      OR EXISTS (SELECT 1 FROM public.follows f
                 WHERE (f.follower_id = auth.uid() AND f.followee_id = p.id)
                    OR (f.followee_id = auth.uid() AND f.follower_id = p.id))
      OR EXISTS (SELECT 1 FROM public.messages m
                 WHERE (m.sender_id = auth.uid() AND m.recipient_id = p.id)
                    OR (m.recipient_id = auth.uid() AND m.sender_id = p.id))
    );
$$;

REVOKE EXECUTE ON FUNCTION public.is_blocked_between(uuid, uuid), public.is_mutual_follow(uuid, uuid),
  public.can_message(uuid, uuid), public.search_profiles(text), public.profile_cards(uuid[])
  FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_blocked_between(uuid, uuid), public.is_mutual_follow(uuid, uuid),
  public.can_message(uuid, uuid), public.search_profiles(text), public.profile_cards(uuid[])
  TO authenticated, service_role;

-- 9) Tempo real
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime'
      AND schemaname = 'public'
      AND tablename = 'messages'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.messages;
  END IF;
END $$;
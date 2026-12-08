CREATE TABLE public.account_data (
 user_id uuid PRIMARY KEY REFERENCES public.profiles(id) ON DELETE CASCADE,
 payload jsonb NOT NULL DEFAULT '{}'::jsonb,
 revision integer NOT NULL DEFAULT 1,
 updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.account_data TO authenticated;
GRANT ALL ON public.account_data TO service_role;
ALTER TABLE public.account_data ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Own private account data" ON public.account_data FOR ALL TO authenticated USING (user_id = (SELECT auth.uid())) WITH CHECK (user_id = (SELECT auth.uid()));
CREATE FUNCTION public.save_account_data(p_payload jsonb, p_revision integer) RETURNS integer LANGUAGE plpgsql SECURITY INVOKER SET search_path = public AS $$
DECLARE next_revision integer;
BEGIN
 IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Authentication required'; END IF;
 IF p_revision = 0 THEN
  INSERT INTO public.account_data(user_id,payload) VALUES(auth.uid(),p_payload) ON CONFLICT DO NOTHING RETURNING revision INTO next_revision;
 ELSE
  UPDATE public.account_data SET payload=p_payload, revision=revision+1,updated_at=now() WHERE user_id=auth.uid() AND revision=p_revision RETURNING revision INTO next_revision;
 END IF;
 IF next_revision IS NULL THEN RAISE EXCEPTION 'Data conflict' USING ERRCODE='40001'; END IF;
 RETURN next_revision;
END;
$$;
REVOKE ALL ON FUNCTION public.save_account_data(jsonb,integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.save_account_data(jsonb,integer) TO authenticated;
CREATE POLICY "Own private photos read" ON storage.objects FOR SELECT TO authenticated USING(bucket_id='aprova-private' AND (storage.foldername(name))[1]=(SELECT auth.uid())::text);
CREATE POLICY "Own private photos insert" ON storage.objects FOR INSERT TO authenticated WITH CHECK(bucket_id='aprova-private' AND (storage.foldername(name))[1]=(SELECT auth.uid())::text);
CREATE POLICY "Own private photos delete" ON storage.objects FOR DELETE TO authenticated USING(bucket_id='aprova-private' AND (storage.foldername(name))[1]=(SELECT auth.uid())::text);
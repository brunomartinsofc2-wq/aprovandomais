CREATE TABLE public.profiles (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  name text NOT NULL DEFAULT '',
  username text NOT NULL UNIQUE,
  bio text NOT NULL DEFAULT '',
  avatar text NOT NULL DEFAULT '',
  favorites text[] NOT NULL DEFAULT '{}'::text[],
  goals jsonb NOT NULL DEFAULT '{"dailyMin":120,"weeklyMin":720}'::jsonb,
  enem_date text,
  enem_name text NOT NULL DEFAULT 'ENEM',
  privacy jsonb NOT NULL DEFAULT '{"profile":"public","showStats":true,"showFollowLists":true,"defaultVisibility":"private"}'::jsonb,
  settings jsonb NOT NULL DEFAULT '{"theme":"system","notif":{"social":true,"answers":true,"system":true}}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.profiles TO authenticated;
GRANT ALL ON public.profiles TO service_role;

ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can read own profile"
  ON public.profiles FOR SELECT TO authenticated
  USING ((select auth.uid()) = id);

CREATE POLICY "Users can insert own profile"
  ON public.profiles FOR INSERT TO authenticated
  WITH CHECK ((select auth.uid()) = id);

CREATE POLICY "Users can update own profile"
  ON public.profiles FOR UPDATE TO authenticated
  USING ((select auth.uid()) = id)
  WITH CHECK ((select auth.uid()) = id);

CREATE POLICY "Users can delete own profile"
  ON public.profiles FOR DELETE TO authenticated
  USING ((select auth.uid()) = id);

CREATE OR REPLACE FUNCTION public.touch_profiles_updated_at()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  NEW.updated_at := now();
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_profiles_updated_at
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW
  EXECUTE FUNCTION public.touch_profiles_updated_at();

CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  raw_name text;
  raw_username text;
  base_username text;
  final_username text;
  suffix text;
BEGIN
  raw_name := coalesce(
    nullif(trim(NEW.raw_user_meta_data ->> 'name'), ''),
    nullif(trim(NEW.raw_user_meta_data ->> 'full_name'), ''),
    nullif(split_part(coalesce(NEW.email, ''), '@', 1), ''),
    'Estudante'
  );

  raw_username := coalesce(
    nullif(trim(NEW.raw_user_meta_data ->> 'username'), ''),
    nullif(split_part(coalesce(NEW.email, ''), '@', 1), ''),
    'estudante'
  );

  base_username := regexp_replace(lower(raw_username), '[^a-z0-9._]', '', 'g');
  base_username := left(base_username, 20);
  IF length(base_username) < 3 THEN
    base_username := 'est' || substr(replace(NEW.id::text, '-', ''), 1, 6);
  END IF;

  final_username := base_username;
  IF EXISTS (SELECT 1 FROM public.profiles WHERE username = final_username) THEN
    suffix := substr(replace(NEW.id::text, '-', ''), 1, 5);
    final_username := left(base_username, 14) || '_' || suffix;
  END IF;

  INSERT INTO public.profiles (id, name, username, avatar)
  VALUES (
    NEW.id,
    left(raw_name, 50),
    final_username,
    coalesce(NEW.raw_user_meta_data ->> 'avatar_url', '')
  )
  ON CONFLICT (id) DO NOTHING;

  RETURN NEW;
END;
$$;

CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_new_user();
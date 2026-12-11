CREATE OR REPLACE FUNCTION public.save_account_data(p_payload jsonb, p_revision integer) RETURNS integer LANGUAGE plpgsql SECURITY INVOKER SET search_path = public AS $$
DECLARE next_revision integer; profile_data jsonb;
BEGIN
 IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Authentication required'; END IF;
 IF p_revision = 0 THEN
  INSERT INTO public.account_data(user_id,payload) VALUES(auth.uid(),p_payload) ON CONFLICT DO NOTHING RETURNING revision INTO next_revision;
 ELSE
  UPDATE public.account_data SET payload=p_payload, revision=revision+1,updated_at=now() WHERE user_id=auth.uid() AND revision=p_revision RETURNING revision INTO next_revision;
 END IF;
 IF next_revision IS NULL THEN RAISE EXCEPTION 'Data conflict' USING ERRCODE='40001'; END IF;
 profile_data := p_payload->'db'->'users'->0;
 IF profile_data->>'id' IS DISTINCT FROM auth.uid()::text THEN RAISE EXCEPTION 'Invalid owner'; END IF;
 UPDATE public.profiles SET name=profile_data->>'name',username=profile_data->>'username',bio=profile_data->>'bio',avatar=profile_data->>'avatar',favorites=ARRAY(SELECT jsonb_array_elements_text(profile_data->'favorites')),goals=profile_data->'goals',enem_date=profile_data->>'enemDate',enem_name=profile_data->>'enemName',privacy=profile_data->'privacy',settings=profile_data->'settings' WHERE id=auth.uid();
 RETURN next_revision;
END;
$$;
REVOKE ALL ON FUNCTION public.save_account_data(jsonb,integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.save_account_data(jsonb,integer) TO authenticated;
-- What Supabase already gives you. Only for running outside Supabase.
create role anon nologin; create role authenticated nologin; create role service_role nologin bypassrls;
create schema auth;
create function auth.jwt() returns jsonb language sql stable as $$ select nullif(current_setting('request.jwt.claims', true), '')::jsonb $$;
create function auth.uid() returns uuid language sql stable as $$ select (auth.jwt() ->> 'sub')::uuid $$;
grant usage on schema auth, public to anon, authenticated, service_role;
alter default privileges in schema public grant all on tables to anon, authenticated, service_role;     -- Supabase does this too
alter default privileges in schema public grant all on functions to anon, authenticated, service_role;
-- People reach Supabase through a login that can't turn into the owner. Here the session is the owner's, so the ways back are closed by hand.
revoke execute on function set_config(text, text, boolean) from public;
revoke usage on language plpgsql from public; -- no DO blocks; the triggers keep working

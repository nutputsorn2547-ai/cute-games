-- Minimal stand-in for what Supabase provides (auth.users, auth.uid(), the authenticated role). Test only.
create schema auth;
create table auth.users (id uuid primary key);
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
create role authenticated nologin;
create role anon nologin;
grant usage on schema public, auth to authenticated;
grant select on all tables in schema public to authenticated;
alter default privileges in schema public grant select, update on tables to authenticated;

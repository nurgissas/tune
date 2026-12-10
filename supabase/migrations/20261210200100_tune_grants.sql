-- Edge Functions use service_role; grant explicitly (public schema default privileges are revoked on this project)
grant usage on schema public to service_role;
grant select, insert, update, delete on public.questions to service_role;
grant select, insert, update, delete on public.profiles to service_role;

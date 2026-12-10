-- Tune: store up-front quiz context (uses, level, project, role, language)
alter table public.profiles add column if not exists context jsonb;

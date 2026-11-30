-- Enlaces del proyecto: repositorio de GitHub y web en producción.
-- Ejecutar en Supabase → SQL Editor. Idempotente.

alter table public.projects add column if not exists repo_url text not null default '';
alter table public.projects add column if not exists prod_url text not null default '';

do $$ begin
  alter table public.projects add constraint projects_links_check check (
    (repo_url = '' or (repo_url ~* '^https?://' and char_length(repo_url) <= 500))
    and (prod_url = '' or (prod_url ~* '^https?://' and char_length(prod_url) <= 500))
  );
exception when duplicate_object then null; end $$;

notify pgrst, 'reload schema';

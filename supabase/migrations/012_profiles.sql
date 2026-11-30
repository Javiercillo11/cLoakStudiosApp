-- Perfil del usuario: foto, firma y token de GitHub (de momento sin uso).
-- Foto y firma se guardan en el bucket "attachments" en {uid}/profile/...
-- Ejecutar en Supabase → SQL Editor. Idempotente.

create table if not exists public.profiles (
  user_id uuid primary key default auth.uid() references auth.users on delete cascade,
  avatar_path text,
  signature_path text,
  github_token text not null default '' check (char_length(github_token) <= 255),
  updated_at timestamptz not null default now()
);

drop trigger if exists profiles_touch on public.profiles;
create trigger profiles_touch before update on public.profiles
for each row execute function public.touch_updated_at();

alter table public.profiles enable row level security;

drop policy if exists "owner_all" on public.profiles;
create policy "owner_all" on public.profiles for all to authenticated
  using (user_id = auth.uid())
  with check (
    user_id = auth.uid()
    and (avatar_path is null or avatar_path like auth.uid()::text || '/profile/%')
    and (signature_path is null or signature_path like auth.uid()::text || '/profile/%')
  );

grant select, insert, update, delete on public.profiles to authenticated;
revoke all on public.profiles from anon;

-- Storage: permitir subir a {uid}/profile/ además de proyectos y secciones
drop policy if exists "attachments_insert_own" on storage.objects;
create policy "attachments_insert_own" on storage.objects for insert to authenticated
  with check (
    bucket_id = 'attachments'
    and (storage.foldername(name))[1] = auth.uid()::text
    and (
      ((storage.foldername(name))[2] = 'projects' and exists (
        select 1 from public.projects p
        where p.id::text = (storage.foldername(name))[3] and p.user_id = auth.uid()))
      or
      ((storage.foldername(name))[2] = 'sections' and exists (
        select 1 from public.doc_sections d
        where d.id::text = (storage.foldername(name))[3] and d.user_id = auth.uid()))
      or
      (storage.foldername(name))[2] = 'profile'
    )
  );

notify pgrst, 'reload schema';

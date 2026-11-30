-- Carpetas (un nivel) dentro de las secciones de Documentación.
-- Mover un fichero solo cambia attachments.folder_id: su ruta en Storage no cambia.
-- Ejecutar en Supabase → SQL Editor. Idempotente.

create table if not exists public.doc_folders (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  section_id uuid not null references public.doc_sections on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 80),
  position integer not null default 0,
  created_at timestamptz not null default now()
);

create index if not exists doc_folders_section_id_idx on public.doc_folders (section_id);

alter table public.doc_folders enable row level security;

drop policy if exists "owner_all" on public.doc_folders;
create policy "owner_all" on public.doc_folders for all to authenticated
  using (user_id = auth.uid())
  with check (
    user_id = auth.uid()
    and exists (select 1 from public.doc_sections d where d.id = section_id and d.user_id = auth.uid())
  );

grant select, insert, update, delete on public.doc_folders to authenticated;
revoke all on public.doc_folders from anon;

-- Al borrar una carpeta, sus ficheros vuelven a la raíz de la sección
alter table public.attachments
  add column if not exists folder_id uuid references public.doc_folders on delete set null;
create index if not exists attachments_folder_id_idx on public.attachments (folder_id);

-- La carpeta debe ser de la misma sección que el fichero
create or replace function public.attachment_folder_matches() returns trigger
language plpgsql as $$
begin
  if new.folder_id is not null and not exists (
    select 1 from public.doc_folders f where f.id = new.folder_id and f.section_id = new.section_id
  ) then
    raise exception 'La carpeta no pertenece a la sección del fichero';
  end if;
  return new;
end $$;

drop trigger if exists attachments_folder_check on public.attachments;
create trigger attachments_folder_check before insert or update of folder_id, section_id on public.attachments
for each row execute function public.attachment_folder_matches();

notify pgrst, 'reload schema';

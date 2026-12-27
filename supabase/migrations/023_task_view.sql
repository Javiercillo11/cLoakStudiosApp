-- Vista de tarea del Kanban: objetivos que se marcan al cumplirse y notas de seguimiento.
-- Ejecutar en Supabase → SQL Editor después de 022_kanban.sql y ANTES de publicar la app. Idempotente.

-- Lista de { id, text, done }
alter table public.notes
  add column if not exists objectives jsonb not null default '[]'::jsonb check (jsonb_typeof(objectives) = 'array');

create table if not exists public.task_notes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  task_id uuid not null references public.notes on delete cascade,
  content text not null check (btrim(content) <> ''),
  created_at timestamptz not null default now()
);

create index if not exists task_notes_task_id_idx on public.task_notes (task_id, created_at desc);

alter table public.task_notes enable row level security;

-- Solo se pueden añadir notas a tareas propias
drop policy if exists "owner_all" on public.task_notes;
create policy "owner_all" on public.task_notes for all to authenticated
  using (user_id = auth.uid())
  with check (
    user_id = auth.uid()
    and exists (select 1 from public.notes n where n.id = task_id and n.user_id = auth.uid())
  );

grant select, insert, update, delete on public.task_notes to authenticated;
revoke all on public.task_notes from anon;

notify pgrst, 'reload schema';

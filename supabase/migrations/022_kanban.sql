-- Tablero Kanban: las notas pasan a ser tarjetas (tareas) con título, prioridad, fecha fin y columna.
-- Las notas existentes se conservan y aparecen en «Sin columna» hasta que se muevan.
-- Ejecutar en Supabase → SQL Editor ANTES de publicar la versión de la app que lo usa. Idempotente.

create table if not exists public.kanban_columns (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 60),
  position int not null default 0,
  created_at timestamptz not null default now()
);

alter table public.kanban_columns enable row level security;

drop policy if exists "owner_all" on public.kanban_columns;
create policy "owner_all" on public.kanban_columns for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

grant select, insert, update, delete on public.kanban_columns to authenticated;
revoke all on public.kanban_columns from anon;

-- Al borrar una columna, sus tareas quedan sin columna (no se borran).
-- position 0 = recién creada: sale la primera hasta que se ordena la columna (1, 2, 3…).
alter table public.notes
  add column if not exists title text not null default '' check (char_length(title) <= 200),
  add column if not exists priority text not null default 'media' check (priority in ('baja', 'media', 'alta', 'urgente')),
  add column if not exists due_date date,
  add column if not exists column_id uuid references public.kanban_columns on delete set null,
  add column if not exists position int not null default 0;

create index if not exists notes_column_id_idx on public.notes (column_id);

/** Coloca las tareas `ids`, en ese orden, en una columna (null = sin columna). RLS limita a las propias. */
create or replace function public.kanban_place_tasks(ids uuid[], target uuid) returns void
language sql security invoker set search_path = '' as $$
  update public.notes n
  set column_id = target, position = o.ord
  from unnest(ids) with ordinality as o(id, ord)
  where n.id = o.id;
$$;

/** Ordena las columnas del tablero según `ids`. */
create or replace function public.kanban_order_columns(ids uuid[]) returns void
language sql security invoker set search_path = '' as $$
  update public.kanban_columns c
  set position = o.ord
  from unnest(ids) with ordinality as o(id, ord)
  where c.id = o.id;
$$;

revoke all on function public.kanban_place_tasks(uuid[], uuid), public.kanban_order_columns(uuid[]) from public, anon;
grant execute on function public.kanban_place_tasks(uuid[], uuid), public.kanban_order_columns(uuid[]) to authenticated;

notify pgrst, 'reload schema';

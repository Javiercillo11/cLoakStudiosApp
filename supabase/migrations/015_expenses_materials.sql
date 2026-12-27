-- Gastos del estudio y material adicional (QR, NFC, tarjetas…) con su cantidad en cada proyecto.
-- Ejecutar en Supabase → SQL Editor ANTES de publicar la versión de la app que lo usa. Idempotente.

create table if not exists public.expenses (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 200),
  store text not null default '' check (char_length(store) <= 200),
  quantity numeric(10,2) not null default 1 check (quantity > 0),
  /** Precio total pagado en euros (no se multiplica por quantity, pese al nombre) */
  unit_price numeric(10,2) not null check (unit_price >= 0),
  /** Día del gasto: la app pone el de hoy al registrarlo */
  spent_on date not null default ((now() at time zone 'Europe/Madrid')::date),
  created_at timestamptz not null default now()
);

create index if not exists expenses_user_spent_idx on public.expenses (user_id, spent_on desc);

create table if not exists public.materials (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 120),
  description text not null default '',
  icon text not null default 'other',
  created_at timestamptz not null default now()
);

create table if not exists public.project_materials (
  project_id uuid not null references public.projects on delete cascade,
  material_id uuid not null references public.materials on delete cascade,
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  quantity int not null default 1 check (quantity between 1 and 99999),
  primary key (project_id, material_id)
);

create index if not exists project_materials_material_id_idx on public.project_materials (material_id);

alter table public.expenses enable row level security;
alter table public.materials enable row level security;
alter table public.project_materials enable row level security;

drop policy if exists "owner_all" on public.expenses;
create policy "owner_all" on public.expenses for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

drop policy if exists "owner_all" on public.materials;
create policy "owner_all" on public.materials for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

-- Solo se pueden enlazar proyectos y materiales propios
drop policy if exists "owner_all" on public.project_materials;
create policy "owner_all" on public.project_materials for all to authenticated
  using (user_id = auth.uid())
  with check (
    user_id = auth.uid()
    and exists (select 1 from public.projects p where p.id = project_id and p.user_id = auth.uid())
    and exists (select 1 from public.materials m where m.id = material_id and m.user_id = auth.uid())
  );

grant select, insert, update, delete on public.expenses, public.materials, public.project_materials to authenticated;
revoke all on public.expenses, public.materials, public.project_materials from anon;

notify pgrst, 'reload schema';

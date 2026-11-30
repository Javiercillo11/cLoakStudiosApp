-- Paquetes de servicios: varios servicios con un % de descuento sobre su suma.
-- Ejecutar en Supabase → SQL Editor. Idempotente.

create table if not exists public.service_packages (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 120),
  discount_pct numeric(5,2) not null default 0 check (discount_pct between 0 and 100),
  created_at timestamptz not null default now()
);

create table if not exists public.package_services (
  package_id uuid not null references public.service_packages on delete cascade,
  service_id uuid not null references public.services on delete cascade,
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  primary key (package_id, service_id)
);

create index if not exists package_services_service_id_idx on public.package_services (service_id);

alter table public.service_packages enable row level security;
alter table public.package_services enable row level security;

drop policy if exists "owner_all" on public.service_packages;
create policy "owner_all" on public.service_packages for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

-- Solo se pueden enlazar paquetes y servicios propios
drop policy if exists "owner_all" on public.package_services;
create policy "owner_all" on public.package_services for all to authenticated
  using (user_id = auth.uid())
  with check (
    user_id = auth.uid()
    and exists (select 1 from public.service_packages p where p.id = package_id and p.user_id = auth.uid())
    and exists (select 1 from public.services s where s.id = service_id and s.user_id = auth.uid())
  );

grant select, insert, update, delete on public.service_packages, public.package_services to authenticated;
revoke all on public.service_packages, public.package_services from anon;

notify pgrst, 'reload schema';

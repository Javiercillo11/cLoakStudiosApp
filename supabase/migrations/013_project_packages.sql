-- Paquetes de servicios contratados en un proyecto (además de los servicios sueltos).
-- El paquete aporta al precio la suma de sus servicios menos su % de descuento.
-- Ejecutar en Supabase → SQL Editor. Idempotente. Requiere 009_service_packages.sql.

create table if not exists public.project_packages (
  project_id uuid not null references public.projects on delete cascade,
  package_id uuid not null references public.service_packages on delete cascade,
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  primary key (project_id, package_id)
);

create index if not exists project_packages_package_id_idx on public.project_packages (package_id);

alter table public.project_packages enable row level security;

-- Solo se pueden enlazar proyectos y paquetes propios
drop policy if exists "owner_all" on public.project_packages;
create policy "owner_all" on public.project_packages for all to authenticated
  using (user_id = auth.uid())
  with check (
    user_id = auth.uid()
    and exists (select 1 from public.projects p where p.id = project_id and p.user_id = auth.uid())
    and exists (select 1 from public.service_packages k where k.id = package_id and k.user_id = auth.uid())
  );

grant select, insert, update, delete on public.project_packages to authenticated;
revoke all on public.project_packages from anon;

notify pgrst, 'reload schema';

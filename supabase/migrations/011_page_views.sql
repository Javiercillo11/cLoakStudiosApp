-- Visitas de la web (cloakstudios.app), sin cookies ni IP: solo día, ruta y hora.
-- La web (anon) no accede a la tabla: solo llama a track_view(). La app lee con page_views_stats().
-- Ejecutar en Supabase → SQL Editor. Idempotente.

create table if not exists public.page_views (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users on delete cascade,
  path text not null check (char_length(path) between 1 and 200),
  created_at timestamptz not null default now()
);

create index if not exists page_views_user_created_idx on public.page_views (user_id, created_at desc);

alter table public.page_views enable row level security;

drop policy if exists "owner_read" on public.page_views;
create policy "owner_read" on public.page_views for select to authenticated using (user_id = auth.uid());

grant select on public.page_views to authenticated;
revoke all on public.page_views from anon;

/**
 * Registra una visita. Ejecutable por anon.
 *  - Ruta normalizada: empieza por "/", sin query ni hash, máx. 200 caracteres.
 *  - Límite global: 3000 visitas por hora (evita que alguien llene la base de datos).
 *  - Se asigna al propietario de la app (el usuario más antiguo), igual que submit_lead().
 */
create or replace function public.track_view(p_path text) returns void
language plpgsql security definer set search_path = public as $$
declare
  v_owner uuid;
  v_path text := left(split_part(split_part(coalesce(p_path, '/'), '?', 1), '#', 1), 200);
begin
  if v_path = '' or left(v_path, 1) <> '/' then v_path := '/'; end if;
  if (select count(*) from public.page_views where created_at > now() - interval '1 hour') >= 3000 then
    return;
  end if;
  select id into v_owner from auth.users order by created_at limit 1;
  if v_owner is null then return; end if;
  insert into public.page_views (user_id, path) values (v_owner, v_path);
end $$;

revoke all on function public.track_view(text) from public;
grant execute on function public.track_view(text) to anon, authenticated;

/**
 * Estadísticas para la pantalla Administración (RLS: solo las visitas propias).
 * {"by_day": [{"day": "2026-11-30", "views": 12}, ...], "top": [{"path": "/", "views": 40}, ...],
 *  "last_view": "...", "total": 123}
 */
create or replace function public.page_views_stats(p_days int default 30) returns jsonb
language sql stable security invoker set search_path = public as $$
  with recent as (
    select path, (created_at at time zone 'Europe/Madrid')::date as day, created_at
    from public.page_views
    where created_at > now() - make_interval(days => least(greatest(p_days, 1), 365))
  )
  select jsonb_build_object(
    'by_day', coalesce((select jsonb_agg(jsonb_build_object('day', day, 'views', n) order by day)
                        from (select day, count(*) n from recent group by day) d), '[]'::jsonb),
    'top', coalesce((select jsonb_agg(jsonb_build_object('path', path, 'views', n) order by n desc)
                     from (select path, count(*) n from recent group by path order by n desc limit 8) t), '[]'::jsonb),
    'total', (select count(*) from recent),
    'last_view', (select max(created_at) from public.page_views)
  )
$$;
grant execute on function public.page_views_stats(int) to authenticated;

/** Tamaño de la base de datos en bytes (plan gratuito: 500 MB). */
create or replace function public.admin_db_size() returns bigint
language sql stable security definer set search_path = public as $$
  select pg_database_size(current_database())
$$;
revoke all on function public.admin_db_size() from public;
grant execute on function public.admin_db_size() to authenticated;

notify pgrst, 'reload schema';

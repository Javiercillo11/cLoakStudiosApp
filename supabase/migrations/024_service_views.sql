-- Servicios vistos en la web: uno por servicio en el que alguien se detiene, aparte de las visitas (no suman al total).
-- Mismos datos que una visita: sin cookies, IP ni nada que una un servicio con otro o con su visita.
-- Ejecutar en Supabase → SQL Editor. Idempotente. Requiere 014_page_view_metrics.sql.

create table if not exists public.service_views (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users on delete cascade,
  service text not null check (service ~ '^[a-z0-9-]{1,40}$'),
  path text not null check (char_length(path) between 1 and 200),
  country text not null default '',
  referrer text not null default '',
  device text not null default '',
  browser text not null default '',
  lang text not null default '',
  created_at timestamptz not null default now()
);

create index if not exists service_views_user_created_idx on public.service_views (user_id, created_at desc);
create index if not exists service_views_created_idx on public.service_views (created_at desc);

alter table public.service_views enable row level security;

drop policy if exists "owner_read" on public.service_views;
create policy "owner_read" on public.service_views for select to authenticated using (user_id = auth.uid());

revoke all on public.service_views from anon, authenticated;
grant select on public.service_views to authenticated;

/**
 * Registra un servicio visto. Ejecutable por anon.
 *  - p_service: id del servicio en la web (web, gestion, carta…). Si no tiene formato de id, no se guarda.
 *  - p_path: página por la que se entró. El resto se limpia igual que en track_view().
 *  - Límite global: 6000 por hora (una visita puede ver varios servicios).
 */
create or replace function public.track_service(
  p_service text,
  p_path text default '/',
  p_referrer text default '',
  p_device text default '',
  p_browser text default '',
  p_lang text default ''
) returns void
language plpgsql security definer set search_path = public as $$
declare
  v_owner uuid;
  v_service text := lower(btrim(coalesce(p_service, '')));
  v_path text := left(split_part(split_part(coalesce(p_path, '/'), '?', 1), '#', 1), 200);
  v_country text := '';
  v_ref text := lower(left(btrim(coalesce(p_referrer, '')), 100));
  v_device text := lower(btrim(coalesce(p_device, '')));
  v_browser text := lower(btrim(coalesce(p_browser, '')));
  v_lang text := lower(left(btrim(coalesce(p_lang, '')), 2));
begin
  if v_service !~ '^[a-z0-9-]{1,40}$' then return; end if;
  if v_path = '' or left(v_path, 1) <> '/' then v_path := '/'; end if;
  if (select count(*) from public.service_views where created_at > now() - interval '1 hour') >= 6000 then
    return;
  end if;
  select id into v_owner from auth.users order by created_at limit 1;
  if v_owner is null then return; end if;

  -- País: cabecera de Cloudflare. XX = desconocido, T1 = red Tor.
  begin
    v_country := upper(coalesce(nullif(current_setting('request.headers', true), '')::json ->> 'cf-ipcountry', ''));
  exception when others then
    v_country := '';
  end;
  if v_country !~ '^[A-Z]{2}$' or v_country in ('XX', 'T1') then v_country := ''; end if;

  if v_ref !~ '^[a-z0-9]([a-z0-9.-]*[a-z0-9])?$' then v_ref := ''; end if;
  if v_device not in ('movil', 'tablet', 'escritorio') then v_device := ''; end if;
  if v_browser not in ('chrome', 'safari', 'firefox', 'edge', 'opera', 'samsung', 'otro') then v_browser := ''; end if;
  if v_lang !~ '^[a-z]{2}$' then v_lang := ''; end if;

  insert into public.service_views (user_id, service, path, country, referrer, device, browser, lang)
  values (v_owner, v_service, v_path, v_country, v_ref, v_device, v_browser, v_lang);
end $$;

revoke all on function public.track_service(text, text, text, text, text, text) from public;
grant execute on function public.track_service(text, text, text, text, text, text) to anon, authenticated;

/**
 * Servicios más vistos para el Panel de control (RLS: solo los propios): [{"key": "web", "views": 12}, ...]
 * Mismo periodo y mismos filtros que page_views_stats().
 */
create or replace function public.service_views_stats(p_days int default 30, p_filters jsonb default '{}'::jsonb) returns jsonb
language sql stable security invoker set search_path = public as $$
  with span as (
    select make_interval(days => least(greatest(p_days, 1), 365)) as len, coalesce(p_filters, '{}'::jsonb) as f
  ), base as (
    select service, path, country, referrer, device, browser, lang,
           (created_at at time zone 'Europe/Madrid') as local_at,
           (country <> '' or referrer <> '' or device <> '' or browser <> '' or lang <> '') as measured
    from public.service_views, span
    where created_at > now() - span.len
  ), filtered as (
    select base.service from base, span
    where (not f ? 'country' or country = f->>'country')
      and (not f ? 'referrer' or (measured and referrer = f->>'referrer'))
      and (not f ? 'device' or device = f->>'device')
      and (not f ? 'browser' or browser = f->>'browser')
      and (not f ? 'lang' or lang = f->>'lang')
      and (not f ? 'path' or path = f->>'path')
      and (not f ? 'dow' or extract(isodow from local_at)::int::text = f->>'dow')
      and (not f ? 'hour' or extract(hour from local_at)::int::text = f->>'hour')
  )
  select coalesce((select jsonb_agg(jsonb_build_object('key', service, 'views', n) order by n desc, service)
                   from (select service, count(*) n from filtered group by service order by n desc, service limit 12) t), '[]'::jsonb)
$$;
revoke all on function public.service_views_stats(int, jsonb) from public, anon;
grant execute on function public.service_views_stats(int, jsonb) to authenticated;

notify pgrst, 'reload schema';

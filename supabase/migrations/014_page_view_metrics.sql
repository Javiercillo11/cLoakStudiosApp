-- Métricas de las visitas de la web: país, origen, dispositivo, navegador e idioma.
-- Ejecutar en Supabase → SQL Editor. Idempotente.
--
-- Sigue sin guardarse la IP ni ningún identificador del visitante: solo categorías agregadas.
--  - País: lo pone Cloudflare (delante de la API de Supabase) en la cabecera cf-ipcountry; se guarda el código de 2 letras.
--  - Origen: solo el dominio de la página desde la que se llega (sin ruta ni parámetros).
--  - Dispositivo, navegador e idioma: categorías que calcula la web (src/lib/analytics/track-view.ts).
-- Las visitas anteriores a esta migración quedan con los campos vacíos («Sin dato» en la app).

alter table public.page_views
  add column if not exists country text not null default '',
  add column if not exists referrer text not null default '',
  add column if not exists device text not null default '',
  add column if not exists browser text not null default '',
  add column if not exists lang text not null default '';

-- La versión anterior tenía un solo parámetro: se retira para que PostgREST no dude entre dos firmas.
drop function if exists public.track_view(text);

/**
 * Registra una visita. Ejecutable por anon. Todos los datos extra son opcionales y se validan aquí:
 * lo que no encaja en su lista cerrada o en su formato se guarda vacío.
 *  - Límite global: 3000 visitas por hora.
 *  - Se asigna al propietario de la app (el usuario más antiguo), igual que submit_lead().
 */
create or replace function public.track_view(
  p_path text,
  p_referrer text default '',
  p_device text default '',
  p_browser text default '',
  p_lang text default ''
) returns void
language plpgsql security definer set search_path = public as $$
declare
  v_owner uuid;
  v_path text := left(split_part(split_part(coalesce(p_path, '/'), '?', 1), '#', 1), 200);
  v_country text := '';
  v_ref text := lower(left(btrim(coalesce(p_referrer, '')), 100));
  v_device text := lower(btrim(coalesce(p_device, '')));
  v_browser text := lower(btrim(coalesce(p_browser, '')));
  v_lang text := lower(left(btrim(coalesce(p_lang, '')), 2));
begin
  if v_path = '' or left(v_path, 1) <> '/' then v_path := '/'; end if;
  if (select count(*) from public.page_views where created_at > now() - interval '1 hour') >= 3000 then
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

  insert into public.page_views (user_id, path, country, referrer, device, browser, lang)
  values (v_owner, v_path, v_country, v_ref, v_device, v_browser, v_lang);
end $$;

revoke all on function public.track_view(text, text, text, text, text) from public;
grant execute on function public.track_view(text, text, text, text, text) to anon, authenticated;

/**
 * Estadísticas para la pantalla Administración (RLS: solo las visitas y solicitudes propias).
 * Además de lo que ya devolvía (by_day, top, total, last_view):
 *  - by_country, by_referrer, by_device, by_browser, by_lang: [{"key": "ES", "views": 12}, ...] (key "" = sin dato)
 *  - by_hour: [{"hour": 0..23, "views": n}] y by_weekday: [{"dow": 1..7 (lunes = 1), "views": n}], hora de Madrid
 *  - prev_total: visitas del periodo anterior de la misma duración
 *  - leads: solicitudes recibidas en el periodo (para la conversión)
 */
create or replace function public.page_views_stats(p_days int default 30) returns jsonb
language sql stable security invoker set search_path = public as $$
  with span as (
    select make_interval(days => least(greatest(p_days, 1), 365)) as len
  ), recent as (
    select path, country, referrer, device, browser, lang, created_at,
           (created_at at time zone 'Europe/Madrid') as local_at
    from public.page_views, span
    where created_at > now() - span.len
  )
  select jsonb_build_object(
    'by_day', coalesce((select jsonb_agg(jsonb_build_object('day', day, 'views', n) order by day)
                        from (select local_at::date as day, count(*) n from recent group by 1) d), '[]'::jsonb),
    'top', coalesce((select jsonb_agg(jsonb_build_object('path', path, 'views', n) order by n desc)
                     from (select path, count(*) n from recent group by path order by n desc limit 8) t), '[]'::jsonb),
    'by_country', coalesce((select jsonb_agg(jsonb_build_object('key', k, 'views', n) order by n desc)
                     from (select country k, count(*) n from recent group by 1 order by n desc limit 12) t), '[]'::jsonb),
    'by_referrer', coalesce((select jsonb_agg(jsonb_build_object('key', k, 'views', n) order by n desc)
                     from (select referrer k, count(*) n from recent group by 1 order by n desc limit 8) t), '[]'::jsonb),
    'by_device', coalesce((select jsonb_agg(jsonb_build_object('key', k, 'views', n) order by n desc)
                     from (select device k, count(*) n from recent group by 1) t), '[]'::jsonb),
    'by_browser', coalesce((select jsonb_agg(jsonb_build_object('key', k, 'views', n) order by n desc)
                     from (select browser k, count(*) n from recent group by 1) t), '[]'::jsonb),
    'by_lang', coalesce((select jsonb_agg(jsonb_build_object('key', k, 'views', n) order by n desc)
                     from (select lang k, count(*) n from recent group by 1 order by n desc limit 8) t), '[]'::jsonb),
    'by_hour', coalesce((select jsonb_agg(jsonb_build_object('hour', h, 'views', n) order by h)
                     from (select extract(hour from local_at)::int h, count(*) n from recent group by 1) t), '[]'::jsonb),
    'by_weekday', coalesce((select jsonb_agg(jsonb_build_object('dow', d, 'views', n) order by d)
                     from (select extract(isodow from local_at)::int d, count(*) n from recent group by 1) t), '[]'::jsonb),
    'total', (select count(*) from recent),
    'prev_total', (select count(*) from public.page_views, span
                   where created_at <= now() - span.len and created_at > now() - span.len * 2),
    'leads', (select count(*) from public.leads, span where created_at > now() - span.len),
    'last_view', (select max(created_at) from public.page_views)
  )
$$;
grant execute on function public.page_views_stats(int) to authenticated;

notify pgrst, 'reload schema';

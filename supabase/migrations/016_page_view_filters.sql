-- Filtros en las estadísticas de visitas y repartos sin las visitas que no tienen el dato.
-- Ejecutar en Supabase → SQL Editor. Idempotente. Requiere 014_page_view_metrics.sql.
-- No borra ninguna visita. La versión anterior de la app sigue funcionando (p_filters es opcional).

-- Se retira la firma de un solo parámetro para que PostgREST no dude entre dos.
drop function if exists public.page_views_stats(int);

/**
 * Estadísticas para el Panel de control (RLS: solo las visitas y solicitudes propias).
 *  - p_filters: objeto con cualquiera de estas claves; se combinan entre sí:
 *    country, referrer ("" = directo), device, browser, lang, path, dow (1..7, lunes = 1), hour (0..23).
 *  - by_country, by_device, by_browser, by_lang: solo visitas con ese dato.
 *  - by_referrer: key "" = visita directa (medida, pero sin procedencia). Las anteriores a la 014 no cuentan.
 *  - known: visitas con dato en cada reparto (para los porcentajes).
 *  - leads y last_view no dependen de los filtros.
 */
create or replace function public.page_views_stats(p_days int default 30, p_filters jsonb default '{}'::jsonb) returns jsonb
language sql stable security invoker set search_path = public as $$
  with span as (
    select make_interval(days => least(greatest(p_days, 1), 365)) as len, coalesce(p_filters, '{}'::jsonb) as f
  ), base as (
    select path, country, referrer, device, browser, lang, created_at,
           (created_at at time zone 'Europe/Madrid') as local_at,
           (country <> '' or referrer <> '' or device <> '' or browser <> '' or lang <> '') as measured
    from public.page_views, span
    where created_at > now() - span.len * 2
  ), filtered as (
    select base.* from base, span
    where (not f ? 'country' or country = f->>'country')
      and (not f ? 'referrer' or (measured and referrer = f->>'referrer'))
      and (not f ? 'device' or device = f->>'device')
      and (not f ? 'browser' or browser = f->>'browser')
      and (not f ? 'lang' or lang = f->>'lang')
      and (not f ? 'path' or path = f->>'path')
      and (not f ? 'dow' or extract(isodow from local_at)::int::text = f->>'dow')
      and (not f ? 'hour' or extract(hour from local_at)::int::text = f->>'hour')
  ), recent as (
    select filtered.* from filtered, span where created_at > now() - span.len
  )
  select jsonb_build_object(
    'by_day', coalesce((select jsonb_agg(jsonb_build_object('day', day, 'views', n) order by day)
                        from (select local_at::date as day, count(*) n from recent group by 1) d), '[]'::jsonb),
    'top', coalesce((select jsonb_agg(jsonb_build_object('path', path, 'views', n) order by n desc)
                     from (select path, count(*) n from recent group by path order by n desc limit 8) t), '[]'::jsonb),
    'by_country', coalesce((select jsonb_agg(jsonb_build_object('key', k, 'views', n) order by n desc)
                     from (select country k, count(*) n from recent where country <> '' group by 1 order by n desc limit 12) t), '[]'::jsonb),
    'by_referrer', coalesce((select jsonb_agg(jsonb_build_object('key', k, 'views', n) order by n desc)
                     from (select referrer k, count(*) n from recent where measured group by 1 order by n desc limit 8) t), '[]'::jsonb),
    'by_device', coalesce((select jsonb_agg(jsonb_build_object('key', k, 'views', n) order by n desc)
                     from (select device k, count(*) n from recent where device <> '' group by 1) t), '[]'::jsonb),
    'by_browser', coalesce((select jsonb_agg(jsonb_build_object('key', k, 'views', n) order by n desc)
                     from (select browser k, count(*) n from recent where browser <> '' group by 1) t), '[]'::jsonb),
    'by_lang', coalesce((select jsonb_agg(jsonb_build_object('key', k, 'views', n) order by n desc)
                     from (select lang k, count(*) n from recent where lang <> '' group by 1 order by n desc limit 8) t), '[]'::jsonb),
    'known', (select jsonb_build_object(
                'country', count(*) filter (where country <> ''),
                'referrer', count(*) filter (where measured),
                'device', count(*) filter (where device <> ''),
                'browser', count(*) filter (where browser <> ''),
                'lang', count(*) filter (where lang <> '')) from recent),
    'by_hour', coalesce((select jsonb_agg(jsonb_build_object('hour', h, 'views', n) order by h)
                     from (select extract(hour from local_at)::int h, count(*) n from recent group by 1) t), '[]'::jsonb),
    'by_weekday', coalesce((select jsonb_agg(jsonb_build_object('dow', d, 'views', n) order by d)
                     from (select extract(isodow from local_at)::int d, count(*) n from recent group by 1) t), '[]'::jsonb),
    'total', (select count(*) from recent),
    'prev_total', (select count(*) from filtered, span where created_at <= now() - span.len),
    'leads', (select count(*) from public.leads, span where created_at > now() - span.len),
    'last_view', (select max(created_at) from public.page_views)
  )
$$;
revoke all on function public.page_views_stats(int, jsonb) from public, anon;
grant execute on function public.page_views_stats(int, jsonb) to authenticated;

notify pgrst, 'reload schema';

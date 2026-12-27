-- Códigos de descuento: los de los anuncios (con sus fechas) y otros sueltos, sin fecha, que se habilitan o deshabilitan.
-- La solicitud de la web llega con su código y el % que le corresponde.
-- Ejecutar en Supabase → SQL Editor después de 018_announcements.sql. Idempotente.

create table if not exists public.discount_codes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  code text not null check (code = upper(btrim(code)) and char_length(code) between 1 and 40),
  discount_pct numeric(5,2) not null check (discount_pct > 0 and discount_pct <= 100),
  enabled boolean not null default true,
  created_at timestamptz not null default now(),
  unique (user_id, code)
);

alter table public.discount_codes enable row level security;

drop policy if exists "owner_all" on public.discount_codes;
create policy "owner_all" on public.discount_codes for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

grant select, insert, update, delete on public.discount_codes to authenticated;
revoke all on public.discount_codes from anon;

-- El % se guarda al recibir la solicitud: no cambia si después caduca el anuncio o se deshabilita el código.
-- Código escrito con discount_pct = 0: no era válido en ese momento.
alter table public.leads
  add column if not exists discount_code text not null default '' check (char_length(discount_code) <= 40),
  add column if not exists discount_pct numeric(5,2) not null default 0 check (discount_pct >= 0 and discount_pct <= 100);

/**
 * % de un código ahora mismo, o 0 si no vale: primero los anuncios activos y después los códigos habilitados.
 * Uso interno de submit_lead(): anon no puede llamarla para probar códigos.
 */
create or replace function public.discount_for_code(p_owner uuid, p_code text) returns numeric
language sql stable set search_path = '' as $$
  select coalesce(
    (select a.discount_pct from public.announcements a
      where a.user_id = p_owner and upper(btrim(a.code)) = p_code and a.starts_at <= now() and a.ends_at > now()
      order by a.starts_at desc, a.created_at desc limit 1),
    (select c.discount_pct from public.discount_codes c
      where c.user_id = p_owner and c.code = p_code and c.enabled),
    0)
$$;
revoke all on function public.discount_for_code(uuid, text) from public, anon, authenticated;

/** Igual que en 018, y ahora también devuelve el código: la web lo deja escrito al pulsar el botón del anuncio. */
create or replace function public.active_announcement() returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'name', a.name, 'code', a.code, 'discount_pct', a.discount_pct,
    'image_pc', a.image_pc, 'image_mobile', a.image_mobile, 'ink_pc', a.ink_pc, 'ink_mobile', a.ink_mobile,
    'ends_in', floor(extract(epoch from (a.ends_at - now())) * 1000)::bigint
  )
  from public.announcements a
  where a.user_id = (select id from auth.users order by created_at limit 1)
    and a.starts_at <= now() and a.ends_at > now()
  order by a.starts_at desc, a.created_at desc
  limit 1
$$;
revoke all on function public.active_announcement() from public;
grant execute on function public.active_announcement() to anon, authenticated;

-- submit_lead() de 006 con un parámetro más. Se borra la anterior para que no convivan dos versiones;
-- las llamadas sin código siguen funcionando igual.
drop function if exists public.submit_lead(text, text, text, text, text, text, jsonb, text);

create or replace function public.submit_lead(
  p_service text,
  p_name text,
  p_email text,
  p_message text,
  p_business text default '',
  p_phone text default '',
  p_details jsonb default '[]'::jsonb,
  p_botcheck text default '',
  p_discount_code text default ''
) returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_owner uuid;
  v_name text := btrim(coalesce(p_name, ''));
  v_email text := lower(btrim(coalesce(p_email, '')));
  v_business text := btrim(coalesce(p_business, ''));
  v_phone text := btrim(coalesce(p_phone, ''));
  v_message text := btrim(coalesce(p_message, ''));
  v_details jsonb := coalesce(p_details, '[]'::jsonb);
  -- Un código mal escrito no impide recibir la solicitud
  v_code text := btrim(left(upper(btrim(coalesce(p_discount_code, ''))), 40));
begin
  -- Bot: se finge éxito para no darle pistas.
  if coalesce(btrim(p_botcheck), '') <> '' then
    return jsonb_build_object('ok', true);
  end if;

  if (select count(*) from public.leads where created_at > now() - interval '1 hour') >= 20 then
    return jsonb_build_object('ok', false, 'reason', 'rate_limited');
  end if;

  if p_service is null or p_service not in ('web', 'app', 'qr', 'otro')
    or char_length(v_name) not between 2 and 100
    or char_length(v_email) > 254 or v_email !~ '^[^\s@]+@[^\s@.]+(\.[^\s@.]+)+$'
    or char_length(v_business) > 120
    or (p_service = 'qr' and v_business = '')
    or char_length(v_phone) > 25
    or char_length(v_message) not between 10 and 3000
    or not public.lead_details_valid(v_details) then
    return jsonb_build_object('ok', false, 'reason', 'invalid');
  end if;

  select id into v_owner from auth.users order by created_at limit 1;
  if v_owner is null then
    return jsonb_build_object('ok', false, 'reason', 'no_owner');
  end if;

  insert into public.leads (user_id, service, name, business, email, phone, message, details, discount_code, discount_pct)
  values (v_owner, p_service, v_name, v_business, v_email, v_phone, v_message, v_details,
    v_code, case when v_code = '' then 0 else public.discount_for_code(v_owner, v_code) end);

  return jsonb_build_object('ok', true);
end $$;

revoke all on function public.submit_lead(text, text, text, text, text, text, jsonb, text, text) from public, anon, authenticated;
grant execute on function public.submit_lead(text, text, text, text, text, text, jsonb, text, text) to anon, authenticated;

notify pgrst, 'reload schema';

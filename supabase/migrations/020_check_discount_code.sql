-- Comprobación del código de descuento mientras se escribe en el formulario de la web.
-- Ejecutar en Supabase → SQL Editor después de 019_discount_codes.sql. Idempotente.

/**
 * ¿Vale ahora este código? Ejecutable por anon. Solo responde sí o no: el % no se revela.
 * Es orientativo; el descuento lo decide submit_lead() al recibir la solicitud, con la misma regla.
 */
create or replace function public.check_discount_code(p_code text) returns boolean
language sql stable security definer set search_path = '' as $$
  select public.discount_for_code(
    (select id from auth.users order by created_at limit 1),
    btrim(left(upper(btrim(coalesce(p_code, ''))), 40))
  ) > 0
$$;
revoke all on function public.check_discount_code(text) from public;
grant execute on function public.check_discount_code(text) to anon, authenticated;

notify pgrst, 'reload schema';

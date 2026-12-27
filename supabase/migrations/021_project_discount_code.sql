-- Código con el que se aplicó el descuento de cada proyecto ('' = descuento puesto a mano, o sin descuento).
-- Ejecutar en Supabase → SQL Editor después de 020_check_discount_code.sql. Idempotente.

alter table public.projects
  add column if not exists discount_code text not null default '' check (char_length(discount_code) <= 40);

-- Proyectos ya creados desde una solicitud con código, si conservan su %.
update public.projects p
set discount_code = l.discount_code
from public.leads l
where l.project_id = p.id and p.discount_code = ''
  and l.discount_code <> '' and l.discount_pct > 0 and l.discount_pct = p.discount_pct;

notify pgrst, 'reload schema';

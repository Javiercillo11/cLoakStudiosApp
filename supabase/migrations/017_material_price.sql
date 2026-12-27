-- Precio por unidad del material adicional: suma al precio del proyecto según la cantidad.
-- Ejecutar en Supabase → SQL Editor. Idempotente. Requiere 015_expenses_materials.sql.
-- El material que ya existe queda a 0 € hasta que le pongas precio.

alter table public.materials
  add column if not exists price numeric(10,2) not null default 0 check (price >= 0);

notify pgrst, 'reload schema';

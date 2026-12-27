-- Anuncios: carteles con fecha de inicio y fin que la web (cloakstudios.app) muestra al entrar.
-- Ejecutar en Supabase → SQL Editor. Idempotente.
-- La web (anon) no accede a la tabla: solo llama a active_announcement(), que devuelve el anuncio activo.

create table if not exists public.announcements (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 120),
  code text not null check (char_length(btrim(code)) between 1 and 40),
  discount_pct numeric(5,2) not null check (discount_pct > 0 and discount_pct <= 100),
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  image_pc text not null,
  image_mobile text not null,
  -- Color del contador sobre cada cartel: lo calcula la app según el fondo
  ink_pc text not null default 'dark' check (ink_pc in ('dark', 'light')),
  ink_mobile text not null default 'dark' check (ink_mobile in ('dark', 'light')),
  created_at timestamptz not null default now(),
  check (ends_at > starts_at)
);

create index if not exists announcements_user_dates_idx on public.announcements (user_id, starts_at, ends_at);

alter table public.announcements enable row level security;

drop policy if exists "owner_all" on public.announcements;
create policy "owner_all" on public.announcements for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

grant select, insert, update, delete on public.announcements to authenticated;
revoke all on public.announcements from anon;

/**
 * Anuncio activo ahora, o null. Ejecutable por anon.
 *  - Es del propietario de la app (el usuario más antiguo), igual que submit_lead() y track_view().
 *  - Si coinciden varios, el que empezó más tarde.
 *  - No devuelve el código de descuento. El tiempo restante va en ms: no depende del reloj del visitante.
 */
create or replace function public.active_announcement() returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'name', a.name, 'discount_pct', a.discount_pct,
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

-- ───────────────────────── Storage ─────────────────────────
-- Bucket público (los carteles se ven en la web). Solo su dueño puede subirlos y borrarlos. Rutas: {uid}/{fichero}
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('announcements', 'announcements', true, 5 * 1024 * 1024, array['image/webp', 'image/png', 'image/jpeg'])
on conflict (id) do update set
  public = excluded.public, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "announcements_select_own" on storage.objects;
create policy "announcements_select_own" on storage.objects for select to authenticated
  using (bucket_id = 'announcements' and (storage.foldername(name))[1] = auth.uid()::text);

drop policy if exists "announcements_insert_own" on storage.objects;
create policy "announcements_insert_own" on storage.objects for insert to authenticated
  with check (bucket_id = 'announcements' and (storage.foldername(name))[1] = auth.uid()::text);

drop policy if exists "announcements_delete_own" on storage.objects;
create policy "announcements_delete_own" on storage.objects for delete to authenticated
  using (bucket_id = 'announcements' and (storage.foldername(name))[1] = auth.uid()::text);

notify pgrst, 'reload schema';

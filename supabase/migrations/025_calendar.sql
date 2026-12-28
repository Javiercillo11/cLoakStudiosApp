-- Calendario: eventos con título, descripción, lugar, color y fecha/hora de inicio y fin.
-- Ejecutar en Supabase → SQL Editor ANTES de publicar la versión de la app que lo usa. Idempotente.

-- Fecha y hora van por separado y sin zona horaria: un evento a las 10:00 es siempre a las 10:00.
-- Sin horas = todo el día. end_date es el último día, incluido.
create table if not exists public.calendar_events (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  title text not null check (char_length(btrim(title)) between 1 and 200),
  description text not null default '',
  location text not null default '' check (char_length(location) <= 300),
  color text not null default 'violet' check (color in ('violet', 'lavender', 'amber', 'emerald', 'rose', 'sky')),
  start_date date not null,
  start_time time,
  end_date date not null,
  end_time time,
  created_at timestamptz not null default now(),
  constraint calendar_events_times_check check ((start_time is null) = (end_time is null)),
  constraint calendar_events_range_check check (
    end_date + coalesce(end_time, time '00:00') >= start_date + coalesce(start_time, time '00:00')
  )
);

create index if not exists calendar_events_user_start_idx on public.calendar_events (user_id, start_date);

alter table public.calendar_events enable row level security;

drop policy if exists "owner_all" on public.calendar_events;
create policy "owner_all" on public.calendar_events for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

grant select, insert, update, delete on public.calendar_events to authenticated;
revoke all on public.calendar_events from anon;

notify pgrst, 'reload schema';

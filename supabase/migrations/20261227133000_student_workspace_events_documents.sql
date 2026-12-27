create table if not exists public.calendar_events (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  course_id uuid null references public.courses(id) on delete set null,
  task_id uuid null references public.tasks(id) on delete set null,
  title text not null check (char_length(btrim(title)) between 1 and 160),
  description text not null default '',
  event_type text not null default 'study' check (event_type in ('class','exam','deadline','study','reminder','personal')),
  start_at timestamptz not null,
  end_at timestamptz null,
  reminder_at timestamptz null,
  status text not null default 'scheduled' check (status in ('scheduled','completed','cancelled')),
  source text not null default 'manual' check (source in ('manual','agent','study_planner','university')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint calendar_events_valid_range check (end_at is null or end_at >= start_at)
);
create index if not exists calendar_events_user_start_idx on public.calendar_events (user_id, start_at);
create index if not exists calendar_events_user_reminder_idx on public.calendar_events (user_id, reminder_at) where reminder_at is not null and status = 'scheduled';
alter table public.calendar_events enable row level security;
drop policy if exists "calendar events owner access" on public.calendar_events;
create policy "calendar events owner access" on public.calendar_events for all to authenticated
using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

create table if not exists public.documents (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  file_name text not null check (char_length(btrim(file_name)) between 1 and 240),
  mime_type text not null default 'application/pdf',
  file_size bigint not null default 0 check (file_size between 0 and 10485760),
  extracted_text text not null default '' check (char_length(extracted_text) <= 40000),
  summary text not null default '',
  status text not null default 'ready' check (status in ('processing','ready','failed')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists documents_user_created_idx on public.documents (user_id, created_at desc);
alter table public.documents enable row level security;
drop policy if exists "documents owner access" on public.documents;
create policy "documents owner access" on public.documents for all to authenticated
using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

create table if not exists public.student_ideas(
 id uuid primary key default gen_random_uuid(),
 user_id uuid not null references auth.users(id) on delete cascade,
 title text not null,
 content text not null default '',
 status text not null default 'saved',
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 constraint student_ideas_title_length check(char_length(title) between 1 and 120),
 constraint student_ideas_content_length check(char_length(content)<=3000),
 constraint student_ideas_status_allowed check(status in ('saved','working','done'))
);
create index if not exists student_ideas_user_created_idx on public.student_ideas(user_id,created_at desc);
alter table public.student_ideas enable row level security;
create policy "student ideas owner read" on public.student_ideas for select to authenticated using(user_id=(select auth.uid()));
create policy "student ideas owner create" on public.student_ideas for insert to authenticated with check(user_id=(select auth.uid()));
create policy "student ideas owner update" on public.student_ideas for update to authenticated using(user_id=(select auth.uid())) with check(user_id=(select auth.uid()));
create policy "student ideas owner delete" on public.student_ideas for delete to authenticated using(user_id=(select auth.uid()));
grant select,insert,update,delete on public.student_ideas to authenticated;
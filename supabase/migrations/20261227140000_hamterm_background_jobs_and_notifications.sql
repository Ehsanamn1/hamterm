create extension if not exists pg_cron;

create table if not exists public.agent_jobs(
 id uuid primary key default gen_random_uuid(),user_id uuid not null references auth.users(id) on delete cascade,
 job_type text not null,payload jsonb not null default '{}'::jsonb,scheduled_for timestamptz not null,
 status text not null default 'queued',attempts integer not null default 0,max_attempts integer not null default 3,
 locked_at timestamptz,last_error text,created_at timestamptz not null default now(),updated_at timestamptz not null default now(),
 constraint agent_jobs_type_allowed check(job_type in ('reminder','study_checkin','agent_followup')),
 constraint agent_jobs_payload_object check(jsonb_typeof(payload)='object' and octet_length(payload::text)<=4000),
 constraint agent_jobs_status_allowed check(status in ('queued','running','completed','failed','cancelled')),
 constraint agent_jobs_attempts_range check(attempts between 0 and 3),
 constraint agent_jobs_max_attempts_range check(max_attempts between 1 and 3)
);
create index if not exists agent_jobs_due_idx on public.agent_jobs(status,scheduled_for) where status='queued';
create index if not exists agent_jobs_user_idx on public.agent_jobs(user_id,created_at desc);

create table if not exists public.notifications(
 id uuid primary key default gen_random_uuid(),user_id uuid not null references auth.users(id) on delete cascade,
 kind text not null,title text not null,body text not null default '',data jsonb not null default '{}'::jsonb,
 source_job_id uuid unique references public.agent_jobs(id) on delete set null,read_at timestamptz,created_at timestamptz not null default now(),
 constraint notifications_kind_allowed check(kind in ('reminder','study_checkin','agent_followup','system')),
 constraint notifications_title_length check(char_length(title) between 1 and 120),
 constraint notifications_body_length check(char_length(body)<=500),
 constraint notifications_data_object check(jsonb_typeof(data)='object' and octet_length(data::text)<=4000)
);
create index if not exists notifications_user_created_idx on public.notifications(user_id,created_at desc);
create index if not exists notifications_unread_idx on public.notifications(user_id,created_at desc) where read_at is null;

alter table public.agent_jobs enable row level security;
create policy "agent jobs owner read" on public.agent_jobs for select to authenticated using(user_id=(select auth.uid()));
create policy "agent jobs owner schedule" on public.agent_jobs for insert to authenticated with check(user_id=(select auth.uid()) and status='queued' and attempts=0 and max_attempts=3 and scheduled_for>=now()-interval '1 minute' and scheduled_for<=now()+interval '1 year');
create policy "agent jobs owner delete queued" on public.agent_jobs for delete to authenticated using(user_id=(select auth.uid()) and status='queued');
alter table public.notifications enable row level security;
create policy "notifications owner read" on public.notifications for select to authenticated using(user_id=(select auth.uid()));
create policy "notifications owner mark read" on public.notifications for update to authenticated using(user_id=(select auth.uid())) with check(user_id=(select auth.uid()));
create policy "notifications owner delete" on public.notifications for delete to authenticated using(user_id=(select auth.uid()));

create or replace function private.enforce_agent_job_limit() returns trigger language plpgsql security definer set search_path=''
as $$ declare uid uuid := (select auth.uid()); pending_count integer; begin
 if uid is null or new.user_id<>uid then raise exception 'job owner mismatch'; end if;
 select count(*) into pending_count from public.agent_jobs j where j.user_id=uid and j.status in ('queued','running') and j.scheduled_for>now();
 if pending_count>=30 then raise exception 'too many pending reminders'; end if;
 new.status:='queued';new.attempts:=0;new.max_attempts:=3;new.created_at:=now();new.updated_at:=now();return new;
end; $$;
revoke all on function private.enforce_agent_job_limit() from public,anon,authenticated;
create trigger agent_job_insert_limit before insert on public.agent_jobs for each row execute function private.enforce_agent_job_limit();

create or replace function private.guard_notification_update() returns trigger language plpgsql set search_path=''
as $$ begin
 if new.user_id<>old.user_id or new.kind<>old.kind or new.title<>old.title or new.body<>old.body or new.data<>old.data or new.source_job_id is distinct from old.source_job_id or new.created_at<>old.created_at then raise exception 'notification content is immutable'; end if;
 return new; end; $$;
revoke all on function private.guard_notification_update() from public,anon,authenticated;
create trigger notification_update_guard before update on public.notifications for each row execute function private.guard_notification_update();

create or replace function public.cancel_agent_job(p_job_id uuid) returns boolean language plpgsql security definer set search_path=''
as $$ declare changed integer; begin
 if (select auth.uid()) is null then raise exception 'authentication required'; end if;
 update public.agent_jobs set status='cancelled',updated_at=now() where id=p_job_id and user_id=(select auth.uid()) and status='queued';
 get diagnostics changed=row_count;return changed=1;
end; $$;
revoke all on function public.cancel_agent_job(uuid) from public,anon;
grant execute on function public.cancel_agent_job(uuid) to authenticated;

create or replace function public.process_due_agent_jobs() returns integer language plpgsql security definer set search_path=''
as $$ declare j public.agent_jobs%rowtype;processed integer:=0;notification_title text;notification_body text;begin
 for j in select * from public.agent_jobs where status='queued' and scheduled_for<=now() order by scheduled_for asc limit 100 for update skip locked loop
  update public.agent_jobs set status='running',attempts=attempts+1,locked_at=now(),updated_at=now() where id=j.id;
  begin
   notification_title:=coalesce(nullif(btrim(j.payload->>'title'),''),case j.job_type when 'study_checkin' then 'وقت یک چک‌این مطالعه' when 'agent_followup' then 'یادآوری پیگیری هم‌ترم' else 'یادآوری هم‌ترم' end);
   notification_body:=coalesce(nullif(btrim(j.payload->>'body'),''),case j.job_type when 'study_checkin' then 'چند دقیقه برای مرور پیشرفت امروز وقت بگذار.' when 'agent_followup' then 'زمان بررسی کار یا تصمیمی است که برای پیگیری گذاشته بودی.' else 'زمان یادآوری‌ای است که خودت تنظیم کرده‌ای.' end);
   insert into public.notifications(user_id,kind,title,body,data,source_job_id) values(j.user_id,j.job_type,notification_title,notification_body,coalesce(j.payload-'title'-'body','{}'::jsonb),j.id) on conflict(source_job_id) do nothing;
   update public.agent_jobs set status='completed',locked_at=null,last_error=null,updated_at=now() where id=j.id;
  exception when others then
   update public.agent_jobs set status=case when attempts>=max_attempts then 'failed' else 'queued' end,scheduled_for=case when attempts>=max_attempts then scheduled_for else now()+interval '5 minutes' end,locked_at=null,last_error=left(sqlerrm,500),updated_at=now() where id=j.id;
  end;
  processed:=processed+1;
 end loop;return processed;
end; $$;
revoke all on function public.process_due_agent_jobs() from public,anon,authenticated;
select cron.schedule('hamterm-process-agent-jobs','* * * * *','select public.process_due_agent_jobs();');

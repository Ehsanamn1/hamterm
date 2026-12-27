
create policy "agent jobs owner cancel queued" on public.agent_jobs
for update to authenticated using(user_id=(select auth.uid()) and status='queued')
with check(user_id=(select auth.uid()) and status='cancelled');

create or replace function private.guard_agent_job_update()
returns trigger language plpgsql set search_path=''
as $$
begin
 if new.id<>old.id or new.user_id<>old.user_id or new.job_type<>old.job_type or new.payload<>old.payload
   or new.scheduled_for<>old.scheduled_for or new.attempts<>old.attempts or new.max_attempts<>old.max_attempts
   or new.locked_at is distinct from old.locked_at or new.last_error is distinct from old.last_error
   or new.created_at<>old.created_at then
   raise exception 'agent job content is immutable';
 end if;
 if old.status<>'queued' or new.status<>'cancelled' then
   raise exception 'only queued jobs can be cancelled by the owner';
 end if;
 return new;
end;
$$;
revoke all on function private.guard_agent_job_update() from public,anon,authenticated;
create trigger agent_job_update_guard before update on public.agent_jobs
for each row execute function private.guard_agent_job_update();

create or replace function public.cancel_agent_job(p_job_id uuid)
returns boolean language plpgsql security invoker set search_path=''
as $$
declare changed integer;
begin
 if (select auth.uid()) is null then raise exception 'authentication required'; end if;
 update public.agent_jobs set status='cancelled',updated_at=now()
 where id=p_job_id and user_id=(select auth.uid()) and status='queued';
 get diagnostics changed = row_count;
 return changed=1;
end;
$$;
revoke all on function public.cancel_agent_job(uuid) from public,anon;
grant execute on function public.cancel_agent_job(uuid) to authenticated;

revoke all on schema cron from public,anon,authenticated;

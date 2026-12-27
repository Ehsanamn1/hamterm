create or replace function private.guard_agent_job_update()
returns trigger language plpgsql set search_path=''
as $$
begin
 if current_user='postgres' then return new; end if;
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
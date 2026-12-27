create extension if not exists supabase_vault with schema vault;

alter table public.courses add column if not exists external_provider text,add column if not exists external_id text;
alter table public.tasks add column if not exists external_provider text,add column if not exists external_id text;
alter table public.calendar_events add column if not exists external_provider text,add column if not exists external_id text;
alter table public.courses add constraint courses_external_provider_allowed check(external_provider is null or external_provider='moodle'),add constraint courses_external_id_length check(external_id is null or char_length(external_id)<=150);
alter table public.tasks add constraint tasks_external_provider_allowed check(external_provider is null or external_provider='moodle'),add constraint tasks_external_id_length check(external_id is null or char_length(external_id)<=150);
alter table public.calendar_events add constraint calendar_events_external_provider_allowed check(external_provider is null or external_provider='moodle'),add constraint calendar_events_external_id_length check(external_id is null or char_length(external_id)<=150);
create unique index if not exists courses_external_unique on public.courses(user_id,external_provider,external_id);
create unique index if not exists tasks_external_unique on public.tasks(user_id,external_provider,external_id);
create unique index if not exists calendar_events_external_unique on public.calendar_events(user_id,external_provider,external_id);

create table if not exists public.university_connections(
 user_id uuid primary key references auth.users(id) on delete cascade,provider text not null default 'moodle',
 base_url text not null default 'https://elearn.ut.ac.ir',status text not null default 'pending',
 site_name text,moodle_user_id bigint,last_checked_at timestamptz,last_synced_at timestamptz,last_error text,
 created_at timestamptz not null default now(),updated_at timestamptz not null default now(),
 constraint university_connections_provider_allowed check(provider='moodle'),
 constraint university_connections_base_url_allowed check(base_url='https://elearn.ut.ac.ir'),
 constraint university_connections_status_allowed check(status in ('pending','connected','error')),
 constraint university_connections_site_name_length check(site_name is null or char_length(site_name)<=120),
 constraint university_connections_last_error_length check(last_error is null or char_length(last_error)<=500)
);
alter table public.university_connections enable row level security;
create policy "university connection owner read" on public.university_connections for select to authenticated using(user_id=(select auth.uid()));
grant select on public.university_connections to authenticated;
grant select,insert,update on public.courses,public.tasks,public.calendar_events to service_role;

create or replace function public.store_university_token(p_token text) returns jsonb language plpgsql security definer set search_path=''
as $$ declare uid uuid := (select auth.uid());secret_name text;secret_id uuid;begin
 if uid is null then raise exception 'authentication required';end if;
 if p_token is null or char_length(btrim(p_token)) not between 20 and 512 then raise exception 'invalid Moodle web service token';end if;
 secret_name:='hamterm-moodle-'||uid::text;
 select id into secret_id from vault.secrets where name=secret_name limit 1;
 if secret_id is null then perform vault.create_secret(btrim(p_token),secret_name,'HamTerm per-user Moodle web service token');
 else perform vault.update_secret(secret_id,btrim(p_token),secret_name,'HamTerm per-user Moodle web service token');end if;
 insert into public.university_connections(user_id,provider,base_url,status,updated_at) values(uid,'moodle','https://elearn.ut.ac.ir','pending',now())
 on conflict(user_id) do update set status='pending',last_error=null,updated_at=now();
 return jsonb_build_object('stored',true,'provider','moodle','status','pending');
end; $$;
revoke all on function public.store_university_token(text) from public,anon;
grant execute on function public.store_university_token(text) to authenticated;

create or replace function public.read_university_token(p_user_id uuid) returns text language plpgsql security definer set search_path=''
as $$ declare token text;begin
 if coalesce(auth.role(),'')<>'service_role' then raise exception 'service role required';end if;
 select d.decrypted_secret into token from vault.decrypted_secrets d where d.name='hamterm-moodle-'||p_user_id::text limit 1;
 return token;
end; $$;
revoke all on function public.read_university_token(uuid) from public,anon,authenticated;
grant execute on function public.read_university_token(uuid) to service_role;

create or replace function public.delete_university_token() returns boolean language plpgsql security definer set search_path=''
as $$ declare uid uuid := (select auth.uid());begin
 if uid is null then raise exception 'authentication required';end if;
 delete from vault.secrets where name='hamterm-moodle-'||uid::text;
 delete from public.university_connections where user_id=uid;
 return true;
end; $$;
revoke all on function public.delete_university_token() from public,anon;
grant execute on function public.delete_university_token() to authenticated;

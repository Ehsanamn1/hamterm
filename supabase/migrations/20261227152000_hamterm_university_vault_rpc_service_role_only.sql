
drop function if exists public.store_university_token(text);
drop function if exists public.delete_university_token();

create or replace function public.store_university_token(p_user_id uuid,p_token text)
returns jsonb language plpgsql security definer set search_path=''
as $$
declare secret_name text;secret_id uuid;
begin
 if coalesce(auth.role(),'')<>'service_role' then raise exception 'service role required';end if;
 if p_user_id is null then raise exception 'user id required';end if;
 if p_token is null or char_length(btrim(p_token)) not between 20 and 512 then raise exception 'invalid Moodle web service token';end if;
 secret_name:='hamterm-moodle-'||p_user_id::text;
 select id into secret_id from vault.secrets where name=secret_name limit 1;
 if secret_id is null then perform vault.create_secret(btrim(p_token),secret_name,'HamTerm per-user Moodle web service token');
 else perform vault.update_secret(secret_id,btrim(p_token),secret_name,'HamTerm per-user Moodle web service token');end if;
 insert into public.university_connections(user_id,provider,base_url,status,updated_at)
 values(p_user_id,'moodle','https://elearn.ut.ac.ir','pending',now())
 on conflict(user_id) do update set status='pending',last_error=null,updated_at=now();
 return jsonb_build_object('stored',true,'provider','moodle','status','pending');
end;
$$;
revoke all on function public.store_university_token(uuid,text) from public,anon,authenticated;
grant execute on function public.store_university_token(uuid,text) to service_role;

create or replace function public.delete_university_token(p_user_id uuid)
returns boolean language plpgsql security definer set search_path=''
as $$
begin
 if coalesce(auth.role(),'')<>'service_role' then raise exception 'service role required';end if;
 if p_user_id is null then raise exception 'user id required';end if;
 delete from vault.secrets where name='hamterm-moodle-'||p_user_id::text;
 delete from public.university_connections where user_id=p_user_id;
 return true;
end;
$$;
revoke all on function public.delete_university_token(uuid) from public,anon,authenticated;
grant execute on function public.delete_university_token(uuid) to service_role;

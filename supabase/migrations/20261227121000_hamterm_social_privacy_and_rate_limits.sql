create or replace function private.is_roommate(p_other uuid) returns boolean language sql stable security definer set search_path=''
as $$ select (select auth.uid()) is not null and p_other is not null and exists(select 1 from public.room_members mine join public.room_members theirs on theirs.room_id=mine.room_id where mine.user_id=(select auth.uid()) and theirs.user_id=p_other); $$;
revoke all on function private.is_roommate(uuid) from public,anon;
grant execute on function private.is_roommate(uuid) to authenticated;
drop policy if exists "profiles owner or discoverable read" on public.profiles;
create policy "profiles owner discoverable or room peers read" on public.profiles for select to authenticated using(id=(select auth.uid()) or (discoverable=true and not private.is_blocked(id)) or (private.is_roommate(id) and not private.is_blocked(id)));

create or replace function private.guard_room_member_update() returns trigger language plpgsql set search_path=''
as $$ begin if new.room_id<>old.room_id or new.user_id<>old.user_id or new.role<>old.role or new.joined_at<>old.joined_at then raise exception 'room membership identity and role are immutable'; end if; return new; end; $$;
revoke all on function private.guard_room_member_update() from public,anon,authenticated;
create trigger room_member_update_guard before update on public.room_members for each row execute function private.guard_room_member_update();

create or replace function private.enforce_social_rate_limits() returns trigger language plpgsql security definer set search_path=''
as $$ declare uid uuid := (select auth.uid()); n integer := 0; begin
 if uid is null then raise exception 'authentication required'; end if;
 if tg_table_name='study_rooms' then
  if new.owner_id<>uid then raise exception 'room owner mismatch'; end if;
  select count(*) into n from public.study_rooms where owner_id=uid and created_at>now()-interval '1 hour';
  if n>=3 then raise exception 'room creation rate limit reached'; end if; new.created_at:=now();
 elsif tg_table_name='study_posts' then
  if new.user_id<>uid then raise exception 'post owner mismatch'; end if;
  select count(*) into n from public.study_posts where user_id=uid and created_at>now()-interval '1 hour';
  if n>=5 then raise exception 'post rate limit reached'; end if; new.created_at:=now();
 elsif tg_table_name='friend_requests' then
  if new.sender_id<>uid then raise exception 'friend request sender mismatch'; end if;
  select count(*) into n from public.friend_requests where sender_id=uid and created_at>now()-interval '1 hour';
  if n>=15 then raise exception 'friend request rate limit reached'; end if; new.created_at:=now();
 elsif tg_table_name='room_invites' then
  if new.inviter_id<>uid then raise exception 'room invite sender mismatch'; end if;
  select count(*) into n from public.room_invites where inviter_id=uid and created_at>now()-interval '1 hour';
  if n>=15 then raise exception 'room invite rate limit reached'; end if; new.created_at:=now();
 elsif tg_table_name='room_messages' then
  if new.user_id<>uid then raise exception 'room message sender mismatch'; end if;
  select count(*) into n from public.room_messages where user_id=uid and created_at>now()-interval '5 minutes';
  if n>=60 then raise exception 'room message rate limit reached'; end if; new.created_at:=now();
 end if; return new; end; $$;
revoke all on function private.enforce_social_rate_limits() from public,anon,authenticated;
create trigger study_room_rate_limit before insert on public.study_rooms for each row execute function private.enforce_social_rate_limits();
create trigger study_post_rate_limit before insert on public.study_posts for each row execute function private.enforce_social_rate_limits();
create trigger friend_request_rate_limit before insert on public.friend_requests for each row execute function private.enforce_social_rate_limits();
create trigger room_invite_rate_limit before insert on public.room_invites for each row execute function private.enforce_social_rate_limits();
create trigger room_message_rate_limit before insert on public.room_messages for each row execute function private.enforce_social_rate_limits();

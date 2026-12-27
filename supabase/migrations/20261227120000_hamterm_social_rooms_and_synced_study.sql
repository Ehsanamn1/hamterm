create schema if not exists private;
revoke all on schema private from public, anon;
grant usage on schema private to authenticated;

alter table public.profiles
 add column if not exists handle text,
 add column if not exists major text not null default '',
 add column if not exists study_level text not null default '',
 add column if not exists bio text not null default '',
 add column if not exists vibe text not null default 'متعادل',
 add column if not exists interests text[] not null default '{}',
 add column if not exists discoverable boolean not null default false;
alter table public.profiles
 add constraint profiles_major_length check (char_length(major)<=100),
 add constraint profiles_study_level_length check (char_length(study_level)<=60),
 add constraint profiles_bio_length check (char_length(bio)<=240),
 add constraint profiles_vibe_allowed check (vibe in ('آرام','متعادل','رقابتی','گروهی','سحرخیز','شب‌زنده‌دار')),
 add constraint profiles_interests_limit check (cardinality(interests)<=12),
 add constraint profiles_handle_format check (handle is null or handle ~ '^[a-zA-Z0-9_]{3,24}$');
create unique index if not exists profiles_handle_lower_unique on public.profiles(lower(handle)) where handle is not null;

create table if not exists public.student_preferences(
 user_id uuid primary key references auth.users(id) on delete cascade,
 share_presence boolean not null default false,
 speech_enabled boolean not null default false,
 agent_name text not null default 'هم‌ترم',
 agent_tone text not null default 'دوستانه',
 updated_at timestamptz not null default now(),
 constraint student_preferences_agent_name_length check(char_length(agent_name) between 1 and 40),
 constraint student_preferences_agent_tone_allowed check(agent_tone in ('دوستانه','رسمی','مستقیم','آرام'))
);
create table if not exists public.student_availability(
 user_id uuid primary key references auth.users(id) on delete cascade,
 share_enabled boolean not null default false,
 weekly_windows jsonb not null default '[]'::jsonb,
 updated_at timestamptz not null default now(),
 constraint student_availability_windows_array check(jsonb_typeof(weekly_windows)='array' and jsonb_array_length(weekly_windows)<=28)
);
create table if not exists public.study_sessions(
 id uuid primary key default gen_random_uuid(), user_id uuid not null references auth.users(id) on delete cascade,
 subject text not null default 'مطالعهٔ آزاد', started_at timestamptz not null, ended_at timestamptz not null,
 duration_seconds integer not null, source text not null default 'focus_timer', created_at timestamptz not null default now(),
 constraint study_sessions_subject_length check(char_length(subject)<=100),
 constraint study_sessions_duration_range check(duration_seconds between 60 and 14400),
 constraint study_sessions_time_order check(ended_at>=started_at),
 constraint study_sessions_source_allowed check(source in ('focus_timer','manual','agent'))
);
create index if not exists study_sessions_user_started_idx on public.study_sessions(user_id,started_at desc);
create table if not exists public.study_goals(
 id uuid primary key default gen_random_uuid(), user_id uuid not null references auth.users(id) on delete cascade,
 title text not null, target_count integer not null default 10, progress_count integer not null default 0,
 term_label text not null default '', created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
 constraint study_goals_title_length check(char_length(btrim(title)) between 1 and 100),
 constraint study_goals_target_range check(target_count between 1 and 500),
 constraint study_goals_progress_range check(progress_count between 0 and target_count),
 constraint study_goals_term_length check(char_length(term_label)<=40)
);
create index if not exists study_goals_user_updated_idx on public.study_goals(user_id,updated_at desc);

create table if not exists public.user_blocks(
 blocker_id uuid not null references auth.users(id) on delete cascade,
 blocked_id uuid not null references auth.users(id) on delete cascade,
 created_at timestamptz not null default now(), primary key(blocker_id,blocked_id),
 constraint user_blocks_not_self check(blocker_id<>blocked_id)
);
create table if not exists public.friend_requests(
 id uuid primary key default gen_random_uuid(), sender_id uuid not null references auth.users(id) on delete cascade,
 receiver_id uuid not null references auth.users(id) on delete cascade, status text not null default 'pending',
 note text not null default '', created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
 constraint friend_requests_not_self check(sender_id<>receiver_id),
 constraint friend_requests_status_allowed check(status in ('pending','accepted','declined','cancelled')),
 constraint friend_requests_note_length check(char_length(note)<=240)
);
create unique index if not exists friend_requests_pending_pair_unique on public.friend_requests(sender_id,receiver_id) where status='pending';
create index if not exists friend_requests_receiver_pending_idx on public.friend_requests(receiver_id,created_at desc) where status='pending';
create table if not exists public.friendships(
 user_low uuid not null references auth.users(id) on delete cascade,
 user_high uuid not null references auth.users(id) on delete cascade,
 created_at timestamptz not null default now(), primary key(user_low,user_high),
 constraint friendships_ordered_pair check(user_low<user_high)
);

create table if not exists public.study_rooms(
 id uuid primary key default gen_random_uuid(), owner_id uuid not null references auth.users(id) on delete cascade,
 title text not null, description text not null default '', subject text not null default '',
 vibe text not null default 'متعادل', visibility text not null default 'public',
 max_members integer not null default 6, status text not null default 'open',
 created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
 constraint study_rooms_title_length check(char_length(btrim(title)) between 2 and 80),
 constraint study_rooms_description_length check(char_length(description)<=400),
 constraint study_rooms_subject_length check(char_length(subject)<=80),
 constraint study_rooms_vibe_allowed check(vibe in ('آرام','متعادل','رقابتی','گروهی','سحرخیز','شب‌زنده‌دار')),
 constraint study_rooms_visibility_allowed check(visibility in ('public','private')),
 constraint study_rooms_capacity_range check(max_members between 2 and 12),
 constraint study_rooms_status_allowed check(status in ('open','closed'))
);
create index if not exists study_rooms_discovery_idx on public.study_rooms(status,visibility,created_at desc);
create table if not exists public.room_members(
 room_id uuid not null references public.study_rooms(id) on delete cascade,
 user_id uuid not null references auth.users(id) on delete cascade, role text not null default 'member',
 presence_state text not null default 'idle', joined_at timestamptz not null default now(),
 last_seen_at timestamptz not null default now(), primary key(room_id,user_id),
 constraint room_members_role_allowed check(role in ('owner','member')),
 constraint room_members_presence_allowed check(presence_state in ('idle','studying','break'))
);
create index if not exists room_members_user_idx on public.room_members(user_id,joined_at desc);
create table if not exists public.room_invites(
 id uuid primary key default gen_random_uuid(), room_id uuid not null references public.study_rooms(id) on delete cascade,
 inviter_id uuid not null references auth.users(id) on delete cascade, invitee_id uuid not null references auth.users(id) on delete cascade,
 status text not null default 'pending', created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
 constraint room_invites_not_self check(inviter_id<>invitee_id),
 constraint room_invites_status_allowed check(status in ('pending','accepted','declined','cancelled'))
);
create unique index if not exists room_invites_pending_unique on public.room_invites(room_id,invitee_id) where status='pending';
create table if not exists public.room_messages(
 id uuid primary key default gen_random_uuid(), room_id uuid not null references public.study_rooms(id) on delete cascade,
 user_id uuid not null references auth.users(id) on delete cascade, content text not null, created_at timestamptz not null default now(),
 constraint room_messages_content_length check(char_length(btrim(content)) between 1 and 1000)
);
create index if not exists room_messages_room_created_idx on public.room_messages(room_id,created_at desc);
create table if not exists public.study_posts(
 id uuid primary key default gen_random_uuid(), user_id uuid not null references auth.users(id) on delete cascade,
 content text not null, visibility text not null default 'public', created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 constraint study_posts_content_length check(char_length(btrim(content)) between 1 and 1200),
 constraint study_posts_visibility_allowed check(visibility in ('public','friends','private'))
);
create index if not exists study_posts_feed_idx on public.study_posts(created_at desc);
create table if not exists public.post_reactions(
 post_id uuid not null references public.study_posts(id) on delete cascade,
 user_id uuid not null references auth.users(id) on delete cascade, reaction text not null, created_at timestamptz not null default now(),
 primary key(post_id,user_id,reaction),
 constraint post_reactions_allowed check(reaction in ('❤️','👏','🔥','💡','🤝','😂'))
);
create table if not exists public.user_reports(
 id uuid primary key default gen_random_uuid(), reporter_id uuid not null references auth.users(id) on delete cascade,
 target_user_id uuid not null references auth.users(id) on delete cascade, reason text not null,
 details text not null default '', status text not null default 'open', created_at timestamptz not null default now(),
 constraint user_reports_not_self check(reporter_id<>target_user_id),
 constraint user_reports_reason_allowed check(reason in ('spam','harassment','inappropriate','impersonation','other')),
 constraint user_reports_details_length check(char_length(details)<=1000),
 constraint user_reports_status_allowed check(status in ('open','reviewing','closed'))
);

create or replace function private.is_room_member(p_room_id uuid) returns boolean language sql stable security definer set search_path=''
as $$ select (select auth.uid()) is not null and exists(select 1 from public.room_members m where m.room_id=p_room_id and m.user_id=(select auth.uid())); $$;
create or replace function private.is_room_owner(p_room_id uuid) returns boolean language sql stable security definer set search_path=''
as $$ select (select auth.uid()) is not null and exists(select 1 from public.room_members m where m.room_id=p_room_id and m.user_id=(select auth.uid()) and m.role='owner'); $$;
create or replace function private.can_join_room(p_room_id uuid) returns boolean language sql stable security definer set search_path=''
as $$ select (select auth.uid()) is not null and (exists(select 1 from public.study_rooms r where r.id=p_room_id and r.status='open' and (r.visibility='public' or r.owner_id=(select auth.uid()))) or exists(select 1 from public.room_invites i where i.room_id=p_room_id and i.invitee_id=(select auth.uid()) and i.status='pending')); $$;
create or replace function private.is_friend(p_other uuid) returns boolean language sql stable security definer set search_path=''
as $$ select (select auth.uid()) is not null and p_other is not null and exists(select 1 from public.friendships f where f.user_low=least((select auth.uid()),p_other) and f.user_high=greatest((select auth.uid()),p_other)); $$;
create or replace function private.is_blocked(p_other uuid) returns boolean language sql stable security definer set search_path=''
as $$ select (select auth.uid()) is not null and p_other is not null and exists(select 1 from public.user_blocks b where (b.blocker_id=(select auth.uid()) and b.blocked_id=p_other) or (b.blocker_id=p_other and b.blocked_id=(select auth.uid()))); $$;

create or replace function private.create_friendship_from_request() returns trigger language plpgsql security definer set search_path=''
as $$ begin
 if old.status='pending' and new.status='accepted' then
  if new.receiver_id<>(select auth.uid()) then raise exception 'only the request recipient can accept'; end if;
  if exists(select 1 from public.user_blocks b where (b.blocker_id=new.sender_id and b.blocked_id=new.receiver_id) or (b.blocker_id=new.receiver_id and b.blocked_id=new.sender_id)) then raise exception 'friendship blocked'; end if;
  insert into public.friendships(user_low,user_high) values(least(new.sender_id,new.receiver_id),greatest(new.sender_id,new.receiver_id)) on conflict do nothing;
 end if; return new; end; $$;
create trigger friend_request_accept_friendship after update of status on public.friend_requests for each row execute function private.create_friendship_from_request();

create or replace function private.add_room_owner_membership() returns trigger language plpgsql security definer set search_path=''
as $$ begin
 if new.owner_id<>(select auth.uid()) then raise exception 'room owner must match current user'; end if;
 insert into public.room_members(room_id,user_id,role) values(new.id,new.owner_id,'owner') on conflict do nothing;
 return new; end; $$;
create trigger study_room_owner_membership after insert on public.study_rooms for each row execute function private.add_room_owner_membership();

create or replace function private.accept_room_invite() returns trigger language plpgsql security definer set search_path=''
as $$ declare member_count integer; room_open boolean; begin
 if old.status='pending' and new.status='accepted' then
  if new.invitee_id<>(select auth.uid()) then raise exception 'only invitee can accept'; end if;
  select r.status='open' into room_open from public.study_rooms r where r.id=new.room_id;
  if coalesce(room_open,false)=false then raise exception 'room is not open'; end if;
  select count(*) into member_count from public.room_members m where m.room_id=new.room_id;
  if member_count >= (select r.max_members from public.study_rooms r where r.id=new.room_id) then raise exception 'room is full'; end if;
  insert into public.room_members(room_id,user_id,role) values(new.room_id,new.invitee_id,'member') on conflict do nothing;
 end if; return new; end; $$;
create trigger room_invite_accept_membership after update of status on public.room_invites for each row execute function private.accept_room_invite();

create or replace function private.guard_friend_request_update() returns trigger language plpgsql set search_path=''
as $$ begin
 if new.sender_id<>old.sender_id or new.receiver_id<>old.receiver_id or new.note<>old.note or new.created_at<>old.created_at then raise exception 'friend request fields are immutable'; end if;
 if old.status<>'pending' then raise exception 'friend request is no longer pending'; end if;
 if (new.status in ('accepted','declined') and old.receiver_id<>(select auth.uid())) or (new.status='cancelled' and old.sender_id<>(select auth.uid())) or new.status not in ('accepted','declined','cancelled') then raise exception 'invalid friend request transition'; end if;
 return new; end; $$;
create trigger friend_request_update_guard before update on public.friend_requests for each row execute function private.guard_friend_request_update();
create or replace function private.guard_room_invite_update() returns trigger language plpgsql set search_path=''
as $$ begin
 if new.room_id<>old.room_id or new.inviter_id<>old.inviter_id or new.invitee_id<>old.invitee_id or new.created_at<>old.created_at then raise exception 'room invite fields are immutable'; end if;
 if old.status<>'pending' or new.status not in ('accepted','declined','cancelled') then raise exception 'invalid room invite transition'; end if;
 if (new.status in ('accepted','declined') and old.invitee_id<>(select auth.uid())) or (new.status='cancelled' and old.inviter_id<>(select auth.uid())) then raise exception 'invalid room invite actor'; end if;
 return new; end; $$;
create trigger room_invite_update_guard before update on public.room_invites for each row execute function private.guard_room_invite_update();

revoke all on all functions in schema private from public, anon;
grant execute on function private.is_room_member(uuid),private.is_room_owner(uuid),private.can_join_room(uuid),private.is_friend(uuid),private.is_blocked(uuid) to authenticated;

alter table public.profiles enable row level security;
drop policy if exists "profile owner access" on public.profiles;
create policy "profiles owner or discoverable read" on public.profiles for select to authenticated using(id=(select auth.uid()) or (discoverable=true and not private.is_blocked(id)));
create policy "profiles owner insert" on public.profiles for insert to authenticated with check(id=(select auth.uid()));
create policy "profiles owner update" on public.profiles for update to authenticated using(id=(select auth.uid())) with check(id=(select auth.uid()));

alter table public.student_preferences enable row level security;
create policy "student preferences owner all" on public.student_preferences for all to authenticated using(user_id=(select auth.uid())) with check(user_id=(select auth.uid()));
alter table public.student_availability enable row level security;
create policy "student availability opt-in read" on public.student_availability for select to authenticated using(user_id=(select auth.uid()) or (share_enabled=true and exists(select 1 from public.profiles p where p.id=user_id and p.discoverable=true) and not private.is_blocked(user_id)));
create policy "student availability owner insert" on public.student_availability for insert to authenticated with check(user_id=(select auth.uid()));
create policy "student availability owner update" on public.student_availability for update to authenticated using(user_id=(select auth.uid())) with check(user_id=(select auth.uid()));
create policy "student availability owner delete" on public.student_availability for delete to authenticated using(user_id=(select auth.uid()));

alter table public.study_sessions enable row level security;
create policy "study sessions owner all" on public.study_sessions for all to authenticated using(user_id=(select auth.uid())) with check(user_id=(select auth.uid()));
alter table public.study_goals enable row level security;
create policy "study goals owner all" on public.study_goals for all to authenticated using(user_id=(select auth.uid())) with check(user_id=(select auth.uid()));

alter table public.user_blocks enable row level security;
create policy "user blocks owner select" on public.user_blocks for select to authenticated using(blocker_id=(select auth.uid()));
create policy "user blocks owner insert" on public.user_blocks for insert to authenticated with check(blocker_id=(select auth.uid()));
create policy "user blocks owner delete" on public.user_blocks for delete to authenticated using(blocker_id=(select auth.uid()));

alter table public.friend_requests enable row level security;
create policy "friend requests participants read" on public.friend_requests for select to authenticated using(sender_id=(select auth.uid()) or receiver_id=(select auth.uid()));
create policy "friend requests sender create" on public.friend_requests for insert to authenticated with check(sender_id=(select auth.uid()) and sender_id<>receiver_id and not private.is_blocked(receiver_id) and exists(select 1 from public.profiles p where p.id=receiver_id and p.discoverable=true));
create policy "friend requests participants update" on public.friend_requests for update to authenticated using((sender_id=(select auth.uid()) or receiver_id=(select auth.uid())) and status='pending') with check((receiver_id=(select auth.uid()) and status in ('accepted','declined')) or (sender_id=(select auth.uid()) and status='cancelled'));
alter table public.friendships enable row level security;
create policy "friendships participants read" on public.friendships for select to authenticated using(user_low=(select auth.uid()) or user_high=(select auth.uid()));
create policy "friendships participants delete" on public.friendships for delete to authenticated using(user_low=(select auth.uid()) or user_high=(select auth.uid()));

alter table public.study_rooms enable row level security;
create policy "study rooms visible to discoverable members" on public.study_rooms for select to authenticated using((visibility='public' and status='open') or owner_id=(select auth.uid()) or private.is_room_member(id));
create policy "study rooms owner create" on public.study_rooms for insert to authenticated with check(owner_id=(select auth.uid()));
create policy "study rooms owner update" on public.study_rooms for update to authenticated using(owner_id=(select auth.uid())) with check(owner_id=(select auth.uid()));
create policy "study rooms owner delete" on public.study_rooms for delete to authenticated using(owner_id=(select auth.uid()));

alter table public.room_members enable row level security;
create policy "room members can see own room participants" on public.room_members for select to authenticated using(private.is_room_member(room_id));
create policy "users can join eligible rooms" on public.room_members for insert to authenticated with check(user_id=(select auth.uid()) and private.can_join_room(room_id));
create policy "users or owners can leave or remove members" on public.room_members for delete to authenticated using(user_id=(select auth.uid()) or private.is_room_owner(room_id));
create policy "members update own presence state" on public.room_members for update to authenticated using(user_id=(select auth.uid()) and private.is_room_member(room_id)) with check(user_id=(select auth.uid()) and private.is_room_member(room_id));

alter table public.room_invites enable row level security;
create policy "room invite participants read" on public.room_invites for select to authenticated using(inviter_id=(select auth.uid()) or invitee_id=(select auth.uid()));
create policy "room members invite students" on public.room_invites for insert to authenticated with check(inviter_id=(select auth.uid()) and private.is_room_member(room_id) and invitee_id<>(select auth.uid()) and not private.is_blocked(invitee_id));
create policy "room invite participants update" on public.room_invites for update to authenticated using((invitee_id=(select auth.uid()) or inviter_id=(select auth.uid())) and status='pending') with check((invitee_id=(select auth.uid()) and status in ('accepted','declined')) or (inviter_id=(select auth.uid()) and status='cancelled'));

alter table public.room_messages enable row level security;
create policy "room members read messages" on public.room_messages for select to authenticated using(private.is_room_member(room_id));
create policy "room members send messages" on public.room_messages for insert to authenticated with check(user_id=(select auth.uid()) and private.is_room_member(room_id));
create policy "authors delete own room messages" on public.room_messages for delete to authenticated using(user_id=(select auth.uid()) and private.is_room_member(room_id));

alter table public.study_posts enable row level security;
create policy "visible posts read" on public.study_posts for select to authenticated using(not private.is_blocked(user_id) and (user_id=(select auth.uid()) or visibility='public' or (visibility='friends' and private.is_friend(user_id))));
create policy "students create own posts" on public.study_posts for insert to authenticated with check(user_id=(select auth.uid()));
create policy "authors update own posts" on public.study_posts for update to authenticated using(user_id=(select auth.uid())) with check(user_id=(select auth.uid()));
create policy "authors delete own posts" on public.study_posts for delete to authenticated using(user_id=(select auth.uid()));

alter table public.post_reactions enable row level security;
create policy "reactions visible with post" on public.post_reactions for select to authenticated using(exists(select 1 from public.study_posts p where p.id=post_id));
create policy "students react to visible posts" on public.post_reactions for insert to authenticated with check(user_id=(select auth.uid()) and exists(select 1 from public.study_posts p where p.id=post_id));
create policy "students remove own reactions" on public.post_reactions for delete to authenticated using(user_id=(select auth.uid()));

alter table public.user_reports enable row level security;
create policy "reporters create reports" on public.user_reports for insert to authenticated with check(reporter_id=(select auth.uid()) and reporter_id<>target_user_id);
create policy "reporters read own reports" on public.user_reports for select to authenticated using(reporter_id=(select auth.uid()));

grant select,insert,update,delete on public.profiles,public.student_preferences,public.student_availability,public.study_sessions,public.study_goals,public.user_blocks,public.friend_requests,public.friendships,public.study_rooms,public.room_members,public.room_invites,public.room_messages,public.study_posts,public.post_reactions,public.user_reports to authenticated;

drop policy if exists "hamterm room presence read" on realtime.messages;
drop policy if exists "hamterm room presence write" on realtime.messages;
create policy "hamterm room presence read" on realtime.messages for select to authenticated using(extension='presence' and exists(select 1 from public.room_members m where m.user_id=(select auth.uid()) and (select realtime.topic())='room:'||m.room_id::text||':presence'));
create policy "hamterm room presence write" on realtime.messages for insert to authenticated with check(extension='presence' and exists(select 1 from public.room_members m join public.student_preferences p on p.user_id=m.user_id where m.user_id=(select auth.uid()) and p.share_presence=true and (select realtime.topic())='room:'||m.room_id::text||':presence'));

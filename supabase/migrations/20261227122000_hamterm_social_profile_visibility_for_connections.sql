
drop policy if exists "profiles owner discoverable or room peers read" on public.profiles;
create policy "profiles owner discoverable friends or room peers read" on public.profiles
for select to authenticated using (
 id=(select auth.uid())
 or (
   not private.is_blocked(id)
   and (
     discoverable=true
     or private.is_roommate(id)
     or private.is_friend(id)
     or exists (
       select 1 from public.friend_requests fr
       where (fr.sender_id=(select auth.uid()) and fr.receiver_id=profiles.id)
          or (fr.receiver_id=(select auth.uid()) and fr.sender_id=profiles.id)
     )
   )
 )
);

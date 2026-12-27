do $$
declare t text;
begin
 foreach t in array array['room_messages','room_members','room_invites','friend_requests','friendships','study_posts','post_reactions'] loop
  if not exists(select 1 from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename=t) then
   execute format('alter publication supabase_realtime add table public.%I',t);
  end if;
 end loop;
end $$;
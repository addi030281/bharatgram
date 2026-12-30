create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  recipient_id uuid not null references public.profiles(id) on delete cascade,
  actor_id uuid references public.profiles(id) on delete set null,
  notification_type text not null check (notification_type in ('follow','like','comment','repost','mention','story_reaction','story_reply')),
  entity_type text,
  entity_id uuid,
  message text not null default '',
  metadata jsonb not null default '{}'::jsonb,
  is_read boolean not null default false,
  created_at timestamptz not null default now()
);

create index if not exists notifications_recipient_created_idx
  on public.notifications (recipient_id, created_at desc);
create index if not exists notifications_unread_idx
  on public.notifications (recipient_id, is_read) where is_read = false;
create unique index if not exists notifications_dedupe_idx
  on public.notifications (recipient_id, actor_id, notification_type, entity_type, entity_id)
  where actor_id is not null;

alter table public.notifications enable row level security;
drop policy if exists "Users can view their own notifications" on public.notifications;
create policy "Users can view their own notifications"
  on public.notifications for select to authenticated
  using ((select auth.uid()) = recipient_id);
drop policy if exists "Users can update their own notifications" on public.notifications;
create policy "Users can update their own notifications"
  on public.notifications for update to authenticated
  using ((select auth.uid()) = recipient_id)
  with check ((select auth.uid()) = recipient_id);
grant select, update on public.notifications to authenticated;

create or replace function public.create_social_notification(
  p_recipient uuid,
  p_actor uuid,
  p_type text,
  p_entity_type text,
  p_entity_id uuid,
  p_message text default '',
  p_metadata jsonb default '{}'::jsonb
) returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if p_recipient is null or p_actor is null or p_recipient = p_actor then
    return;
  end if;
  insert into public.notifications
    (recipient_id, actor_id, notification_type, entity_type, entity_id, message, metadata)
  values
    (p_recipient, p_actor, p_type, p_entity_type, p_entity_id, coalesce(p_message,''), coalesce(p_metadata,'{}'::jsonb))
  on conflict (recipient_id, actor_id, notification_type, entity_type, entity_id)
    where actor_id is not null
  do nothing;
end;
$$;
revoke all on function public.create_social_notification(uuid,uuid,text,text,uuid,text,jsonb) from public, anon, authenticated;

create or replace function public.notify_new_follow()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  perform public.create_social_notification(new.following_id,new.follower_id,'follow','profile',new.follower_id,'started following you','{}'::jsonb);
  return new;
end; $$;
drop trigger if exists notifications_on_follow on public.follows;
create trigger notifications_on_follow after insert on public.follows
for each row execute function public.notify_new_follow();

create or replace function public.notify_new_post_like()
returns trigger language plpgsql security definer set search_path = '' as $$
declare owner_id uuid;
begin
  select p.user_id into owner_id from public.posts p where p.id = new.post_id;
  perform public.create_social_notification(owner_id,new.user_id,'like','post',new.post_id,'liked your post','{}'::jsonb);
  return new;
end; $$;
drop trigger if exists notifications_on_post_like on public.post_likes;
create trigger notifications_on_post_like after insert on public.post_likes
for each row execute function public.notify_new_post_like();

create or replace function public.notify_new_comment()
returns trigger language plpgsql security definer set search_path = '' as $$
declare owner_id uuid;
begin
  select p.user_id into owner_id from public.posts p where p.id = new.post_id;
  perform public.create_social_notification(owner_id,new.user_id,'comment','post',new.post_id,'commented on your post',jsonb_build_object('comment_id',new.id,'comment',left(new.content,240)));
  return new;
end; $$;
drop trigger if exists notifications_on_comment on public.comments;
create trigger notifications_on_comment after insert on public.comments
for each row execute function public.notify_new_comment();

create or replace function public.notify_new_repost()
returns trigger language plpgsql security definer set search_path = '' as $$
declare owner_id uuid;
begin
  select p.user_id into owner_id from public.posts p where p.id = new.post_id;
  perform public.create_social_notification(owner_id,new.user_id,'repost','post',new.post_id,'reshared your post','{}'::jsonb);
  return new;
end; $$;
drop trigger if exists notifications_on_repost on public.reposts;
create trigger notifications_on_repost after insert on public.reposts
for each row execute function public.notify_new_repost();

create or replace function public.notify_story_reaction()
returns trigger language plpgsql security definer set search_path = '' as $$
declare owner_id uuid;
begin
  select s.user_id into owner_id from public.stories s where s.id = new.story_id;
  perform public.create_social_notification(owner_id,new.user_id,'story_reaction','story',new.story_id,'reacted to your story',jsonb_build_object('reaction_type',new.reaction_type));
  return new;
end; $$;
drop trigger if exists notifications_on_story_reaction on public.story_reactions;
create trigger notifications_on_story_reaction after insert on public.story_reactions
for each row execute function public.notify_story_reaction();

create or replace function public.notify_story_reply()
returns trigger language plpgsql security definer set search_path = '' as $$
declare owner_id uuid;
begin
  select s.user_id into owner_id from public.stories s where s.id = new.story_id;
  perform public.create_social_notification(owner_id,new.sender_id,'story_reply','story',new.story_id,'replied to your story',jsonb_build_object('reply',left(new.message,240)));
  return new;
end; $$;
drop trigger if exists notifications_on_story_reply on public.story_replies;
create trigger notifications_on_story_reply after insert on public.story_replies
for each row execute function public.notify_story_reply();

create or replace function public.notify_mentions_in_text()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  mentioned record;
  body_text text;
  actor uuid;
  target_entity uuid;
  target_type text;
begin
  if tg_table_name = 'posts' then
    body_text := coalesce(new.content,'');
    actor := new.user_id;
    target_entity := new.id;
    target_type := 'post';
  else
    body_text := coalesce(new.content,'');
    actor := new.user_id;
    target_entity := new.post_id;
    target_type := 'post';
  end if;

  for mentioned in
    select distinct p.id
    from public.profiles p
    where p.username is not null
      and p.id <> actor
      and body_text ~* ('(^|[^a-zA-Z0-9_])@' || regexp_replace(p.username, '([.\\+*?\\[\\]^$(){}=!<>|:\\-])', '\\\1', 'g') || '([^a-zA-Z0-9_]|$)')
  loop
    perform public.create_social_notification(mentioned.id,actor,'mention',target_type,target_entity,'mentioned you in a post',jsonb_build_object('source_table',tg_table_name));
  end loop;
  return new;
end; $$;
drop trigger if exists notifications_on_post_mention on public.posts;
create trigger notifications_on_post_mention after insert or update of content on public.posts
for each row execute function public.notify_mentions_in_text();
drop trigger if exists notifications_on_comment_mention on public.comments;
create trigger notifications_on_comment_mention after insert or update of content on public.comments
for each row execute function public.notify_mentions_in_text();

do $$
begin
  alter publication supabase_realtime add table public.notifications;
exception when duplicate_object then null;
when undefined_object then null;
end $$;

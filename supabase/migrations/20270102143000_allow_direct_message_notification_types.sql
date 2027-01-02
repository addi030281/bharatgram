-- Permit the notification values used by direct-message notifications.
alter table public.notifications
  drop constraint if exists notifications_type_check;
alter table public.notifications
  add constraint notifications_type_check
  check (type = any (array[
    'follow','like','comment','comment_reply','comment_like',
    'repost','story_reaction','story_reply','mention','message'
  ]::text[]));

alter table public.notifications
  drop constraint if exists notifications_entity_type_check;
alter table public.notifications
  add constraint notifications_entity_type_check
  check (entity_type = any (array[
    'profile','post','story','conversation'
  ]::text[]));

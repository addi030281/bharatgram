drop function if exists public.get_direct_conversations();
create function public.get_direct_conversations()
returns table (
  conversation_id uuid,
  id uuid,
  username text,
  full_name text,
  avatar_url text,
  last_message text,
  last_message_at timestamptz,
  unread_count bigint
)
language sql stable security definer set search_path = public
as $$
  select c.id, p.id, p.username, p.full_name, p.avatar_url,
    case when lm.deleted_at is not null then 'Message deleted' else lm.body end,
    lm.created_at,
    (select count(*) from public.direct_messages unread where unread.conversation_id = c.id and unread.sender_id <> auth.uid() and unread.read_at is null and unread.deleted_at is null)
  from public.direct_conversations c
  join public.profiles p on p.id = case when c.participant_one_id = auth.uid() then c.participant_two_id else c.participant_one_id end
  left join lateral (select m.body, m.created_at, m.deleted_at from public.direct_messages m where m.conversation_id = c.id order by m.created_at desc limit 1) lm on true
  where auth.uid() in (c.participant_one_id, c.participant_two_id)
  order by coalesce(lm.created_at, c.updated_at) desc;
$$;
revoke all on function public.get_direct_conversations() from public;
grant execute on function public.get_direct_conversations() to authenticated;

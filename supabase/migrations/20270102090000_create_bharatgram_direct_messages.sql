create table if not exists public.direct_conversations (
  id uuid primary key default gen_random_uuid(),
  participant_one_id uuid not null references public.profiles(id) on delete cascade,
  participant_two_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint direct_conversations_distinct_participants check (participant_one_id <> participant_two_id),
  constraint direct_conversations_canonical_participants check (participant_one_id < participant_two_id),
  constraint direct_conversations_pair_unique unique (participant_one_id, participant_two_id)
);
create table if not exists public.direct_messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.direct_conversations(id) on delete cascade,
  sender_id uuid not null references public.profiles(id) on delete cascade,
  body text not null check (char_length(btrim(body)) between 1 and 4000),
  created_at timestamptz not null default now(),
  read_at timestamptz,
  deleted_at timestamptz
);
create index if not exists direct_messages_conversation_created_idx on public.direct_messages (conversation_id, created_at);
create index if not exists direct_messages_unread_idx on public.direct_messages (conversation_id, read_at) where read_at is null;
alter table public.direct_conversations enable row level security;
alter table public.direct_messages enable row level security;
create policy "Participants can view direct conversations" on public.direct_conversations for select to authenticated
using (auth.uid() in (participant_one_id, participant_two_id));
create policy "Participants can view direct messages" on public.direct_messages for select to authenticated
using (exists (select 1 from public.direct_conversations c where c.id = direct_messages.conversation_id and auth.uid() in (c.participant_one_id, c.participant_two_id)));
create policy "Participants can send direct messages" on public.direct_messages for insert to authenticated
with check (sender_id = auth.uid() and exists (select 1 from public.direct_conversations c where c.id = direct_messages.conversation_id and auth.uid() in (c.participant_one_id, c.participant_two_id)));

create or replace function public.search_direct_message_people(p_query text)
returns table (id uuid, username text, full_name text, avatar_url text)
language sql stable security definer set search_path = public
as $$
  select p.id, p.username, p.full_name, p.avatar_url from public.profiles p
  where auth.uid() is not null and p.id <> auth.uid()
    and length(btrim(coalesce(p_query, ''))) >= 1
    and (coalesce(p.username, '') ilike '%' || left(btrim(p_query), 50) || '%'
      or coalesce(p.full_name, '') ilike '%' || left(btrim(p_query), 50) || '%')
  order by case when lower(p.username) = lower(btrim(p_query)) then 0 else 1 end, p.username
  limit 20;
$$;

create or replace function public.start_direct_conversation(p_other_user_id uuid)
returns uuid language plpgsql security definer set search_path = public
as $$
declare v_me uuid := auth.uid(); v_one uuid; v_two uuid; v_conversation_id uuid;
begin
  if v_me is null then raise exception 'Authentication required'; end if;
  if p_other_user_id is null or p_other_user_id = v_me then raise exception 'Choose another BharatGram member'; end if;
  if not exists (select 1 from public.profiles p where p.id = p_other_user_id) then raise exception 'BharatGram member not found'; end if;
  if v_me < p_other_user_id then v_one := v_me; v_two := p_other_user_id; else v_one := p_other_user_id; v_two := v_me; end if;
  insert into public.direct_conversations (participant_one_id, participant_two_id) values (v_one, v_two)
  on conflict (participant_one_id, participant_two_id) do update set updated_at = public.direct_conversations.updated_at
  returning id into v_conversation_id;
  return v_conversation_id;
end;
$$;

create or replace function public.get_direct_conversations()
returns table (conversation_id uuid, other_user_id uuid, username text, full_name text, avatar_url text, last_message text, last_message_at timestamptz, unread_count bigint)
language sql stable security definer set search_path = public
as $$
  select c.id, p.id, p.username, p.full_name, p.avatar_url, lm.body, lm.created_at,
    (select count(*) from public.direct_messages unread where unread.conversation_id = c.id and unread.sender_id <> auth.uid() and unread.read_at is null and unread.deleted_at is null)
  from public.direct_conversations c
  join public.profiles p on p.id = case when c.participant_one_id = auth.uid() then c.participant_two_id else c.participant_one_id end
  left join lateral (select m.body, m.created_at from public.direct_messages m where m.conversation_id = c.id order by m.created_at desc limit 1) lm on true
  where auth.uid() in (c.participant_one_id, c.participant_two_id)
  order by coalesce(lm.created_at, c.updated_at) desc;
$$;

create or replace function public.mark_direct_conversation_read(p_conversation_id uuid)
returns void language plpgsql security definer set search_path = public
as $$
begin
  if not exists (select 1 from public.direct_conversations c where c.id = p_conversation_id and auth.uid() in (c.participant_one_id, c.participant_two_id)) then raise exception 'Conversation not found'; end if;
  update public.direct_messages set read_at = now() where conversation_id = p_conversation_id and sender_id <> auth.uid() and read_at is null;
end;
$$;

create or replace function public.delete_direct_message(p_message_id uuid)
returns void language plpgsql security definer set search_path = public
as $$
begin
  update public.direct_messages set deleted_at = now() where id = p_message_id and sender_id = auth.uid() and deleted_at is null;
  if not found then raise exception 'Message could not be deleted'; end if;
end;
$$;

revoke all on function public.search_direct_message_people(text) from public;
revoke all on function public.start_direct_conversation(uuid) from public;
revoke all on function public.get_direct_conversations() from public;
revoke all on function public.mark_direct_conversation_read(uuid) from public;
revoke all on function public.delete_direct_message(uuid) from public;
grant execute on function public.search_direct_message_people(text) to authenticated;
grant execute on function public.start_direct_conversation(uuid) to authenticated;
grant execute on function public.get_direct_conversations() to authenticated;
grant execute on function public.mark_direct_conversation_read(uuid) to authenticated;
grant execute on function public.delete_direct_message(uuid) to authenticated;

do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
    and not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'direct_messages') then
    alter publication supabase_realtime add table public.direct_messages;
  end if;
end $$;

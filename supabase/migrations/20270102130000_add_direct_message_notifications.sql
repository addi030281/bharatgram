-- Create an in-app notification whenever a new direct message is sent.
-- The notification is addressed only to the other participant in the conversation.
create or replace function public.notify_direct_message_recipient()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  recipient uuid;
begin
  if new.deleted_at is not null then
    return new;
  end if;

  select case
    when c.participant_one_id = new.sender_id then c.participant_two_id
    else c.participant_one_id
  end
  into recipient
  from public.direct_conversations c
  where c.id = new.conversation_id
    and (c.participant_one_id = new.sender_id or c.participant_two_id = new.sender_id);

  if recipient is not null and recipient <> new.sender_id then
    insert into public.notifications (
      recipient_id,
      actor_id,
      type,
      entity_type,
      entity_id,
      source_id,
      data,
      is_read
    )
    values (
      recipient,
      new.sender_id,
      'message',
      'conversation',
      new.conversation_id,
      new.id,
      jsonb_build_object('preview', left(new.body, 120)),
      false
    );
  end if;

  return new;
end;
$$;

revoke all on function public.notify_direct_message_recipient() from public, anon, authenticated;

drop trigger if exists notify_direct_message_recipient on public.direct_messages;
create trigger notify_direct_message_recipient
after insert on public.direct_messages
for each row
execute function public.notify_direct_message_recipient();

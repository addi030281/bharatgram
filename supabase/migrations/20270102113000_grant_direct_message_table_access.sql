-- Keep row access restricted by the existing participant-only RLS policies.
-- These SQL privileges allow PostgREST to execute the permitted operations.
grant select on table public.direct_conversations to authenticated;
grant select, insert on table public.direct_messages to authenticated;

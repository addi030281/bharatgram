-- PostgREST resolves RPC execution through its authenticator role.
-- The function itself returns no rows unless auth.uid() is present.
grant execute on function public.search_direct_message_people(text) to authenticator, authenticated;

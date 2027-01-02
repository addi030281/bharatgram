-- Improve the BharatGram new-message member picker.
-- Return a small suggested list when the search field is empty, and rank exact/prefix matches first.
create or replace function public.search_direct_message_people(p_query text)
returns table (id uuid, username text, full_name text, avatar_url text)
language sql
stable
security definer
set search_path = ''
as $function$
  select p.id, p.username, p.full_name, p.avatar_url
  from public.profiles as p
  where (select auth.uid()) is not null
    and p.id <> (select auth.uid())
    and (
      coalesce(pg_catalog.btrim(p_query), '') = ''
      or coalesce(p.username, '') ilike '%' || pg_catalog.left(pg_catalog.btrim(p_query), 50) || '%'
      or coalesce(p.full_name, '') ilike '%' || pg_catalog.left(pg_catalog.btrim(p_query), 50) || '%'
    )
  order by
    case
      when coalesce(pg_catalog.btrim(p_query), '') = '' then 1
      when pg_catalog.lower(p.username) = pg_catalog.lower(pg_catalog.btrim(p_query)) then 0
      when pg_catalog.lower(p.username) like pg_catalog.lower(pg_catalog.btrim(p_query)) || '%' then 1
      when pg_catalog.lower(p.full_name) like pg_catalog.lower(pg_catalog.btrim(p_query)) || '%' then 2
      else 3
    end,
    p.username
  limit 20;
$function$;

revoke all on function public.search_direct_message_people(text) from public, anon;
grant execute on function public.search_direct_message_people(text) to authenticated;

-- Count photo/text impressions once per viewer and video/reel plays per qualifying playback.
-- Existing post_views rows are preserved as historical unique impressions.

create table if not exists public.post_view_events (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references public.posts(id) on delete cascade,
  media_id uuid not null references public.post_media(id) on delete cascade,
  viewer_id uuid not null references auth.users(id) on delete cascade,
  play_id uuid not null,
  event_type text not null default 'play' check (event_type = 'play'),
  created_at timestamptz not null default now(),
  constraint post_view_events_play_unique unique (post_id, viewer_id, play_id)
);

create index if not exists post_view_events_post_created_idx
  on public.post_view_events (post_id, created_at desc);

alter table public.post_view_events enable row level security;
revoke all on table public.post_view_events from anon, authenticated;

create or replace function public.record_post_impression(p_post_id uuid)
returns boolean
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_viewer_id uuid := auth.uid();
  v_inserted integer;
begin
  if v_viewer_id is null then
    raise exception 'Authentication required' using errcode = '28000';
  end if;

  if not exists (
    select 1 from public.posts p
    where p.id = p_post_id and p.user_id <> v_viewer_id
  ) then
    return false;
  end if;

  insert into public.post_views (post_id, viewer_id)
  values (p_post_id, v_viewer_id)
  on conflict (post_id, viewer_id) do nothing;

  get diagnostics v_inserted = row_count;
  return v_inserted > 0;
end;
$function$;

create or replace function public.record_post_play(
  p_post_id uuid,
  p_media_id uuid,
  p_play_id uuid
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_viewer_id uuid := auth.uid();
  v_inserted integer;
begin
  if v_viewer_id is null then
    raise exception 'Authentication required' using errcode = '28000';
  end if;

  if not exists (
    select 1
    from public.posts p
    join public.post_media pm on pm.post_id = p.id
    where p.id = p_post_id
      and pm.id = p_media_id
      and pm.media_type = 'video'
      and p.post_type in ('video', 'reel')
      and p.user_id <> v_viewer_id
  ) then
    return false;
  end if;

  -- Server-side rate limit: a viewer cannot record more than one play
  -- for the same post within 2.5 seconds, even by calling the RPC directly.
  if exists (
    select 1
    from public.post_view_events pve
    where pve.post_id = p_post_id
      and pve.viewer_id = v_viewer_id
      and pve.created_at > now() - interval '2.5 seconds'
  ) then
    return false;
  end if;

  insert into public.post_view_events (
    post_id, media_id, viewer_id, play_id, event_type
  )
  values (p_post_id, p_media_id, v_viewer_id, p_play_id, 'play')
  on conflict (post_id, viewer_id, play_id) do nothing;

  get diagnostics v_inserted = row_count;

  if v_inserted > 0 then
    insert into public.post_views (post_id, viewer_id)
    values (p_post_id, v_viewer_id)
    on conflict (post_id, viewer_id) do nothing;
  end if;

  return v_inserted > 0;
end;
$function$;

create or replace function public.get_post_view_counts(p_post_ids uuid[])
returns table(post_id uuid, view_count bigint)
language sql
stable
security definer
set search_path = ''
as $function$
  select
    p.id as post_id,
    case
      when p.post_type in ('video', 'reel') then
        coalesce(play_counts.play_count, 0) +
        coalesce(legacy_counts.legacy_view_count, 0)
      else coalesce(unique_counts.viewer_count, 0)
    end as view_count
  from public.posts p
  left join lateral (
    select count(*)::bigint as play_count
    from public.post_view_events pve
    where pve.post_id = p.id
  ) play_counts on true
  left join lateral (
    select count(*)::bigint as legacy_view_count
    from public.post_views pv
    where pv.post_id = p.id
      and not exists (
        select 1 from public.post_view_events pve
        where pve.post_id = pv.post_id
          and pve.viewer_id = pv.viewer_id
      )
  ) legacy_counts on true
  left join lateral (
    select count(*)::bigint as viewer_count
    from public.post_views pv
    where pv.post_id = p.id
  ) unique_counts on true
  where p.id = any(p_post_ids);
$function$;

revoke all on function public.record_post_impression(uuid) from public, anon;
revoke all on function public.record_post_play(uuid, uuid, uuid) from public, anon;
revoke all on function public.get_post_view_counts(uuid[]) from public, anon;

grant execute on function public.record_post_impression(uuid) to authenticated;
grant execute on function public.record_post_play(uuid, uuid, uuid) to authenticated;
grant execute on function public.get_post_view_counts(uuid[]) to authenticated, service_role;

-- Count photo/text impressions once per viewer and video/reel plays per qualifying playback.
-- The migration is additive: existing unique post-view records are preserved.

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

create index if not exists post_view_events_viewer_created_idx
  on public.post_view_events (viewer_id, created_at desc);

alter table public.post_view_events enable row level security;

revoke all on table public.post_view_events from anon, authenticated;
grant insert on table public.post_view_events to authenticated;

drop policy if exists "Users can record qualifying video plays" on public.post_view_events;
create policy "Users can record qualifying video plays"
  on public.post_view_events
  for insert
  to authenticated
  with check (
    viewer_id = (select auth.uid())
    and exists (
      select 1
      from public.posts p
      where p.id = post_id
        and p.user_id <> (select auth.uid())
        and p.post_type in ('video', 'reel')
    )
    and exists (
      select 1
      from public.post_media pm
      where pm.id = media_id
        and pm.post_id = post_id
        and pm.media_type = 'video'
    )
  );

-- The previous policy existed, but the authenticated role did not have the
-- table-level INSERT grant required to reach it through the Supabase Data API.
grant insert on table public.post_views to authenticated;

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
        greatest(
          coalesce(play_counts.play_count, 0),
          coalesce(unique_counts.viewer_count, 0)
        )
      else coalesce(unique_counts.viewer_count, 0)
    end as view_count
  from public.posts p
  left join lateral (
    select count(*)::bigint as play_count
    from public.post_view_events pve
    where pve.post_id = p.id
  ) play_counts on true
  left join lateral (
    select count(*)::bigint as viewer_count
    from public.post_views pv
    where pv.post_id = p.id
  ) unique_counts on true
  where p.id = any(p_post_ids);
$function$;

revoke all on function public.get_post_view_counts(uuid[]) from public, anon;
grant execute on function public.get_post_view_counts(uuid[]) to authenticated, service_role;

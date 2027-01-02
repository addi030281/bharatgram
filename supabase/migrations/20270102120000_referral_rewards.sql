-- BharatGram Referral & Rewards
-- Adds a referral ledger and server-side qualification checks.
-- Qualification: verified email + completed profile + at least one published post.
-- Reward: 5 stars per qualifying referral; 1 star = INR 5; total INR 25.

create table if not exists public.referral_codes (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  code text not null unique,
  created_at timestamptz not null default now()
);

create table if not exists public.referrals (
  id uuid primary key default gen_random_uuid(),
  referrer_id uuid not null references public.profiles(id) on delete restrict,
  referred_user_id uuid not null unique references public.profiles(id) on delete cascade,
  referral_code text not null,
  status text not null default 'pending' check (status in ('pending', 'qualified')),
  reward_stars integer not null default 5 check (reward_stars = 5),
  reward_value_inr integer not null default 25 check (reward_value_inr = 25),
  email_verified_at timestamptz,
  profile_completed_at timestamptz,
  first_post_at timestamptz,
  created_at timestamptz not null default now(),
  qualified_at timestamptz,
  constraint referrals_not_self check (referrer_id <> referred_user_id)
);

create index if not exists referrals_referrer_created_idx
  on public.referrals (referrer_id, created_at desc);

alter table public.referral_codes enable row level security;
alter table public.referrals enable row level security;

drop policy if exists "Users can view their own referral code" on public.referral_codes;
create policy "Users can view their own referral code"
  on public.referral_codes for select to authenticated
  using (user_id = (select auth.uid()));

drop policy if exists "Referrers can view their own referrals" on public.referrals;
create policy "Referrers can view their own referrals"
  on public.referrals for select to authenticated
  using (referrer_id = (select auth.uid()));

revoke all on public.referral_codes from anon, authenticated;
grant select on public.referral_codes to authenticated;
revoke all on public.referrals from anon, authenticated;
grant select on public.referrals to authenticated;

create or replace function public.refresh_referral_qualification(p_referred_user_id uuid)
returns void
language plpgsql
security definer
set search_path = public, auth, pg_temp
as $$
declare
  v_email_verified_at timestamptz;
  v_profile_completed_at timestamptz;
  v_first_post_at timestamptz;
begin
  select u.email_confirmed_at
    into v_email_verified_at
  from auth.users u
  where u.id = p_referred_user_id;

  select
    case
      when nullif(btrim(p.full_name), '') is not null
       and nullif(btrim(p.username), '') is not null
       and nullif(btrim(p.mobile_number), '') is not null
       and nullif(btrim(p.avatar_url), '') is not null
       and nullif(btrim(p.bio), '') is not null
      then now()
      else null
    end
    into v_profile_completed_at
  from public.profiles p
  where p.id = p_referred_user_id;

  select min(p.created_at)
    into v_first_post_at
  from public.posts p
  where p.user_id = p_referred_user_id;

  update public.referrals r
  set
    email_verified_at = coalesce(r.email_verified_at, v_email_verified_at),
    profile_completed_at = coalesce(r.profile_completed_at, v_profile_completed_at),
    first_post_at = coalesce(r.first_post_at, v_first_post_at),
    status = case
      when r.qualified_at is not null
        or (v_email_verified_at is not null
            and v_profile_completed_at is not null
            and v_first_post_at is not null)
      then 'qualified'
      else 'pending'
    end,
    qualified_at = coalesce(
      r.qualified_at,
      case
        when v_email_verified_at is not null
         and v_profile_completed_at is not null
         and v_first_post_at is not null
        then now()
        else null
      end
    )
  where r.referred_user_id = p_referred_user_id
    and r.qualified_at is null;
end;
$$;

revoke all on function public.refresh_referral_qualification(uuid) from public, anon, authenticated;

create or replace function public.handle_referral_profile_created()
returns trigger
language plpgsql
security definer
set search_path = public, auth, pg_temp
as $$
declare
  v_referral_code text;
  v_referrer_id uuid;
begin
  insert into public.referral_codes (user_id, code)
  values (
    new.id,
    upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 10))
  )
  on conflict (user_id) do nothing;

  select u.raw_user_meta_data ->> 'referral_code'
    into v_referral_code
  from auth.users u
  where u.id = new.id;

  if nullif(btrim(v_referral_code), '') is not null then
    select rc.user_id
      into v_referrer_id
    from public.referral_codes rc
    where rc.code = upper(btrim(v_referral_code));

    if v_referrer_id is not null and v_referrer_id <> new.id then
      insert into public.referrals (referrer_id, referred_user_id, referral_code)
      values (v_referrer_id, new.id, upper(btrim(v_referral_code)))
      on conflict (referred_user_id) do nothing;

      perform public.refresh_referral_qualification(new.id);
    end if;
  end if;

  return new;
end;
$$;

drop trigger if exists on_profile_referral_created on public.profiles;
create trigger on_profile_referral_created
  after insert on public.profiles
  for each row execute function public.handle_referral_profile_created();

create or replace function public.handle_referral_profile_updated()
returns trigger
language plpgsql
security definer
set search_path = public, auth, pg_temp
as $$
begin
  perform public.refresh_referral_qualification(new.id);
  return new;
end;
$$;

drop trigger if exists on_referral_profile_updated on public.profiles;
create trigger on_referral_profile_updated
  after update of full_name, username, mobile_number, avatar_url, bio
  on public.profiles
  for each row execute function public.handle_referral_profile_updated();

create or replace function public.handle_referral_post_created()
returns trigger
language plpgsql
security definer
set search_path = public, auth, pg_temp
as $$
begin
  perform public.refresh_referral_qualification(new.user_id);
  return new;
end;
$$;

drop trigger if exists on_referral_post_created on public.posts;
create trigger on_referral_post_created
  after insert on public.posts
  for each row execute function public.handle_referral_post_created();

create or replace function public.handle_referral_email_verified()
returns trigger
language plpgsql
security definer
set search_path = public, auth, pg_temp
as $$
begin
  if old.email_confirmed_at is distinct from new.email_confirmed_at
     and new.email_confirmed_at is not null then
    perform public.refresh_referral_qualification(new.id);
  end if;
  return new;
end;
$$;

drop trigger if exists on_referral_email_verified on auth.users;
create trigger on_referral_email_verified
  after update of email_confirmed_at on auth.users
  for each row execute function public.handle_referral_email_verified();

-- Backfill referral codes for existing BharatGram profiles.
insert into public.referral_codes (user_id, code)
select
  p.id,
  upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 10))
from public.profiles p
on conflict (user_id) do nothing;

create or replace function public.get_my_referral_dashboard()
returns jsonb
language plpgsql
security definer
set search_path = public, auth, pg_temp
as $$
declare
  v_user_id uuid := auth.uid();
  v_code text;
  v_result jsonb;
begin
  if v_user_id is null then
    raise exception 'Authentication required';
  end if;

  insert into public.referral_codes (user_id, code)
  values (
    v_user_id,
    upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 10))
  )
  on conflict (user_id) do nothing;

  select rc.code into v_code
  from public.referral_codes rc
  where rc.user_id = v_user_id;

  select jsonb_build_object(
    'referral_code', v_code,
    'total_invites', count(r.id),
    'successful_referrals', count(r.id) filter (where r.status = 'qualified'),
    'pending_referrals', count(r.id) filter (where r.status = 'pending'),
    'total_stars', coalesce(sum(r.reward_stars) filter (where r.status = 'qualified'), 0),
    'total_reward_inr', coalesce(sum(r.reward_value_inr) filter (where r.status = 'qualified'), 0),
    'referrals', coalesce(
      jsonb_agg(
        jsonb_build_object(
          'id', r.id,
          'username', p.username,
          'full_name', p.full_name,
          'status', r.status,
          'created_at', r.created_at,
          'qualified_at', r.qualified_at,
          'reward_stars', case when r.status = 'qualified' then r.reward_stars else 0 end,
          'reward_value_inr', case when r.status = 'qualified' then r.reward_value_inr else 0 end
        )
        order by r.created_at desc
      ) filter (where r.id is not null),
      '[]'::jsonb
    )
  )
  into v_result
  from public.referrals r
  left join public.profiles p on p.id = r.referred_user_id
  where r.referrer_id = v_user_id;

  return coalesce(v_result, jsonb_build_object(
    'referral_code', v_code,
    'total_invites', 0,
    'successful_referrals', 0,
    'pending_referrals', 0,
    'total_stars', 0,
    'total_reward_inr', 0,
    'referrals', '[]'::jsonb
  ));
end;
$$;

revoke all on function public.get_my_referral_dashboard() from public, anon;
grant execute on function public.get_my_referral_dashboard() to authenticated;

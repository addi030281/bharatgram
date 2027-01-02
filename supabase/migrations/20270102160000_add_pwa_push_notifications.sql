-- BharatGram PWA Web Push subscriptions and notification delivery.
create schema if not exists extensions;
create extension if not exists pg_net with schema extensions;

-- VAPID and webhook secrets are provisioned separately; never commit private keys.

create table if not exists public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  endpoint text not null unique,
  p256dh text not null,
  auth text not null,
  expiration_time bigint,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists push_subscriptions_user_id_idx
  on public.push_subscriptions(user_id);

alter table public.push_subscriptions enable row level security;

drop policy if exists "Users manage their own push subscriptions" on public.push_subscriptions;
create policy "Users manage their own push subscriptions"
  on public.push_subscriptions
  for all
  to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

grant select, insert, update, delete on public.push_subscriptions to authenticated;

create or replace function public.get_bharatgram_push_config(p_hook_secret text default null)
returns jsonb
language plpgsql
security definer
set search_path = public, vault, pg_temp
as $$
declare
  v_public_key text;
  v_private_key text;
  v_hook_secret text;
begin
  select decrypted_secret into v_public_key
  from vault.decrypted_secrets
  where name = 'bharatgram_vapid_public_key'
  order by created_at desc
  limit 1;

  if p_hook_secret is null then
    return jsonb_build_object('vapid_public_key', v_public_key);
  end if;

  select decrypted_secret into v_hook_secret
  from vault.decrypted_secrets
  where name = 'bharatgram_push_webhook_secret'
  order by created_at desc
  limit 1;

  if v_hook_secret is null or p_hook_secret <> v_hook_secret then
    return null;
  end if;

  select decrypted_secret into v_private_key
  from vault.decrypted_secrets
  where name = 'bharatgram_vapid_private_key'
  order by created_at desc
  limit 1;

  return jsonb_build_object(
    'vapid_public_key', v_public_key,
    'vapid_private_key', v_private_key
  );
end;
$$;

revoke all on function public.get_bharatgram_push_config(text) from public, anon, authenticated;
grant execute on function public.get_bharatgram_push_config(text) to service_role;

create or replace function public.dispatch_bharatgram_push_notification()
returns trigger
language plpgsql
security definer
set search_path = public, vault, net, pg_temp
as $$
declare
  v_hook_secret text;
  v_anon_key text;
begin
  select decrypted_secret into v_hook_secret
  from vault.decrypted_secrets
  where name = 'bharatgram_push_webhook_secret'
  order by created_at desc
  limit 1;

  select decrypted_secret into v_anon_key
  from vault.decrypted_secrets
  where name = 'bharatgram_supabase_publishable_key'
  order by created_at desc
  limit 1;

  if v_hook_secret is null or v_hook_secret = '' or v_anon_key is null then
    return new;
  end if;

  perform net.http_post(
    url := 'https://pjoptcsgvrdiuertcgvw.supabase.co/functions/v1/bharatgram-push',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'apikey', v_anon_key,
      'x-bharatgram-hook-secret', v_hook_secret
    ),
    body := jsonb_build_object('notification_id', new.id)
  );

  return new;
end;
$$;

drop trigger if exists dispatch_bharatgram_push_after_notification on public.notifications;
create trigger dispatch_bharatgram_push_after_notification
  after insert on public.notifications
  for each row execute function public.dispatch_bharatgram_push_notification();

revoke all on function public.dispatch_bharatgram_push_notification() from public, anon, authenticated;

# BharatGram PWA push notifications — deployment setup

The application code supports push notifications for every row inserted into `public.notifications`. The existing activity triggers cover follows, post likes, comments/replies, comment likes, reposts, mentions, story reactions/replies and direct messages.

## One-time secure setup

The private VAPID key and webhook secret must never be committed to GitHub or placed in client-side environment variables.

1. Generate a VAPID key pair in a trusted terminal:
   ```bash
   npx web-push generate-vapid-keys
   ```
2. Generate a separate webhook secret:
   ```bash
   openssl rand -hex 32
   ```
3. After applying the migration, open Supabase SQL Editor and create the three Vault secrets. Replace the placeholders locally; do not paste real secret values into GitHub:
   ```sql
   select vault.create_secret('<VAPID_PUBLIC_KEY>', 'bharatgram_vapid_public_key', 'BharatGram Web Push public VAPID key');
   select vault.create_secret('<VAPID_PRIVATE_KEY>', 'bharatgram_vapid_private_key', 'BharatGram Web Push private VAPID key');
   select vault.create_secret('<RANDOM_WEBHOOK_SECRET>', 'bharatgram_push_webhook_secret', 'Authenticates the database-to-push-function webhook');
   ```
4. Deploy `supabase/functions/bharatgram-push/index.ts` as the `bharatgram-push` Edge Function with JWT verification disabled. The function validates its private webhook header against the Vault secret using the service-role client. Supabase supplies `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` to the Edge Function runtime.
5. Apply migration `20270102160000_add_pwa_push_notifications.sql`.
6. Test with two separate BharatGram accounts and two Android devices: enable notifications on the recipient device, then test direct messages, likes, comments, follows, reposts, mentions and story activity. Verify alerts while BharatGram is backgrounded and fully closed.

The VAPID public key is returned to the browser by the Edge Function. The private key and webhook secret remain in Supabase Vault. The database trigger sends only a notification ID to the Edge Function; the function securely retrieves the notification and recipient subscriptions.

## Browser behaviour

The user must tap **Enable notifications** on the BharatGram Notifications page and grant Chrome permission. The service worker displays push alerts and opens the related BharatGram screen when tapped. The app badge is updated from the unread notification count where the Android launcher/browser supports the Badging API. Android launcher dots and numeric badges are device-dependent.

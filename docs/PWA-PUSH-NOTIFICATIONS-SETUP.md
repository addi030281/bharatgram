# BharatGram PWA push notifications — deployment setup

The application code supports push notifications for every row inserted into `public.notifications`. That includes the existing follow, like, comment/reply, comment-like, repost, mention, story reaction/reply and direct-message activity triggers.

## Required one-time secrets

Do not commit these values or place them in client-side environment variables.

1. Generate a VAPID key pair with `npx web-push generate-vapid-keys`.
2. Create three Supabase Vault secrets with these exact names:
   - `bharatgram_vapid_public_key` — the generated public key.
   - `bharatgram_vapid_private_key` — the generated private key.
   - `bharatgram_push_webhook_secret` — a new long random secret (at least 32 random bytes).
3. Deploy the Supabase Edge Function in `supabase/functions/bharatgram-push` with JWT verification disabled. The function validates the private webhook header against the Vault secret using the service-role client. Supabase supplies `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` to the Edge Function runtime.
4. Apply the migration `20270102160000_add_pwa_push_notifications.sql`.
5. Test with two separate BharatGram accounts and two Android devices: enable notifications on the recipient device, send a direct message and test like, comment, follow, repost, mention and story activity. Verify alerts while BharatGram is backgrounded and closed.

The VAPID public key is returned to the browser by the Edge Function. The private key and webhook secret remain in Supabase Vault. The notification trigger only dispatches a notification ID; the Edge Function retrieves the corresponding notification and recipient subscriptions securely.

## Browser behaviour

The user must tap **Enable notifications** on the BharatGram Notifications page and grant Chrome permission. The service worker displays push alerts and opens the related BharatGram screen when tapped. The app badge is updated from the unread notification count where the Android launcher/browser supports the Badging API. Android launcher dots and numeric badges are device-dependent.

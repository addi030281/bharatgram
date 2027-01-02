import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import webpush from "npm:web-push@3.6.7";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-bharatgram-hook-secret",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
};

const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const supabase = createClient(supabaseUrl, serviceRoleKey, {
  auth: { autoRefreshToken: false, persistSession: false },
});

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

function notificationCopy(type: string, actor: string, data: Record<string, unknown> | null) {
  const preview = typeof data?.preview === "string" ? data.preview : "";
  const messages: Record<string, string> = {
    follow: "started following you.",
    like: "liked your post.",
    comment: preview ? `commented: “${preview}”` : "commented on your post.",
    comment_reply: preview ? `replied to your comment: “${preview}”` : "replied to your comment.",
    comment_like: "liked your comment.",
    repost: "reshared your post.",
    mention: "mentioned you.",
    story_reaction: "reacted to your story.",
    story_reply: preview ? `replied to your story: “${preview}”` : "replied to your story.",
    message: preview ? `sent you a message: “${preview}”` : "sent you a message.",
  };
  return `${actor} ${messages[type] || "interacted with you."}`;
}

function notificationUrl(type: string, entityType: string, entityId: string | null) {
  if (type === "message") return "/messages";
  if (entityType === "profile" && entityId) return `/profile`;
  if (entityType === "post" && entityId) return `/feed#post-${entityId}`;
  if (entityType === "story") return "/feed";
  return "/notifications";
}

Deno.serve(async (request) => {
  if (request.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });

  if (request.method === "GET") {
    const { data, error } = await supabase.rpc("get_bharatgram_push_config", { p_hook_secret: null });
    if (error || !data?.vapid_public_key) return json({ error: "Push notifications are not configured." }, 503);
    return json({ publicKey: data.vapid_public_key });
  }

  if (request.method !== "POST") return json({ error: "Method not allowed." }, 405);

  const hookSecret = request.headers.get("x-bharatgram-hook-secret");
  if (!hookSecret) return json({ error: "Unauthorized." }, 401);

  const { data: config, error: configError } = await supabase.rpc(
    "get_bharatgram_push_config",
    { p_hook_secret: hookSecret },
  );
  if (configError || !config?.vapid_private_key || !config?.vapid_public_key) {
    return json({ error: "Unauthorized." }, 401);
  }

  let body: { notification_id?: string };
  try {
    body = await request.json();
  } catch {
    return json({ error: "Invalid request body." }, 400);
  }
  if (!body.notification_id) return json({ error: "Missing notification id." }, 400);

  const { data: notification, error: notificationError } = await supabase
    .from("notifications")
    .select("id, recipient_id, actor_id, type, entity_type, entity_id, data, actor:profiles!notifications_actor_id_fkey(full_name, username)")
    .eq("id", body.notification_id)
    .maybeSingle();

  if (notificationError || !notification) return json({ error: "Notification not found." }, 404);

  const { data: subscriptions, error: subscriptionError } = await supabase
    .from("push_subscriptions")
    .select("endpoint, p256dh, auth")
    .eq("user_id", notification.recipient_id);

  if (subscriptionError) return json({ error: "Could not load push subscriptions." }, 500);
  if (!subscriptions?.length) return json({ sent: 0 });

  const actor = Array.isArray(notification.actor) ? notification.actor[0] : notification.actor;
  const actorName = actor?.full_name || actor?.username || "Someone";
  const payload = JSON.stringify({
    title: "BharatGram",
    body: notificationCopy(notification.type, actorName, notification.data),
    url: notificationUrl(notification.type, notification.entity_type, notification.entity_id),
    tag: `bharatgram-${notification.id}`,
    icon: "/brand/icon%20logo.png.png",
    badge: "/brand/icon%20logo.png.png",
  });

  webpush.setVapidDetails(
    Deno.env.get("BHARATGRAM_VAPID_SUBJECT") || "mailto:support@thebharatgram.com",
    config.vapid_public_key,
    config.vapid_private_key,
  );

  let sent = 0;
  const expired: string[] = [];
  await Promise.all(subscriptions.map(async (subscription) => {
    try {
      await webpush.sendNotification({
        endpoint: subscription.endpoint,
        keys: { p256dh: subscription.p256dh, auth: subscription.auth },
      }, payload, { TTL: 3600 });
      sent += 1;
    } catch (error) {
      const statusCode = (error as { statusCode?: number })?.statusCode;
      if (statusCode === 404 || statusCode === 410) expired.push(subscription.endpoint);
      else console.error("BharatGram push delivery failed:", statusCode || error);
    }
  }));

  if (expired.length) {
    await supabase.from("push_subscriptions").delete().in("endpoint", expired);
  }

  return json({ sent, removedExpired: expired.length });
});

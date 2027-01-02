"use client";

import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";

type PushStatus = "checking" | "unsupported" | "default" | "denied" | "enabled" | "error";

function decodeVapidKey(value: string) {
  const padding = "=".repeat((4 - (value.length % 4)) % 4);
  const base64 = (value + padding).replace(/-/g, "+").replace(/_/g, "/");
  const raw = window.atob(base64);
  return Uint8Array.from(raw, (character) => character.charCodeAt(0));
}

export default function PushNotificationSettings() {
  const [status, setStatus] = useState<PushStatus>("checking");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  useEffect(() => {
    let active = true;
    async function check() {
      if (!("serviceWorker" in navigator) || !("PushManager" in window) || !("Notification" in window)) {
        if (active) setStatus("unsupported");
        return;
      }
      if (Notification.permission === "denied") {
        if (active) setStatus("denied");
        return;
      }
      try {
        const registration = await navigator.serviceWorker.register("/sw.js");
        const subscription = await registration.pushManager.getSubscription();
        if (active) setStatus(subscription ? "enabled" : "default");
      } catch {
        if (active) setStatus("error");
      }
    }
    void check();
    return () => { active = false; };
  }, []);

  async function enableNotifications() {
    if (busy) return;
    setBusy(true);
    setMessage("");
    try {
      if (!("serviceWorker" in navigator) || !("PushManager" in window) || !("Notification" in window)) {
        setStatus("unsupported");
        return;
      }

      const permission = Notification.permission === "granted"
        ? "granted"
        : await Notification.requestPermission();
      if (permission !== "granted") {
        setStatus(permission === "denied" ? "denied" : "default");
        setMessage(permission === "denied"
          ? "Notifications are blocked in your browser settings. Allow them for BharatGram there."
          : "Please allow notifications to enable phone alerts.");
        return;
      }

      const { data: auth, error: authError } = await supabase.auth.getUser();
      if (authError || !auth.user) {
        setMessage("Please log in before enabling notifications.");
        return;
      }

      const registration = await navigator.serviceWorker.register("/sw.js");
      await navigator.serviceWorker.ready;
      let subscription = await registration.pushManager.getSubscription();

      if (!subscription) {
        const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
        if (!supabaseUrl) throw new Error("BharatGram notification service is not configured.");
        const configResponse = await fetch(`${supabaseUrl}/functions/v1/bharatgram-push`, {\n          headers: { apikey: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || "" },\n        });
        if (!configResponse.ok) throw new Error("Push notifications are not configured on the server yet.");
        const config = await configResponse.json() as { publicKey?: string };
        if (!config.publicKey) throw new Error("The push notification key is not configured yet.");
        subscription = await registration.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: decodeVapidKey(config.publicKey),
        });
      }

      const serialized = subscription.toJSON();
      const p256dh = serialized.keys?.p256dh;
      const authKey = serialized.keys?.auth;
      if (!subscription.endpoint || !p256dh || !authKey) {
        throw new Error("Your phone did not return a complete push subscription. Please try again.");
      }

      const { error: saveError } = await supabase.from("push_subscriptions").upsert({
        user_id: auth.user.id,
        endpoint: subscription.endpoint,
        p256dh,
        auth: authKey,
        expiration_time: subscription.expirationTime ? Math.floor(subscription.expirationTime) : null,
      }, { onConflict: "endpoint" });
      if (saveError) throw saveError;

      setStatus("enabled");
      setMessage("Notifications are enabled on this device.");
    } catch (error) {
      console.error("Enable BharatGram push notifications:", error);
      setStatus("error");
      setMessage(error instanceof Error ? error.message : "We couldn't enable notifications. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  async function disableNotifications() {
    if (busy) return;
    setBusy(true);
    setMessage("");
    try {
      const registration = await navigator.serviceWorker.getRegistration("/");
      const subscription = await registration?.pushManager.getSubscription();
      if (subscription) {
        await supabase.from("push_subscriptions").delete().eq("endpoint", subscription.endpoint);
        await subscription.unsubscribe();
      }
      setStatus("default");
      setMessage("Notifications have been turned off on this device.");
    } catch (error) {
      console.error("Disable BharatGram push notifications:", error);
      setMessage("We couldn't turn off notifications. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="border-b border-slate-100 bg-white px-4 py-4 sm:px-6" aria-label="Push notification settings">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0">
          <h2 className="text-sm font-bold text-slate-900">Phone notifications</h2>
          <p className="mt-1 text-xs leading-5 text-slate-500">
            Get alerts for likes, comments, follows, story activity, reposts and direct messages, even when BharatGram is closed.
          </p>
        </div>
        {status === "enabled" ? (
          <button type="button" onClick={() => void disableNotifications()} disabled={busy} className="shrink-0 rounded-full border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700 disabled:opacity-50">
            {busy ? "Please wait..." : "Turn off on this device"}
          </button>
        ) : (
          <button type="button" onClick={() => void enableNotifications()} disabled={busy || status === "checking" || status === "unsupported"} className="shrink-0 rounded-full bg-green-700 px-4 py-2 text-xs font-semibold text-white hover:bg-green-800 disabled:cursor-not-allowed disabled:opacity-50">
            {busy ? "Enabling..." : status === "checking" ? "Checking..." : "Enable notifications"}
          </button>
        )}
      </div>
      {status === "denied" && <p className="mt-2 text-xs text-amber-700">Notifications are blocked by your browser. Open Chrome site settings for BharatGram and allow notifications.</p>}
      {status === "unsupported" && <p className="mt-2 text-xs text-amber-700">This browser or device does not support web push notifications.</p>}
      {message && <p className="mt-2 text-xs text-slate-600" role="status">{message}</p>}
    </section>
  );
}

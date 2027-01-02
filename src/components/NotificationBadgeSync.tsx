"use client";

import { useEffect } from "react";
import { supabase } from "@/lib/supabase";

type BadgeNavigator = Navigator & {
  setAppBadge?: (contents?: number) => Promise<void>;
  clearAppBadge?: () => Promise<void>;
};

export default function NotificationBadgeSync() {
  useEffect(() => {
    let channel: ReturnType<typeof supabase.channel> | null = null;
    let active = true;
    const badge = navigator as BadgeNavigator;

    if ("serviceWorker" in navigator) {
      void navigator.serviceWorker.register("/sw.js").catch((error) => {
        console.warn("BharatGram service worker registration failed:", error);
      });
    }

    async function syncBadge() {
      const { data: auth } = await supabase.auth.getUser();
      if (!active || !auth.user) {
        if (badge.clearAppBadge) await badge.clearAppBadge().catch(() => undefined);
        return;
      }

      const { count, error } = await supabase
        .from("notifications")
        .select("id", { count: "exact", head: true })
        .eq("recipient_id", auth.user.id)
        .eq("is_read", false);

      if (!active || error) return;
      if (typeof count === "number" && count > 0) {
        if (badge.setAppBadge) await badge.setAppBadge(count).catch(() => undefined);
      } else if (badge.clearAppBadge) {
        await badge.clearAppBadge().catch(() => undefined);
      }
    }

    void syncBadge();
    const { data: authListener } = supabase.auth.onAuthStateChange(() => {
      void syncBadge();
    });

    void supabase.auth.getUser().then(({ data }) => {
      if (!active || !data.user) return;
      channel = supabase
        .channel(`bharatgram-app-badge-${data.user.id}`)
        .on("postgres_changes", {
          event: "*",
          schema: "public",
          table: "notifications",
          filter: `recipient_id=eq.${data.user.id}`,
        }, () => { void syncBadge(); })
        .subscribe();
    });

    const onFocus = () => { void syncBadge(); };
    window.addEventListener("focus", onFocus);
    return () => {
      active = false;
      authListener.subscription.unsubscribe();
      window.removeEventListener("focus", onFocus);
      if (channel) void supabase.removeChannel(channel);
    };
  }, []);

  return null;
}

"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";
import PushNotificationSettings from "@/components/PushNotificationSettings";

type NotificationRow = {
  id: string;
  recipient_id: string;
  actor_id: string | null;
  type: string;
  entity_type: string;
  entity_id: string | null;
  source_id: string | null;
  data: Record<string, unknown> | null;
  is_read: boolean;
  created_at: string;
};

type Actor = {
  id: string;
  full_name: string | null;
  username: string | null;
  avatar_url: string | null;
};

function timeAgo(value: string) {
  const seconds = Math.max(0, Math.floor((Date.now() - new Date(value).getTime()) / 1000));
  if (seconds < 60) return "Just now";
  if (seconds < 3600) return `${Math.floor(seconds / 60)}m ago`;
  if (seconds < 86400) return `${Math.floor(seconds / 3600)}h ago`;
  if (seconds < 604800) return `${Math.floor(seconds / 86400)}d ago`;
  return new Date(value).toLocaleDateString("en-IN", { day: "numeric", month: "short" });
}

function notificationText(item: NotificationRow) {
  const preview = typeof item.data?.preview === "string" ? item.data.preview : "";
  switch (item.type) {
    case "message": return preview ? `sent you a message: “${preview}”` : "sent you a message.";
    case "follow": return "started following you.";
    case "like": return "liked your post.";
    case "comment": return preview ? `commented: “${preview}”` : "commented on your post.";
    case "comment_reply": return preview ? `replied to your comment: “${preview}”` : "replied to your comment.";
    case "comment_like": return "liked your comment.";
    case "repost": return "reshared your post.";
    case "mention": return "mentioned you.";
    case "story_reaction": return "reacted to your story.";
    case "story_reply": return preview ? `replied to your story: “${preview}”` : "replied to your story.";
    default: return "interacted with your profile.";
  }
}

function notificationIcon(type: string) {
  if (type === "message") return "✉";
  if (type === "follow") return "＋";
  if (type === "comment" || type === "comment_reply" || type === "story_reply") return "▤";
  if (type === "repost") return "⟳";
  if (type === "mention") return "@";
  if (type === "story_reaction") return "✨";
  return "♥";
}

export default function NotificationsPage() {
  const router = useRouter();
  const [userId, setUserId] = useState("");
  const [items, setItems] = useState<NotificationRow[]>([]);
  const [actors, setActors] = useState<Record<string, Actor>>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [filter, setFilter] = useState<"all" | "unread">("all");

  const loadNotifications = useCallback(async (recipientId: string) => {
    const { data, error: loadError } = await supabase
      .from("notifications")
      .select("id, recipient_id, actor_id, type, entity_type, entity_id, source_id, data, is_read, created_at")
      .eq("recipient_id", recipientId)
      .order("created_at", { ascending: false })
      .limit(100);

    if (loadError) {
      console.error("Notifications loading error:", loadError);
      setError("We couldn't load your notifications. Please try again.");
      return;
    }

    const rows = (data || []) as NotificationRow[];
    setItems(rows);
    const actorIds = [...new Set(rows.map((row) => row.actor_id).filter((id): id is string => Boolean(id)))];
    if (actorIds.length) {
      // Use the same secured author lookup used by the Feed. Direct profile
      // reads are intentionally restricted to the signed-in user's own row.
      const { data: actorRows, error: actorError } = await supabase.rpc(
        "get_post_authors",
        { user_ids: actorIds }
      );
      if (!actorError) {
        const nextActors: Record<string, Actor> = {};
        ((actorRows || []) as Actor[]).forEach((actor) => { nextActors[actor.id] = actor; });
        setActors(nextActors);
      }
    } else {
      setActors({});
    }
    setError("");
  }, []);

  useEffect(() => {
    let active = true;
    async function initialize() {
      const { data, error: authError } = await supabase.auth.getUser();
      if (!active) return;
      if (authError || !data.user) {
        setError("Please log in to view your notifications.");
        setLoading(false);
        return;
      }
      setUserId(data.user.id);
      await loadNotifications(data.user.id);
      if (active) setLoading(false);
    }
    void initialize();
    return () => { active = false; };
  }, [loadNotifications]);

  useEffect(() => {
    if (!userId) return;
    const channel = supabase
      .channel(`notifications-page-${userId}`)
      .on("postgres_changes", {
        event: "*", schema: "public", table: "notifications",
        filter: `recipient_id=eq.${userId}`,
      }, () => { void loadNotifications(userId); })
      .subscribe();
    const refresh = () => { void loadNotifications(userId); };
    window.addEventListener("focus", refresh);
    return () => {
      window.removeEventListener("focus", refresh);
      void supabase.removeChannel(channel);
    };
  }, [userId, loadNotifications]);

  const unreadCount = useMemo(() => items.filter((item) => !item.is_read).length, [items]);
  const visibleItems = useMemo(
    () => filter === "unread" ? items.filter((item) => !item.is_read) : items,
    [items, filter]
  );

  async function markRead(id: string) {
    const { error: updateError } = await supabase
      .from("notifications")
      .update({ is_read: true })
      .eq("id", id)
      .eq("recipient_id", userId);
    if (updateError) {
      console.error("Notification read update error:", updateError);
      return false;
    }
    setItems((current) => current.map((item) => item.id === id ? { ...item, is_read: true } : item));
    return true;
  }

  async function markAllRead() {
    if (!userId || unreadCount === 0) return;
    const { error: updateError } = await supabase
      .from("notifications")
      .update({ is_read: true })
      .eq("recipient_id", userId)
      .eq("is_read", false);
    if (updateError) {
      console.error("Mark all notifications read error:", updateError);
      return;
    }
    setItems((current) => current.map((item) => ({ ...item, is_read: true })));
  }

  async function openNotification(item: NotificationRow) {
    await markRead(item.id);
    if (item.type === "message") {
      router.push("/messages");
      return;
    }
    if (item.entity_type === "profile" && item.entity_id) {
      const actor = item.actor_id ? actors[item.actor_id] : undefined;
      router.push(actor?.username ? `/profile/${actor.username}` : "/profile");
      return;
    }
    if (item.entity_type === "post" && item.entity_id) {
      router.push(`/feed#post-${item.entity_id}`);
      return;
    }
    if (item.entity_type === "story") {
      router.push("/feed");
      return;
    }
    router.push("/feed");
  }

  return (
    <main className="min-h-screen bg-transparent px-3 py-5 text-slate-900 sm:px-6 sm:py-8">
      <section className="mx-auto w-full max-w-2xl overflow-hidden rounded-2xl border border-white/70 bg-white/90 shadow-sm backdrop-blur">
        <div className="flex items-center justify-between gap-3 border-b border-slate-100 px-4 py-4 sm:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <Link href="/feed" aria-label="Back to feed" className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full hover:bg-slate-100">←</Link>
            <div>
              <h1 className="text-xl font-bold">Notifications</h1>
              <p className="text-xs text-slate-500">{unreadCount ? `${unreadCount} unread` : "You're all caught up"}</p>
            </div>
          </div>
          <button type="button" onClick={markAllRead} disabled={!unreadCount} className="shrink-0 text-xs font-semibold text-green-700 hover:text-green-800 disabled:opacity-40">Mark all as read</button>
        </div>

        <PushNotificationSettings />

        <div className="flex gap-2 border-b border-slate-100 px-4 py-3 sm:px-6">
          <button type="button" onClick={() => setFilter("all")} className={`rounded-full px-4 py-2 text-sm font-semibold ${filter === "all" ? "bg-slate-900 text-white" : "bg-slate-100 text-slate-600"}`}>All</button>
          <button type="button" onClick={() => setFilter("unread")} className={`rounded-full px-4 py-2 text-sm font-semibold ${filter === "unread" ? "bg-slate-900 text-white" : "bg-slate-100 text-slate-600"}`}>Unread{unreadCount ? ` · ${unreadCount}` : ""}</button>
        </div>

        {loading ? (
          <div className="px-6 py-16 text-center text-sm text-slate-500">Loading notifications...</div>
        ) : error ? (
          <div className="px-6 py-16 text-center text-sm text-slate-600">{error}</div>
        ) : visibleItems.length === 0 ? (
          <div className="px-6 py-16 text-center">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-rose-50 text-2xl text-rose-600">♡</div>
            <h2 className="mt-4 font-semibold text-slate-900">{filter === "unread" ? "No unread notifications" : "No notifications yet"}</h2>
            <p className="mt-1 text-sm text-slate-500">When people follow you or interact with your content, you'll see it here.</p>
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {visibleItems.map((item) => {
              const actor = item.actor_id ? actors[item.actor_id] : undefined;
              const name = actor?.full_name || actor?.username || "A BharatGram member";
              return (
                <button key={item.id} type="button" onClick={() => void openNotification(item)} className={`flex w-full items-center gap-3 px-4 py-4 text-left transition hover:bg-slate-50 sm:px-6 ${item.is_read ? "bg-white" : "bg-green-50/60"}`}>
                  <div className="relative h-11 w-11 shrink-0 rounded-full bg-gradient-to-br from-orange-400 via-white to-green-600 p-[2px]">
                    <div className="flex h-full w-full items-center justify-center overflow-hidden rounded-full bg-white text-sm font-bold text-slate-700">
                      {actor?.avatar_url ? <img src={actor.avatar_url} alt="" className="h-full w-full object-cover" /> : name.charAt(0).toUpperCase()}
                    </div>
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm leading-5 text-slate-800"><span className="font-bold">{name}</span> {notificationText(item)}</p>
                    <p className="mt-1 text-xs text-slate-500">{timeAgo(item.created_at)}</p>
                  </div>
                  <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-lg ${item.type === "like" || item.type === "comment_like" ? "bg-rose-50 text-rose-600" : "bg-slate-100 text-slate-600"}`} aria-hidden="true">{notificationIcon(item.type)}</span>
                  {!item.is_read && <span className="h-2 w-2 shrink-0 rounded-full bg-green-600" aria-label="Unread" />}
                </button>
              );
            })}
          </div>
        )}
      </section>
    </main>
  );
}

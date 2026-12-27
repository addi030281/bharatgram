
"use client";

import { useState } from "react";
import Link from "next/link";
import { supabase } from "@/lib/supabase";

type StoryViewer = {
  id: string;
  full_name: string | null;
  username: string | null;
  avatar_url: string | null;
};

type StoryViewerEntry = {
  profile: StoryViewer;
  viewedAt: string;
};

type StoryReaction = {
  user_id: string;
  reaction_type: string;
  created_at: string;
};

type StoryReply = {
  sender_id: string;
  message: string;
  created_at: string;
};

type StoryEvent = {
  event_type: string;
  created_at: string;
};

type ReactionEntry = {
  profile: StoryViewer;
  reactionType: string;
  createdAt: string;
};

type ReplyEntry = {
  profile: StoryViewer;
  message: string;
  createdAt: string;
};

type StoryViewersPanelProps = {
  storyId: string;
};

type DashboardTab = "viewers" | "insights";

const reactionLabels: Record<string, string> = {
  like: "👍 Like",
  love: "❤️ Love",
  heart_eyes: "😍 Love it",
  laugh: "😂 Laugh",
  surprised: "😮 Surprised",
  sad: "😢 Sad",
  fire: "🔥 Fire",
  clap: "👏 Clap",
  thumbs_up: "👍 Thumbs up",
};

const eventLabels: Record<string, string> = {
  story_impression: "Story impressions",
  story_complete: "Completed Stories",
  story_exit: "Story exits",
  story_forward: "Forward taps",
  story_back: "Back taps",
  profile_visit: "Profile visits",
  link_click: "Link clicks",
  share: "Shares",
  poll_vote: "Poll votes",
  question_response: "Question responses",
};

export default function StoryViewersPanel({
  storyId,
}: StoryViewersPanelProps) {
  const [open, setOpen] = useState(false);
  const [activeTab, setActiveTab] = useState<DashboardTab>("viewers");
  const [loading, setLoading] = useState(false);

  const [viewers, setViewers] = useState<StoryViewerEntry[]>([]);
  const [reactions, setReactions] = useState<ReactionEntry[]>([]);
  const [replies, setReplies] = useState<ReplyEntry[]>([]);
  const [events, setEvents] = useState<StoryEvent[]>([]);

  const [error, setError] = useState("");

  async function loadDashboard() {
    setOpen(true);
    setLoading(true);
    setError("");

    try {
      const [
        { data: viewRows, error: viewError },
        { data: reactionRows, error: reactionError },
        { data: replyRows, error: replyError },
        { data: eventRows, error: eventError },
      ] = await Promise.all([
        supabase
          .from("story_views")
          .select("viewer_id, viewed_at")
          .eq("story_id", storyId)
          .order("viewed_at", { ascending: false }),

        supabase
          .from("story_reactions")
          .select("user_id, reaction_type, created_at")
          .eq("story_id", storyId)
          .order("created_at", { ascending: false }),

        supabase
          .from("story_replies")
          .select("sender_id, message, created_at")
          .eq("story_id", storyId)
          .order("created_at", { ascending: false }),

        supabase
          .from("story_events")
          .select("event_type, created_at")
          .eq("story_id", storyId)
          .order("created_at", { ascending: false }),
      ]);

      if (viewError) throw viewError;
      if (reactionError) throw reactionError;
      if (replyError) throw replyError;
      if (eventError) throw eventError;

      const views = (viewRows || []) as {
        viewer_id: string;
        viewed_at: string;
      }[];

      const reactionData = (reactionRows || []) as StoryReaction[];
      const replyData = (replyRows || []) as StoryReply[];
      const eventData = (eventRows || []) as StoryEvent[];

      setEvents(eventData);

      const profileIds = [
        ...new Set([
          ...views.map((row) => row.viewer_id),
          ...reactionData.map((row) => row.user_id),
          ...replyData.map((row) => row.sender_id),
        ]),
      ];

      if (profileIds.length === 0) {
        setViewers([]);
        setReactions([]);
        setReplies([]);
        return;
      }

      const { data: authorRows, error: authorError } =
        await supabase.rpc("get_post_authors", {
          user_ids: profileIds,
        });

      if (authorError) throw authorError;

      const profiles = (authorRows || []) as StoryViewer[];

      const profileMap = new Map(
        profiles.map((profile) => [profile.id, profile])
      );

      setViewers(
        views.flatMap((row) => {
          const profile = profileMap.get(row.viewer_id);

          return profile
            ? [{ profile, viewedAt: row.viewed_at }]
            : [];
        })
      );

      setReactions(
        reactionData.flatMap((row) => {
          const profile = profileMap.get(row.user_id);

          return profile
            ? [{
                profile,
                reactionType: row.reaction_type,
                createdAt: row.created_at,
              }]
            : [];
        })
      );

      setReplies(
        replyData.flatMap((row) => {
          const profile = profileMap.get(row.sender_id);

          return profile
            ? [{
                profile,
                message: row.message,
                createdAt: row.created_at,
              }]
            : [];
        })
      );
    } catch (err) {
      console.error("Story dashboard loading error:", err);
      setError("Unable to load Story information. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  function formatDate(value: string) {
    return new Date(value).toLocaleString([], {
      day: "numeric",
      month: "short",
      hour: "numeric",
      minute: "2-digit",
    });
  }

  function getDisplayName(profile: StoryViewer) {
    return (
      profile.full_name ||
      profile.username ||
      "BharatGram user"
    );
  }

  function ProfileIdentity({
    profile,
  }: {
    profile: StoryViewer;
  }) {
    const displayName = getDisplayName(profile);

    return (
      <>
        <div className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-full bg-gradient-to-br from-orange-400 to-green-600 text-sm font-bold text-white">
          {profile.avatar_url ? (
            <img
              src={profile.avatar_url}
              alt=""
              className="h-full w-full object-cover"
            />
          ) : (
            displayName.charAt(0).toUpperCase()
          )}
        </div>

        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-semibold text-slate-900">
            {displayName}
          </p>
          <p className="truncate text-xs text-slate-500">
            {profile.username
              ? `@${profile.username}`
              : "BharatGram member"}
          </p>
        </div>
      </>
    );
  }

  const eventCount = (eventType: string) =>
    events.filter((event) => event.event_type === eventType).length;

  const insightItems = [
    { label: "Story impressions", value: eventCount("story_impression") },
    { label: "Completed Stories", value: eventCount("story_complete") },
    { label: "Story exits", value: eventCount("story_exit") },
    { label: "Forward taps", value: eventCount("story_forward") },
    { label: "Back taps", value: eventCount("story_back") },
    { label: "Profile visits", value: eventCount("profile_visit") },
    { label: "Link clicks", value: eventCount("link_click") },
    { label: "Shares", value: eventCount("share") },
    { label: "Poll votes", value: eventCount("poll_vote") },
    {
      label: "Question responses",
      value: eventCount("question_response"),
    },
  ];

  return (
    <>
      <button
        type="button"
        onClick={loadDashboard}
        className="rounded-full border border-white/30 bg-black/50 px-4 py-2 text-sm font-semibold text-white backdrop-blur hover:bg-black/70"
      >
        Viewers & Insights
      </button>

      {open && (
        <div className="fixed inset-0 z-[120] flex items-end justify-center bg-black/60 sm:items-center sm:p-4">
          <div className="flex max-h-[85vh] w-full max-w-lg flex-col overflow-hidden rounded-t-3xl bg-white shadow-2xl sm:rounded-2xl">
            <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
              <div>
                <h2 className="text-lg font-bold text-slate-900">
                  Story Dashboard
                </h2>
                <p className="text-xs text-slate-500">
                  Your Story engagement
                </p>
              </div>

              <button
                type="button"
                onClick={() => setOpen(false)}
                className="rounded-full px-3 py-1 text-2xl text-slate-500 hover:bg-slate-100"
                aria-label="Close Story dashboard"
              >
                ×
              </button>
            </div>

            <div className="grid grid-cols-2 border-b border-slate-100">
              <button
                type="button"
                onClick={() => setActiveTab("viewers")}
                className={`px-4 py-3 text-sm font-semibold ${
                  activeTab === "viewers"
                    ? "border-b-2 border-green-600 text-green-700"
                    : "text-slate-500"
                }`}
              >
                Viewers & Engagement
              </button>

              <button
                type="button"
                onClick={() => setActiveTab("insights")}
                className={`px-4 py-3 text-sm font-semibold ${
                  activeTab === "insights"
                    ? "border-b-2 border-green-600 text-green-700"
                    : "text-slate-500"
                }`}
              >
                Insights
              </button>
            </div>

            <div className="min-h-48 overflow-y-auto p-4">
              {loading ? (
                <p className="py-12 text-center text-sm text-slate-500">
                  Loading Story information...
                </p>
              ) : error ? (
                <div className="py-10 text-center">
                  <p className="text-sm text-red-600">{error}</p>
                  <button
                    type="button"
                    onClick={loadDashboard}
                    className="mt-3 text-sm font-semibold text-green-700"
                  >
                    Try again
                  </button>
                </div>
              ) : activeTab === "viewers" ? (
                <div className="space-y-6">
                  <section>
                    <h3 className="mb-3 text-sm font-bold text-slate-900">
                      Viewers ({viewers.length})
                    </h3>

                    {viewers.length === 0 ? (
                      <p className="rounded-xl bg-slate-50 p-4 text-center text-sm text-slate-500">
                        No viewers yet. Viewers will appear here when someone
                        sees this Story.
                      </p>
                    ) : (
                      <div className="space-y-3">
                        {viewers.map(({ profile, viewedAt }) => {
                          const profileLink = profile.username
                            ? `/profile/${encodeURIComponent(profile.username)}`
                            : null;

                          return (
                            <div
                              key={profile.id}
                              className="flex items-center gap-3"
                            >
                              {profileLink ? (
                                <Link
                                  href={profileLink}
                                  onClick={() => setOpen(false)}
                                  className="flex min-w-0 flex-1 items-center gap-3 rounded-lg hover:opacity-75"
                                >
                                  <ProfileIdentity profile={profile} />
                                </Link>
                              ) : (
                                <div className="flex min-w-0 flex-1 items-center gap-3">
                                  <ProfileIdentity profile={profile} />
                                </div>
                              )}

                              <p className="shrink-0 text-right text-[11px] text-slate-400">
                                {formatDate(viewedAt)}
                              </p>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </section>

                  <section className="border-t border-slate-100 pt-4">
                    <h3 className="mb-3 text-sm font-bold text-slate-900">
                      Reactions ({reactions.length})
                    </h3>

                    {reactions.length === 0 ? (
                      <p className="text-sm text-slate-500">
                        No reactions yet.
                      </p>
                    ) : (
                      <div className="space-y-3">
                        {reactions.map((reaction, index) => {
                          const profileLink = reaction.profile.username
                            ? `/profile/${encodeURIComponent(reaction.profile.username)}`
                            : null;

                          return (
                            <div
                              key={`${reaction.profile.id}-${index}`}
                              className="flex items-center gap-3"
                            >
                              {profileLink ? (
                                <Link
                                  href={profileLink}
                                  onClick={() => setOpen(false)}
                                  className="flex min-w-0 flex-1 items-center gap-3"
                                >
                                  <ProfileIdentity profile={reaction.profile} />
                                </Link>
                              ) : (
                                <div className="flex min-w-0 flex-1 items-center gap-3">
                                  <ProfileIdentity profile={reaction.profile} />
                                </div>
                              )}

                              <div className="shrink-0 text-right">
                                <p className="text-sm font-semibold">
                                  {reactionLabels[reaction.reactionType] ||
                                    reaction.reactionType}
                                </p>
                                <p className="text-[11px] text-slate-400">
                                  {formatDate(reaction.createdAt)}
                                </p>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </section>

                  <section className="border-t border-slate-100 pt-4">
                    <h3 className="mb-3 text-sm font-bold text-slate-900">
                      Replies ({replies.length})
                    </h3>

                    {replies.length === 0 ? (
                      <p className="text-sm text-slate-500">
                        No replies yet.
                      </p>
                    ) : (
                      <div className="space-y-3">
                        {replies.map((reply, index) => {
                          const profileLink = reply.profile.username
                            ? `/profile/${encodeURIComponent(reply.profile.username)}`
                            : null;

                          return (
                            <div
                              key={`${reply.profile.id}-${index}`}
                              className="rounded-xl bg-slate-50 p-3"
                            >
                              <div className="flex items-center gap-3">
                                {profileLink ? (
                                  <Link
                                    href={profileLink}
                                    onClick={() => setOpen(false)}
                                    className="flex min-w-0 flex-1 items-center gap-3"
                                  >
                                    <ProfileIdentity profile={reply.profile} />
                                  </Link>
                                ) : (
                                  <div className="flex min-w-0 flex-1 items-center gap-3">
                                    <ProfileIdentity profile={reply.profile} />
                                  </div>
                                )}

                                <p className="shrink-0 text-[11px] text-slate-400">
                                  {formatDate(reply.createdAt)}
                                </p>
                              </div>

                              <p className="mt-3 whitespace-pre-wrap break-words text-sm text-slate-700">
                                {reply.message}
                              </p>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </section>
                </div>
              ) : (
                <div className="space-y-5">
                  <div className="grid grid-cols-2 gap-3">
                    <div className="rounded-xl bg-orange-50 p-4">
                      <p className="text-xs font-medium text-slate-500">
                        Unique viewers
                      </p>
                      <p className="mt-1 text-2xl font-bold text-slate-900">
                        {viewers.length}
                      </p>
                    </div>

                    <div className="rounded-xl bg-green-50 p-4">
                      <p className="text-xs font-medium text-slate-500">
                        Views recorded
                      </p>
                      <p className="mt-1 text-2xl font-bold text-slate-900">
                        {viewers.length}
                      </p>
                    </div>

                    <div className="rounded-xl bg-pink-50 p-4">
                      <p className="text-xs font-medium text-slate-500">
                        Reactions
                      </p>
                      <p className="mt-1 text-2xl font-bold text-slate-900">
                        {reactions.length}
                      </p>
                    </div>

                    <div className="rounded-xl bg-blue-50 p-4">
                      <p className="text-xs font-medium text-slate-500">
                        Replies
                      </p>
                      <p className="mt-1 text-2xl font-bold text-slate-900">
                        {replies.length}
                      </p>
                    </div>
                  </div>

                  <section>
                    <h3 className="mb-3 text-sm font-bold text-slate-900">
                      Story activity
                    </h3>

                    <div className="divide-y divide-slate-100 rounded-xl border border-slate-100">
                      {insightItems.map((item) => (
                        <div
                          key={item.label}
                          className="flex items-center justify-between gap-3 px-4 py-3"
                        >
                          <p className="text-sm text-slate-600">
                            {item.label}
                          </p>
                          <p className="text-sm font-bold tabular-nums text-slate-900">
                            {item.value}
                          </p>
                        </div>
                      ))}
                    </div>
                  </section>

                  <p className="rounded-xl bg-slate-50 p-3 text-xs leading-5 text-slate-500">
                    Insights depend on activity being recorded by the Story
                    experience. A zero means no matching events are currently
                    recorded; it does not necessarily mean nobody interacted.
                  </p>
                </div>
              )}
            </div>

            <div className="border-t border-slate-100 p-3">
              <button
                type="button"
                onClick={loadDashboard}
                disabled={loading}
                className="w-full rounded-xl bg-slate-100 px-4 py-3 text-sm font-semibold text-slate-700 hover:bg-slate-200 disabled:opacity-50"
              >
                Refresh Story information
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

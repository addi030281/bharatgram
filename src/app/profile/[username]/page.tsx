
"use client";

import { Suspense, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";

type PublicProfile = {
  id: string;
  full_name: string | null;
  username: string | null;
  bio: string | null;
  website: string | null;
  avatar_url: string | null;
  joined_date: string | null;
};

type ProfileStats = {
  posts_count: number;
  followers_count: number;
  following_count: number;
};

type ProfileRelationship = {
  is_followed_by_me: boolean;
  follows_me: boolean;
};

type PublicReel = {
  id: string;
  content: string | null;
  created_at: string;
  coverUrl: string | null;
  videoUrl: string;
};

const emptyStats: ProfileStats = {
  posts_count: 0,
  followers_count: 0,
  following_count: 0,
};

const emptyRelationship: ProfileRelationship = {
  is_followed_by_me: false,
  follows_me: false,
};

function firstRow<T>(data: unknown): T | null {
  if (Array.isArray(data)) {
    return (data[0] as T) ?? null;
  }

  return (data as T | null) ?? null;
}

function formatCount(value: number) {
  if (value < 10000) {
    return value.toLocaleString();
  }

  return new Intl.NumberFormat("en", {
    notation: "compact",
    maximumFractionDigits: 1,
  }).format(value);
}

async function readSocialData(profileId: string, viewerId: string | null) {
  const statsResult = await supabase.rpc("get_profile_stats", {
    p_profile_id: profileId,
  });

  if (statsResult.error) {
    console.error("Profile statistics error:", statsResult.error);
  }

  const statsRow = firstRow<ProfileStats>(statsResult.data);

  let relationship = emptyRelationship;

  if (viewerId && viewerId !== profileId) {
    const relationshipResult = await supabase.rpc(
      "get_profile_relationship",
      { p_target_profile_id: profileId }
    );

    if (relationshipResult.error) {
      console.error(
        "Profile relationship error:",
        relationshipResult.error
      );
    } else {
      relationship =
        firstRow<ProfileRelationship>(relationshipResult.data) ??
        emptyRelationship;
    }
  }

  return {
    stats: statsRow
      ? {
          posts_count: Number(statsRow.posts_count ?? 0),
          followers_count: Number(statsRow.followers_count ?? 0),
          following_count: Number(statsRow.following_count ?? 0),
        }
      : emptyStats,
    relationship,
  };
}

function PublicProfileContent() {
  const params = useParams<{ username: string }>();
  const router = useRouter();
  const username = params.username || "";

  const [profile, setProfile] = useState<PublicProfile | null>(null);
  const [userId, setUserId] = useState<string | null>(null);
  const [stats, setStats] = useState<ProfileStats>(emptyStats);
  const [relationship, setRelationship] =
    useState<ProfileRelationship>(emptyRelationship);

  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState(false);
  const [error, setError] = useState("");
  const [socialError, setSocialError] = useState("");
  const [reels, setReels] = useState<PublicReel[]>([]);
  const [reelsLoading, setReelsLoading] = useState(true);

  const isOwnProfile = Boolean(
    profile && userId && profile.id === userId
  );

  const refreshSocialData = useCallback(async () => {
    if (!profile) return;

    const result = await readSocialData(profile.id, userId);
    setStats(result.stats);
    setRelationship(result.relationship);
  }, [profile, userId]);

  useEffect(() => {
    let active = true;

    async function loadProfile() {
      setLoading(true);
      setError("");

      const { data: authData } = await supabase.auth.getUser();
      const currentUserId = authData.user?.id ?? null;

      if (active) {
        setUserId(currentUserId);
      }

      const { data, error: profileError } = await supabase.rpc(
        "get_public_profile_by_username",
        { p_username: username }
      );

      if (!active) return;

      if (profileError) {
        console.error("Public profile loading error:", profileError);
        setError("Unable to load this profile. Please try again.");
        setProfile(null);
      } else {
        const foundProfile = firstRow<PublicProfile>(data);

        if (!foundProfile) {
          setError("This profile could not be found.");
          setProfile(null);
        } else {
          setProfile(foundProfile);
        }
      }

      setLoading(false);
    }

    if (username) {
      loadProfile();
    }

    return () => {
      active = false;
    };
  }, [username]);

  useEffect(() => {
    if (!profile) return;

    let active = true;

    async function loadPublicReels() {
      try {
        const { data: reelRows, error: reelError } = await supabase
          .from("posts")
          .select("id, content, created_at, editor_settings")
          .eq("user_id", profile!.id)
          .eq("post_type", "reel")
          .order("created_at", { ascending: false });
        if (reelError) throw reelError;
        const rows = reelRows || [];
        if (rows.length === 0) {
          if (active) setReels([]);
          return;
        }
        const ids = rows.map((row) => row.id);
        const { data: mediaRows, error: mediaError } = await supabase
          .from("post_media")
          .select("id, post_id, storage_path, position")
          .in("post_id", ids)
          .eq("media_type", "video")
          .order("position", { ascending: true });
        if (mediaError) throw mediaError;
        const formatted = await Promise.all(rows.map(async (row) => {
          const media = (mediaRows || []).find((item) => item.post_id === row.id);
          if (!media) return null;
          const { data: videoData, error: videoError } = await supabase.storage.from("posts").createSignedUrl(media.storage_path, 60 * 60);
          if (videoError || !videoData?.signedUrl) return null;
          const settings = (row.editor_settings || {}) as Record<string, unknown>;
          const coverPath = typeof settings.coverStoragePath === "string" ? settings.coverStoragePath : "";
          let coverUrl: string | null = null;
          if (coverPath) {
            const { data: coverData, error: coverError } = await supabase.storage.from("posts").createSignedUrl(coverPath, 60 * 60);
            if (!coverError) coverUrl = coverData?.signedUrl || null;
          }
          return { id: row.id, content: row.content, created_at: row.created_at, coverUrl, videoUrl: videoData.signedUrl };
        }));
        if (active) setReels(formatted.filter((item): item is PublicReel => item !== null));
      } catch (reelLoadError) {
        console.error("Public profile Reels loading error:", reelLoadError);
        if (active) setReels([]);
      } finally {
        if (active) setReelsLoading(false);
      }
    }

    void loadPublicReels();

    return () => {
      active = false;
    };
  }, [profile]);

  useEffect(() => {
    if (!profile) return;

    let active = true;

    async function loadSocialData() {
      const result = await readSocialData(profile!.id, userId);

      if (active) {
        setStats(result.stats);
        setRelationship(result.relationship);
      }
    }

    loadSocialData();

    const refreshOnFocus = () => {
      loadSocialData();
    };

    window.addEventListener("focus", refreshOnFocus);

    const channel = supabase
      .channel(`public-profile-${profile.id}`)
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "follows",
        },
        refreshOnFocus
      )
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "posts",
          filter: `user_id=eq.${profile.id}`,
        },
        refreshOnFocus
      )
      .subscribe();

    return () => {
      active = false;
      window.removeEventListener("focus", refreshOnFocus);
      supabase.removeChannel(channel);
    };
  }, [profile, userId]);

  async function handleFollowAction() {
    if (!profile || isOwnProfile || actionLoading) return;

    setActionLoading(true);
    setSocialError("");

    const { data: authData } = await supabase.auth.getUser();
    const currentUser = authData.user;

    if (!currentUser) {
      setSocialError("Please sign in to follow this account.");
      setActionLoading(false);
      return;
    }

    let actionError: { message: string } | null = null;

    if (relationship.is_followed_by_me) {
      const result = await supabase.rpc("unfollow_profile", {
        p_target_profile_id: profile.id,
      });

      actionError = result.error;
    } else {
      const result = await supabase.from("follows").insert({
        follower_id: currentUser.id,
        following_id: profile.id,
      });

      actionError = result.error;
    }

    if (actionError) {
      console.error("Follow action error:", actionError);
      setSocialError("Unable to update your follow. Please try again.");
    }

    await refreshSocialData();
    setActionLoading(false);
  }

  function getWebsiteUrl(value: string) {
    const trimmed = value.trim();

    if (!trimmed) return "";

    return /^https?:\/\//i.test(trimmed)
      ? trimmed
      : `https://${trimmed}`;
  }

  function scrollToPosts() {
    document.getElementById("posts-grid")?.scrollIntoView({
      behavior: "smooth",
      block: "start",
    });
  }

  if (loading) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-slate-50 px-4">
        <p className="text-sm text-slate-500">Loading profile...</p>
      </main>
    );
  }

  if (error || !profile) {
    return (
      <main className="flex min-h-screen flex-col items-center justify-center bg-slate-50 px-4 text-center">
        <h1 className="text-2xl font-bold text-slate-900">
          Profile unavailable
        </h1>
        <p className="mt-2 text-sm text-slate-500">
          {error || "This profile could not be found."}
        </p>
        <Link
          href="/feed"
          className="mt-6 rounded-full bg-green-700 px-6 py-3 text-sm font-semibold text-white hover:bg-green-800"
        >
          Back to Feed
        </Link>
      </main>
    );
  }

  const displayName =
    profile.full_name || profile.username || "BharatGram user";

  const followButtonLabel = relationship.is_followed_by_me
    ? "Following"
    : relationship.follows_me
      ? "Follow Back"
      : "Follow";

  return (
    <main className="min-h-screen bg-slate-50 px-4 py-8 sm:px-6">
      <div className="mx-auto max-w-3xl">
        <Link
          href="/feed"
          className="inline-flex items-center gap-2 text-sm font-semibold text-slate-600 hover:text-green-700"
        >
          ← Back to Feed
        </Link>

        <section className="mt-6 overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-sm">
          <div className="h-32 bg-gradient-to-r from-orange-400 via-white to-green-600 sm:h-40" />

          <div className="px-5 pb-8 sm:px-8">
            <div className="-mt-14 flex flex-col items-start sm:-mt-16">
              <div className="flex h-28 w-28 items-center justify-center overflow-hidden rounded-full border-4 border-white bg-gradient-to-br from-orange-400 to-green-600 text-3xl font-bold text-white shadow-md sm:h-32 sm:w-32">
                {profile.avatar_url ? (
                  <img
                    src={profile.avatar_url}
                    alt={displayName}
                    className="h-full w-full object-cover"
                  />
                ) : (
                  displayName.charAt(0).toUpperCase()
                )}
              </div>

              <div className="mt-4 flex w-full flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <h1 className="text-2xl font-bold text-slate-900">
                    {displayName}
                  </h1>
                  <p className="mt-1 text-sm text-slate-500">
                    @{profile.username}
                  </p>
                </div>

                {!isOwnProfile && (
                  <button
                    type="button"
                    onClick={handleFollowAction}
                    disabled={actionLoading || !userId}
                    className={`w-full rounded-full px-7 py-3 text-sm font-semibold transition disabled:cursor-not-allowed disabled:opacity-60 sm:w-auto ${
                      relationship.is_followed_by_me
                        ? "border border-slate-300 bg-white text-slate-800 hover:bg-slate-100"
                        : "bg-green-700 text-white hover:bg-green-800"
                    }`}
                  >
                    {actionLoading ? "Please wait..." : followButtonLabel}
                  </button>
                )}
              </div>

              {socialError && (
                <p className="mt-3 text-sm text-red-600">{socialError}</p>
              )}

              <div className="mt-7 grid w-full grid-cols-3 gap-2 border-y border-slate-100 py-4 text-center sm:flex sm:items-center sm:justify-start sm:gap-9 sm:border-0 sm:py-0 sm:text-left">
                <button
                  type="button"
                  onClick={scrollToPosts}
                  title={`${stats.posts_count.toLocaleString()} posts`}
                  className="flex flex-col items-center rounded-xl px-2 py-1 hover:bg-slate-50 sm:flex-row sm:gap-2"
                >
                  <span className="text-lg font-bold text-slate-900">
                    {formatCount(stats.posts_count)}
                  </span>
                  <span className="text-xs text-slate-500 sm:text-sm">
                    Posts
                  </span>
                </button>

                <Link
                  href={`/profile/${encodeURIComponent(profile.username || username)}/followers`}
                  title={`${stats.followers_count.toLocaleString()} followers`}
                  className="flex flex-col items-center rounded-xl px-2 py-1 hover:bg-slate-50 sm:flex-row sm:gap-2"
                >
                  <span className="text-lg font-bold text-slate-900">
                    {formatCount(stats.followers_count)}
                  </span>
                  <span className="text-xs text-slate-500 sm:text-sm">
                    Followers
                  </span>
                </Link>

                <Link
                  href={`/profile/${encodeURIComponent(profile.username || username)}/following`}
                  title={`${stats.following_count.toLocaleString()} following`}
                  className="flex flex-col items-center rounded-xl px-2 py-1 hover:bg-slate-50 sm:flex-row sm:gap-2"
                >
                  <span className="text-lg font-bold text-slate-900">
                    {formatCount(stats.following_count)}
                  </span>
                  <span className="text-xs text-slate-500 sm:text-sm">
                    Following
                  </span>
                </Link>
              </div>
            </div>

            {profile.bio && (
              <p className="mt-5 whitespace-pre-wrap text-sm leading-7 text-slate-700">
                {profile.bio}
              </p>
            )}

            {profile.website && (
              <a
                href={getWebsiteUrl(profile.website)}
                target="_blank"
                rel="noopener noreferrer"
                className="mt-4 inline-block break-all text-sm font-semibold text-green-700 hover:underline"
              >
                {profile.website}
              </a>
            )}

            {profile.joined_date && (
              <p className="mt-5 border-t border-slate-100 pt-4 text-xs text-slate-400">
                Joined BharatGram{" "}
                {new Date(profile.joined_date).toLocaleDateString([], {
                  month: "long",
                  year: "numeric",
                })}
              </p>
            )}
          </div>
        </section>

        <section id="posts-grid" className="mt-6 scroll-mt-6 rounded-3xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
          <div className="mb-5 flex items-center justify-between border-b border-slate-100 pb-4">
            <h2 className="text-sm font-extrabold tracking-[0.16em] text-slate-800">REELS</h2>
            <span className="text-xs font-semibold text-slate-400">{formatCount(reels.length)}</span>
          </div>
          {reelsLoading ? (
            <div className="flex min-h-40 items-center justify-center"><div className="h-8 w-8 animate-spin rounded-full border-4 border-green-100 border-t-green-700" /></div>
          ) : reels.length === 0 ? (
            <div className="flex min-h-40 flex-col items-center justify-center text-center">
              <span className="text-4xl text-slate-300">▶</span>
              <p className="mt-3 text-sm font-semibold text-slate-700">No Reels yet</p>
              <p className="mt-1 text-xs text-slate-500">Reels shared by this creator will appear here.</p>
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 sm:gap-4">
              {reels.map((reel, index) => (
                <button key={reel.id} type="button" onClick={() => router.push(`/feed?open=reels&postId=${encodeURIComponent(reel.id)}`)} aria-label={`Watch Reel ${index + 1}`} className="group relative aspect-[9/16] overflow-hidden rounded-xl bg-black text-left shadow-sm focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-green-600 sm:rounded-2xl">
                  {reel.coverUrl ? <img src={reel.coverUrl} alt={reel.content || "Reel cover"} loading="lazy" className="h-full w-full object-cover transition duration-300 group-hover:scale-105" /> : <video src={reel.videoUrl} muted playsInline preload="metadata" className="h-full w-full object-cover" />}
                  <span className="absolute inset-0 flex items-center justify-center bg-black/10 text-3xl text-white drop-shadow-lg">▶</span>
                  {reel.content && <span className="absolute inset-x-0 bottom-0 line-clamp-2 bg-gradient-to-t from-black/80 to-transparent px-3 pb-3 pt-8 text-xs font-semibold text-white">{reel.content}</span>}
                </button>
              ))}
            </div>
          )}
        </section>
      </div>
    </main>
  );
}

export default function PublicProfilePage() {
  return (
    <Suspense
      fallback={
        <main className="flex min-h-screen items-center justify-center bg-slate-50">
          <p className="text-sm text-slate-500">Loading profile...</p>
        </main>
      }
    >
      <PublicProfileContent />
    </Suspense>
  );
}

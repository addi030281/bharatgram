
"use client";

import { Suspense, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { supabase } from "@/lib/supabase";
import PublicProfilePostViewer from "../PublicProfilePostViewer";
import type { ViewerPost } from "../ProfilePostViewer";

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

type PublicPostMedia = { id: string; media_type: string; storage_path: string; signedUrl: string };
type PublicProfilePost = { id: string; user_id: string; post_type: string; content: string | null; created_at: string; media: PublicPostMedia[]; viewCount: number };
type ProfileTab = "Posts" | "Reels";

type ProfileRelationship = {
  is_followed_by_me: boolean;
  follows_me: boolean;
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
  const [activeTab, setActiveTab] = useState<ProfileTab>("Posts");
  const [posts, setPosts] = useState<PublicProfilePost[]>([]);
  const [postsLoading, setPostsLoading] = useState(false);
  const [postsError, setPostsError] = useState("");
  const [postsReload, setPostsReload] = useState(0);
  const [selectedPostIndex, setSelectedPostIndex] = useState<number | null>(null);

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

  useEffect(() => {
    if (!profile) return;
    let active = true;
    async function loadProfilePosts() {
      setPostsLoading(true);
      setPostsError("");
      setPosts([]);
      setSelectedPostIndex(null);
      try {
        let query = supabase.from("posts").select("id, user_id, post_type, content, created_at").eq("user_id", profile!.id).order("created_at", { ascending: false });
        if (activeTab === "Reels") query = query.in("post_type", ["video", "reel"]);
        const { data: postRows, error: postError } = await query;
        if (postError) throw postError;
        const rows = postRows || [];
        if (!rows.length) { if (active) setPosts([]); return; }
        const ids = rows.map((post) => post.id);
        const { data: viewRows, error: viewError } = await supabase.rpc("get_post_view_counts", { p_post_ids: ids });
        if (viewError) console.error("Public profile post view counts error:", viewError);
        const viewCountByPost = new Map<string, number>();
        for (const row of (viewRows || []) as { post_id: string; view_count: number | string }[]) {
          viewCountByPost.set(row.post_id, Number(row.view_count || 0));
        }
        const { data: mediaRows, error: mediaError } = await supabase.from("post_media").select("id, post_id, media_type, storage_path, position").in("post_id", ids).order("position", { ascending: true });
        if (mediaError) throw mediaError;
        const mediaByPost = new Map<string, PublicPostMedia[]>();
        for (const media of mediaRows || []) {
          const { data: signedData, error: signedError } = await supabase.storage.from("posts").createSignedUrl(media.storage_path, 60 * 60);
          if (signedError) { console.error("Public profile media URL error:", signedError); continue; }
          const items = mediaByPost.get(media.post_id) || [];
          items.push({ id: media.id, media_type: media.media_type, storage_path: media.storage_path, signedUrl: signedData.signedUrl });
          mediaByPost.set(media.post_id, items);
        }
        if (active) setPosts(rows.map((post) => ({ ...post, media: mediaByPost.get(post.id) || [], viewCount: viewCountByPost.get(post.id) || 0 })));
      } catch (loadError) {
        console.error("Public profile posts loading error:", loadError);
        if (active) { setPosts([]); setPostsError("We couldn't load this content. Please refresh the page and try again."); }
      } finally { if (active) setPostsLoading(false); }
    }
    void loadProfilePosts();
    return () => { active = false; };
  }, [profile, activeTab, postsReload]);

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

        <section id="posts-grid" className="mt-6 scroll-mt-6 overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-sm">
          <div className="flex justify-center border-b border-slate-100">
            {(["Posts", "Reels"] as const).map((tab) => (
              <button key={tab} type="button" onClick={() => setActiveTab(tab)} aria-pressed={activeTab === tab} className={`min-w-28 border-t-2 px-6 py-4 text-xs font-bold tracking-wider transition sm:min-w-36 ${activeTab === tab ? "border-green-700 text-green-800" : "border-transparent text-slate-500 hover:text-slate-800"}`}>
                {tab.toUpperCase()}
              </button>
            ))}
          </div>
          {postsLoading ? (
            <div className="flex min-h-64 flex-col items-center justify-center text-center"><div className="h-9 w-9 animate-spin rounded-full border-4 border-green-200 border-t-green-700" /><p className="mt-4 text-sm text-slate-500">Loading {activeTab.toLowerCase()}...</p></div>
          ) : postsError ? (
            <div className="flex min-h-64 flex-col items-center justify-center px-5 text-center"><p className="text-sm text-red-700">{postsError}</p><button type="button" onClick={() => setPostsReload((value) => value + 1)} className="mt-4 rounded-full bg-green-700 px-5 py-2.5 text-sm font-semibold text-white">Try Again</button></div>
          ) : posts.length === 0 ? (
            <div className="flex min-h-64 flex-col items-center justify-center px-5 py-12 text-center"><div className="flex h-16 w-16 items-center justify-center rounded-full border-2 border-slate-800 text-3xl">{activeTab === "Posts" ? "▧" : "▶"}</div><h2 className="mt-5 text-xl font-bold text-slate-900">No {activeTab} Yet</h2><p className="mt-2 max-w-sm text-sm leading-6 text-slate-500">{activeTab === "Posts" ? "Photos, videos and posts shared by this user will appear here." : "Video creations shared by this user will appear here."}</p></div>
          ) : (
            <div className="grid grid-cols-2 gap-2 p-3 sm:grid-cols-3 sm:gap-3 sm:p-5">
              {posts.map((post, index) => {
                const firstMedia = post.media[0];
                const isVideo = firstMedia?.media_type === "video" || post.post_type === "video" || post.post_type === "reel";
                const isCarousel = post.media.length > 1;
                return (
                  <button key={post.id} type="button" onClick={() => setSelectedPostIndex(index)} aria-label={`Open ${isVideo ? "Reel" : "post"} ${index + 1}`} className={`group relative block w-full ${activeTab === "Reels" ? "aspect-[9/16]" : "aspect-[3/4]"} overflow-hidden rounded-xl bg-slate-100 text-left focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-green-600`}>
                    {firstMedia ? firstMedia.media_type === "video" ? (
                      <div className="relative h-full w-full"><video src={firstMedia.signedUrl} className="h-full w-full object-cover" muted playsInline preload="metadata" /><span className="absolute inset-0 flex items-center justify-center bg-black/10 text-4xl text-white drop-shadow-lg">▶</span></div>
                    ) : (
                      <img src={firstMedia.signedUrl} alt={post.content || "BharatGram post"} loading="lazy" className="h-full w-full object-cover transition duration-300 group-hover:scale-105" />
                    ) : (
                      <div className="flex h-full w-full flex-col justify-between overflow-hidden bg-gradient-to-br from-orange-50 via-white to-green-50 p-4 sm:p-6"><span className="text-xs font-bold uppercase tracking-wider text-green-700">BharatGram</span><p className="line-clamp-6 break-words text-sm font-semibold text-slate-800">{post.content || "Text post"}</p><span className="text-[10px] text-slate-400">{new Date(post.created_at).toLocaleDateString("en-IN")}</span></div>
                    )}
                    {isVideo && <span className="absolute right-2 top-2 rounded-full bg-black/65 px-2 py-1 text-xs font-bold text-white">▶ Reel</span>}
                    {isCarousel && <span className="absolute right-2 top-2 rounded-full bg-black/65 px-2 py-1 text-xs font-bold text-white">▧ {post.media.length}</span>}
                    <span className="absolute bottom-2 left-2 inline-flex items-center gap-1 rounded-full bg-black/70 px-2.5 py-1 text-xs font-semibold text-white shadow-sm"><span aria-hidden="true">◉</span>{post.viewCount.toLocaleString("en-IN")}</span>
                  </button>
                );
              })}
            </div>
          )}
        </section>
      </div>
      {selectedPostIndex !== null && posts[selectedPostIndex] && (
        <PublicProfilePostViewer
          post={posts[selectedPostIndex] as ViewerPost}
          profile={{ full_name: profile.full_name || "BharatGram user", username: profile.username || "member", avatar_url: profile.avatar_url || "" }}
          currentUserId={userId === profile.id ? "" : userId || ""}
          onClose={() => setSelectedPostIndex(null)}
          onPrevious={() => setSelectedPostIndex((index) => index === null ? null : Math.max(0, index - 1))}
          onNext={() => setSelectedPostIndex((index) => index === null ? null : Math.min(posts.length - 1, index + 1))}
          hasPrevious={selectedPostIndex > 0}
          hasNext={selectedPostIndex < posts.length - 1}
        />
      )}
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

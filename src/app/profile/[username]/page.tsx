
"use client";

import { Suspense, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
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

        <section
          id="posts-grid"
          className="mt-6 scroll-mt-6 rounded-3xl border border-slate-200 bg-white p-6 text-center shadow-sm"
        >
          <h2 className="text-lg font-bold text-slate-900">Posts</h2>
          <p className="mt-2 text-sm text-slate-500">
            This profile&apos;s post gallery will appear here.
          </p>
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

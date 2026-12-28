
"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { supabase } from "@/lib/supabase";

type ListType = "followers" | "following";

type ProfileSummary = {
  id: string;
  username: string | null;
  full_name: string | null;
  avatar_url: string | null;
  is_followed_by_me: boolean;
  follows_me: boolean;
};

type TargetProfile = {
  id: string;
  username: string | null;
  full_name: string | null;
};

const PAGE_SIZE = 30;

export default function FollowListPage({
  listType,
}: {
  listType: ListType;
}) {
  const params = useParams<{ username: string }>();
  const username = params.username || "";

  const [target, setTarget] = useState<TargetProfile | null>(null);
  const [viewerId, setViewerId] = useState<string | null>(null);
  const [people, setPeople] = useState<ProfileSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [actionId, setActionId] = useState<string | null>(null);
  const [hasMore, setHasMore] = useState(false);
  const [error, setError] = useState("");
  const [actionError, setActionError] = useState("");

  const isOwnProfile = Boolean(
    target && viewerId && target.id === viewerId
  );

  const loadPeople = useCallback(
    async (targetId: string, offset: number, append: boolean) => {
      const result = await supabase.rpc("get_profile_follow_list", {
        p_target_profile_id: targetId,
        p_list_type: listType,
        p_limit: PAGE_SIZE,
        p_offset: offset,
      });

      if (result.error) {
        console.error("Follow list loading error:", result.error);
        setError("Unable to load this list. Please try again.");
        return;
      }

      const rows = (Array.isArray(result.data)
        ? result.data
        : []) as ProfileSummary[];

      setPeople((current) =>
        append ? [...current, ...rows] : rows
      );
      setHasMore(rows.length === PAGE_SIZE);
    },
    [listType]
  );

  const reloadPeople = useCallback(async () => {
    if (!target) return;
    await loadPeople(target.id, 0, false);
  }, [target, loadPeople]);

  useEffect(() => {
    let active = true;

    async function initialise() {
      setLoading(true);
      setError("");

      const { data: authData } = await supabase.auth.getUser();
      const currentViewerId = authData.user?.id ?? null;

      const { data, error: profileError } = await supabase.rpc(
        "get_public_profile_by_username",
        { p_username: username }
      );

      if (!active) return;

      if (profileError) {
        console.error("Profile lookup error:", profileError);
        setError("Unable to find this profile.");
        setLoading(false);
        return;
      }

      const profileData = Array.isArray(data) ? data[0] : data;

      if (!profileData?.id) {
        setError("This profile could not be found.");
        setLoading(false);
        return;
      }

      const profile: TargetProfile = {
        id: profileData.id,
        username: profileData.username ?? username,
        full_name: profileData.full_name ?? null,
      };

      setViewerId(currentViewerId);
      setTarget(profile);

      const listResult = await supabase.rpc(
        "get_profile_follow_list",
        {
          p_target_profile_id: profile.id,
          p_list_type: listType,
          p_limit: PAGE_SIZE,
          p_offset: 0,
        }
      );

      if (!active) return;

      if (listResult.error) {
        console.error("Follow list loading error:", listResult.error);
        setError("Unable to load this list. Please try again.");
      } else {
        const rows = (Array.isArray(listResult.data)
          ? listResult.data
          : []) as ProfileSummary[];

        setPeople(rows);
        setHasMore(rows.length === PAGE_SIZE);
      }

      setLoading(false);
    }

    if (username) {
      initialise();
    }

    return () => {
      active = false;
    };
  }, [username, listType]);

  async function handleFollowAction(person: ProfileSummary) {
    if (!viewerId || actionId) return;

    setActionId(person.id);
    setActionError("");

    let actionErrorResult: { message: string } | null = null;

    if (person.is_followed_by_me) {
      const result = await supabase.rpc("unfollow_profile", {
        p_target_profile_id: person.id,
      });
      actionErrorResult = result.error;
    } else {
      const result = await supabase.from("follows").insert({
        follower_id: viewerId,
        following_id: person.id,
      });
      actionErrorResult = result.error;
    }

    if (actionErrorResult) {
      console.error("Follow list action error:", actionErrorResult);
      setActionError("Unable to update this relationship. Please try again.");
    }

    await reloadPeople();
    setActionId(null);
  }

  async function handleRemoveFollower(person: ProfileSummary) {
    if (!isOwnProfile || listType !== "followers" || actionId) return;

    const confirmed = window.confirm(
      `Remove @${person.username || "this user"} from your followers? They won't be notified.`
    );

    if (!confirmed) return;

    setActionId(person.id);
    setActionError("");

    const result = await supabase.rpc("remove_profile_follower", {
      p_follower_id: person.id,
    });

    if (result.error || result.data !== true) {
      console.error("Remove follower error:", result.error);
      setActionError("Unable to remove this follower. Please try again.");
    }

    await reloadPeople();
    setActionId(null);
  }

  async function handleLoadMore() {
    if (!target || loadingMore || !hasMore) return;

    setLoadingMore(true);
    await loadPeople(target.id, people.length, true);
    setLoadingMore(false);
  }

  const heading = listType === "followers" ? "Followers" : "Following";

  return (
    <main className="min-h-screen bg-slate-50 px-4 py-6 sm:px-6 sm:py-10">
      <div className="mx-auto max-w-2xl">
        <div className="overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-sm">
          <header className="flex items-center gap-4 border-b border-slate-100 px-5 py-5">
            <Link
              href={
                target?.username
                  ? `/profile/${encodeURIComponent(target.username)}`
                  : "/feed"
              }
              aria-label="Back to profile"
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-xl text-slate-700 hover:bg-slate-100"
            >
              ←
            </Link>

            <div className="min-w-0">
              <h1 className="text-lg font-bold text-slate-900">
                {heading}
              </h1>
              <p className="truncate text-sm text-slate-500">
                {target?.username ? `@${target.username}` : "BharatGram"}
              </p>
            </div>
          </header>

          {actionError && (
            <p className="border-b border-red-100 bg-red-50 px-5 py-3 text-sm text-red-700">
              {actionError}
            </p>
          )}

          {loading ? (
            <div className="px-5 py-16 text-center text-sm text-slate-500">
              Loading {heading.toLowerCase()}...
            </div>
          ) : error ? (
            <div className="px-5 py-16 text-center">
              <p className="text-sm text-slate-600">{error}</p>
              <Link
                href="/feed"
                className="mt-5 inline-block text-sm font-semibold text-green-700"
              >
                Back to Feed
              </Link>
            </div>
          ) : people.length === 0 ? (
            <div className="px-5 py-16 text-center">
              <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-slate-100 text-2xl">
                {listType === "followers" ? "👥" : "＋"}
              </div>
              <p className="mt-4 font-semibold text-slate-800">
                {listType === "followers"
                  ? "No followers yet"
                  : "Not following anyone yet"}
              </p>
              <p className="mt-1 text-sm text-slate-500">
                {listType === "followers"
                  ? "When people follow this account, they'll appear here."
                  : "Accounts followed by this user will appear here."}
              </p>
            </div>
          ) : (
            <div>
              {people.map((person) => {
                const buttonLabel = person.is_followed_by_me
                  ? "Following"
                  : person.follows_me
                    ? "Follow Back"
                    : "Follow";

                const displayName =
                  person.full_name || person.username || "BharatGram user";

                return (
                  <div
                    key={person.id}
                    className="flex items-center gap-3 border-b border-slate-100 px-4 py-4 last:border-b-0 sm:px-5"
                  >
                    <Link
                      href={`/profile/${encodeURIComponent(person.username || "")}`}
                      className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-full bg-gradient-to-br from-orange-400 to-green-600 text-lg font-bold text-white"
                    >
                      {person.avatar_url ? (
                        <img
                          src={person.avatar_url}
                          alt={displayName}
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        displayName.charAt(0).toUpperCase()
                      )}
                    </Link>

                    <Link
                      href={`/profile/${encodeURIComponent(person.username || "")}`}
                      className="min-w-0 flex-1"
                    >
                      <p className="truncate text-sm font-semibold text-slate-900">
                        {displayName}
                      </p>
                      <p className="truncate text-xs text-slate-500">
                        @{person.username}
                      </p>
                    </Link>

                    {isOwnProfile && listType === "followers" ? (
                      <div className="flex shrink-0 flex-col gap-2 sm:flex-row">
                        <button
                          type="button"
                          disabled={!viewerId || actionId === person.id}
                          onClick={() => handleFollowAction(person)}
                          className={`rounded-xl px-3 py-2 text-xs font-semibold disabled:opacity-50 ${
                            person.is_followed_by_me
                              ? "border border-slate-300 text-slate-700"
                              : "bg-green-700 text-white"
                          }`}
                        >
                          {actionId === person.id
                            ? "Please wait..."
                            : buttonLabel}
                        </button>

                        <button
                          type="button"
                          disabled={actionId === person.id}
                          onClick={() => handleRemoveFollower(person)}
                          className="rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50 disabled:opacity-50"
                        >
                          Remove
                        </button>
                      </div>
                    ) : viewerId && viewerId !== person.id ? (
                      <button
                        type="button"
                        disabled={actionId === person.id}
                        onClick={() => handleFollowAction(person)}
                        className={`shrink-0 rounded-xl px-4 py-2 text-xs font-semibold disabled:opacity-50 ${
                          person.is_followed_by_me
                            ? "border border-slate-300 bg-white text-slate-700 hover:bg-slate-50"
                            : "bg-green-700 text-white hover:bg-green-800"
                        }`}
                      >
                        {actionId === person.id
                          ? "Please wait..."
                          : buttonLabel}
                      </button>
                    ) : null}
                  </div>
                );
              })}

              {hasMore && (
                <div className="px-5 py-5 text-center">
                  <button
                    type="button"
                    onClick={handleLoadMore}
                    disabled={loadingMore}
                    className="rounded-full border border-slate-300 px-6 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                  >
                    {loadingMore ? "Loading..." : "Load more"}
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </main>
  );
}

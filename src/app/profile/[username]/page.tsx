
"use client";

import { Suspense, useEffect, useState } from "react";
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

function PublicProfileContent() {
  const params = useParams<{ username: string }>();
  const username = params.username || "";

  const [profile, setProfile] = useState<PublicProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    async function loadProfile() {
      setLoading(true);
      setError("");

      const { data, error } = await supabase.rpc(
        "get_public_profile_by_username",
        { p_username: username }
      );

      if (error) {
        console.error("Public profile loading error:", error);
        setError("Unable to load this profile. Please try again.");
        setProfile(null);
      } else if (!data || data.length === 0) {
        setError("This profile could not be found.");
        setProfile(null);
      } else {
        setProfile(data[0] as PublicProfile);
      }

      setLoading(false);
    }

    if (username) {
      loadProfile();
    }
  }, [username]);

  function getWebsiteUrl(value: string) {
    const trimmed = value.trim();

    if (!trimmed) return "";

    return /^https?:\/\//i.test(trimmed)
      ? trimmed
      : `https://${trimmed}`;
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

  return (
    <main className="min-h-screen bg-slate-50 px-4 py-8 sm:px-6">
      <div className="mx-auto max-w-2xl">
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

              <h1 className="mt-4 text-2xl font-bold text-slate-900">
                {displayName}
              </h1>

              <p className="mt-1 text-sm text-slate-500">
                @{profile.username}
              </p>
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

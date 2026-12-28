
"use client";

import { useEffect, useState, type ChangeEvent, type FormEvent } from "react";
import Link from "next/link";
import { supabase } from "@/lib/supabase";

type Profile = {
  full_name: string;
  username: string;
  email: string;
  joined_date: string | null;
  created_at: string | null;
  bio: string;
  website: string;
  avatar_url: string;
};

type ProfileStats = {
  posts_count: number;
  followers_count: number;
  following_count: number;
};

const EMPTY_STATS: ProfileStats = {
  posts_count: 0,
  followers_count: 0,
  following_count: 0,
};

export default function ProfilePage() {
  const [profile, setProfile] = useState<Profile | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const [activeTab, setActiveTab] = useState("Posts");
  const [editing, setEditing] = useState(false);
  const [userId, setUserId] = useState("");
  const [photoFile, setPhotoFile] = useState<File | null>(null);
  const [photoPreview, setPhotoPreview] = useState("");
  const [stats, setStats] = useState<ProfileStats>(EMPTY_STATS);
  const [statsLoading, setStatsLoading] = useState(false);

  const [form, setForm] = useState({
    full_name: "",
    username: "",
    bio: "",
    website: "",
  });

  async function loadStats(profileId: string) {
    setStatsLoading(true);

    const { data, error } = await supabase.rpc("get_profile_stats", {
      p_profile_id: profileId,
    });

    if (error) {
      console.error("Profile statistics error:", error);
      setStatsLoading(false);
      return;
    }

    const result = Array.isArray(data) ? data[0] : data;

    if (result) {
      setStats({
        posts_count: Number(result.posts_count ?? 0),
        followers_count: Number(result.followers_count ?? 0),
        following_count: Number(result.following_count ?? 0),
      });
    }

    setStatsLoading(false);
  }

  useEffect(() => {
    let active = true;

    async function loadProfile() {
      const { data: userData, error: userError } =
        await supabase.auth.getUser();

      if (!active) return;

      if (userError || !userData.user) {
        setMessage("Please log in to view your profile.");
        setLoading(false);
        return;
      }

      const user = userData.user;
      setUserId(user.id);

      const { data, error } = await supabase
        .from("profiles")
        .select(
          "full_name, username, email, joined_date, created_at, bio, website, avatar_url"
        )
        .eq("id", user.id)
        .maybeSingle();

      if (!active) return;

      if (error) {
        console.error("Profile loading error:", error);
        setMessage("We couldn't load your profile. Please try again.");
        setLoading(false);
        return;
      }

      const loadedProfile: Profile = {
        full_name:
          data?.full_name ||
          user.user_metadata?.full_name ||
          "BharatGram Member",
        username:
          data?.username ||
          user.user_metadata?.username ||
          "member",
        email: data?.email || user.email || "",
        joined_date: data?.joined_date || null,
        created_at: data?.created_at || null,
        bio: data?.bio || "",
        website: data?.website || "",
        avatar_url: data?.avatar_url || "",
      };

      setProfile(loadedProfile);
      setForm({
        full_name: loadedProfile.full_name,
        username: loadedProfile.username,
        bio: loadedProfile.bio,
        website: loadedProfile.website,
      });
      setPhotoPreview(loadedProfile.avatar_url);
      setLoading(false);

      await loadStats(user.id);
    }

    loadProfile();

    return () => {
      active = false;
    };
  }, []);

  // Refresh counts when this profile's follow or post activity changes.
  useEffect(() => {
    if (!userId) return;

    const refresh = () => {
      void loadStats(userId);
    };

    const channel = supabase
      .channel(`own-profile-stats-${userId}`)
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "follows",
          filter: `follower_id=eq.${userId}`,
        },
        refresh
      )
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "follows",
          filter: `following_id=eq.${userId}`,
        },
        refresh
      )
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "posts",
          filter: `user_id=eq.${userId}`,
        },
        refresh
      )
      .subscribe();

    const handleFocus = () => refresh();
    window.addEventListener("focus", handleFocus);

    return () => {
      window.removeEventListener("focus", handleFocus);
      void supabase.removeChannel(channel);
    };
  }, [userId]);

  function showMessage(text: string) {
    setMessage(text);
    window.setTimeout(() => setMessage(""), 3500);
  }

  function handlePhotoChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];

    if (!file) return;

    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
      showMessage("Please choose a JPG, PNG or WEBP image.");
      event.target.value = "";
      return;
    }

    if (file.size > 5 * 1024 * 1024) {
      showMessage("Your profile photo must be smaller than 5 MB.");
      event.target.value = "";
      return;
    }

    setPhotoFile(file);
    setPhotoPreview(URL.createObjectURL(file));
  }

  function cancelEditing() {
    if (!profile) return;

    setForm({
      full_name: profile.full_name,
      username: profile.username,
      bio: profile.bio,
      website: profile.website,
    });

    setPhotoFile(null);
    setPhotoPreview(profile.avatar_url);
    setEditing(false);
  }

  async function saveProfile(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!profile || !userId) return;

    const cleanName = form.full_name.trim();
    const cleanUsername = form.username.trim().toLowerCase();
    const cleanBio = form.bio.trim();
    const cleanWebsite = form.website.trim();

    if (!cleanName) {
      showMessage("Please enter your full name.");
      return;
    }

    if (!/^[a-z0-9_]{3,20}$/.test(cleanUsername)) {
      showMessage(
        "Username must be 3–20 characters using letters, numbers or underscores."
      );
      return;
    }

    if (cleanBio.length > 150) {
      showMessage("Your bio cannot exceed 150 characters.");
      return;
    }

    if (cleanWebsite) {
      try {
        const parsed = new URL(
          /^https?:\/\//i.test(cleanWebsite)
            ? cleanWebsite
            : `https://${cleanWebsite}`
        );

        if (!["http:", "https:"].includes(parsed.protocol)) {
          throw new Error("Invalid website");
        }
      } catch {
        showMessage("Please enter a valid website address.");
        return;
      }
    }

    setSaving(true);

    let uploadedPath = "";

    try {
      let avatarUrl = profile.avatar_url;

      if (photoFile) {
        const safeName = photoFile.name.replace(/[^a-zA-Z0-9._-]/g, "_");
        uploadedPath = `${userId}/${Date.now()}-${safeName}`;

        const { error: uploadError } = await supabase.storage
          .from("avatars")
          .upload(uploadedPath, photoFile, {
            contentType: photoFile.type,
            upsert: false,
          });

        if (uploadError) throw uploadError;

        const { data: publicData } = supabase.storage
          .from("avatars")
          .getPublicUrl(uploadedPath);

        avatarUrl = publicData.publicUrl;
      }

      const { data, error } = await supabase
        .from("profiles")
        .update({
          full_name: cleanName,
          username: cleanUsername,
          bio: cleanBio,
          website: cleanWebsite,
          avatar_url: avatarUrl,
        })
        .eq("id", userId)
        .select(
          "full_name, username, email, joined_date, created_at, bio, website, avatar_url"
        )
        .maybeSingle();

      if (error) throw error;

      if (!data) {
        throw new Error(
          "Your profile could not be updated. Please check your account permissions."
        );
      }

      const updatedProfile: Profile = {
        full_name: data.full_name,
        username: data.username,
        email: data.email || profile.email,
        joined_date: data.joined_date,
        created_at: data.created_at,
        bio: data.bio || "",
        website: data.website || "",
        avatar_url: data.avatar_url || "",
      };

      setProfile(updatedProfile);
      setForm({
        full_name: updatedProfile.full_name,
        username: updatedProfile.username,
        bio: updatedProfile.bio,
        website: updatedProfile.website,
      });

      setPhotoFile(null);
      setPhotoPreview(updatedProfile.avatar_url);
      setEditing(false);
      showMessage("Your BharatGram profile has been updated!");
    } catch (error: unknown) {
      console.error("Profile update error:", error);

      if (uploadedPath) {
        await supabase.storage.from("avatars").remove([uploadedPath]);
      }

      const errorText =
        error instanceof Error ? error.message : "";

      if (
        errorText.toLowerCase().includes("duplicate") ||
        errorText.toLowerCase().includes("unique")
      ) {
        showMessage("That username is already taken. Please choose another.");
      } else if (
        errorText.toLowerCase().includes("row-level security") ||
        errorText.toLowerCase().includes("permission")
      ) {
        showMessage("Permission denied. Please check your Supabase policies.");
      } else {
        showMessage(errorText || "Unable to update your profile. Please try again.");
      }
    } finally {
      setSaving(false);
    }
  }

  async function shareProfile() {
    try {
      await navigator.clipboard.writeText(window.location.href);
      showMessage("Profile link copied!");
    } catch {
      showMessage("Unable to copy the profile link on this device.");
    }
  }

  function formatCount(count: number) {
    if (count <= 9999) return count.toLocaleString("en-IN");

    return new Intl.NumberFormat("en", {
      notation: "compact",
      maximumFractionDigits: 1,
    }).format(count);
  }

  function scrollToPosts() {
    setActiveTab("Posts");

    window.setTimeout(() => {
      document.getElementById("posts-grid")?.scrollIntoView({
        behavior: "smooth",
        block: "start",
      });
    }, 50);
  }

  const initials = (profile?.full_name || "BG")
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0])
    .join("")
    .toUpperCase();

  const inputClass =
    "w-full rounded-xl border border-slate-200 bg-white px-4 py-3 text-slate-900 outline-none transition focus:border-green-600 focus:ring-2 focus:ring-green-100";

  const labelClass =
    "mb-2 block text-sm font-bold text-slate-700";

  if (loading) {
    return (
      <main className="flex min-h-screen items-center justify-center px-4">
        <div className="rounded-2xl bg-white/85 p-8 text-center shadow-lg">
          <div className="mx-auto mb-4 h-10 w-10 animate-spin rounded-full border-4 border-green-200 border-t-green-700" />
          <p className="font-semibold text-slate-700">
            Loading your BharatGram profile...
          </p>
        </div>
      </main>
    );
  }

  if (!profile) {
    return (
      <main className="flex min-h-screen items-center justify-center px-4">
        <div className="w-full max-w-md rounded-3xl bg-white/90 p-8 text-center shadow-xl">
          <h1 className="text-3xl font-black">
            <span className="text-orange-500">Bharat</span>
            <span className="text-green-700">Gram</span>
          </h1>
          <p className="mt-5 text-slate-600">{message}</p>
          <Link
            href="/login"
            className="mt-6 inline-flex rounded-full bg-green-700 px-7 py-3 font-bold text-white"
          >
            Log in
          </Link>
          <Link href="/feed" className="mt-4 block text-sm font-semibold text-slate-500">
            Back to Feed
          </Link>
        </div>
      </main>
    );
  }

  const profileStats = [
    {
      label: "Posts",
      count: stats.posts_count,
      onClick: scrollToPosts,
    },
    {
      label: "Followers",
      count: stats.followers_count,
      href: `/profile/${encodeURIComponent(profile.username)}/followers`,
    },
    {
      label: "Following",
      count: stats.following_count,
      href: `/profile/${encodeURIComponent(profile.username)}/following`,
    },
  ];

  return (
    <main className="min-h-screen pb-24 text-slate-900 lg:pb-8">
      <header className="sticky top-0 z-40 border-b border-white/60 bg-white/85 backdrop-blur-xl">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 lg:px-8">
          <Link href="/feed" className="text-2xl font-black tracking-tight">
            <span className="text-orange-600">Bharat</span>
            <span className="text-green-700">Gram</span>
          </Link>
          <Link
            href="/feed"
            className="rounded-full bg-green-700 px-5 py-2.5 text-sm font-bold text-white hover:bg-green-800"
          >
            Back to Feed
          </Link>
        </div>
      </header>

      {message && (
        <div
          role="status"
          className="fixed left-1/2 top-20 z-50 max-w-[90%] -translate-x-1/2 rounded-full bg-slate-900 px-5 py-3 text-center text-sm text-white shadow-xl"
        >
          {message}
        </div>
      )}

      <div className="mx-auto max-w-5xl px-4 py-8 sm:px-8">
        <section className="rounded-3xl border border-white/70 bg-white/80 p-5 shadow-sm backdrop-blur-md sm:p-9">
          <div className="flex flex-col gap-7 sm:flex-row sm:items-center sm:gap-12">
            <div className="flex shrink-0 justify-center sm:w-1/3">
              <div className="flex h-32 w-32 items-center justify-center overflow-hidden rounded-full bg-gradient-to-br from-orange-400 via-white to-green-600 p-1 shadow-lg sm:h-40 sm:w-40">
                {profile.avatar_url ? (
                  <img
                    src={profile.avatar_url}
                    alt="Profile"
                    className="h-full w-full rounded-full border-4 border-white object-cover"
                  />
                ) : (
                  <div className="flex h-full w-full items-center justify-center rounded-full border-4 border-white bg-slate-100 text-4xl font-black text-slate-800 sm:text-5xl">
                    {initials}
                  </div>
                )}
              </div>
            </div>

            <div className="min-w-0 flex-1">
              <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
                <h1 className="break-all text-2xl font-semibold sm:text-3xl">
                  {profile.username}
                </h1>
                <div className="flex flex-wrap gap-2">
                  <button
                    onClick={() => setEditing(!editing)}
                    className="rounded-xl bg-slate-200 px-5 py-2.5 text-sm font-bold text-slate-800 transition hover:bg-slate-300"
                  >
                    {editing ? "Close Editor" : "Edit Profile"}
                  </button>
                  <button
                    onClick={shareProfile}
                    className="rounded-xl bg-green-700 px-5 py-2.5 text-sm font-bold text-white transition hover:bg-green-800"
                  >
                    Share Profile
                  </button>
                </div>
              </div>

              <div className="mt-5 text-center sm:text-left">
                <h2 className="text-lg font-bold">{profile.full_name}</h2>
                {profile.bio && (
                  <p className="mt-2 whitespace-pre-wrap text-sm">{profile.bio}</p>
                )}
                {profile.website && (
                  <a
                    href={
                      /^https?:\/\//i.test(profile.website)
                        ? profile.website
                        : `https://${profile.website}`
                    }
                    target="_blank"
                    rel="noopener noreferrer"
                    className="mt-2 inline-block break-all text-sm font-semibold text-blue-700 hover:underline"
                  >
                    {profile.website}
                  </a>
                )}
                <p className="mt-2 text-sm text-slate-500">{profile.email}</p>
                <p className="mt-3 text-sm font-medium text-green-800">
                  🇮🇳 Create • Share • Connect • Earn
                </p>
                <p className="mt-2 text-xs text-slate-400">BharatGram member</p>
              </div>

              {/* Mobile: three equal columns. Desktop: inline statistics. */}
              <div className="mt-7 grid grid-cols-3 divide-x divide-slate-200 border-y border-slate-100 py-4 text-center sm:flex sm:justify-start sm:gap-7 sm:divide-x-0 sm:border-0 sm:py-2 sm:text-left">
                {profileStats.map((item) => {
                  const content = (
                    <>
                      <span className="block text-xl font-black text-slate-900 sm:inline">
                        {formatCount(item.count)}
                      </span>
                      <span className="mt-1 block text-xs text-slate-500 sm:ml-1.5 sm:mt-0 sm:inline sm:text-sm">
                        {item.label}
                      </span>
                    </>
                  );

                  const commonClass =
                    "min-w-0 px-2 transition hover:text-green-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-green-600 focus-visible:ring-offset-2 sm:px-0";

                  return item.href ? (
                    <Link
                      key={item.label}
                      href={item.href}
                      title={`${item.count.toLocaleString("en-IN")} ${item.label}`}
                      className={commonClass}
                    >
                      {content}
                    </Link>
                  ) : (
                    <button
                      key={item.label}
                      type="button"
                      onClick={item.onClick}
                      title={`${item.count.toLocaleString("en-IN")} ${item.label}`}
                      className={commonClass}
                    >
                      {content}
                    </button>
                  );
                })}
              </div>
              {statsLoading && (
                <p className="mt-1 text-center text-xs text-slate-400 sm:text-left">
                  Updating profile statistics...
                </p>
              )}

            </div>
          </div>
        </section>

        {editing && (
          <section className="mt-7 rounded-3xl border border-white/70 bg-white/90 p-5 shadow-lg backdrop-blur-md sm:p-8">
            <h2 className="text-2xl font-black">Edit Profile</h2>
            <p className="mt-2 text-sm text-slate-500">
              Update your BharatGram identity and personal details.
            </p>

            <form onSubmit={saveProfile} className="mt-7 space-y-5">
              <div className="flex flex-col items-center gap-4 sm:flex-row">
                <div className="flex h-24 w-24 shrink-0 items-center justify-center overflow-hidden rounded-full bg-gradient-to-br from-orange-400 via-white to-green-600 p-1">
                  {photoPreview ? (
                    <img
                      src={photoPreview}
                      alt="New profile preview"
                      className="h-full w-full rounded-full border-4 border-white object-cover"
                    />
                  ) : (
                    <div className="flex h-full w-full items-center justify-center rounded-full border-4 border-white bg-slate-100 text-2xl font-black">
                      {initials}
                    </div>
                  )}
                </div>
                <div className="text-center sm:text-left">
                  <label className="inline-flex cursor-pointer rounded-full bg-green-700 px-5 py-3 text-sm font-bold text-white hover:bg-green-800">
                    Change Profile Photo
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      onChange={handlePhotoChange}
                      className="hidden"
                    />
                  </label>
                  <p className="mt-2 text-xs text-slate-500">
                    JPG, PNG or WEBP • Maximum 5 MB
                  </p>
                </div>
              </div>

              <div>
                <label htmlFor="full_name" className={labelClass}>Full Name</label>
                <input
                  id="full_name"
                  value={form.full_name}
                  onChange={(e) => setForm({ ...form, full_name: e.target.value })}
                  maxLength={100}
                  required
                  className={inputClass}
                />
              </div>

              <div>
                <label htmlFor="username" className={labelClass}>Username</label>
                <input
                  id="username"
                  value={form.username}
                  onChange={(e) => setForm({ ...form, username: e.target.value.toLowerCase() })}
                  minLength={3}
                  maxLength={20}
                  pattern="[a-z0-9_]{3,20}"
                  required
                  className={inputClass}
                />
                <p className="mt-2 text-xs text-slate-500">
                  3–20 characters. Letters, numbers and underscores only.
                </p>
              </div>

              <div>
                <label htmlFor="bio" className={labelClass}>Bio</label>
                <textarea
                  id="bio"
                  value={form.bio}
                  onChange={(e) => setForm({ ...form, bio: e.target.value })}
                  maxLength={150}
                  rows={4}
                  placeholder="Tell the BharatGram community about yourself..."
                  className={inputClass}
                />
                <p className="mt-1 text-right text-xs text-slate-500">
                  {form.bio.length}/150
                </p>
              </div>

              <div>
                <label htmlFor="website" className={labelClass}>Website</label>
                <input
                  id="website"
                  type="text"
                  value={form.website}
                  onChange={(e) => setForm({ ...form, website: e.target.value })}
                  placeholder="www.example.com"
                  className={inputClass}
                />
              </div>

              <div className="rounded-xl bg-slate-50 p-4">
                <p className="text-sm font-bold text-slate-700">Email address</p>
                <p className="mt-1 break-all text-sm text-slate-500">{profile.email}</p>
                <p className="mt-2 text-xs text-slate-400">
                  Email changes are managed separately through account settings.
                </p>
              </div>

              <div className="flex flex-col gap-3 pt-2 sm:flex-row">
                <button
                  type="submit"
                  disabled={saving}
                  className="rounded-xl bg-green-700 px-7 py-3.5 font-bold text-white transition hover:bg-green-800 disabled:opacity-60"
                >
                  {saving ? "Saving Changes..." : "Save Changes"}
                </button>
                <button
                  type="button"
                  onClick={cancelEditing}
                  disabled={saving}
                  className="rounded-xl border border-slate-300 px-7 py-3.5 font-bold text-slate-700 hover:bg-slate-100"
                >
                  Cancel
                </button>
              </div>
            </form>
          </section>
        )}

        <section id="posts-grid" className="mt-8 scroll-mt-24">
          <div className="flex justify-center border-y border-white/80">
            {["Posts", "Reels", "Saved"].map((tab) => (
              <button
                key={tab}
                onClick={() => setActiveTab(tab)}
                className={`min-w-24 border-t-2 px-5 py-4 text-xs font-bold tracking-wider transition sm:min-w-32 ${
                  activeTab === tab
                    ? "border-green-700 text-green-800"
                    : "border-transparent text-slate-500 hover:text-slate-800"
                }`}
              >
                {tab.toUpperCase()}
              </button>
            ))}
          </div>

          <div className="flex min-h-72 flex-col items-center justify-center rounded-3xl px-5 py-12 text-center">
            <div className="flex h-20 w-20 items-center justify-center rounded-full border-2 border-slate-800 text-4xl">
              {activeTab === "Posts" ? "▧" : activeTab === "Reels" ? "▶" : "🔖"}
            </div>
            <h2 className="mt-5 text-2xl font-black">
              {activeTab === "Posts"
                ? "Share Your First Moment"
                : activeTab === "Reels"
                  ? "Your Reels Will Appear Here"
                  : "Your Saved Posts"}
            </h2>
            <p className="mt-3 max-w-sm text-sm leading-6 text-slate-600">
              {activeTab === "Posts"
                ? "Your photos, videos and posts will appear here when you start sharing with the BharatGram community."
                : activeTab === "Reels"
                  ? "Your video creations will be displayed here."
                  : "Posts you save will be collected here for easy access."}
            </p>
            <Link
              href="/feed"
              className="mt-6 rounded-full bg-green-700 px-7 py-3 text-sm font-bold text-white shadow-md transition hover:bg-green-800"
            >
              Explore BharatGram
            </Link>
          </div>
        </section>

        <footer className="py-8 text-center text-xs text-slate-500">
          © 2026 BharatGram • Create | Share | Connect | Earn
        </footer>
      </div>

      <nav className="fixed bottom-0 left-0 right-0 z-40 flex items-center justify-around border-t border-white/70 bg-white/95 px-2 py-2 shadow-[0_-4px_20px_rgba(0,0,0,0.06)] backdrop-blur-xl lg:hidden">
        {[
          ["⌂", "Home", "/feed"],
          ["⌕", "Explore", "/feed"],
          ["＋", "Create", "/feed"],
          ["▣", "Reels", "/feed"],
          ["♙", "Profile", "/profile"],
        ].map(([icon, label, href]) => (
          <Link
            key={label}
            href={href}
            className={`flex min-w-0 flex-col items-center gap-1 px-3 py-1 text-xs font-semibold ${
              label === "Profile" ? "text-green-800" : "text-slate-600"
            }`}
          >
            <span className="text-2xl leading-7">{icon}</span>
            <span>{label}</span>
          </Link>
        ))}
      </nav>
    </main>
  );
}

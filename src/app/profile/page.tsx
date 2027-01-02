
"use client";

import {
  useEffect,
  useRef,
  useState,
  type ChangeEvent,
  type FormEvent,
} from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";
import ProfilePostViewer, {
  type ViewerPost,
} from "./ProfilePostViewer";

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

type PostMedia = {
  id: string;
  media_type: string;
  storage_path: string;
  position: number;
  signedUrl: string;
};

type ProfilePost = {
  id: string;
  user_id: string;
  post_type: string;
  content: string | null;
  created_at: string;
  media: PostMedia[];
  viewCount: number;
};

const EMPTY_STATS: ProfileStats = {
  posts_count: 0,
  followers_count: 0,
  following_count: 0,
};

const TABS = ["Posts", "Reels", "Saved"] as const;
type ProfileTab = (typeof TABS)[number];

export default function ProfilePage() {
  const router = useRouter();
  const [profileHeaderMenuOpen, setProfileHeaderMenuOpen] = useState(false);
  const profileHeaderMenuRef = useRef<HTMLDivElement>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const [activeTab, setActiveTab] = useState<ProfileTab>("Posts");
  const [editing, setEditing] = useState(false);
  const [userId, setUserId] = useState("");
  const [photoFile, setPhotoFile] = useState<File | null>(null);
  const [photoPreview, setPhotoPreview] = useState("");
  const [stats, setStats] = useState<ProfileStats>(EMPTY_STATS);
  const [statsLoading, setStatsLoading] = useState(false);

  const [posts, setPosts] = useState<ProfilePost[]>([]);
  const [postsLoading, setPostsLoading] = useState(false);
  const [postsError, setPostsError] = useState("");

  const [selectedPostIndex, setSelectedPostIndex] = useState<number | null>(
    null
  );

  const [form, setForm] = useState({
    full_name: "",
    username: "",
    bio: "",
    website: "",
  });

  useEffect(() => {
    if (!profileHeaderMenuOpen) return;

    const closeOnOutsidePress = (event: PointerEvent) => {
      if (
        profileHeaderMenuRef.current &&
        !profileHeaderMenuRef.current.contains(event.target as Node)
      ) {
        setProfileHeaderMenuOpen(false);
      }
    };
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") setProfileHeaderMenuOpen(false);
    };

    document.addEventListener("pointerdown", closeOnOutsidePress);
    document.addEventListener("keydown", closeOnEscape);
    return () => {
      document.removeEventListener("pointerdown", closeOnOutsidePress);
      document.removeEventListener("keydown", closeOnEscape);
    };
  }, [profileHeaderMenuOpen]);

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

  async function loadProfileContent(
    profileId: string,
    tab: ProfileTab,
    isActive: () => boolean
  ) {
    setPostsLoading(true);
    setPostsError("");

    try {
      let postIds: string[] = [];
      let postQuery;

      if (tab === "Saved") {
        const { data: savedRows, error: savedError } = await supabase
          .from("saved_posts")
          .select("post_id")
          .eq("user_id", profileId);

        if (savedError) throw savedError;

        postIds = (savedRows || [])
          .map((row) => row.post_id)
          .filter((id): id is string => Boolean(id));

        if (postIds.length === 0) {
          if (isActive()) setPosts([]);
          return;
        }

        postQuery = supabase
          .from("posts")
          .select("id, user_id, post_type, content, created_at")
          .in("id", postIds)
          .order("created_at", { ascending: false });
      } else {
        postQuery = supabase
          .from("posts")
          .select("id, user_id, post_type, content, created_at")
          .eq("user_id", profileId)
          .order("created_at", { ascending: false });

        if (tab === "Reels") {
          postQuery = postQuery.in("post_type", ["video", "reel"]);
        }
      }

      const { data: postRows, error: postError } = await postQuery;

      if (postError) throw postError;

      const rows = postRows || [];

      if (rows.length === 0) {
        if (isActive()) setPosts([]);
        return;
      }

      const ids = rows.map((post) => post.id);

      // Load view counts for all posts in this profile tab.
      const { data: viewRows, error: viewError } = await supabase.rpc(
        "get_post_view_counts",
        { p_post_ids: ids }
      );

      if (viewError) {
        console.error("Profile post view counts error:", viewError);
      }

      const viewCountByPost = new Map<string, number>();

      for (const row of (viewRows || []) as {
        post_id: string;
        view_count: number | string;
      }[]) {
        viewCountByPost.set(row.post_id, Number(row.view_count || 0));
      }

      const { data: mediaRows, error: mediaError } = await supabase
        .from("post_media")
        .select("id, post_id, media_type, storage_path, position")
        .in("post_id", ids)
        .order("position", { ascending: true });

      if (mediaError) throw mediaError;

      const mediaByPost = new Map<string, PostMedia[]>();

      for (const media of mediaRows || []) {
        const { data: signedData, error: signedError } =
          await supabase.storage
            .from("posts")
            .createSignedUrl(media.storage_path, 60 * 60);

        if (signedError) {
          console.error("Media URL error:", signedError);
          continue;
        }

        const item: PostMedia = {
          id: media.id,
          media_type: media.media_type,
          storage_path: media.storage_path,
          position: media.position,
          signedUrl: signedData.signedUrl,
        };

        const existing = mediaByPost.get(media.post_id) || [];
        existing.push(item);
        mediaByPost.set(media.post_id, existing);
      }

      const formattedPosts: ProfilePost[] = rows.map((post) => ({
        ...post,
        media: mediaByPost.get(post.id) || [],
        viewCount: viewCountByPost.get(post.id) || 0,
      }));

      if (isActive()) setPosts(formattedPosts);
    } catch (error) {
      console.error("Profile content loading error:", error);

      if (isActive()) {
        setPosts([]);
        setPostsError(
          "We couldn't load this content. Please refresh the page and try again."
        );
      }
    } finally {
      if (isActive()) setPostsLoading(false);
    }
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

  useEffect(() => {
    if (!userId) return;

    let active = true;

    void loadProfileContent(userId, activeTab, () => active);

    return () => {
      active = false;
    };
  }, [userId, activeTab]);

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

  async function handleProfileMenuSignOut() {
    setProfileHeaderMenuOpen(false);
    const { error } = await supabase.auth.signOut();
    if (error) {
      showMessage("Unable to log out. Please try again.");
      return;
    }
    router.replace("/login");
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
        showMessage(
          errorText || "Unable to update your profile. Please try again."
        );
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

  function formatPostDate(date: string) {
    return new Date(date).toLocaleDateString("en-IN", {
      day: "numeric",
      month: "short",
      year: "numeric",
    });
  }

  function openPost(index: number) {
    setSelectedPostIndex(index);
  }

  function closePostViewer() {
    setSelectedPostIndex(null);
  }

  function showPreviousPost() {
    setSelectedPostIndex((current) =>
      current !== null && current > 0 ? current - 1 : current
    );
  }

  function showNextPost() {
    setSelectedPostIndex((current) =>
      current !== null && current < posts.length - 1
        ? current + 1
        : current
    );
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
          <Link
            href="/feed"
            className="mt-4 block text-sm font-semibold text-slate-500"
          >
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

  const selectedPost =
    selectedPostIndex !== null ? posts[selectedPostIndex] : null;

  const viewerPost: ViewerPost | null = selectedPost
    ? {
        id: selectedPost.id,
        user_id: selectedPost.user_id,
        post_type: selectedPost.post_type,
        content: selectedPost.content,
        created_at: selectedPost.created_at,
        media: selectedPost.media.map((item) => ({
          id: item.id,
          media_type: item.media_type,
          signedUrl: item.signedUrl,
        })),
      }
    : null;

  return (
    <main className="min-h-screen pb-24 text-slate-900 lg:pb-8">
      <header className="bharat-mobile-header sticky top-0 z-40 border-b border-white/60 bg-white/85 backdrop-blur-xl">
        <div className="mx-auto grid h-14 max-w-7xl grid-cols-3 items-center px-4 lg:h-16 lg:px-8">
          <div className="flex items-center justify-start">
            <Link href="/feed" aria-label="Create" className="flex h-9 w-9 items-center justify-center rounded-full text-3xl font-light text-slate-900">+</Link>
          </div>
          <div className="relative flex items-center justify-center gap-1" ref={profileHeaderMenuRef}>
            <Link href="/feed" className="whitespace-nowrap text-xl font-black tracking-tight sm:text-2xl">
              <span className="text-orange-600">Bharat</span>
              <span className="text-green-700">Gram</span>
            </Link>
            <button
              type="button"
              onClick={() => setProfileHeaderMenuOpen((open) => !open)}
              aria-expanded={profileHeaderMenuOpen}
              aria-haspopup="menu"
              aria-label="Open account menu"
              className="ml-0.5 flex h-7 w-6 items-center justify-center rounded-full text-slate-800 hover:bg-slate-100"
            >
              <svg aria-hidden="true" viewBox="0 0 20 20" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="m5.5 7.5 4.5 4.5 4.5-4.5" /></svg>
            </button>
            {profileHeaderMenuOpen && (
              <div role="menu" className="absolute left-1/2 top-full z-50 mt-3 w-52 -translate-x-1/2 rounded-xl border border-slate-200 bg-white p-2 shadow-xl">
                <Link role="menuitem" href="/profile" onClick={() => setProfileHeaderMenuOpen(false)} className="block rounded-lg px-3 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50">Profile</Link>
                <Link role="menuitem" href="/signup" onClick={() => setProfileHeaderMenuOpen(false)} className="block rounded-lg px-3 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50">Add New Account</Link>
                <button role="menuitem" type="button" onClick={() => { setProfileHeaderMenuOpen(false); showMessage("Profile settings will be available here soon."); }} className="block w-full rounded-lg px-3 py-2.5 text-left text-sm font-semibold text-slate-700 hover:bg-slate-50">Settings</button>
                <div className="my-1 border-t border-slate-100" />
                <button role="menuitem" type="button" onClick={() => void handleProfileMenuSignOut()} className="block w-full rounded-lg px-3 py-2.5 text-left text-sm font-semibold text-red-600 hover:bg-red-50">Log Out</button>
              </div>
            )}
          </div>
          <div className="flex items-center justify-end gap-3">
            <button type="button" aria-label="Menu" onClick={() => setProfileHeaderMenuOpen((open) => !open)} className="text-[23px] leading-none text-slate-800">☰</button>
            <button type="button" aria-label="Settings" onClick={() => showMessage("Profile settings will be available here soon.")} className="text-[23px] leading-none text-slate-800">⚙</button>
          </div>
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
                  <p className="mt-2 whitespace-pre-wrap text-sm">
                    {profile.bio}
                  </p>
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
                <p className="mt-2 text-xs text-slate-400">
                  BharatGram member
                </p>
              </div>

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
                <label htmlFor="full_name" className={labelClass}>
                  Full Name
                </label>
                <input
                  id="full_name"
                  value={form.full_name}
                  onChange={(e) =>
                    setForm({ ...form, full_name: e.target.value })
                  }
                  maxLength={100}
                  required
                  className={inputClass}
                />
              </div>

              <div>
                <label htmlFor="username" className={labelClass}>
                  Username
                </label>
                <input
                  id="username"
                  value={form.username}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      username: e.target.value.toLowerCase(),
                    })
                  }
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
                <label htmlFor="bio" className={labelClass}>
                  Bio
                </label>
                <textarea
                  id="bio"
                  value={form.bio}
                  onChange={(e) =>
                    setForm({ ...form, bio: e.target.value })
                  }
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
                <label htmlFor="website" className={labelClass}>
                  Website
                </label>
                <input
                  id="website"
                  type="text"
                  value={form.website}
                  onChange={(e) =>
                    setForm({ ...form, website: e.target.value })
                  }
                  placeholder="www.example.com"
                  className={inputClass}
                />
              </div>

              <div className="rounded-xl bg-slate-50 p-4">
                <p className="text-sm font-bold text-slate-700">
                  Email address
                </p>
                <p className="mt-1 break-all text-sm text-slate-500">
                  {profile.email}
                </p>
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
            {TABS.map((tab) => (
              <button
                key={tab}
                onClick={() => {
                  setSelectedPostIndex(null);
                  setActiveTab(tab);
                }}
                aria-pressed={activeTab === tab}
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

          {postsLoading ? (
            <div className="flex min-h-72 flex-col items-center justify-center text-center">
              <div className="h-10 w-10 animate-spin rounded-full border-4 border-green-200 border-t-green-700" />
              <p className="mt-4 text-sm font-semibold text-slate-600">
                Loading {activeTab.toLowerCase()}...
              </p>
            </div>
          ) : postsError ? (
            <div className="flex min-h-72 flex-col items-center justify-center px-5 text-center">
              <p className="max-w-md text-sm text-red-700">{postsError}</p>
              <button
                type="button"
                onClick={() => {
                  if (userId) {
                    void loadProfileContent(userId, activeTab, () => true);
                  }
                }}
                className="mt-5 rounded-full bg-green-700 px-6 py-3 text-sm font-bold text-white hover:bg-green-800"
              >
                Try Again
              </button>
            </div>
          ) : posts.length === 0 ? (
            <div className="flex min-h-72 flex-col items-center justify-center rounded-3xl px-5 py-12 text-center">
              <div className="flex h-20 w-20 items-center justify-center rounded-full border-2 border-slate-800 text-4xl">
                {activeTab === "Posts"
                  ? "▧"
                  : activeTab === "Reels"
                    ? "▶"
                    : "🔖"}
              </div>
              <h2 className="mt-5 text-2xl font-black">
                {activeTab === "Posts"
                  ? "No Posts Yet"
                  : activeTab === "Reels"
                    ? "No Reels Yet"
                    : "No Saved Posts Yet"}
              </h2>
              <p className="mt-3 max-w-sm text-sm leading-6 text-slate-600">
                {activeTab === "Posts"
                  ? "Your photos, videos and posts will appear here when you share them with the BharatGram community."
                  : activeTab === "Reels"
                    ? "Your video creations will appear here."
                    : "Posts you save from the feed will be collected here."}
              </p>
              <Link
                href="/feed"
                className="mt-6 rounded-full bg-green-700 px-7 py-3 text-sm font-bold text-white shadow-md transition hover:bg-green-800"
              >
                Explore BharatGram
              </Link>
            </div>
          ) : (
            <div className="mt-5 grid grid-cols-2 gap-2 sm:grid-cols-3 sm:gap-4">
              {posts.map((post, index) => {
                const firstMedia = post.media[0];
                const isVideo =
                  firstMedia?.media_type === "video" ||
                  (post.post_type === "video" || post.post_type === "reel");
                const isCarousel =
                  post.post_type === "carousel" || post.media.length > 1;

                return (
                  <button
                    key={post.id}
                    type="button"
                    onClick={() => openPost(index)}
                    aria-label={`Open ${isVideo ? "Reel" : "post"} ${index + 1}`}
                    className={`group relative block w-full ${
                      activeTab === "Reels" ? "aspect-[9/16]" : "aspect-[3/4]"
                    } overflow-hidden rounded-xl bg-slate-200 text-left shadow-sm focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-green-600 sm:rounded-2xl`}
                  >
                    {firstMedia ? (
                      firstMedia.media_type === "video" ? (
                        <div className="relative h-full w-full">
                          <video
                            src={firstMedia.signedUrl}
                            className="h-full w-full object-cover"
                            muted
                            playsInline
                            preload="metadata"
                          />
                          <span className="absolute inset-0 flex items-center justify-center bg-black/10 text-4xl text-white drop-shadow-lg">
                            ▶
                          </span>
                        </div>
                      ) : (
                        <img
                          src={firstMedia.signedUrl}
                          alt={post.content || "BharatGram post"}
                          loading="lazy"
                          className="h-full w-full object-cover transition duration-300 group-hover:scale-105"
                        />
                      )
                    ) : (
                      <div className="flex h-full w-full flex-col justify-between overflow-hidden bg-white p-4 sm:p-6">
                        <span className="text-xs font-bold uppercase tracking-wider text-green-700">
                          BharatGram
                        </span>
                        <p className="line-clamp-6 break-words text-sm font-semibold text-slate-800 sm:text-base">
                          {post.content || "Text post"}
                        </p>
                        <span className="text-[10px] text-slate-400">
                          {formatPostDate(post.created_at)}
                        </span>
                      </div>
                    )}

                    {isVideo && firstMedia && (
                      <span className="pointer-events-none absolute right-3 top-3 rounded-full bg-black/65 px-2.5 py-1 text-xs font-bold text-white">
                        ▶ Reel
                      </span>
                    )}

                    {isCarousel && (
                      <span className="pointer-events-none absolute right-3 top-3 rounded-full bg-black/65 px-2.5 py-1 text-xs font-bold text-white">
                        ▧ {post.media.length}
                      </span>
                    )}

                    <span className="pointer-events-none absolute bottom-2 right-2 z-10 flex items-center gap-1.5 rounded-full bg-black/75 px-2.5 py-1.5 text-xs font-bold text-white shadow-lg">
                      <svg
                        xmlns="http://www.w3.org/2000/svg"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2"
                        className="h-4 w-4"
                        aria-hidden="true"
                      >
                        <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7Z" />
                        <circle cx="12" cy="12" r="3" />
                      </svg>
                      {formatCount(post.viewCount)}
                    </span>

                    {post.content && firstMedia && (
                      <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/75 to-transparent p-3 pt-10 opacity-0 transition group-hover:opacity-100">
                        <p className="line-clamp-3 text-xs font-medium text-white">
                          {post.content}
                        </p>
                      </div>
                    )}
                  </button>
                );
              })}
            </div>
          )}
        </section>

        <footer className="py-8 text-center text-xs text-slate-500">
          © 2026 BharatGram • Create | Share | Connect | Earn
        </footer>
      </div>

      <nav className="bharat-mobile-footer fixed bottom-0 left-0 right-0 z-40 flex h-[58px] items-center justify-around border-t border-white/70 bg-white/95 px-2 shadow-[0_-4px_20px_rgba(0,0,0,0.06)] backdrop-blur-xl lg:hidden" aria-label="Mobile navigation">
        <Link href="/feed" aria-label="Home" className="flex h-full min-w-0 flex-1 items-center justify-center text-slate-800"><span className="text-[27px] leading-none">⌂</span><span className="bharat-nav-label">Home</span></Link>
        <Link href="/feed?open=reels" aria-label="Reels" className="flex h-full min-w-0 flex-1 items-center justify-center text-slate-800"><span className="text-[25px] leading-none">▣</span><span className="bharat-nav-label">Reels</span></Link>
        <Link href="/messages" aria-label="Messages" className="flex h-full min-w-0 flex-1 items-center justify-center text-slate-800"><span className="text-[25px] leading-none">✉</span><span className="bharat-nav-label">Messages</span></Link>
        <Link href="/search" aria-label="Search" className="flex h-full min-w-0 flex-1 items-center justify-center text-slate-800"><span className="text-[27px] leading-none">⌕</span><span className="bharat-nav-label">Search</span></Link>
        <Link href="/profile" aria-label="Profile" className="flex h-full min-w-0 flex-1 items-center justify-center">
          <span className="flex h-7 w-7 items-center justify-center overflow-hidden rounded-full border-2 border-slate-800 bg-gradient-to-br from-orange-400 via-white to-green-500 text-xs font-bold text-slate-800">
            {profile?.avatar_url ? <img src={profile.avatar_url} alt="" className="h-full w-full object-cover" /> : "●"}
          </span><span className="bharat-nav-label">Profile</span>
        </Link>
      </nav>
      {viewerPost && selectedPostIndex !== null && (
        <ProfilePostViewer
          post={viewerPost}
          onClose={closePostViewer}
          onPrevious={showPreviousPost}
          onNext={showNextPost}
          hasPrevious={selectedPostIndex > 0}
          hasNext={selectedPostIndex < posts.length - 1}
          currentUserId={userId}
          onPostUpdated={(postId, content) => setPosts((current) => current.map((item) => item.id === postId ? { ...item, content } : item))}
          onPostDeleted={async () => {
            setSelectedPostIndex(null);
            await loadProfileContent(userId, activeTab, () => true);
            await loadStats(userId);
          }}
        />
      )}
    </main>
  );
}

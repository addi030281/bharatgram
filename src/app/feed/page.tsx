
"use client";

import { useState } from "react";

type Post = {
  id: number;
  name: string;
  username: string;
  location: string;
  avatar: string;
  image?: string;
  text: string;
  likes: number;
  dislikes: number;
  comments: number;
  time: string;
};

const startingPosts: Post[] = [
  {
    id: 1,
    name: "Aarav Sharma",
    username: "aaravtravels",
    location: "Manali, Himachal Pradesh",
    avatar: "AS",
    image:
      "https://images.unsplash.com/photo-1470770841072-f978cf4d019e?w=1200",
    text: "Exploring the beautiful mountains of India! Every journey has a story. 🇮🇳🏔️",
    likes: 248,
    dislikes: 12,
    comments: 32,
    time: "2 hours ago",
  },
  {
    id: 2,
    name: "Priya Das",
    username: "priyadas",
    location: "Odisha, India",
    avatar: "PD",
    text: "A new day, a new opportunity to create something beautiful. Keep believing in yourself! ❤️",
    likes: 126,
    dislikes: 5,
    comments: 18,
    time: "4 hours ago",
  },
];

const stories = [
  { name: "Your story", initials: "BG", color: "from-orange-400 to-green-600" },
  { name: "Aarav", initials: "AS", color: "from-orange-400 to-pink-500" },
  { name: "Priya", initials: "PD", color: "from-purple-400 to-pink-500" },
  { name: "Rahul", initials: "RK", color: "from-blue-400 to-cyan-500" },
  { name: "Sneha", initials: "SM", color: "from-pink-400 to-orange-400" },
  { name: "Ankit", initials: "AV", color: "from-green-400 to-teal-600" },
  { name: "Meera", initials: "MP", color: "from-yellow-400 to-red-500" },
];

const suggestions = [
  { initials: "RK", name: "Rahul Kumar", username: "rahulcreates" },
  { initials: "SM", name: "Sneha Mishra", username: "sneham" },
  { initials: "AV", name: "Ankit Verma", username: "ankitv" },
];

export default function FeedPage() {
  const [posts, setPosts] = useState(startingPosts);
  const [liked, setLiked] = useState<number[]>([]);
  const [disliked, setDisliked] = useState<number[]>([]);
  const [saved, setSaved] = useState<number[]>([]);
  const [reshared, setReshared] = useState<number[]>([]);
  const [following, setFollowing] = useState<string[]>([]);
  const [commentOpen, setCommentOpen] = useState<number[]>([]);
  const [commentText, setCommentText] = useState("");
  const [newPostText, setNewPostText] = useState("");
  const [composerOpen, setComposerOpen] = useState(false);
  const [notice, setNotice] = useState("");
  const [activeStory, setActiveStory] = useState<string | null>(null);

  function showNotice(message: string) {
    setNotice(message);
    window.setTimeout(() => setNotice(""), 2500);
  }

  function toggleLike(id: number) {
    const wasLiked = liked.includes(id);
    const wasDisliked = disliked.includes(id);

    setLiked((current) =>
      wasLiked ? current.filter((item) => item !== id) : [...current, id]
    );

    if (wasDisliked) {
      setDisliked((current) => current.filter((item) => item !== id));
    }

    setPosts((current) =>
      current.map((post) =>
        post.id === id
          ? {
              ...post,
              likes: post.likes + (wasLiked ? -1 : 1),
              dislikes: post.dislikes - (wasDisliked ? 1 : 0),
            }
          : post
      )
    );
  }

  function toggleDislike(id: number) {
    const wasDisliked = disliked.includes(id);
    const wasLiked = liked.includes(id);

    setDisliked((current) =>
      wasDisliked
        ? current.filter((item) => item !== id)
        : [...current, id]
    );

    if (wasLiked) {
      setLiked((current) => current.filter((item) => item !== id));
    }

    setPosts((current) =>
      current.map((post) =>
        post.id === id
          ? {
              ...post,
              dislikes: post.dislikes + (wasDisliked ? -1 : 1),
              likes: post.likes - (wasLiked ? 1 : 0),
            }
          : post
      )
    );
  }

  function toggleSave(id: number) {
    setSaved((current) =>
      current.includes(id)
        ? current.filter((item) => item !== id)
        : [...current, id]
    );
    showNotice(saved.includes(id) ? "Post removed from saved." : "Post saved!");
  }

  function toggleReshare(id: number) {
    const exists = reshared.includes(id);

    setReshared((current) =>
      exists ? current.filter((item) => item !== id) : [...current, id]
    );

    showNotice(exists ? "Reshare removed." : "Post reshared! (Demo)");
  }

  async function sharePost(id: number) {
    const url = `${window.location.origin}/feed#post-${id}`;

    try {
      await navigator.clipboard.writeText(url);
      showNotice("Post link copied!");
    } catch {
      showNotice(url);
    }
  }

  function toggleComments(id: number) {
    setCommentOpen((current) =>
      current.includes(id)
        ? current.filter((item) => item !== id)
        : [...current, id]
    );
  }

  function publishTextPost() {
    if (!newPostText.trim()) {
      showNotice("Please write something first.");
      return;
    }

    const post: Post = {
      id: Date.now(),
      name: "BharatGram Member",
      username: "youraccount",
      location: "India",
      avatar: "BG",
      text: newPostText.trim(),
      likes: 0,
      dislikes: 0,
      comments: 0,
      time: "Just now",
    };

    setPosts((current) => [post, ...current]);
    setNewPostText("");
    setComposerOpen(false);
    showNotice("Your demo post has been published!");
  }

  function toggleFollow(username: string) {
    const exists = following.includes(username);

    setFollowing((current) =>
      exists
        ? current.filter((item) => item !== username)
        : [...current, username]
    );
  }

  return (
    <main className="min-h-screen bg-transparent pb-20 text-slate-900 lg:pb-8">
      {/* Mobile and tablet header */}
      <header className="sticky top-0 z-40 border-b border-white/60 bg-white/85 backdrop-blur-xl">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 lg:px-8">
          <a href="/feed" className="text-2xl font-black tracking-tight">
            <span className="text-orange-600">Bharat</span>
            <span className="text-green-700">Gram</span>
          </a>

          <div className="hidden w-80 md:block">
            <input
              type="search"
              placeholder="Search BharatGram"
              className="w-full rounded-xl bg-slate-100 px-4 py-2.5 text-sm outline-none transition focus:ring-2 focus:ring-green-600"
            />
          </div>

          <div className="flex items-center gap-4">
            <button
              onClick={() => showNotice("Messaging is coming soon.")}
              className="text-2xl transition hover:scale-110"
              aria-label="Messages"
            >
              ✉
            </button>
            <button
              onClick={() => showNotice("Notifications are coming soon.")}
              className="text-2xl transition hover:scale-110"
              aria-label="Notifications"
            >
              ♡
            </button>
            <a
              href="/profile"
              className="flex h-9 w-9 items-center justify-center rounded-full bg-gradient-to-br from-orange-400 via-white to-green-600 text-xs font-black text-slate-800 ring-2 ring-white"
              aria-label="Your profile"
            >
              BG
            </a>
          </div>
        </div>
      </header>

      {notice && (
        <div className="fixed left-1/2 top-20 z-[70] -translate-x-1/2 rounded-full bg-slate-900 px-5 py-3 text-sm font-medium text-white shadow-xl">
          {notice}
        </div>
      )}

      {/* Main responsive layout */}
      <div className="mx-auto grid max-w-7xl gap-8 px-3 py-6 sm:px-5 lg:grid-cols-[230px_minmax(0,600px)_300px] lg:px-8">

        {/* Desktop navigation */}
        <aside className="hidden lg:block">
          <nav className="sticky top-24 space-y-2">
            {[
              ["⌂", "Home", "/feed"],
              ["⌕", "Explore", "#"],
              ["▣", "Reels", "#"],
              ["✉", "Messages", "#"],
              ["♡", "Notifications", "#"],
              ["＋", "Create", "#"],
              ["♙", "Profile", "/profile"],
            ].map(([icon, label, href]) => (
              <a
                key={label}
                href={href}
                onClick={(event) => {
                  if (href === "#") {
                    event.preventDefault();
                    if (label === "Create") {
                      setComposerOpen(true);
                    } else {
                      showNotice(`${label} is coming soon.`);
                    }
                  }
                }}
                className={`flex items-center gap-4 rounded-xl px-4 py-3.5 text-base transition hover:bg-white/80 ${
                  label === "Home"
                    ? "bg-white/80 font-bold text-green-800 shadow-sm"
                    : "font-medium text-slate-700"
                }`}
              >
                <span className="w-7 text-center text-2xl">{icon}</span>
                {label}
              </a>
            ))}
          </nav>

          <div className="mt-12 px-4 text-xs leading-6 text-slate-500">
            About · Help · Privacy · Terms
            <br />
            © 2026 BharatGram
            <br />
            Create | Share | Connect | Earn
          </div>
        </aside>

        {/* Central feed */}
        <section className="min-w-0 space-y-6">

          {/* Stories */}
          <div className="rounded-2xl border border-white/70 bg-white/80 p-4 shadow-sm backdrop-blur">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="font-bold text-slate-800">Stories</h2>
              <button
                onClick={() => showNotice("All stories are coming soon.")}
                className="text-xs font-semibold text-green-700"
              >
                See all
              </button>
            </div>

            <div className="flex gap-4 overflow-x-auto pb-2">
              {stories.map((story, index) => (
                <button
                  key={story.name}
                  onClick={() =>
                    index === 0
                      ? showNotice("Story creation is coming soon.")
                      : setActiveStory(story.name)
                  }
                  className="flex w-[66px] shrink-0 flex-col items-center gap-2"
                >
                  <span
                    className={`flex h-16 w-16 items-center justify-center rounded-full bg-gradient-to-br ${story.color} p-[3px]`}
                  >
                    <span className="flex h-full w-full items-center justify-center rounded-full border-2 border-white bg-slate-100 text-sm font-bold text-slate-800">
                      {story.initials}
                    </span>
                  </span>
                  <span className="w-full truncate text-center text-xs text-slate-600">
                    {story.name}
                  </span>
                </button>
              ))}
            </div>
          </div>

          {/* Create post */}
          <div className="rounded-2xl border border-white/70 bg-white/80 p-4 shadow-sm backdrop-blur">
            <div className="flex items-center gap-3">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-orange-400 via-white to-green-600 text-sm font-black text-slate-800">
                BG
              </div>
              <button
                onClick={() => setComposerOpen(true)}
                className="flex-1 rounded-full bg-slate-100 px-5 py-3 text-left text-sm text-slate-500 transition hover:bg-slate-200"
              >
                Share something with India...
              </button>
            </div>

            <div className="mt-4 grid grid-cols-3 border-t border-slate-100 pt-3 text-sm font-semibold text-slate-600">
              <button
                onClick={() => showNotice("Photo upload will be connected next.")}
                className="rounded-lg py-2 transition hover:bg-orange-50"
              >
                📷 Photo
              </button>
              <button
                onClick={() => showNotice("Video upload will be connected next.")}
                className="rounded-lg py-2 transition hover:bg-green-50"
              >
                🎬 Video
              </button>
              <button
                onClick={() => setComposerOpen(true)}
                className="rounded-lg py-2 transition hover:bg-blue-50"
              >
                ✍️ Text
              </button>
            </div>
          </div>

          {/* Post composer */}
          {composerOpen && (
            <div className="rounded-2xl border border-white/70 bg-white/90 p-5 shadow-lg backdrop-blur">
              <div className="mb-4 flex items-center justify-between">
                <h3 className="font-bold">Create a post</h3>
                <button
                  onClick={() => setComposerOpen(false)}
                  className="text-xl text-slate-500"
                  aria-label="Close composer"
                >
                  ×
                </button>
              </div>
              <textarea
                value={newPostText}
                onChange={(event) => setNewPostText(event.target.value)}
                placeholder="What would you like to share with India?"
                rows={4}
                className="w-full resize-none rounded-xl border border-slate-200 bg-white p-4 text-sm outline-none focus:border-green-600 focus:ring-2 focus:ring-green-100"
              />
              <div className="mt-3 flex justify-end gap-2">
                <button
                  onClick={() => setComposerOpen(false)}
                  className="rounded-full px-5 py-2 text-sm font-semibold text-slate-600 hover:bg-slate-100"
                >
                  Cancel
                </button>
                <button
                  onClick={publishTextPost}
                  className="rounded-full bg-green-700 px-6 py-2 text-sm font-bold text-white transition hover:bg-green-800"
                >
                  Publish
                </button>
              </div>
            </div>
          )}

          {/* Feed posts */}
          {posts.map((post) => (
            <article
              key={post.id}
              id={`post-${post.id}`}
              className="overflow-hidden rounded-2xl border border-white/70 bg-white/90 shadow-sm backdrop-blur"
            >
              {/* Post header */}
              <div className="flex items-center justify-between p-4">
                <div className="flex min-w-0 items-center gap-3">
                  <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-orange-300 to-green-500 p-[2px]">
                    <div className="flex h-full w-full items-center justify-center rounded-full bg-white text-sm font-bold text-slate-800">
                      {post.avatar}
                    </div>
                  </div>
                  <div className="min-w-0">
                    <p className="truncate text-sm font-bold text-slate-900">
                      {post.name}
                    </p>
                    <p className="truncate text-xs text-slate-500">
                      @{post.username} · {post.location}
                    </p>
                    <p className="text-[11px] text-slate-400">{post.time}</p>
                  </div>
                </div>
                <button
                  onClick={() => showNotice("More post options are coming soon.")}
                  className="rounded-full px-3 py-2 text-xl text-slate-600 hover:bg-slate-100"
                  aria-label="More post options"
                >
                  ⋯
                </button>
              </div>

              {/* Post text */}
              <p className="px-4 pb-4 text-sm leading-6 text-slate-800">
                {post.text}
              </p>

              {/* Post image */}
              {post.image && (
                <img
                  src={post.image}
                  alt={`Photo shared by ${post.name}`}
                  className="max-h-[650px] w-full bg-slate-100 object-cover"
                />
              )}

              {/* Engagement counts */}
              <div className="flex items-center justify-between px-4 py-3 text-xs text-slate-500 sm:text-sm">
                <span>
                  ❤️ {post.likes} · 👎 {post.dislikes}
                </span>
                <button
                  onClick={() => toggleComments(post.id)}
                  className="hover:text-green-700"
                >
                  {post.comments} comments
                </button>
              </div>

              <div className="mx-4 border-t border-slate-100" />

              {/* Actions */}
              <div className="grid grid-cols-5 gap-0.5 px-1 py-2 sm:px-2">
                <button
                  onClick={() => toggleLike(post.id)}
                  className={`rounded-lg py-3 text-xs font-semibold transition hover:bg-slate-50 sm:text-sm ${
                    liked.includes(post.id)
                      ? "text-red-600"
                      : "text-slate-600"
                  }`}
                >
                  {liked.includes(post.id) ? "❤️ Liked" : "♡ Like"}
                </button>

                <button
                  onClick={() => toggleDislike(post.id)}
                  className={`rounded-lg py-3 text-xs font-semibold transition hover:bg-slate-50 sm:text-sm ${
                    disliked.includes(post.id)
                      ? "text-orange-600"
                      : "text-slate-600"
                  }`}
                >
                  {disliked.includes(post.id) ? "👎 Disliked" : "👎 Dislike"}
                </button>

                <button
                  onClick={() => toggleComments(post.id)}
                  className="rounded-lg py-3 text-xs font-semibold text-slate-600 transition hover:bg-slate-50 sm:text-sm"
                >
                  💬 Comment
                </button>

                <button
                  onClick={() => toggleReshare(post.id)}
                  className={`rounded-lg py-3 text-xs font-semibold transition hover:bg-slate-50 sm:text-sm ${
                    reshared.includes(post.id)
                      ? "text-green-700"
                      : "text-slate-600"
                  }`}
                >
                  🔁 {reshared.includes(post.id) ? "Shared" : "Reshare"}
                </button>

                <button
                  onClick={() => sharePost(post.id)}
                  className="rounded-lg py-3 text-xs font-semibold text-slate-600 transition hover:bg-slate-50 sm:text-sm"
                >
                  ↗ Share
                </button>
              </div>

              {/* Save post */}
              <div className="flex justify-end px-4 pb-3">
                <button
                  onClick={() => toggleSave(post.id)}
                  className={`text-xs font-semibold ${
                    saved.includes(post.id)
                      ? "text-green-700"
                      : "text-slate-500"
                  }`}
                >
                  {saved.includes(post.id) ? "🔖 Saved" : "＋ Save"}
                </button>
              </div>

              {/* Comments area */}
              {commentOpen.includes(post.id) && (
                <div className="border-t border-slate-100 bg-slate-50/80 p-4">
                  <div className="flex gap-2">
                    <input
                      value={commentText}
                      onChange={(event) => setCommentText(event.target.value)}
                      placeholder="Write a comment..."
                      className="min-w-0 flex-1 rounded-full border border-slate-200 bg-white px-4 py-2.5 text-sm outline-none focus:border-green-600"
                    />
                    <button
                      onClick={() => {
                        if (!commentText.trim()) return;
                        showNotice("Comment feature will be connected to Supabase.");
                        setCommentText("");
                      }}
                      className="rounded-full bg-green-700 px-5 py-2 text-sm font-bold text-white hover:bg-green-800"
                    >
                      Send
                    </button>
                  </div>
                </div>
              )}
            </article>
          ))}

          <p className="pb-5 text-center text-xs text-slate-500">
            You are viewing sample BharatGram posts.
          </p>
        </section>

        {/* Right sidebar */}
        <aside className="hidden lg:block">
          <div className="sticky top-24 space-y-6">
            <div className="flex items-center gap-3 rounded-2xl border border-white/70 bg-white/75 p-4 shadow-sm">
              <div className="flex h-12 w-12 items-center justify-center rounded-full bg-gradient-to-br from-orange-400 via-white to-green-600 text-sm font-black text-slate-800">
                BG
              </div>
              <div className="min-w-0 flex-1">
                <p className="font-bold">Your account</p>
                <p className="text-xs text-slate-500">@youraccount</p>
              </div>
              <a href="/profile" className="text-xs font-bold text-green-700">
                Account
              </a>
            </div>

            <div className="rounded-2xl border border-white/70 bg-white/75 p-5 shadow-sm">
              <div className="mb-5 flex items-center justify-between">
                <h3 className="text-sm font-bold text-slate-700">
                  Suggested for you
                </h3>
                <button
                  onClick={() => showNotice("More suggestions are coming soon.")}
                  className="text-xs font-semibold text-green-700"
                >
                  See all
                </button>
              </div>

              <div className="space-y-5">
                {suggestions.map((person) => (
                  <div
                    key={person.username}
                    className="flex items-center gap-3"
                  >
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-orange-200 to-green-200 text-xs font-bold text-slate-800">
                      {person.initials}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-bold">
                        {person.name}
                      </p>
                      <p className="truncate text-xs text-slate-500">
                        @{person.username}
                      </p>
                    </div>
                    <button
                      onClick={() => toggleFollow(person.username)}
                      className="text-xs font-bold text-green-700 hover:text-green-900"
                    >
                      {following.includes(person.username)
                        ? "Following"
                        : "Follow"}
                    </button>
                  </div>
                ))}
              </div>
            </div>

            <div className="px-2 text-xs leading-6 text-slate-500">
              About · Help · Privacy · Terms · Locations
              <br />
              © 2026 BharatGram
              <br />
              Create | Share | Connect | Earn 🇮🇳
            </div>
          </div>
        </aside>
      </div>

      {/* Mobile bottom navigation */}
      <nav className="fixed bottom-0 left-0 right-0 z-40 flex items-center justify-around border-t border-white/70 bg-white/95 px-2 py-2 shadow-[0_-4px_20px_rgba(0,0,0,0.06)] backdrop-blur-xl lg:hidden">
        {[
          ["⌂", "Home"],
          ["⌕", "Explore"],
          ["＋", "Create"],
          ["▣", "Reels"],
          ["♙", "Profile"],
        ].map(([icon, label]) =>
          label === "Profile" ? (
            <a
              key={label}
              href="/profile"
              className="flex min-w-0 flex-col items-center gap-1 px-3 py-1 text-xs font-semibold text-slate-600"
            >
              <span className="text-2xl leading-7">{icon}</span>
              <span>{label}</span>
            </a>
          ) : (
            <button
              key={label}
              onClick={() => {
                if (label === "Create") {
                  setComposerOpen(true);
                } else if (label !== "Home") {
                  showNotice(`${label} is coming soon.`);
                }
              }}
              className={`flex min-w-0 flex-col items-center gap-1 px-3 py-1 text-xs font-semibold ${
                label === "Home" ? "text-green-800" : "text-slate-600"
              }`}
            >
              <span className="text-2xl leading-7">{icon}</span>
              <span>{label}</span>
            </button>
          )
        )}
      </nav>

      {/* Story preview */}
      {activeStory && (
        <div className="fixed inset-0 z-[80] flex items-center justify-center bg-black/80 p-4">
          <div className="relative flex h-[70vh] w-full max-w-sm flex-col items-center justify-center rounded-3xl bg-gradient-to-br from-orange-400 via-pink-500 to-purple-700 text-white shadow-2xl">
            <button
              onClick={() => setActiveStory(null)}
              className="absolute right-5 top-4 text-3xl"
              aria-label="Close story"
            >
              ×
            </button>
            <div className="mb-4 flex h-20 w-20 items-center justify-center rounded-full border-4 border-white text-2xl font-bold">
              {activeStory.slice(0, 2).toUpperCase()}
            </div>
            <h2 className="text-2xl font-bold">{activeStory}</h2>
            <p className="mt-2 text-sm text-white/80">
              Story preview demonstration
            </p>
          </div>
        </div>
      )}
    </main>
  );
}

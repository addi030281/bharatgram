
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

const initialPosts: Post[] = [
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

export default function FeedPage() {
  const [posts, setPosts] = useState(initialPosts);
  const [liked, setLiked] = useState<number[]>([]);
  const [disliked, setDisliked] = useState<number[]>([]);
  const [saved, setSaved] = useState<number[]>([]);
  const [reshared, setReshared] = useState<number[]>([]);
  const [commentOpen, setCommentOpen] = useState<number[]>([]);
  const [commentText, setCommentText] = useState("");
  const [notice, setNotice] = useState("");

  function showNotice(message: string) {
    setNotice(message);
    window.setTimeout(() => setNotice(""), 2500);
  }

  function toggleLike(id: number) {
    const alreadyLiked = liked.includes(id);
    const alreadyDisliked = disliked.includes(id);

    setLiked((current) =>
      alreadyLiked
        ? current.filter((item) => item !== id)
        : [...current, id]
    );

    if (alreadyDisliked) {
      setDisliked((current) => current.filter((item) => item !== id));
    }

    setPosts((current) =>
      current.map((post) =>
        post.id === id
          ? {
              ...post,
              likes: post.likes + (alreadyLiked ? -1 : 1),
              dislikes: post.dislikes - (alreadyDisliked ? 1 : 0),
            }
          : post
      )
    );
  }

  function toggleDislike(id: number) {
    const alreadyDisliked = disliked.includes(id);
    const alreadyLiked = liked.includes(id);

    setDisliked((current) =>
      alreadyDisliked
        ? current.filter((item) => item !== id)
        : [...current, id]
    );

    if (alreadyLiked) {
      setLiked((current) => current.filter((item) => item !== id));
    }

    setPosts((current) =>
      current.map((post) =>
        post.id === id
          ? {
              ...post,
              dislikes: post.dislikes + (alreadyDisliked ? -1 : 1),
              likes: post.likes - (alreadyLiked ? 1 : 0),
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
  }

  function toggleReshare(id: number) {
    const alreadyShared = reshared.includes(id);

    setReshared((current) =>
      alreadyShared
        ? current.filter((item) => item !== id)
        : [...current, id]
    );

    showNotice(
      alreadyShared
        ? "Reshare removed from your demo feed."
        : "Post reshared! (Demo only)"
    );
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

  return (
    <main className="min-h-screen bg-[#f5f7fa] text-slate-900">
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-3">
          <a href="/feed" className="text-2xl font-black tracking-tight">
            <span className="text-orange-500">Bharat</span>
            <span className="text-green-600">Gram</span>
          </a>

          <div className="hidden w-full max-w-md md:block">
            <input
              placeholder="Search BharatGram..."
              className="w-full rounded-full bg-slate-100 px-5 py-3 text-sm outline-none focus:ring-2 focus:ring-green-500"
            />
          </div>

          <div className="flex items-center gap-3">
            <button
              onClick={() => showNotice("Notifications coming soon!")}
              className="rounded-full bg-slate-100 px-3 py-2 text-xl"
              aria-label="Notifications"
            >
              ♡
            </button>
            <div className="flex h-10 w-10 items-center justify-center rounded-full bg-green-700 font-bold text-white">
              BG
            </div>
          </div>
        </div>
      </header>

      {notice && (
        <div className="fixed left-1/2 top-20 z-50 -translate-x-1/2 rounded-full bg-slate-900 px-5 py-3 text-sm text-white shadow-lg">
          {notice}
        </div>
      )}

      <div className="mx-auto grid max-w-7xl gap-6 px-4 py-6 lg:grid-cols-[220px_minmax(0,620px)_280px]">
        <aside className="hidden lg:block">
          <nav className="sticky top-24 space-y-2">
            {[
              ["⌂", "Home"],
              ["⌕", "Explore"],
              ["＋", "Create post"],
              ["♡", "Activity"],
              ["♙", "Profile"],
              ["⚙", "Settings"],
            ].map(([icon, label]) => (
              <button
                key={label}
                onClick={() => showNotice(`${label} section coming soon!`)}
                className={`flex w-full items-center gap-4 rounded-xl px-4 py-3 text-left font-semibold ${
                  label === "Home"
                    ? "bg-green-50 text-green-700"
                    : "text-slate-600 hover:bg-white"
                }`}
              >
                <span className="text-xl">{icon}</span>
                {label}
              </button>
            ))}
          </nav>
        </aside>

        <section className="min-w-0 space-y-5">
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="font-bold">Welcome to BharatGram 🇮🇳</h2>
              <span className="text-xs text-slate-400">Your community</span>
            </div>

            <div className="flex gap-3">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-green-700 font-bold text-white">
                BG
              </div>
              <button
                onClick={() => showNotice("Post creation will be added next!")}
                className="flex-1 rounded-full bg-slate-100 px-5 text-left text-sm text-slate-500 hover:bg-slate-200"
              >
                Share something with India...
              </button>
            </div>

            <div className="mt-4 flex justify-around border-t border-slate-100 pt-4 text-sm font-medium text-slate-600">
              <button onClick={() => showNotice("Photo posting coming soon!")}>
                📷 Photo
              </button>
              <button onClick={() => showNotice("Video posting coming soon!")}>
                🎬 Video
              </button>
              <button onClick={() => showNotice("Text posting coming soon!")}>
                ✍️ Text
              </button>
            </div>
          </div>

          <div className="space-y-5">
            {posts.map((post) => (
              <article
                key={post.id}
                id={`post-${post.id}`}
                className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm"
              >
                <div className="flex items-center justify-between p-4">
                  <div className="flex items-center gap-3">
                    <div className="flex h-11 w-11 items-center justify-center rounded-full bg-orange-100 font-bold text-orange-700">
                      {post.avatar}
                    </div>
                    <div>
                      <p className="font-bold">{post.name}</p>
                      <p className="text-xs text-slate-500">
                        @{post.username} · {post.location}
                      </p>
                    </div>
                  </div>

                  <button
                    onClick={() => showNotice("More post options coming soon!")}
                    className="rounded-full px-3 py-2 text-xl text-slate-500 hover:bg-slate-100"
                    aria-label="More options"
                  >
                    ⋯
                  </button>
                </div>

                <p className="px-4 pb-4 text-sm leading-6">{post.text}</p>

                {post.image && (
                  <img
                    src={post.image}
                    alt="Travel scenery shared on BharatGram"
                    className="max-h-[520px] w-full object-cover"
                  />
                )}

                <div className="flex items-center justify-between px-4 py-3 text-sm text-slate-500">
                  <span>
                    ❤️ {post.likes} likes · 👎 {post.dislikes} dislikes
                  </span>
                  <span>{post.comments} comments</span>
                </div>

                <div className="mx-4 border-t border-slate-100" />

                <div className="grid grid-cols-5 gap-0.5 px-1 py-2 sm:gap-1 sm:px-2">
                  <button
                    onClick={() => toggleLike(post.id)}
                    className={`rounded-lg py-3 text-xs font-semibold hover:bg-slate-50 sm:text-sm ${
                      liked.includes(post.id)
                        ? "text-red-500"
                        : "text-slate-600"
                    }`}
                  >
                    {liked.includes(post.id) ? "❤️ Liked" : "♡ Like"}
                  </button>

                  <button
                    onClick={() => toggleDislike(post.id)}
                    className={`rounded-lg py-3 text-xs font-semibold hover:bg-slate-50 sm:text-sm ${
                      disliked.includes(post.id)
                        ? "text-orange-600"
                        : "text-slate-600"
                    }`}
                  >
                    {disliked.includes(post.id) ? "👎 Disliked" : "👎 Dislike"}
                  </button>

                  <button
                    onClick={() => toggleComments(post.id)}
                    className="rounded-lg py-3 text-xs font-semibold text-slate-600 hover:bg-slate-50 sm:text-sm"
                  >
                    💬 Comment
                  </button>

                  <button
                    onClick={() => toggleReshare(post.id)}
                    className={`rounded-lg py-3 text-xs font-semibold hover:bg-slate-50 sm:text-sm ${
                      reshared.includes(post.id)
                        ? "text-green-700"
                        : "text-slate-600"
                    }`}
                  >
                    🔁 {reshared.includes(post.id) ? "Shared" : "Reshare"}
                  </button>

                  <button
                    onClick={() => sharePost(post.id)}
                    className="rounded-lg py-3 text-xs font-semibold text-slate-600 hover:bg-slate-50 sm:text-sm"
                  >
                    ↗ Share
                  </button>
                </div>

                <div className="flex justify-end px-4 pb-3">
                  <button
                    onClick={() => toggleSave(post.id)}
                    className={`text-sm font-semibold ${
                      saved.includes(post.id)
                        ? "text-green-700"
                        : "text-slate-500"
                    }`}
                  >
                    {saved.includes(post.id) ? "🔖 Saved" : "＋ Save post"}
                  </button>
                </div>

                {commentOpen.includes(post.id) && (
                  <div className="border-t border-slate-100 bg-slate-50 p-4">
                    <div className="flex gap-2">
                      <input
                        value={commentText}
                        onChange={(event) =>
                          setCommentText(event.target.value)
                        }
                        placeholder="Write a comment..."
                        className="min-w-0 flex-1 rounded-full border border-slate-200 bg-white px-4 py-2 text-sm outline-none focus:ring-2 focus:ring-green-500"
                      />

                      <button
                        onClick={() => {
                          if (!commentText.trim()) return;
                          showNotice("Comments will be connected soon!");
                          setCommentText("");
                        }}
                        className="rounded-full bg-green-700 px-4 py-2 text-sm font-bold text-white"
                      >
                        Send
                      </button>
                    </div>
                  </div>
                )}

                <p className="px-4 pb-4 text-xs text-slate-400">
                  {post.time}
                </p>
              </article>
            ))}
          </div>

          <p className="pb-20 text-center text-xs text-slate-400">
            You are viewing sample BharatGram posts.
          </p>
        </section>

        <aside className="hidden lg:block">
          <div className="sticky top-24 space-y-5">
            <div className="rounded-2xl border border-slate-200 bg-white p-5">
              <h3 className="mb-4 font-bold">Who to follow</h3>

              {[
                ["RK", "Rahul Kumar", "@rahulcreates"],
                ["SM", "Sneha Mishra", "@sneham"],
                ["AV", "Ankit Verma", "@ankitv"],
              ].map(([initials, name, username]) => (
                <div key={username} className="mb-4 flex items-center gap-3">
                  <div className="flex h-10 w-10 items-center justify-center rounded-full bg-orange-100 text-sm font-bold text-orange-700">
                    {initials}
                  </div>

                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-bold">{name}</p>
                    <p className="text-xs text-slate-400">{username}</p>
                  </div>

                  <button
                    onClick={() => showNotice("Following feature coming soon!")}
                    className="text-xs font-bold text-green-700"
                  >
                    Follow
                  </button>
                </div>
              ))}
            </div>

            <p className="px-2 text-xs leading-6 text-slate-400">
              About · Help · Privacy · Terms
              <br />
              © 2026 BharatGram
              <br />
              Create | Share | Connect | Earn
            </p>
          </div>
        </aside>
      </div>

      <nav className="fixed bottom-0 left-0 right-0 z-30 flex justify-around border-t border-slate-200 bg-white px-2 py-3 lg:hidden">
        {[
          ["⌂", "Home"],
          ["⌕", "Explore"],
          ["＋", "Create"],
          ["♡", "Activity"],
          ["♙", "Profile"],
        ].map(([icon, label]) => (
          <button
            key={label}
            onClick={() => {
              if (label !== "Home") {
                showNotice(`${label} coming soon!`);
              }
            }}
            className={`flex flex-col items-center gap-1 text-xs font-semibold ${
              label === "Home" ? "text-green-700" : "text-slate-500"
            }`}
          >
            <span className="text-2xl">{icon}</span>
            {label}
          </button>
        ))}
      </nav>
    </main>
  );
}

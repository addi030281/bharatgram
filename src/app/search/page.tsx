"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { supabase } from "@/lib/supabase";

type ProfileResult = { id: string; full_name: string | null; username: string | null; avatar_url: string | null };
type PostResult = { id: string; user_id: string; content: string | null; created_at: string };

export default function SearchPage() {
  const [query, setQuery] = useState("");
  const [profiles, setProfiles] = useState<ProfileResult[]>([]);
  const [posts, setPosts] = useState<PostResult[]>([]);
  const [loading, setLoading] = useState(false);
  const [searched, setSearched] = useState(false);
  const [error, setError] = useState("");

  async function search(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const term = query.trim();
    if (!term) return;
    setLoading(true);
    setError("");
    setSearched(true);
    try {
      const safe = term.replace(/[,%()]/g, " ").trim();
      const [profileResult, postResult] = await Promise.all([
        supabase.from("profiles").select("id, full_name, username, avatar_url")
          .or(`full_name.ilike.%${safe}%,username.ilike.%${safe}%`).limit(20),
        supabase.from("posts").select("id, user_id, content, created_at")
          .eq("is_published", true).ilike("content", `%${safe}%`)
          .order("created_at", { ascending: false }).limit(30),
      ]);
      if (profileResult.error) throw profileResult.error;
      if (postResult.error) throw postResult.error;
      setProfiles(profileResult.data || []);
      setPosts(postResult.data || []);
    } catch (e) {
      console.error("BharatGram search error:", e);
      setError("Search could not be completed. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="min-h-screen bg-[#fafafa] pb-20">
      <header className="bharat-mobile-header sticky top-0 z-30 border-b border-slate-200 bg-white/95 px-4 py-3 backdrop-blur">
        <div className="mx-auto flex max-w-2xl items-center gap-3">
          <Link href="/feed" aria-label="Back to feed" className="text-2xl text-slate-700">‹</Link>
          <form onSubmit={search} className="flex flex-1 items-center rounded-xl bg-slate-100 px-3">
            <span className="mr-2 text-xl text-slate-500">⌕</span>
            <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search BharatGram" aria-label="Search BharatGram" className="h-11 min-w-0 flex-1 bg-transparent text-sm outline-none" />
            <button type="submit" disabled={!query.trim() || loading} className="px-2 text-sm font-bold text-green-700 disabled:opacity-40">{loading ? "..." : "Search"}</button>
          </form>
        </div>
      </header>
      <section className="mx-auto max-w-2xl space-y-7 px-4 py-6">
        {!searched && <div className="py-16 text-center"><div className="text-4xl text-slate-300">⌕</div><h1 className="mt-3 text-xl font-bold text-slate-800">Search BharatGram</h1><p className="mt-2 text-sm text-slate-500">Find people and discover posts.</p></div>}
        {error && <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-700">{error}</p>}
        {searched && !loading && !error && (
          <>
            <section><h2 className="mb-3 text-base font-bold text-slate-900">People</h2>
              {profiles.length ? <div className="space-y-3">{profiles.map((person) => <Link key={person.id} href={person.username ? `/profile/${encodeURIComponent(person.username)}` : "/profile"} className="flex items-center gap-3 rounded-xl bg-white p-3 shadow-sm">
                <div className="h-11 w-11 overflow-hidden rounded-full bg-gradient-to-br from-orange-300 via-white to-green-400">{person.avatar_url && <img src={person.avatar_url} alt="" className="h-full w-full object-cover" />}</div>
                <div><p className="text-sm font-bold text-slate-900">{person.full_name || "BharatGram Member"}</p><p className="text-xs text-slate-500">@{person.username || "member"}</p></div>
              </Link>)}</div> : <p className="text-sm text-slate-500">No matching people.</p>}
            </section>
            <section><h2 className="mb-3 text-base font-bold text-slate-900">Posts</h2>
              {posts.length ? <div className="space-y-3">{posts.map((post) => <article key={post.id} className="rounded-xl bg-white p-4 shadow-sm"><p className="whitespace-pre-wrap text-sm text-slate-800">{post.content}</p><p className="mt-3 text-xs text-slate-400">{new Date(post.created_at).toLocaleDateString()}</p></article>)}</div> : <p className="text-sm text-slate-500">No matching text posts.</p>}
            </section>
          </>
        )}
      </section>
      <nav className="bharat-mobile-footer fixed bottom-0 left-0 right-0 z-40 flex h-[58px] items-center justify-around border-t border-slate-200 bg-white/95 px-2 lg:hidden" aria-label="Mobile navigation">
        <Link href="/feed" aria-label="Home" className="text-2xl text-slate-800"><span>⌂</span><span className="bharat-nav-label">Home</span></Link>
        <Link href="/feed?open=reels" aria-label="Reels" className="text-2xl text-slate-800"><span>▣</span><span className="bharat-nav-label">Reels</span></Link>
        <Link href="/messages" aria-label="Messages" className="text-2xl text-slate-800"><span>✉</span><span className="bharat-nav-label">Messages</span></Link>
        <Link href="/search" aria-label="Search" className="text-2xl text-slate-800"><span>⌕</span><span className="bharat-nav-label">Search</span></Link>
        <Link href="/profile" aria-label="Profile" className="text-2xl text-slate-800"><span>♙</span><span className="bharat-nav-label">Profile</span></Link>
      </nav>
    </main>
  );
}

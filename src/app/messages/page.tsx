"use client";

import Link from "next/link";

export default function MessagesPage() {
  return (
    <main className="min-h-screen bg-[#fafafa] pb-20">
      <header className="bharat-mobile-header sticky top-0 z-30 border-b border-slate-200 bg-white/95 px-4 py-4">
        <div className="mx-auto flex max-w-2xl items-center gap-3">
          <Link href="/feed" aria-label="Back to feed" className="text-2xl text-slate-700">‹</Link>
          <h1 className="text-lg font-bold text-slate-900">Messages</h1>
        </div>
      </header>
      <section className="mx-auto flex min-h-[70vh] max-w-2xl flex-col items-center justify-center px-6 text-center">
        <div className="flex h-20 w-20 items-center justify-center rounded-full border-2 border-slate-800 text-4xl text-slate-800">✉</div>
        <h2 className="mt-5 text-xl font-bold text-slate-900">Your messages</h2>
        <p className="mt-2 max-w-sm text-sm leading-6 text-slate-500">Your BharatGram conversations will appear here. The messaging and inbox functionality still needs to be built and connected.</p>
      </section>
      <nav className="bharat-mobile-footer fixed bottom-0 left-0 right-0 z-40 flex h-[58px] items-center justify-around border-t border-slate-200 bg-white/95 px-2 lg:hidden" aria-label="Mobile navigation">
        <Link href="/feed" aria-label="Home" className="text-2xl text-slate-800"><span>⌂</span><span className="bharat-nav-label">Home</span></Link>
        <Link href="/feed?open=reels" aria-label="Reels" className="text-2xl text-slate-800"><span>▣</span><span className="bharat-nav-label">Reels</span></Link>
        <Link href="/messages" aria-label="Messages" className="text-2xl text-green-800"><span>✉</span><span className="bharat-nav-label">Messages</span></Link>
        <Link href="/search" aria-label="Search" className="text-2xl text-slate-800"><span>⌕</span><span className="bharat-nav-label">Search</span></Link>
        <Link href="/profile" aria-label="Profile" className="text-2xl text-slate-800"><span>♙</span><span className="bharat-nav-label">Profile</span></Link>
      </nav>
    </main>
  );
}

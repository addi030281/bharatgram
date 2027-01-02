"use client";

import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import Link from "next/link";
import { supabase } from "@/lib/supabase";

type Person = { id: string; username: string | null; full_name: string | null; avatar_url: string | null };
type Conversation = Person & { conversation_id: string; last_message: string | null; last_message_at: string | null; unread_count: number | string };
type DirectMessage = { id: string; conversation_id: string; sender_id: string; body: string; created_at: string; read_at: string | null; deleted_at: string | null };

function displayName(person: Person) { return person.full_name?.trim() || person.username || "BharatGram member"; }
function initials(person: Person) { return displayName(person).slice(0, 1).toUpperCase(); }
function clockTime(value: string | null) {
  if (!value) return "";
  return new Date(value).toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit" });
}
function relativeTime(value: string | null) {
  if (!value) return "";
  const date = new Date(value), age = Date.now() - date.getTime();
  if (age < 60_000) return "now";
  if (age < 3_600_000) return `${Math.floor(age / 60_000)}m`;
  if (age < 86_400_000) return clockTime(value);
  if (age < 604_800_000) return date.toLocaleDateString("en-IN", { weekday: "short" });
  return date.toLocaleDateString("en-IN", { day: "numeric", month: "short" });
}
function Avatar({ person, size = "md" }: { person: Person; size?: "sm" | "md" | "lg" }) {
  const dimensions = size === "lg" ? "h-12 w-12" : size === "sm" ? "h-9 w-9" : "h-11 w-11";
  return <div className={`${dimensions} shrink-0 overflow-hidden rounded-full bg-gradient-to-br from-orange-300 via-white to-green-400 p-[2px]`}>
    {person.avatar_url ? <img src={person.avatar_url} alt="" className="h-full w-full rounded-full bg-white object-cover" /> :
      <span className="flex h-full w-full items-center justify-center rounded-full bg-white text-sm font-bold text-slate-700">{initials(person)}</span>}
  </div>;
}
function DesktopRail() {
  return <aside className="hidden w-[72px] shrink-0 flex-col items-center gap-5 border-r border-slate-200 bg-white py-5 lg:flex">
    <Link href="/feed" aria-label="BharatGram home" className="mb-3 flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-orange-400 via-white to-green-500 text-lg font-black text-slate-800">B</Link>
    <Link href="/feed" aria-label="Home" className="rounded-xl p-3 text-2xl text-slate-600 hover:bg-slate-100">⌂</Link>
    <Link href="/search" aria-label="Search" className="rounded-xl p-3 text-2xl text-slate-600 hover:bg-slate-100">⌕</Link>
    <Link href="/feed?open=reels" aria-label="Reels" className="rounded-xl p-3 text-2xl text-slate-600 hover:bg-slate-100">▣</Link>
    <Link href="/messages" aria-label="Messages" className="rounded-xl bg-green-50 p-3 text-2xl text-green-800">✉</Link>
    <Link href="/profile" aria-label="Profile" className="rounded-xl p-3 text-2xl text-slate-600 hover:bg-slate-100">♙</Link>
  </aside>;
}

export default function MessagesPage() {
  const [userId, setUserId] = useState("");
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [messages, setMessages] = useState<DirectMessage[]>([]);
  const [selectedId, setSelectedId] = useState("");
  const [selectedPerson, setSelectedPerson] = useState<Person | null>(null);
  const [people, setPeople] = useState<Person[]>([]);
  const [peopleQuery, setPeopleQuery] = useState("");
  const [inboxQuery, setInboxQuery] = useState("");
  const [draft, setDraft] = useState("");
  const [loading, setLoading] = useState(true);
  const [messagesLoading, setMessagesLoading] = useState(false);
  const [sending, setSending] = useState(false);
  const [searchingPeople, setSearchingPeople] = useState(false);
  const [peopleSearchError, setPeopleSearchError] = useState("");
  const [newChatOpen, setNewChatOpen] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const refreshConversations = useCallback(async () => {
    const { data, error: listError } = await supabase.rpc("get_direct_conversations");
    if (listError) {
      console.error("Messages inbox error:", listError);
      setError("Your inbox could not be loaded. Please refresh and try again.");
      return;
    }
    setConversations((data || []) as Conversation[]);
  }, []);

  const loadMessages = useCallback(async (conversationId: string) => {
    setMessagesLoading(true);
    const { data, error: messageError } = await supabase.from("direct_messages")
      .select("id, conversation_id, sender_id, body, created_at, read_at, deleted_at")
      .eq("conversation_id", conversationId).order("created_at", { ascending: true }).limit(300);
    if (messageError) {
      console.error("Conversation loading error:", messageError);
      setError("Messages could not be loaded. Please try again.");
    } else {
      setMessages((data || []) as DirectMessage[]);
      await supabase.rpc("mark_direct_conversation_read", { p_conversation_id: conversationId });
      void refreshConversations();
    }
    setMessagesLoading(false);
  }, [refreshConversations]);

  useEffect(() => {
    let active = true;
    async function initialise() {
      const { data, error: authError } = await supabase.auth.getUser();
      if (!active) return;
      if (authError || !data.user) {
        setError("Please log in to use BharatGram Messages.");
        setLoading(false);
        return;
      }
      setUserId(data.user.id);
      const { data: rows, error: listError } = await supabase.rpc("get_direct_conversations");
      if (!active) return;
      if (listError) {
        console.error("Messages inbox error:", listError);
        setError("Your inbox could not be loaded. Please refresh and try again.");
      } else setConversations((rows || []) as Conversation[]);
      setLoading(false);
    }
    void initialise();
    return () => { active = false; };
  }, []);

  useEffect(() => {
    if (!userId) return;
    const channel = supabase.channel(`bharatgram-direct-messages-${userId}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "direct_messages" }, (payload) => {
        const changed = (payload.new || payload.old) as Partial<DirectMessage>;
        void refreshConversations();
        if (selectedId && changed?.conversation_id === selectedId) void loadMessages(selectedId);
      }).subscribe();
    return () => { void supabase.removeChannel(channel); };
  }, [userId, selectedId, refreshConversations, loadMessages]);

  useEffect(() => {
    if (selectedId) void loadMessages(selectedId);
    else setMessages([]);
  }, [selectedId, loadMessages]);

  useEffect(() => {
    if (!selectedId) return;
    const conversation = conversations.find((item) => item.conversation_id === selectedId);
    if (conversation) setSelectedPerson(conversation);
  }, [conversations, selectedId]);

  useEffect(() => {
    if (!newChatOpen) return;
    let active = true;
    const term = peopleQuery.trim();
    setSearchingPeople(true);
    setPeople([]);
    setPeopleSearchError("");
    const timer = window.setTimeout(async () => {
      const { data, error: searchError } = await supabase.rpc("search_direct_message_people", { p_query: term });
      if (!active) return;
      if (searchError) {
        console.error("People search error:", searchError);
        setPeople([]);
        setPeopleSearchError("We couldn't search members right now. Please try again.");
      } else {
        setPeople((data || []) as Person[]);
      }
      setSearchingPeople(false);
    }, term ? 250 : 0);
    return () => { active = false; window.clearTimeout(timer); };
  }, [newChatOpen, peopleQuery]);

  function searchPeople(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
  }

  async function openConversation(person: Person) {
    setError("");
    const { data, error: startError } = await supabase.rpc("start_direct_conversation", { p_other_user_id: person.id });
    if (startError || !data) {
      console.error("Start conversation error:", startError);
      setError("Could not open this conversation. Please try again."); return;
    }
    setSelectedPerson(person); setSelectedId(data as string); setNewChatOpen(false); setPeople([]); setPeopleQuery("");
    await refreshConversations();
  }

  async function sendMessage(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const body = draft.trim();
    if (!body || !selectedId || !userId || sending) return;
    setSending(true); setError("");
    const { error: sendError } = await supabase.from("direct_messages").insert({ conversation_id: selectedId, sender_id: userId, body });
    if (sendError) {
      console.error("Send message error:", sendError);
      setError("Your message could not be sent. Please try again.");
    } else {
      setDraft(""); await loadMessages(selectedId); await refreshConversations();
    }
    setSending(false);
  }

  async function deleteMessage(messageId: string) {
    const { error: deleteError } = await supabase.rpc("delete_direct_message", { p_message_id: messageId });
    if (deleteError) {
      console.error("Delete message error:", deleteError); setError("This message could not be deleted."); return;
    }
    await loadMessages(selectedId); await refreshConversations();
    setNotice("Message deleted"); window.setTimeout(() => setNotice(""), 2200);
  }

  const visibleConversations = useMemo(() => {
    const term = inboxQuery.trim().toLowerCase();
    if (!term) return conversations;
    return conversations.filter((item) => `${item.full_name || ""} ${item.username || ""} ${item.last_message || ""}`.toLowerCase().includes(term));
  }, [conversations, inboxQuery]);
  const selectedConversation = conversations.find((item) => item.conversation_id === selectedId);
  const chatPerson = selectedPerson || selectedConversation || null;

  return <main className="flex h-[100dvh] min-h-[560px] flex-col overflow-hidden bg-white text-slate-900 lg:flex-row">
    <DesktopRail />
    <div className="flex min-h-0 flex-1 flex-col">
      <header className="bharat-mobile-header z-20 flex h-[62px] shrink-0 items-center justify-between border-b border-slate-200 px-4 lg:hidden">
        <Link href="/feed" aria-label="Back to BharatGram" className="text-2xl font-bold text-slate-800">‹</Link>
        <span className="text-lg font-extrabold tracking-tight text-slate-900">BharatGram</span>
        <button type="button" onClick={() => setNewChatOpen(true)} aria-label="New message" className="rounded-full px-2 py-1 text-2xl font-semibold text-slate-800">＋</button>
      </header>

      <div className="flex min-h-0 flex-1 overflow-hidden">
        <section className={`${selectedId ? "hidden lg:flex" : "flex"} w-full shrink-0 flex-col border-r border-slate-200 bg-white lg:w-[360px] xl:w-[390px]`}>
          <div className="hidden h-[76px] items-center justify-between px-6 lg:flex">
            <h1 className="text-xl font-extrabold">Messages</h1>
            <button type="button" onClick={() => setNewChatOpen(true)} aria-label="New message" className="rounded-lg p-2 text-xl hover:bg-slate-100">✎</button>
          </div>
          <div className="flex items-center justify-between px-4 py-3 lg:hidden">
            <h1 className="text-xl font-extrabold">Messages</h1>
            <button type="button" onClick={() => setNewChatOpen(true)} className="rounded-lg px-3 py-2 text-sm font-bold text-green-800 hover:bg-green-50">New message</button>
          </div>
          <div className="px-4 pb-3">
            <label className="flex h-10 items-center gap-2 rounded-xl bg-slate-100 px-3 text-slate-500">
              <span className="text-lg">⌕</span>
              <input value={inboxQuery} onChange={(event) => setInboxQuery(event.target.value)} placeholder="Search messages" aria-label="Search conversations" className="min-w-0 flex-1 bg-transparent text-sm text-slate-800 outline-none placeholder:text-slate-500" />
            </label>
          </div>
          <div className="flex items-center justify-between px-4 pb-2">
            <h2 className="text-sm font-bold text-slate-800">Messages</h2>
            <span className="text-xs text-slate-400">{conversations.length} chats</span>
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto pb-3">
            {loading ? <p className="px-5 py-8 text-sm text-slate-500">Loading your inbox…</p> :
              visibleConversations.length ? visibleConversations.map((item) => <button key={item.conversation_id} type="button" onClick={() => { setSelectedPerson(item); setSelectedId(item.conversation_id); }} className={`flex w-full items-center gap-3 px-4 py-3 text-left transition hover:bg-slate-50 ${selectedId === item.conversation_id ? "bg-slate-50" : ""}`}>
                <Avatar person={item} />
                <span className="min-w-0 flex-1">
                  <span className="flex items-center justify-between gap-2">
                    <span className="truncate text-sm font-semibold">{displayName(item)}</span>
                    <span className="shrink-0 text-[11px] text-slate-400">{relativeTime(item.last_message_at)}</span>
                  </span>
                  <span className="mt-1 flex items-center justify-between gap-2">
                    <span className={`truncate text-xs ${Number(item.unread_count) ? "font-semibold text-slate-800" : "text-slate-500"}`}>{item.last_message || "Start a conversation"}</span>
                    {Number(item.unread_count) > 0 && <span className="flex h-5 min-w-5 items-center justify-center rounded-full bg-green-700 px-1.5 text-[10px] font-bold text-white">{Number(item.unread_count)}</span>}
                  </span>
                </span>
              </button>) : <div className="px-6 py-12 text-center"><div className="text-3xl text-slate-300">✉</div><p className="mt-3 text-sm font-semibold text-slate-700">{inboxQuery ? "No matching chats" : "No messages yet"}</p><p className="mt-1 text-xs leading-5 text-slate-500">Start a conversation with someone on BharatGram.</p><button type="button" onClick={() => setNewChatOpen(true)} className="mt-4 text-sm font-bold text-green-800">Send a message</button></div>}
          </div>
        </section>

        <section className={`${selectedId ? "flex" : "hidden lg:flex"} min-w-0 flex-1 flex-col bg-white`}>
          {chatPerson && selectedId ? <>
            <header className="flex h-[68px] shrink-0 items-center gap-3 border-b border-slate-200 px-4 lg:px-6">
              <button type="button" onClick={() => setSelectedId("")} aria-label="Back to inbox" className="rounded-lg px-2 py-1 text-2xl text-slate-600 hover:bg-slate-100 lg:hidden">‹</button>
              <Avatar person={chatPerson} size="sm" />
              <div className="min-w-0 flex-1"><p className="truncate text-sm font-bold">{displayName(chatPerson)}</p><p className="truncate text-xs text-slate-500">@{chatPerson.username || "bharatgram-member"}</p></div>
              <Link href={chatPerson.username ? `/profile/${encodeURIComponent(chatPerson.username)}` : "/profile"} className="rounded-full border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-50">View profile</Link>
            </header>
            <div className="flex min-h-0 flex-1 flex-col overflow-y-auto px-4 py-5 lg:px-8">
              <div className="mx-auto mb-6 flex max-w-sm flex-col items-center text-center">
                <Avatar person={chatPerson} size="lg" /><p className="mt-3 text-base font-bold">{displayName(chatPerson)}</p>
                <p className="mt-1 text-xs text-slate-500">@{chatPerson.username || "bharatgram-member"} · BharatGram</p>
                <Link href={chatPerson.username ? `/profile/${encodeURIComponent(chatPerson.username)}` : "/profile"} className="mt-3 rounded-lg bg-slate-100 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-200">View profile</Link>
              </div>
              {messagesLoading ? <p className="py-8 text-center text-sm text-slate-400">Loading messages…</p> :
                messages.length ? <div className="mt-auto space-y-2">{messages.map((message, index) => {
                  const mine = message.sender_id === userId, previous = messages[index - 1];
                  const showTime = !previous || new Date(message.created_at).getTime() - new Date(previous.created_at).getTime() > 300_000;
                  return <div key={message.id}>
                    {showTime && <p className="my-4 text-center text-[10px] text-slate-400">{new Date(message.created_at).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" })}</p>}
                    <div className={`group flex items-end gap-2 ${mine ? "justify-end" : "justify-start"}`}>
                      {!mine && <Avatar person={chatPerson} size="sm" />}
                      <div className={`max-w-[78%] rounded-2xl px-4 py-2.5 text-sm leading-5 shadow-sm sm:max-w-[68%] ${mine ? "rounded-br-md bg-green-700 text-white" : "rounded-bl-md border border-slate-200 bg-slate-100 text-slate-800"}`}>
                        {message.deleted_at ? <span className="italic opacity-70">Message deleted</span> : <span className="whitespace-pre-wrap break-words">{message.body}</span>}
                        <div className={`mt-1 flex items-center justify-end gap-1 text-[10px] ${mine ? "text-green-100" : "text-slate-400"}`}>{clockTime(message.created_at)}{mine && message.read_at && <span aria-label="Seen"> · Seen</span>}</div>
                      </div>
                      {mine && !message.deleted_at && <button type="button" onClick={() => { if (window.confirm("Delete this message for everyone?")) void deleteMessage(message.id); }} aria-label="Delete message" title="Delete message" className="mb-2 hidden rounded-full p-1 text-xs text-slate-400 hover:bg-slate-100 hover:text-red-600 group-hover:block focus:block">•••</button>}
                    </div>
                  </div>;
                })}</div> : <div className="my-auto py-8 text-center"><p className="text-sm font-semibold text-slate-700">Say hello 👋</p><p className="mt-1 text-xs text-slate-500">Your conversation starts here.</p></div>}
            </div>
            <form onSubmit={sendMessage} className="shrink-0 border-t border-slate-200 bg-white p-3 sm:p-4">
              {error && <p role="alert" className="mb-2 text-xs text-red-600">{error}</p>}
              <div className="flex items-end gap-2 rounded-2xl border border-slate-300 px-3 py-2 focus-within:border-green-600">
                <textarea value={draft} onChange={(event) => setDraft(event.target.value)} onKeyDown={(event) => { if (event.key === "Enter" && !event.shiftKey) { event.preventDefault(); event.currentTarget.form?.requestSubmit(); } }} rows={1} maxLength={4000} placeholder="Message…" aria-label="Write a message" className="max-h-28 min-h-9 min-w-0 flex-1 resize-y bg-transparent py-2 text-sm outline-none placeholder:text-slate-400" />
                <button type="submit" disabled={!draft.trim() || sending} className="mb-0.5 rounded-xl bg-green-700 px-4 py-2 text-sm font-bold text-white transition hover:bg-green-800 disabled:cursor-not-allowed disabled:opacity-40">{sending ? "…" : "Send"}</button>
              </div>
              <p className="mt-1 px-1 text-[10px] text-slate-400">Enter to send · Shift + Enter for a new line</p>
            </form>
          </> : <div className="hidden flex-1 flex-col items-center justify-center px-6 text-center lg:flex">
            <div className="flex h-20 w-20 items-center justify-center rounded-full border-2 border-slate-800 text-4xl text-slate-800">✉</div>
            <h2 className="mt-5 text-xl font-bold">Your messages</h2>
            <p className="mt-2 max-w-sm text-sm leading-6 text-slate-500">Send a private message to someone in the BharatGram community.</p>
            <button type="button" onClick={() => setNewChatOpen(true)} className="mt-5 rounded-xl bg-green-700 px-5 py-2.5 text-sm font-bold text-white hover:bg-green-800">New message</button>
          </div>}
        </section>
      </div>

      {error && !selectedId && <div role="alert" className="border-t border-red-100 bg-red-50 px-4 py-2 text-xs text-red-700">{error}</div>}
      {notice && <div role="status" className="fixed bottom-20 left-1/2 z-50 -translate-x-1/2 rounded-full bg-slate-900 px-4 py-2 text-xs font-semibold text-white shadow-lg lg:bottom-6">{notice}</div>}
      <nav className="bharat-mobile-footer flex h-[66px] shrink-0 items-center justify-around border-t border-slate-200 px-2 lg:hidden" aria-label="Mobile navigation">
        <Link href="/feed" aria-label="Home" className="flex flex-col items-center text-2xl text-slate-800"><span>⌂</span><span className="bharat-nav-label">Home</span></Link>
        <Link href="/feed?open=reels" aria-label="Reels" className="flex flex-col items-center text-2xl text-slate-800"><span>▣</span><span className="bharat-nav-label">Reels</span></Link>
        <Link href="/messages" aria-label="Messages" className="flex flex-col items-center text-2xl text-green-900"><span>✉</span><span className="bharat-nav-label">Messages</span></Link>
        <Link href="/search" aria-label="Search" className="flex flex-col items-center text-2xl text-slate-800"><span>⌕</span><span className="bharat-nav-label">Search</span></Link>
        <Link href="/profile" aria-label="Profile" className="flex flex-col items-center text-2xl text-slate-800"><span>♙</span><span className="bharat-nav-label">Profile</span></Link>
      </nav>
    </div>

    {newChatOpen && <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/45 p-3 sm:p-6" role="dialog" aria-modal="true" aria-labelledby="new-message-title" onMouseDown={(event) => { if (event.target === event.currentTarget) setNewChatOpen(false); }}>
      <section className="flex max-h-[min(680px,90dvh)] w-full max-w-md flex-col overflow-hidden rounded-2xl bg-white shadow-2xl">
        <header className="flex h-14 shrink-0 items-center justify-between border-b border-slate-200 px-4">
          <button type="button" onClick={() => setNewChatOpen(false)} className="text-sm font-semibold text-slate-500">Cancel</button>
          <h2 id="new-message-title" className="font-bold">New message</h2><span className="w-12" />
        </header>
        <form onSubmit={searchPeople} className="flex items-center gap-2 border-b border-slate-200 px-4 py-3">
          <label htmlFor="message-person-search" className="text-sm font-semibold">To:</label>
          <input id="message-person-search" autoFocus autoComplete="off" value={peopleQuery} onChange={(event) => setPeopleQuery(event.target.value)} placeholder="Search by name or username" className="min-w-0 flex-1 text-sm outline-none" />
          <button type="submit" disabled={searchingPeople} className="text-sm font-bold text-green-800 disabled:opacity-40">{searchingPeople ? "Searching…" : "Search"}</button>
        </form>
        <div className="min-h-0 flex-1 overflow-y-auto p-2">
          {peopleSearchError ? <p role="alert" className="px-4 py-8 text-center text-sm text-red-600">{peopleSearchError}</p> : searchingPeople && !people.length ? <p className="px-4 py-10 text-center text-sm text-slate-500">Searching BharatGram members…</p> : !people.length ? <p className="px-4 py-10 text-center text-sm text-slate-500">{peopleQuery.trim() ? "No members found. Check the spelling or try their username." : "No members to show yet. Try searching by name or username."}</p> : <>{!peopleQuery.trim() && <p className="px-3 pb-1 pt-2 text-xs font-bold uppercase tracking-wide text-slate-400">Suggested</p>}{people.map((person) => <button key={person.id} type="button" onClick={() => void openConversation(person)} className="flex w-full items-center gap-3 rounded-xl px-3 py-3 text-left hover:bg-slate-50">
            <Avatar person={person} /><span className="min-w-0"><span className="block truncate text-sm font-semibold">{displayName(person)}</span><span className="mt-0.5 block truncate text-xs text-slate-500">@{person.username || "bharatgram-member"}</span></span>
          </button>)}</>}
        </div>
      </section>
    </div>}
  </main>;
}

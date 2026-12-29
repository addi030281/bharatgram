"use client";

import { useEffect, useState, type FormEvent } from "react";
import { supabase } from "@/lib/supabase";

export type ViewerMedia = {
  id: string;
  media_type: string;
  signedUrl: string;
};

export type ViewerPost = {
  id: string;
  post_type: string;
  content: string | null;
  created_at: string;
  media: ViewerMedia[];
  authorName: string;
  username: string;
  avatarUrl: string;
  viewCount: number;
  postNumber: number;
  totalPosts: number;
};

type ViewerComment = {
  id: string;
  user_id: string;
  content: string;
  created_at: string;
  authorName: string;
  username: string;
};

type Props = {
  post: ViewerPost;
  onClose: () => void;
  onPrevious?: () => void;
  onNext?: () => void;
  hasPrevious?: boolean;
  hasNext?: boolean;
};

function initials(name: string) {
  return name.split(" ").filter(Boolean).slice(0, 2).map((part) => part[0]).join("").toUpperCase();
}

function Icon({ name, filled = false }: { name: "like" | "dislike" | "comment" | "share" | "repost" | "save" | "eye"; filled?: boolean }) {
  const paths: Record<string, React.ReactNode> = {
    like: <path d="M7 10v11H4a2 2 0 0 1-2-2v-7a2 2 0 0 1 2-2h3Zm0 0 4-8c2 0 3 2 2 4l-1 4h7a2 2 0 0 1 2 2l-2 8a2 2 0 0 1-2 1H7" />,
    dislike: <path d="M7 14V3H4a2 2 0 0 0-2 2v7a2 2 0 0 0 2 2h3Zm0 0 4 8c2 0 3-2 2-4l-1-4h7a2 2 0 0 0 2-2l-2-8a2 2 0 0 0-2-1H7" />,
    comment: <path d="M21 11.5a8.5 8.5 0 0 1-9 8.5 9.5 9.5 0 0 1-4-.9L3 21l1.9-4.5A8 8 0 0 1 3 11.5 8.5 8.5 0 0 1 12 3a8.5 8.5 0 0 1 9 8.5Z" />,
    share: <><circle cx="18" cy="5" r="3" /><circle cx="6" cy="12" r="3" /><circle cx="18" cy="19" r="3" /><path d="m8.7 10.7 6.6-4.4m-6.6 7 6.6 4.4" /></>,
    repost: <><path d="m17 1 4 4-4 4" /><path d="M3 11V9a4 4 0 0 1 4-4h14M7 23l-4-4 4-4" /><path d="M21 13v2a4 4 0 0 1-4 4H3" /></>,
    save: <path d="M6 3h12a1 1 0 0 1 1 1v17l-7-4-7 4V4a1 1 0 0 1 1-1Z" />,
    eye: <><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7Z" /><circle cx="12" cy="12" r="3" /></>,
  };
  return <svg viewBox="0 0 24 24" fill={filled ? "currentColor" : "none"} stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="h-5 w-5" aria-hidden="true">{paths[name]}</svg>;
}

export default function ProfilePostViewer({
  post, onClose, onPrevious, onNext, hasPrevious = false, hasNext = false,
}: Props) {
  const [mediaIndex, setMediaIndex] = useState(0);
  const [userId, setUserId] = useState("");
  const [likes, setLikes] = useState(0);
  const [dislikes, setDislikes] = useState(0);
  const [reshares, setReshares] = useState(0);
  const [comments, setComments] = useState<ViewerComment[]>([]);
  const [liked, setLiked] = useState(false);
  const [disliked, setDisliked] = useState(false);
  const [saved, setSaved] = useState(false);
  const [reposted, setReposted] = useState(false);
  const [commentText, setCommentText] = useState("");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");

  const media = post.media || [];
  const currentMedia = media[mediaIndex];
  const isVideo = currentMedia?.media_type === "video";

  useEffect(() => { setMediaIndex(0); }, [post.id]);

  useEffect(() => {
    let active = true;
    async function loadInteractions() {
      const { data: authData } = await supabase.auth.getUser();
      const currentUserId = authData.user?.id || "";
      if (active) setUserId(currentUserId);

      const [likeResult, dislikeResult, repostResult, commentResult, savedResult] = await Promise.all([
        supabase.from("post_likes").select("user_id").eq("post_id", post.id),
        supabase.from("post_dislikes").select("user_id").eq("post_id", post.id),
        supabase.from("reposts").select("user_id").eq("post_id", post.id),
        supabase.from("comments").select("id, user_id, content, created_at").eq("post_id", post.id).order("created_at", { ascending: true }),
        currentUserId ? supabase.from("saved_posts").select("post_id").eq("post_id", post.id).eq("user_id", currentUserId).maybeSingle() : Promise.resolve({ data: null, error: null }),
      ]);
      if (!active) return;
      if (likeResult.error || dislikeResult.error || repostResult.error || commentResult.error) {
        setNotice("Some post interactions could not be loaded.");
      }
      const likeRows = likeResult.data || [];
      const dislikeRows = dislikeResult.data || [];
      const repostRows = repostResult.data || [];
      setLikes(likeRows.length);
      setDislikes(dislikeRows.length);
      setReshares(repostRows.length);
      setLiked(likeRows.some((row) => row.user_id === currentUserId));
      setDisliked(dislikeRows.some((row) => row.user_id === currentUserId));
      setReposted(repostRows.some((row) => row.user_id === currentUserId));
      setSaved(Boolean(savedResult.data));
      const rows = commentResult.data || [];
      let authors: { id: string; full_name: string | null; username: string | null }[] = [];
      if (rows.length) {
        const { data } = await supabase.rpc("get_post_authors", { user_ids: [...new Set(rows.map((row) => row.user_id))] });
        authors = data || [];
      }
      if (!active) return;
      const authorMap = new Map(authors.map((author) => [author.id, author]));
      setComments(rows.map((row) => {
        const author = authorMap.get(row.user_id);
        return { ...row, authorName: author?.full_name || "BharatGram Member", username: author?.username || "member" };
      }));
    }
    void loadInteractions();
    return () => { active = false; };
  }, [post.id]);

  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") onClose();
      if (event.key === "ArrowLeft") {
        if (mediaIndex > 0) setMediaIndex((index) => index - 1);
        else if (hasPrevious) onPrevious?.();
      }
      if (event.key === "ArrowRight") {
        if (mediaIndex < media.length - 1) setMediaIndex((index) => index + 1);
        else if (hasNext) onNext?.();
      }
    }
    document.addEventListener("keydown", handleKeyDown);
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", handleKeyDown);
      document.body.style.overflow = previousOverflow;
    };
  }, [onClose, onPrevious, onNext, mediaIndex, media.length, hasPrevious, hasNext]);

  function formatDate(date: string) {
    return new Date(date).toLocaleDateString("en-IN", { day: "numeric", month: "long", year: "numeric" });
  }

  async function toggleReaction(kind: "like" | "dislike") {
    if (!userId || busy) return;
    setBusy(true);
    const active = kind === "like" ? liked : disliked;
    const table = kind === "like" ? "post_likes" : "post_dislikes";
    try {
      if (active) {
        const { error } = await supabase.from(table).delete().eq("post_id", post.id).eq("user_id", userId);
        if (error) throw error;
        if (kind === "like") { setLiked(false); setLikes((count) => Math.max(0, count - 1)); }
        else { setDisliked(false); setDislikes((count) => Math.max(0, count - 1)); }
      } else {
        const { error } = await supabase.from(table).insert({ post_id: post.id, user_id: userId });
        if (error) throw error;
        if (kind === "like") { setLiked(true); setLikes((count) => count + 1); }
        else { setDisliked(true); setDislikes((count) => count + 1); }
      }
    } catch (error) {
      console.error("Post reaction error:", error);
      setNotice("Unable to update your reaction. Please try again.");
    } finally { setBusy(false); }
  }

  async function toggleCollection(kind: "save" | "repost") {
    if (!userId || busy) return;
    setBusy(true);
    const active = kind === "save" ? saved : reposted;
    const table = kind === "save" ? "saved_posts" : "reposts";
    try {
      if (active) {
        const { error } = await supabase.from(table).delete().eq("post_id", post.id).eq("user_id", userId);
        if (error) throw error;
        if (kind === "save") setSaved(false);
        else { setReposted(false); setReshares((count) => Math.max(0, count - 1)); }
      } else {
        const { error } = await supabase.from(table).insert({ post_id: post.id, user_id: userId });
        if (error) throw error;
        if (kind === "save") setSaved(true);
        else { setReposted(true); setReshares((count) => count + 1); }
      }
    } catch (error) {
      console.error("Post save/reshare error:", error);
      setNotice(kind === "save" ? "Unable to save this post." : "Unable to reshare this post.");
    } finally { setBusy(false); }
  }

  async function sharePost() {
    const url = `${window.location.origin}/feed#post-${post.id}`;
    try {
      if (navigator.share) await navigator.share({ title: "BharatGram", text: "Check out this post on BharatGram!", url });
      else { await navigator.clipboard.writeText(url); setNotice("Post link copied!"); }
    } catch (error) {
      if (error instanceof Error && error.name === "AbortError") return;
      try { await navigator.clipboard.writeText(url); setNotice("Post link copied!"); }
      catch { setNotice("Unable to share this post on this device."); }
    }
  }

  async function publishComment(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const content = commentText.trim();
    if (!content || !userId || busy) return;
    setBusy(true);
    try {
      const { data, error } = await supabase.from("comments").insert({ post_id: post.id, user_id: userId, content }).select("id, user_id, content, created_at").single();
      if (error) throw error;
      setComments((current) => [...current, { ...data, authorName: post.authorName && userId ? "You" : "BharatGram Member", username: "you" }]);
      setCommentText("");
    } catch (error) {
      console.error("Comment error:", error);
      setNotice("Unable to add your comment. Please try again.");
    } finally { setBusy(false); }
  }

  const actionButton = "inline-flex min-w-0 items-center gap-2 rounded-xl px-2.5 py-2 text-xs font-semibold transition hover:bg-slate-100 disabled:opacity-50";

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/90 p-0 sm:p-5" onClick={onClose} role="dialog" aria-modal="true" aria-label="Post viewer">
      <button type="button" onClick={onClose} aria-label="Close viewer" className="absolute right-3 top-3 z-[120] flex h-11 w-11 items-center justify-center rounded-full bg-black/45 text-3xl text-white hover:bg-black/65 sm:right-4 sm:top-4">×</button>
      {hasPrevious && <button type="button" onClick={(event) => { event.stopPropagation(); onPrevious?.(); }} aria-label="Previous post" className="absolute left-2 top-1/2 z-[110] flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full bg-black/45 text-3xl text-white hover:bg-black/65 sm:left-4 sm:h-12 sm:w-12">‹</button>}
      {hasNext && <button type="button" onClick={(event) => { event.stopPropagation(); onNext?.(); }} aria-label="Next post" className="absolute right-2 top-1/2 z-[110] flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full bg-black/45 text-3xl text-white hover:bg-black/65 sm:right-4 sm:h-12 sm:w-12">›</button>}

      <div className="relative flex h-full max-h-[100dvh] w-full max-w-6xl flex-col overflow-hidden bg-white shadow-2xl sm:h-auto sm:max-h-[92vh] sm:rounded-2xl md:flex-row" onClick={(event) => event.stopPropagation()}>
        <div className="relative flex min-h-0 flex-1 items-center justify-center bg-black">
          {currentMedia ? (isVideo ? <video key={currentMedia.id} src={currentMedia.signedUrl} controls autoPlay playsInline className="max-h-[72dvh] w-full object-contain md:max-h-[85vh]" /> : <img key={currentMedia.id} src={currentMedia.signedUrl} alt="BharatGram post" className="max-h-[72dvh] w-full object-contain md:max-h-[85vh]" />) : <div className="flex min-h-[300px] w-full items-center justify-center p-8 text-center text-xl font-semibold text-white">{post.content || "BharatGram post"}</div>}
          {media.length > 1 && <>
            <button type="button" disabled={mediaIndex === 0} onClick={() => setMediaIndex((index) => Math.max(0, index - 1))} aria-label="Previous image" className="absolute left-3 top-1/2 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full bg-black/55 text-2xl text-white disabled:opacity-30">‹</button>
            <button type="button" disabled={mediaIndex === media.length - 1} onClick={() => setMediaIndex((index) => Math.min(media.length - 1, index + 1))} aria-label="Next image" className="absolute right-3 top-1/2 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full bg-black/55 text-2xl text-white disabled:opacity-30">›</button>
            <span className="absolute bottom-4 left-1/2 -translate-x-1/2 rounded-full bg-black/65 px-3 py-1 text-xs font-semibold text-white">{mediaIndex + 1} / {media.length}</span>
          </>}
        </div>

        <aside className="flex max-h-[48dvh] w-full shrink-0 flex-col bg-white md:max-h-none md:w-[380px]">
          <div className="flex items-center gap-3 border-b border-slate-100 px-4 py-4 sm:px-5">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-full bg-gradient-to-br from-orange-400 via-white to-green-600 p-[2px]">
              <div className="flex h-full w-full items-center justify-center overflow-hidden rounded-full bg-slate-100 text-xs font-bold text-slate-800">
                {post.avatarUrl ? <img src={post.avatarUrl} alt="" className="h-full w-full object-cover" /> : initials(post.authorName)}
              </div>
            </div>
            <div className="min-w-0 flex-1"><p className="truncate text-sm font-bold text-slate-900">{post.authorName}</p><p className="truncate text-xs text-slate-500">@{post.username}</p></div>
            <span className="shrink-0 text-[11px] font-medium text-slate-400">{post.postNumber} / {post.totalPosts}</span>
          </div>

          <div className="min-h-0 flex-1 overflow-y-auto px-4 py-4 sm:px-5">
            <div className="mb-4 flex items-start gap-2">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-slate-100 text-[10px] font-bold text-slate-700">{initials(post.authorName)}</div>
              <div className="min-w-0"><p className="text-sm leading-6 text-slate-800"><span className="mr-1 font-bold">{post.username}</span>{post.content || "No caption added."}</p><p className="mt-1 text-[11px] text-slate-400">{formatDate(post.created_at)}</p></div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-1 border-y border-slate-100 py-2 text-slate-700">
              <button type="button" disabled={busy || !userId} onClick={() => void toggleReaction("like")} className={actionButton + (liked ? " text-green-700" : "")}><Icon name="like" filled={liked} /><span>Like</span><span className="tabular-nums">{likes}</span></button>
              <button type="button" disabled={busy || !userId} onClick={() => void toggleReaction("dislike")} className={actionButton + (disliked ? " text-red-600" : "")}><Icon name="dislike" filled={disliked} /><span>Dislike</span><span className="tabular-nums">{dislikes}</span></button>
              <button type="button" onClick={() => document.getElementById("viewer-comment-input")?.focus()} className={actionButton}><Icon name="comment" /><span>Comment</span></button>
              <button type="button" disabled={busy || !userId} onClick={() => void toggleCollection("repost")} className={actionButton + (reposted ? " text-green-700" : "")}><Icon name="repost" /><span>Reshare</span><span className="tabular-nums">{reshares}</span></button>
              <button type="button" onClick={() => void sharePost()} className={actionButton}><Icon name="share" /><span>Share</span></button>
              <button type="button" disabled={busy || !userId} onClick={() => void toggleCollection("save")} aria-label={saved ? "Unsave post" : "Save post"} className={actionButton + (saved ? " text-green-700" : "")}><Icon name="save" filled={saved} /><span>{saved ? "Saved" : "Save"}</span></button>
            </div>

            <div className="mt-3 flex items-center gap-2 text-xs text-slate-500"><Icon name="eye" /><span>{post.viewCount.toLocaleString("en-IN")} views</span></div>

            <div className="mt-4 space-y-3">
              <h3 className="text-xs font-bold uppercase tracking-wide text-slate-500">Comments · {comments.length}</h3>
              {comments.length === 0 ? <p className="py-2 text-sm text-slate-400">Be the first to comment.</p> : comments.map((comment) => <div key={comment.id} className="text-sm"><span className="font-bold text-slate-800">{comment.authorName}</span>{" "}<span className="break-words text-slate-700">{comment.content}</span><p className="mt-1 text-[10px] text-slate-400">{new Date(comment.created_at).toLocaleDateString("en-IN", { day: "numeric", month: "short" })}</p></div>)}
            </div>
            <form onSubmit={publishComment} className="mt-4 flex gap-2 border-t border-slate-100 pt-3">
              <input id="viewer-comment-input" value={commentText} onChange={(event) => setCommentText(event.target.value)} placeholder={userId ? "Add a comment..." : "Log in to comment"} maxLength={2000} disabled={!userId || busy} className="min-w-0 flex-1 rounded-full border border-slate-200 px-4 py-2.5 text-sm outline-none focus:border-green-600" />
              <button type="submit" disabled={!userId || busy || !commentText.trim()} className="rounded-full px-3 py-2 text-sm font-bold text-green-700 disabled:opacity-40">Post</button>
            </form>
            {notice && <p role="status" className="mt-2 text-xs text-amber-700">{notice}</p>}
          </div>

          {media.length > 1 && <div className="flex justify-center gap-2 border-t border-slate-100 p-3">{media.map((item, index) => <button key={item.id} type="button" onClick={() => setMediaIndex(index)} aria-label={`Show item ${index + 1}`} className={`h-2 rounded-full transition-all ${index === mediaIndex ? "w-6 bg-green-700" : "w-2 bg-slate-300"}`} />)}</div>}
        </aside>
      </div>
    </div>
  );
}

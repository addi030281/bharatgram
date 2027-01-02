"use client";

import { useCallback, useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import PostOwnerActions from "../feed/PostOwnerActions";
import type { ViewerPost } from "./ProfilePostViewer";

type ProfileAuthor = {
  full_name: string;
  username: string;
  avatar_url: string;
};

type CommentRow = {
  id: string;
  post_id: string;
  user_id: string;
  content: string;
  created_at: string;
  parent_comment_id: string | null;
  authorName: string;
  username: string;
  avatarUrl: string;
  likes: number;
  liked: boolean;
};

type Props = {
  post: ViewerPost;
  profile: ProfileAuthor;
  currentUserId: string;
  onClose: () => void;
  onPrevious?: () => void;
  onNext?: () => void;
  hasPrevious?: boolean;
  hasNext?: boolean;
};

function compactCount(value: number) {
  return new Intl.NumberFormat("en-IN", { notation: "compact", maximumFractionDigits: 1 }).format(value);
}

function timeAgo(value: string) {
  const seconds = Math.max(0, Math.floor((Date.now() - new Date(value).getTime()) / 1000));
  if (seconds < 60) return "Just now";
  if (seconds < 3600) return `${Math.floor(seconds / 60)}m ago`;
  if (seconds < 86400) return `${Math.floor(seconds / 3600)}h ago`;
  if (seconds < 604800) return `${Math.floor(seconds / 86400)}d ago`;
  return new Date(value).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
}

export default function PublicProfilePostViewer({
  post,
  profile,
  currentUserId,
  onClose,
  onPrevious,
  onNext,
  hasPrevious = false,
  hasNext = false,
}: Props) {
  const [mediaIndex, setMediaIndex] = useState(0);
  const [likes, setLikes] = useState(0);
  const [dislikes, setDislikes] = useState(0);
  const [reshares, setReshares] = useState(0);
  const [viewCount, setViewCount] = useState(0);
  const [liked, setLiked] = useState(false);
  const [disliked, setDisliked] = useState(false);
  const [saved, setSaved] = useState(false);
  const [reposted, setReposted] = useState(false);
  const [comments, setComments] = useState<CommentRow[]>([]);
  const [commentDraft, setCommentDraft] = useState("");
  const [replyDrafts, setReplyDrafts] = useState<Record<string, string>>({});
  const [replyOpen, setReplyOpen] = useState<Record<string, boolean>>({});
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");

  const media = post.media || [];
  const currentMedia = media[mediaIndex];
  const isVideo = currentMedia?.media_type === "video";

  const loadEngagement = useCallback(async () => {
    setLoading(true);
    try {
      const [likeResult, dislikeResult, repostResult, savedResult, commentResult, viewResult] = await Promise.all([
        supabase.from("post_likes").select("user_id").eq("post_id", post.id),
        supabase.from("post_dislikes").select("user_id").eq("post_id", post.id),
        supabase.from("reposts").select("user_id").eq("post_id", post.id),
        currentUserId ? supabase.from("saved_posts").select("post_id").eq("post_id", post.id).eq("user_id", currentUserId) : Promise.resolve({ data: [], error: null }),
        supabase.from("comments").select("id, post_id, user_id, content, created_at, parent_comment_id").eq("post_id", post.id).order("created_at", { ascending: true }),
        supabase.rpc("get_post_view_counts", { p_post_ids: [post.id] }),
      ]);
      for (const result of [likeResult, dislikeResult, repostResult, savedResult, commentResult]) {
        if (result.error) throw result.error;
      }

      const likeRows = likeResult.data || [];
      const dislikeRows = dislikeResult.data || [];
      const repostRows = repostResult.data || [];
      const commentRows = commentResult.data || [];
      const commentIds = commentRows.map((item) => item.id);
      const commentLikeResult = commentIds.length
        ? await supabase.from("comment_likes").select("comment_id, user_id").in("comment_id", commentIds)
        : { data: [], error: null };
      if (commentLikeResult.error) throw commentLikeResult.error;

      const commentAuthorIds = [...new Set(commentRows.map((item) => item.user_id))];
      const commentAuthorResult = commentAuthorIds.length
        ? await supabase.rpc("get_post_authors", { user_ids: commentAuthorIds })
        : { data: [], error: null };
      if (commentAuthorResult.error) throw commentAuthorResult.error;

      const authorMap = new Map((commentAuthorResult.data || []).map((author: { id: string; full_name?: string | null; username?: string | null; avatar_url?: string | null }) => [author.id, author]));
      const commentLikeRows = commentLikeResult.data || [];

      setLikes(Math.max(0, likeRows.length - dislikeRows.length));
      setDislikes(dislikeRows.length);
      setReshares(repostRows.length);
      setLiked(Boolean(currentUserId) && !dislikeRows.some((item) => item.user_id === currentUserId) && likeRows.some((item) => item.user_id === currentUserId));
      setDisliked(Boolean(currentUserId) && dislikeRows.some((item) => item.user_id === currentUserId));
      setSaved(Boolean(currentUserId) && (savedResult.data || []).length > 0);
      setReposted(Boolean(currentUserId) && repostRows.some((item) => item.user_id === currentUserId));
      const viewRow = Array.isArray(viewResult.data) ? viewResult.data[0] : viewResult.data;
      setViewCount(Number(viewRow?.view_count || 0));
      setComments(commentRows.map((item) => {
        const author = authorMap.get(item.user_id) as { full_name?: string | null; username?: string | null; avatar_url?: string | null } | undefined;
        const ownLikes = commentLikeRows.filter((like) => like.comment_id === item.id);
        return {
          ...item,
          authorName: author?.full_name || "BharatGram Member",
          username: author?.username || "member",
          avatarUrl: author?.avatar_url || "",
          likes: ownLikes.length,
          liked: Boolean(currentUserId) && ownLikes.some((like) => like.user_id === currentUserId),
        };
      }));
    } catch (error) {
      console.error("Public profile post engagement error:", error);
      setNotice("Some engagement details could not be loaded. Please try again.");
    } finally {
      setLoading(false);
    }
  }, [post.id, currentUserId]);

  useEffect(() => {
    setMediaIndex(0);
    void loadEngagement();
  }, [post.id, loadEngagement]);

  useEffect(() => {
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") onClose();
      if (event.key === "ArrowLeft") {
        if (mediaIndex > 0) setMediaIndex((value) => value - 1);
        else if (hasPrevious) onPrevious?.();
      }
      if (event.key === "ArrowRight") {
        if (mediaIndex < media.length - 1) setMediaIndex((value) => value + 1);
        else if (hasNext) onNext?.();
      }
    }
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [onClose, onPrevious, onNext, mediaIndex, media.length, hasPrevious, hasNext]);

  async function runPostAction(action: "like" | "dislike" | "save" | "reshare") {
    if (!currentUserId || busy) {
      if (!currentUserId) setNotice("Please sign in to interact with this post.");
      return;
    }
    setBusy(true);
    try {
      if (action === "like") {
        if (liked) {
          const { error } = await supabase.from("post_likes").delete().eq("post_id", post.id).eq("user_id", currentUserId);
          if (error) throw error;
        } else {
          if (disliked) {
            const { error } = await supabase.from("post_dislikes").delete().eq("post_id", post.id).eq("user_id", currentUserId);
            if (error) throw error;
          }
          const { error } = await supabase.from("post_likes").upsert({ post_id: post.id, user_id: currentUserId }, { onConflict: "post_id,user_id", ignoreDuplicates: true });
          if (error) throw error;
        }
      } else if (action === "dislike") {
        if (disliked) {
          const { error } = await supabase.from("post_dislikes").delete().eq("post_id", post.id).eq("user_id", currentUserId);
          if (error) throw error;
        } else {
          const { error } = await supabase.from("post_dislikes").insert({ post_id: post.id, user_id: currentUserId });
          if (error) throw error;
        }
      } else if (action === "save") {
        const result = saved
          ? await supabase.from("saved_posts").delete().eq("post_id", post.id).eq("user_id", currentUserId)
          : await supabase.from("saved_posts").insert({ post_id: post.id, user_id: currentUserId });
        if (result.error) throw result.error;
      } else {
        const result = reposted
          ? await supabase.from("reposts").delete().eq("post_id", post.id).eq("user_id", currentUserId)
          : await supabase.from("reposts").insert({ post_id: post.id, user_id: currentUserId });
        if (result.error) throw result.error;
      }
      await loadEngagement();
      if (action === "reshare") setNotice(reposted ? "Reshare removed." : "Post reshared!");
    } catch (error) {
      console.error("Post interaction error:", error);
      setNotice("Unable to update this post. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  async function publishComment(parentId?: string) {
    const content = (parentId ? replyDrafts[parentId] || "" : commentDraft).trim();
    if (!content || !currentUserId || busy) {
      if (!currentUserId) setNotice("Please sign in to comment.");
      return;
    }
    setBusy(true);
    try {
      const { error } = await supabase.from("comments").insert({
        post_id: post.id,
        user_id: currentUserId,
        content,
        ...(parentId ? { parent_comment_id: parentId } : {}),
      });
      if (error) throw error;
      if (parentId) {
        setReplyDrafts((current) => ({ ...current, [parentId]: "" }));
        setReplyOpen((current) => ({ ...current, [parentId]: false }));
        setExpanded((current) => ({ ...current, [parentId]: true }));
      } else setCommentDraft("");
      await loadEngagement();
    } catch (error) {
      console.error("Publish comment error:", error);
      setNotice("Unable to publish your comment. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  async function toggleCommentLike(comment: CommentRow) {
    if (!currentUserId || busy) {
      if (!currentUserId) setNotice("Please sign in to like comments.");
      return;
    }
    setBusy(true);
    try {
      const result = comment.liked
        ? await supabase.from("comment_likes").delete().eq("comment_id", comment.id).eq("user_id", currentUserId)
        : await supabase.from("comment_likes").insert({ comment_id: comment.id, user_id: currentUserId });
      if (result.error) throw result.error;
      await loadEngagement();
    } catch (error) {
      console.error("Comment like error:", error);
      setNotice("Unable to update this comment's like.");
    } finally {
      setBusy(false);
    }
  }

  async function sharePost() {
    const url = `${window.location.origin}/feed#post-${post.id}`;
    try {
      if (navigator.share) {
        await navigator.share({ title: "BharatGram", text: "Check out this post on BharatGram!", url });
      } else if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(url);
        setNotice("Post link copied!");
      } else setNotice(url);
    } catch (error) {
      if (!(error instanceof Error && error.name === "AbortError")) setNotice("Unable to share this post.");
    }
  }

  function renderComment(comment: CommentRow, depth = 0) {
    const children = comments.filter((item) => item.parent_comment_id === comment.id);
    return (
      <div key={comment.id} className="min-w-0" style={{ marginLeft: depth ? Math.min(depth, 5) * 14 : 0 }}>
        <div className="flex items-start gap-2 py-2">
          {comment.avatarUrl ? <img src={comment.avatarUrl} alt="" className="mt-0.5 h-8 w-8 shrink-0 rounded-full object-cover" /> : <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-slate-100 text-xs font-bold text-slate-500">{comment.authorName.charAt(0).toUpperCase()}</div>}
          <div className="min-w-0 flex-1">
            <p className="break-words text-sm text-slate-700"><span className="font-bold text-slate-900">{comment.authorName}</span>{" "}{comment.content}</p>
            <div className="mt-1 flex items-center gap-3 text-[11px] text-slate-400">
              <span>{timeAgo(comment.created_at)}</span>
              <button type="button" onClick={() => void toggleCommentLike(comment)} className={comment.liked ? "font-bold text-rose-600" : "font-semibold text-slate-500"}>{comment.liked ? "Liked" : "Like"} · {comment.likes}</button>
              <button type="button" onClick={() => setReplyOpen((value) => ({ ...value, [comment.id]: !value[comment.id] }))} className="font-semibold text-slate-500">Reply</button>
              {children.length > 0 && <button type="button" onClick={() => setExpanded((value) => ({ ...value, [comment.id]: !value[comment.id] }))} className="font-semibold text-green-700">{expanded[comment.id] ? "Hide replies" : `View ${children.length} replies`}</button>}
            </div>
            {replyOpen[comment.id] && <form onSubmit={(event) => { event.preventDefault(); void publishComment(comment.id); }} className="mt-2 flex gap-2"><input value={replyDrafts[comment.id] || ""} onChange={(event) => setReplyDrafts((value) => ({ ...value, [comment.id]: event.target.value }))} placeholder="Write a reply..." maxLength={2000} className="min-w-0 flex-1 rounded-full border border-slate-200 px-3 py-2 text-xs outline-none focus:border-green-600" /><button type="submit" disabled={busy || !(replyDrafts[comment.id] || "").trim()} className="rounded-full bg-green-700 px-3 py-2 text-xs font-bold text-white disabled:opacity-50">Send</button></form>}
          </div>
        </div>
        {expanded[comment.id] && children.map((child) => renderComment(child, depth + 1))}
      </div>
    );
  }

  const rootComments = comments.filter((item) => !item.parent_comment_id);
  const displayName = profile.full_name || profile.username || "BharatGram user";

  return (
    <div className="fixed inset-0 z-[120] flex items-center justify-center bg-black/90 p-2 sm:p-5" onClick={onClose} role="dialog" aria-modal="true" aria-label="Post and comments viewer">
      <button type="button" onClick={onClose} aria-label="Close viewer" className="absolute right-4 top-4 z-[130] flex h-11 w-11 items-center justify-center rounded-full bg-white/15 text-3xl text-white hover:bg-white/25">×</button>
      {hasPrevious && <button type="button" onClick={(event) => { event.stopPropagation(); onPrevious?.(); }} aria-label="Previous post" className="absolute left-2 top-1/2 z-[130] hidden h-12 w-12 -translate-y-1/2 items-center justify-center rounded-full bg-white/20 text-3xl text-white hover:bg-white/35 sm:flex">‹</button>}
      {hasNext && <button type="button" onClick={(event) => { event.stopPropagation(); onNext?.(); }} aria-label="Next post" className="absolute right-2 top-1/2 z-[130] hidden h-12 w-12 -translate-y-1/2 items-center justify-center rounded-full bg-white/20 text-3xl text-white hover:bg-white/35 sm:flex">›</button>}

      <div className="relative flex max-h-[94vh] w-full max-w-6xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl md:flex-row" onClick={(event) => event.stopPropagation()}>
        <div className="relative flex min-h-[220px] flex-1 items-center justify-center bg-black md:min-h-[78vh]">
          {currentMedia ? isVideo ? <video key={currentMedia.id} src={currentMedia.signedUrl} controls autoPlay playsInline className="max-h-[55vh] w-full object-contain md:max-h-[90vh]" /> : <img key={currentMedia.id} src={currentMedia.signedUrl} alt="BharatGram post" className="max-h-[55vh] w-full object-contain md:max-h-[90vh]" /> : <div className="p-8 text-center text-xl font-semibold text-white">{post.content || "BharatGram post"}</div>}
          {media.length > 1 && <><button type="button" disabled={mediaIndex === 0} onClick={() => setMediaIndex((value) => Math.max(0, value - 1))} className="absolute left-3 top-1/2 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full bg-black/55 text-2xl text-white disabled:opacity-30">‹</button><button type="button" disabled={mediaIndex === media.length - 1} onClick={() => setMediaIndex((value) => Math.min(media.length - 1, value + 1))} className="absolute right-3 top-1/2 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full bg-black/55 text-2xl text-white disabled:opacity-30">›</button><span className="absolute bottom-3 left-1/2 -translate-x-1/2 rounded-full bg-black/65 px-3 py-1 text-xs font-semibold text-white">{mediaIndex + 1} / {media.length}</span></>}
        </div>

        <aside className="flex max-h-[58vh] w-full shrink-0 flex-col bg-white md:max-h-none md:w-[390px]">
          <div className="flex items-center gap-3 border-b border-slate-100 p-4">
            {profile.avatar_url ? <img src={profile.avatar_url} alt="" className="h-10 w-10 rounded-full object-cover" /> : <div className="flex h-10 w-10 items-center justify-center rounded-full bg-slate-100 font-bold text-slate-600">{displayName.charAt(0).toUpperCase()}</div>}
            <div className="min-w-0 flex-1"><p className="truncate text-sm font-bold text-slate-900">{displayName}</p><p className="text-xs text-slate-500">@{profile.username}</p></div>
            {post.user_id === currentUserId && <PostOwnerActions postId={post.id} userId={currentUserId} ownerId={post.user_id} postType={post.post_type} content={post.content} onUpdated={() => undefined} onDeleted={onClose} />}
          </div>

          <div className="min-h-0 flex-1 overflow-y-auto px-4 py-3">
            {post.content && <p className="whitespace-pre-wrap break-words text-sm leading-6 text-slate-800">{post.content}</p>}
            <div className="mb-3 mt-2 flex items-center gap-1 text-xs text-slate-400"><span>{new Date(post.created_at).toLocaleDateString("en-IN", { day: "numeric", month: "long", year: "numeric" })}</span><span>·</span><span className="inline-flex items-center gap-1">◉ {compactCount(viewCount)} views</span></div>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-y border-slate-100 py-3">
              <button type="button" disabled={busy} onClick={() => void runPostAction("like")} aria-pressed={liked} className={liked ? "inline-flex items-center gap-1.5 text-sm font-semibold text-rose-600" : "inline-flex items-center gap-1.5 text-sm text-slate-700"}><span className="text-xl">♥</span>{compactCount(likes)}</button>
              <button type="button" disabled={busy} onClick={() => void runPostAction("dislike")} aria-pressed={disliked} className={disliked ? "inline-flex items-center gap-1.5 text-sm font-semibold text-orange-700" : "inline-flex items-center gap-1.5 text-sm text-slate-700"}><span className="text-xl">👎</span>{compactCount(dislikes)}</button>
              <span className="inline-flex items-center gap-1.5 text-sm text-slate-600">☁ {compactCount(comments.length)}</span>
              <button type="button" disabled={busy} onClick={() => void runPostAction("reshare")} aria-pressed={reposted} className={reposted ? "inline-flex items-center gap-1.5 text-sm font-semibold text-blue-700" : "inline-flex items-center gap-1.5 text-sm text-slate-700"}>↻ {compactCount(reshares)}</button>
              <button type="button" onClick={() => void sharePost()} className="inline-flex items-center gap-1.5 text-sm text-slate-700">↗ Share</button>
              <button type="button" disabled={busy} onClick={() => void runPostAction("save")} aria-pressed={saved} className={saved ? "ml-auto text-sm font-semibold text-green-700" : "ml-auto text-sm text-slate-600"}>{saved ? "Saved" : "Save"} ▣</button>
            </div>
            <div className="mt-3"><h3 className="text-sm font-bold text-slate-900">Comments ({comments.length})</h3>{loading ? <p className="py-4 text-xs text-slate-400">Loading comments...</p> : rootComments.length ? <div className="mt-2 divide-y divide-slate-100">{rootComments.map((comment) => renderComment(comment))}</div> : <p className="py-5 text-center text-sm text-slate-400">Be the first to comment.</p>}</div>
          </div>

          <form onSubmit={(event) => { event.preventDefault(); void publishComment(); }} className="flex shrink-0 items-center gap-2 border-t border-slate-100 p-3">
            <input value={commentDraft} onChange={(event) => setCommentDraft(event.target.value)} placeholder={currentUserId ? "Add a comment..." : "Sign in to comment"} disabled={!currentUserId || busy} maxLength={2000} className="min-w-0 flex-1 rounded-full border border-slate-200 bg-slate-50 px-4 py-2.5 text-sm outline-none focus:border-green-600" />
            <button type="submit" disabled={!currentUserId || busy || !commentDraft.trim()} className="rounded-full bg-green-700 px-4 py-2.5 text-xs font-bold text-white disabled:opacity-50">Post</button>
          </form>
          {notice && <p role="status" className="border-t border-slate-100 px-4 py-2 text-xs text-slate-500">{notice}</p>}
        </aside>
      </div>
    </div>
  );
}

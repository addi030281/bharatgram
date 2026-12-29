"use client";

import { useEffect, useState } from "react";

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

type Props = {
  post: ViewerPost;
  onClose: () => void;
  onPrevious?: () => void;
  onNext?: () => void;
  hasPrevious?: boolean;
  hasNext?: boolean;
};

function initials(name: string) {
  return name
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0])
    .join("")
    .toUpperCase();
}

export default function ProfilePostViewer({
  post,
  onClose,
  onPrevious,
  onNext,
  hasPrevious = false,
  hasNext = false,
}: Props) {
  const [mediaIndex, setMediaIndex] = useState(0);

  const media = post.media || [];
  const currentMedia = media[mediaIndex];
  const isVideo = currentMedia?.media_type === "video";

  useEffect(() => {
    setMediaIndex(0);
  }, [post.id]);

  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") onClose();

      if (event.key === "ArrowLeft") {
        if (mediaIndex > 0) {
          setMediaIndex((index) => index - 1);
        } else if (hasPrevious) {
          onPrevious?.();
        }
      }

      if (event.key === "ArrowRight") {
        if (mediaIndex < media.length - 1) {
          setMediaIndex((index) => index + 1);
        } else if (hasNext) {
          onNext?.();
        }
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
    return new Date(date).toLocaleDateString("en-IN", {
      day: "numeric",
      month: "long",
      year: "numeric",
    });
  }

  return (
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center bg-black/90 p-0 sm:p-5"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Post viewer"
    >
      <button
        type="button"
        onClick={onClose}
        aria-label="Close viewer"
        className="absolute right-3 top-3 z-[120] flex h-11 w-11 items-center justify-center rounded-full bg-black/45 text-3xl text-white hover:bg-black/65 sm:right-4 sm:top-4"
      >
        ×
      </button>

      {hasPrevious && (
        <button
          type="button"
          onClick={(event) => {
            event.stopPropagation();
            onPrevious?.();
          }}
          aria-label="Previous post"
          className="absolute left-2 top-1/2 z-[110] flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full bg-black/45 text-3xl text-white hover:bg-black/65 sm:left-4 sm:h-12 sm:w-12"
        >
          ‹
        </button>
      )}

      {hasNext && (
        <button
          type="button"
          onClick={(event) => {
            event.stopPropagation();
            onNext?.();
          }}
          aria-label="Next post"
          className="absolute right-2 top-1/2 z-[110] flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full bg-black/45 text-3xl text-white hover:bg-black/65 sm:right-4 sm:h-12 sm:w-12"
        >
          ›
        </button>
      )}

      <div
        className="relative flex h-full max-h-[100dvh] w-full max-w-6xl flex-col overflow-hidden bg-white shadow-2xl sm:h-auto sm:max-h-[92vh] sm:rounded-2xl md:flex-row"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="relative flex min-h-0 flex-1 items-center justify-center bg-black">
          {currentMedia ? (
            isVideo ? (
              <video
                key={currentMedia.id}
                src={currentMedia.signedUrl}
                controls
                autoPlay
                playsInline
                className="max-h-[72dvh] w-full object-contain md:max-h-[85vh]"
              />
            ) : (
              <img
                key={currentMedia.id}
                src={currentMedia.signedUrl}
                alt="BharatGram post"
                className="max-h-[72dvh] w-full object-contain md:max-h-[85vh]"
              />
            )
          ) : (
            <div className="flex min-h-[300px] w-full items-center justify-center p-8 text-center text-xl font-semibold text-white">
              {post.content || "BharatGram post"}
            </div>
          )}

          {media.length > 1 && (
            <>
              <button
                type="button"
                disabled={mediaIndex === 0}
                onClick={() => setMediaIndex((index) => Math.max(0, index - 1))}
                aria-label="Previous image"
                className="absolute left-3 top-1/2 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full bg-black/55 text-2xl text-white disabled:opacity-30"
              >
                ‹
              </button>
              <button
                type="button"
                disabled={mediaIndex === media.length - 1}
                onClick={() => setMediaIndex((index) => Math.min(media.length - 1, index + 1))}
                aria-label="Next image"
                className="absolute right-3 top-1/2 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full bg-black/55 text-2xl text-white disabled:opacity-30"
              >
                ›
              </button>
              <span className="absolute bottom-4 left-1/2 -translate-x-1/2 rounded-full bg-black/65 px-3 py-1 text-xs font-semibold text-white">
                {mediaIndex + 1} / {media.length}
              </span>
            </>
          )}
        </div>

        <aside className="flex max-h-[38dvh] w-full shrink-0 flex-col bg-white md:max-h-none md:w-[360px]">
          <div className="flex items-center gap-3 border-b border-slate-100 px-4 py-4 sm:px-5">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-full bg-gradient-to-br from-orange-400 via-white to-green-600 p-[2px]">
              <div className="flex h-full w-full items-center justify-center overflow-hidden rounded-full bg-slate-100 text-xs font-bold text-slate-800">
                {post.avatarUrl ? (
                  <img src={post.avatarUrl} alt="" className="h-full w-full object-cover" />
                ) : (
                  initials(post.authorName)
                )}
              </div>
            </div>
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-bold text-slate-900">{post.authorName}</p>
              <p className="truncate text-xs text-slate-500">@{post.username}</p>
            </div>
            <span className="shrink-0 text-[11px] font-medium text-slate-400">
              {post.postNumber} / {post.totalPosts}
            </span>
          </div>

          <div className="min-h-0 flex-1 overflow-y-auto px-4 py-5 sm:px-5">
            {post.content ? (
              <p className="whitespace-pre-wrap break-words text-sm leading-7 text-slate-800">
                {post.content}
              </p>
            ) : (
              <p className="text-sm text-slate-400">No caption added.</p>
            )}
            <p className="mt-5 text-xs text-slate-400">{formatDate(post.created_at)}</p>
          </div>

          <div className="flex items-center justify-between border-t border-slate-100 px-4 py-3 text-xs text-slate-500 sm:px-5">
            <span className="inline-flex items-center gap-1.5">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className="h-4 w-4" aria-hidden="true">
                <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7Z" />
                <circle cx="12" cy="12" r="3" />
              </svg>
              {post.viewCount.toLocaleString("en-IN")} views
            </span>
            <span>{formatDate(post.created_at)}</span>
          </div>

          {media.length > 1 && (
            <div className="flex justify-center gap-2 border-t border-slate-100 p-3">
              {media.map((item, index) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setMediaIndex(index)}
                  aria-label={`Show item ${index + 1}`}
                  className={`h-2 rounded-full transition-all ${index === mediaIndex ? "w-6 bg-green-700" : "w-2 bg-slate-300"}`}
                />
              ))}
            </div>
          )}
        </aside>
      </div>
    </div>
  );
}

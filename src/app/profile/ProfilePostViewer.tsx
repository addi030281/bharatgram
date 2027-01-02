
"use client";

import { useEffect, useState } from "react";
import PostOwnerActions from "../feed/PostOwnerActions";

export type ViewerMedia = {
  id: string;
  media_type: string;
  signedUrl: string;
};

export type ViewerPost = {
  id: string;
  user_id: string;
  post_type: string;
  content: string | null;
  created_at: string;
  media: ViewerMedia[];
};

type Props = {
  post: ViewerPost;
  onClose: () => void;
  onPrevious?: () => void;
  onNext?: () => void;
  hasPrevious?: boolean;
  hasNext?: boolean;
  currentUserId: string;
  onPostUpdated: (postId: string, content: string | null) => void;
  onPostDeleted: (postId: string) => void | Promise<void>;
};

export default function ProfilePostViewer({
  post,
  onClose,
  onPrevious,
  onNext,
  hasPrevious = false,
  hasNext = false,
  currentUserId,
  onPostUpdated,
  onPostDeleted,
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
    document.body.style.overflow = "hidden";

    return () => {
      document.removeEventListener("keydown", handleKeyDown);
      document.body.style.overflow = "";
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
      className="fixed inset-0 z-[100] flex items-center justify-center bg-black/90 p-2 sm:p-5"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Post viewer"
    >
      <button
        type="button"
        onClick={onClose}
        aria-label="Close viewer"
        className="absolute right-4 top-4 z-[110] flex h-11 w-11 items-center justify-center rounded-full bg-white/15 text-3xl text-white hover:bg-white/25"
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
          className="absolute left-2 top-1/2 z-[110] hidden h-12 w-12 -translate-y-1/2 items-center justify-center rounded-full bg-white/20 text-3xl text-white hover:bg-white/35 sm:flex"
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
          className="absolute right-2 top-1/2 z-[110] hidden h-12 w-12 -translate-y-1/2 items-center justify-center rounded-full bg-white/20 text-3xl text-white hover:bg-white/35 sm:flex"
        >
          ›
        </button>
      )}

      <div
        className="relative flex max-h-[92vh] w-full max-w-6xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl md:flex-row"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="relative flex min-h-[280px] flex-1 items-center justify-center bg-black md:min-h-[75vh]">
          {currentMedia ? (
            isVideo ? (
              <video
                key={currentMedia.id}
                src={currentMedia.signedUrl}
                controls
                autoPlay
                playsInline
                className="max-h-[65vh] w-full object-contain md:max-h-[85vh]"
              />
            ) : (
              <img
                key={currentMedia.id}
                src={currentMedia.signedUrl}
                alt="BharatGram post"
                className="max-h-[65vh] w-full object-contain md:max-h-[85vh]"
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
                onClick={() =>
                  setMediaIndex((index) => Math.min(media.length - 1, index + 1))
                }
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

        <aside className="flex w-full shrink-0 flex-col bg-white md:w-[350px]">
          <div className="flex items-start justify-between gap-3 border-b border-slate-100 p-5">
            <div className="min-w-0">
              <div className="font-bold text-slate-900">BharatGram</div>
              <div className="mt-1 text-xs text-slate-500">
                Create • Share • Connect • Earn
              </div>
            </div>
            {post.user_id === currentUserId && (
              <PostOwnerActions
                postId={post.id}
                userId={currentUserId}
                ownerId={post.user_id}
                postType={post.post_type}
                content={post.content}
                onUpdated={(content) => onPostUpdated(post.id, content)}
                onDeleted={() => onPostDeleted(post.id)}
              />
            )}
          </div>

          <div className="flex-1 overflow-y-auto p-5">
            {post.content ? (
              <p className="whitespace-pre-wrap break-words text-sm leading-7 text-slate-800">
                {post.content}
              </p>
            ) : (
              <p className="text-sm text-slate-400">No caption added.</p>
            )}

            <p className="mt-6 text-xs text-slate-400">
              {formatDate(post.created_at)}
            </p>
          </div>

          {media.length > 1 && (
            <div className="flex justify-center gap-2 border-t border-slate-100 p-3">
              {media.map((item, index) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setMediaIndex(index)}
                  aria-label={`Show item ${index + 1}`}
                  className={`h-2 rounded-full transition-all ${
                    index === mediaIndex
                      ? "w-6 bg-green-700"
                      : "w-2 bg-slate-300"
                  }`}
                />
              ))}
            </div>
          )}
        </aside>
      </div>
    </div>
  );
}

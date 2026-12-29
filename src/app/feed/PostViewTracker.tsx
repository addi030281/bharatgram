
"use client";

import { useEffect, useRef, useState } from "react";
import { supabase } from "@/lib/supabase";

type PostViewTrackerProps = {
  postId: string;
  userId: string;
  ownerId: string;
  postType: string;
};

export default function PostViewTracker({
  postId,
  userId,
  ownerId,
  postType,
}: PostViewTrackerProps) {
  const markerRef = useRef<HTMLSpanElement>(null);
  const [viewCount, setViewCount] = useState<number | null>(null);

  useEffect(() => {
    let cancelled = false;

    async function loadCount() {
      const { data, error } = await supabase.rpc(
        "get_post_view_counts",
        { p_post_ids: [postId] }
      );

      if (error) {
        console.error("Post view count error:", error);
        return;
      }

      if (!cancelled) {
        const row = (data || []).find(
          (item: { post_id: string; view_count: number }) =>
            item.post_id === postId
        );

        setViewCount(Number(row?.view_count || 0));
      }
    }

    void loadCount();

    return () => {
      cancelled = true;
    };
  }, [postId]);

  useEffect(() => {
    if (!userId || !postId || userId === ownerId) return;

    const marker = markerRef.current;
    const article = marker?.closest("article");

    if (!article) return;

    let dwellTimer: number | undefined;
    let recorded = false;

    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];

        if (!entry) return;

        if (entry.intersectionRatio >= 0.6) {
          if (dwellTimer !== undefined || recorded) return;

          dwellTimer = window.setTimeout(async () => {
            dwellTimer = undefined;

            if (recorded) return;
            recorded = true;

            const { error } = await supabase
              .from("post_views")
              .insert({
                post_id: postId,
                viewer_id: userId,
              });

            if (!error) {
              setViewCount((current) => (current ?? 0) + 1);
            } else if (error.code !== "23505") {
              recorded = false;
              console.error("Post view recording error:", error);
            }
          }, 1500);
        } else if (dwellTimer !== undefined) {
          window.clearTimeout(dwellTimer);
          dwellTimer = undefined;
        }
      },
      { threshold: [0, 0.6, 1] }
    );

    observer.observe(article);

    return () => {
      observer.disconnect();

      if (dwellTimer !== undefined) {
        window.clearTimeout(dwellTimer);
      }
    };
  }, [postId, userId, ownerId]);

  return (
    <span
      ref={markerRef}
      className="text-xs font-medium text-slate-500"
      aria-label={
        viewCount === null
          ? "Loading view count"
          : `${viewCount} ${postType === "video" ? "Reel views" : "views"}`
      }
    >
      {viewCount === null
        ? "Views loading..."
        : `▶ ${viewCount.toLocaleString("en-IN")} ${
            postType === "video" ? "Reel views" : "views"
          }`}
    </span>
  );
}

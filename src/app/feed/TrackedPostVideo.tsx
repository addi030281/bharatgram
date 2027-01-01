"use client";

import { useEffect, useRef, type CSSProperties, type MouseEventHandler, type ReactEventHandler } from "react";
import { supabase } from "@/lib/supabase";

type TrackedPostVideoProps = {
  postId: string;
  mediaId: string;
  userId: string;
  ownerId: string;
  trackPlayback: boolean;
  src: string;
  controls?: boolean;
  autoPlay?: boolean;
  muted?: boolean;
  loop?: boolean;
  playsInline?: boolean;
  preload?: "none" | "metadata" | "auto";
  className?: string;
  style?: CSSProperties;
  ariaLabel?: string;
  onPlay?: ReactEventHandler<HTMLVideoElement>;
  onClick?: MouseEventHandler<HTMLVideoElement>;
};

export default function TrackedPostVideo({
  postId,
  mediaId,
  userId,
  ownerId,
  trackPlayback,
  src,
  controls,
  autoPlay,
  muted,
  loop,
  playsInline,
  preload,
  className,
  style,
  ariaLabel,
  onPlay,
  onClick,
}: TrackedPostVideoProps) {
  const videoRef = useRef<HTMLVideoElement>(null);

  useEffect(() => {
    const video = videoRef.current;

    if (!video || !trackPlayback || !userId || userId === ownerId) return;

    let timer: number | undefined;
    let countedThisPlayback = false;
    let lastCurrentTime = video.currentTime;

    const clearTimer = () => {
      if (timer !== undefined) {
        window.clearTimeout(timer);
        timer = undefined;
      }
    };

    const schedulePlaybackCheck = () => {
      if (countedThisPlayback || timer !== undefined || video.paused || video.ended) return;

      const startingTime = video.currentTime;
      timer = window.setTimeout(async () => {
        timer = undefined;

        if (video.paused || video.ended) return;

        if (video.currentTime - startingTime < 2.75) {
          schedulePlaybackCheck();
          return;
        }

        countedThisPlayback = true;
        const playId = crypto.randomUUID();

        const { error: eventError } = await supabase
          .from("post_view_events")
          .insert({
            post_id: postId,
            media_id: mediaId,
            viewer_id: userId,
            play_id: playId,
            event_type: "play",
          });

        if (eventError) {
          if (eventError.code !== "23505") {
            console.error("Video view event recording error:", eventError);
            countedThisPlayback = false;
          }
          return;
        }

        const { error: uniqueViewError } = await supabase
          .from("post_views")
          .upsert(
            { post_id: postId, viewer_id: userId },
            { onConflict: "post_id,viewer_id", ignoreDuplicates: true }
          );

        if (uniqueViewError) {
          console.error("Unique post viewer recording error:", uniqueViewError);
        }

        window.dispatchEvent(
          new CustomEvent("bharatgram:post-view-counted", {
            detail: { postId },
          })
        );
      }, 3000);
    };

    const handlePlay = () => schedulePlaybackCheck();
    const handlePause = () => clearTimer();
    const handleEnded = () => {
      clearTimer();
      countedThisPlayback = false;
      lastCurrentTime = 0;
    };
    const handleTimeUpdate = () => {
      if (video.currentTime + 0.5 < lastCurrentTime) {
        countedThisPlayback = false;
        clearTimer();
        schedulePlaybackCheck();
      }
      lastCurrentTime = video.currentTime;
    };

    video.addEventListener("play", handlePlay);
    video.addEventListener("pause", handlePause);
    video.addEventListener("ended", handleEnded);
    video.addEventListener("timeupdate", handleTimeUpdate);

    if (!video.paused) schedulePlaybackCheck();

    return () => {
      clearTimer();
      video.removeEventListener("play", handlePlay);
      video.removeEventListener("pause", handlePause);
      video.removeEventListener("ended", handleEnded);
      video.removeEventListener("timeupdate", handleTimeUpdate);
    };
  }, [mediaId, ownerId, postId, trackPlayback, userId, src]);

  return (
    <video
      ref={videoRef}
      src={src}
      controls={controls}
      autoPlay={autoPlay}
      muted={muted}
      loop={loop}
      playsInline={playsInline}
      preload={preload}
      onPlay={onPlay}
      onClick={onClick}
      className={className}
      style={style}
      aria-label={ariaLabel}
    />
  );
}

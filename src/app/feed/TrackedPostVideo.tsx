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

    let playbackSeconds = 0;
    let countedThisPlaybackCycle = false;
    let recording = false;
    let lastCurrentTime = video.currentTime;

    const recordQualifyingPlay = async () => {
      if (countedThisPlaybackCycle || recording) return;

      countedThisPlaybackCycle = true;
      recording = true;

      const { error: eventError } = await supabase
        .from("post_view_events")
        .insert({
          post_id: postId,
          media_id: mediaId,
          viewer_id: userId,
          play_id: crypto.randomUUID(),
          event_type: "play",
        });

      if (eventError) {
        if (eventError.code !== "23505") {
          console.error("Video view event recording error:", eventError);
        }
        countedThisPlaybackCycle = false;
        recording = false;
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

      recording = false;
    };

    const handlePlay = () => {
      lastCurrentTime = video.currentTime;
    };

    const handleEnded = () => {
      playbackSeconds = 0;
      countedThisPlaybackCycle = false;
      lastCurrentTime = 0;
    };

    const handleTimeUpdate = () => {
      const currentTime = video.currentTime;
      let elapsed = 0;

      if (currentTime < lastCurrentTime - 0.25) {
        if (video.loop && Number.isFinite(video.duration) && video.duration > 0) {
          elapsed = video.duration - lastCurrentTime + currentTime;

          // A loop starts a new eligible play once the previous loop was counted.
          if (countedThisPlaybackCycle) {
            countedThisPlaybackCycle = false;
            playbackSeconds = 0;
          }
        } else if (currentTime <= 0.75 && lastCurrentTime > 2) {
          // A viewer manually restarted the video.
          countedThisPlaybackCycle = false;
          playbackSeconds = 0;
        }
      } else {
        elapsed = currentTime - lastCurrentTime;
      }

      lastCurrentTime = currentTime;

      if (video.paused || video.ended) return;

      // Ignore large jumps caused by seeking; count only observed playback progress.
      if (elapsed > 0 && elapsed <= 2.5) {
        playbackSeconds += elapsed;
      }

      if (playbackSeconds >= 3 && !countedThisPlaybackCycle && !recording) {
        void recordQualifyingPlay();
      }
    };

    video.addEventListener("play", handlePlay);
    video.addEventListener("ended", handleEnded);
    video.addEventListener("timeupdate", handleTimeUpdate);

    return () => {
      video.removeEventListener("play", handlePlay);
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

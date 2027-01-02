"use client";

import { useEffect, useRef, useState, type CSSProperties, type MouseEventHandler, type ReactEventHandler } from "react";
import { supabase } from "@/lib/supabase";

type TrackedPostVideoProps = {
  postId: string;
  mediaId: string;
  userId: string;
  ownerId: string;
  trackPlayback: boolean;
  src: string;
  poster?: string;
  viewportAutoplay?: boolean;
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
  poster,
  viewportAutoplay = false,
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
  const [hasLoadedFrame, setHasLoadedFrame] = useState(false);

  useEffect(() => {
    setHasLoadedFrame(false);
  }, [src]);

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

      const { data, error } = await supabase.rpc("record_post_play", {
        p_post_id: postId,
        p_media_id: mediaId,
        p_play_id: crypto.randomUUID(),
      });

      if (error) {
        console.error("Video view event recording error:", error);
        countedThisPlaybackCycle = false;
        recording = false;
        return;
      }

      if (data === true) {
        window.dispatchEvent(
          new CustomEvent("bharatgram:post-view-counted", {
            detail: { postId },
          })
        );
      }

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

          if (countedThisPlaybackCycle) {
            countedThisPlaybackCycle = false;
            playbackSeconds = 0;
          }
        } else if (currentTime <= 0.75 && lastCurrentTime > 2) {
          countedThisPlaybackCycle = false;
          playbackSeconds = 0;
        }
      } else {
        elapsed = currentTime - lastCurrentTime;
      }

      lastCurrentTime = currentTime;
      if (video.paused || video.ended) return;

      // Ignore large jumps caused by seeking; count only observed playback progress.
      if (elapsed > 0 && elapsed <= 2.5) playbackSeconds += elapsed;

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

  useEffect(() => {
    const video = videoRef.current;
    if (!video || !viewportAutoplay) return;
    const observer = new IntersectionObserver((entries) => {
      const entry = entries[0];
      if (!entry) return;
      if (entry.isIntersecting && entry.intersectionRatio >= 0.55) {
        video.preload = "auto";
        void video.play().catch(() => undefined);
      } else {
        video.pause();
        video.preload = entry.isIntersecting ? "metadata" : "none";
      }
    }, { threshold: [0, 0.55, 1], rootMargin: "400px 0px" });
    observer.observe(video);
    return () => observer.disconnect();
  }, [src, viewportAutoplay]);

  return (
    <>
      {!hasLoadedFrame && (
        <div className="pointer-events-none absolute inset-0 z-0 overflow-hidden bg-gradient-to-br from-slate-800 via-slate-700 to-slate-900" aria-hidden="true">
          {poster ? (
            <img src={poster} alt="" className="h-full w-full object-cover opacity-90" />
          ) : (
            <div className="absolute inset-0 animate-pulse bg-gradient-to-br from-slate-700 via-slate-800 to-slate-700" />
          )}
          <div className="absolute inset-0 bg-black/10" />
        </div>
      )}
      <video
      ref={videoRef}
      src={src}
      poster={poster}
      controls={controls}
      autoPlay={viewportAutoplay ? undefined : autoPlay}
      muted={muted}
      loop={loop}
      playsInline={playsInline}
      preload={preload}
      onLoadedData={() => setHasLoadedFrame(true)}
      onCanPlay={() => setHasLoadedFrame(true)}
      onPlay={onPlay}
      onClick={onClick}
      className={`${className || ""} transition-opacity duration-150 ${hasLoadedFrame ? "opacity-100" : "opacity-0"}`}
      style={style}
      aria-label={ariaLabel}
      />
    </>
  );
}

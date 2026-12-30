"use client";

import { useCallback, useEffect, useRef, useState, type ChangeEvent } from "react";
import { supabase } from "@/lib/supabase";

type PostMode = "photo" | "carousel" | "video";
type CreateTab = "live" | "reel" | "story" | "post";

type PostComposerProps = {
  userId: string;
  onClose: () => void;
  onPublished: () => Promise<void>;
  initialMode?: PostMode;
  onSelectStory?: () => void;
  onUnavailableMode?: (mode: "live" | "reel") => void;
};

type SelectedMedia = { file: File; previewUrl: string };

const MAX_FILE_SIZE = 50 * 1024 * 1024;
const MAX_CAROUSEL_ITEMS = 10;
const ACCEPTED_PHOTOS = ["image/jpeg", "image/png", "image/webp"];
const ACCEPTED_VIDEOS = ["video/mp4", "video/quicktime", "video/webm"];

export default function PostComposer({
  userId,
  onClose,
  onPublished,
  initialMode = "photo",
  onSelectStory,
  onUnavailableMode,
}: PostComposerProps) {
  const [mode, setMode] = useState<PostMode>(initialMode);
  const [activeTab, setActiveTab] = useState<CreateTab>("post");
  const [caption, setCaption] = useState("");
  const [media, setMedia] = useState<SelectedMedia[]>([]);
  const [publishing, setPublishing] = useState(false);
  const [message, setMessage] = useState("");
  const [cameraError, setCameraError] = useState("");
  const [cameraReady, setCameraReady] = useState(false);
  const [cameraFacing, setCameraFacing] = useState<"environment" | "user">("environment");
  const [toolPanel, setToolPanel] = useState<"text" | "editor" | "caption" | null>(null);
  const [fitMode, setFitMode] = useState<"cover" | "contain">("cover");
  const [expandedPreview, setExpandedPreview] = useState(false);
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const previewUrls = useRef<string[]>([]);

  const stopCamera = useCallback(() => {
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
    setCameraReady(false);
  }, []);

  const startCamera = useCallback(async () => {
    if (!navigator.mediaDevices?.getUserMedia) {
      setCameraError("Camera access is not available in this browser. You can still choose photos or videos from your gallery.");
      return;
    }
    stopCamera();
    setCameraError("");
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: { facingMode: { ideal: cameraFacing }, width: { ideal: 1920 }, height: { ideal: 1080 } },
      });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play().catch(() => undefined);
      }
      setCameraReady(true);
    } catch (error) {
      console.warn("BharatGram camera access:", error);
      setCameraError("Camera permission was not granted. Allow camera access in your browser, or choose media from your gallery below.");
    }
  }, [cameraFacing, stopCamera]);

  useEffect(() => {
    void startCamera();
  }, [startCamera]);

  useEffect(() => {
    return () => {
      streamRef.current?.getTracks().forEach((track) => track.stop());
      previewUrls.current.forEach((url) => URL.revokeObjectURL(url));
      previewUrls.current = [];
    };
  }, []);

  useEffect(() => {
    if (videoRef.current && streamRef.current) {
      videoRef.current.srcObject = streamRef.current;
      void videoRef.current.play().catch(() => undefined);
    }
  }, [cameraReady]);

  function makePreview(file: File): SelectedMedia {
    const previewUrl = URL.createObjectURL(file);
    previewUrls.current.push(previewUrl);
    return { file, previewUrl };
  }

  function revokePreview(url: string) {
    URL.revokeObjectURL(url);
    previewUrls.current = previewUrls.current.filter((item) => item !== url);
  }

  function handleFiles(event: ChangeEvent<HTMLInputElement>) {
    const selected = Array.from(event.target.files || []);
    event.target.value = "";
    if (!selected.length) return;

    const valid: SelectedMedia[] = [];
    for (const file of selected) {
      const isPhoto = ACCEPTED_PHOTOS.includes(file.type);
      const isVideo = ACCEPTED_VIDEOS.includes(file.type);
      if (!isPhoto && !isVideo) {
        setMessage(`${file.name}: Choose a JPG, PNG, WEBP, MP4, MOV or WEBM file.`);
        continue;
      }
      if (file.size > MAX_FILE_SIZE) {
        setMessage(`${file.name}: Maximum file size is 50 MB.`);
        continue;
      }
      valid.push(makePreview(file));
    }
    if (!valid.length) return;

    setMedia((current) => {
      const combined = [...current, ...valid];
      const limited = combined.slice(0, MAX_CAROUSEL_ITEMS);
      combined.slice(MAX_CAROUSEL_ITEMS).forEach((item) => revokePreview(item.previewUrl));
      if (combined.length > MAX_CAROUSEL_ITEMS) setMessage("You can select up to 10 photos or videos.");
      const nextMode: PostMode = limited.length > 1 ? "carousel" : limited[0]?.file.type.startsWith("video/") ? "video" : "photo";
      setMode(nextMode);
      setMessage("");
      return limited;
    });
    stopCamera();
  }

  function capturePhoto() {
    const video = videoRef.current;
    if (!video || !cameraReady || video.videoWidth === 0) {
      setMessage("The camera is not ready yet. Please wait a moment.");
      return;
    }
    const canvas = document.createElement("canvas");
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const context = canvas.getContext("2d");
    if (!context) return;
    context.drawImage(video, 0, 0, canvas.width, canvas.height);
    canvas.toBlob((blob) => {
      if (!blob) return;
      const file = new File([blob], `bharatgram-${Date.now()}.jpg`, { type: "image/jpeg" });
      setMedia((current) => {
        const next = [...current, makePreview(file)].slice(0, MAX_CAROUSEL_ITEMS);
        setMode(next.length > 1 ? "carousel" : "photo");
        return next;
      });
      setMessage("");
    }, "image/jpeg", 0.92);
  }

  function removeMedia(index: number) {
    setMedia((current) => {
      const item = current[index];
      if (item) revokePreview(item.previewUrl);
      const next = current.filter((_, currentIndex) => currentIndex !== index);
      setMode(next.length > 1 ? "carousel" : next[0]?.file.type.startsWith("video/") ? "video" : "photo");
      return next;
    });
  }

  function chooseTab(tab: CreateTab) {
    if (tab === "story") {
      stopCamera();
      onSelectStory?.();
      return;
    }
    if (tab === "reel" || tab === "live") {
      onUnavailableMode?.(tab);
      return;
    }
    setActiveTab(tab);
    setMessage("");
  }

  async function publishPost() {
    if (!userId || publishing) return;
    if (!media.length) {
      setMessage("Capture a photo or choose media from your gallery first.");
      return;
    }
    setPublishing(true);
    setMessage("");
    const uploadPaths: string[] = [];
    let createdPostId = "";
    try {
      const uploadFolder = crypto.randomUUID();
      for (let index = 0; index < media.length; index++) {
        const item = media[index];
        const safeName = item.file.name.replace(/[^\w.-]+/g, "_");
        const storagePath = `${userId}/${uploadFolder}/${index}-${safeName}`;
        const { error } = await supabase.storage.from("posts").upload(storagePath, item.file, {
          contentType: item.file.type,
          upsert: false,
        });
        if (error) throw error;
        uploadPaths.push(storagePath);
      }

      const postType: PostMode = media.length > 1 ? "carousel" : media[0].file.type.startsWith("video/") ? "video" : "photo";
      const { data: post, error: postError } = await supabase
        .from("posts")
        .insert({ user_id: userId, post_type: postType, content: caption.trim() || null })
        .select("id")
        .single();
      if (postError) throw postError;
      createdPostId = post.id;

      const mediaRows = media.map((item, index) => ({
        post_id: createdPostId,
        media_type: item.file.type.startsWith("video/") ? "video" : "photo",
        storage_path: uploadPaths[index],
        position: index,
      }));
      const { error: mediaError } = await supabase.from("post_media").insert(mediaRows);
      if (mediaError) throw mediaError;

      stopCamera();
      await onPublished();
      onClose();
    } catch (error) {
      console.error("BharatGram post publishing error:", error);
      if (createdPostId) await supabase.from("posts").delete().eq("id", createdPostId);
      if (uploadPaths.length) await supabase.storage.from("posts").remove(uploadPaths);
      setMessage(error instanceof Error ? error.message : "Unable to publish your post. Please try again.");
    } finally {
      setPublishing(false);
    }
  }

  const selectedPreview = media[media.length - 1];

  return (
    <div className="fixed inset-0 z-[110] flex h-[100dvh] w-screen flex-col overflow-hidden bg-black text-white" role="dialog" aria-modal="true" aria-label="Create a post">
      <header className="z-20 flex h-14 shrink-0 items-center justify-between border-b border-white/15 bg-black px-4">
        <button type="button" onClick={onClose} disabled={publishing} aria-label="Close camera" className="flex h-10 w-10 items-center justify-center text-3xl text-white">×</button>
        <div className="text-center">
          <p className="text-sm font-bold">New post</p>
          <p className="text-[10px] text-white/55">BharatGram camera</p>
        </div>
        <button type="button" onClick={() => setCameraFacing((current) => current === "environment" ? "user" : "environment")} className="rounded-full px-3 py-2 text-xs font-semibold text-white/90" aria-label="Switch camera">↻ Flip</button>
      </header>

      <div className="relative flex min-h-0 flex-1 flex-col bg-[#090909]">
        <div className="relative flex min-h-0 flex-1 items-center justify-center overflow-hidden">
          {selectedPreview ? (
            selectedPreview.file.type.startsWith("video/") ? (
              <video key={selectedPreview.previewUrl} src={selectedPreview.previewUrl} controls playsInline className={`max-h-full max-w-full ${fitMode === "cover" ? "h-full w-full object-cover" : "object-contain"}`} />
            ) : (
              <img src={selectedPreview.previewUrl} alt="Selected post preview" className={`max-h-full max-w-full ${fitMode === "cover" ? "h-full w-full object-cover" : "object-contain"}`} />
            )
          ) : (
            <video ref={videoRef} autoPlay muted playsInline className="h-full w-full object-cover" />
          )}

          {!selectedPreview && !cameraReady && (
            <div className="absolute inset-0 flex items-center justify-center px-8 text-center">
              <div><div className="mb-3 text-5xl">📷</div><p className="text-sm font-semibold">Camera preview</p><p className="mt-2 text-xs text-white/60">Allow camera access or choose something from your gallery.</p></div>
            </div>
          )}

          <div className="absolute left-3 top-1/2 z-10 flex -translate-y-1/2 flex-col gap-3">
            {([
              ["text", "T", "Text"],
              ["editor", "✧", "Editor"],
              ["caption", "≡", "Caption"],
            ] as const).map(([tool, icon, label]) => (
              <button key={tool} type="button" onClick={() => setToolPanel((current) => current === tool ? null : tool)} className={`flex h-11 w-11 flex-col items-center justify-center rounded-2xl border text-[10px] font-semibold backdrop-blur-md ${toolPanel === tool ? "border-white bg-white text-black" : "border-white/25 bg-black/45 text-white"}`} aria-label={label}>
                <span className="text-lg leading-5">{icon}</span><span>{label}</span>
              </button>
            ))}
          </div>

          {toolPanel && (
            <div className="absolute bottom-4 left-16 right-4 z-20 rounded-2xl border border-white/15 bg-black/80 p-3 shadow-xl backdrop-blur-xl">
              <div className="mb-2 flex items-center justify-between"><p className="text-xs font-bold">{toolPanel === "text" ? "Text for your post" : toolPanel === "editor" ? "Preview editor" : "Write a caption"}</p><button type="button" onClick={() => setToolPanel(null)} className="text-lg">×</button></div>
              {toolPanel === "editor" ? (
                <div className="flex gap-2"><button type="button" onClick={() => setFitMode("cover")} className={`rounded-full px-4 py-2 text-xs font-bold ${fitMode === "cover" ? "bg-white text-black" : "bg-white/15"}`}>Fill</button><button type="button" onClick={() => setFitMode("contain")} className={`rounded-full px-4 py-2 text-xs font-bold ${fitMode === "contain" ? "bg-white text-black" : "bg-white/15"}`}>Fit</button></div>
              ) : (
                <textarea value={caption} onChange={(event) => setCaption(event.target.value)} rows={2} maxLength={5000} placeholder={toolPanel === "text" ? "Add text or a message to your post..." : "Write a caption..."} className="w-full resize-none rounded-xl border border-white/20 bg-white/10 px-3 py-2 text-sm text-white outline-none placeholder:text-white/45" />
              )}
            </div>
          )}
        </div>

        <div className="shrink-0 border-t border-white/10 bg-[#101010] px-4 pb-3 pt-3">
          {message && <p role="alert" className="mb-2 text-center text-xs text-red-300">{message}</p>}
          {cameraError && !selectedPreview && <p className="mb-2 text-center text-[11px] text-white/60">{cameraError}</p>}

          <div className="mb-3 flex items-center justify-between gap-3">
            <button type="button" onClick={() => fileInputRef.current?.click()} className="flex min-w-0 items-center gap-2 rounded-xl bg-white/10 px-3 py-2 text-left text-xs font-semibold text-white hover:bg-white/15">
              <span className="text-xl">▦</span><span><span className="block">Gallery</span><span className="block text-[10px] font-normal text-white/55">Recent photos & videos</span></span>
            </button>
            <input ref={fileInputRef} type="file" accept="image/jpeg,image/png,image/webp,video/mp4,video/quicktime,video/webm" multiple onChange={handleFiles} className="hidden" />
            <div className="flex min-w-0 flex-1 items-center justify-center gap-2 overflow-x-auto">
              {media.map((item, index) => (
                <button key={item.previewUrl} type="button" onClick={() => setExpandedPreview(false)} className="relative h-11 w-11 shrink-0 overflow-hidden rounded-lg border-2 border-white/70">
                  {item.file.type.startsWith("video/") ? <video src={item.previewUrl} className="h-full w-full object-cover" /> : <img src={item.previewUrl} alt="" className="h-full w-full object-cover" />}
                  <span className="absolute bottom-0 right-0 rounded-tl bg-black/75 px-1 text-[9px]">{index + 1}</span>
                  <span className="absolute right-0 top-0 flex h-4 w-4 items-center justify-center rounded-bl bg-black/80 text-[10px]" onClick={(event) => { event.stopPropagation(); removeMedia(index); }}>×</span>
                </button>
              ))}
            </div>
            <button type="button" onClick={selectedPreview ? () => setExpandedPreview((value) => !value) : capturePhoto} disabled={!selectedPreview && !cameraReady} aria-label={selectedPreview ? "Expand preview" : "Take photo"} className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full border-[5px] border-white bg-transparent disabled:opacity-40">
              <span className="h-10 w-10 rounded-full bg-white" />
            </button>
          </div>

          {expandedPreview && selectedPreview && <p className="mb-2 text-center text-[10px] text-white/60">Preview is selected. Tap the shutter to capture another photo when the camera is active, or use Gallery to add more.</p>}

          <div className="grid grid-cols-4 border-t border-white/10 pt-2">
            {([
              ["live", "LIVE", "●"],
              ["reel", "REEL", "▶"],
              ["story", "STORY", "◉"],
              ["post", "POST", "▣"],
            ] as const).map(([tab, label, icon]) => (
              <button key={tab} type="button" onClick={() => chooseTab(tab)} className={`flex flex-col items-center gap-1 rounded-xl py-2 text-[10px] font-black tracking-wide ${activeTab === tab ? "text-yellow-300" : "text-white/65"}`}>
                <span className="text-lg leading-5">{icon}</span>{label}
                {activeTab === tab && <span className="h-0.5 w-5 rounded-full bg-yellow-300" />}
              </button>
            ))}
          </div>

          <div className="mt-2 flex items-center justify-between gap-3">
            <p className="min-w-0 text-[10px] text-white/50">{media.length ? `${media.length} selected · up to 10 items` : "Capture or select media to continue"}</p>
            <button type="button" onClick={publishPost} disabled={publishing || media.length === 0} className="shrink-0 rounded-full bg-sky-500 px-6 py-2.5 text-sm font-bold text-white disabled:opacity-40">{publishing ? "Sharing..." : "Next"}</button>
          </div>
        </div>
      </div>
    </div>
  );
}

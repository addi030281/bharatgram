"use client";

import { useCallback, useEffect, useRef, useState, type ChangeEvent, type PointerEvent } from "react";
import { supabase } from "@/lib/supabase";

type CreateTab = "post" | "story" | "reel" | "live";
type SelectedMedia = { file: File; previewUrl: string };
type FilterName = "normal" | "warm" | "mono" | "vivid";
type RatioName = "original" | "square" | "portrait" | "landscape" | "vertical";

type PostComposerProps = {
  userId: string;
  onClose: () => void;
  onPublished: () => Promise<void>;
  onSelectStory?: () => void;
  onUnavailableMode?: (mode: "live") => void;
};

const MAX_FILE_SIZE = 50 * 1024 * 1024;
const MAX_ITEMS = 10;
const PHOTOS = ["image/jpeg", "image/png", "image/webp"];
const VIDEOS = ["video/mp4", "video/quicktime", "video/webm"];

const TUS_CHUNK_SIZE = 6 * 1024 * 1024;
const TUS_RETRY_DELAYS = [0, 3000, 5000, 10000, 20000];

function encodeTusMetadata(value: string) {
  return btoa(unescape(encodeURIComponent(value)));
}

async function uploadVideoResumable(file: File, objectPath: string, onProgress: (percentage: number) => void) {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const apiKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!supabaseUrl || !apiKey) throw new Error("Upload configuration is missing. Please refresh and try again.");
  const { data: { session }, error: sessionError } = await supabase.auth.getSession();
  if (sessionError || !session?.access_token) throw new Error("Your session has expired. Please sign in again.");

  const projectRef = new URL(supabaseUrl).hostname.split(".")[0];
  const endpoint = "https://" + projectRef + ".storage.supabase.co/storage/v1/upload/resumable";
  const authHeaders = { authorization: "Bearer " + session.access_token, apikey: apiKey, "Tus-Resumable": "1.0.0" };
  const storageKey = "bharatgram-upload:" + session.user.id + ":" + objectPath + ":" + file.size + ":" + file.lastModified;

  const readOffset = async (url: string) => {
    const response = await fetch(url, { method: "HEAD", headers: authHeaders });
    if (!response.ok) throw new Error("Upload resume check failed (HTTP " + response.status + ").");
    return Number(response.headers.get("Upload-Offset") || "0");
  };

  const createUpload = async () => {
    const metadata = [
      ["bucketName", "posts"], ["objectName", objectPath],
      ["contentType", file.type || "video/mp4"], ["cacheControl", "3600"],
    ].map(([key, value]) => key + " " + encodeTusMetadata(value)).join(",");
    const response = await fetch(endpoint, {
      method: "POST",
      headers: { ...authHeaders, "Upload-Length": String(file.size), "Upload-Metadata": metadata },
    });
    if (response.status !== 201) {
      const detail = await response.text().catch(() => "");
      throw new Error(detail || "Could not start video upload (HTTP " + response.status + ").");
    }
    const location = response.headers.get("Location");
    if (!location) throw new Error("Storage did not return an upload location. Please retry.");
    const url = new URL(location, endpoint).toString();
    window.localStorage.setItem(storageKey, url);
    return url;
  };

  let uploadUrl = window.localStorage.getItem(storageKey) || "";
  let offset = 0;
  if (uploadUrl) {
    try { offset = await readOffset(uploadUrl); }
    catch { window.localStorage.removeItem(storageKey); uploadUrl = ""; }
  }
  if (!uploadUrl) uploadUrl = await createUpload();
  onProgress(Math.min(100, Math.round((offset / file.size) * 100)));

  const sendChunk = (start: number, end: number) => new Promise<number>((resolve, reject) => {
    const request = new XMLHttpRequest();
    request.open("PATCH", uploadUrl);
    Object.entries(authHeaders).forEach(([key, value]) => request.setRequestHeader(key, value));
    request.setRequestHeader("Content-Type", "application/offset+octet-stream");
    request.setRequestHeader("Upload-Offset", String(start));
    request.upload.onprogress = (event) => {
      if (event.lengthComputable) onProgress(Math.min(99, Math.round(((start + event.loaded) / file.size) * 100)));
    };
    request.onload = () => {
      if (request.status >= 200 && request.status < 300) resolve(Number(request.getResponseHeader("Upload-Offset") || String(end)));
      else reject(new Error(request.responseText || "Video upload failed (HTTP " + request.status + ")."));
    };
    request.onerror = () => reject(new Error("Network connection interrupted during video upload."));
    request.ontimeout = () => reject(new Error("Video upload timed out. Please check your connection."));
    request.timeout = 120000;
    request.send(file.slice(start, end));
  });

  while (offset < file.size) {
    const end = Math.min(offset + TUS_CHUNK_SIZE, file.size);
    let lastError: unknown = null;
    let completed = false;
    for (const delay of TUS_RETRY_DELAYS) {
      if (delay) await new Promise((resolve) => window.setTimeout(resolve, delay));
      try { offset = await sendChunk(offset, end); completed = true; break; }
      catch (error) {
        lastError = error;
        try { offset = await readOffset(uploadUrl); if (offset >= file.size) { completed = true; break; } }
        catch { window.localStorage.removeItem(storageKey); uploadUrl = await createUpload(); offset = 0; }
      }
    }
    if (!completed) throw lastError instanceof Error ? lastError : new Error("Video upload could not be completed. Please retry.");
    onProgress(Math.min(100, Math.round((offset / file.size) * 100)));
  }
  window.localStorage.removeItem(storageKey);
  onProgress(100);
}


export default function PostComposer({ userId, onClose, onPublished, onSelectStory, onUnavailableMode }: PostComposerProps) {
  const [activeTab, setActiveTab] = useState<CreateTab>("post");
  const [multiSelect, setMultiSelect] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [flashMode, setFlashMode] = useState<"off" | "on" | "auto">("off");
  const touchStartX = useRef<number | null>(null);
  const [step, setStep] = useState<"camera" | "edit">("camera");
  const [reelStep, setReelStep] = useState<"capture" | "editor" | "details">("capture");
  const [media, setMedia] = useState<SelectedMedia[]>([]);
  const [caption, setCaption] = useState("");
  const [shareToFeed, setShareToFeed] = useState(true);
  const [coverFile, setCoverFile] = useState<File | null>(null);
  const [coverPreview, setCoverPreview] = useState("");
  const [audioFile, setAudioFile] = useState<File | null>(null);
  const [overlayFile, setOverlayFile] = useState<File | null>(null);
  const [overlayPreview, setOverlayPreview] = useState("");
  const [overlayText, setOverlayText] = useState("");
  const [filter, setFilter] = useState<FilterName>("normal");
  const [ratio, setRatio] = useState<RatioName>("original");
  const [fitMode, setFitMode] = useState<"cover" | "contain">("cover");
  const [cameraFacing, setCameraFacing] = useState<"environment" | "user">("environment");
  const [cameraReady, setCameraReady] = useState(false);
  const [recording, setRecording] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [message, setMessage] = useState("");
  const [cameraError, setCameraError] = useState("");
  const [editorTool, setEditorTool] = useState<"text" | "filters" | "ratio" | "editor" | null>(null);
  const cameraRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const pressTimerRef = useRef<number | null>(null);
  const longPressRef = useRef(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const overlayInputRef = useRef<HTMLInputElement>(null);
  const coverInputRef = useRef<HTMLInputElement>(null);
  const audioInputRef = useRef<HTMLInputElement>(null);
  const previewUrlsRef = useRef<string[]>([]);
  const uploadFolderRef = useRef(crypto.randomUUID());

  const stopCamera = useCallback(() => {
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
    setCameraReady(false);
  }, []);

  const startCamera = useCallback(async () => {
    if (!navigator.mediaDevices?.getUserMedia) {
      setCameraError("Camera access is not supported in this browser. You can still choose media from your gallery.");
      return;
    }
    stopCamera();
    setCameraError("");
    const video = { facingMode: { ideal: cameraFacing }, width: { ideal: 1920 }, height: { ideal: 1080 } };
    try {
      let stream: MediaStream;
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video, audio: true });
      } catch {
        stream = await navigator.mediaDevices.getUserMedia({ video, audio: false });
      }
      streamRef.current = stream;
      if (cameraRef.current) {
        cameraRef.current.srcObject = stream;
        await cameraRef.current.play().catch(() => undefined);
      }
      setCameraReady(true);
    } catch (error) {
      console.warn("Camera permission:", error);
      setCameraError("Allow camera access in your browser settings, or choose photos and videos from your gallery.");
    }
  }, [cameraFacing, stopCamera]);

  useEffect(() => {
    if (step === "camera" && activeTab !== "reel") void startCamera();
    else stopCamera();
  }, [step, media.length, activeTab, startCamera, stopCamera]);

  useEffect(() => {
    if (cameraRef.current && streamRef.current) {
      cameraRef.current.srcObject = streamRef.current;
      void cameraRef.current.play().catch(() => undefined);
    }
  }, [cameraReady]);

  useEffect(() => () => {
    if (pressTimerRef.current !== null) window.clearTimeout(pressTimerRef.current);
    if (recorderRef.current?.state === "recording") recorderRef.current.stop();
    streamRef.current?.getTracks().forEach((track) => track.stop());
    previewUrlsRef.current.forEach((url) => URL.revokeObjectURL(url));
  }, []);

  function makePreview(file: File): SelectedMedia {
    const previewUrl = URL.createObjectURL(file);
    previewUrlsRef.current.push(previewUrl);
    return { file, previewUrl };
  }

  function revokePreview(url: string) {
    URL.revokeObjectURL(url);
    previewUrlsRef.current = previewUrlsRef.current.filter((item) => item !== url);
  }

  function addMedia(files: File[]) {
    if (!files.length) return;
    const valid: SelectedMedia[] = [];
    for (const file of files) {
      const isPhoto = PHOTOS.includes(file.type);
      const isVideo = VIDEOS.includes(file.type);
      if (!isPhoto && !isVideo) {
        setMessage(file.name + ": choose a JPG, PNG, WEBP, MP4, MOV or WEBM file.");
        continue;
      }
      if (activeTab === "reel" && !isVideo) {
        setMessage("A Reel must be a video. Please select a video clip.");
        continue;
      }
      if (file.size > MAX_FILE_SIZE) {
        setMessage(file.name + ": maximum file size is 50 MB.");
        continue;
      }
      valid.push(makePreview(file));
    }
    if (!valid.length) return;
    if (activeTab === "reel") {
      if (coverPreview) revokePreview(coverPreview);
      setCoverFile(null);
      setCoverPreview("");
    }
    setMedia((current) => {
      const next = activeTab === "reel" ? valid.slice(0, 1) : [...current, ...valid].slice(0, MAX_ITEMS);
      if (activeTab !== "reel" && current.length + valid.length > MAX_ITEMS) setMessage("You can select up to 10 items.");
      return next;
    });
    setMessage("");
  }

  function handleGallery(event: ChangeEvent<HTMLInputElement>) {
    addMedia(Array.from(event.target.files || []));
    event.target.value = "";
  }

  function cycleFlash() {
    const next = flashMode === "off" ? "on" : flashMode === "on" ? "auto" : "off";
    setFlashMode(next);
    const track = streamRef.current?.getVideoTracks()[0];
    if (track) {
      const constraints = { advanced: [{ torch: next === "on" }] } as unknown as MediaTrackConstraints;
      void track.applyConstraints(constraints).catch(() => {
        setMessage("Flash control is not supported by this camera. Use your phone camera's flash if available.");
      });
    }
  }

  function handleModeSwipe(endX: number) {
    if (touchStartX.current === null) return;
    const delta = endX - touchStartX.current;
    touchStartX.current = null;
    if (Math.abs(delta) < 55) return;
    const modes: CreateTab[] = ["post", "story", "reel", "live"];
    const current = modes.indexOf(activeTab);
    const next = modes[Math.max(0, Math.min(modes.length - 1, current + (delta < 0 ? 1 : -1)))];
    if (next !== activeTab) chooseTab(next);
  }

  function capturePhoto() {
    const camera = cameraRef.current;
    if (!camera || !cameraReady || camera.videoWidth === 0) {
      setMessage("The camera is starting. Please wait a moment and try again.");
      return;
    }
    if (activeTab === "reel") {
      setMessage("For a Reel, press and hold the shutter to record a video.");
      return;
    }
    const canvas = document.createElement("canvas");
    canvas.width = camera.videoWidth;
    canvas.height = camera.videoHeight;
    const context = canvas.getContext("2d");
    if (!context) return;
    context.drawImage(camera, 0, 0, canvas.width, canvas.height);
    canvas.toBlob((blob) => {
      if (!blob) return;
      const file = new File([blob], "bharatgram-" + Date.now() + ".jpg", { type: "image/jpeg" });
      setMedia((current) => [...current, makePreview(file)].slice(0, MAX_ITEMS));
      setMessage("");
    }, "image/jpeg", 0.94);
  }

  function beginRecording() {
    const stream = streamRef.current;
    if (!stream || typeof MediaRecorder === "undefined") {
      setMessage("Video recording is not supported by this browser. Choose a video from your gallery instead.");
      return;
    }
    try {
      const mimeType = ["video/mp4;codecs=h264,aac", "video/webm;codecs=vp8,opus", "video/webm"].find((type) => MediaRecorder.isTypeSupported(type));
      const recorder = mimeType ? new MediaRecorder(stream, { mimeType }) : new MediaRecorder(stream);
      chunksRef.current = [];
      recorder.ondataavailable = (event) => { if (event.data.size) chunksRef.current.push(event.data); };
      recorder.onstop = () => {
        const type = recorder.mimeType || "video/webm";
        const extension = type.includes("mp4") ? "mp4" : "webm";
        const blob = new Blob(chunksRef.current, { type });
        if (blob.size > 0) {
          const file = new File([blob], "bharatgram-reel-" + Date.now() + "." + extension, { type });
          setMedia((current) => activeTab === "reel" ? [makePreview(file)] : [...current, makePreview(file)].slice(0, MAX_ITEMS));
        }
        chunksRef.current = [];
        setRecording(false);
      };
      recorderRef.current = recorder;
      recorder.start(250);
      setRecording(true);
      setMessage("Recording… release the shutter to finish.");
    } catch (error) {
      console.error("Video recording failed:", error);
      setMessage("Could not start video recording. Please try your gallery instead.");
    }
  }

  function handleShutterDown(event: PointerEvent<HTMLButtonElement>) {
    event.preventDefault();
    longPressRef.current = false;
    pressTimerRef.current = window.setTimeout(() => {
      longPressRef.current = true;
      beginRecording();
    }, 260);
  }

  function handleShutterUp(event: PointerEvent<HTMLButtonElement>) {
    event.preventDefault();
    if (pressTimerRef.current !== null) {
      window.clearTimeout(pressTimerRef.current);
      pressTimerRef.current = null;
    }
    if (longPressRef.current) {
      if (recorderRef.current?.state === "recording") recorderRef.current.stop();
    } else {
      capturePhoto();
    }
  }

  function handleCoverChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0] || null;
    event.target.value = "";
    if (!file) return;
    if (!PHOTOS.includes(file.type)) {
      setMessage("Choose a JPG, PNG or WEBP cover image.");
      return;
    }
    if (file.size > MAX_FILE_SIZE) {
      setMessage("Cover images must be 50 MB or smaller.");
      return;
    }
    if (coverPreview) revokePreview(coverPreview);
    const preview = URL.createObjectURL(file);
    previewUrlsRef.current.push(preview);
    setCoverFile(file);
    setCoverPreview(preview);
    setMessage("");
  }

  function removeMedia(index: number) {
    setMedia((current) => {
      const item = current[index];
      if (item) revokePreview(item.previewUrl);
      return current.filter((_, i) => i !== index);
    });
  }

  function chooseTab(tab: CreateTab) {
    if (tab === "story") {
      stopCamera();
      onSelectStory?.();
      return;
    }
    if (tab === "live") {
      onUnavailableMode?.("live");
      return;
    }
    if (tab === "reel") {
      if (coverPreview) revokePreview(coverPreview);
      setCoverFile(null);
      setCoverPreview("");
      setShareToFeed(true);
      setRatio("vertical");
      setReelStep("capture");
      setActiveTab("reel");
      setMedia((current) => {
        current.forEach((item) => revokePreview(item.previewUrl));
        return [];
      });
      setMessage("");
      return;
    }
    setActiveTab("post");
    setMessage("");
  }

  async function publish() {
    if (!userId || publishing) return;
    if (!media.length) {
      setMessage(activeTab === "reel" ? "Record or select a video for your Reel." : "Take a photo or select media from your gallery.");
      return;
    }
    if (activeTab === "reel" && (media.length !== 1 || !media[0].file.type.startsWith("video/"))) {
      setMessage("Please select one video for your Reel.");
      return;
    }
    setPublishing(true);
    setUploadProgress(0);
    setMessage("");
    const uploaded: string[] = [];
    let audioPath: string | null = null;
    let overlayPath: string | null = null;
    let coverPath: string | null = null;
    let postId = "";
    try {
      const folder = uploadFolderRef.current;
      for (let index = 0; index < media.length; index += 1) {
        const item = media[index];
        const safeName = item.file.name.replace(/[^a-zA-Z0-9._-]+/g, "_");
        const path = userId + "/" + folder + "/" + index + "-" + safeName;
        if (item.file.type.startsWith("video/") && item.file.size > 6 * 1024 * 1024) {
          await uploadVideoResumable(item.file, path, setUploadProgress);
        } else {
          const { error } = await supabase.storage.from("posts").upload(path, item.file, { contentType: item.file.type, upsert: false });
          if (error) throw error;
        }
        uploaded.push(path);
      }
      if (audioFile) {
        audioPath = userId + "/" + folder + "/audio-" + audioFile.name.replace(/[^a-zA-Z0-9._-]+/g, "_");
        const { error } = await supabase.storage.from("posts").upload(audioPath, audioFile, { contentType: audioFile.type, upsert: false });
        if (error) throw error;
        uploaded.push(audioPath);
      }
      if (overlayFile) {
        overlayPath = userId + "/" + folder + "/overlay-" + overlayFile.name.replace(/[^a-zA-Z0-9._-]+/g, "_");
        const { error } = await supabase.storage.from("posts").upload(overlayPath, overlayFile, { contentType: overlayFile.type, upsert: false });
        if (error) throw error;
        uploaded.push(overlayPath);
      }
      if (activeTab === "reel" && coverFile) {
        coverPath = userId + "/" + folder + "/cover-" + coverFile.name.replace(/[^a-zA-Z0-9._-]+/g, "_");
        const { error: coverError } = await supabase.storage.from("posts").upload(coverPath, coverFile, { contentType: coverFile.type, upsert: false });
        if (coverError) throw coverError;
        uploaded.push(coverPath);
      }
      const postType = activeTab === "reel" ? "reel" : media.length > 1 ? "carousel" : media[0].file.type.startsWith("video/") ? "video" : "photo";
      const { data: post, error: postError } = await supabase.from("posts").insert({
        user_id: userId,
        post_type: postType,
        content: caption.trim() || null,
        audio_storage_path: audioPath,
        overlay_storage_path: overlayPath,
        editor_settings: { filter, ratio, fitMode, overlayText, shareToFeed: activeTab === "reel" ? shareToFeed : true, coverStoragePath: coverPath },
      }).select("id").single();
      if (postError) throw postError;
      postId = post.id;
      const mediaRows = media.map((item, index) => ({
        post_id: postId,
        media_type: item.file.type.startsWith("video/") ? "video" : "photo",
        storage_path: uploaded[index],
        position: index,
      }));
      const { error: mediaError } = await supabase.from("post_media").insert(mediaRows);
      if (mediaError) throw mediaError;
      stopCamera();
      await onPublished();
      onClose();
    } catch (error) {
      console.error("BharatGram publishing error:", error);
      if (postId) await supabase.from("posts").delete().eq("id", postId);
      if (uploaded.length) await supabase.storage.from("posts").remove(uploaded);
      setMessage(error instanceof Error ? error.message : "Unable to publish. Please try again.");
    } finally {
      setPublishing(false);
    }
  }

  const currentMedia = media[media.length - 1];
  const filterStyle = filter === "warm" ? "sepia(.22) saturate(1.2)" : filter === "mono" ? "grayscale(1)" : filter === "vivid" ? "saturate(1.65) contrast(1.08)" : "none";
  const ratioClass = ratio === "vertical" ? "aspect-[9/16]" : ratio === "square" ? "aspect-square" : ratio === "portrait" ? "aspect-[4/5]" : ratio === "landscape" ? "aspect-[1.91/1]" : "max-h-full";
  const galleryAccept = activeTab === "reel" ? "video/mp4,video/quicktime,video/webm" : "image/jpeg,image/png,image/webp,video/mp4,video/quicktime,video/webm";

  return (
    <div onTouchStart={(event) => { touchStartX.current = event.touches[0]?.clientX ?? null; }} onTouchEnd={(event) => handleModeSwipe(event.changedTouches[0]?.clientX ?? 0)} className="fixed inset-0 z-[110] h-[100dvh] w-screen overflow-hidden bg-black text-white" role="dialog" aria-modal="true" aria-label="Create">
      {activeTab === "reel" ? (
        <div className="fixed inset-0 z-[111] flex h-[100dvh] w-screen flex-col overflow-hidden bg-black text-white" role="region" aria-label="Create a Reel">
          {reelStep === "capture" ? (
            <>
              <header className="flex h-16 shrink-0 items-center justify-between border-b border-white/10 px-4 pt-[max(env(safe-area-inset-top),12px)]">
                <button type="button" onClick={onClose} disabled={publishing} aria-label="Close Reel creator" className="flex min-h-12 min-w-12 items-center justify-center rounded-full text-3xl" >×</button>
                <span className="text-sm font-bold">New reel</span>
                <span className="min-w-12 text-right text-xs text-white/60">9:16</span>
              </header>
              <div className="flex min-h-0 flex-1 items-center justify-center overflow-y-auto px-4 py-3">
                <div className="relative flex aspect-[9/16] max-h-full w-full max-w-[min(100%,420px)] items-center justify-center overflow-hidden rounded-xl bg-[#171717]">
                  {currentMedia ? (
                    <video key={currentMedia.previewUrl} src={currentMedia.previewUrl} controls playsInline preload="metadata" className="h-full w-full object-contain" />
                  ) : (
                    <div className="flex flex-col items-center px-8 text-center">
                      <div className="mb-5 flex h-20 w-20 items-center justify-center rounded-3xl border border-white/20 bg-white/5 text-4xl">▣</div>
                      <p className="text-lg font-bold">Create your Reel</p>
                      <p className="mt-2 max-w-[250px] text-sm leading-6 text-white/60">Choose a vertical video from your phone gallery to get started.</p>
                      <button type="button" onClick={() => fileInputRef.current?.click()} className="mt-6 min-h-12 rounded-full bg-white px-6 text-sm font-bold text-black">Select video</button>
                    </div>
                  )}
                  {currentMedia && <div className="pointer-events-none absolute left-3 right-3 top-3 h-1 overflow-hidden rounded-full bg-white/25"><div className="h-full w-full rounded-full bg-white" /></div>}
                </div>
              </div>
              <input ref={fileInputRef} type="file" accept="video/mp4,video/quicktime,video/webm" onChange={handleGallery} className="hidden" />
              {message && <p role="alert" className="mx-4 mb-2 rounded-xl bg-red-950/80 px-3 py-2 text-center text-xs text-red-100">{message}</p>}
              <footer className="flex shrink-0 items-center justify-between gap-3 border-t border-white/10 bg-black px-4 pb-[max(env(safe-area-inset-bottom),16px)] pt-3">
                <button type="button" onClick={() => fileInputRef.current?.click()} aria-label="Choose video from gallery" className="flex min-h-12 min-w-12 items-center justify-center gap-2 rounded-xl bg-white/10 px-4 text-sm font-semibold">▧ <span>Gallery</span></button>
                <span className="min-w-0 flex-1 text-center text-[11px] text-white/55">{currentMedia ? currentMedia.file.name : "Select one video · up to 50 MB"}</span>
                <button type="button" onClick={() => { if (currentMedia) setReelStep("editor"); else fileInputRef.current?.click(); }} disabled={publishing} className="min-h-12 min-w-24 rounded-full bg-white px-6 text-sm font-bold text-black disabled:opacity-40">Next <span aria-hidden="true">›</span></button>
              </footer>
            </>
          ) : reelStep === "editor" ? (
            <>
              <header className="flex h-14 shrink-0 items-center justify-between border-b border-white/10 px-3 pt-[max(env(safe-area-inset-top),8px)]">
                <button type="button" onClick={() => setReelStep("capture")} aria-label="Back to gallery" className="flex min-h-12 min-w-12 items-center justify-center text-2xl">‹</button>
                <span className="text-sm font-bold">Edit reel</span>
                <button type="button" onClick={() => setReelStep("details")} className="min-h-12 min-w-16 rounded-full bg-white px-4 text-sm font-bold text-black">Next ›</button>
              </header>
              <div className="flex min-h-0 flex-1 flex-col items-center justify-center gap-4 overflow-y-auto px-4 py-4">
                <div className="relative flex aspect-[9/16] max-h-[min(66dvh,680px)] w-full max-w-[min(100%,380px)] items-center justify-center overflow-hidden rounded-xl bg-[#171717]">
                  {currentMedia && <video key={currentMedia.previewUrl} src={currentMedia.previewUrl} controls playsInline preload="metadata" className="h-full w-full object-contain" />}
                </div>
                <p className="max-w-sm text-center text-xs text-white/55">Preview your Reel before sharing. Advanced timeline editing, effects and transitions are not part of this release yet.</p>
                <div className="flex w-full max-w-sm items-center justify-center gap-2">
                  <button type="button" onClick={() => fileInputRef.current?.click()} className="min-h-12 rounded-full bg-white/10 px-4 text-sm font-semibold">Change video</button>
                  <input ref={fileInputRef} type="file" accept="video/mp4,video/quicktime,video/webm" onChange={handleGallery} className="hidden" />
                  <button type="button" onClick={() => setReelStep("details")} className="min-h-12 rounded-full bg-white px-6 text-sm font-bold text-black">Next</button>
                </div>
              </div>
              {message && <p role="alert" className="mx-4 mb-2 rounded-xl bg-red-950/80 px-3 py-2 text-center text-xs text-red-100">{message}</p>}
              <div className="shrink-0 pb-[max(env(safe-area-inset-bottom),12px)]" />
            </>
          ) : (
            <>
              <header className="flex h-14 shrink-0 items-center justify-between border-b border-white/10 px-3 pt-[max(env(safe-area-inset-top),8px)]">
                <button type="button" onClick={() => setReelStep("editor")} aria-label="Back to editor" className="flex min-h-12 min-w-12 items-center justify-center text-2xl">‹</button>
                <span className="text-sm font-bold">New reel</span>
                <span className="min-w-12" />
              </header>
              <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 py-4">
                <div className="mx-auto flex w-full max-w-lg flex-col gap-4">
                  <section className="flex items-center gap-4 rounded-2xl border border-white/10 bg-white/[0.04] p-3">
                    <div className="relative h-28 w-20 shrink-0 overflow-hidden rounded-lg bg-white/10">
                      {coverPreview ? <img src={coverPreview} alt="Selected Reel cover" className="h-full w-full object-cover" /> : currentMedia && <video src={currentMedia.previewUrl} muted playsInline className="h-full w-full object-cover" />}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-bold">Cover</p>
                      <p className="mt-1 text-xs leading-5 text-white/60">Choose a cover image for your profile and Reel preview.</p>
                      <input ref={coverInputRef} type="file" accept="image/jpeg,image/png,image/webp" onChange={handleCoverChange} className="hidden" />
                      <button type="button" onClick={() => coverInputRef.current?.click()} className="mt-3 min-h-12 rounded-full bg-white/10 px-4 text-xs font-bold">{coverPreview ? "Change cover" : "Edit cover"}</button>
                    </div>
                  </section>
                  <label className="block">
                    <span className="mb-2 block text-sm font-bold">Caption</span>
                    <textarea value={caption} onChange={(event) => setCaption(event.target.value)} rows={4} maxLength={5000} placeholder="Write a caption…" className="w-full resize-y rounded-xl border border-white/15 bg-white/[0.06] px-4 py-3 text-sm text-white outline-none placeholder:text-white/40 focus:border-white/50" />
                    <span className="mt-1 block text-right text-[11px] text-white/45">{caption.length}/5000</span>
                  </label>
                  <label className="flex min-h-14 items-center justify-between gap-3 border-y border-white/10 py-3">
                    <span className="min-w-0 flex-1 text-sm font-semibold">Also share to Home Feed</span>
                    <input type="checkbox" checked={shareToFeed} onChange={(event) => setShareToFeed(event.target.checked)} className="h-6 w-6 shrink-0 accent-green-500" />
                  </label>
                  {publishing && media[0]?.file.type.startsWith("video/") && media[0].file.size > 6 * 1024 * 1024 && (
                    <div className="rounded-xl border border-white/15 bg-white/5 p-3" role="status" aria-live="polite">
                      <div className="mb-2 flex items-center justify-between text-xs font-semibold text-white/80"><span>Uploading Reel…</span><span>{uploadProgress}%</span></div>
                      <div className="h-2 overflow-hidden rounded-full bg-white/15"><div className="h-full rounded-full bg-sky-400 transition-[width]" style={{ width: uploadProgress + "%" }} /></div>
                    </div>
                  )}
                  {message && <p role="alert" className="rounded-xl bg-red-950/80 px-3 py-2 text-xs text-red-100">{message}</p>}
                </div>
              </div>
              <footer className="flex shrink-0 items-center gap-3 border-t border-white/10 bg-black px-4 pb-[max(env(safe-area-inset-bottom),16px)] pt-3">
                <span className="min-w-0 flex-1 truncate text-[11px] text-white/50">{media[0]?.file.name || "Your Reel is ready to share"}</span>
                <button type="button" onClick={() => void publish()} disabled={publishing || !media.length} className="min-h-12 min-w-32 rounded-full bg-white px-7 text-sm font-bold text-black disabled:opacity-40">{publishing ? "Sharing…" : "Share"}</button>
              </footer>
            </>
          )}
        </div>
      ) : (
        <>
      {step === "camera" ? (
        <div className="relative flex h-full w-full flex-col bg-black">
          <div className="relative min-h-0 flex-1 overflow-hidden bg-black">
            <video ref={cameraRef} autoPlay muted playsInline className={"absolute inset-0 h-full w-full object-cover " + (currentMedia ? "opacity-0" : "opacity-100")} />
            {currentMedia && (currentMedia.file.type.startsWith("video/") ? <video src={currentMedia.previewUrl} controls playsInline className="absolute inset-0 h-full w-full object-contain bg-black" /> : <img src={currentMedia.previewUrl} alt="Selected media preview" className={"absolute inset-0 h-full w-full " + (fitMode === "cover" ? "object-cover" : "object-contain")} />)}
            <div className="absolute left-4 right-4 top-[max(env(safe-area-inset-top),14px)] z-20 flex items-center justify-between">
              <button type="button" onClick={onClose} disabled={publishing || recording} aria-label="Close" className="flex h-11 w-11 items-center justify-center rounded-full bg-black/45 text-3xl backdrop-blur">×</button>
              <div className="flex items-center gap-2">
                <button type="button" onClick={cycleFlash} aria-label={"Flash " + flashMode} className="rounded-full bg-black/45 px-3 py-2 text-xs font-bold backdrop-blur">⚡ {flashMode.toUpperCase()}</button>
                <button type="button" onClick={() => setSettingsOpen((value) => !value)} aria-label="Creator settings" className="flex h-11 w-11 items-center justify-center rounded-full bg-black/45 text-xl backdrop-blur">⚙</button>
              </div>
            </div>
            {settingsOpen && <div className="absolute right-4 top-[max(calc(env(safe-area-inset-top)+62px),76px)] z-30 w-56 rounded-2xl border border-white/15 bg-black/85 p-4 shadow-2xl backdrop-blur-xl"><p className="mb-3 text-xs font-bold uppercase tracking-wider text-white/70">Camera settings</p><p className="text-xs leading-5 text-white/75">Camera and microphone permissions are controlled by your phone browser. Flash availability depends on the device.</p><button type="button" onClick={() => setSettingsOpen(false)} className="mt-3 w-full rounded-lg bg-white/15 py-2 text-xs font-bold">Done</button></div>}
            {currentMedia && <div className="absolute bottom-4 left-4 z-20 flex gap-1 rounded-full bg-black/55 p-1 backdrop-blur">{(["original", "vertical", "square", "portrait", "landscape"] as RatioName[]).map((value) => <button key={value} type="button" onClick={() => setRatio(value)} className={"rounded-full px-2 py-1 text-[10px] font-bold " + (ratio === value ? "bg-white text-black" : "text-white")}>{value === "original" ? "Original" : value === "vertical" ? "9:16" : value === "square" ? "1:1" : value === "portrait" ? "4:5" : "16:9"}</button>)}</div>}
            {!cameraReady && (
              <div className="absolute inset-0 flex items-center justify-center px-8 text-center">
                <div><div className="mb-3 text-5xl">◉</div><p className="text-sm font-semibold">Opening camera…</p><p className="mt-2 text-xs text-white/60">{cameraError || "Allow camera access when your browser asks."}</p></div>
              </div>
            )}
            {recording && <div className="absolute left-1/2 top-20 -translate-x-1/2 rounded-full bg-red-600/90 px-4 py-2 text-xs font-bold">● REC</div>}
            {message && <p role="status" className="absolute bottom-4 left-4 right-4 rounded-xl bg-black/65 p-3 text-center text-xs text-white">{message}</p>}
          </div>

          <div className="shrink-0 bg-black px-5 pb-[max(env(safe-area-inset-bottom),14px)] pt-3">
            <div className="mb-2 flex items-center justify-center gap-8">
              <button type="button" onClick={() => fileInputRef.current?.click()} className="flex h-14 w-14 items-center justify-center overflow-hidden rounded-xl border border-white/40 bg-white/10 text-2xl" aria-label="Open gallery">
                {media[0] ? (media[0].file.type.startsWith("video/") ? <video src={media[0].previewUrl} className="h-full w-full object-cover" /> : <img src={media[0].previewUrl} alt="" className="h-full w-full object-cover" />) : "▧"}
              </button>
              <input ref={fileInputRef} type="file" accept={galleryAccept} multiple={activeTab !== "reel" && multiSelect} onChange={handleGallery} className="hidden" />
              <button
                type="button"
                onPointerDown={handleShutterDown}
                onPointerUp={handleShutterUp}
                onPointerLeave={() => {
                  if (pressTimerRef.current !== null) {
                    window.clearTimeout(pressTimerRef.current);
                    pressTimerRef.current = null;
                  }
                  if (recorderRef.current?.state === "recording") recorderRef.current.stop();
                }}
                onPointerCancel={() => {
                  if (pressTimerRef.current !== null) {
                    window.clearTimeout(pressTimerRef.current);
                    pressTimerRef.current = null;
                  }
                  if (recorderRef.current?.state === "recording") recorderRef.current.stop();
                }}
                disabled={!cameraReady || publishing}
                aria-label="Tap to take a photo or hold to record a video"
                className="flex h-[76px] w-[76px] touch-none items-center justify-center rounded-full border-[5px] border-white bg-transparent disabled:opacity-40"
              >
                <span className={recording ? "h-8 w-8 rounded-md bg-red-500" : "h-[58px] w-[58px] rounded-full bg-white"} />
              </button>
              <button type="button" onClick={() => setCameraFacing((value) => value === "environment" ? "user" : "environment")} aria-label="Flip camera" className="flex h-14 w-14 items-center justify-center rounded-full bg-white/10 text-2xl">↻</button>
            </div>
            {media.length > 0 && <div className="mb-2 flex justify-center gap-1 overflow-x-auto">{media.map((item, index) => <button key={item.previewUrl} type="button" onClick={() => removeMedia(index)} aria-label={"Remove selected item " + (index + 1)} className="relative h-10 w-10 shrink-0 overflow-hidden rounded-md border border-white/60">{item.file.type.startsWith("video/") ? <video src={item.previewUrl} className="h-full w-full object-cover" /> : <img src={item.previewUrl} alt="" className="h-full w-full object-cover" />}<span className="absolute left-1 top-1 rounded-full bg-sky-500 px-1.5 text-[9px] font-black text-white">{index + 1}</span><span className="absolute right-0 top-0 bg-black/70 px-1 text-[8px]">×</span></button>)}</div>}
            <div className="mb-3 flex items-center justify-between gap-3">
              <button type="button" onClick={() => fileInputRef.current?.click()} className="rounded-full bg-white/10 px-3 py-2 text-[10px] font-bold text-white/85">▤ Recents</button>
              <div className="flex items-center gap-2">
                <button type="button" onClick={() => setMultiSelect((value) => !value)} aria-pressed={multiSelect} className={"rounded-full px-3 py-2 text-[10px] font-bold " + (multiSelect ? "bg-white text-black" : "bg-white/10 text-white/85")}>▦ Select multiple</button>
                <button type="button" onClick={() => { stopCamera(); setCameraError(""); setMedia([]); void startCamera(); }} className="rounded-full bg-white/10 px-3 py-2 text-[10px] font-bold text-white/85">◎ Camera</button>
              </div>
            </div>
            <div className="mb-3 flex items-center justify-center gap-7 overflow-x-auto">
              {(["post", "story", "reel", "live"] as CreateTab[]).map((tab) => (
                <button key={tab} type="button" onClick={() => chooseTab(tab)} aria-pressed={activeTab === tab} className={"shrink-0 text-[11px] font-extrabold tracking-[.12em] transition " + (activeTab === tab ? "scale-110 text-yellow-300" : "text-white/65")}>
                  {tab.toUpperCase()}
                </button>
              ))}
            </div>
            <div className="flex min-h-10 items-center justify-between">
              <p className="text-[10px] text-white/55">{recording ? "Release to stop recording" : activeTab === "reel" ? "Hold shutter to record a Reel" : "Tap shutter for photo · hold for video"}</p>
              {media.length > 0 && <button type="button" onClick={() => { stopCamera(); setStep("edit"); }} className="rounded-full bg-white px-6 py-2.5 text-sm font-bold text-black">Next</button>}
            </div>
          </div>
        </div>
      ) : (
        <div className="flex h-full flex-col bg-[#080808]">
          <header className="flex h-14 shrink-0 items-center justify-between border-b border-white/10 px-4">
            <button type="button" onClick={() => setStep("camera")} className="text-sm font-semibold">‹ Back</button>
            <p className="text-sm font-bold">Edit {activeTab === "reel" ? "Reel" : "post"}</p>
            <button type="button" onClick={() => void publish()} disabled={publishing} className="text-sm font-bold text-sky-400">{publishing ? "Sharing…" : "Share"}</button>
          </header>
          <div className="min-h-0 flex-1 overflow-y-auto p-4">
            <div className="mx-auto flex w-full max-w-md flex-col gap-4">
              <div className={"relative mx-auto flex w-full max-w-sm items-center justify-center overflow-hidden rounded-xl bg-black " + ratioClass} style={{ filter: filterStyle, maxHeight: "52vh" }}>
                {currentMedia?.file.type.startsWith("video/") ? <video src={currentMedia.previewUrl} controls playsInline className="max-h-[52vh] w-full object-contain" /> : currentMedia ? <img src={currentMedia.previewUrl} alt="Edited media preview" className={"max-h-[52vh] w-full " + (fitMode === "cover" ? "object-cover" : "object-contain")} /> : null}
                {overlayPreview && <img src={overlayPreview} alt="Image overlay" className="pointer-events-none absolute inset-1/4 h-1/2 w-1/2 object-contain drop-shadow-lg" />}
                {overlayText && <span className="pointer-events-none absolute bottom-8 left-3 right-3 text-center text-2xl font-black text-white drop-shadow-[0_2px_5px_rgba(0,0,0,.9)]">{overlayText}</span>}
              </div>
              {media.length > 1 && <div className="flex gap-2 overflow-x-auto">{media.map((item, index) => <button key={item.previewUrl} type="button" onClick={() => setMedia((current) => [...current.slice(0, index), ...current.slice(index + 1), current[index]])} className="h-14 w-14 shrink-0 overflow-hidden rounded-lg border border-white/30">{item.file.type.startsWith("video/") ? <video src={item.previewUrl} className="h-full w-full object-cover" /> : <img src={item.previewUrl} alt="" className="h-full w-full object-cover" />}</button>)}</div>}
              <div className="grid grid-cols-4 gap-2">
                {(["text", "filters", "ratio", "editor"] as const).map((tool) => <button key={tool} type="button" onClick={() => setEditorTool((current) => current === tool ? null : tool)} className={"rounded-xl px-2 py-3 text-xs font-bold capitalize " + (editorTool === tool ? "bg-white text-black" : "bg-white/10 text-white")}>{tool}</button>)}
                <button type="button" onClick={() => fileInputRef.current?.click()} className="rounded-xl bg-white/10 px-2 py-3 text-xs font-bold">Add media</button>
                <button type="button" onClick={() => audioInputRef.current?.click()} className="rounded-xl bg-white/10 px-2 py-3 text-xs font-bold">Audio</button>
                <button type="button" onClick={() => overlayInputRef.current?.click()} className="rounded-xl bg-white/10 px-2 py-3 text-xs font-bold">Overlay image</button>
                <input ref={audioInputRef} type="file" accept="audio/*" className="hidden" onChange={(event) => { const file = event.target.files?.[0] || null; if (file && file.size <= MAX_FILE_SIZE) setAudioFile(file); else if (file) setMessage("Audio files must be 50 MB or smaller."); event.target.value = ""; }} />
                <input ref={overlayInputRef} type="file" accept="image/jpeg,image/png,image/webp" className="hidden" onChange={(event) => { const file = event.target.files?.[0] || null; if (file) { if (overlayPreview) revokePreview(overlayPreview); const url = URL.createObjectURL(file); previewUrlsRef.current.push(url); setOverlayPreview(url); setOverlayFile(file); } event.target.value = ""; }} />
              </div>
              {(audioFile || overlayFile) && <div className="flex flex-wrap gap-2 text-[11px] text-white/65">{audioFile && <span className="rounded-full bg-white/10 px-3 py-1">♫ {audioFile.name}</span>}{overlayFile && <span className="rounded-full bg-white/10 px-3 py-1">▧ {overlayFile.name}</span>}</div>}
              {editorTool === "text" && <input value={overlayText} onChange={(event) => setOverlayText(event.target.value)} placeholder="Add text over your photo or video" className="w-full rounded-xl border border-white/20 bg-white/10 px-3 py-3 text-sm text-white outline-none" />}
              {editorTool === "filters" && <div className="flex flex-wrap gap-2">{(["normal", "warm", "mono", "vivid"] as FilterName[]).map((value) => <button key={value} type="button" onClick={() => setFilter(value)} className={"rounded-full px-4 py-2 text-xs font-semibold capitalize " + (filter === value ? "bg-white text-black" : "bg-white/10")}>{value}</button>)}</div>}
              {editorTool === "ratio" && <div className="flex flex-wrap gap-2">{(["original", "vertical", "square", "portrait", "landscape"] as RatioName[]).map((value) => <button key={value} type="button" onClick={() => setRatio(value)} className={"rounded-full px-3 py-2 text-xs font-semibold capitalize " + (ratio === value ? "bg-white text-black" : "bg-white/10")}>{value === "vertical" ? "9:16" : value}</button>)}</div>}
              {editorTool === "editor" && <div className="flex gap-2"><button type="button" onClick={() => setFitMode("cover")} className={"rounded-full px-4 py-2 text-xs " + (fitMode === "cover" ? "bg-white text-black" : "bg-white/10")}>Fill</button><button type="button" onClick={() => setFitMode("contain")} className={"rounded-full px-4 py-2 text-xs " + (fitMode === "contain" ? "bg-white text-black" : "bg-white/10")}>Fit</button></div>}
              {activeTab === "reel" && (
                <section className="rounded-2xl border border-white/15 bg-white/5 p-3">
                  <div className="flex items-center gap-3">
                    {coverPreview ? <img src={coverPreview} alt="Reel cover preview" className="h-20 w-14 rounded-lg object-cover" /> : <div className="flex h-20 w-14 items-center justify-center rounded-lg bg-white/10 text-2xl">▧</div>}
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-bold">Reel cover</p>
                      <p className="mt-1 text-[11px] leading-4 text-white/60">Optional. If you skip this, the video thumbnail will be used.</p>
                      <input ref={coverInputRef} type="file" accept="image/jpeg,image/png,image/webp" onChange={handleCoverChange} className="hidden" />
                      <div className="mt-2 flex gap-2">
                        <button type="button" onClick={() => coverInputRef.current?.click()} className="rounded-full bg-white/15 px-3 py-1.5 text-[11px] font-bold">{coverPreview ? "Change cover" : "Choose cover"}</button>
                        {coverPreview && <button type="button" onClick={() => { revokePreview(coverPreview); setCoverPreview(""); setCoverFile(null); }} className="rounded-full bg-white/10 px-3 py-1.5 text-[11px] font-semibold text-white/75">Remove</button>}
                      </div>
                    </div>
                  </div>
                  <label className="mt-3 flex items-center gap-3 border-t border-white/10 pt-3 text-xs font-semibold">
                    <input type="checkbox" checked={shareToFeed} onChange={(event) => setShareToFeed(event.target.checked)} className="h-4 w-4 accent-green-500" />
                    Also share to Home Feed
                  </label>
                </section>
              )}
              <label className="text-xs font-bold text-white/80">Caption</label>
              <textarea value={caption} onChange={(event) => setCaption(event.target.value)} rows={3} maxLength={5000} placeholder="Write a caption…" className="w-full resize-none rounded-xl border border-white/20 bg-white/10 px-3 py-3 text-sm text-white outline-none" />
              {publishing && activeTab === "reel" && media[0]?.file.type.startsWith("video/") && media[0].file.size > 6 * 1024 * 1024 && (
                <div className="rounded-xl border border-white/15 bg-white/5 p-3" role="status" aria-live="polite">
                  <div className="mb-2 flex items-center justify-between text-xs font-semibold text-white/80">
                    <span>Uploading Reel securely…</span><span>{uploadProgress}%</span>
                  </div>
                  <div className="h-2 overflow-hidden rounded-full bg-white/15">
                    <div className="h-full rounded-full bg-sky-400 transition-[width]" style={{ width: uploadProgress + "%" }} />
                  </div>
                  <p className="mt-2 text-[10px] text-white/55">If your connection drops, retrying can continue from the saved upload progress.</p>
                </div>
              )}
              {message && <p role="alert" className="text-xs text-red-300">{message}</p>}
              <button type="button" onClick={() => void publish()} disabled={publishing} className="w-full rounded-full bg-sky-500 px-5 py-3 text-sm font-bold text-white disabled:opacity-40">{publishing ? "Sharing…" : activeTab === "reel" ? "Share Reel" : "Share post"}</button>
            </div>
          </div>
        </div>
      )}
        </>
      )}
    </div>
  );
}

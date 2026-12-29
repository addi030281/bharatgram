
"use client";

import { useEffect, useRef, useState, type ChangeEvent } from "react";
import { supabase } from "@/lib/supabase";

type PostMode = "photo" | "carousel" | "video";

type PostComposerProps = {
  userId: string;
  onClose: () => void;
  onPublished: () => Promise<void>;
  initialMode?: PostMode;
};

type SelectedMedia = {
  file: File;
  previewUrl: string;
};

const MAX_FILE_SIZE = 50 * 1024 * 1024;
const MAX_CAROUSEL_PHOTOS = 10;

const ACCEPTED_PHOTOS = ["image/jpeg", "image/png", "image/webp"];
const ACCEPTED_VIDEOS = [
  "video/mp4",
  "video/quicktime",
  "video/webm",
];

export default function PostComposer({
  userId,
  onClose,
  onPublished,
  initialMode = "photo",
}: PostComposerProps) {
  const [mode, setMode] = useState<PostMode>(initialMode);
  const [caption, setCaption] = useState("");
  const [media, setMedia] = useState<SelectedMedia[]>([]);
  const [publishing, setPublishing] = useState(false);
  const [message, setMessage] = useState("");

  const previewUrls = useRef<string[]>([]);

  function makePreview(file: File): SelectedMedia {
    const previewUrl = URL.createObjectURL(file);
    previewUrls.current.push(previewUrl);
    return { file, previewUrl };
  }

  function revokePreview(url: string) {
    URL.revokeObjectURL(url);
    previewUrls.current = previewUrls.current.filter(
      (item) => item !== url
    );
  }

  useEffect(() => {
    return () => {
      previewUrls.current.forEach((url) =>
        URL.revokeObjectURL(url)
      );
      previewUrls.current = [];
    };
  }, []);

  function changeMode(nextMode: PostMode) {
    media.forEach((item) => revokePreview(item.previewUrl));
    setMedia([]);
    setMessage("");
    setMode(nextMode);
  }

  function handleFiles(event: ChangeEvent<HTMLInputElement>) {
    const selected = Array.from(event.target.files || []);
    event.target.value = "";

    if (selected.length === 0) return;

    const valid: SelectedMedia[] = [];

    for (const file of selected) {
      const isPhoto = ACCEPTED_PHOTOS.includes(file.type);
      const isVideo = ACCEPTED_VIDEOS.includes(file.type);

      if (file.size > MAX_FILE_SIZE) {
        setMessage(`${file.name}: Maximum file size is 50 MB.`);
        continue;
      }

      if (mode === "video" && !isVideo) {
        setMessage("Please select an MP4, MOV or WEBM video.");
        continue;
      }

      if (mode !== "video" && !isPhoto) {
        setMessage("Please select a JPG, PNG or WEBP photo.");
        continue;
      }

      valid.push(makePreview(file));
    }

    if (valid.length === 0) return;

    if (mode === "photo" || mode === "video") {
      media.forEach((item) => revokePreview(item.previewUrl));

      if (valid.length > 1) {
        valid.slice(1).forEach((item) =>
          revokePreview(item.previewUrl)
        );
      }

      setMedia(valid.slice(0, 1));
    } else {
      setMedia((current) => {
        const combined = [...current, ...valid];

        if (combined.length > MAX_CAROUSEL_PHOTOS) {
          combined.slice(MAX_CAROUSEL_PHOTOS).forEach((item) => {
            revokePreview(item.previewUrl);
          });

          setMessage("A carousel can contain up to 10 photos.");
        }

        return combined.slice(0, MAX_CAROUSEL_PHOTOS);
      });
    }
  }

  function removeMedia(index: number) {
    setMedia((current) => {
      const item = current[index];

      if (item) {
        revokePreview(item.previewUrl);
      }

      return current.filter((_, currentIndex) => currentIndex !== index);
    });
  }

  async function publishPost() {
    if (!userId || publishing) return;

    if (media.length === 0) {
      setMessage("Please select media before publishing.");
      return;
    }

    if (
      (mode === "photo" || mode === "video") &&
      media.length !== 1
    ) {
      setMessage("Please select exactly one file.");
      return;
    }

    if (
      mode === "carousel" &&
      media.some((item) => !ACCEPTED_PHOTOS.includes(item.file.type))
    ) {
      setMessage("A carousel can contain photos only.");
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

        const storagePath =
          `${userId}/${uploadFolder}/${index}-${safeName}`;

        const { error } = await supabase.storage
          .from("posts")
          .upload(storagePath, item.file, {
            contentType: item.file.type,
            upsert: false,
          });

        if (error) throw error;

        uploadPaths.push(storagePath);
      }

      const { data: post, error: postError } = await supabase
        .from("posts")
        .insert({
          user_id: userId,
          post_type: mode,
          content: caption.trim() || null,
        })
        .select("id")
        .single();

      if (postError) throw postError;

      createdPostId = post.id;

      const mediaRows = media.map((item, index) => ({
        post_id: createdPostId,
        media_type: mode === "video" ? "video" : "photo",
        storage_path: uploadPaths[index],
        position: index,
      }));

      const { error: mediaError } = await supabase
        .from("post_media")
        .insert(mediaRows);

      if (mediaError) throw mediaError;

      await onPublished();
      onClose();
    } catch (error) {
      console.error("BharatGram post publishing error:", error);

      if (createdPostId) {
        await supabase
          .from("posts")
          .delete()
          .eq("id", createdPostId);
      }

      if (uploadPaths.length > 0) {
        await supabase.storage
          .from("posts")
          .remove(uploadPaths);
      }

      setMessage(
        error instanceof Error
          ? error.message
          : "Unable to publish your post. Please try again."
      );
    } finally {
      setPublishing(false);
    }
  }

  const accept =
    mode === "video"
      ? "video/mp4,video/quicktime,video/webm"
      : "image/jpeg,image/png,image/webp";

  return (
    <div className="rounded-2xl border border-white/70 bg-white/95 p-5 shadow-lg">
      <div className="mb-5 flex items-center justify-between">
        <div>
          <h2 className="text-lg font-black text-slate-900">
            Create a post
          </h2>
          <p className="mt-1 text-xs text-slate-500">
            Share your moments with India.
          </p>
        </div>

        <button
          type="button"
          onClick={onClose}
          disabled={publishing}
          className="rounded-full px-3 py-1 text-2xl text-slate-500 hover:bg-slate-100"
          aria-label="Close composer"
        >
          ×
        </button>
      </div>

      <div className="mb-5 grid grid-cols-3 gap-2">
        {([
          ["photo", "📷", "Photo"],
          ["carousel", "▦", "Carousel"],
          ["video", "🎬", "Video"],
        ] as const).map(([value, icon, label]) => (
          <button
            key={value}
            type="button"
            onClick={() => changeMode(value)}
            disabled={publishing}
            className={`rounded-xl border px-2 py-3 text-sm font-bold ${
              mode === value
                ? "border-green-600 bg-green-50 text-green-800"
                : "border-slate-200 bg-white text-slate-600"
            }`}
          >
            <span className="mr-1">{icon}</span>
            {label}
          </button>
        ))}
      </div>

      <div className="rounded-2xl border-2 border-dashed border-green-200 bg-green-50/50 p-6 text-center">
        <p className="text-3xl">
          {mode === "video" ? "🎬" : mode === "carousel" ? "▦" : "📷"}
        </p>

        <p className="mt-2 font-bold text-slate-800">
          {mode === "photo"
            ? "Choose one photo"
            : mode === "carousel"
              ? "Choose multiple photos"
              : "Choose one video"}
        </p>

        <label className="mt-4 inline-flex cursor-pointer rounded-full bg-green-700 px-6 py-3 text-sm font-bold text-white hover:bg-green-800">
          Select {mode === "video" ? "video" : "photo"}
          <input
            type="file"
            accept={accept}
            multiple={mode === "carousel"}
            onChange={handleFiles}
            disabled={publishing}
            className="hidden"
          />
        </label>

        <p className="mt-3 text-[11px] text-slate-500">
          {mode === "video"
            ? "MP4, MOV or WEBM · Maximum 50 MB"
            : mode === "carousel"
              ? "JPG, PNG or WEBP · Up to 10 photos"
              : "JPG, PNG or WEBP · Maximum 50 MB"}
        </p>
      </div>

      {media.length > 0 && (
        <div className="mt-5">
          <p className="mb-3 text-sm font-bold text-slate-700">
            Selected media ({media.length})
          </p>

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            {media.map((item, index) => (
              <div
                key={`${item.file.name}-${index}`}
                className="relative overflow-hidden rounded-xl bg-slate-100"
              >
                {mode === "video" ? (
                  <video
                    src={item.previewUrl}
                    controls
                    playsInline
                    className="h-36 w-full object-cover"
                  />
                ) : (
                  <img
                    src={item.previewUrl}
                    alt={item.file.name}
                    className="h-36 w-full object-cover"
                  />
                )}

                {mode === "carousel" && (
                  <span className="absolute bottom-2 left-2 rounded-full bg-black/70 px-2 py-1 text-xs font-bold text-white">
                    {index + 1}
                  </span>
                )}

                <button
                  type="button"
                  onClick={() => removeMedia(index)}
                  disabled={publishing}
                  className="absolute right-2 top-2 flex h-7 w-7 items-center justify-center rounded-full bg-black/70 text-lg text-white"
                  aria-label="Remove selected media"
                >
                  ×
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="mt-5">
        <label className="mb-2 block text-sm font-bold text-slate-700">
          Caption
        </label>

        <textarea
          value={caption}
          onChange={(event) => setCaption(event.target.value)}
          placeholder="Write a caption for your post..."
          maxLength={5000}
          rows={4}
          disabled={publishing}
          className="w-full resize-none rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm outline-none focus:border-green-600"
        />

        <p className="mt-1 text-right text-xs text-slate-400">
          {caption.length}/5000
        </p>
      </div>

      {message && (
        <p role="alert" className="mt-3 text-sm text-red-600">
          {message}
        </p>
      )}

      <div className="mt-5 flex justify-end gap-3">
        <button
          type="button"
          onClick={onClose}
          disabled={publishing}
          className="rounded-full px-5 py-3 text-sm font-semibold text-slate-600 hover:bg-slate-100"
        >
          Cancel
        </button>

        <button
          type="button"
          onClick={publishPost}
          disabled={publishing || media.length === 0}
          className="rounded-full bg-green-700 px-7 py-3 text-sm font-bold text-white hover:bg-green-800 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {publishing ? "Uploading..." : "Publish post"}
        </button>
      </div>
    </div>
  );
}

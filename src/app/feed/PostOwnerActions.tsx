"use client";

import { useState } from "react";
import { supabase } from "@/lib/supabase";

type Props = {
  postId: string;
  userId: string;
  ownerId: string;
  postType: string;
  content: string | null;
  onUpdated: (content: string | null) => void;
  onDeleted: () => void | Promise<void>;
};

export default function PostOwnerActions({
  postId,
  userId,
  ownerId,
  postType,
  content,
  onUpdated,
  onDeleted,
}: Props) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [editing, setEditing] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [draft, setDraft] = useState(content || "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  if (!userId || userId !== ownerId) return null;

  async function saveCaption() {
    if (busy) return;
    setBusy(true);
    setError("");
    const nextContent = draft.trim() || null;
    try {
      const { data, error: updateError } = await supabase
        .from("posts")
        .update({ content: nextContent })
        .eq("id", postId)
        .eq("user_id", userId)
        .select("id")
        .maybeSingle();

      if (updateError) throw updateError;
      if (!data) throw new Error("This post could not be updated. Please refresh and try again.");

      onUpdated(nextContent);
      setEditing(false);
      setMenuOpen(false);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to update this post.");
    } finally {
      setBusy(false);
    }
  }

  async function deletePost() {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      const { data: postRow, error: postReadError } = await supabase
        .from("posts")
        .select("audio_storage_path, overlay_storage_path")
        .eq("id", postId)
        .eq("user_id", userId)
        .maybeSingle();

      if (postReadError) throw postReadError;
      if (!postRow) throw new Error("This post could not be found or is no longer yours.");

      const { data: mediaRows, error: mediaReadError } = await supabase
        .from("post_media")
        .select("storage_path")
        .eq("post_id", postId);

      if (mediaReadError) throw mediaReadError;

      const storagePaths = [
        ...(mediaRows || []).map((item) => item.storage_path).filter(Boolean),
        postRow.audio_storage_path,
        postRow.overlay_storage_path,
      ].filter((path): path is string => typeof path === "string" && path.length > 0);

      const { data: deletedRow, error: deleteError } = await supabase
        .from("posts")
        .delete()
        .eq("id", postId)
        .eq("user_id", userId)
        .select("id")
        .maybeSingle();

      if (deleteError) throw deleteError;
      if (!deletedRow) throw new Error("The post was not deleted. Please refresh and try again.");

      if (storagePaths.length) {
        const { error: storageError } = await supabase.storage.from("posts").remove(storagePaths);
        if (storageError) {
          console.error("BharatGram post media cleanup error:", storageError);
        }
      }

      setConfirmDelete(false);
      setMenuOpen(false);
      await onDeleted();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to delete this post.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <div className="relative">
        <button
          type="button"
          onClick={() => {
            setError("");
            setMenuOpen((open) => !open);
          }}
          aria-label={`Manage your ${postType === "reel" || postType === "video" ? "Reel" : "post"}`}
          aria-expanded={menuOpen}
          className="flex h-10 w-10 items-center justify-center rounded-full bg-black/5 text-2xl leading-none text-slate-700 transition hover:bg-black/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-green-600"
        >
          ⋯
        </button>

        {menuOpen && (
          <div className="absolute right-0 top-full z-[80] mt-2 w-48 overflow-hidden rounded-xl border border-slate-200 bg-white p-1.5 text-left shadow-xl">
            <button
              type="button"
              onClick={() => {
                setDraft(content || "");
                setEditing(true);
                setMenuOpen(false);
                setError("");
              }}
              className="block w-full rounded-lg px-3 py-2.5 text-left text-sm font-semibold text-slate-700 hover:bg-slate-50"
            >
              Edit caption
            </button>
            <button
              type="button"
              onClick={() => {
                setConfirmDelete(true);
                setMenuOpen(false);
                setError("");
              }}
              className="block w-full rounded-lg px-3 py-2.5 text-left text-sm font-semibold text-red-600 hover:bg-red-50"
            >
              Delete {postType === "reel" || postType === "video" ? "Reel" : "post"}
            </button>
          </div>
        )}
      </div>

      {editing && (
        <div className="fixed inset-0 z-[150] flex items-center justify-center bg-black/60 p-4" role="dialog" aria-modal="true" aria-labelledby={`edit-post-title-${postId}`}>
          <div className="w-full max-w-md rounded-2xl bg-white p-5 shadow-2xl sm:p-6">
            <h2 id={`edit-post-title-${postId}`} className="text-lg font-black text-slate-900">Edit caption</h2>
            <p className="mt-1 text-xs text-slate-500">Update the text shown with your post or Reel.</p>
            <textarea
              value={draft}
              onChange={(event) => setDraft(event.target.value)}
              maxLength={2200}
              rows={5}
              autoFocus
              className="mt-4 w-full resize-y rounded-xl border border-slate-200 p-3 text-sm text-slate-800 outline-none focus:border-green-600 focus:ring-2 focus:ring-green-100"
              placeholder="Write a caption..."
            />
            {error && <p role="alert" className="mt-2 text-xs text-red-600">{error}</p>}
            <div className="mt-4 flex justify-end gap-2">
              <button type="button" disabled={busy} onClick={() => setEditing(false)} className="rounded-full px-4 py-2.5 text-sm font-semibold text-slate-600 hover:bg-slate-100 disabled:opacity-50">Cancel</button>
              <button type="button" disabled={busy} onClick={() => void saveCaption()} className="rounded-full bg-green-700 px-5 py-2.5 text-sm font-bold text-white hover:bg-green-800 disabled:opacity-50">{busy ? "Saving..." : "Save changes"}</button>
            </div>
          </div>
        </div>
      )}

      {confirmDelete && (
        <div className="fixed inset-0 z-[150] flex items-center justify-center bg-black/60 p-4" role="dialog" aria-modal="true" aria-labelledby={`delete-post-title-${postId}`}>
          <div className="w-full max-w-sm rounded-2xl bg-white p-5 shadow-2xl sm:p-6">
            <h2 id={`delete-post-title-${postId}`} className="text-lg font-black text-slate-900">Delete this {postType === "reel" || postType === "video" ? "Reel" : "post"}?</h2>
            <p className="mt-2 text-sm leading-6 text-slate-600">This will permanently remove your content and its attached media. This action cannot be undone.</p>
            {error && <p role="alert" className="mt-3 text-xs text-red-600">{error}</p>}
            <div className="mt-5 flex justify-end gap-2">
              <button type="button" disabled={busy} onClick={() => setConfirmDelete(false)} className="rounded-full px-4 py-2.5 text-sm font-semibold text-slate-600 hover:bg-slate-100 disabled:opacity-50">Cancel</button>
              <button type="button" disabled={busy} onClick={() => void deletePost()} className="rounded-full bg-red-600 px-5 py-2.5 text-sm font-bold text-white hover:bg-red-700 disabled:opacity-50">{busy ? "Deleting..." : "Delete permanently"}</button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

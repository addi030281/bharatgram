import type { ImagePickerAsset } from "expo-image-picker";
import { supabase } from "./supabase";

export type NativeEditorSettings = {
  filter?: string;
  ratio?: string;
  activeTool?: string;
};

function safeFileName(name: string, fallback: string) {
  const cleaned = name.replace(/[^a-zA-Z0-9._-]+/g, "_");
  return cleaned || fallback;
}

export async function publishNativePost(
  assets: ImagePickerAsset[],
  caption: string,
  editorSettings: NativeEditorSettings = {}
) {
  if (!supabase) throw new Error("BharatGram publishing is not configured on this build.");
  if (!assets.length) throw new Error("Choose at least one photo or video.");

  const { data: authData, error: authError } = await supabase.auth.getUser();
  if (authError || !authData.user) throw new Error("Your BharatGram session has expired. Please sign in again.");

  const userId = authData.user.id;
  const folder = Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 10);
  const uploaded: string[] = [];
  let postId = "";

  try {
    const mediaRows: Array<{ post_id: string; media_type: "photo" | "video"; storage_path: string; position: number }> = [];

    for (let index = 0; index < assets.length; index += 1) {
      const asset = assets[index];
      const response = await fetch(asset.uri);
      if (!response.ok) throw new Error("Could not read the selected media from your phone.");
      const body = await response.blob();
      const contentType = asset.mimeType || (asset.type === "video" ? "video/mp4" : "image/jpeg");
      const path = userId + "/" + folder + "/" + index + "-" + safeFileName(asset.fileName || "", "media-" + index);
      const { error: uploadError } = await supabase.storage.from("posts").upload(path, body, {
        contentType,
        upsert: false,
      });
      if (uploadError) throw uploadError;
      uploaded.push(path);
      mediaRows.push({
        post_id: "",
        media_type: asset.type === "video" ? "video" : "photo",
        storage_path: path,
        position: index,
      });
    }

    const postType = assets.some((asset) => asset.type === "video")
      ? (assets.length > 1 ? "carousel" : "video")
      : (assets.length > 1 ? "carousel" : "photo");

    const { data: post, error: postError } = await supabase
      .from("posts")
      .insert({
        user_id: userId,
        post_type: postType,
        content: caption.trim() || null,
        audio_storage_path: null,
        overlay_storage_path: null,
        editor_settings: editorSettings,
      })
      .select("id")
      .single();

    if (postError || !post) throw postError || new Error("BharatGram could not create your post.");
    postId = post.id;

    const rows = mediaRows.map((row) => ({ ...row, post_id: postId }));
    const { error: mediaError } = await supabase.from("post_media").insert(rows);
    if (mediaError) throw mediaError;

    return postId;
  } catch (error) {
    if (postId) await supabase.from("posts").delete().eq("id", postId);
    if (uploaded.length) await supabase.storage.from("posts").remove(uploaded);
    throw error;
  }
}

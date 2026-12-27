
"use client";

import { useEffect, useState, type FormEvent } from "react";
import { supabase } from "@/lib/supabase";

type ReactionType =
  | "like"
  | "love"
  | "heart_eyes"
  | "laugh"
  | "surprised"
  | "sad"
  | "fire"
  | "clap"
  | "thumbs_up";

const REACTIONS: {
  type: ReactionType;
  emoji: string;
  label: string;
}[] = [
  { type: "like", emoji: "👍", label: "Like" },
  { type: "love", emoji: "❤️", label: "Love" },
  { type: "heart_eyes", emoji: "😍", label: "Love it" },
  { type: "laugh", emoji: "😂", label: "Funny" },
  { type: "surprised", emoji: "😮", label: "Surprised" },
  { type: "sad", emoji: "😢", label: "Sad" },
  { type: "fire", emoji: "🔥", label: "Fire" },
  { type: "clap", emoji: "👏", label: "Applause" },
  { type: "thumbs_up", emoji: "👍", label: "Thumbs up" },
];

type Props = {
  storyId: string;
  userId: string;
  isOwnStory: boolean;
};

export default function StoryInteractions({
  storyId,
  userId,
  isOwnStory,
}: Props) {
  const [selectedReaction, setSelectedReaction] =
    useState<ReactionType | null>(null);
  const [reply, setReply] = useState("");
  const [loadingReaction, setLoadingReaction] = useState(false);
  const [sendingReply, setSendingReply] = useState(false);
  const [notice, setNotice] = useState("");

  useEffect(() => {
    let active = true;

    async function loadReaction() {
      if (!userId || !storyId || isOwnStory) return;

      const { data, error } = await supabase
        .from("story_reactions")
        .select("reaction_type")
        .eq("story_id", storyId)
        .eq("user_id", userId)
        .maybeSingle();

      if (!active) return;

      if (error) {
        console.error("Story reaction loading error:", error);
        return;
      }

      if (data) {
        setSelectedReaction(data.reaction_type as ReactionType);
      }
    }

    loadReaction();

    return () => {
      active = false;
    };
  }, [storyId, userId, isOwnStory]);

  async function chooseReaction(type: ReactionType) {
    if (!userId || !storyId || loadingReaction || isOwnStory) return;

    setLoadingReaction(true);
    setNotice("");

    try {
      const { data: existing, error: readError } = await supabase
        .from("story_reactions")
        .select("reaction_type")
        .eq("story_id", storyId)
        .eq("user_id", userId)
        .maybeSingle();

      if (readError) throw readError;

      if (existing?.reaction_type === type) {
        const { error } = await supabase
          .from("story_reactions")
          .delete()
          .eq("story_id", storyId)
          .eq("user_id", userId);

        if (error) throw error;

        setSelectedReaction(null);
        setNotice("Reaction removed.");
      } else if (existing) {
        const { error } = await supabase
          .from("story_reactions")
          .update({ reaction_type: type })
          .eq("story_id", storyId)
          .eq("user_id", userId);

        if (error) throw error;

        setSelectedReaction(type);
        setNotice("Reaction updated.");
      } else {
        const { error } = await supabase
          .from("story_reactions")
          .insert({
            story_id: storyId,
            user_id: userId,
            reaction_type: type,
          });

        if (error) throw error;

        setSelectedReaction(type);
        setNotice("Reaction added.");
      }
    } catch (error) {
      console.error("Story reaction error:", error);
      setNotice("Couldn't save your reaction. Please try again.");
    } finally {
      setLoadingReaction(false);
    }
  }

  async function sendReply(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    const message = reply.trim();

    if (!message || !userId || !storyId || sendingReply || isOwnStory) {
      return;
    }

    setSendingReply(true);
    setNotice("");

    try {
      const { error } = await supabase.from("story_replies").insert({
        story_id: storyId,
        sender_id: userId,
        message,
      });

      if (error) throw error;

      setReply("");
      setNotice("Your reply was sent.");
    } catch (error) {
      console.error("Story reply error:", error);
      setNotice("Couldn't send your reply. Please try again.");
    } finally {
      setSendingReply(false);
    }
  }

  if (isOwnStory) return null;

  return (
    <div className="w-full space-y-3 rounded-2xl border border-white/15 bg-black/70 p-3 text-white shadow-lg backdrop-blur-md">
      <div>
        <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-white/70">
          React to this Story
        </p>

        <div className="flex flex-wrap items-center gap-2">
          {REACTIONS.map((reaction) => (
            <button
              key={reaction.type}
              type="button"
              title={reaction.label}
              aria-label={reaction.label}
              aria-pressed={selectedReaction === reaction.type}
              disabled={loadingReaction}
              onClick={() => chooseReaction(reaction.type)}
              className={`flex h-10 min-w-10 items-center justify-center rounded-full border px-2 text-xl transition ${
                selectedReaction === reaction.type
                  ? "border-white bg-white/30 ring-2 ring-white"
                  : "border-white/15 bg-white/10 hover:bg-white/20"
              } disabled:cursor-not-allowed disabled:opacity-50`}
            >
              {reaction.emoji}
            </button>
          ))}
        </div>
      </div>

      <form onSubmit={sendReply} className="flex gap-2">
        <input
          type="text"
          value={reply}
          onChange={(event) => setReply(event.target.value)}
          placeholder="Reply to this Story..."
          maxLength={2000}
          className="min-w-0 flex-1 rounded-full border border-white/20 bg-white/10 px-4 py-2 text-sm text-white outline-none placeholder:text-white/55 focus:border-white/60"
        />

        <button
          type="submit"
          disabled={!reply.trim() || sendingReply}
          className="rounded-full bg-white px-4 py-2 text-sm font-semibold text-slate-900 transition hover:bg-white/90 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {sendingReply ? "Sending..." : "Send"}
        </button>
      </form>

      {notice && (
        <p role="status" className="text-xs text-white/80">
          {notice}
        </p>
      )}
    </div>
  );
}

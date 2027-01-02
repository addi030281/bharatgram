
"use client";

import { supabase } from "@/lib/supabase";
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ChangeEvent,
  type ReactNode,
} from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import StoryInteractions from "./StoryInteractions";
import StoryViewersPanel from "./StoryViewersPanel";
import PostComposer from "./PostComposer";
import PostOwnerActions from "./PostOwnerActions";
import PostViewTracker from "./PostViewTracker";
import TrackedPostVideo from "./TrackedPostVideo";

type PostMedia = {
  id: string;
  media_type: "photo" | "video";
  url: string;
  posterUrl: string | null;
  position: number;
};

type Post = {
  id: string;
  user_id: string;
  post_type: string;
  content: string | null;
  created_at: string;
  authorName: string;
  username: string;
  avatarUrl: string;
  likes: number;
  dislikes: number;
  reshares: number;
  comments: Comment[];
  liked: boolean;
  disliked: boolean;
  saved: boolean;
  reposted: boolean;
  media: PostMedia[];
  audioUrl: string | null;
  overlayUrl: string | null;
  editorSettings: Record<string, unknown>;
};

type Comment = {
  id: string;
  post_id: string;
  user_id: string;
  content: string;
  created_at: string;
  parent_comment_id: string | null;
  authorName: string;
  username: string;
  likes: number;
  liked: boolean;
};

type Author = {
  id: string;
  full_name: string | null;
  username: string | null;
  avatar_url: string | null;
};

type StoryMedia = {
  id: string;
  story_id: string;
  media_type: "photo" | "video";
  storage_path: string;
  position: number;
  url: string;
};

type Story = {
  id: string;
  user_id: string;
  created_at: string;
  published_at: string;
  expires_at: string;
  story_type: "media" | "text";
  text_content: string | null;
  background_style: string | null;
  overlays_json: unknown;
  authorName: string;
  username: string;
  avatarUrl: string;
  media: StoryMedia[];
};

type StoryGroup = {
  user_id: string;
  authorName: string;
  username: string;
  avatarUrl: string;
  stories: Story[];
  hasUnseen: boolean;
};

type SelectedStoryFile = {
  file: File;
  previewUrl: string;
  mediaType: "photo" | "video";
};

const STORY_BACKGROUNDS = [
  {
    id: "tricolour",
    label: "Tricolour",
    style: "bg-gradient-to-br from-orange-500 via-rose-500 to-green-700",
  },
  {
    id: "sunset",
    label: "Sunset",
    style: "bg-gradient-to-br from-orange-500 via-pink-600 to-purple-800",
  },
  {
    id: "ocean",
    label: "Ocean",
    style: "bg-gradient-to-br from-cyan-500 via-blue-600 to-indigo-900",
  },
  {
    id: "night",
    label: "Night",
    style: "bg-gradient-to-br from-slate-700 via-slate-900 to-black",
  },
  {
    id: "forest",
    label: "Forest",
    style: "bg-gradient-to-br from-lime-500 via-green-700 to-emerald-950",
  },
];

function timeAgo(date: string) {
  const seconds = Math.max(
    0,
    Math.floor((Date.now() - new Date(date).getTime()) / 1000)
  );

  if (seconds < 60) return "Just now";
  if (seconds < 3600) return `${Math.floor(seconds / 60)}m ago`;
  if (seconds < 86400) return `${Math.floor(seconds / 3600)}h ago`;
  if (seconds < 604800) return `${Math.floor(seconds / 86400)}d ago`;

  return new Date(date).toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

function initials(name: string) {
  return name
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0])
    .join("")
    .toUpperCase();
}

function storyTimeRemaining(expiresAt: string) {
  const remaining = new Date(expiresAt).getTime() - Date.now();

  if (remaining <= 0) return "Expired";

  const hours = Math.floor(remaining / 3600000);
  const minutes = Math.floor((remaining % 3600000) / 60000);

  return hours > 0 ? `${hours}h ${minutes}m left` : `${minutes}m left`;
}

function backgroundClass(background: string | null) {
  return (
    STORY_BACKGROUNDS.find((item) => item.id === background)?.style ||
    STORY_BACKGROUNDS[0].style
  );
}

export default function FeedPage() {
  const router = useRouter();

  const [posts, setPosts] = useState<Post[]>([]);
  const [feedTab, setFeedTab] = useState<"following" | "favorites">("following");
  const [feedMenuOpen, setFeedMenuOpen] = useState(false);
  const feedMenuRef = useRef<HTMLDivElement>(null);
  const [followingUserIds, setFollowingUserIds] = useState<string[]>([]);

  useEffect(() => {
    if (!feedMenuOpen) return;

    const closeOnOutsidePress = (event: PointerEvent) => {
      if (feedMenuRef.current && !feedMenuRef.current.contains(event.target as Node)) {
        setFeedMenuOpen(false);
      }
    };
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") setFeedMenuOpen(false);
    };

    document.addEventListener("pointerdown", closeOnOutsidePress);
    document.addEventListener("keydown", closeOnEscape);
    return () => {
      document.removeEventListener("pointerdown", closeOnOutsidePress);
      document.removeEventListener("keydown", closeOnEscape);
    };
  }, [feedMenuOpen]);
  const [stories, setStories] = useState<StoryGroup[]>([]);
  const [viewedStoryIds, setViewedStoryIds] = useState<string[]>([]);
  const trackedStoryImpressions = useRef(new Set<string>());

  const [userId, setUserId] = useState("");
  const [userName, setUserName] = useState("BharatGram Member");
  const [userUsername, setUserUsername] = useState("member");
  const [userAvatar, setUserAvatar] = useState("");
  const [unreadNotificationCount, setUnreadNotificationCount] = useState(0);
  const [unreadMessageCount, setUnreadMessageCount] = useState(0);

  useEffect(() => {
    if (!userId) return;

    const loadUnreadCount = async () => {
      const { count, error } = await supabase
        .from("notifications")
        .select("id", { count: "exact", head: true })
        .eq("recipient_id", userId)
        .eq("is_read", false);

      if (error) {
        console.error("Unread notification count error:", error);
        return;
      }
      setUnreadNotificationCount(count || 0);

      const { count: messageCount, error: messageCountError } = await supabase
        .from("notifications")
        .select("id", { count: "exact", head: true })
        .eq("recipient_id", userId)
        .eq("is_read", false)
        .eq("type", "message");

      if (messageCountError) {
        console.error("Unread message count error:", messageCountError);
        return;
      }
      setUnreadMessageCount(messageCount || 0);
    };

    void loadUnreadCount();

    const channel = supabase
      .channel(`feed-notification-badge-${userId}`)
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "notifications",
          filter: `recipient_id=eq.${userId}`,
        },
        () => { void loadUnreadCount(); }
      )
      .subscribe();

    const refreshOnFocus = () => { void loadUnreadCount(); };
    window.addEventListener("focus", refreshOnFocus);

    return () => {
      window.removeEventListener("focus", refreshOnFocus);
      void supabase.removeChannel(channel);
    };
  }, [userId]);

  // Post creation and Create menu
  const [composerOpen, setComposerOpen] = useState(false);

  const [commentText, setCommentText] = useState<Record<string, string>>({});
  const [replyText, setReplyText] = useState<Record<string, string>>({});
  const [replyComposerOpen, setReplyComposerOpen] = useState<Record<string, boolean>>({});
  const [expandedCommentThreads, setExpandedCommentThreads] = useState<Record<string, boolean>>({});
  const [commentOpen, setCommentOpen] = useState<string[]>([]);
  const [shareMenuPostId, setShareMenuPostId] = useState<string | null>(null);
  const [fullscreenVideo, setFullscreenVideo] = useState<{ postId: string; mediaId: string } | null>(null);
  const [fullscreenVideoQueue, setFullscreenVideoQueue] = useState<Array<{ postId: string; mediaId: string }>>([]);
  const fullscreenTouchStartY = useRef<number | null>(null);
  const fullscreenWheelLocked = useRef(false);

  // Make feed overlays part of browser history so the phone's Back button
  // dismisses the active overlay before leaving the current page.
  const overlayHistoryStack = useRef<string[]>([]);

  function openHistoryOverlay(key: string) {
    const state = {
      ...(window.history.state || {}),
      __bharatgramOverlay: key,
      __bharatgramScrollY: window.scrollY,
    };
    window.history.pushState(state, "", window.location.href);
    overlayHistoryStack.current.push(key);
  }

  function dismissHistoryOverlay(key: string, fallback: () => void) {
    if (overlayHistoryStack.current.at(-1) === key) {
      window.history.back();
    } else {
      fallback();
    }
  }



  function openFullscreenVideo(postId: string, mediaId: string) {
    const videos = posts.flatMap((post) =>
      post.media.filter((media) => media.media_type === "video").map((media) => ({ postId: post.id, mediaId: media.id }))
    );
    const remaining = videos.filter((item) => item.postId !== postId || item.mediaId !== mediaId);
    for (let index = remaining.length - 1; index > 0; index -= 1) {
      const swapIndex = Math.floor(Math.random() * (index + 1));
      [remaining[index], remaining[swapIndex]] = [remaining[swapIndex], remaining[index]];
    }
    setFullscreenVideoQueue([{ postId, mediaId }, ...remaining]);
    setFullscreenVideo({ postId, mediaId });
  }

  useEffect(() => {
    if (typeof window === "undefined" || posts.length === 0) return;
    const url = new URL(window.location.href);
    if (url.searchParams.get("open") !== "reels") return;
    url.searchParams.delete("open");
    window.history.replaceState(window.history.state, "", url.toString());
    const videos = posts.flatMap((post) =>
      post.media
        .filter((media) => media.media_type === "video")
        .map((media) => ({ postId: post.id, mediaId: media.id }))
    );
    if (videos.length === 0) {
      showNotice("No videos are available yet. Check back soon!");
      return;
    }
    const selected = videos[Math.floor(Math.random() * videos.length)];
    openFullscreenVideo(selected.postId, selected.mediaId);
  }, [posts]);

  function moveFullscreenVideo(direction: 1 | -1) {
    if (!fullscreenVideo || fullscreenVideoQueue.length < 2) return;
    const currentIndex = fullscreenVideoQueue.findIndex((item) => item.postId === fullscreenVideo.postId && item.mediaId === fullscreenVideo.mediaId);
    const nextIndex = currentIndex + direction;
    if (currentIndex < 0 || nextIndex < 0 || nextIndex >= fullscreenVideoQueue.length) return;
    setFullscreenVideo(fullscreenVideoQueue[nextIndex]);
  }

  function handleFullscreenTouchEnd(event: React.TouchEvent<HTMLDivElement>) {
    const startY = fullscreenTouchStartY.current;
    fullscreenTouchStartY.current = null;
    if (startY === null) return;
    const target = event.target as HTMLElement;
    if (target.closest("button, a, input, textarea, [role=slider]")) return;
    const distance = startY - event.changedTouches[0].clientY;
    if (Math.abs(distance) < 55) return;
    moveFullscreenVideo(distance > 0 ? 1 : -1);
  }
  // Keep feed, full-screen and Story playback mutually exclusive.
  const pauseOtherVideos = (activeVideo: HTMLVideoElement) => {
    document.querySelectorAll("video").forEach((video) => {
      if (video !== activeVideo && !video.hasAttribute("data-bharatgram-preload") && !video.paused) {
        video.pause();
      }
    });
  };


  useEffect(() => {
    if (!fullscreenVideo) return;

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") dismissHistoryOverlay("fullscreen-video", () => setFullscreenVideo(null));
    };
    document.addEventListener("keydown", closeOnEscape);

    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener("keydown", closeOnEscape);
    };
  }, [fullscreenVideo]);

  const [notice, setNotice] = useState("");
  const [loading, setLoading] = useState(true);
  const [busyPost, setBusyPost] = useState("");

  const [storyComposerOpen, setStoryComposerOpen] = useState(false);
  const [storyFiles, setStoryFiles] = useState<SelectedStoryFile[]>([]);
  const [storyPublishing, setStoryPublishing] = useState(false);
  const [storyLoading, setStoryLoading] = useState(false);
  const [storyMode, setStoryMode] = useState<"media" | "text">("media");
  const [storyText, setStoryText] = useState("");
  const [storyBackground, setStoryBackground] = useState("tricolour");

  // Story navigation uses separate indexes for creator, Story and media.
  const [activeStoryGroup, setActiveStoryGroup] = useState<number | null>(null);
  const [activeStoryIndex, setActiveStoryIndex] = useState(0);
  const [activeMediaIndex, setActiveMediaIndex] = useState(0);

  useEffect(() => {
    const handleOverlayBack = (event: PopStateEvent) => {
      const activeKey = overlayHistoryStack.current.at(-1);
      // Moving forward/backward between route entries must not dismiss an
      // overlay that is already the destination entry.
      if (!activeKey || event.state?.__bharatgramOverlay === activeKey) return;

      overlayHistoryStack.current.pop();

      if (activeKey === "fullscreen-video") {
        setFullscreenVideo(null);
      } else if (activeKey === "story-viewer") {
        const story = getCurrentStory();
        if (story) void recordStoryEvent(story, "story_exit");
        setActiveStoryGroup(null);
        setActiveStoryIndex(0);
        setActiveMediaIndex(0);
      } else if (activeKey.startsWith("comments:")) {
        const postId = activeKey.slice("comments:".length);
        setCommentOpen((current) => current.filter((id) => id !== postId));
      } else if (activeKey.startsWith("share:")) {
        setShareMenuPostId(null);
      }

      const restoreY = Number(event.state?.__bharatgramScrollY);
      if (Number.isFinite(restoreY)) {
        window.requestAnimationFrame(() => window.scrollTo(0, restoreY));
      }
    };

    window.addEventListener("popstate", handleOverlayBack);
    return () => window.removeEventListener("popstate", handleOverlayBack);
  }, [stories, activeStoryGroup, activeStoryIndex, userId]);

  const showNotice = useCallback((message: string) => {
    setNotice(message);
    window.setTimeout(() => setNotice(""), 3500);
  }, []);

  async function shareBharatGram() {
    setFeedMenuOpen(false);
    const shareUrl = window.location.origin;
    const shareData = {
      title: "BharatGram",
      text: "Join me on BharatGram — Create, Share, Connect, Earn.",
      url: shareUrl,
    };

    try {
      if (typeof navigator.share === "function") {
        await navigator.share(shareData);
      } else if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(shareUrl);
        showNotice("BharatGram link copied. Share it with your friends!");
      } else {
        showNotice("Sharing is not available in this browser.");
      }
    } catch (error) {
      if (error instanceof Error && error.name !== "AbortError") {
        showNotice("Could not share BharatGram. Please try again.");
      }
    }
  }

  const refreshFeed = useCallback(async (currentUserId: string) => {
    const { data: postRows, error: postError } = await supabase
      .from("posts")
      .select("id, user_id, post_type, content, created_at, audio_storage_path, overlay_storage_path, editor_settings")
      .in("post_type", ["text", "photo", "carousel", "video", "reel"])
      .order("created_at", { ascending: false });

    if (postError) throw postError;

    const rows = postRows || [];
    const signedPostAssets = await Promise.all(rows.map(async (post) => {
      const [audioResult, overlayResult] = await Promise.all([
        post.audio_storage_path
          ? supabase.storage.from("posts").createSignedUrl(post.audio_storage_path, 60 * 60)
          : Promise.resolve({ data: null, error: null }),
        post.overlay_storage_path
          ? supabase.storage.from("posts").createSignedUrl(post.overlay_storage_path, 60 * 60)
          : Promise.resolve({ data: null, error: null }),
      ]);
      return {
        id: post.id,
        audioUrl: audioResult.data?.signedUrl || null,
        overlayUrl: overlayResult.data?.signedUrl || null,
      };
    }));
    const postAssetMap = new Map(signedPostAssets.map((asset) => [asset.id, asset]));

    const { data: followingRows, error: followingError } = await supabase
      .from("follows")
      .select("following_id")
      .eq("follower_id", currentUserId);

    if (followingError) throw followingError;
    setFollowingUserIds((followingRows || []).map((row) => row.following_id));

    if (rows.length === 0) {
      setPosts([]);
      return;
    }

    const postIds = rows.map((post) => post.id);
    const authorIds = [...new Set(rows.map((post) => post.user_id))];

    const { data: mediaRows, error: mediaError } = await supabase
      .from("post_media")
      .select("id, post_id, media_type, storage_path, position")
      .in("post_id", postIds)
      .order("position", { ascending: true });

    if (mediaError) throw mediaError;

    const signedMediaRows = await Promise.all(
      (mediaRows || []).map(async (media) => {
        const [{ data, error }, posterResult] = await Promise.all([
          supabase.storage.from("posts").createSignedUrl(media.storage_path, 60 * 60),
          media.media_type === "video"
            ? supabase.storage.from("posts").createSignedUrl(media.storage_path + ".poster.jpg", 60 * 60)
            : Promise.resolve({ data: null, error: null }),
        ]);
        if (error) {
          console.error("Post signed URL error:", error);
          return null;
        }
        return {
          id: media.id,
          post_id: media.post_id,
          media_type: media.media_type as "photo" | "video",
          position: media.position,
          url: data.signedUrl,
          posterUrl: posterResult.data?.signedUrl || null,
        };
      })
    );

    const mediaByPost = new Map<string, PostMedia[]>();

    signedMediaRows.forEach((media) => {
      if (!media) return;

      const current = mediaByPost.get(media.post_id) || [];

      current.push({
        id: media.id,
        media_type: media.media_type,
        position: media.position,
        url: media.url,
        posterUrl: media.posterUrl,
      });

      mediaByPost.set(media.post_id, current);
    });

    const [
      authorResult,
      likeResult,
      dislikeResult,
      commentResult,
      savedResult,
      repostResult,
    ] = await Promise.all([
      supabase.rpc("get_post_authors", { user_ids: authorIds }),
      supabase.from("post_likes").select("post_id, user_id").in("post_id", postIds),
      supabase.from("post_dislikes").select("post_id, user_id").in("post_id", postIds),
      supabase
        .from("comments")
        .select("id, post_id, user_id, content, created_at, parent_comment_id")
        .in("post_id", postIds)
        .order("created_at", { ascending: true }),
      supabase
        .from("saved_posts")
        .select("post_id")
        .eq("user_id", currentUserId)
        .in("post_id", postIds),
      supabase.from("reposts").select("post_id, user_id").in("post_id", postIds),
    ]);

    if (authorResult.error) throw authorResult.error;
    if (likeResult.error) throw likeResult.error;
    if (dislikeResult.error) throw dislikeResult.error;
    if (commentResult.error) throw commentResult.error;
    if (savedResult.error) throw savedResult.error;
    if (repostResult.error) throw repostResult.error;

    const authors = (authorResult.data || []) as Author[];
    const authorMap = new Map(authors.map((author) => [author.id, author]));

    const likes = likeResult.data || [];
    const dislikes = dislikeResult.data || [];
    const commentRows = commentResult.data || [];
    const commentIds = commentRows.map((comment) => comment.id);
    let commentLikeRows: Array<{ comment_id: string; user_id: string }> = [];
    if (commentIds.length > 0) {
      const { data: commentLikeData, error: commentLikeError } = await supabase
        .from("comment_likes")
        .select("comment_id, user_id")
        .in("comment_id", commentIds);
      if (commentLikeError) throw commentLikeError;
      commentLikeRows = commentLikeData || [];
    }
    const savedRows = savedResult.data || [];
    const repostRows = repostResult.data || [];

    const commentAuthorIds = [
      ...new Set(commentRows.map((comment) => comment.user_id)),
    ];

    let commentAuthors: Author[] = [];

    if (commentAuthorIds.length > 0) {
      const { data, error } = await supabase.rpc("get_post_authors", {
        user_ids: commentAuthorIds,
      });

      if (error) throw error;
      commentAuthors = (data || []) as Author[];
    }

    const commentAuthorMap = new Map(
      commentAuthors.map((author) => [author.id, author])
    );

    const mappedComments: Comment[] = commentRows.map((comment) => {
      const author = commentAuthorMap.get(comment.user_id);

      return {
        ...comment,
        authorName: author?.full_name || "BharatGram Member",
        username: author?.username || "member",
        likes: commentLikeRows.filter((like) => like.comment_id === comment.id).length,
        liked: commentLikeRows.some((like) => like.comment_id === comment.id && like.user_id === currentUserId),
      };
    });

    const mappedPosts: Post[] = rows.map((post) => {
      const author = authorMap.get(post.user_id);
      const postLikes = likes.filter((like) => like.post_id === post.id);
      const postDislikes = dislikes.filter(
        (item) => item.post_id === post.id
      );
      const postReshares = repostRows.filter(
        (item) => item.post_id === post.id
      );

      return {
        ...post,
        authorName: author?.full_name || "BharatGram Member",
        username: author?.username || "member",
        avatarUrl: author?.avatar_url || "",
        likes: Math.max(0, postLikes.length - postDislikes.length),
        dislikes: postDislikes.length,
        reshares: postReshares.length,
        comments: mappedComments.filter(
          (comment) => comment.post_id === post.id
        ),
        // A Dislike is the active visible reaction, but an earlier Like
        // record is retained so one Dislike offsets exactly one displayed Like.
        liked:
          !postDislikes.some((item) => item.user_id === currentUserId) &&
          postLikes.some((item) => item.user_id === currentUserId),
        disliked: postDislikes.some(
          (item) => item.user_id === currentUserId
        ),
        saved: savedRows.some((item) => item.post_id === post.id),
        reposted: postReshares.some(
          (item) => item.user_id === currentUserId
        ),
        media: mediaByPost.get(post.id) || [],
        audioUrl: postAssetMap.get(post.id)?.audioUrl || null,
        overlayUrl: postAssetMap.get(post.id)?.overlayUrl || null,
        editorSettings: (post.editor_settings || {}) as Record<string, unknown>,
      };
    });

    setPosts(mappedPosts);
  }, []);

  useEffect(() => {
    if (!userId) return;
    const channel = supabase
      .channel("feed-comment-activity-" + userId)
      .on("postgres_changes", { event: "*", schema: "public", table: "comments" }, () => {
        void refreshFeed(userId).catch((error) => console.error("Realtime comment refresh error:", error));
      })
      .on("postgres_changes", { event: "*", schema: "public", table: "comment_likes" }, () => {
        void refreshFeed(userId).catch((error) => console.error("Realtime comment-like refresh error:", error));
      })
      .subscribe();
    return () => { void supabase.removeChannel(channel); };
  }, [userId, refreshFeed]);

  const refreshStories = useCallback(async () => {
    setStoryLoading(true);

    try {
      const now = new Date().toISOString();

      const { data: storyRows, error: storyError } = await supabase
        .from("stories")
        .select(
          "id, user_id, created_at, published_at, expires_at, story_type, text_content, background_style, overlays_json"
        )
        .eq("is_published", true)
        .gt("expires_at", now)
        .order("published_at", { ascending: true });

      if (storyError) throw storyError;

      const rows = storyRows || [];

      if (rows.length === 0) {
        setStories([]);
        setViewedStoryIds([]);
        return;
      }

      const storyIds = rows.map((story) => story.id);
      const authorIds = [...new Set(rows.map((story) => story.user_id))];

      const [mediaResult, authorResult, viewsResult] = await Promise.all([
        supabase
          .from("story_media")
          .select("id, story_id, media_type, storage_path, position")
          .in("story_id", storyIds)
          .order("position", { ascending: true }),
        supabase.rpc("get_post_authors", { user_ids: authorIds }),
        supabase
          .from("story_views")
          .select("story_id")
          .eq("viewer_id", userId),
      ]);

      if (mediaResult.error) throw mediaResult.error;
      if (authorResult.error) throw authorResult.error;

      // A view-query error should not prevent the Stories feed from loading.
      const viewedIds = viewsResult.error
        ? []
        : (viewsResult.data || []).map((item) => item.story_id);

      setViewedStoryIds(viewedIds);

      const authors = (authorResult.data || []) as Author[];
      const authorMap = new Map(authors.map((author) => [author.id, author]));
      const mediaRowsForStories = mediaResult.data || [];

      const signedMedia = await Promise.all(
        mediaRowsForStories.map(async (media) => {
          const { data, error } = await supabase.storage
            .from("stories")
            .createSignedUrl(media.storage_path, 60 * 60);

          if (error) {
            console.error("Story signed URL error:", error);
            return null;
          }

          return { ...media, url: data.signedUrl } as StoryMedia;
        })
      );

      const validMedia = signedMedia.filter(
        (media): media is StoryMedia => media !== null
      );

      const mappedStories: Story[] = rows
        .map((story) => {
          const author = authorMap.get(story.user_id);

          return {
            ...story,
            story_type: story.story_type || "media",
            text_content: story.text_content || null,
            background_style: story.background_style || "tricolour",
            overlays_json: story.overlays_json || [],
            authorName: author?.full_name || "BharatGram Member",
            username: author?.username || "member",
            avatarUrl: author?.avatar_url || "",
            media: validMedia.filter(
              (media) => media.story_id === story.id
            ),
          };
        })
        .filter((story) =>
          story.story_type === "text"
            ? Boolean(story.text_content?.trim())
            : story.media.length > 0
        )
        .filter(
          (story) =>
            story.user_id === userId ||
            followingUserIds.includes(story.user_id)
        );

      const grouped = new Map<string, StoryGroup>();

      mappedStories.forEach((story) => {
        const existing = grouped.get(story.user_id);

        if (existing) {
          existing.stories.push(story);
          existing.hasUnseen =
            existing.hasUnseen || !viewedIds.includes(story.id);
        } else {
          grouped.set(story.user_id, {
            user_id: story.user_id,
            authorName: story.authorName,
            username: story.username,
            avatarUrl: story.avatarUrl,
            stories: [story],
            hasUnseen: !viewedIds.includes(story.id),
          });
        }
      });

      // Put creators with the newest active Story first in the horizontal row.
      const groups = Array.from(grouped.values()).sort((a, b) => {
        const aLatest = new Date(
          a.stories[a.stories.length - 1].published_at
        ).getTime();

        const bLatest = new Date(
          b.stories[b.stories.length - 1].published_at
        ).getTime();

        return bLatest - aLatest;
      });

      setStories(groups);
    } finally {
      setStoryLoading(false);
    }
  }, [userId, followingUserIds]);

  useEffect(() => {
    let active = true;

    async function loadFeed() {
      try {
        const { data, error } = await supabase.auth.getUser();

        if (error || !data.user) {
          router.replace("/login");
          return;
        }

        const currentUser = data.user;

        // Official BharatGram account does not need to follow itself.
        const officialAccountId = "438a3ca2-8c7a-4fc0-bf5f-4cee61f283d2";

        if (currentUser.id !== officialAccountId) {
          const { data: completion, error: completionError } =
            await supabase
              .from("onboarding_completions")
              .select("user_id")
              .eq("user_id", currentUser.id)
              .maybeSingle();

          if (completionError) {
            throw completionError;
          }

          if (!active) return;

          if (!completion) {
            router.replace("/follow-official");
            return;
          }
        }

        const { data: profile, error: profileError } = await supabase
          .from("profiles")
          .select("full_name, username, avatar_url")
          .eq("id", currentUser.id)
          .maybeSingle();

        if (profileError) throw profileError;
        if (!active) return;

        const name =
          profile?.full_name ||
          currentUser.user_metadata?.full_name ||
          "BharatGram Member";

        setUserId(currentUser.id);
        setUserName(name);
        setUserUsername(
          profile?.username ||
            currentUser.user_metadata?.username ||
            "member"
        );
        setUserAvatar(profile?.avatar_url || "");

        await refreshFeed(currentUser.id);
      } catch (error) {
        console.error("BharatGram Feed loading error:", error);

        if (active) {
          showNotice(
            error instanceof Error
              ? error.message
              : "Unable to load the Feed. Please refresh."
          );
        }
      } finally {
        if (active) setLoading(false);
      }
    }

    loadFeed();

    return () => {
      active = false;
    };
  }, [refreshFeed, router, showNotice]);

  useEffect(() => {
    if (!userId) return;

    const timer = window.setTimeout(() => {
      refreshStories().catch((error) => {
        console.error("Stories loading error:", error);
        showNotice(
          error instanceof Error ? error.message : "Unable to load Stories."
        );
      });
    }, 0);

    return () => {
      window.clearTimeout(timer);
    };
  }, [userId, refreshStories, showNotice]);

  useEffect(() => {
    return () => {
      storyFiles.forEach((item) => URL.revokeObjectURL(item.previewUrl));
    };
  }, [storyFiles]);

  // Open the existing Story creator.
  function openStoryComposer() {
    setStoryMode("media");
    setStoryComposerOpen(true);
  }

  // Open the post creator in the requested mode.
  function openPostComposer() {
    setComposerOpen(true);
  }

  function closeStoryComposer() {
    if (storyPublishing) return;

    storyFiles.forEach((item) => URL.revokeObjectURL(item.previewUrl));
    setStoryFiles([]);
    setStoryText("");
    setStoryComposerOpen(false);
  }

  function handleStoryFiles(event: ChangeEvent<HTMLInputElement>) {
    const files = Array.from(event.target.files || []);
    if (files.length === 0) return;

    const allowedTypes = [
      "image/jpeg",
      "image/png",
      "image/webp",
      "video/mp4",
      "video/quicktime",
      "video/webm",
    ];

    const maximumSize = 50 * 1024 * 1024;
    const validFiles: SelectedStoryFile[] = [];

    for (const file of files) {
      if (!allowedTypes.includes(file.type)) {
        showNotice(`${file.name}: This file type is not supported.`);
        continue;
      }

      if (file.size > maximumSize) {
        showNotice(`${file.name}: The maximum file size is 50 MB.`);
        continue;
      }

      validFiles.push({
        file,
        previewUrl: URL.createObjectURL(file),
        mediaType: file.type.startsWith("video/") ? "video" : "photo",
      });
    }

    setStoryFiles((current) => [...current, ...validFiles]);
    event.target.value = "";
  }

  function removeStoryFile(index: number) {
    setStoryFiles((current) => {
      const item = current[index];

      if (item) URL.revokeObjectURL(item.previewUrl);

      return current.filter((_, currentIndex) => currentIndex !== index);
    });
  }

  async function publishStory() {
    if (!userId || storyPublishing) return;

    if (storyMode === "media" && storyFiles.length === 0) {
      showNotice("Please choose at least one photo or video.");
      return;
    }

    if (storyMode === "text" && !storyText.trim()) {
      showNotice("Please write something for your text Story.");
      return;
    }

    setStoryPublishing(true);

    let storyId = "";
    const uploadedPaths: string[] = [];

    try {
      const storyInsert: Record<string, unknown> = {
        user_id: userId,
        is_published: false,
        story_type: storyMode,
      };

      if (storyMode === "text") {
        storyInsert.text_content = storyText.trim();
        storyInsert.background_style = storyBackground;
      }

      const { data: story, error: storyError } = await supabase
        .from("stories")
        .insert(storyInsert)
        .select("id")
        .single();

      if (storyError) throw storyError;

      storyId = story.id;

      if (storyMode === "media") {
        const mediaRecords: {
          story_id: string;
          media_type: "photo" | "video";
          storage_path: string;
          position: number;
        }[] = [];

        for (let index = 0; index < storyFiles.length; index++) {
          const selected = storyFiles[index];
          const safeName = selected.file.name.replace(
            /[^a-zA-Z0-9._-]/g,
            "_"
          );

          const uniqueName = `${Date.now()}-${index}-${safeName}`;
          const storagePath = `${userId}/${storyId}/${uniqueName}`;

          const { error: uploadError } = await supabase.storage
            .from("stories")
            .upload(storagePath, selected.file, {
              contentType: selected.file.type,
              upsert: false,
            });

          if (uploadError) throw uploadError;

          uploadedPaths.push(storagePath);

          mediaRecords.push({
            story_id: storyId,
            media_type: selected.mediaType,
            storage_path: storagePath,
            position: index,
          });
        }

        const { error: mediaError } = await supabase
          .from("story_media")
          .insert(mediaRecords);

        if (mediaError) throw mediaError;
      }

      const { error: publishError } = await supabase
        .from("stories")
        .update({ is_published: true })
        .eq("id", storyId)
        .eq("user_id", userId);

      if (publishError) throw publishError;

      await refreshStories();

      storyFiles.forEach((item) => URL.revokeObjectURL(item.previewUrl));
      setStoryFiles([]);
      setStoryText("");
      setStoryComposerOpen(false);

      showNotice("Your Story has been published!");
    } catch (error) {
      console.error("Story publishing error:", error);

      if (uploadedPaths.length > 0) {
        const { error: cleanupError } = await supabase.storage
          .from("stories")
          .remove(uploadedPaths);

        if (cleanupError) {
          console.error("Story file cleanup error:", cleanupError);
        }
      }

      if (storyId) {
        const { error: deleteError } = await supabase
          .from("stories")
          .delete()
          .eq("id", storyId)
          .eq("user_id", userId);

        if (deleteError) {
          console.error("Story draft cleanup error:", deleteError);
        }
      }

      showNotice(
        error instanceof Error
          ? error.message
          : "Unable to publish your Story. Please try again."
      );
    } finally {
      setStoryPublishing(false);
    }
  }

  function openStoryViewer(groupIndex: number) {
    openHistoryOverlay("story-viewer");
    setActiveStoryGroup(groupIndex);
    setActiveStoryIndex(0);
    setActiveMediaIndex(0);
  }

  function getCurrentStory() {
    if (activeStoryGroup === null) return null;

    return stories[activeStoryGroup]?.stories[activeStoryIndex] || null;
  }

  async function recordStoryEvent(story: Story, eventType: string) {
    if (!userId || story.user_id === userId) return;

    const { error } = await supabase.from("story_events").insert({
      story_id: story.id,
      actor_id: userId,
      event_type: eventType,
      event_data: {},
    });

    if (error) {
      console.error(
        `Story event recording error (${eventType}):`,
        error
      );
    }
  }

  function closeStoryViewer(recordExit = true) {
    dismissHistoryOverlay("story-viewer", () => {
      const story = getCurrentStory();
      if (recordExit && story) void recordStoryEvent(story, "story_exit");
      setActiveStoryGroup(null);
      setActiveStoryIndex(0);
      setActiveMediaIndex(0);
    });
  }

  function nextStory() {
    if (activeStoryGroup === null) return;

    const group = stories[activeStoryGroup];
    const story = group?.stories[activeStoryIndex];

    if (!group || !story) return;

    void recordStoryEvent(story, "story_forward");

    if (
      story.story_type === "media" &&
      activeMediaIndex < story.media.length - 1
    ) {
      setActiveMediaIndex((index) => index + 1);
      return;
    }

    void recordStoryEvent(story, "story_complete");

    if (activeStoryIndex < group.stories.length - 1) {
      setActiveStoryIndex((index) => index + 1);
      setActiveMediaIndex(0);
      return;
    }

    if (activeStoryGroup < stories.length - 1) {
      setActiveStoryGroup((index) => (index === null ? null : index + 1));
      setActiveStoryIndex(0);
      setActiveMediaIndex(0);
      return;
    }

    closeStoryViewer(false);
  }

  function previousStory() {
    if (activeStoryGroup === null) return;

    const group = stories[activeStoryGroup];
    const story = group?.stories[activeStoryIndex];

    if (!group || !story) return;

    void recordStoryEvent(story, "story_back");

    if (story.story_type === "media" && activeMediaIndex > 0) {
      setActiveMediaIndex((index) => index - 1);
      return;
    }

    if (activeStoryIndex > 0) {
      const previous = group.stories[activeStoryIndex - 1];

      setActiveStoryIndex((index) => index - 1);
      setActiveMediaIndex(
        previous?.story_type === "media"
          ? Math.max(0, previous.media.length - 1)
          : 0
      );

      return;
    }

    if (activeStoryGroup > 0) {
      const previousGroup = stories[activeStoryGroup - 1];
      const lastStoryIndex = Math.max(
        0,
        (previousGroup?.stories.length || 1) - 1
      );
      const previous = previousGroup?.stories[lastStoryIndex];

      setActiveStoryGroup((index) =>
        index === null ? null : index - 1
      );
      setActiveStoryIndex(lastStoryIndex);
      setActiveMediaIndex(
        previous?.story_type === "media"
          ? Math.max(0, previous.media.length - 1)
          : 0
      );
    }
  }

  // Record one impression per Story per viewing session.
  useEffect(() => {
    const story = getCurrentStory();

    if (!story || !userId || story.user_id === userId) return;

    if (trackedStoryImpressions.current.has(story.id)) return;

    trackedStoryImpressions.current.add(story.id);

    void recordStoryEvent(story, "story_impression");
  }, [activeStoryGroup, activeStoryIndex, userId, stories]);

  // Record a view when a Story becomes active.
  useEffect(() => {
    const story = getCurrentStory();

    if (!story || !userId || story.user_id === userId) return;

    let cancelled = false;

    async function recordView() {
      const { error } = await supabase.from("story_views").insert({
        story_id: story!.id,
        viewer_id: userId,
      });

      // A duplicate view is normal: the viewer has already seen this Story.
      if (error && error.code !== "23505") {
        console.error("Story view recording error:", error);
        return;
      }

      if (!cancelled) {
        setViewedStoryIds((current) =>
          current.includes(story!.id)
            ? current
            : [...current, story!.id]
        );
      }
    }

    recordView();

    return () => {
      cancelled = true;
    };
  }, [activeStoryGroup, activeStoryIndex, userId, stories]);

  async function toggleLike(post: Post) {
    if (!userId || busyPost) return;

    const wasLiked = post.liked;
    const wasDisliked = post.disliked;
    // Likes show the net score: each dislike offsets one like. Switching
    // from Dislike to Like therefore reverses the dislike and adds a like.
    const optimisticLikes = Math.max(
      0,
      post.likes + (wasLiked ? -1 : wasDisliked ? 2 : 1)
    );
    const optimisticDislikes = Math.max(
      0,
      post.dislikes - (wasDisliked ? 1 : 0)
    );

    // Update the feed and any open full-screen viewer immediately.
    setPosts((current) =>
      current.map((item) =>
        item.id === post.id
          ? {
              ...item,
              liked: !wasLiked,
              disliked: wasDisliked ? false : item.disliked,
              likes: optimisticLikes,
              dislikes: optimisticDislikes,
            }
          : item
      )
    );
    setBusyPost(post.id);

    try {
      if (wasLiked) {
        const { error } = await supabase
          .from("post_likes")
          .delete()
          .eq("post_id", post.id)
          .eq("user_id", userId);

        if (error) throw error;
      } else {
        // When switching from Dislike, remove that offset and ensure a Like
        // record exists. Upsert avoids a duplicate if an earlier Like was kept.
        if (wasDisliked) {
          const { error: removeDislikeError } = await supabase
            .from("post_dislikes")
            .delete()
            .eq("post_id", post.id)
            .eq("user_id", userId);
          if (removeDislikeError) throw removeDislikeError;
        }

        const { error } = await supabase.from("post_likes").upsert(
          { post_id: post.id, user_id: userId },
          { onConflict: "post_id,user_id", ignoreDuplicates: true }
        );

        if (error) throw error;
      }
    } catch (error) {
      console.error("Like error:", error);
      setPosts((current) =>
        current.map((item) =>
          item.id === post.id
            ? {
                ...item,
                liked: wasLiked,
                disliked: wasDisliked,
                likes: post.likes,
                dislikes: post.dislikes,
              }
            : item
        )
      );
      showNotice("Unable to update your like. Please try again.");
    } finally {
      setBusyPost("");
    }
  }

  async function toggleDislike(post: Post) {
    if (!userId || busyPost) return;

    const wasDisliked = post.disliked;
    const wasLiked = post.liked;
    // Each Dislike offsets exactly one displayed Like. Keep any earlier
    // Like row in storage; the Dislike becomes the active visible reaction.
    const optimisticLikes = Math.max(
      0,
      post.likes + (wasDisliked ? 1 : -1)
    );
    const optimisticDislikes = Math.max(
      0,
      post.dislikes + (wasDisliked ? -1 : 1)
    );

    // Update the feed and any open full-screen viewer immediately.
    setPosts((current) =>
      current.map((item) =>
        item.id === post.id
          ? {
              ...item,
              liked: wasLiked ? false : item.liked,
              disliked: !wasDisliked,
              likes: optimisticLikes,
              dislikes: optimisticDislikes,
            }
          : item
      )
    );
    setBusyPost(post.id);

    try {
      if (wasDisliked) {
        const { error } = await supabase
          .from("post_dislikes")
          .delete()
          .eq("post_id", post.id)
          .eq("user_id", userId);

        if (error) throw error;
      } else {
        const { error } = await supabase.from("post_dislikes").insert({
          post_id: post.id,
          user_id: userId,
        });

        if (error) throw error;
      }
    } catch (error) {
      console.error("Dislike error:", error);
      setPosts((current) =>
        current.map((item) =>
          item.id === post.id
            ? {
                ...item,
                liked: wasLiked,
                disliked: wasDisliked,
                likes: post.likes,
                dislikes: post.dislikes,
              }
            : item
        )
      );
      showNotice("Unable to update your dislike. Please try again.");
    } finally {
      setBusyPost("");
    }
  }

  async function toggleSave(post: Post) {
    if (!userId || busyPost) return;

    setBusyPost(post.id);

    try {
      if (post.saved) {
        const { error } = await supabase
          .from("saved_posts")
          .delete()
          .eq("post_id", post.id)
          .eq("user_id", userId);

        if (error) throw error;
      } else {
        const { error } = await supabase.from("saved_posts").insert({
          post_id: post.id,
          user_id: userId,
        });

        if (error) throw error;
      }

      await refreshFeed(userId);

      showNotice(post.saved ? "Post removed from saved." : "Post saved!");
    } catch (error) {
      console.error("Save post error:", error);
      showNotice("Unable to update saved posts.");
    } finally {
      setBusyPost("");
    }
  }

  async function toggleReshare(post: Post) {
    if (!userId || busyPost) return;

    setBusyPost(post.id);

    try {
      if (post.reposted) {
        const { error } = await supabase
          .from("reposts")
          .delete()
          .eq("post_id", post.id)
          .eq("user_id", userId);

        if (error) throw error;
      } else {
        const { error } = await supabase.from("reposts").insert({
          post_id: post.id,
          user_id: userId,
        });

        if (error) throw error;
      }

      await refreshFeed(userId);
      showNotice(post.reposted ? "Reshare removed." : "Post reshared!");
    } catch (error) {
      console.error("Reshare error:", error);
      showNotice("Unable to update your reshare.");
    } finally {
      setBusyPost("");
    }
  }

  async function publishComment(postId: string, parentCommentId?: string) {
    const content = (parentCommentId ? replyText[parentCommentId] || "" : commentText[postId] || "").trim();
    if (!content || !userId || busyPost) return;
    setBusyPost(postId);
    try {
      const { error } = await supabase.from("comments").insert({
        post_id: postId, user_id: userId, content,
        ...(parentCommentId ? { parent_comment_id: parentCommentId } : {}),
      });
      if (error) throw error;
      if (parentCommentId) {
        setReplyText((current) => ({ ...current, [parentCommentId]: "" }));
        setReplyComposerOpen((current) => ({ ...current, [parentCommentId]: false }));
        setExpandedCommentThreads((current) => ({ ...current, [parentCommentId]: true }));
      } else {
        setCommentText((current) => ({ ...current, [postId]: "" }));
      }
      await refreshFeed(userId);
      showNotice(parentCommentId ? "Reply published!" : "Comment published!");
    } catch (error) {
      console.error("Comment error:", error);
      showNotice(parentCommentId ? "Unable to publish your reply." : "Unable to publish your comment.");
    } finally { setBusyPost(""); }
  }

  async function toggleCommentLike(comment: Comment, postId: string) {
    if (!userId || busyPost) return;
    setBusyPost(postId);
    try {
      if (comment.liked) {
        const { error } = await supabase.from("comment_likes").delete().eq("comment_id", comment.id).eq("user_id", userId);
        if (error) throw error;
      } else {
        const { error } = await supabase.from("comment_likes").insert({ comment_id: comment.id, user_id: userId });
        if (error) throw error;
      }
      await refreshFeed(userId);
    } catch (error) {
      console.error("Comment like error:", error);
      showNotice("Unable to update this comment's like.");
    } finally { setBusyPost(""); }
  }

  function renderCommentTree(comment: Comment, postId: string, depth = 0): ReactNode {
    const children = posts.find((post) => post.id === postId)?.comments.filter((item) => item.parent_comment_id === comment.id) || [];
    const expanded = Boolean(expandedCommentThreads[comment.id]);
    return (
      <div key={comment.id} className="min-w-0" style={{ marginLeft: depth === 0 ? 0 : Math.min(depth, 5) * 14 }}>
        <div className="rounded-xl bg-white/80 px-3 py-2">
          <div className="flex items-start gap-2">
            <div className="min-w-0 flex-1 text-sm">
              <span className="font-bold text-slate-800">{comment.authorName}</span>{" "}
              <span className="break-words text-slate-700">{comment.content}</span>
              <p className="mt-1 text-[11px] text-slate-400">{timeAgo(comment.created_at)}</p>
            </div>
            <button type="button" onClick={() => void toggleCommentLike(comment, postId)} disabled={busyPost === postId} aria-label={comment.liked ? "Unlike comment" : "Like comment"} aria-pressed={comment.liked} className={"flex shrink-0 items-center gap-1 rounded-full px-2 py-1 text-xs transition " + (comment.liked ? "text-rose-600" : "text-slate-500 hover:text-rose-600")}>
              <span className="text-base leading-none">{comment.liked ? "♥" : "♡"}</span><span>{comment.likes}</span>
            </button>
          </div>
          <div className="mt-2 flex items-center gap-3 text-[11px] font-semibold text-slate-500">
            <button type="button" onClick={() => setReplyComposerOpen((current) => ({ ...current, [comment.id]: !current[comment.id] }))} className="hover:text-green-700">Reply</button>
            {children.length > 0 && <button type="button" onClick={() => setExpandedCommentThreads((current) => ({ ...current, [comment.id]: !current[comment.id] }))} className="text-green-700 hover:text-green-800">{expanded ? "Hide replies" : "View " + children.length + (children.length === 1 ? " reply" : " replies")}</button>}
          </div>
          {replyComposerOpen[comment.id] && (
            <form onSubmit={(event) => { event.preventDefault(); void publishComment(postId, comment.id); }} className="mt-3 flex gap-2">
              <input value={replyText[comment.id] || ""} onChange={(event) => setReplyText((current) => ({ ...current, [comment.id]: event.target.value }))} placeholder={"Reply to " + comment.authorName + "..."} maxLength={2000} className="min-w-0 flex-1 rounded-full border border-slate-200 bg-white px-3 py-2 text-xs outline-none focus:border-green-600" />
              <button type="submit" disabled={busyPost === postId || !(replyText[comment.id] || "").trim()} className="rounded-full bg-green-700 px-3 py-2 text-xs font-bold text-white disabled:opacity-50">Send</button>
            </form>
          )}
        </div>
        {expanded && children.length > 0 && <div className="mt-2 space-y-2 border-l-2 border-green-100 pl-2">{children.map((child) => renderCommentTree(child, postId, depth + 1))}</div>}
      </div>
    );
  }

  function sharePost(postId: string) {
    if (shareMenuPostId === postId) {
      dismissHistoryOverlay(`share:${postId}`, () => setShareMenuPostId(null));
      return;
    }
    if (shareMenuPostId) dismissHistoryOverlay(`share:${shareMenuPostId}`, () => setShareMenuPostId(null));
    openHistoryOverlay(`share:${postId}`);
    setShareMenuPostId(postId);
  }

  async function shareWithDevice(postId: string) {
    const url = `${window.location.origin}/feed#post-${postId}`;

    if (!navigator.share) {
      showNotice("Your browser does not support the device share menu. Copy the post link to share it.");
      return;
    }

    try {
      await navigator.share({
        title: "BharatGram",
        text: "Check out this post on BharatGram!",
        url,
      });
      setShareMenuPostId(null);
    } catch (error) {
      if (!(error instanceof Error && error.name === "AbortError")) {
        showNotice("Unable to open your device share options.");
      }
    }
  }

  async function copyPostLink(postId: string) {
    const url = `${window.location.origin}/feed#post-${postId}`;
    try {
      await navigator.clipboard.writeText(url);
      setShareMenuPostId(null);
      showNotice("Post link copied!");
    } catch {
      showNotice(url);
    }
  }


  function toggleComments(postId: string) {
    if (commentOpen.includes(postId)) {
      dismissHistoryOverlay(`comments:${postId}`, () =>
        setCommentOpen((current) => current.filter((id) => id !== postId))
      );
      return;
    }
    openHistoryOverlay(`comments:${postId}`);
    setCommentOpen((current) => [...current, postId]);
  }

  const inputClass =
    "w-full rounded-xl border border-slate-200 bg-white px-4 py-3 text-slate-900 outline-none focus:border-green-600 focus:ring-2 focus:ring-green-100";

  const currentStoryGroup =
    activeStoryGroup === null ? null : stories[activeStoryGroup];

  const currentStory =
    currentStoryGroup?.stories[activeStoryIndex] || null;

  const currentStoryMedia =
    currentStory?.story_type === "media"
      ? currentStory.media[activeMediaIndex] || null
      : null;

  const currentStorySegments =
    currentStory?.story_type === "media"
      ? currentStory.media.length
      : 1;

  const visiblePosts = posts.filter((post) =>
    feedTab === "following"
      ? followingUserIds.includes(post.user_id) || post.user_id === userId
      : post.saved
  );

  return (
    <main className="feed-redesign min-h-screen bg-transparent pb-20 text-slate-900 lg:pb-8">
      <header className="bharat-mobile-header sticky top-0 z-40 border-b border-white/60 bg-white/85 backdrop-blur-xl">
        <div className="mx-auto grid h-14 max-w-7xl grid-cols-[1fr_auto_1fr] items-center px-3 md:h-16 md:px-4 lg:px-8">
          <div className="flex items-center justify-self-start">
            <button
              type="button"
              onClick={() => openPostComposer()}
              className="flex h-9 w-9 items-center justify-center rounded-full text-3xl font-medium leading-none text-slate-900 hover:bg-slate-100"
              aria-label="Create"
            >
              ＋
            </button>
          </div>

          <div className="flex items-center gap-1 justify-self-center">
            <Link href="/feed" className="whitespace-nowrap text-xl font-black tracking-tight sm:text-2xl">
              <span className="text-orange-600">Bharat</span>
              <span className="text-green-700">Gram</span>
            </Link>
            <div className="relative" ref={feedMenuRef}>
              <button
                type="button"
                onClick={() => setFeedMenuOpen((open) => !open)}
                aria-expanded={feedMenuOpen}
                aria-label="Choose feed"
                className="ml-0.5 flex h-7 w-6 items-center justify-center rounded-full text-slate-800 hover:bg-slate-100"
              >
                <svg aria-hidden="true" viewBox="0 0 20 20" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="m5.5 7.5 4.5 4.5 4.5-4.5" /></svg>
              </button>
              {feedMenuOpen && (
                <div className="absolute left-0 top-10 z-[90] w-44 overflow-hidden rounded-xl border border-slate-200 bg-white py-1 shadow-xl">
                  <button
                    type="button"
                    onClick={() => { setFeedTab("following"); setFeedMenuOpen(false); }}
                    className={`block w-full px-4 py-3 text-left text-sm ${feedTab === "following" ? "font-bold text-green-700" : "text-slate-700 hover:bg-slate-50"}`}
                  >
                    Following
                  </button>
                  <button
                    type="button"
                    onClick={() => { setFeedTab("favorites"); setFeedMenuOpen(false); }}
                    className={`block w-full px-4 py-3 text-left text-sm ${feedTab === "favorites" ? "font-bold text-green-700" : "text-slate-700 hover:bg-slate-50"}`}
                  >
                    Favorites
                  </button>
                  <div className="my-1 border-t border-slate-100" />
                  <button
                    type="button"
                    onClick={shareBharatGram}
                    className="block w-full px-4 py-3 text-left text-sm font-semibold text-green-700 hover:bg-green-50"
                  >
                    Share BharatGram
                  </button>
                </div>
              )}
            </div>
          </div>

          <div className="flex items-center justify-self-end">
            <Link
              href="/notifications"
              className="relative flex h-9 w-9 items-center justify-center rounded-full text-slate-900 hover:bg-slate-100"
              aria-label={unreadNotificationCount ? `Notifications, ${unreadNotificationCount} unread` : "Notifications"}
            >
              <svg aria-hidden="true" viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round"><path d="M20.8 8.8c0 4.1-8.8 10-8.8 10S3.2 12.9 3.2 8.8A4.7 4.7 0 0 1 12 6.4a4.7 4.7 0 0 1 8.8 2.4Z" /></svg>
              {unreadNotificationCount > 0 && (
                <span className="absolute -right-0.5 -top-0.5 flex h-[17px] min-w-[17px] items-center justify-center rounded-full border-2 border-white bg-rose-600 px-1 text-[9px] font-bold leading-none text-white">
                  {unreadNotificationCount > 99 ? "99+" : unreadNotificationCount}
                </span>
              )}
            </Link>
          </div>
        </div>
      </header>

      {notice && (
        <div
          role="status"
          className="fixed left-1/2 top-20 z-[100] max-w-[90%] -translate-x-1/2 rounded-full bg-slate-900 px-5 py-3 text-center text-sm font-medium text-white shadow-xl"
        >
          {notice}
        </div>
      )}

      <div className="feed-redesign-grid">
        {/* DESKTOP SIDEBAR */}
        <aside className="feed-desktop-sidebar hidden lg:block">
          <nav className="feed-redesign-nav feed-instagram-sidebar" aria-label="Main navigation">
            <Link href="/feed" className="feed-desktop-brand feed-sidebar-brand" aria-label="BharatGram home">
              <span className="feed-sidebar-logo">B</span>
              <span className="feed-sidebar-wordmark"><span className="text-orange-600">Bharat</span><span className="text-green-700">Gram</span></span>
            </Link>

            <div className="feed-sidebar-primary">
              {[
                ["⌂", "Home", "/feed"],
                ["⌕", "Search", "#"],
                ["▣", "Reels", "#"],
                ["✉", "Messages", "/messages"],
                ["♡", "Notifications", "#"],
                ["＋", "Create", "#"],
                ["♙", "Profile", "/profile"],
              ].map(([icon, label, href]) => (
                <a
                  key={label}
                  href={href}
                  onClick={(event) => {
                    if (href === "#") {
                      event.preventDefault();
                      if (label === "Create") openPostComposer();
                      else showNotice(`${label} is coming soon.`);
                    }
                  }}
                  className={`feed-sidebar-item ${label === "Home" ? "is-active" : ""}`}
                  aria-label={label}
                >
                  <span className="feed-sidebar-icon">{icon}</span>
                  <span className="feed-sidebar-label">{label}</span>
                  {label === "Messages" && unreadMessageCount > 0 && <span className="ml-auto rounded-full bg-rose-600 px-2 py-0.5 text-[10px] font-bold leading-none text-white" aria-label={`${unreadMessageCount} unread messages`}>{unreadMessageCount > 99 ? "99+" : unreadMessageCount}</span>}
                </a>
              ))}
            </div>

            <div className="feed-sidebar-secondary">
              <button type="button" className="feed-sidebar-item" onClick={() => showNotice("Professional Dashboard is coming soon.")}>
                <span className="feed-sidebar-icon">▤</span><span className="feed-sidebar-label">Professional dashboard</span>
              </button>
              <button type="button" className="feed-sidebar-item" onClick={() => showNotice("Settings are coming soon.")}>
                <span className="feed-sidebar-icon">⚙</span><span className="feed-sidebar-label">Settings</span>
              </button>
              <details className="feed-sidebar-more">
                <summary className="feed-sidebar-item">
                  <span className="feed-sidebar-icon">☰</span><span className="feed-sidebar-label">More</span>
                </summary>
                <div className="feed-sidebar-more-menu">
                  <button type="button" onClick={() => showNotice("Settings are coming soon.")}>Settings</button>
                  <button type="button" onClick={() => showNotice("About BharatGram")}>About BharatGram</button>
                  <button type="button" onClick={() => showNotice("Help is coming soon.")}>Help</button>
                </div>
              </details>
            </div>
          </nav>
        </aside>

        {/* MAIN FEED */}
        <section className="min-w-0 space-y-6">
          {/* STORY CIRCLES */}
          <div className="rounded-2xl border border-white/70 bg-white/80 p-4 shadow-sm backdrop-blur">
            <div className="flex gap-4 overflow-x-auto pb-2">
              {(() => {
                const ownStoryIndex = stories.findIndex((group) => group.user_id === userId);
                const ownStory = ownStoryIndex >= 0 ? stories[ownStoryIndex] : null;

                return (
                  <>
                    <button
                      type="button"
                      onClick={() => ownStory ? openStoryViewer(ownStoryIndex) : openStoryComposer()}
                      className="flex w-[66px] shrink-0 flex-col items-center gap-2"
                      aria-label={ownStory ? "View your story" : "Add to your story"}
                    >
                      <span className={`relative flex h-16 w-16 items-center justify-center rounded-full p-[3px] ${ownStory?.hasUnseen ? "bg-gradient-to-br from-orange-400 via-pink-500 to-purple-600" : "bg-gradient-to-br from-orange-400 via-white to-green-600"}`}>
                        <span className="flex h-full w-full items-center justify-center overflow-hidden rounded-full border-2 border-white bg-slate-100 text-sm font-bold text-slate-800">
                          {userAvatar ? (
                            <img src={userAvatar} alt="" className="h-full w-full object-cover" />
                          ) : (
                            initials(userName)
                          )}
                        </span>
                        {!ownStory && (
                          <span className="absolute -bottom-1 -right-1 flex h-6 w-6 items-center justify-center rounded-full border-2 border-white bg-green-700 text-lg font-bold text-white">
                            +
                          </span>
                        )}
                      </span>
                      <span className="w-full truncate text-center text-xs text-slate-600">
                        Your story
                      </span>
                    </button>

                    {stories.map((group, index) => group.user_id === userId ? null : (
                      <button
                        key={group.user_id}
                        type="button"
                        onClick={() => openStoryViewer(index)}
                        className="flex w-[66px] shrink-0 flex-col items-center gap-2"
                      >
                        <span className={`flex h-16 w-16 items-center justify-center rounded-full p-[3px] ${group.hasUnseen ? "bg-gradient-to-br from-orange-400 via-pink-500 to-purple-600" : "bg-slate-300"}`}>
                          <span className="flex h-full w-full items-center justify-center overflow-hidden rounded-full border-2 border-white bg-slate-100 text-sm font-bold text-slate-800">
                            {group.avatarUrl ? (
                              <img src={group.avatarUrl} alt="" className="h-full w-full object-cover" />
                            ) : (
                              initials(group.authorName)
                            )}
                          </span>
                        </span>
                        <span className="w-full truncate text-center text-xs text-slate-600">
                          {group.username}
                        </span>
                      </button>
                    ))}
                  </>
                );
              })()}
            </div>
          </div>

          {/* POST COMPOSER */}
          {composerOpen && userId && (
            <PostComposer
              userId={userId}
              onClose={() => setComposerOpen(false)}
              onSelectStory={() => {
                setComposerOpen(false);
                openStoryComposer();
              }}
              onUnavailableMode={() => showNotice("Live broadcasting is coming soon.")}
              onPublished={async () => {
                await refreshFeed(userId);
                showNotice("Your post has been published!");
              }}
            />
          )}

          {/* FEED POSTS */}
          {loading ? (
            <div className="rounded-2xl bg-white/85 p-10 text-center shadow-sm">
              <div className="mx-auto mb-4 h-9 w-9 animate-spin rounded-full border-4 border-green-200 border-t-green-700" />

              <p className="text-sm font-semibold text-slate-600">
                Loading your BharatGram Feed...
              </p>
            </div>
          ) : visiblePosts.length === 0 ? (
            <div className="rounded-2xl border border-white/70 bg-white/85 px-5 py-14 text-center shadow-sm">
              <div className="text-5xl">🇮🇳</div>

              <h2 className="mt-4 text-xl font-black text-slate-800">
                Welcome to BharatGram!
              </h2>

              <p className="mx-auto mt-2 max-w-sm text-sm leading-6 text-slate-500">
                Your real Feed is ready. Be the first to share a moment with
                the BharatGram community.
              </p>

              <button
                onClick={() => openPostComposer()}
                className="mt-6 rounded-full bg-green-700 px-7 py-3 text-sm font-bold text-white hover:bg-green-800"
              >
                Create your first post
              </button>
            </div>
          ) : (
            visiblePosts.map((post) => (
              <article
                key={post.id}
                id={`post-${post.id}`}
                className="overflow-hidden rounded-2xl border border-white/70 bg-white/90 shadow-sm backdrop-blur"
              >
                <div className="flex items-center justify-between p-4">
                  <div className="flex min-w-0 items-center gap-3">
                    <div className="flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-full bg-gradient-to-br from-orange-300 to-green-500 p-[2px]">
                      <div className="flex h-full w-full items-center justify-center overflow-hidden rounded-full bg-white text-sm font-bold text-slate-800">
                        {post.avatarUrl ? (
                          <img
                            src={post.avatarUrl}
                            alt=""
                            className="h-full w-full object-cover"
                          />
                        ) : (
                          initials(post.authorName)
                        )}
                      </div>
                    </div>

                    <div className="min-w-0">
                      <p className="truncate text-sm font-bold text-slate-900">
                        {post.authorName}
                      </p>

                      <p className="truncate text-xs text-slate-500">
                        @{post.username}
                      </p>

                      <p className="text-[11px] text-slate-400">
                        {timeAgo(post.created_at)}
                      </p>
                    </div>
                  </div>

                  {post.user_id === userId && (
                    <PostOwnerActions
                      postId={post.id}
                      userId={userId}
                      ownerId={post.user_id}
                      postType={post.post_type}
                      content={post.content}
                      onUpdated={(content) => setPosts((current) => current.map((item) => item.id === post.id ? { ...item, content } : item))}
                      onDeleted={async () => {
                        if (fullscreenVideo?.postId === post.id) setFullscreenVideo(null);
                        await refreshFeed(userId);
                        showNotice("Your post has been deleted.");
                      }}
                    />
                  )}
                </div>

                {post.media.length > 0 && (
                  <div className="relative" data-post-view-target="true">
                    <div className="flex snap-x snap-mandatory gap-2 overflow-x-auto bg-black/5">
                      {post.media.map((media) => (
                        <div
                          key={media.id}
                          className="relative flex w-full min-w-full snap-center items-center justify-center"
                          style={{ aspectRatio: post.editorSettings.ratio === "square" ? "1 / 1" : post.editorSettings.ratio === "portrait" ? "4 / 5" : post.editorSettings.ratio === "landscape" ? "1.91 / 1" : undefined, maxHeight: "680px" }}
                        >
                          {media.media_type === "video" ? (
                            <TrackedPostVideo
                              postId={post.id}
                              mediaId={media.id}
                              userId={userId}
                              ownerId={post.user_id}
                              trackPlayback={post.post_type === "video" || post.post_type === "reel"}
                              src={media.url}
                              poster={media.posterUrl || undefined}
                              muted
                              loop
                              viewportAutoplay
                              playsInline
                              preload="none"
                              onPlay={(event) => pauseOtherVideos(event.currentTarget)}
                              onClick={(event) => {
                                pauseOtherVideos(event.currentTarget);
                                openHistoryOverlay("fullscreen-video");
                                openFullscreenVideo(post.id, media.id);
                              }}
                              className="max-h-[680px] w-full cursor-pointer bg-black object-contain"
                              style={{ filter: post.editorSettings.filter === "mono" ? "grayscale(1)" : post.editorSettings.filter === "warm" ? "sepia(.22) saturate(1.2)" : post.editorSettings.filter === "vivid" ? "saturate(1.65) contrast(1.08)" : "none", objectFit: post.editorSettings.fitMode === "cover" ? "cover" : "contain" }}
                              ariaLabel="Open video in full screen"
                            />
                          ) : (
                            <img
                              src={media.url}
                              alt="BharatGram post"
                              loading="lazy"
                              className="max-h-[680px] w-full object-contain"
                              style={{ filter: post.editorSettings.filter === "mono" ? "grayscale(1)" : post.editorSettings.filter === "warm" ? "sepia(.22) saturate(1.2)" : post.editorSettings.filter === "vivid" ? "saturate(1.65) contrast(1.08)" : "none", objectFit: post.editorSettings.fitMode === "cover" ? "cover" : "contain" }}
                            />
                          )}
                        </div>
                      ))}
                    </div>
                    {post.overlayUrl && (
                      <img src={post.overlayUrl} alt="" className="pointer-events-none absolute left-1/4 top-1/4 z-[5] max-h-1/2 max-w-1/2 object-contain" />
                    )}
                    {typeof post.editorSettings.overlayText === "string" && post.editorSettings.overlayText.trim() && (
                      <span className="pointer-events-none absolute bottom-12 left-4 right-4 z-[6] text-center text-2xl font-black text-white drop-shadow-[0_2px_5px_rgba(0,0,0,.9)]">{post.editorSettings.overlayText}</span>
                    )}
                    <div className="pointer-events-none absolute bottom-3 right-3 z-10">
                      <PostViewTracker
                        postId={post.id}
                        userId={userId}
                        ownerId={post.user_id}
                        postType={post.post_type}
                      />
                    </div>
                  </div>
                )}

                {post.content && (
                  <p
                    data-post-view-target={post.media.length === 0 ? "true" : undefined}
                    className="whitespace-pre-wrap break-words px-4 pb-5 text-sm leading-6 text-slate-800"
                  >
                    {post.content}
                  </p>
                )}
                {post.audioUrl && (
                  <div className="px-4 pb-3">
                    <audio src={post.audioUrl} controls preload="none" className="h-9 w-full" />
                  </div>
                )}

                <div className="mx-4 border-t border-slate-100" />

                {/* Single icon-and-count interaction row */}
                <div className="flex items-center justify-between gap-1 px-3 py-2 sm:px-4">
                  <div className="flex min-w-0 items-center gap-3 sm:gap-5">
                    <button
                      type="button"
                      disabled={busyPost === post.id}
                      onClick={() => toggleLike(post)}
                      aria-label={`Like, ${post.likes} likes`}
                      aria-pressed={post.liked}
                      className={`inline-flex items-center gap-1.5 text-sm transition hover:opacity-70 ${post.liked ? "text-red-600" : "text-slate-700"}`}
                    >
                      <svg viewBox="0 0 24 24" className="h-6 w-6" fill={post.liked ? "currentColor" : "none"} stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                        <path d="M20.8 8.7c0 5.2-8.8 11-8.8 11s-8.8-5.8-8.8-11A4.7 4.7 0 0 1 12 6.2a4.7 4.7 0 0 1 8.8 2.5Z" />
                      </svg>
                      <span className="text-xs font-medium tabular-nums">{post.likes.toLocaleString("en-IN")}</span>
                    </button>

                    <button
                      type="button"
                      disabled={busyPost === post.id}
                      onClick={() => toggleDislike(post)}
                      aria-label={`Dislike, ${post.dislikes} dislikes`}
                      aria-pressed={post.disliked}
                      className={`inline-flex items-center gap-1.5 text-sm transition hover:opacity-70 ${post.disliked ? "text-orange-700" : "text-slate-700"}`}
                    >
                      <svg viewBox="0 0 24 24" className="h-6 w-6" fill={post.disliked ? "currentColor" : "none"} stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                        <path d="M7 10v-7H4a2 2 0 0 0-2 2v5a2 2 0 0 0 2 2h3Zm0 0 4 11a2 2 0 0 0 2-2v-4h5.2a2 2 0 0 0 2-2.4l-1.4-7A2 2 0 0 0 16.8 4H7" />
                      </svg>
                      <span className="text-xs font-medium tabular-nums">{post.dislikes.toLocaleString("en-IN")}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => toggleComments(post.id)}
                      aria-label={`Comments, ${post.comments.length} comments`}
                      aria-expanded={commentOpen.includes(post.id)}
                      className="inline-flex items-center gap-1.5 text-slate-700 transition hover:opacity-70"
                    >
                      <svg viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                        <path d="M21 11.5a8.4 8.4 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.4 8.4 0 0 1-3.8-.9L3 21l1.9-5.7a8.4 8.4 0 0 1-.9-3.8A8.5 8.5 0 0 1 8.7 3.9a8.4 8.4 0 0 1 3.8-.9h.5a8.5 8.5 0 0 1 8 8v.5Z" />
                      </svg>
                      <span className="text-xs font-medium tabular-nums">{post.comments.length.toLocaleString("en-IN")}</span>
                    </button>

                    <button
                      type="button"
                      disabled={busyPost === post.id}
                      onClick={() => toggleReshare(post)}
                      aria-label={`Reshare, ${post.reshares} reshares`}
                      aria-pressed={post.reposted}
                      className={`inline-flex items-center gap-1.5 transition hover:opacity-70 ${post.reposted ? "text-blue-700" : "text-slate-700"}`}
                    >
                      <svg viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                        <path d="m17 2 4 4-4 4" />
                        <path d="M3 11V9a3 3 0 0 1 3-3h15M7 22l-4-4 4-4" />
                        <path d="M21 13v2a3 3 0 0 1-3 3H3" />
                      </svg>
                      <span className="text-xs font-medium tabular-nums">{post.reshares.toLocaleString("en-IN")}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => sharePost(post.id)}
                      aria-label="Share post"
                      className="text-slate-700 transition hover:opacity-70"
                    >
                      <svg viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                        <path d="M12 16V3m0 0L7 8m5-5 5 5" />
                        <path d="M5 12v7a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-7" />
                      </svg>
                    </button>
                  </div>

                  <button
                    type="button"
                    disabled={busyPost === post.id}
                    onClick={() => toggleSave(post)}
                    aria-label={post.saved ? "Remove saved post" : "Save post"}
                    aria-pressed={post.saved}
                    className={`shrink-0 transition hover:opacity-70 ${post.saved ? "text-green-700" : "text-slate-700"}`}
                  >
                    <svg viewBox="0 0 24 24" className="h-6 w-6" fill={post.saved ? "currentColor" : "none"} stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                      <path d="M6 4.8A1.8 1.8 0 0 1 7.8 3h8.4A1.8 1.8 0 0 1 18 4.8V21l-6-4-6 4V4.8Z" />
                    </svg>
                  </button>
                </div>

                {shareMenuPostId === post.id && (
                  <div className="mx-3 mb-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:mx-4">
                    <div className="mb-3 flex items-center justify-between gap-3">
                      <div>
                        <p className="text-sm font-semibold text-slate-900">Share this post</p>
                        <p className="mt-0.5 text-xs text-slate-500">Copy the link or choose an app on your device.</p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setShareMenuPostId(null)}
                        aria-label="Close share options"
                        className="rounded-full p-2 text-slate-500 transition hover:bg-slate-100"
                      >
                        <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
                          <path d="m18 6-12 12M6 6l12 12" />
                        </svg>
                      </button>
                    </div>
                    <button
                      type="button"
                      onClick={() => copyPostLink(post.id)}
                      className="flex w-full items-center gap-3 rounded-xl border border-slate-200 bg-slate-50 px-3 py-3 text-left transition hover:bg-slate-100"
                    >
                      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-white text-slate-700 shadow-sm">
                        <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                          <path d="M10 13a5 5 0 0 0 7.07 0l3-3A5 5 0 0 0 13 2.93l-1.72 1.72" />
                          <path d="M14 11a5 5 0 0 0-7.07 0l-3 3A5 5 0 0 0 11 21.07l1.72-1.72" />
                        </svg>
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block text-sm font-semibold text-slate-900">Copy link</span>
                        <span className="block text-xs text-slate-500">Copy a direct link to this post</span>
                      </span>
                      <svg viewBox="0 0 24 24" className="h-5 w-5 shrink-0 text-slate-400" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                        <rect x="8" y="8" width="12" height="12" rx="2" />
                        <path d="M16 8V5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h3" />
                      </svg>
                    </button>
                    <button
                      type="button"
                      onClick={() => shareWithDevice(post.id)}
                      className="mt-3 flex w-full items-center justify-center gap-2 rounded-xl bg-slate-900 px-4 py-3 text-sm font-semibold text-white transition hover:bg-slate-800"
                    >
                      <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                        <circle cx="18" cy="5" r="3" />
                        <circle cx="6" cy="12" r="3" />
                        <circle cx="18" cy="19" r="3" />
                        <path d="m8.7 10.7 6.6-4.4M8.7 13.3l6.6 4.4" />
                      </svg>
                      Share with apps on this device
                    </button>
                  </div>
                )}

                {/* Text-only posts show their view count beneath the post content. */}
                {post.media.length === 0 && (
                  <div className="flex justify-end px-4 pb-2">
                    <PostViewTracker
                      postId={post.id}
                      userId={userId}
                      ownerId={post.user_id}
                      postType={post.post_type}
                    />
                  </div>
                )}

                {commentOpen.includes(post.id) && (
                  <div className="border-t border-slate-100 bg-slate-50/80 p-4">
                    <div className="space-y-3">
                      {post.comments.filter((comment) => !comment.parent_comment_id).map((comment) => renderCommentTree(comment, post.id))}

                      {post.comments.length === 0 && (
                        <p className="text-xs text-slate-500">
                          Be the first to comment.
                        </p>
                      )}
                    </div>

                    <form
                      onSubmit={(event) => {
                        event.preventDefault();
                        publishComment(post.id);
                      }}
                      className="mt-4 flex gap-2"
                    >
                      <input
                        value={commentText[post.id] || ""}
                        onChange={(event) =>
                          setCommentText((current) => ({
                            ...current,
                            [post.id]: event.target.value,
                          }))
                        }
                        placeholder="Write a comment..."
                        maxLength={2000}
                        className="min-w-0 flex-1 rounded-full border border-slate-200 bg-white px-4 py-2.5 text-sm outline-none focus:border-green-600"
                      />

                      <button
                        type="submit"
                        disabled={
                          busyPost === post.id ||
                          !(commentText[post.id] || "").trim()
                        }
                        className="rounded-full bg-green-700 px-5 py-2 text-sm font-bold text-white hover:bg-green-800 disabled:opacity-50"
                      >
                        Send
                      </button>
                    </form>
                  </div>
                )}
              </article>
            ))
          )}

          {!loading && posts.length > 0 && (
            <p className="pb-5 text-center text-xs text-slate-500">
              You&apos;re all caught up on BharatGram. 🇮🇳
            </p>
          )}
        </section>

        {/* RIGHT SIDEBAR */}
        <aside className="hidden min-[1265px]:block">
          <div className="sticky top-24 space-y-6">
            <div className="flex items-center gap-3 rounded-2xl border border-white/70 bg-white/75 p-4 shadow-sm">
              <div className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-full bg-gradient-to-br from-orange-400 via-white to-green-600 text-sm font-black">
                {userAvatar ? (
                  <img
                    src={userAvatar}
                    alt=""
                    className="h-full w-full object-cover"
                  />
                ) : (
                  initials(userName)
                )}
              </div>

              <div className="min-w-0 flex-1">
                <p className="truncate font-bold">{userName}</p>
                <p className="truncate text-xs text-slate-500">
                  @{userUsername}
                </p>
              </div>

              <Link
                href="/profile"
                className="text-xs font-bold text-green-700"
              >
                Account
              </Link>
            </div>

            <div className="rounded-2xl border border-white/70 bg-white/75 p-5 shadow-sm">
              <h3 className="mb-4 text-sm font-bold text-slate-700">
                Welcome to BharatGram
              </h3>

              <p className="text-sm leading-6 text-slate-600">
                Discover stories, share your moments and connect with people
                across India.
              </p>

              <p className="mt-4 text-xs font-semibold text-green-800">
                Create • Share • Connect • Earn 🇮🇳
              </p>
            </div>

            <div className="px-2 text-xs leading-6 text-slate-500">
              About · Help · Privacy · Terms
              <br />
              © 2026 BharatGram
            </div>
          </div>
        </aside>
      </div>

      {/* MOBILE NAVIGATION */}
      <nav className="feed-redesign-mobile-nav bharat-mobile-footer fixed bottom-0 left-0 right-0 z-40 flex h-[58px] items-center justify-around border-t border-white/70 bg-white/95 px-2 shadow-[0_-4px_20px_rgba(0,0,0,0.06)] backdrop-blur-xl lg:hidden" aria-label="Mobile navigation">
        <button type="button" onClick={() => window.location.reload()} aria-label="Home" className="flex h-full min-w-0 flex-1 items-center justify-center text-slate-800">
          <span className="text-[27px] leading-none">⌂</span><span className="bharat-nav-label">Home</span>
        </button>
        <button type="button" aria-label="Reels" onClick={() => {
          const videos = posts.flatMap((post) => post.media.filter((media) => media.media_type === "video").map((media) => ({ postId: post.id, mediaId: media.id })));
          if (videos.length) {
            const selected = videos[Math.floor(Math.random() * videos.length)];
            openFullscreenVideo(selected.postId, selected.mediaId);
          } else {
            showNotice("No videos are available yet. Check back soon!");
          }
        }} className="flex h-full min-w-0 flex-1 items-center justify-center text-slate-800">
          <span className="text-[25px] leading-none">▣</span><span className="bharat-nav-label">Reels</span>
        </button>
        <Link href="/messages" aria-label={unreadMessageCount ? `Messages, ${unreadMessageCount} unread` : "Messages"} className="relative flex h-full min-w-0 flex-1 items-center justify-center text-slate-800">
          <span className="text-[25px] leading-none">✉</span><span className="bharat-nav-label">Messages</span>
          {unreadMessageCount > 0 && <span className="absolute right-[calc(50%-17px)] top-1 flex h-4 min-w-4 items-center justify-center rounded-full border border-white bg-rose-600 px-1 text-[9px] font-bold leading-none text-white">{unreadMessageCount > 99 ? "99+" : unreadMessageCount}</span>}
        </Link>
        <Link href="/search" aria-label="Search" className="flex h-full min-w-0 flex-1 items-center justify-center text-slate-800">
          <span className="text-[27px] leading-none">⌕</span><span className="bharat-nav-label">Search</span>
        </Link>
        <Link href="/profile" aria-label="Profile" className="flex h-full min-w-0 flex-1 items-center justify-center">
          <span className="flex h-7 w-7 items-center justify-center overflow-hidden rounded-full border-2 border-slate-800 bg-gradient-to-br from-orange-400 via-white to-green-500 text-xs font-bold text-slate-800">
            {userAvatar ? <img src={userAvatar} alt="" className="h-full w-full object-cover" /> : "●"}
          </span><span className="bharat-nav-label">Profile</span>
        </Link>
      </nav>
      {/* STORY CREATION */}
      {storyComposerOpen && (
        <div className="fixed inset-0 z-[80] flex items-center justify-center overflow-y-auto bg-black/70 p-3 sm:p-6">
          <div className="my-auto w-full max-w-xl rounded-3xl bg-white p-5 shadow-2xl sm:p-7">
            <div className="mb-5 flex items-center justify-between">
              <div>
                <h2 className="text-xl font-black text-slate-900">
                  Create a Story
                </h2>

                <p className="mt-1 text-xs text-slate-500">
                  Share a moment with India.
                </p>
              </div>

              <button
                onClick={closeStoryComposer}
                disabled={storyPublishing}
                className="rounded-full px-3 py-1 text-2xl text-slate-500 hover:bg-slate-100"
                aria-label="Close Story creator"
              >
                ×
              </button>
            </div>

            <div className="mb-5 grid grid-cols-2 rounded-xl bg-slate-100 p-1">
              <button
                onClick={() => setStoryMode("media")}
                className={`rounded-lg py-3 text-sm font-bold ${
                  storyMode === "media"
                    ? "bg-white text-green-800 shadow"
                    : "text-slate-500"
                }`}
              >
                📸 Photo / Video
              </button>

              <button
                onClick={() => setStoryMode("text")}
                className={`rounded-lg py-3 text-sm font-bold ${
                  storyMode === "text"
                    ? "bg-white text-green-800 shadow"
                    : "text-slate-500"
                }`}
              >
                ✍️ Text Story
              </button>
            </div>

            {storyMode === "media" ? (
              <>
                <div className="rounded-2xl border-2 border-dashed border-green-200 bg-green-50/50 p-6 text-center">
                  <div className="text-4xl">📸</div>

                  <p className="mt-3 font-bold text-slate-800">
                    Add photos and videos
                  </p>

                  <p className="mt-1 text-xs text-slate-500">
                    You can select multiple photos and videos together.
                  </p>

                  <label className="mt-4 inline-flex cursor-pointer rounded-full bg-green-700 px-6 py-3 text-sm font-bold text-white hover:bg-green-800">
                    Choose media

                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp,video/mp4,video/quicktime,video/webm"
                      multiple
                      onChange={handleStoryFiles}
                      className="hidden"
                      disabled={storyPublishing}
                    />
                  </label>

                  <p className="mt-3 text-[11px] text-slate-500">
                    JPG, PNG, WEBP, MP4, MOV or WEBM · Maximum 50 MB per file
                  </p>
                </div>

                {storyFiles.length > 0 && (
                  <div className="mt-5">
                    <div className="mb-3 flex items-center justify-between">
                      <h3 className="text-sm font-bold text-slate-800">
                        Selected media ({storyFiles.length})
                      </h3>

                      <span className="text-xs text-slate-400">
                        Upload order is preserved
                      </span>
                    </div>

                    <div className="grid max-h-72 grid-cols-2 gap-3 overflow-y-auto sm:grid-cols-3">
                      {storyFiles.map((item, index) => (
                        <div
                          key={`${item.file.name}-${index}`}
                          className="relative overflow-hidden rounded-xl bg-slate-100"
                        >
                          {item.mediaType === "photo" ? (
                            <img
                              src={item.previewUrl}
                              alt={item.file.name}
                              className="h-36 w-full object-cover"
                            />
                          ) : (
                            <video
                              src={item.previewUrl}
                              className="h-36 w-full object-cover"
                              muted
                              playsInline
                            />
                          )}

                          <span className="absolute bottom-2 left-2 rounded-full bg-black/70 px-2 py-1 text-[10px] font-bold text-white">
                            {item.mediaType === "photo" ? "PHOTO" : "VIDEO"}
                          </span>

                          <button
                            type="button"
                            onClick={() => removeStoryFile(index)}
                            disabled={storyPublishing}
                            className="absolute right-2 top-2 flex h-7 w-7 items-center justify-center rounded-full bg-black/70 text-lg text-white"
                            aria-label={`Remove ${item.file.name}`}
                          >
                            ×
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </>
            ) : (
              <div>
                <div
                  className={`flex min-h-[280px] items-center justify-center rounded-2xl p-6 ${backgroundClass(
                    storyBackground
                  )}`}
                >
                  <p className="w-full whitespace-pre-wrap break-words text-center text-2xl font-bold text-white drop-shadow-lg">
                    {storyText.trim() || "Your Story will appear here..."}
                  </p>
                </div>

                <textarea
                  value={storyText}
                  onChange={(event) => setStoryText(event.target.value)}
                  maxLength={1000}
                  rows={4}
                  placeholder="Write your Story..."
                  className={inputClass + " mt-4 resize-none"}
                />

                <div className="mt-2 flex justify-between text-xs text-slate-400">
                  <span>Keep it short and expressive.</span>
                  <span>{storyText.length}/1000</span>
                </div>

                <p className="mb-2 mt-5 text-sm font-bold text-slate-700">
                  Choose a background
                </p>

                <div className="flex flex-wrap gap-3">
                  {STORY_BACKGROUNDS.map((background) => (
                    <button
                      key={background.id}
                      type="button"
                      onClick={() => setStoryBackground(background.id)}
                      title={background.label}
                      className={`h-11 w-11 rounded-full ${
                        background.style
                      } ${
                        storyBackground === background.id
                          ? "ring-4 ring-green-300 ring-offset-2"
                          : "ring-1 ring-slate-200"
                      }`}
                    />
                  ))}
                </div>
              </div>
            )}

            <div className="mt-6 flex justify-end gap-3">
              <button
                onClick={closeStoryComposer}
                disabled={storyPublishing}
                className="rounded-full px-5 py-3 text-sm font-semibold text-slate-600 hover:bg-slate-100 disabled:opacity-50"
              >
                Cancel
              </button>

              <button
                onClick={publishStory}
                disabled={
                  storyPublishing ||
                  (storyMode === "media"
                    ? storyFiles.length === 0
                    : !storyText.trim())
                }
                className="rounded-full bg-green-700 px-7 py-3 text-sm font-bold text-white hover:bg-green-800 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {storyPublishing ? "Publishing..." : "Publish Story"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* FULL-SCREEN VIDEO / REEL VIEWER */}
      {fullscreenVideo && (() => {
        const activePost = posts.find((item) => item.id === fullscreenVideo.postId);
        const activeMedia = activePost?.media.find((item) => item.id === fullscreenVideo.mediaId);
        if (!activePost || !activeMedia) return null;

        return (
          <div
            className="fixed inset-0 z-[120] flex h-[100dvh] w-screen items-center justify-center overflow-hidden bg-black text-white"
            role="dialog"
            aria-modal="true"
            aria-label="Full-screen video viewer"
            onTouchStart={(event) => { fullscreenTouchStartY.current = event.touches[0].clientY; }}
            onTouchEnd={handleFullscreenTouchEnd}
            onWheel={(event) => {
              if (fullscreenWheelLocked.current || Math.abs(event.deltaY) < 25) return;
              fullscreenWheelLocked.current = true;
              moveFullscreenVideo(event.deltaY > 0 ? 1 : -1);
              window.setTimeout(() => { fullscreenWheelLocked.current = false; }, 650);
            }}
          >
            <div className="relative flex h-full w-full items-center justify-center">
              <TrackedPostVideo
                key={activeMedia.id}
                postId={activePost.id}
                mediaId={activeMedia.id}
                userId={userId}
                ownerId={activePost.user_id}
                trackPlayback={activePost.post_type === "video" || activePost.post_type === "reel"}
                src={activeMedia.url}
                poster={activeMedia.posterUrl || undefined}
                controls
                autoPlay
                playsInline
                preload="auto"
                onPlay={(event) => pauseOtherVideos(event.currentTarget)}
                className="h-full w-full object-contain"
              />

              {(() => {
                const queueIndex = fullscreenVideoQueue.findIndex((item) => item.postId === fullscreenVideo.postId && item.mediaId === fullscreenVideo.mediaId);
                const adjacentItems = [
                  queueIndex > 0 ? fullscreenVideoQueue[queueIndex - 1] : null,
                  queueIndex >= 0 ? fullscreenVideoQueue[queueIndex + 1] : null,
                ].filter((item): item is { postId: string; mediaId: string } => Boolean(item));
                return adjacentItems.map((item) => {
                  const adjacentPost = posts.find((post) => post.id === item.postId);
                  const adjacentMedia = adjacentPost?.media.find((media) => media.id === item.mediaId);
                  return adjacentMedia ? (
                    <video
                      key={adjacentMedia.id}
                      data-bharatgram-preload="true"
                      src={adjacentMedia.url}
                      poster={adjacentMedia.posterUrl || undefined}
                      preload="auto"
                      muted
                      playsInline
                      aria-hidden="true"
                      tabIndex={-1}
                      className="pointer-events-none absolute h-px w-px opacity-0"
                    />
                  ) : null;
                });
              })()}

              {activePost.user_id === userId && (
                <div className="absolute right-4 top-4 z-40">
                  <PostOwnerActions
                    postId={activePost.id}
                    userId={userId}
                    ownerId={activePost.user_id}
                    postType={activePost.post_type}
                    content={activePost.content}
                    onUpdated={(content) => setPosts((current) => current.map((item) => item.id === activePost.id ? { ...item, content } : item))}
                    onDeleted={async () => {
                      setFullscreenVideo(null);
                      await refreshFeed(userId);
                      showNotice("Your Reel has been deleted.");
                    }}
                  />
                </div>
              )}

              <div className="absolute bottom-6 left-4 z-20 max-w-[calc(100%-104px)] text-white drop-shadow-lg sm:bottom-8 sm:left-8 sm:max-w-md">
                <div className="mb-2 flex items-center gap-2">
                  <div className="flex h-9 w-9 items-center justify-center overflow-hidden rounded-full border border-white/70 bg-gradient-to-br from-orange-400 to-green-600 text-xs font-bold">
                    {activePost.avatarUrl ? (
                      <img src={activePost.avatarUrl} alt="" className="h-full w-full object-cover" />
                    ) : (
                      initials(activePost.authorName)
                    )}
                  </div>
                  <div className="min-w-0">
                    <p className="truncate text-sm font-bold">{activePost.authorName}</p>
                    <p className="text-xs text-white/75">@{activePost.username} · {timeAgo(activePost.created_at)}</p>
                  </div>
                </div>
                {activePost.content && (
                  <p className="max-h-24 overflow-y-auto whitespace-pre-wrap break-words text-sm leading-5">
                    {activePost.content}
                  </p>
                )}
              </div>

              <div className="absolute bottom-24 right-3 z-30 flex flex-col items-center gap-5 sm:bottom-1/2 sm:right-6 sm:translate-y-1/2">
                <button
                  type="button"
                  disabled={busyPost === activePost.id}
                  onClick={() => toggleLike(activePost)}
                  aria-label={activePost.liked ? "Unlike post" : "Like post"}
                  aria-pressed={activePost.liked}
                  className={`flex flex-col items-center gap-1 drop-shadow-lg ${activePost.liked ? "text-red-400" : "text-white"}`}
                >
                  <svg viewBox="0 0 24 24" className="h-7 w-7" fill={activePost.liked ? "currentColor" : "none"} stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
                    <path d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1.1-1.1a5.5 5.5 0 0 0-7.8 7.8l1.1 1.1L12 21l7.8-7.5 1.1-1.1a5.5 5.5 0 0 0-.1-7.8Z" />
                  </svg>
                  <span className="text-[11px] font-semibold">{activePost.likes.toLocaleString("en-IN")}</span>
                </button>

                <button
                  type="button"
                  disabled={busyPost === activePost.id}
                  onClick={() => toggleDislike(activePost)}
                  aria-label={activePost.disliked ? "Remove dislike" : "Dislike post"}
                  aria-pressed={activePost.disliked}
                  className={`flex flex-col items-center gap-1 drop-shadow-lg ${activePost.disliked ? "text-orange-300" : "text-white"}`}
                >
                  <svg viewBox="0 0 24 24" className="h-7 w-7" fill={activePost.disliked ? "currentColor" : "none"} stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <path d="M7 10V3H4a2 2 0 0 0-2 2v5a2 2 0 0 0 2 2h3Zm0 0 4 11a2 2 0 0 0 2-2v-4h5.2a2 2 0 0 0 2-2.4l-1.4-7A2 2 0 0 0 16.8 4H7" />
                  </svg>
                  <span className="text-[11px] font-semibold">{activePost.dislikes.toLocaleString("en-IN")}</span>
                </button>

                <button
                  type="button"
                  onClick={() => toggleComments(activePost.id)}
                  aria-label="Open comments"
                  aria-expanded={commentOpen.includes(activePost.id)}
                  className="flex flex-col items-center gap-1 drop-shadow-lg"
                >
                  <svg viewBox="0 0 24 24" className="h-7 w-7" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <path d="M21 11.5a8.4 8.4 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.4 8.4 0 0 1-3.8-.9L3 21l1.9-5.7a8.4 8.4 0 0 1-.9-3.8A8.5 8.5 0 0 1 8.7 3.9a8.4 8.4 0 0 1 3.8-.9h.5a8.5 8.5 0 0 1 8 8v.5Z" />
                  </svg>
                  <span className="text-[11px] font-semibold">{activePost.comments.length.toLocaleString("en-IN")}</span>
                </button>

                <button
                  type="button"
                  disabled={busyPost === activePost.id}
                  onClick={() => toggleReshare(activePost)}
                  aria-label={activePost.reposted ? "Remove reshare" : "Reshare post"}
                  aria-pressed={activePost.reposted}
                  className={`flex flex-col items-center gap-1 drop-shadow-lg ${activePost.reposted ? "text-sky-300" : "text-white"}`}
                >
                  <svg viewBox="0 0 24 24" className="h-7 w-7" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <path d="m17 2 4 4-4 4" /><path d="M3 11V9a3 3 0 0 1 3-3h15M7 22l-4-4 4-4" /><path d="M21 13v2a3 3 0 0 1-3 3H3" />
                  </svg>
                  <span className="text-[11px] font-semibold">{activePost.reshares.toLocaleString("en-IN")}</span>
                </button>

                <button
                  type="button"
                  onClick={() => sharePost(activePost.id)}
                  aria-label="Share post"
                  className="flex flex-col items-center gap-1 drop-shadow-lg"
                >
                  <svg viewBox="0 0 24 24" className="h-7 w-7" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <path d="M12 16V3m0 0L7 8m5-5 5 5" /><path d="M5 12v7a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-7" />
                  </svg>
                  <span className="text-[11px] font-semibold">Share</span>
                </button>

                <button
                  type="button"
                  disabled={busyPost === activePost.id}
                  onClick={() => toggleSave(activePost)}
                  aria-label={activePost.saved ? "Remove saved post" : "Save post"}
                  aria-pressed={activePost.saved}
                  className={`flex flex-col items-center gap-1 drop-shadow-lg ${activePost.saved ? "text-emerald-300" : "text-white"}`}
                >
                  <svg viewBox="0 0 24 24" className="h-7 w-7" fill={activePost.saved ? "currentColor" : "none"} stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <path d="M6 4.8A1.8 1.8 0 0 1 7.8 3h8.4A1.8 1.8 0 0 1 18 4.8V21l-6-4-6 4V4.8Z" />
                  </svg>
                  <span className="text-[11px] font-semibold">{activePost.saved ? "Saved" : "Save"}</span>
                </button>
              </div>

              {shareMenuPostId === activePost.id && (
                <div className="absolute bottom-24 right-20 z-40 w-64 rounded-2xl border border-white/15 bg-slate-950/95 p-3 text-white shadow-2xl backdrop-blur sm:bottom-1/2 sm:right-24 sm:translate-y-1/2">
                  <div className="mb-2 flex items-center justify-between">
                    <p className="text-sm font-bold">Share this video</p>
                    <button type="button" onClick={() => dismissHistoryOverlay(`share:${activePost.id}`, () => setShareMenuPostId(null))} aria-label="Close share options" className="px-2 text-xl">×</button>
                  </div>
                  <button type="button" onClick={() => copyPostLink(activePost.id)} className="w-full rounded-xl bg-white/10 px-3 py-3 text-left text-sm">Copy post link</button>
                  <button type="button" onClick={() => shareWithDevice(activePost.id)} className="mt-2 w-full rounded-xl bg-white px-3 py-3 text-sm font-semibold text-slate-900">Share with apps on this device</button>
                </div>
              )}

              {commentOpen.includes(activePost.id) && (
                <div className="absolute bottom-24 left-3 z-30 flex max-h-[42vh] w-[min(320px,calc(100%-100px))] flex-col overflow-hidden rounded-2xl border border-white/15 bg-black/85 p-3 shadow-2xl backdrop-blur sm:bottom-8 sm:left-8">
                  <div className="mb-2 flex items-center justify-between">
                    <p className="text-sm font-bold">Comments · {activePost.comments.length}</p>
                    <button type="button" onClick={() => toggleComments(activePost.id)} aria-label="Close comments" className="px-2 text-xl">×</button>
                  </div>
                  <div className="min-h-0 flex-1 space-y-3 overflow-y-auto">
                    {activePost.comments.filter((comment) => !comment.parent_comment_id).length ? activePost.comments.filter((comment) => !comment.parent_comment_id).map((comment) => renderCommentTree(comment, activePost.id)) : <p className="text-xs text-white/65">Be the first to comment.</p>}
                  </div>
                  <form
                    onSubmit={(event) => { event.preventDefault(); publishComment(activePost.id); }}
                    className="mt-3 flex gap-2"
                  >
                    <input
                      value={commentText[activePost.id] || ""}
                      onChange={(event) => setCommentText((current) => ({ ...current, [activePost.id]: event.target.value }))}
                      placeholder="Write a comment..."
                      maxLength={2000}
                      className="min-w-0 flex-1 rounded-full border border-white/20 bg-white/10 px-3 py-2 text-xs text-white outline-none placeholder:text-white/50 focus:border-green-400"
                    />
                    <button type="submit" disabled={busyPost === activePost.id || !(commentText[activePost.id] || "").trim()} className="rounded-full bg-green-600 px-3 py-2 text-xs font-bold text-white disabled:opacity-50">Send</button>
                  </form>
                </div>
              )}
            </div>
          </div>
        );
      })()}

      {/* STORY VIEWER */}
      {currentStoryGroup && currentStory && (
        <div className="fixed inset-0 z-[90] flex items-center justify-center bg-black p-0 sm:p-4">
          <div className="relative flex h-full w-full max-w-md flex-col overflow-hidden bg-black sm:h-[92vh] sm:rounded-2xl">
            <div className="absolute left-3 right-3 top-3 z-20 flex gap-1">
              {Array.from({ length: currentStorySegments }).map(
                (_, index) => (
                  <div
                    key={index}
                    className="h-1 flex-1 overflow-hidden rounded-full bg-white/40"
                  >
                    <div
                      className={`h-full ${
                        index < activeMediaIndex
                          ? "bg-white"
                          : index === activeMediaIndex
                            ? "bg-white"
                            : "bg-transparent"
                      }`}
                    />
                  </div>
                )
              )}
            </div>

            <div className="absolute left-0 right-0 top-7 z-20 flex items-center justify-between px-4 py-3 text-white">
              <div className="flex min-w-0 items-center gap-3">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-full border border-white/60 bg-gradient-to-br from-orange-400 to-green-600 text-xs font-bold">
                  {currentStoryGroup.avatarUrl ? (
                    <img
                      src={currentStoryGroup.avatarUrl}
                      alt=""
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    initials(currentStoryGroup.authorName)
                  )}
                </div>

                <div className="min-w-0">
                  <p className="truncate text-sm font-bold">
                    {currentStoryGroup.authorName}
                  </p>

                  <p className="text-[10px] text-white/70">
                    Story {activeStoryIndex + 1} of{" "}
                    {currentStoryGroup.stories.length}
                    {" · "}
                    {timeAgo(currentStory.published_at)}
                    {" · "}
                    {storyTimeRemaining(currentStory.expires_at)}
                  </p>
                </div>
              </div>

              <button
                onClick={() => closeStoryViewer()}
                className="ml-3 rounded-full px-3 py-1 text-3xl text-white"
                aria-label="Close Story"
              >
                ×
              </button>
            </div>

            <div className="flex min-h-0 flex-1 items-center justify-center">
              {currentStory.story_type === "text" ? (
                <div
                  className={`flex h-full w-full items-center justify-center px-8 py-24 ${backgroundClass(
                    currentStory.background_style
                  )}`}
                >
                  <p className="max-h-full w-full overflow-y-auto whitespace-pre-wrap break-words text-center text-3xl font-bold leading-relaxed text-white drop-shadow-lg">
                    {currentStory.text_content}
                  </p>
                </div>
              ) : currentStoryMedia?.media_type === "photo" ? (
                <img
                  src={currentStoryMedia.url}
                  alt="BharatGram Story"
                  className="max-h-full max-w-full object-contain"
                />
              ) : currentStoryMedia?.media_type === "video" ? (
                <video
                  key={currentStoryMedia.id}
                  src={currentStoryMedia.url}
                  className="max-h-full max-w-full object-contain"
                  controls
                  autoPlay
                  playsInline
                  onPlay={(event) => pauseOtherVideos(event.currentTarget)}
                />
              ) : (
                <div className="px-6 text-center text-sm text-white/70">
                  This Story media is unavailable.
                </div>
              )}
            </div>

            <button
              onClick={previousStory}
              className="absolute bottom-1/2 left-2 z-20 flex h-12 w-10 -translate-y-1/2 items-center justify-center rounded-full bg-black/30 text-3xl text-white"
              aria-label="Previous Story"
            >
              ‹
            </button>

            <button
              onClick={nextStory}
              className="absolute bottom-1/2 right-2 z-20 flex h-12 w-10 -translate-y-1/2 items-center justify-center rounded-full bg-black/30 text-3xl text-white"
              aria-label="Next Story"
            >
              ›
            </button>

            {currentStory.user_id === userId ? (
              <div className="absolute bottom-3 left-0 right-0 z-30 flex items-center justify-center">
                <StoryViewersPanel storyId={currentStory.id} />
              </div>
            ) : (
              <div className="absolute bottom-3 left-3 right-3 z-30">
                <StoryInteractions
                  storyId={currentStory.id}
                  userId={userId}
                  isOwnStory={false}
                />
              </div>
            )}
          </div>
        </div>
      )}
    </main>
  );
}

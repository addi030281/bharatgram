import { useCallback, useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  BackHandler,
  Image,
  Linking,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { StatusBar as ExpoStatusBar } from "expo-status-bar";
import { WebView } from "react-native-webview";
import * as ImagePicker from "expo-image-picker";
import { supabase } from "./src/lib/supabase";
import { publishNativePost } from "./src/lib/publishing";

const WebsiteView: any = WebView;
const WEBSITE_URL = "https://bharatgram-git-feature-native-mobile-foundation-play-bold1.vercel.app/?x-vercel-protection-bypass=b8nKGlDKFh4wEfh23kNMPjy8qivFKQ1R&x-vercel-set-bypass-cookie=true";

type CreatorMode = "choose" | "edit" | "details";
type ToolName = "Trim" | "Crop" | "Filters" | "Adjust" | "Audio" | "Text" | "Stickers" | "Speed";
type MediaAsset = ImagePicker.ImagePickerAsset;

const tools: { name: ToolName; icon: string; hint: string }[] = [
  { name: "Trim", icon: "✂", hint: "Trim and arrange your clips" },
  { name: "Crop", icon: "▣", hint: "Resize and frame your media" },
  { name: "Filters", icon: "◐", hint: "Choose a visual style" },
  { name: "Adjust", icon: "☷", hint: "Fine-tune brightness and colour" },
  { name: "Audio", icon: "♫", hint: "Add music or original audio" },
  { name: "Text", icon: "T", hint: "Add text to your post" },
  { name: "Stickers", icon: "☺", hint: "Add stickers and interactive elements" },
  { name: "Speed", icon: "◷", hint: "Change video playback speed" },
];

const CREATE_BRIDGE = `
(function () {
  if (window.__bharatgramCreateBridgeInstalled) return;
  window.__bharatgramCreateBridgeInstalled = true;
  document.addEventListener('click', function (event) {
    var node = event.target;
    if (node && node.nodeType === 3) node = node.parentElement;
    var target = node && node.closest ? node.closest('button,a,[role="button"],[role="tab"]') : null;
    if (!target) return;
    var label = [
      target.innerText || '',
      target.getAttribute('aria-label') || '',
      target.getAttribute('title') || '',
      target.getAttribute('data-testid') || ''
    ].join(' ').replace(/\\s+/g, ' ').trim().toLowerCase();
    var href = (target.getAttribute('href') || '').toLowerCase();
    if (label === 'create' || label === 'create post' || label === 'new post' ||
        label === 'create reel' || label === 'reels create' ||
        /(^|\\/)create(\\/|$)/.test(href) || /(^|\\/)new-post(\\/|$)/.test(href)) {
      event.preventDefault();
      event.stopPropagation();
      if (window.__bharatgramSendAuthSession) window.__bharatgramSendAuthSession();
      if (window.ReactNativeWebView) window.ReactNativeWebView.postMessage('bharatgram:open-creator');
    }
  }, true);
})();
true;
`;

const AUTH_SESSION_BRIDGE = `
(function () {
  if (window.__bharatgramNativeAuthBridge) return;
  window.__bharatgramNativeAuthBridge = true;
  function decodeCookie(value) {
    try {
      value = decodeURIComponent(value);
      if (value.indexOf("base64-") === 0) {
        var encoded = value.slice(7).replace(/-/g, "+").replace(/_/g, "/");
        while (encoded.length % 4) encoded += "=";
        return JSON.parse(decodeURIComponent(Array.prototype.map.call(atob(encoded), function (c) {
          return "%" + ("00" + c.charCodeAt(0).toString(16)).slice(-2);
        }).join("")));
      }
      return JSON.parse(value);
    } catch (_) { return null; }
  }
  function sendSession() {
    try {
      var session = null;
      for (var i = 0; i < localStorage.length; i += 1) {
        var key = localStorage.key(i);
        if (!key || !/-auth-token$/.test(key)) continue;
        var value = JSON.parse(localStorage.getItem(key) || "null");
        session = value && (value.access_token ? value : value.currentSession || value.session);
        if (session && session.access_token && session.refresh_token) break;
      }
      if (!session) {
        var cookies = document.cookie.split(";").map(function (part) { return part.trim(); });
        var groups = {};
        cookies.forEach(function (part) {
          var at = part.indexOf("=");
          if (at < 0) return;
          var name = part.slice(0, at);
          var match = name.match(/^(sb-.+-auth-token)(?:\\.(\\d+))?$/);
          if (!match) return;
          var root = match[1];
          if (!groups[root]) groups[root] = [];
          groups[root].push({ index: match[2] ? Number(match[2]) : 0, value: part.slice(at + 1) });
        });
        Object.keys(groups).some(function (root) {
          var combined = groups[root].sort(function (a, b) { return a.index - b.index; }).map(function (item) { return item.value; }).join("");
          var parsed = decodeCookie(combined);
          session = parsed && (parsed.access_token ? parsed : parsed.currentSession || parsed.session);
          return Boolean(session && session.access_token && session.refresh_token);
        });
      }
      if (session && session.access_token && session.refresh_token && window.ReactNativeWebView) {
        window.ReactNativeWebView.postMessage(JSON.stringify({
          type: "bharatgram:auth-session",
          access_token: session.access_token,
          refresh_token: session.refresh_token
        }));
      }
    } catch (_) {}
  }
  window.__bharatgramSendAuthSession = sendSession;
  sendSession();
  window.addEventListener("focus", sendSession);
})();
true;
`;

export default function App() {
  const webViewRef = useRef<any>(null);
  const [canGoBack, setCanGoBack] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [creatorOpen, setCreatorOpen] = useState(false);
  const [creatorMode, setCreatorMode] = useState<CreatorMode>("choose");
  const [media, setMedia] = useState<MediaAsset[]>([]);
  const [activeIndex, setActiveIndex] = useState(0);
  const [activeTool, setActiveTool] = useState<ToolName>("Trim");
  const [caption, setCaption] = useState("");
  const [publishing, setPublishing] = useState(false);
  const [publishMessage, setPublishMessage] = useState("");
  const [mediaKind, setMediaKind] = useState<"photo" | "video" | "reel">("photo");
  const hasLoadedOnce = useRef(false);

  useEffect(() => {
    if (Platform.OS !== "android") return;
    const subscription = BackHandler.addEventListener("hardwareBackPress", () => {
      if (creatorOpen) {
        if (creatorMode === "details") setCreatorMode("edit");
        else if (creatorMode === "edit") setCreatorMode("choose");
        else setCreatorOpen(false);
        return true;
      }
      if (canGoBack) {
        webViewRef.current?.goBack();
        return true;
      }
      return false;
    });
    return () => subscription.remove();
  }, [canGoBack, creatorOpen, creatorMode]);

  const handleNavigationChange = useCallback((navigationState: { canGoBack: boolean }) => {
    setCanGoBack(navigationState.canGoBack);
  }, []);

  const handleShouldStartLoad = useCallback((request: { url: string }) => {
    const url = request.url;
    if (/^(mailto|tel|sms|intent):/i.test(url)) {
      void Linking.openURL(url).catch(() => undefined);
      return false;
    }
    return true;
  }, []);

  const retry = useCallback(() => {
    setLoadError(false);
    hasLoadedOnce.current = false;
    setLoading(true);
    webViewRef.current?.reload();
  }, []);

  const openCreator = useCallback(() => {
    setMedia([]);
    setActiveIndex(0);
    setCreatorMode("choose");
    setCreatorOpen(true);
  }, []);

  const onWebMessage = useCallback((event: { nativeEvent: { data: string } }) => {
    const data = event.nativeEvent.data;
    if (data === "bharatgram:open-creator") {
      openCreator();
      return;
    }
    try {
      const message = JSON.parse(data);
      if (message?.type === "bharatgram:auth-session" && supabase && message.access_token && message.refresh_token) {
        void supabase.auth.setSession({
          access_token: message.access_token,
          refresh_token: message.refresh_token,
        }).catch(() => undefined);
      }
    } catch {
      // Ignore unrelated WebView messages.
    }
  }, [openCreator]);

  const chooseFromLibrary = useCallback(async (kind: "photo" | "video" | "reel") => {
    setMediaKind(kind);
    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted) return;
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: (kind === "photo" ? ["images"] : ["videos", "images"]) as any,
      allowsMultipleSelection: kind === "photo",
      selectionLimit: kind === "photo" ? 10 : 1,
      quality: 0.95,
      videoMaxDuration: kind === "reel" ? 180 : 600,
    });
    if (!result.canceled && result.assets.length) {
      setMedia(result.assets);
      setActiveIndex(0);
      setCreatorMode("edit");
    }
  }, []);

  const openCamera = useCallback(async () => {
    const permission = await ImagePicker.requestCameraPermissionsAsync();
    if (!permission.granted) return;
    const result = await ImagePicker.launchCameraAsync({
      mediaTypes: ["images", "videos"] as any,
      videoMaxDuration: 180,
      quality: 0.95,
    });
    if (!result.canceled && result.assets.length) {
      setMedia(result.assets);
      setActiveIndex(0);
      setMediaKind(result.assets[0].type === "video" ? "reel" : "photo");
      setCreatorMode("edit");
    }
  }, []);

  const publishPost = useCallback(async () => {
    if (publishing || media.length === 0) return;
    setPublishing(true);
    setPublishMessage("");
    try {
      await publishNativePost(media, caption, { activeTool });
      setCreatorOpen(false);
      setMedia([]);
      setCaption("");
      webViewRef.current?.reload();
    } catch (error) {
      setPublishMessage(error instanceof Error ? error.message : "Unable to share this post. Please try again.");
    } finally {
      setPublishing(false);
    }
  }, [publishing, media, caption, activeTool]);

  const currentMedia = media[activeIndex];
  const isVideo = currentMedia?.type === "video";

  const renderMediaPreview = (asset: MediaAsset, large = false) => (
    <View style={[styles.previewFrame, large && styles.previewFrameLarge]}>
      {asset.type === "image" ? (
        <Image source={{ uri: asset.uri }} style={styles.previewImage} resizeMode="contain" />
      ) : (
        <View style={styles.videoPreview}>
          <Text style={styles.videoGlyph}>▶</Text>
          <Text style={styles.videoLabel}>VIDEO CLIP SELECTED</Text>
          <Text style={styles.videoSub}>{Math.round(asset.duration ? asset.duration / 1000 : 0)} sec</Text>
        </View>
      )}
      <View style={styles.previewTag}>
        <Text style={styles.previewTagText}>{asset.type === "video" ? "VIDEO" : "PHOTO"}</Text>
      </View>
    </View>
  );

  const renderCreator = () => (
    <View style={styles.creatorScreen}>
      <ExpoStatusBar style="light" />
      <View style={styles.creatorHeader}>
        <Pressable onPress={() => {
          if (creatorMode === "details") setCreatorMode("edit");
          else if (creatorMode === "edit") setCreatorMode("choose");
          else setCreatorOpen(false);
        }} style={styles.headerIconButton}>
          <Text style={styles.headerIcon}>‹</Text>
        </Pressable>
        <View style={styles.headerTitleWrap}>
          <Text style={styles.headerTitle}>{creatorMode === "choose" ? "Create" : creatorMode === "details" ? "New post" : "Edit"}</Text>
          <Text style={styles.headerSubtitle}>BHARATGRAM STUDIO</Text>
        </View>
        {creatorMode === "edit" ? (
          <Pressable style={styles.nextButton} onPress={() => setCreatorMode("details")}>
            <Text style={styles.nextButtonText}>Next</Text>
          </Pressable>
        ) : creatorMode === "details" ? (
          <Pressable style={styles.nextButton} onPress={() => setCreatorOpen(false)}>
            <Text style={styles.nextButtonText}>Done</Text>
          </Pressable>
        ) : <View style={styles.headerSpacer} />}
      </View>

      {creatorMode === "choose" && (
        <ScrollView contentContainerStyle={styles.chooseContent}>
          <View style={styles.createIntro}>
            <View style={styles.tricolourMark}><View style={styles.saffronLine} /><View style={styles.whiteLine} /><View style={styles.greenLine} /></View>
            <Text style={styles.createHeading}>Create something</Text>
            <Text style={styles.createSubheading}>Share a moment with your BharatGram community.</Text>
          </View>
          <Pressable style={styles.cameraTile} onPress={openCamera}>
            <View style={styles.cameraTileIcon}><Text style={styles.cameraGlyph}>⌾</Text></View>
            <View style={styles.tileCopy}><Text style={styles.tileTitle}>Camera</Text><Text style={styles.tileDescription}>Capture a photo or record a video</Text></View>
            <Text style={styles.tileArrow}>›</Text>
          </Pressable>
          <Text style={styles.sectionEyebrow}>CHOOSE WHAT TO CREATE</Text>
          <Pressable style={styles.createTile} onPress={() => chooseFromLibrary("photo")}>
            <View style={[styles.tileIcon, styles.photoIcon]}><Text style={styles.tileGlyph}>▧</Text></View>
            <View style={styles.tileCopy}><Text style={styles.tileTitle}>Post</Text><Text style={styles.tileDescription}>Select photos or a carousel from your gallery</Text></View>
            <Text style={styles.tileArrow}>›</Text>
          </Pressable>
          <Pressable style={styles.createTile} onPress={() => chooseFromLibrary("reel")}>
            <View style={[styles.tileIcon, styles.reelIcon]}><Text style={styles.tileGlyph}>▶</Text></View>
            <View style={styles.tileCopy}><Text style={styles.tileTitle}>Reel</Text><Text style={styles.tileDescription}>Choose a video and shape it into a Reel</Text></View>
            <Text style={styles.tileArrow}>›</Text>
          </Pressable>
          <Pressable style={styles.createTile} onPress={() => chooseFromLibrary("video")}>
            <View style={[styles.tileIcon, styles.storyIcon]}><Text style={styles.tileGlyph}>▣</Text></View>
            <View style={styles.tileCopy}><Text style={styles.tileTitle}>Video</Text><Text style={styles.tileDescription}>Start with a video from your device</Text></View>
            <Text style={styles.tileArrow}>›</Text>
          </Pressable>
          <View style={styles.tipCard}><Text style={styles.tipIcon}>✦</Text><Text style={styles.tipText}>Your original photos and videos stay on your device until you choose to share them.</Text></View>
        </ScrollView>
      )}

      {creatorMode === "edit" && currentMedia && (
        <View style={styles.editorBody}>
          <View style={styles.editorCanvasArea}>
            {renderMediaPreview(currentMedia, true)}
            {media.length > 1 && <View style={styles.canvasCounter}><Text style={styles.canvasCounterText}>{activeIndex + 1} / {media.length}</Text></View>}
          </View>
          <View style={styles.editorTopActions}>
            <Text style={styles.editorModeLabel}>{mediaKind === "reel" || isVideo ? "REEL EDITOR" : "PHOTO EDITOR"}</Text>
            <Pressable onPress={() => chooseFromLibrary(mediaKind)}><Text style={styles.replaceText}>＋ Add media</Text></Pressable>
          </View>
          <View style={styles.timelineArea}>
            <View style={styles.timelineHeader}><Text style={styles.timelineTitle}>TIMELINE</Text><Text style={styles.timelineTime}>{isVideo ? "00:00 / VIDEO" : "PHOTO SEQUENCE"}</Text></View>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.timelineStrip}>
              {media.map((asset, index) => (
                <Pressable key={asset.assetId || asset.uri} onPress={() => setActiveIndex(index)} style={[styles.timelineThumb, activeIndex === index && styles.timelineThumbActive]}>
                  {asset.type === "image" ? <Image source={{ uri: asset.uri }} style={styles.timelineImage} /> : <View style={styles.timelineVideo}><Text style={styles.timelinePlay}>▶</Text></View>}
                  <Text style={styles.timelineIndex}>{index + 1}</Text>
                </Pressable>
              ))}
              <Pressable style={styles.addClipButton} onPress={() => chooseFromLibrary(mediaKind)}><Text style={styles.addClipGlyph}>＋</Text></Pressable>
            </ScrollView>
          </View>
          <View style={styles.toolsArea}>
            <Text style={styles.toolsHeading}>EDITING TOOLS</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.toolsStrip}>
              {tools.map((tool) => (
                <Pressable key={tool.name} onPress={() => setActiveTool(tool.name)} style={[styles.toolButton, activeTool === tool.name && styles.toolButtonActive]}>
                  <Text style={[styles.toolGlyph, activeTool === tool.name && styles.toolGlyphActive]}>{tool.icon}</Text>
                  <Text style={[styles.toolName, activeTool === tool.name && styles.toolNameActive]}>{tool.name}</Text>
                </Pressable>
              ))}
            </ScrollView>
            <View style={styles.toolHint}><Text style={styles.toolHintDot}>●</Text><Text style={styles.toolHintText}>{tools.find((tool) => tool.name === activeTool)?.hint}. More controls are coming soon.</Text></View>
          </View>
          <View style={styles.editorFooter}>
            <Pressable style={styles.discardButton} onPress={() => setCreatorMode("choose")}><Text style={styles.discardText}>Replace</Text></Pressable>
            <Pressable style={styles.continueButton} onPress={() => setCreatorMode("details")}><Text style={styles.continueText}>Continue  →</Text></Pressable>
          </View>
        </View>
      )}

      {creatorMode === "details" && (
        <ScrollView contentContainerStyle={styles.detailsContent}>
          <View style={styles.detailsPreviewRow}>
            {currentMedia && <View style={styles.detailsThumb}>{currentMedia.type === "image" ? <Image source={{ uri: currentMedia.uri }} style={styles.detailsImage} /> : <Text style={styles.detailsVideo}>▶</Text>}</View>}
            <View style={styles.detailsCopy}><Text style={styles.detailsTitle}>Almost ready to share</Text><Text style={styles.detailsSub}>Add a caption and choose your audience.</Text></View>
          </View>
          <Text style={styles.fieldLabel}>CAPTION</Text>
          <TextInput value={caption} onChangeText={setCaption} multiline placeholder="Write a caption..." placeholderTextColor="#81838B" style={styles.captionInput} />
          <View style={styles.detailOption}><Text style={styles.detailOptionIcon}>＠</Text><View style={styles.tileCopy}><Text style={styles.tileTitle}>Tag people</Text><Text style={styles.tileDescription}>Mention people in your post</Text></View><Text style={styles.tileArrow}>›</Text></View>
          <View style={styles.detailOption}><Text style={styles.detailOptionIcon}>⌖</Text><View style={styles.tileCopy}><Text style={styles.tileTitle}>Add location</Text><Text style={styles.tileDescription}>Let people know where this was taken</Text></View><Text style={styles.tileArrow}>›</Text></View>
          <View style={styles.detailOption}><Text style={styles.detailOptionIcon}>☷</Text><View style={styles.tileCopy}><Text style={styles.tileTitle}>Accessibility</Text><Text style={styles.tileDescription}>Add alternative text for your media</Text></View><Text style={styles.tileArrow}>›</Text></View>
          {publishMessage ? <View style={styles.draftNotice}><Text style={styles.draftNoticeText}>{publishMessage}</Text></View> : null}
          <Pressable style={[styles.publishDisabled, styles.publishEnabled]} disabled={publishing || media.length === 0} onPress={() => void publishPost()}>
            {publishing ? <ActivityIndicator color="#FFFFFF" /> : <Text style={styles.publishEnabledText}>Share post</Text>}
          </Pressable>
        </ScrollView>
      )}
    </View>
  );

  return (
    <View style={styles.screen}>
      {!creatorOpen ? (
        <>
          <ExpoStatusBar style="dark" />
          <WebsiteView
            ref={webViewRef}
            source={{ uri: WEBSITE_URL }}
            style={styles.webView}
            containerStyle={styles.webViewContainer}
            javaScriptEnabled
            domStorageEnabled
            sharedCookiesEnabled
            thirdPartyCookiesEnabled
            setSupportMultipleWindows={false}
            javaScriptCanOpenWindowsAutomatically
            allowsInlineMediaPlayback
            mediaPlaybackRequiresUserAction={false}
            mixedContentMode="never"
            cacheEnabled
            pullToRefreshEnabled={Platform.OS === "android"}
            injectedJavaScriptBeforeContentLoaded={CREATE_BRIDGE + AUTH_SESSION_BRIDGE}
            onMessage={onWebMessage}
            onNavigationStateChange={handleNavigationChange}
            onShouldStartLoadWithRequest={handleShouldStartLoad}
            onLoadStart={() => {
              if (!hasLoadedOnce.current) setLoading(true);
              setLoadError(false);
            }}
            onLoadEnd={() => {
              hasLoadedOnce.current = true;
              setLoading(false);
            }}
            onError={() => {
              setLoading(false);
              setLoadError(true);
            }}
            onHttpError={(event: { nativeEvent: { statusCode: number } }) => {
              if (event.nativeEvent.statusCode >= 500) {
                setLoading(false);
                setLoadError(true);
              }
            }}
            onFileDownload={(event: { nativeEvent: { downloadUrl: string } }) => {
              void Linking.openURL(event.nativeEvent.downloadUrl).catch(() => undefined);
            }}
          />
          {loading && <View pointerEvents="none" style={styles.loadingOverlay}><ActivityIndicator size="large" color="#138A45" /></View>}
          {loadError && (
            <View style={styles.errorOverlay}>
              <Text style={styles.brand}>BharatGram</Text>
              <Text style={styles.errorTitle}>Unable to load BharatGram</Text>
              <Text style={styles.errorMessage}>Please check your internet connection and try again.</Text>
              <Pressable accessibilityRole="button" style={styles.retryButton} onPress={retry}><Text style={styles.retryText}>Try again</Text></Pressable>
            </View>
          )}
        </>
      ) : renderCreator()}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: "#FFFDF8" },
  webViewContainer: { flex: 1, backgroundColor: "#FFFDF8" },
  webView: { flex: 1, backgroundColor: "#FFFDF8" },
  loadingOverlay: { position: "absolute", top: 0, right: 0, bottom: 0, left: 0, alignItems: "center", justifyContent: "center", backgroundColor: "#FFFDF8" },
  errorOverlay: { position: "absolute", top: 0, right: 0, bottom: 0, left: 0, alignItems: "center", justifyContent: "center", paddingHorizontal: 28, backgroundColor: "#FFFDF8" },
  brand: { color: "#138A45", fontSize: 28, fontWeight: "800", marginBottom: 22 },
  errorTitle: { color: "#17243A", fontSize: 19, fontWeight: "700", textAlign: "center" },
  errorMessage: { color: "#6B7280", fontSize: 14, lineHeight: 21, textAlign: "center", marginTop: 9 },
  retryButton: { marginTop: 24, paddingHorizontal: 28, paddingVertical: 12, borderRadius: 24, backgroundColor: "#138A45" },
  retryText: { color: "#FFFFFF", fontSize: 15, fontWeight: "700" },
  creatorScreen: { flex: 1, backgroundColor: "#101114" },
  creatorHeader: { minHeight: 66, paddingHorizontal: 16, paddingTop: Platform.OS === "android" ? 5 : 0, flexDirection: "row", alignItems: "center", borderBottomWidth: 1, borderBottomColor: "#292B31" },
  headerIconButton: { width: 42, height: 46, justifyContent: "center" },
  headerIcon: { color: "#FFFFFF", fontSize: 38, lineHeight: 42, fontWeight: "300" },
  headerTitleWrap: { flex: 1, alignItems: "center" },
  headerTitle: { color: "#FFFFFF", fontSize: 18, fontWeight: "700" },
  headerSubtitle: { color: "#9A9CA5", fontSize: 8, letterSpacing: 2, marginTop: 3, fontWeight: "700" },
  headerSpacer: { width: 42 },
  nextButton: { minWidth: 62, alignItems: "center", justifyContent: "center", paddingVertical: 9, paddingHorizontal: 15, backgroundColor: "#168B4B", borderRadius: 20 },
  nextButtonText: { color: "#FFFFFF", fontSize: 13, fontWeight: "700" },
  chooseContent: { paddingHorizontal: 20, paddingTop: 28, paddingBottom: 34 },
  createIntro: { marginBottom: 27 },
  tricolourMark: { width: 38, height: 5, flexDirection: "row", borderRadius: 4, overflow: "hidden", marginBottom: 17 },
  saffronLine: { flex: 1, backgroundColor: "#FF9933" },
  whiteLine: { flex: 1, backgroundColor: "#FFFFFF" },
  greenLine: { flex: 1, backgroundColor: "#138808" },
  createHeading: { color: "#FFFFFF", fontSize: 27, fontWeight: "800", letterSpacing: -0.6 },
  createSubheading: { color: "#A7A8B0", fontSize: 13, lineHeight: 20, marginTop: 7 },
  cameraTile: { minHeight: 84, borderRadius: 17, backgroundColor: "#1C2522", borderWidth: 1, borderColor: "#285B43", flexDirection: "row", alignItems: "center", paddingHorizontal: 15, marginBottom: 27 },
  cameraTileIcon: { width: 48, height: 48, borderRadius: 15, backgroundColor: "#1D7547", alignItems: "center", justifyContent: "center" },
  cameraGlyph: { color: "#FFFFFF", fontSize: 29 },
  tileCopy: { flex: 1, marginLeft: 14 },
  tileTitle: { color: "#FFFFFF", fontSize: 15, fontWeight: "700" },
  tileDescription: { color: "#A0A2AA", fontSize: 11, lineHeight: 16, marginTop: 4 },
  tileArrow: { color: "#858891", fontSize: 27, paddingLeft: 8 },
  sectionEyebrow: { color: "#858791", fontSize: 10, fontWeight: "800", letterSpacing: 1.6, marginBottom: 11 },
  createTile: { minHeight: 76, flexDirection: "row", alignItems: "center", borderBottomWidth: 1, borderBottomColor: "#292B31" },
  tileIcon: { width: 45, height: 45, borderRadius: 14, alignItems: "center", justifyContent: "center" },
  photoIcon: { backgroundColor: "#233C65" },
  reelIcon: { backgroundColor: "#51315F" },
  storyIcon: { backgroundColor: "#634126" },
  tileGlyph: { color: "#FFFFFF", fontSize: 22, fontWeight: "700" },
  tipCard: { marginTop: 24, padding: 14, borderRadius: 13, backgroundColor: "#1A1B20", flexDirection: "row", alignItems: "center" },
  tipIcon: { color: "#F3B94D", fontSize: 19, marginRight: 11 },
  tipText: { flex: 1, color: "#A8A9B1", fontSize: 11, lineHeight: 17 },
  editorBody: { flex: 1 },
  editorCanvasArea: { flex: 1, minHeight: 190, maxHeight: "43%", backgroundColor: "#08090B", alignItems: "center", justifyContent: "center", padding: 10 },
  previewFrame: { width: "100%", height: "100%", minHeight: 140, backgroundColor: "#191A1F", borderRadius: 9, overflow: "hidden", alignItems: "center", justifyContent: "center" },
  previewFrameLarge: { maxWidth: 430 },
  previewImage: { width: "100%", height: "100%" },
  videoPreview: { flex: 1, width: "100%", alignItems: "center", justifyContent: "center", backgroundColor: "#22242A" },
  videoGlyph: { color: "#FFFFFF", fontSize: 40 },
  videoLabel: { color: "#FFFFFF", fontSize: 10, letterSpacing: 1.8, fontWeight: "800", marginTop: 10 },
  videoSub: { color: "#A6A8B0", fontSize: 12, marginTop: 5 },
  previewTag: { position: "absolute", top: 10, left: 10, paddingHorizontal: 9, paddingVertical: 5, borderRadius: 6, backgroundColor: "rgba(0,0,0,0.65)" },
  previewTagText: { color: "#FFFFFF", fontSize: 8, fontWeight: "800", letterSpacing: 1 },
  canvasCounter: { position: "absolute", right: 18, bottom: 18, paddingHorizontal: 10, paddingVertical: 5, backgroundColor: "rgba(0,0,0,0.65)", borderRadius: 12 },
  canvasCounterText: { color: "#FFFFFF", fontSize: 10 },
  editorTopActions: { height: 43, paddingHorizontal: 17, flexDirection: "row", alignItems: "center", justifyContent: "space-between", borderBottomWidth: 1, borderBottomColor: "#292B31" },
  editorModeLabel: { color: "#A4A6AE", fontSize: 9, fontWeight: "800", letterSpacing: 1.5 },
  replaceText: { color: "#8BCFA9", fontSize: 12, fontWeight: "700" },
  timelineArea: { paddingTop: 12, paddingBottom: 13, borderBottomWidth: 1, borderBottomColor: "#292B31" },
  timelineHeader: { paddingHorizontal: 17, flexDirection: "row", justifyContent: "space-between", marginBottom: 10 },
  timelineTitle: { color: "#FFFFFF", fontSize: 10, fontWeight: "800", letterSpacing: 1.3 },
  timelineTime: { color: "#898B94", fontSize: 9, letterSpacing: 0.8 },
  timelineStrip: { paddingHorizontal: 16, alignItems: "center" },
  timelineThumb: { width: 58, height: 58, borderRadius: 8, marginRight: 8, borderWidth: 2, borderColor: "transparent", overflow: "hidden", backgroundColor: "#26282E" },
  timelineThumbActive: { borderColor: "#3DBA78" },
  timelineImage: { width: "100%", height: "100%" },
  timelineVideo: { flex: 1, alignItems: "center", justifyContent: "center" },
  timelinePlay: { color: "#FFFFFF", fontSize: 17 },
  timelineIndex: { position: "absolute", right: 4, bottom: 3, color: "#FFFFFF", fontSize: 8, fontWeight: "800", textShadowColor: "#000000", textShadowRadius: 4 },
  addClipButton: { width: 48, height: 58, borderRadius: 8, borderWidth: 1, borderColor: "#555861", borderStyle: "dashed", alignItems: "center", justifyContent: "center" },
  addClipGlyph: { color: "#C5C7CD", fontSize: 24 },
  toolsArea: { paddingTop: 14, flex: 1 },
  toolsHeading: { color: "#A4A6AE", fontSize: 9, fontWeight: "800", letterSpacing: 1.5, paddingHorizontal: 17, marginBottom: 9 },
  toolsStrip: { paddingHorizontal: 12, paddingBottom: 9 },
  toolButton: { minWidth: 64, height: 65, alignItems: "center", justifyContent: "center", marginHorizontal: 3, borderRadius: 11, borderWidth: 1, borderColor: "transparent" },
  toolButtonActive: { backgroundColor: "#1D3528", borderColor: "#2F8052" },
  toolGlyph: { color: "#C8CAD0", fontSize: 22, fontWeight: "600" },
  toolGlyphActive: { color: "#75D39D" },
  toolName: { color: "#A6A8B0", fontSize: 9, marginTop: 5 },
  toolNameActive: { color: "#FFFFFF", fontWeight: "700" },
  toolHint: { marginHorizontal: 17, marginTop: 4, padding: 10, borderRadius: 9, backgroundColor: "#1B1C21", flexDirection: "row", alignItems: "center" },
  toolHintDot: { color: "#48B77B", fontSize: 9, marginRight: 8 },
  toolHintText: { color: "#A8AAB2", fontSize: 10, flex: 1 },
  editorFooter: { flexDirection: "row", paddingHorizontal: 16, paddingTop: 12, paddingBottom: Platform.OS === "android" ? 15 : 24, borderTopWidth: 1, borderTopColor: "#292B31" },
  discardButton: { flex: 1, minHeight: 46, borderRadius: 24, borderWidth: 1, borderColor: "#555861", alignItems: "center", justifyContent: "center", marginRight: 9 },
  discardText: { color: "#FFFFFF", fontSize: 13, fontWeight: "700" },
  continueButton: { flex: 1.5, minHeight: 46, borderRadius: 24, backgroundColor: "#168B4B", alignItems: "center", justifyContent: "center", marginLeft: 9 },
  continueText: { color: "#FFFFFF", fontSize: 13, fontWeight: "800" },
  detailsContent: { padding: 20, paddingBottom: 38 },
  detailsPreviewRow: { flexDirection: "row", alignItems: "center", marginBottom: 28 },
  detailsThumb: { width: 68, height: 68, borderRadius: 10, backgroundColor: "#282A30", overflow: "hidden", alignItems: "center", justifyContent: "center" },
  detailsImage: { width: "100%", height: "100%" },
  detailsVideo: { color: "#FFFFFF", fontSize: 24 },
  detailsCopy: { flex: 1, marginLeft: 14 },
  detailsTitle: { color: "#FFFFFF", fontSize: 16, fontWeight: "700" },
  detailsSub: { color: "#A2A4AC", fontSize: 11, lineHeight: 17, marginTop: 4 },
  fieldLabel: { color: "#A4A6AE", fontSize: 10, fontWeight: "800", letterSpacing: 1.4, marginBottom: 10 },
  captionInput: { minHeight: 125, padding: 14, borderRadius: 12, backgroundColor: "#1B1C21", color: "#FFFFFF", fontSize: 14, textAlignVertical: "top", borderWidth: 1, borderColor: "#34363D", marginBottom: 18 },
  detailOption: { minHeight: 67, flexDirection: "row", alignItems: "center", borderBottomWidth: 1, borderBottomColor: "#292B31" },
  detailOptionIcon: { width: 35, color: "#D6D7DC", fontSize: 23, textAlign: "center" },
  draftNotice: { padding: 13, borderRadius: 10, backgroundColor: "#332A1C", marginTop: 23 },
  draftNoticeText: { color: "#E6C995", fontSize: 11, lineHeight: 17 },
  publishDisabled: { marginTop: 20, height: 48, borderRadius: 24, backgroundColor: "#3A3C42", alignItems: "center", justifyContent: "center" },
  publishDisabledText: { color: "#A6A8AE", fontSize: 13, fontWeight: "800" },
  publishEnabled: { backgroundColor: "#168B4B" },
  publishEnabledText: { color: "#FFFFFF", fontSize: 13, fontWeight: "800" },
});

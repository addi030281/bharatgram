import { useCallback, useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  BackHandler,
  Linking,
  Platform,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { StatusBar as ExpoStatusBar } from "expo-status-bar";
import { WebView } from "react-native-webview";

const WebsiteView: any = WebView;
const WEBSITE_URL = "https://bharatgram-git-feature-native-mobile-foundation-play-bold1.vercel.app/?x-vercel-protection-bypass=b8nKGlDKFh4wEfh23kNMPjy8qivFKQ1R&x-vercel-set-bypass-cookie=true";

export default function App() {
  const webViewRef = useRef<any>(null);
  const [canGoBack, setCanGoBack] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const hasLoadedOnce = useRef(false);

  useEffect(() => {
    if (Platform.OS !== "android") return;

    const subscription = BackHandler.addEventListener("hardwareBackPress", () => {
      if (canGoBack) {
        webViewRef.current?.goBack();
        return true;
      }
      return false;
    });

    return () => subscription.remove();
  }, [canGoBack]);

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

  return (
    <View style={styles.screen}>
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
        onNavigationStateChange={handleNavigationChange}
        onShouldStartLoadWithRequest={handleShouldStartLoad}
        onLoadStart={() => {
          // Only cover the first page load. Later website navigation and auth
          // redirects must remain visible even if WebView does not emit a
          // matching load-end event for a client-side transition.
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

      {loading && (
        <View pointerEvents="none" style={styles.loadingOverlay}>
          <ActivityIndicator size="large" color="#138A45" />
        </View>
      )}

      {loadError && (
        <View style={styles.errorOverlay}>
          <Text style={styles.brand}>BharatGram</Text>
          <Text style={styles.errorTitle}>Unable to load BharatGram</Text>
          <Text style={styles.errorMessage}>
            Please check your internet connection and try again.
          </Text>
          <TouchableOpacity accessibilityRole="button" style={styles.retryButton} onPress={retry}>
            <Text style={styles.retryText}>Try again</Text>
          </TouchableOpacity>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: "#FFFDF8",
  },
  webViewContainer: {
    flex: 1,
    backgroundColor: "#FFFDF8",
  },
  webView: {
    flex: 1,
    backgroundColor: "#FFFDF8",
  },
  loadingOverlay: {
    position: "absolute",
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#FFFDF8",
  },
  errorOverlay: {
    position: "absolute",
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 28,
    backgroundColor: "#FFFDF8",
  },
  brand: {
    color: "#138A45",
    fontSize: 28,
    fontWeight: "800",
    marginBottom: 22,
  },
  errorTitle: {
    color: "#17243A",
    fontSize: 19,
    fontWeight: "700",
    textAlign: "center",
  },
  errorMessage: {
    color: "#6B7280",
    fontSize: 14,
    lineHeight: 21,
    textAlign: "center",
    marginTop: 9,
  },
  retryButton: {
    marginTop: 24,
    paddingHorizontal: 28,
    paddingVertical: 12,
    borderRadius: 24,
    backgroundColor: "#138A45",
  },
  retryText: {
    color: "#FFFFFF",
    fontSize: 15,
    fontWeight: "700",
  },
});

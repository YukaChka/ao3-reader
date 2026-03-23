import React, { useRef, useCallback, forwardRef, useImperativeHandle, useEffect } from 'react';
import {
  View,
  StyleSheet,
  Animated,
  Easing,
  Text,
  TouchableOpacity,
  Platform,
  ActivityIndicator,
} from 'react-native';
import { WebView, WebViewNavigation, WebViewMessageEvent } from 'react-native-webview';
import { Ionicons } from '@expo/vector-icons';
import { ThemeColors, WebViewMessage, NavigationState } from '../types';
import { generateReaderCSS, buildStyleInjectionJS } from '../utils/readerStyles';
import { buildInjectedJS } from '../utils/jsInjection';
import { ReaderSettings } from '../types';

// ─── Constants ────────────────────────────────────────────────────────────────

const AO3_HOME = 'https://archiveofourown.org';

// Domains allowed without a warning
const ALLOWED_DOMAINS = [
  'archiveofourown.org',
  'ao3.org',
];

// ─── Public Handle ────────────────────────────────────────────────────────────

export interface WebReaderHandle {
  goBack: () => void;
  goForward: () => void;
  reload: () => void;
  injectJS: (js: string) => void;
  loadUrl: (url: string) => void;
}

// ─── Props ────────────────────────────────────────────────────────────────────

interface WebReaderProps {
  settings: ReaderSettings;
  theme: ThemeColors;
  onMessage: (message: WebViewMessage) => void;
  onNavigationChange: (state: NavigationState) => void;
  onLoadError?: (url: string) => void;
  onOpenInNewTab?: (url: string) => void;
}

// ─── Component ────────────────────────────────────────────────────────────────

export const WebReader = forwardRef<WebReaderHandle, WebReaderProps>(
  function WebReader({ settings, theme, onMessage, onNavigationChange, onLoadError, onOpenInNewTab }, ref) {
    const webViewRef = useRef<WebView>(null);
    const [isLoading, setIsLoading] = React.useState(true);
    const [loadError, setLoadError] = React.useState<string | null>(null);
    // sourceUrl is the URL passed to <WebView source> — only updated by loadUrl()
    // so that onNavigationStateChange never feeds back into the source prop.
    const [sourceUrl, setSourceUrl] = React.useState(AO3_HOME);
    // currentUrlRef tracks what the WebView is actually showing (updated from
    // onNavigationStateChange) without causing re-renders or WebView reloads.
    const currentUrlRef = useRef(AO3_HOME);
    const [loadProgress, setLoadProgress] = React.useState(0);

    // Nav overlay — shown on load start, hidden 1.5s after load end
    const [navOverlayVisible, setNavOverlayVisible] = React.useState(true);
    const navOverlayOpacity = useRef(new Animated.Value(1)).current;
    const hideOverlayTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

    const showNavOverlay = useCallback(() => {
      if (hideOverlayTimer.current) clearTimeout(hideOverlayTimer.current);
      navOverlayOpacity.setValue(1);
      setNavOverlayVisible(true);
    }, [navOverlayOpacity]);

    const hideNavOverlay = useCallback(() => {
      hideOverlayTimer.current = setTimeout(() => {
        Animated.timing(navOverlayOpacity, {
          toValue: 0,
          duration: 300,
          useNativeDriver: true,
        }).start(() => setNavOverlayVisible(false));
      }, 500);
    }, [navOverlayOpacity]);

    // ── Expose imperative handle ─────────────────────────────────────────────

    useImperativeHandle(ref, () => ({
      goBack: () => webViewRef.current?.goBack(),
      goForward: () => webViewRef.current?.goForward(),
      reload: () => webViewRef.current?.reload(),
      injectJS: (js: string) => webViewRef.current?.injectJavaScript(js),
      loadUrl: (url: string) => {
        if (url === currentUrlRef.current) {
          // Same URL — reload in place (triggers a single PAGE_LOADED)
          webViewRef.current?.reload();
        } else {
          // Different URL — update source prop to trigger one controlled navigation
          setSourceUrl(url);
        }
      },
    }));

    // ── Build injection scripts ──────────────────────────────────────────────

    const buildInjectionScript = useCallback(() => {
      const css = generateReaderCSS({
        theme: settings.theme,
        fontSize: settings.fontSize,
        lineSpacing: settings.lineSpacing,
        fontFamily: settings.fontFamily,
        showImages: settings.showImages,
      });
      const cssJS = buildStyleInjectionJS(css, theme.surface, theme.textSecondary);
      const behaviorJS = buildInjectedJS();
      return `${cssJS}\n${behaviorJS}`;
    }, [settings, theme]);

    // ── Handle messages from WebView ─────────────────────────────────────────

    const handleMessage = useCallback(
      (event: WebViewMessageEvent) => {
        try {
          const data = JSON.parse(event.nativeEvent.data) as WebViewMessage;
          onMessage(data);
        } catch {
          // Non-JSON message — ignore
        }
      },
      [onMessage]
    );

    // ── Navigation events ────────────────────────────────────────────────────

    // Health-check snippet — injected after navigation to catch any missed signals.
    // ao3r.checkAndReinit() has built-in dedup: no-op if already signaled within 1s.
    const HEALTH_CHECK_JS = `window.ao3r&&window.ao3r.checkAndReinit&&window.ao3r.checkAndReinit();true;`;

    const prevLoadingRef = useRef(false);
    const handleNavigationStateChange = useCallback(
      (navState: WebViewNavigation) => {
        // Track current URL in a ref — never feed it back into source.uri.
        // Setting source.uri from onNavigationStateChange creates a feedback
        // loop: redirects or hash changes produce a new URL → source updates →
        // WebView reloads → new URL → repeat endlessly.
        currentUrlRef.current = navState.url;
        setIsLoading(navState.loading);
        onNavigationChange({
          canGoBack: navState.canGoBack,
          canGoForward: navState.canGoForward,
          currentUrl: navState.url,
          title: navState.title || '',
          isLoading: navState.loading,
          loadingProgress: loadProgress,
        });
        // Inject health-check when loading transitions to false (navigation complete).
        // Fires for both full page loads AND Turbolinks pushState navigations on iOS.
        // The 500ms delay lets Turbolinks finish the body swap before we query DOM.
        if (!navState.loading && prevLoadingRef.current) {
          setTimeout(() => webViewRef.current?.injectJavaScript(HEALTH_CHECK_JS), 500);
        }
        prevLoadingRef.current = navState.loading;
      },
      [onNavigationChange, loadProgress]
    );

    const handleLoadStart = useCallback(() => {
      setIsLoading(true);
      setLoadError(null);
      setLoadProgress(0);
      showNavOverlay();
    }, [showNavOverlay]);

    const handleLoadEnd = useCallback(() => {
      setIsLoading(false);
      setLoadProgress(1);
      hideNavOverlay();
      // Secondary health-check for platforms where onNavigationStateChange
      // doesn't reliably fire on Turbolinks navigations (e.g. Android).
      setTimeout(() => webViewRef.current?.injectJavaScript(HEALTH_CHECK_JS), 600);
    }, [hideNavOverlay]);

    const handleLoadProgress = useCallback(
      (event: { nativeEvent: { progress: number } }) => {
        setLoadProgress(event.nativeEvent.progress);
      },
      []
    );

    const handleError = useCallback(() => {
      setIsLoading(false);
      setNavOverlayVisible(false);
      setLoadError('connection_error');
      onLoadError?.(currentUrlRef.current);
    }, [onLoadError]);

    // ── Render ───────────────────────────────────────────────────────────────

    const styles = makeStyles(theme);

    return (
      <View style={styles.container}>
        {/* Loading progress bar */}
        {isLoading && (
          <View style={styles.progressBarTrack}>
            <View style={[styles.progressBarFill, { width: `${loadProgress * 100}%` as `${number}%` }]} />
          </View>
        )}

        {/* Error state */}
        {loadError ? (
          <View style={styles.errorContainer}>
            <Ionicons name="shield-outline" size={56} color={theme.textMuted} />
            <Text style={styles.errorTitle}>AO3 недоступен</Text>
            <Text style={styles.errorMessage}>
              Сайт заблокирован в вашем регионе или отсутствует интернет-соединение.
            </Text>
            <View style={styles.errorHint}>
              <Ionicons name="lock-closed-outline" size={14} color={theme.accent} />
              <Text style={styles.errorHintText}>Попробуйте включить VPN и перезагрузить</Text>
            </View>
            <TouchableOpacity
              style={styles.retryButton}
              onPress={() => {
                setLoadError(null);
                setNavOverlayVisible(true);
                navOverlayOpacity.setValue(1);
                webViewRef.current?.reload();
              }}
            >
              <Ionicons name="refresh" size={16} color="#fff" />
              <Text style={styles.retryButtonText}>Перезагрузить</Text>
            </TouchableOpacity>
          </View>
        ) : (
          <WebView
            ref={webViewRef}
            source={{ uri: sourceUrl }}
            style={styles.webView}
            onMessage={handleMessage}
            onNavigationStateChange={handleNavigationStateChange}
            onLoadStart={handleLoadStart}
            onLoadEnd={handleLoadEnd}
            onLoadProgress={handleLoadProgress}
            onError={handleError}
            onOpenWindow={(e) => {
              const url = e.nativeEvent.targetUrl;
              if (url) onOpenInNewTab?.(url);
            }}
            injectedJavaScript={buildInjectionScript()}
            injectedJavaScriptBeforeContentLoaded={`
              (function(){
                var meta = document.querySelector('meta[name="viewport"]');
                if (meta) {
                  meta.content = 'width=device-width, initial-scale=1, viewport-fit=cover';
                } else {
                  meta = document.createElement('meta');
                  meta.name = 'viewport';
                  meta.content = 'width=device-width, initial-scale=1, viewport-fit=cover';
                  document.head && document.head.appendChild(meta);
                }
              })();
              ${buildInjectedJS()}
            `}
            javaScriptEnabled
            domStorageEnabled
            allowsBackForwardNavigationGestures={Platform.OS === 'ios'}
            allowsInlineMediaPlayback
            mediaPlaybackRequiresUserAction={false}
            sharedCookiesEnabled
            thirdPartyCookiesEnabled={false}
            originWhitelist={['https://*', 'http://*']}
            // Android-specific: allow mixed content for images
            mixedContentMode="compatibility"
            // Disable zooming — we handle font size ourselves
            scalesPageToFit={false}
            textZoom={100}
            // Suppress default context menu (we inject our own)
            allowsLinkPreview={false}
            // Performance
            cacheEnabled
            cacheMode="LOAD_CACHE_ELSE_NETWORK"
            renderLoading={() => (
              <View style={styles.loadingOverlay}>
                <ActivityIndicator size="large" color={theme.accent} />
              </View>
            )}
          />
        )}

        {/* Nav overlay — covers page during load + 1s after, prevents flash */}
        {navOverlayVisible && (
          <Animated.View style={[styles.navOverlay, { opacity: navOverlayOpacity }]}>
            <PulseRing color={theme.accent} />
          </Animated.View>
        )}
      </View>
    );
  }
);

// ─── Pulse animation ──────────────────────────────────────────────────────────

function PulseRing({ color }: { color: string }) {
  const scale = useRef(new Animated.Value(0.4)).current;
  const opacity = useRef(new Animated.Value(0.8)).current;

  useEffect(() => {
    const anim = Animated.loop(
      Animated.parallel([
        Animated.timing(scale, {
          toValue: 1.6,
          duration: 900,
          easing: Easing.out(Easing.ease),
          useNativeDriver: true,
        }),
        Animated.timing(opacity, {
          toValue: 0,
          duration: 900,
          easing: Easing.out(Easing.ease),
          useNativeDriver: true,
        }),
      ])
    );
    anim.start();
    return () => anim.stop();
  }, [scale, opacity]);

  return (
    <Animated.View
      style={{
        width: 48,
        height: 48,
        borderRadius: 24,
        borderWidth: 2,
        borderColor: color,
        transform: [{ scale }],
        opacity,
      }}
    />
  );
}

// ─── Styles ───────────────────────────────────────────────────────────────────

function makeStyles(theme: ThemeColors) {
  return StyleSheet.create({
    container: {
      flex: 1,
      backgroundColor: theme.background,
    },
    webView: {
      flex: 1,
      backgroundColor: theme.background,
    },
    progressBarTrack: {
      position: 'absolute',
      top: 0,
      left: 0,
      right: 0,
      height: 2,
      backgroundColor: theme.border,
      zIndex: 10,
    },
    progressBarFill: {
      height: 2,
      backgroundColor: theme.accent,
    },
    loadingOverlay: {
      ...StyleSheet.absoluteFillObject,
      backgroundColor: theme.background,
      alignItems: 'center',
      justifyContent: 'center',
      zIndex: 10,
    },
    navOverlay: {
      ...StyleSheet.absoluteFillObject,
      backgroundColor: theme.background,
      alignItems: 'center',
      justifyContent: 'center',
      zIndex: 20,
    },
    errorContainer: {
      flex: 1,
      alignItems: 'center',
      justifyContent: 'center',
      padding: 36,
      gap: 14,
      backgroundColor: theme.background,
    },
    errorTitle: {
      fontSize: 22,
      fontWeight: '700',
      color: theme.text,
      marginTop: 8,
      textAlign: 'center',
    },
    errorMessage: {
      fontSize: 15,
      color: theme.textMuted,
      textAlign: 'center',
      lineHeight: 22,
    },
    errorHint: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      backgroundColor: theme.surface,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: theme.border,
      borderRadius: 10,
      paddingHorizontal: 14,
      paddingVertical: 10,
    },
    errorHintText: {
      fontSize: 13,
      color: theme.accent,
    },
    retryButton: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      marginTop: 8,
      backgroundColor: theme.accent,
      paddingHorizontal: 28,
      paddingVertical: 12,
      borderRadius: 12,
    },
    retryButtonText: {
      color: '#fff',
      fontWeight: '700',
      fontSize: 15,
    },
  });
}

import React, { useState, useCallback, useRef, useEffect } from 'react';
import {
  View,
  Text,
  ScrollView,
  FlatList,
  TouchableOpacity,
  StyleSheet,
  Alert,
  Platform,
  AppState,
  AppStateStatus,
  Animated,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import WebView, { WebViewMessageEvent } from 'react-native-webview';
import { Ionicons } from '@expo/vector-icons';
import { ThemeColors, THEMES, ThemeMode } from '../types';
import {
  SavedWork,
  SavedTheme,
  SAVED_THEMES,
  SAVED_FONT_FAMILIES,
  SAVED_LINE_HEIGHTS,
  SavedReaderSettings,
  DEFAULT_SAVED_READER_SETTINGS,
  buildSavedHtml,
  buildReaderUpdateJS,
  useSavedWorks,
} from '../hooks/useSavedWorks';
import { SavedBundle, BundleChapter } from '../hooks/useSavedBundles';
import { Quote } from '../hooks/useQuotes';
import { buildScrollToPercentJS } from '../utils/jsInjection';

interface ActiveReader {
  title: string;
  chapterTitle: string;
  author: string;
  fandoms: string;
  url: string;
  isTranslated: boolean;
  bodyHtml: string;
  initialScrollPercent: number;
  onScrollSave: (pct: number) => void;
}

interface SavedWorksScreenProps {
  onClose: () => void;
  theme: ThemeColors;
  bundles: SavedBundle[];
  onDeleteBundle: (id: string) => Promise<void>;
  onReadBundleChapter: (bundle: SavedBundle, chapter: BundleChapter) => Promise<string | null>;
  onUpdateBundleChapterScroll: (bundleId: string, chapterId: string, scrollPercent: number) => void;
  onAddQuote?: (quote: Omit<Quote, 'id' | 'savedAt'>) => void;
  navigateTarget?: { url: string; scrollPercent: number } | null;
  onNavigateHandled?: () => void;
}

const FONT_SIZE_STEPS = [14, 17, 20, 24] as const;

export function SavedWorksScreen({
  onClose,
  theme,
  bundles,
  onDeleteBundle,
  onReadBundleChapter,
  onUpdateBundleChapterScroll,
  onAddQuote,
  navigateTarget,
  onNavigateHandled,
}: SavedWorksScreenProps) {
  const { works, updateWorkScroll, deleteWork, readWorkHtml, isLoaded: worksLoaded } = useSavedWorks();
  const styles = makeStyles(theme);

  // ── Navigation state ─────────────────────────────────────────────────────────
  const [selectedBundleId, setSelectedBundleId] = useState<string | null>(null);
  const selectedBundle = selectedBundleId ? bundles.find((b) => b.id === selectedBundleId) ?? null : null;
  const [activeReader, setActiveReader] = useState<ActiveReader | null>(null);

  // ── Reader settings (persist across opens) ──────────────────────────────────
  const [readerSettings, setReaderSettings] = useState<SavedReaderSettings>(DEFAULT_SAVED_READER_SETTINGS);

  // ── WebView ref for JS injection ────────────────────────────────────────────
  const webViewRef = useRef<WebView>(null);
  const webViewReadyRef = useRef(false);
  const pendingInjection = useRef<string | null>(null);

  // Scroll persistence
  const scrollPercentRef = useRef(0);
  const pendingScrollRef = useRef(0);

  // Text selection for quote saving
  const [selectionActive, setSelectionActive] = useState(false);
  const [selectionText, setSelectionText] = useState('');
  const floatBtnOpacity = useRef(new Animated.Value(0)).current;

  // Save scroll when app goes to background
  useEffect(() => {
    if (!activeReader) return;
    const sub = AppState.addEventListener('change', (state: AppStateStatus) => {
      if (state === 'background' || state === 'inactive') {
        activeReader.onScrollSave(scrollPercentRef.current);
      }
    });
    return () => sub.remove();
  }, [activeReader]);

  // Handle messages from WebView
  const handleMessage = useCallback((event: WebViewMessageEvent) => {
    try {
      const { type, payload } = JSON.parse(event.nativeEvent.data);
      if (type === 'SCROLL_POSITION') {
        scrollPercentRef.current = payload.percentage;
      } else if (type === 'TEXT_SELECTED') {
        setSelectionText(payload.text as string);
        setSelectionActive(true);
        Animated.timing(floatBtnOpacity, { toValue: 1, duration: 200, useNativeDriver: true }).start();
      } else if (type === 'TEXT_DESELECTED') {
        setSelectionActive(false);
        Animated.timing(floatBtnOpacity, { toValue: 0, duration: 150, useNativeDriver: true }).start();
      }
    } catch {}
  }, [floatBtnOpacity]);

  // Inject when settings change — and restore scroll after reflow
  useEffect(() => {
    if (!activeReader) return;
    const js = buildReaderUpdateJS(readerSettings);
    if (webViewReadyRef.current) {
      webViewRef.current?.injectJavaScript(js);
      const pct = scrollPercentRef.current;
      if (pct > 1) {
        setTimeout(() => {
          webViewRef.current?.injectJavaScript(buildScrollToPercentJS(pct, true));
        }, 100);
      }
    } else {
      pendingInjection.current = js;
    }
  }, [readerSettings, activeReader]);

  // ── Auto-navigate to chapter from quote ──────────────────────────────────────
  useEffect(() => {
    if (!navigateTarget) return;
    const { url, scrollPercent } = navigateTarget;

    // Search bundles (available immediately from prop)
    for (const bundle of bundles) {
      const chapter = bundle.chapters.find((c) => c.url === url);
      if (chapter) {
        pendingScrollRef.current = scrollPercent;
        setSelectedBundleId(bundle.id);
        handleOpenBundleChapter(bundle, chapter);
        onNavigateHandled?.();
        return;
      }
    }

    // Search single works (wait for load)
    if (worksLoaded) {
      const work = works.find((w) => w.url === url);
      if (work) {
        pendingScrollRef.current = scrollPercent;
        handleOpen(work);
        onNavigateHandled?.();
        return;
      }
    }

    // Not found offline
    onNavigateHandled?.();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [navigateTarget, worksLoaded]);

  // ── Save quote from offline reader ────────────────────────────────────────────
  const handleSaveQuote = useCallback(() => {
    if (!selectionText || !activeReader || !onAddQuote) return;
    onAddQuote({
      originalText: selectionText,
      workTitle: activeReader.title,
      chapterTitle: activeReader.chapterTitle,
      author: activeReader.author,
      url: activeReader.url,
      scrollPercent: scrollPercentRef.current,
    });
    Animated.timing(floatBtnOpacity, { toValue: 0, duration: 150, useNativeDriver: true }).start();
    setSelectionActive(false);
  }, [selectionText, activeReader, onAddQuote, floatBtnOpacity]);

  // ── Open a single saved work ─────────────────────────────────────────────────
  const handleOpen = useCallback(
    async (work: SavedWork) => {
      const html = await readWorkHtml(work);
      if (!html) { Alert.alert('Ошибка', 'Не удалось открыть файл.'); return; }
      const bodyMatch = html.match(/<body[^>]*>([\s\S]*)<\/body>/i);
      const bodyHtml = bodyMatch ? bodyMatch[1] : html;
      webViewReadyRef.current = false;
      pendingInjection.current = null;
      scrollPercentRef.current = 0;
      pendingScrollRef.current = work.scrollPercent ?? 0;
      setActiveReader({
        title: work.title, chapterTitle: work.chapterTitle,
        author: work.author, fandoms: work.fandoms,
        url: work.url, isTranslated: work.isTranslated, bodyHtml,
        initialScrollPercent: work.scrollPercent ?? 0,
        onScrollSave: (pct) => updateWorkScroll(work.id, pct),
      });
    },
    [readWorkHtml, updateWorkScroll]
  );

  // ── Open a bundle chapter ────────────────────────────────────────────────────
  const handleOpenBundleChapter = useCallback(
    async (bundle: SavedBundle, chapter: BundleChapter) => {
      const html = await onReadBundleChapter(bundle, chapter);
      if (!html) { Alert.alert('Ошибка', 'Не удалось открыть файл.'); return; }
      const bodyMatch = html.match(/<body[^>]*>([\s\S]*)<\/body>/i);
      const bodyHtml = bodyMatch ? bodyMatch[1] : html;
      webViewReadyRef.current = false;
      pendingInjection.current = null;
      scrollPercentRef.current = 0;
      pendingScrollRef.current = chapter.scrollPercent ?? 0;
      setActiveReader({
        title: bundle.title, chapterTitle: chapter.title,
        author: bundle.author, fandoms: bundle.fandoms,
        url: chapter.url, isTranslated: false, bodyHtml,
        initialScrollPercent: chapter.scrollPercent ?? 0,
        onScrollSave: (pct) => onUpdateBundleChapterScroll(bundle.id, chapter.id, pct),
      });
    },
    [onReadBundleChapter, onUpdateBundleChapterScroll]
  );

  // ── Delete single work ───────────────────────────────────────────────────────
  const handleDelete = useCallback(
    (work: SavedWork) => {
      Alert.alert(
        'Удалить работу?',
        `"${work.title}" будет удалена без возможности восстановления.`,
        [
          { text: 'Отмена', style: 'cancel' },
          { text: 'Удалить', style: 'destructive', onPress: () => deleteWork(work.id) },
        ]
      );
    },
    [deleteWork]
  );

  // ── Delete bundle ────────────────────────────────────────────────────────────
  const handleDeleteBundle = useCallback(
    (bundle: SavedBundle) => {
      Alert.alert(
        'Удалить фанфик?',
        `"${bundle.title}" и все его главы будут удалены.`,
        [
          { text: 'Отмена', style: 'cancel' },
          {
            text: 'Удалить', style: 'destructive',
            onPress: () => {
              onDeleteBundle(bundle.id);
              if (selectedBundleId === bundle.id) setSelectedBundleId(null);
            },
          },
        ]
      );
    },
    [onDeleteBundle, selectedBundle]
  );

  // ── Settings helpers ────────────────────────────────────────────────────────
  const updateSettings = useCallback((patch: Partial<SavedReaderSettings>) => {
    setReaderSettings((prev) => ({ ...prev, ...patch }));
  }, []);

  const cycleFontFamily = useCallback(() => {
    setReaderSettings((prev) => ({
      ...prev,
      fontFamilyIdx: (prev.fontFamilyIdx + 1) % SAVED_FONT_FAMILIES.length,
    }));
  }, []);

  const cycleLineHeight = useCallback(() => {
    setReaderSettings((prev) => ({
      ...prev,
      lineHeightIdx: (prev.lineHeightIdx + 1) % SAVED_LINE_HEIGHTS.length,
    }));
  }, []);

  const increaseFontSize = useCallback(() => {
    setReaderSettings((prev) => {
      const idx = FONT_SIZE_STEPS.indexOf(prev.fontSize as typeof FONT_SIZE_STEPS[number]);
      const nextIdx = Math.min(idx + 1, FONT_SIZE_STEPS.length - 1);
      return { ...prev, fontSize: FONT_SIZE_STEPS[nextIdx] };
    });
  }, []);

  const decreaseFontSize = useCallback(() => {
    setReaderSettings((prev) => {
      const idx = FONT_SIZE_STEPS.indexOf(prev.fontSize as typeof FONT_SIZE_STEPS[number]);
      const nextIdx = Math.max(idx - 1, 0);
      return { ...prev, fontSize: FONT_SIZE_STEPS[nextIdx] };
    });
  }, []);

  // ── Reader view ─────────────────────────────────────────────────────────────
  if (activeReader) {
    const readerHtml = buildSavedHtml({
      title: activeReader.title,
      chapterTitle: activeReader.chapterTitle,
      author: activeReader.author,
      fandoms: activeReader.fandoms,
      url: activeReader.url,
      isTranslated: activeReader.isTranslated,
      bodyHtml: activeReader.bodyHtml,
      readerSettings,
    });

    const t = THEMES[readerSettings.theme as ThemeMode];
    const canIncreaseFont = readerSettings.fontSize !== 24;
    const canDecreaseFont = readerSettings.fontSize !== 14;

    const THEME_ICONS: Record<SavedTheme, keyof typeof Ionicons.glyphMap> = {
      dark: 'moon', light: 'sunny', sepia: 'book',
    };
    const THEME_CYCLE: SavedTheme[] = ['dark', 'light', 'sepia'];
    const LH_ICONS: Record<number, keyof typeof Ionicons.glyphMap> = {
      0: 'reorder-two', 1: 'reorder-three', 2: 'reorder-four', 3: 'menu',
    };

    return (
      <View style={{ flex: 1, backgroundColor: t.background }}>
        {/* Header */}
        <SafeAreaView edges={['top']} style={{ backgroundColor: t.toolbarBg }}>
          <View style={[rStyles.header, { backgroundColor: t.toolbarBg, borderBottomColor: t.border }]}>
            <TouchableOpacity
              onPress={() => {
                activeReader.onScrollSave(scrollPercentRef.current);
                setActiveReader(null);
              }}
              style={rStyles.backBtn}
              hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
            >
              <Ionicons name="arrow-back" size={20} color={t.textSecondary} />
            </TouchableOpacity>
            <View style={rStyles.headerCenter}>
              <Text style={[rStyles.headerTitle, { color: t.text }]} numberOfLines={1}>
                {activeReader.title}
              </Text>
              {activeReader.chapterTitle ? (
                <Text style={[rStyles.headerChapter, { color: t.accent }]} numberOfLines={1}>
                  {activeReader.chapterTitle}
                </Text>
              ) : null}
            </View>
          </View>
        </SafeAreaView>

        {/* WebView */}
        <WebView
          ref={webViewRef}
          source={{ html: readerHtml }}
          style={{ flex: 1, backgroundColor: t.background }}
          javaScriptEnabled
          scalesPageToFit={false}
          textZoom={100}
          onMessage={handleMessage}
          onLoadEnd={() => {
            webViewReadyRef.current = true;
            webViewRef.current?.injectJavaScript(`(function(){if(window.__AO3R_SCROLL__)return;window.__AO3R_SCROLL__=true;var t=null;window.addEventListener('scroll',function(){clearTimeout(t);t=setTimeout(function(){var h=document.documentElement.scrollHeight-window.innerHeight;var p=h>0?(window.scrollY/h)*100:0;window.ReactNativeWebView.postMessage(JSON.stringify({type:'SCROLL_POSITION',payload:{percentage:Math.round(p*10)/10}}));},200);},{passive:true});})();true;`);
            webViewRef.current?.injectJavaScript(`(function(){if(window.__AO3R_SEL__)return;window.__AO3R_SEL__=true;var t=null,last='';document.addEventListener('selectionchange',function(){clearTimeout(t);t=setTimeout(function(){var s=window.getSelection();var txt=s?s.toString().trim():'';if(txt.length>2){if(txt===last)return;last=txt;try{window.ReactNativeWebView.postMessage(JSON.stringify({type:'TEXT_SELECTED',payload:{text:txt}}));}catch(e){}}else if(last){last='';try{window.ReactNativeWebView.postMessage(JSON.stringify({type:'TEXT_DESELECTED',payload:{}}));}catch(e){};}},300);});document.addEventListener('contextmenu',function(e){e.preventDefault();});})();true;`);
            if (pendingInjection.current) {
              webViewRef.current?.injectJavaScript(pendingInjection.current);
              pendingInjection.current = null;
            }
            const pct = pendingScrollRef.current;
            if (pct > 1) {
              setTimeout(() => {
                webViewRef.current?.injectJavaScript(buildScrollToPercentJS(pct, false));
              }, 600);
              pendingScrollRef.current = 0;
            }
          }}
        />

        {/* Floating save-quote button */}
        {onAddQuote && (
          <Animated.View
            style={{
              position: 'absolute', top: '45%', alignSelf: 'center',
              zIndex: 50, opacity: floatBtnOpacity,
            }}
            pointerEvents={selectionActive ? 'auto' : 'none'}
          >
            <TouchableOpacity
              style={{
                flexDirection: 'row', alignItems: 'center', gap: 6,
                paddingHorizontal: 16, paddingVertical: 10, borderRadius: 20,
                backgroundColor: t.surface, borderWidth: 1, borderColor: t.accent,
                elevation: 8,
              }}
              onPress={handleSaveQuote}
              activeOpacity={0.8}
            >
              <Ionicons name="bookmark-outline" size={16} color={t.accent} />
              <Text style={{ color: t.accent, fontWeight: '700', fontSize: 14 }}>Save</Text>
            </TouchableOpacity>
          </Animated.View>
        )}

        {/* Bottom toolbar */}
        <SafeAreaView edges={['bottom']} style={{ backgroundColor: t.toolbarBg }}>
          <View style={makeToolbarStyles(t).wrapper}>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={makeToolbarStyles(t).toolbar}
              bounces={false}
            >
              {/* Theme */}
              <Btn
                icon={THEME_ICONS[readerSettings.theme]}
                label={readerSettings.theme === 'dark' ? 'Dark' : readerSettings.theme === 'light' ? 'Light' : 'Sepia'}
                accent
                theme={t}
                onPress={() => {
                  const idx = THEME_CYCLE.indexOf(readerSettings.theme);
                  updateSettings({ theme: THEME_CYCLE[(idx + 1) % THEME_CYCLE.length] });
                }}
              />

              <Div theme={t} />

              {/* Font size */}
              <Btn icon="remove" label="" disabled={!canDecreaseFont} theme={t} onPress={decreaseFontSize} />
              <View style={makeToolbarStyles(t).badge}>
                <Text style={makeToolbarStyles(t).badgeText}>{readerSettings.fontSize}</Text>
              </View>
              <Btn icon="add" label="" disabled={!canIncreaseFont} theme={t} onPress={increaseFontSize} />

              <Div theme={t} />

              {/* Font family */}
              <Btn
                icon="text"
                label={SAVED_FONT_FAMILIES[readerSettings.fontFamilyIdx].label}
                theme={t}
                onPress={cycleFontFamily}
              />

              <Div theme={t} />

              {/* Line spacing */}
              <Btn
                icon={LH_ICONS[readerSettings.lineHeightIdx] ?? 'reorder-three'}
                label="Spacing"
                theme={t}
                onPress={cycleLineHeight}
              />
            </ScrollView>
          </View>
        </SafeAreaView>
      </View>
    );
  }

  // ── Bundle chapters view ─────────────────────────────────────────────────────
  if (selectedBundle) {
    return (
      <SafeAreaView style={styles.safeArea} edges={['top', 'bottom']}>
        <View style={styles.header}>
          <TouchableOpacity
            onPress={() => setSelectedBundleId(null)}
            style={styles.backBtnList}
            hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
          >
            <Ionicons name="arrow-back" size={20} color={theme.textSecondary} />
          </TouchableOpacity>
          <Text style={[styles.headerTitle, { flex: 1 }]} numberOfLines={1}>
            {selectedBundle.title}
          </Text>
          <TouchableOpacity onPress={onClose} style={styles.closeBtn}>
            <Ionicons name="close" size={22} color={theme.textSecondary} />
          </TouchableOpacity>
        </View>

        <Text style={styles.bundleSubtitle}>
          {selectedBundle.chapters.length}/{selectedBundle.totalChapters} глав загружено
        </Text>

        <FlatList
          data={selectedBundle.chapters}
          keyExtractor={(item) => item.id}
          contentContainerStyle={{ paddingBottom: 32 }}
          renderItem={({ item }) => (
            <TouchableOpacity
              style={styles.chapterCard}
              onPress={() => handleOpenBundleChapter(selectedBundle, item)}
              activeOpacity={0.75}
            >
              <Text style={styles.chapterNumber}>{item.number}.</Text>
              <Text style={styles.chapterTitle} numberOfLines={2}>
                {item.title}
              </Text>
              <Ionicons name="chevron-forward" size={16} color={theme.textMuted} />
            </TouchableOpacity>
          )}
        />
      </SafeAreaView>
    );
  }

  // ── Main list view ───────────────────────────────────────────────────────────
  const isEmpty = bundles.length === 0 && works.length === 0;

  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'bottom']}>
      <View style={styles.header}>
        <Text style={styles.headerTitle}>Сохранённые работы</Text>
        <TouchableOpacity onPress={onClose} style={styles.closeBtn}>
          <Ionicons name="close" size={22} color={theme.textSecondary} />
        </TouchableOpacity>
      </View>

      {isEmpty ? (
        <View style={styles.empty}>
          <Ionicons name="bookmark-outline" size={52} color={theme.textMuted} />
          <Text style={styles.emptyTitle}>Нет сохранённых работ</Text>
          <Text style={styles.emptyText}>
            Откройте любую главу фанфика и нажмите кнопку «↓ Сохранить главу» над текстом
          </Text>
        </View>
      ) : (
        <ScrollView style={styles.scroll} contentContainerStyle={{ paddingBottom: 32 }}>
          {/* Bundles */}
          {bundles.map((bundle) => {
            const downloaded = bundle.chapters.length;
            const total = bundle.totalChapters;
            const progress = total > 0 ? downloaded / total : 0;
            const isComplete = downloaded >= total;
            return (
              <TouchableOpacity
                key={bundle.id}
                style={styles.card}
                onPress={() => setSelectedBundleId(bundle.id)}
                activeOpacity={0.75}
              >
                <View style={styles.cardContent}>
                  <View style={styles.bundgeIconRow}>
                    <Ionicons name="library-outline" size={14} color={theme.accent} />
                    <Text style={styles.bundleTypeLabel}>Фанфик</Text>
                  </View>
                  <Text style={styles.cardTitle} numberOfLines={2}>{bundle.title}</Text>
                  {bundle.author ? (
                    <Text style={styles.cardMeta}>by {bundle.author}</Text>
                  ) : null}
                  <View style={styles.cardFooter}>
                    <View style={[styles.translatedBadge, { backgroundColor: isComplete ? theme.accent + '22' : theme.surfaceElevated }]}>
                      <Text style={[styles.translatedBadgeText, { color: isComplete ? theme.accent : theme.textMuted }]}>
                        {downloaded}/{total} глав
                      </Text>
                    </View>
                    <Text style={styles.cardDate}>
                      {new Date(bundle.savedAt).toLocaleDateString('ru-RU')}
                    </Text>
                  </View>
                  {!isComplete && (
                    <View style={styles.progressBarBg}>
                      <View style={[styles.progressBarFill, { width: `${Math.round(progress * 100)}%` as `${number}%`, backgroundColor: theme.accent }]} />
                    </View>
                  )}
                </View>
                <TouchableOpacity
                  style={styles.deleteBtn}
                  onPress={() => handleDeleteBundle(bundle)}
                  hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                >
                  <Ionicons name="trash-outline" size={18} color={theme.errorRed} />
                </TouchableOpacity>
              </TouchableOpacity>
            );
          })}

          {/* Singles */}
          {works.map((work) => (
            <TouchableOpacity
              key={work.id}
              style={styles.card}
              onPress={() => handleOpen(work)}
              activeOpacity={0.75}
            >
              <View style={styles.cardContent}>
                <Text style={styles.cardTitle} numberOfLines={2}>{work.title}</Text>
                {work.chapterTitle ? (
                  <Text style={styles.cardChapter} numberOfLines={1}>{work.chapterTitle}</Text>
                ) : null}
                {work.author ? (
                  <Text style={styles.cardMeta}>by {work.author}</Text>
                ) : null}
                <View style={styles.cardFooter}>
                  <Text style={styles.cardDate}>
                    {new Date(work.savedAt).toLocaleDateString('ru-RU')}
                  </Text>
                  {work.isTranslated && (
                    <View style={styles.translatedBadge}>
                      <Text style={styles.translatedBadgeText}>переведено</Text>
                    </View>
                  )}
                </View>
              </View>
              <TouchableOpacity
                style={styles.deleteBtn}
                onPress={() => handleDelete(work)}
                hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
              >
                <Ionicons name="trash-outline" size={18} color={theme.errorRed} />
              </TouchableOpacity>
            </TouchableOpacity>
          ))}
        </ScrollView>
      )}
    </SafeAreaView>
  );
}

// ─── Reader header styles ─────────────────────────────────────────────────────

const rStyles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
    gap: 10,
  },
  backBtn: {
    width: 32,
    height: 32,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerCenter: { flex: 1 },
  headerTitle: { fontSize: 15, fontWeight: '600' },
  headerChapter: { fontSize: 12, fontWeight: '500', marginTop: 1 },
});

// ─── Toolbar — mirrors ReaderToolbar exactly ──────────────────────────────────

function makeToolbarStyles(theme: ThemeColors) {
  return StyleSheet.create({
    wrapper: {
      backgroundColor: theme.toolbarBg,
      borderTopWidth: StyleSheet.hairlineWidth,
      borderTopColor: theme.border,
      ...Platform.select({
        ios: { shadowColor: '#000', shadowOffset: { width: 0, height: -2 }, shadowOpacity: 0.15, shadowRadius: 8 },
        android: { elevation: 8 },
      }),
    },
    toolbar: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-around',
      paddingHorizontal: 8,
      paddingVertical: 8,
      paddingBottom: Platform.OS === 'ios' ? 20 : 8,
    },
    divider: {
      width: StyleSheet.hairlineWidth,
      height: 28,
      backgroundColor: theme.border,
    },
    badge: {
      width: 26,
      height: 26,
      borderRadius: 6,
      backgroundColor: theme.buttonBg,
      alignItems: 'center',
      justifyContent: 'center',
    },
    badgeText: {
      fontSize: 11,
      fontWeight: '700',
      color: theme.text,
      letterSpacing: 0.5,
    },
  });
}

function Btn({
  icon, label, disabled, accent, theme, onPress,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  disabled?: boolean;
  accent?: boolean;
  theme: ThemeColors;
  onPress: () => void;
}) {
  const iconColor = disabled ? theme.textMuted : accent ? theme.accent : theme.textSecondary;
  return (
    <TouchableOpacity
      onPress={onPress}
      disabled={disabled}
      activeOpacity={0.65}
      style={{ alignItems: 'center', justifyContent: 'center', paddingHorizontal: 8, paddingVertical: 4, minWidth: 36, gap: 2 }}
    >
      <Ionicons name={icon} size={20} color={iconColor} />
      {label ? (
        <Text style={{ fontSize: 10, fontWeight: accent ? '600' : '500', color: iconColor, letterSpacing: 0.3 }}>
          {label}
        </Text>
      ) : null}
    </TouchableOpacity>
  );
}

function Div({ theme }: { theme: ThemeColors }) {
  return <View style={{ width: StyleSheet.hairlineWidth, height: 28, backgroundColor: theme.border }} />;
}

// ─── List screen styles ───────────────────────────────────────────────────────

function makeStyles(theme: ThemeColors) {
  return StyleSheet.create({
    safeArea: { flex: 1, backgroundColor: theme.background },
    header: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingHorizontal: 20,
      paddingVertical: 14,
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: theme.border,
      backgroundColor: theme.toolbarBg,
    },
    headerTitle: { fontSize: 18, fontWeight: '700', color: theme.text },
    backBtnList: {
      width: 32, height: 32,
      alignItems: 'center', justifyContent: 'center',
      marginRight: 8,
    },
    closeBtn: {
      width: 32, height: 32, borderRadius: 16,
      backgroundColor: theme.buttonBg,
      alignItems: 'center', justifyContent: 'center',
    },
    scroll: { flex: 1 },
    empty: {
      flex: 1, alignItems: 'center', justifyContent: 'center',
      padding: 40, gap: 12,
    },
    emptyTitle: { fontSize: 18, fontWeight: '700', color: theme.text },
    emptyText: {
      fontSize: 14, color: theme.textMuted,
      textAlign: 'center', lineHeight: 20,
    },
    card: {
      flexDirection: 'row',
      alignItems: 'center',
      marginHorizontal: 16,
      marginTop: 12,
      backgroundColor: theme.surface,
      borderRadius: 12,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: theme.border,
      padding: 14,
    },
    cardContent: { flex: 1 },
    cardTitle: { fontSize: 15, fontWeight: '600', color: theme.text, marginBottom: 3 },
    cardChapter: { fontSize: 13, color: theme.accent, marginBottom: 2 },
    cardMeta: { fontSize: 12, color: theme.textMuted },
    cardFooter: {
      flexDirection: 'row', alignItems: 'center',
      gap: 8, marginTop: 6,
    },
    cardDate: { fontSize: 11, color: theme.textMuted },
    translatedBadge: {
      backgroundColor: theme.surfaceElevated,
      borderRadius: 4, paddingHorizontal: 6, paddingVertical: 2,
    },
    translatedBadgeText: { fontSize: 10, color: theme.accent },
    deleteBtn: { padding: 4, marginLeft: 8 },
    // Bundle-specific
    bundgeIconRow: {
      flexDirection: 'row', alignItems: 'center', gap: 4, marginBottom: 3,
    },
    bundleTypeLabel: { fontSize: 11, color: theme.accent, fontWeight: '500' },
    bundleSubtitle: {
      fontSize: 13, color: theme.textMuted,
      paddingHorizontal: 20, paddingTop: 8, paddingBottom: 4,
    },
    progressBarBg: {
      height: 3,
      backgroundColor: theme.border,
      borderRadius: 2,
      marginTop: 8,
      overflow: 'hidden',
    },
    progressBarFill: {
      height: 3,
      borderRadius: 2,
    },
    // Chapter list
    chapterCard: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
      marginHorizontal: 16,
      marginTop: 8,
      backgroundColor: theme.surface,
      borderRadius: 10,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: theme.border,
      padding: 14,
    },
    chapterNumber: { fontSize: 13, color: theme.textMuted, minWidth: 24 },
    chapterTitle: { flex: 1, fontSize: 14, fontWeight: '500', color: theme.text },
  });
}

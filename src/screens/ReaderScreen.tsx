import React, { useRef, useCallback, useEffect } from 'react';
import {
  View,
  StyleSheet,
  StatusBar,
  Platform,
  Text,
  TouchableOpacity,
  Animated,
  Modal,
  Alert,
  AppState,
  AppStateStatus,
  ActivityIndicator,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';

import { WebReader, WebReaderHandle } from '../components/WebReader';
import { ReaderToolbar } from '../components/ReaderToolbar';
import { TranslationPopup } from '../components/TranslationPopup';
import { TabBar } from '../components/TabBar';
import { UseReaderSettingsReturn } from '../hooks/useReaderSettings';
import { useTabs } from '../hooks/useTabs';
import { useTranslation } from '../hooks/useTranslation';
import { useSavedWorks, buildSavedHtml } from '../hooks/useSavedWorks';
import { useReadingHistory } from '../hooks/useReadingHistory';
import { Quote } from '../hooks/useQuotes';
import { HistoryPanel } from '../components/HistoryPanel';
import {
  WebViewMessage,
  NavigationState,
  TextSelectedPayload,
  ParagraphPayload,
  ThemeColors,
} from '../types';
import {
  buildReplaceParagraphJS,
  buildRestoreAllJS,
  buildCollectParagraphsJS,
  buildScrollToPercentJS,
  buildExtractChaptersJS,
} from '../utils/jsInjection';
import { generateReaderCSS, buildStyleInjectionJS } from '../utils/readerStyles';

// ─── Component ────────────────────────────────────────────────────────────────

interface ReaderScreenProps {
  onOpenSettings: () => void;
  readerSettings: UseReaderSettingsReturn;
  navigateTarget?: { url: string; scrollPercent: number } | null;
  onNavigateHandled?: () => void;
  onOpenQuotes?: () => void;
  onAddQuote?: (quote: Omit<Quote, 'id' | 'savedAt'>) => void;
  onDownloadAll?: (data: {
    workId: string;
    title: string;
    author: string;
    fandoms: string;
    chapters: Array<{ id: string; title: string; number: number; url: string }>;
    withTranslation?: boolean;
    sourceLanguage?: string;
    targetLanguage?: string;
  }) => void;
  downloadProgress?: { title: string; current: number; total: number } | null;
}

export function ReaderScreen({
  onOpenSettings,
  readerSettings,
  navigateTarget,
  onNavigateHandled,
  onOpenQuotes,
  onAddQuote,
  onDownloadAll,
  downloadProgress,
}: ReaderScreenProps) {
  const { settings, theme, increaseFontSize, decreaseFontSize, cycleTheme, updateSettings } =
    readerSettings;

  const translation = useTranslation(settings.sourceLanguage || 'auto', settings.targetLanguage || 'ru');
  const { tabs, activeTab, activeTabId, addTab, closeTab, switchTab, updateActiveTab, saveTabScroll } = useTabs();
  const { works, saveWork } = useSavedWorks();
  const { history, addEntry, updateEntryScroll, removeEntry, clearHistory } = useReadingHistory();
  const [historyOpen, setHistoryOpen] = React.useState(false);

  // Offline banner state
  const [offlineWork, setOfflineWork] = React.useState<{ id: string; title: string } | null>(null);

  // Flag: next CHAPTERS_LIST download should include translation
  const pendingDownloadTranslationRef = useRef(false);

  // Download state
  const [downloadRequest, setDownloadRequest] = React.useState<{
    title: string; chapterTitle: string; author: string; fandoms: string; url: string;
  } | null>(null);
  const [isSaving, setIsSaving] = React.useState(false);

  const webReaderRef = useRef<WebReaderHandle>(null);

  // Scroll persistence refs
  const scrollPercentRef = useRef(0);
  const activeTabRef = useRef(activeTab);
  useEffect(() => { activeTabRef.current = activeTab; }, [activeTab]);

  // Pending scroll to restore when navigating from history/quotes
  const pendingScrollRef = useRef(0);

  // Current page metadata (updated on PAGE_LOADED)
  const currentPageMetaRef = useRef({ chapterTitle: '', author: '' });

  // Navigate from quotes / offline banner
  useEffect(() => {
    if (!navigateTarget) return;
    pendingScrollRef.current = navigateTarget.scrollPercent;
    webReaderRef.current?.loadUrl(navigateTarget.url);
    onNavigateHandled?.();
  }, [navigateTarget, onNavigateHandled]);

  // Save scroll when app goes to background
  useEffect(() => {
    const sub = AppState.addEventListener('change', (state: AppStateStatus) => {
      if (state === 'background' || state === 'inactive') {
        const { id, url } = activeTabRef.current;
        const pct = scrollPercentRef.current;
        saveTabScroll(id, pct);
        updateEntryScroll(url, pct);
      }
    });
    return () => sub.remove();
  }, [saveTabScroll, updateEntryScroll]);

  const [navState, setNavState] = React.useState<NavigationState>({
    canGoBack: false,
    canGoForward: false,
    currentUrl: 'https://archiveofourown.org',
    title: '',
    isLoading: false,
    loadingProgress: 0,
  });

  const handleNavigationChange = React.useCallback(
    (state: NavigationState) => {
      setNavState(state);
    },
    []
  );

  // Switch WebView URL when active tab changes
  const prevTabIdRef = React.useRef(activeTabId);
  useEffect(() => {
    if (prevTabIdRef.current !== activeTabId) {
      // Save scroll for the tab we're leaving
      const leavingTab = tabs.find((t) => t.id === prevTabIdRef.current);
      const pct = scrollPercentRef.current;
      saveTabScroll(prevTabIdRef.current, pct);
      if (leavingTab) updateEntryScroll(leavingTab.url, pct);
      prevTabIdRef.current = activeTabId;
      webReaderRef.current?.loadUrl(activeTab.url);
    }
  }, [activeTabId, activeTab.url, tabs, saveTabScroll, updateEntryScroll]);

  // Floating translate button state
  const [selectionActive, setSelectionActive] = React.useState(false);
  const [selectionText, setSelectionText] = React.useState('');
  const floatBtnOpacity = useRef(new Animated.Value(0)).current;

  // ── Re-inject styles whenever settings change ──────────────────────────────

  useEffect(() => {
    const css = generateReaderCSS({
      theme: settings.theme,
      fontSize: settings.fontSize,
      lineSpacing: settings.lineSpacing,
      fontFamily: settings.fontFamily,
      showImages: settings.showImages,
    });
    webReaderRef.current?.injectJS(buildStyleInjectionJS(css, theme.surface, theme.textSecondary));
    // After reflow restore scroll position instantly (no animation)
    const pct = scrollPercentRef.current;
    if (pct > 1) {
      setTimeout(() => {
        webReaderRef.current?.injectJS(buildScrollToPercentJS(pct, true));
      }, 100);
    }
  }, [settings.theme, settings.fontSize, settings.lineSpacing, settings.fontFamily, settings.showImages]);

  // ── Handle messages from WebView ───────────────────────────────────────────

  const handleWebViewMessage = useCallback(
    (message: WebViewMessage) => {
      switch (message.type) {
        case 'LINK_LONG_PRESS': {
          const { url } = message.payload as { url: string };
          if (!url) break;
          Alert.alert(
            'Открыть ссылку',
            url.replace(/^https?:\/\//, '').slice(0, 60),
            [
              { text: 'В новой вкладке', onPress: () => addTab(url) },
              { text: 'Отмена', style: 'cancel' },
            ]
          );
          break;
        }

        case 'TEXT_SELECTED': {
          const payload = message.payload as unknown as TextSelectedPayload;
          setSelectionText(payload.text);
          setSelectionActive(true);
          Animated.timing(floatBtnOpacity, {
            toValue: 1,
            duration: 200,
            useNativeDriver: true,
          }).start();
          break;
        }

        case 'TEXT_DESELECTED': {
          setSelectionActive(false);
          Animated.timing(floatBtnOpacity, {
            toValue: 0,
            duration: 150,
            useNativeDriver: true,
          }).start();
          break;
        }

        case 'PARAGRAPH_REQUEST': {
          const payload = message.payload as unknown as ParagraphPayload;
          if (payload.paragraphs.length === 0) return;

          translation.translatePage(payload.paragraphs, (id, translated) => {
            webReaderRef.current?.injectJS(buildReplaceParagraphJS(id, translated));
          });
          break;
        }

        case 'DOWNLOAD_REQUEST': {
          const p = message.payload as {
            title: string; chapterTitle: string; author: string; fandoms: string; url: string;
          };
          setDownloadRequest(p);
          break;
        }

        case 'WORK_CONTENT': {
          const p = message.payload as {
            html?: string; title?: string; chapterTitle?: string;
            author?: string; fandoms?: string; url?: string; error?: string; isTranslated?: boolean;
          };
          if (p.error || !p.html) {
            setIsSaving(false);
            Alert.alert('Ошибка', 'Не удалось получить содержимое страницы.');
            return;
          }
          const meta = {
            title: p.title || downloadRequest?.title || '',
            chapterTitle: p.chapterTitle || downloadRequest?.chapterTitle || '',
            author: p.author || downloadRequest?.author || '',
            fandoms: p.fandoms || downloadRequest?.fandoms || '',
            url: p.url || downloadRequest?.url || '',
            isTranslated: !!p.isTranslated,
          };
          const fullHtml = buildSavedHtml({ ...meta, bodyHtml: p.html });
          saveWork(meta, fullHtml)
            .then(() => Alert.alert('Сохранено', `"${meta.title}" добавлена в сохранённые работы.`))
            .catch(() => Alert.alert('Ошибка', 'Не удалось сохранить файл.'))
            .finally(() => setIsSaving(false));
          break;
        }

        case 'CHAPTERS_LIST': {
          const p = message.payload as {
            workId: string;
            title: string;
            author: string;
            fandoms: string;
            chapters: Array<{ id: string; title: string; number: number; url: string }>;
          };
          const withTranslation = pendingDownloadTranslationRef.current;
          pendingDownloadTranslationRef.current = false;
          onDownloadAll?.({ ...p, withTranslation, sourceLanguage: settings.sourceLanguage || 'auto', targetLanguage: settings.targetLanguage || 'ru' });
          break;
        }

        case 'SCROLL_POSITION': {
          const { percentage } = message.payload as { percentage: number };
          scrollPercentRef.current = percentage;
          break;
        }

        case 'PAGE_LOADED': {
          const { title, url, chapterTitle, author } = message.payload as {
            title?: string; url?: string; chapterTitle?: string; author?: string;
          };
          // Update page metadata ref for quote saving
          currentPageMetaRef.current = {
            chapterTitle: chapterTitle || '',
            author: author || '',
          };
          if (title || url) {
            const cleanTitle = (title || '')
              .replace(/\s*[|\-–—]\s*Archive of Our Own.*$/i, '')
              .trim()
              .slice(0, 40);
            updateActiveTab({
              ...(url ? { url } : {}),
              ...(cleanTitle ? { title: cleanTitle } : {}),
            });
          }
          // Add to reading history (only AO3 chapter URLs)
          if (url) {
            addEntry({
              url,
              workTitle: (title || '').replace(/\s*[|\-–—]\s*Archive of Our Own.*$/i, '').trim(),
              chapterTitle: chapterTitle || '',
              author: author || '',
            });
          }
          // Restore scroll: history navigation takes priority, then tab's saved position
          const fromHistory = pendingScrollRef.current;
          const savedPercent = fromHistory > 1 ? fromHistory : (activeTabRef.current.scrollPercent ?? 0);
          pendingScrollRef.current = 0;
          if (savedPercent > 1) {
            setTimeout(() => {
              webReaderRef.current?.injectJS(buildScrollToPercentJS(savedPercent));
            }, 600);
          } else {
            scrollPercentRef.current = 0;
          }
          // Reset page translation state on new page.
          // Also handle isPageTranslating: if user navigates while translation is
          // in progress, the generation counter stops the old translatePage loop
          // but never resets isPageTranslating to false — toolbar gets stuck on
          // a spinner with no clickable translate button.
          if (translation.isPageTranslated || translation.isPageTranslating) {
            translation.restorePage(() => {
              webReaderRef.current?.injectJS(buildRestoreAllJS());
            });
          }
          break;
        }

        default:
          break;
      }
    },
    [translation, floatBtnOpacity, addEntry, updateEntryScroll, updateActiveTab, saveTabScroll, onDownloadAll, addTab]
  );

  // ── Offline: check saved works on load error ───────────────────────────────

  const handleLoadError = useCallback((url: string) => {
    const match = works.find((w) => w.url === url || url.startsWith(w.url.replace(/[?#].*$/, '')));
    if (match) setOfflineWork({ id: match.id, title: match.title });
  }, [works]);

  // ── Save quote ─────────────────────────────────────────────────────────────

  const handleSaveQuote = useCallback(() => {
    if (!selectionText) return;
    const translatedText = translation.currentTranslation?.originalText === selectionText
      ? translation.currentTranslation?.translatedText
      : undefined;
    onAddQuote?.({
      originalText: selectionText,
      translatedText,
      workTitle: activeTab.title,
      chapterTitle: currentPageMetaRef.current.chapterTitle,
      author: currentPageMetaRef.current.author,
      url: activeTab.url,
      scrollPercent: scrollPercentRef.current,
    });
    Animated.timing(floatBtnOpacity, { toValue: 0, duration: 150, useNativeDriver: true }).start();
    setSelectionActive(false);
  }, [selectionText, translation.currentTranslation, activeTab, onAddQuote, floatBtnOpacity]);

  // ── Translate selection ────────────────────────────────────────────────────

  const handleTranslateSelection = useCallback(async () => {
    if (!selectionText) return;
    setSelectionActive(false);
    Animated.timing(floatBtnOpacity, { toValue: 0, duration: 150, useNativeDriver: true }).start();
    await translation.translateSelection(selectionText);
  }, [selectionText, translation, floatBtnOpacity]);

  // ── Translate page ─────────────────────────────────────────────────────────

  const handleTranslatePage = useCallback(() => {
    webReaderRef.current?.injectJS(buildCollectParagraphsJS());
  }, []);

  const handleRestorePage = useCallback(() => {
    translation.restorePage(() => {
      webReaderRef.current?.injectJS(buildRestoreAllJS());
    });
  }, [translation]);

  // ── Download handlers ──────────────────────────────────────────────────────

  const pendingExtractRef = useRef(false);

  // When page translation finishes and we have a pending save — extract
  useEffect(() => {
    if (pendingExtractRef.current && translation.isPageTranslated && !translation.isPageTranslating) {
      pendingExtractRef.current = false;
      webReaderRef.current?.injectJS(`window.ao3r && window.ao3r.extractWorkHtml(); true;`);
    }
  }, [translation.isPageTranslated, translation.isPageTranslating]);

  const handleDownload = useCallback((withTranslation: boolean) => {
    setDownloadRequest(null);
    setIsSaving(true);
    if (withTranslation) {
      if (translation.isPageTranslated) {
        // Already translated — extract right away
        webReaderRef.current?.injectJS(`window.ao3r && window.ao3r.extractWorkHtml(); true;`);
      } else {
        // Translate first, then extract via useEffect above
        pendingExtractRef.current = true;
        webReaderRef.current?.injectJS(buildCollectParagraphsJS());
      }
    } else {
      webReaderRef.current?.injectJS(`window.ao3r && window.ao3r.extractWorkHtml(); true;`);
    }
  }, [translation.isPageTranslated]);

  // ── Line spacing cycle ─────────────────────────────────────────────────────

  const LINE_SPACING_ORDER = ['compact', 'normal', 'relaxed', 'loose'] as const;
  const handleLineSpacingCycle = useCallback(() => {
    const idx = LINE_SPACING_ORDER.indexOf(settings.lineSpacing);
    const next = LINE_SPACING_ORDER[(idx + 1) % LINE_SPACING_ORDER.length];
    updateSettings({ lineSpacing: next });
  }, [settings.lineSpacing, updateSettings]);

  // ── Styles ─────────────────────────────────────────────────────────────────

  const styles = makeStyles(theme);

  return (
    <View style={[styles.container, { backgroundColor: theme.background }]}>
      <StatusBar
        barStyle={settings.theme === 'light' ? 'dark-content' : 'light-content'}
        backgroundColor={theme.background}
      />

      <SafeAreaView style={[styles.safeArea, { backgroundColor: theme.background }]} edges={['top']} />

      {/* Tab bar */}
      <TabBar
        tabs={tabs}
        activeTabId={activeTabId}
        theme={theme}
        onSwitch={switchTab}
        onClose={closeTab}
        onAdd={addTab}
        onOpenHistory={() => setHistoryOpen(true)}
      />

      {/* WebReader */}
      <WebReader
        ref={webReaderRef}
        settings={settings}
        theme={theme}
        onMessage={handleWebViewMessage}
        onNavigationChange={handleNavigationChange}
        onLoadError={handleLoadError}
        onOpenInNewTab={(url) => addTab(url)}
      />

      {/* Download progress banner */}
      {downloadProgress && (
        <View style={[styles.downloadBanner, { backgroundColor: theme.surface, borderColor: theme.border }]}>
          <ActivityIndicator size="small" color={theme.accent} />
          <Text style={[styles.downloadBannerText, { color: theme.text }]} numberOfLines={1}>
            Скачивание: {downloadProgress.current}/{downloadProgress.total} — {downloadProgress.title}
          </Text>
        </View>
      )}

      {/* Offline banner */}
      {offlineWork && (
        <View style={[styles.offlineBanner, { backgroundColor: theme.surface, borderColor: theme.border }]}>
          <Ionicons name="cloud-offline-outline" size={16} color={theme.textMuted} />
          <Text style={[styles.offlineBannerText, { color: theme.textSecondary }]} numberOfLines={1}>
            Нет сети — есть сохранённая: {offlineWork.title}
          </Text>
          <TouchableOpacity
            style={[styles.offlineBannerBtn, { backgroundColor: theme.accent }]}
            onPress={() => { setOfflineWork(null); onOpenQuotes?.(); }}
          >
            <Text style={styles.offlineBannerBtnText}>Открыть</Text>
          </TouchableOpacity>
          <TouchableOpacity onPress={() => setOfflineWork(null)} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
            <Ionicons name="close" size={16} color={theme.textMuted} />
          </TouchableOpacity>
        </View>
      )}

      {/* Floating buttons for selected text */}
      <Animated.View
        style={[styles.floatBtn, { opacity: floatBtnOpacity }]}
        pointerEvents={selectionActive ? 'auto' : 'none'}
      >
        <TouchableOpacity
          style={[styles.floatBtnInner, { backgroundColor: theme.accent }]}
          onPress={handleTranslateSelection}
          activeOpacity={0.8}
        >
          <Ionicons name="language" size={16} color="#fff" />
          <Text style={styles.floatBtnText}>Translate</Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.floatBtnInner, { backgroundColor: theme.surface, borderWidth: 1, borderColor: theme.accent }]}
          onPress={handleSaveQuote}
          activeOpacity={0.8}
        >
          <Ionicons name="bookmark-outline" size={16} color={theme.accent} />
          <Text style={[styles.floatBtnText, { color: theme.accent }]}>Save</Text>
        </TouchableOpacity>
      </Animated.View>

      {/* Translation popup */}
      <TranslationPopup
        visible={translation.showPopup}
        isLoading={translation.isTranslating}
        translation={translation.currentTranslation}
        error={translation.error}
        theme={theme}
        onClose={translation.dismissPopup}
        onTranslateAgain={
          selectionText ? () => translation.translateSelection(selectionText) : undefined
        }
      />

      {/* Reading history panel */}
      <HistoryPanel
        visible={historyOpen}
        history={history}
        theme={theme}
        onClose={() => setHistoryOpen(false)}
        onNavigate={(url, scrollPercent) => {
          pendingScrollRef.current = scrollPercent ?? 0;
          webReaderRef.current?.loadUrl(url);
        }}
        onRemove={removeEntry}
        onClear={clearHistory}
      />

      {/* Download modal */}
      <Modal visible={!!downloadRequest} transparent animationType="fade">
        <TouchableOpacity
          style={dlStyles.backdrop}
          activeOpacity={1}
          onPress={() => setDownloadRequest(null)}
        >
          <TouchableOpacity activeOpacity={1} style={[dlStyles.sheet, { backgroundColor: theme.surface, borderColor: theme.border }]}>
            <Text style={[dlStyles.sheetTitle, { color: theme.text }]} numberOfLines={2}>
              {downloadRequest?.title || 'Сохранить главу'}
            </Text>
            {downloadRequest?.chapterTitle ? (
              <Text style={[dlStyles.sheetChapter, { color: theme.accent }]}>
                {downloadRequest.chapterTitle}
              </Text>
            ) : null}
            <TouchableOpacity
              style={[dlStyles.option, { backgroundColor: theme.buttonBg, borderColor: theme.border }]}
              onPress={() => handleDownload(false)}
            >
              <Ionicons name="download-outline" size={20} color={theme.text} />
              <View>
                <Text style={[dlStyles.optionTitle, { color: theme.text }]}>Скачать</Text>
                <Text style={[dlStyles.optionDesc, { color: theme.textMuted }]}>Оригинальный текст</Text>
              </View>
            </TouchableOpacity>
            <TouchableOpacity
              style={[dlStyles.option, { backgroundColor: theme.buttonBg, borderColor: theme.border }]}
              onPress={() => handleDownload(true)}
            >
              <Ionicons name="language-outline" size={20} color={theme.accent} />
              <View>
                <Text style={[dlStyles.optionTitle, { color: theme.text }]}>Скачать с переводом</Text>
                <Text style={[dlStyles.optionDesc, { color: theme.textMuted }]}>Сначала переведёт, затем сохранит</Text>
              </View>
            </TouchableOpacity>
            <TouchableOpacity
              style={[dlStyles.option, { backgroundColor: theme.buttonBg, borderColor: theme.border }]}
              onPress={() => {
                setDownloadRequest(null);
                webReaderRef.current?.injectJS(buildExtractChaptersJS());
              }}
            >
              <Ionicons name="library-outline" size={20} color={theme.text} />
              <View>
                <Text style={[dlStyles.optionTitle, { color: theme.text }]}>Скачать весь фанфик</Text>
                <Text style={[dlStyles.optionDesc, { color: theme.textMuted }]}>Все главы, оригинал</Text>
              </View>
            </TouchableOpacity>
            <TouchableOpacity
              style={[dlStyles.option, { backgroundColor: theme.buttonBg, borderColor: theme.border }]}
              onPress={() => {
                setDownloadRequest(null);
                pendingDownloadTranslationRef.current = true;
                webReaderRef.current?.injectJS(buildExtractChaptersJS());
              }}
            >
              <Ionicons name="library-outline" size={20} color={theme.accent} />
              <View>
                <Text style={[dlStyles.optionTitle, { color: theme.text }]}>Скачать весь фанфик с переводом</Text>
                <Text style={[dlStyles.optionDesc, { color: theme.textMuted }]}>Все главы переводятся и сохраняются</Text>
              </View>
            </TouchableOpacity>
            <TouchableOpacity onPress={() => setDownloadRequest(null)}>
              <Text style={[dlStyles.cancel, { color: theme.textMuted }]}>Отмена</Text>
            </TouchableOpacity>
          </TouchableOpacity>
        </TouchableOpacity>
      </Modal>

      {/* Bottom Toolbar */}
      <SafeAreaView edges={['bottom']} style={{ backgroundColor: theme.toolbarBg }}>
        <ReaderToolbar
          theme={theme}
          themeMode={settings.theme}
          fontSize={settings.fontSize}
          lineSpacing={settings.lineSpacing}
          isPageTranslated={translation.isPageTranslated}
          isPageTranslating={translation.isPageTranslating}
          translationProgress={translation.translationProgress}
          canGoBack={navState.canGoBack}
          canGoForward={navState.canGoForward}
          onThemeCycle={cycleTheme}
          onFontIncrease={increaseFontSize}
          onFontDecrease={decreaseFontSize}
          onLineSpacingCycle={handleLineSpacingCycle}
          onTranslatePage={handleTranslatePage}
          onRestorePage={handleRestorePage}
          onGoBack={() => webReaderRef.current?.goBack()}
          onGoForward={() => webReaderRef.current?.goForward()}
          onOpenSettings={onOpenSettings}
        />
      </SafeAreaView>
    </View>
  );
}

// ─── Download modal styles (static) ──────────────────────────────────────────

const dlStyles = StyleSheet.create({
  backdrop: {
    flex: 1, backgroundColor: 'rgba(0,0,0,0.6)',
    justifyContent: 'flex-end',
  },
  sheet: {
    borderTopLeftRadius: 20, borderTopRightRadius: 20,
    borderWidth: StyleSheet.hairlineWidth,
    padding: 24, gap: 12,
  },
  sheetTitle: { fontSize: 16, fontWeight: '700', marginBottom: 2 },
  sheetChapter: { fontSize: 13, marginBottom: 4 },
  option: {
    flexDirection: 'row', alignItems: 'center', gap: 14,
    padding: 14, borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
  },
  optionTitle: { fontSize: 15, fontWeight: '600' },
  optionDesc: { fontSize: 12, marginTop: 2 },
  cancel: { textAlign: 'center', fontSize: 15, paddingVertical: 10 },
});

// ─── Styles ───────────────────────────────────────────────────────────────────

function makeStyles(theme: ThemeColors) {
  return StyleSheet.create({
    container: {
      flex: 1,
    },
    safeArea: {
      backgroundColor: theme.toolbarBg,
    },
    floatBtn: {
      position: 'absolute',
      top: '45%',
      alignSelf: 'center',
      zIndex: 50,
      flexDirection: 'row',
      gap: 8,
    },
    floatBtnInner: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      paddingHorizontal: 16,
      paddingVertical: 10,
      borderRadius: 20,
      boxShadow: '0px 4px 8px rgba(0,0,0,0.3)',
      elevation: 8,
    },
    floatBtnText: {
      color: '#fff',
      fontWeight: '700',
      fontSize: 14,
    },
    offlineBanner: {
      position: 'absolute',
      top: 0,
      left: 12,
      right: 12,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      padding: 10,
      borderRadius: 10,
      borderWidth: StyleSheet.hairlineWidth,
      zIndex: 40,
      boxShadow: '0px 2px 8px rgba(0,0,0,0.2)',
      elevation: 6,
    },
    offlineBannerText: {
      flex: 1,
      fontSize: 12,
    },
    offlineBannerBtn: {
      borderRadius: 6,
      paddingHorizontal: 10,
      paddingVertical: 4,
    },
    offlineBannerBtnText: {
      color: '#fff',
      fontSize: 12,
      fontWeight: '600',
    },
    downloadBanner: {
      position: 'absolute',
      bottom: 0,
      left: 12,
      right: 12,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      padding: 10,
      borderRadius: 10,
      borderWidth: StyleSheet.hairlineWidth,
      zIndex: 40,
      elevation: 6,
    },
    downloadBannerText: { flex: 1, fontSize: 12 },
  });
}

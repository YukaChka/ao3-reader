import React, { useState } from 'react';
import { Alert, Modal, StyleSheet, View } from 'react-native';
import { ReaderScreen } from '../src/screens/ReaderScreen';
import { SettingsScreen } from '../src/screens/SettingsScreen';
import { SavedWorksScreen } from '../src/screens/SavedWorksScreen';
import { QuotesScreen } from '../src/screens/QuotesScreen';
import { DownloadManager } from '../src/components/DownloadManager';
import type { DownloadManagerProps } from '../src/components/DownloadManager';
import { useReaderSettings } from '../src/hooks/useReaderSettings';
import { useQuotes } from '../src/hooks/useQuotes';
import { useSavedBundles } from '../src/hooks/useSavedBundles';

export default function Index() {
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [savedWorksOpen, setSavedWorksOpen] = useState(false);
  const [quotesOpen, setQuotesOpen] = useState(false);
  const [navigateTarget, setNavigateTarget] = useState<{ url: string; scrollPercent: number } | null>(null);
  const [savedWorksNavTarget, setSavedWorksNavTarget] = useState<{ url: string; scrollPercent: number } | null>(null);

  const readerSettings = useReaderSettings();
  const { quotes, addQuote, removeQuote, clearQuotes } = useQuotes();
  const { bundles, createBundle, addChapterToBundle, deleteBundle, readChapterHtml, updateChapterScroll } = useSavedBundles();

  const [downloadJob, setDownloadJob] = useState<DownloadManagerProps['job']>(null);
  const [downloadProgress, setDownloadProgress] = useState<{ title: string; current: number; total: number } | null>(null);

  const handleNavigateFromQuote = (url: string, scrollPercent: number) => {
    setQuotesOpen(false);
    setSettingsOpen(false);

    // Check if any downloaded bundle has this chapter — open offline if so
    const hasOffline = bundles.some((b) => b.chapters.some((c) => c.url === url));
    if (hasOffline) {
      setSavedWorksNavTarget({ url, scrollPercent });
      setSavedWorksOpen(true);
    } else {
      setNavigateTarget({ url, scrollPercent });
    }
  };

  const handleDownloadAll = async (data: {
    workId: string;
    title: string;
    author: string;
    fandoms: string;
    chapters: Array<{ id: string; title: string; number: number; url: string }>;
    withTranslation?: boolean;
    sourceLanguage?: string;
    targetLanguage?: string;
  }) => {
    const bundle = await createBundle({
      workId: data.workId,
      title: data.title,
      author: data.author,
      fandoms: data.fandoms,
      url: `https://archiveofourown.org/works/${data.workId}`,
      totalChapters: data.chapters.length,
    });
    setDownloadProgress({ title: data.title, current: 0, total: data.chapters.length });
    setDownloadJob({
      bundleId: bundle.id,
      chapters: data.chapters,
      bundleMeta: { title: data.title, author: data.author, fandoms: data.fandoms },
      withTranslation: data.withTranslation,
      sourceLanguage: data.sourceLanguage,
      targetLanguage: data.targetLanguage,
    });
  };

  return (
    <View style={styles.container}>
      <ReaderScreen
        onOpenSettings={() => setSettingsOpen(true)}
        readerSettings={readerSettings}
        navigateTarget={navigateTarget}
        onNavigateHandled={() => setNavigateTarget(null)}
        onOpenQuotes={() => setQuotesOpen(true)}
        onAddQuote={addQuote}
        onDownloadAll={handleDownloadAll}
        downloadProgress={downloadProgress}
      />

      <Modal
        visible={settingsOpen}
        animationType="slide"
        presentationStyle="pageSheet"
        onRequestClose={() => setSettingsOpen(false)}
      >
        <SettingsScreen
          onClose={() => setSettingsOpen(false)}
          readerSettings={readerSettings}
          onOpenSavedWorks={() => { setSettingsOpen(false); setSavedWorksOpen(true); }}
          onOpenQuotes={() => { setSettingsOpen(false); setQuotesOpen(true); }}
        />
      </Modal>

      <Modal
        visible={savedWorksOpen}
        animationType="slide"
        presentationStyle="pageSheet"
        onRequestClose={() => setSavedWorksOpen(false)}
      >
        <SavedWorksScreen
          onClose={() => setSavedWorksOpen(false)}
          theme={readerSettings.theme}
          bundles={bundles}
          onDeleteBundle={deleteBundle}
          onReadBundleChapter={(bundle, chapter) => readChapterHtml(bundle.id, chapter)}
          onUpdateBundleChapterScroll={updateChapterScroll}
          onAddQuote={addQuote}
          navigateTarget={savedWorksNavTarget}
          onNavigateHandled={() => setSavedWorksNavTarget(null)}
        />
      </Modal>

      <Modal
        visible={quotesOpen}
        animationType="slide"
        presentationStyle="pageSheet"
        onRequestClose={() => setQuotesOpen(false)}
      >
        <QuotesScreen
          onClose={() => setQuotesOpen(false)}
          quotes={quotes}
          theme={readerSettings.theme}
          onNavigate={handleNavigateFromQuote}
          onRemove={removeQuote}
          onClear={clearQuotes}
        />
      </Modal>

      <DownloadManager
        job={downloadJob}
        onProgress={(current, total) => setDownloadProgress(prev => prev ? { ...prev, current } : null)}
        onChapterReady={async (bundleId, chapter, html) => {
          await addChapterToBundle(bundleId, chapter, html);
        }}
        onComplete={(bundleId) => {
          setDownloadJob(null);
          setDownloadProgress(null);
        }}
        onError={(msg) => {
          setDownloadJob(null);
          setDownloadProgress(null);
          Alert.alert('Ошибка загрузки', msg);
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#0f0f1a',
  },
});

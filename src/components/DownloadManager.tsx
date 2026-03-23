import React, { useRef, useEffect, useCallback } from 'react';
import { View } from 'react-native';
import WebView, { WebViewMessageEvent } from 'react-native-webview';
import { buildSavedHtml, DEFAULT_SAVED_READER_SETTINGS } from '../hooks/useSavedWorks';
import { translateBatch } from '../utils/translationApi';

// ─── HTML paragraph translator ────────────────────────────────────────────────

async function translateHtml(html: string, fromLang: string, toLang = 'ru'): Promise<string> {
  const paragraphs: Array<{ fullMatch: string; text: string; index: number }> = [];
  const pRegex = /<p\b[^>]*>([\s\S]*?)<\/p>/gi;
  let m: RegExpExecArray | null;
  while ((m = pRegex.exec(html)) !== null) {
    const text = m[1].replace(/<[^>]+>/g, '').trim();
    if (text.length > 10) {
      paragraphs.push({ fullMatch: m[0], text, index: m.index });
    }
  }
  if (paragraphs.length === 0) return html;

  const BATCH_SIZE = 5;
  const translated: string[] = new Array(paragraphs.length);
  for (let i = 0; i < paragraphs.length; i += BATCH_SIZE) {
    const batch = paragraphs.slice(i, i + BATCH_SIZE);
    const results = await translateBatch(batch.map((p) => p.text), fromLang, toLang, 3);
    batch.forEach((_, j) => { translated[i + j] = results[j]; });
  }

  // Replace from end → start so indices stay valid
  let result = html;
  for (let i = paragraphs.length - 1; i >= 0; i--) {
    const { fullMatch, index } = paragraphs[i];
    const openTag = fullMatch.match(/^<p\b[^>]*>/)?.[0] ?? '<p>';
    const replacement = `${openTag}${translated[i]}</p>`;
    result = result.slice(0, index) + replacement + result.slice(index + fullMatch.length);
  }
  return result;
}

// ─── Props ────────────────────────────────────────────────────────────────────

export interface DownloadManagerProps {
  job: {
    bundleId: string;
    chapters: Array<{ id: string; title: string; number: number; url: string }>;
    bundleMeta: { title: string; author: string; fandoms: string };
    withTranslation?: boolean;
    sourceLanguage?: string;
    targetLanguage?: string;
  } | null;
  onProgress: (current: number, total: number) => void;
  onChapterReady: (
    bundleId: string,
    chapter: { id: string; title: string; number: number; url: string },
    html: string
  ) => Promise<void>;
  onComplete: (bundleId: string) => void;
  onError: (msg: string) => void;
}

const EXTRACT_SETUP_JS = `(function(){
  function post(type, payload) {
    try { window.ReactNativeWebView.postMessage(JSON.stringify({type,payload})); } catch(e){}
  }
  window.ao3r = window.ao3r || {};
  window.ao3r.extractWorkHtml = function() {
    var workskin = document.getElementById('workskin');
    if (!workskin) { post('WORK_CONTENT', {error:'not_found'}); return; }
    var titleEl = document.querySelector('h2.title.heading');
    var chapterTitleEl = document.querySelector('h3.title') || document.querySelector('.chapter .title');
    var authorEl = document.querySelector('.byline a');
    var fandomEls = document.querySelectorAll('.fandom.tags a');
    var fandoms = Array.from(fandomEls).map(function(el){return el.textContent.trim();}).join(', ');
    post('WORK_CONTENT', {
      html: workskin.innerHTML,
      title: titleEl ? titleEl.textContent.trim() : '',
      chapterTitle: chapterTitleEl ? chapterTitleEl.textContent.trim() : '',
      author: authorEl ? authorEl.textContent.trim() : '',
      fandoms: fandoms,
      url: window.location.href,
    });
  };
})();true;`;

const EXTRACT_CALL_JS = `window.ao3r && window.ao3r.extractWorkHtml(); true;`;

export function DownloadManager({
  job,
  onProgress,
  onChapterReady,
  onComplete,
  onError,
}: DownloadManagerProps) {
  const webViewRef = useRef<WebView>(null);
  const currentIndexRef = useRef(0);
  const jobRef = useRef(job);
  const isProcessingRef = useRef(false);
  // Skip the initial AO3 home page load — only process chapter page loads
  const hasNavigatedRef = useRef(false);

  // Keep jobRef in sync
  useEffect(() => {
    jobRef.current = job;
  }, [job]);

  // When job changes, reset and start
  useEffect(() => {
    if (!job) {
      currentIndexRef.current = 0;
      isProcessingRef.current = false;
      hasNavigatedRef.current = false;
      return;
    }
    currentIndexRef.current = 0;
    isProcessingRef.current = false;
    hasNavigatedRef.current = false;
    // Start with a short delay (lets the initial home page load finish first)
    const timer = setTimeout(() => {
      const firstChapter = job.chapters[0];
      if (firstChapter && webViewRef.current) {
        hasNavigatedRef.current = true;
        webViewRef.current.injectJavaScript(
          `window.location.href = ${JSON.stringify(firstChapter.url)}; true;`
        );
      }
    }, 500);
    return () => clearTimeout(timer);
  }, [job]);

  const loadNextChapter = useCallback(() => {
    const currentJob = jobRef.current;
    if (!currentJob) return;
    const nextIndex = currentIndexRef.current + 1;
    if (nextIndex >= currentJob.chapters.length) {
      // All done
      onComplete(currentJob.bundleId);
      return;
    }
    currentIndexRef.current = nextIndex;
    const chapter = currentJob.chapters[nextIndex];
    setTimeout(() => {
      if (webViewRef.current) {
        webViewRef.current.injectJavaScript(
          `window.location.href = ${JSON.stringify(chapter.url)}; true;`
        );
      }
    }, 1500);
  }, [onComplete]);

  const handleLoadEnd = useCallback(() => {
    if (!jobRef.current || !hasNavigatedRef.current) return;
    // First set up the extractor, then call it after a short delay
    setTimeout(() => {
      if (webViewRef.current) {
        webViewRef.current.injectJavaScript(EXTRACT_SETUP_JS);
      }
      setTimeout(() => {
        if (webViewRef.current) {
          webViewRef.current.injectJavaScript(EXTRACT_CALL_JS);
        }
      }, 200);
    }, 800);
  }, []);

  const handleMessage = useCallback(
    async (event: WebViewMessageEvent) => {
      if (!jobRef.current) return;
      let parsed: { type: string; payload: Record<string, unknown> };
      try {
        parsed = JSON.parse(event.nativeEvent.data);
      } catch {
        return;
      }
      if (parsed.type !== 'WORK_CONTENT') return;

      const currentJob = jobRef.current;
      const idx = currentIndexRef.current;
      const chapter = currentJob.chapters[idx];

      if (!chapter) return;

      const p = parsed.payload as {
        html?: string;
        title?: string;
        chapterTitle?: string;
        author?: string;
        fandoms?: string;
        url?: string;
        error?: string;
      };

      if (p.error || !p.html) {
        onError(`Не удалось загрузить главу ${chapter.number}: ${p.error ?? 'unknown'}`);
        return;
      }

      const withTranslation = currentJob.withTranslation ?? false;
      const sourceLanguage = currentJob.sourceLanguage ?? 'auto';
      const targetLanguage = currentJob.targetLanguage ?? 'ru';
      const bodyHtml = withTranslation
        ? await translateHtml(p.html, sourceLanguage, targetLanguage)
        : p.html;

      const fullHtml = buildSavedHtml({
        title: p.title || currentJob.bundleMeta.title,
        chapterTitle: p.chapterTitle || chapter.title,
        author: p.author || currentJob.bundleMeta.author,
        fandoms: p.fandoms || currentJob.bundleMeta.fandoms,
        url: p.url || chapter.url,
        isTranslated: withTranslation,
        bodyHtml,
        readerSettings: DEFAULT_SAVED_READER_SETTINGS,
      });

      await onChapterReady(currentJob.bundleId, chapter, fullHtml);

      const downloaded = idx + 1;
      onProgress(downloaded, currentJob.chapters.length);

      loadNextChapter();
    },
    [onChapterReady, onProgress, onError, loadNextChapter]
  );

  if (!job) return null;

  return (
    <View style={{ position: 'absolute', width: 1, height: 1, opacity: 0 }}>
      <WebView
        ref={webViewRef}
        source={{ uri: 'https://archiveofourown.org' }}
        sharedCookiesEnabled
        javaScriptEnabled
        domStorageEnabled
        cacheEnabled
        onLoadEnd={handleLoadEnd}
        onMessage={handleMessage}
      />
    </View>
  );
}

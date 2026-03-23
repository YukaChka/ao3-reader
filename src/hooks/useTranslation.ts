import { useState, useCallback, useRef } from 'react';
import { translateText, translateBatch } from '../utils/translationApi';
import { TranslationResult, TranslationState } from '../types';

// Module-level cache: survives re-renders and tab switches within session
const translationCache = new Map<string, string>();
const MAX_CACHE_SIZE = 2000;

function cacheGet(fromLang: string, text: string): string | undefined {
  return translationCache.get(`${fromLang}:${text}`);
}

function cacheSet(fromLang: string, text: string, result: string) {
  if (translationCache.size >= MAX_CACHE_SIZE) {
    // Evict oldest entry
    translationCache.delete(translationCache.keys().next().value!);
  }
  translationCache.set(`${fromLang}:${text}`, result);
}

// ─── Hook ─────────────────────────────────────────────────────────────────────

interface ParagraphEntry {
  id: string;
  text: string;
}

// Incremented on every new translatePage call and every restorePage — lets each
// translatePage invocation detect if it has been superseded.
let translatePageGeneration = 0;

interface UseTranslationReturn extends TranslationState {
  translateSelection: (text: string) => Promise<void>;
  translatePage: (
    paragraphs: ParagraphEntry[],
    onReplace: (id: string, translated: string) => void
  ) => Promise<void>;
  restorePage: (onRestore: () => void) => void;
  dismissPopup: () => void;
  clearError: () => void;
  translationProgress: number; // 0–100 while translating page
}

export function useTranslation(
  fromLang = 'en',
  toLang = 'ru'
): UseTranslationReturn {
  const [state, setState] = useState<TranslationState>({
    isTranslating: false,
    isPageTranslating: false,
    isPageTranslated: false,
    currentTranslation: null,
    showPopup: false,
    error: null,
  });

  const [translationProgress, setTranslationProgress] = useState(0);
  const abortRef = useRef(false);

  // ── Translate selected text ─────────────────────────────────────────────────

  const translateSelection = useCallback(
    async (text: string) => {
      if (!text.trim()) return;

      setState((prev) => ({
        ...prev,
        isTranslating: true,
        error: null,
        showPopup: false,
      }));

      try {
        const cached = cacheGet(fromLang, text);
        const translatedText = cached ?? await translateText(text, fromLang, toLang);
        if (!cached) cacheSet(fromLang, text, translatedText);
        const result: TranslationResult = {
          originalText: text,
          translatedText,
          fromLang,
          toLang,
          timestamp: Date.now(),
        };
        setState((prev) => ({
          ...prev,
          isTranslating: false,
          currentTranslation: result,
          showPopup: true,
          error: null,
        }));
      } catch (err) {
        const message =
          err instanceof Error ? err.message : 'Translation failed';
        setState((prev) => ({
          ...prev,
          isTranslating: false,
          error: message,
          showPopup: true,
          currentTranslation: {
            originalText: text,
            translatedText: text, // fallback to original
            fromLang,
            toLang,
            timestamp: Date.now(),
          },
        }));
      }
    },
    [fromLang, toLang]
  );

  // ── Translate entire page ───────────────────────────────────────────────────

  const translatePage = useCallback(
    async (
      paragraphs: ParagraphEntry[],
      onReplace: (id: string, translated: string) => void
    ) => {
      if (paragraphs.length === 0) return;

      // Snapshot generation for this invocation — if it changes we've been
      // superseded by a restorePage or a new translatePage call.
      const myGeneration = ++translatePageGeneration;

      abortRef.current = false;
      setState((prev) => ({
        ...prev,
        isPageTranslating: true,
        error: null,
      }));
      setTranslationProgress(0);

      const isSuperseded = () => abortRef.current || translatePageGeneration !== myGeneration;

      try {
        const BATCH_SIZE = 5;
        let processed = 0;

        for (let i = 0; i < paragraphs.length; i += BATCH_SIZE) {
          if (isSuperseded()) break;

          const batch = paragraphs.slice(i, i + BATCH_SIZE);

          // Split into cached and uncached
          const results: string[] = new Array(batch.length);
          const uncachedIndices: number[] = [];
          const uncachedTexts: string[] = [];

          batch.forEach((para, idx) => {
            const hit = cacheGet(fromLang, para.text);
            if (hit !== undefined) {
              results[idx] = hit;
            } else {
              uncachedIndices.push(idx);
              uncachedTexts.push(para.text);
            }
          });

          if (uncachedTexts.length > 0) {
            const translated = await translateBatch(uncachedTexts, fromLang, toLang, 3);
            uncachedIndices.forEach((batchIdx, j) => {
              results[batchIdx] = translated[j];
              cacheSet(fromLang, batch[batchIdx].text, translated[j]);
            });
          }

          batch.forEach((para, idx) => {
            if (!isSuperseded()) {
              onReplace(para.id, results[idx]);
            }
          });

          processed += batch.length;
          setTranslationProgress(
            Math.round((processed / paragraphs.length) * 100)
          );
        }

        // Only update state if this call is still the active one
        if (!isSuperseded()) {
          setState((prev) => ({
            ...prev,
            isPageTranslating: false,
            isPageTranslated: true,
          }));
        }
      } catch (err) {
        if (!isSuperseded()) {
          const message =
            err instanceof Error ? err.message : 'Page translation failed';
          setState((prev) => ({
            ...prev,
            isPageTranslating: false,
            error: message,
          }));
        }
      } finally {
        if (!isSuperseded()) {
          setTranslationProgress(0);
        }
      }
    },
    [fromLang, toLang]
  );

  // ── Restore page ────────────────────────────────────────────────────────────

  const restorePage = useCallback((onRestore: () => void) => {
    abortRef.current = true;
    translatePageGeneration++; // Supersede any in-progress translatePage
    onRestore();
    setState((prev) => ({
      ...prev,
      isPageTranslating: false,
      isPageTranslated: false,
    }));
  }, []);

  // ── UI helpers ──────────────────────────────────────────────────────────────

  const dismissPopup = useCallback(() => {
    setState((prev) => ({ ...prev, showPopup: false }));
  }, []);

  const clearError = useCallback(() => {
    setState((prev) => ({ ...prev, error: null }));
  }, []);

  return {
    ...state,
    translateSelection,
    translatePage,
    restorePage,
    dismissPopup,
    clearError,
    translationProgress,
  };
}

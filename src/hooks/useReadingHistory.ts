import { useState, useEffect, useCallback } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';

const STORAGE_KEY = '@ao3reader/reading_history';
const MAX_ENTRIES = 100;

// Only track AO3 chapter URLs: /works/{id}/chapters/{id}
const CHAPTER_URL_RE = /archiveofourown\.org\/works\/\d+\/chapters\/\d+/;

export interface HistoryEntry {
  id: string;
  url: string;
  workTitle: string;
  chapterTitle: string;
  author: string;
  visitedAt: number;
  scrollPercent?: number;
}

export interface UseReadingHistoryReturn {
  history: HistoryEntry[];
  addEntry: (entry: Omit<HistoryEntry, 'id' | 'visitedAt' | 'scrollPercent'>) => void;
  updateEntryScroll: (url: string, scrollPercent: number) => void;
  removeEntry: (id: string) => void;
  clearHistory: () => void;
}

export function useReadingHistory(): UseReadingHistoryReturn {
  const [history, setHistory] = useState<HistoryEntry[]>([]);

  useEffect(() => {
    AsyncStorage.getItem(STORAGE_KEY)
      .then((stored) => {
        if (stored) setHistory(JSON.parse(stored));
      })
      .catch(() => {});
  }, []);

  const persist = useCallback((entries: HistoryEntry[]) => {
    AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(entries)).catch(() => {});
  }, []);

  const addEntry = useCallback(
    (entry: Omit<HistoryEntry, 'id' | 'visitedAt' | 'scrollPercent'>) => {
      if (!CHAPTER_URL_RE.test(entry.url)) return;
      setHistory((prev) => {
        const existing = prev.find((e) => e.url === entry.url);
        const filtered = prev.filter((e) => e.url !== entry.url);
        const next: HistoryEntry[] = [
          {
            ...entry,
            id: existing?.id ?? Date.now().toString(),
            visitedAt: Date.now(),
            scrollPercent: existing?.scrollPercent,
          },
          ...filtered,
        ].slice(0, MAX_ENTRIES);
        persist(next);
        return next;
      });
    },
    [persist]
  );

  const updateEntryScroll = useCallback(
    (url: string, scrollPercent: number) => {
      if (!CHAPTER_URL_RE.test(url)) return;
      setHistory((prev) => {
        const idx = prev.findIndex((e) => e.url === url);
        if (idx === -1) return prev;
        const next = prev.map((e) => (e.url === url ? { ...e, scrollPercent } : e));
        persist(next);
        return next;
      });
    },
    [persist]
  );

  const removeEntry = useCallback(
    (id: string) => {
      setHistory((prev) => {
        const next = prev.filter((e) => e.id !== id);
        persist(next);
        return next;
      });
    },
    [persist]
  );

  const clearHistory = useCallback(() => {
    setHistory([]);
    AsyncStorage.removeItem(STORAGE_KEY).catch(() => {});
  }, []);

  return { history, addEntry, updateEntryScroll, removeEntry, clearHistory };
}

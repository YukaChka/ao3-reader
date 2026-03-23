import { useState, useEffect, useCallback } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';

const STORAGE_KEY = '@ao3reader/quotes';
const MAX_QUOTES = 500;

export interface Quote {
  id: string;
  originalText: string;
  translatedText?: string;
  workTitle: string;
  chapterTitle: string;
  author: string;
  url: string;
  scrollPercent: number;
  savedAt: number;
}

export interface UseQuotesReturn {
  quotes: Quote[];
  addQuote: (quote: Omit<Quote, 'id' | 'savedAt'>) => void;
  removeQuote: (id: string) => void;
  clearQuotes: () => void;
}

export function useQuotes(): UseQuotesReturn {
  const [quotes, setQuotes] = useState<Quote[]>([]);

  useEffect(() => {
    AsyncStorage.getItem(STORAGE_KEY)
      .then((stored) => { if (stored) setQuotes(JSON.parse(stored)); })
      .catch(() => {});
  }, []);

  const persist = useCallback((entries: Quote[]) => {
    AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(entries)).catch(() => {});
  }, []);

  const addQuote = useCallback(
    (quote: Omit<Quote, 'id' | 'savedAt'>) => {
      setQuotes((prev) => {
        const next = [
          { ...quote, id: Date.now().toString(), savedAt: Date.now() },
          ...prev,
        ].slice(0, MAX_QUOTES);
        persist(next);
        return next;
      });
    },
    [persist]
  );

  const removeQuote = useCallback(
    (id: string) => {
      setQuotes((prev) => {
        const next = prev.filter((q) => q.id !== id);
        persist(next);
        return next;
      });
    },
    [persist]
  );

  const clearQuotes = useCallback(() => {
    setQuotes([]);
    AsyncStorage.removeItem(STORAGE_KEY).catch(() => {});
  }, []);

  return { quotes, addQuote, removeQuote, clearQuotes };
}

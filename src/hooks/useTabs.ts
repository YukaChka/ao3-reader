import { useState, useEffect, useCallback } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';

const STORAGE_KEY = '@ao3reader/tabs';
const AO3_HOME = 'https://archiveofourown.org';

export interface Tab {
  id: string;
  url: string;
  title: string;
  scrollPercent?: number; // 0–100, saved position for restore after WebView reload
}

export interface UseTabsReturn {
  tabs: Tab[];
  activeTab: Tab;
  activeTabId: string;
  isLoaded: boolean;
  addTab: (url?: string) => void;
  closeTab: (id: string) => void;
  switchTab: (id: string) => void;
  updateActiveTab: (partial: Partial<Omit<Tab, 'id'>>) => void;
  saveTabScroll: (id: string, scrollPercent: number) => void;
}

function makeId() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
}

function makeTab(url = AO3_HOME, title = 'Новая вкладка'): Tab {
  return { id: makeId(), url, title };
}

export function useTabs(): UseTabsReturn {
  const [tabs, setTabs] = useState<Tab[]>([makeTab(AO3_HOME, 'AO3')]);
  const [activeTabId, setActiveTabId] = useState(tabs[0].id);
  const [isLoaded, setIsLoaded] = useState(false);

  // ── Load persisted tabs ──────────────────────────────────────────────────

  useEffect(() => {
    AsyncStorage.getItem(STORAGE_KEY)
      .then((stored) => {
        if (stored) {
          const parsed = JSON.parse(stored) as { tabs: Tab[]; activeTabId: string };
          if (Array.isArray(parsed.tabs) && parsed.tabs.length > 0) {
            setTabs(parsed.tabs);
            const validId = parsed.tabs.find((t) => t.id === parsed.activeTabId)
              ? parsed.activeTabId
              : parsed.tabs[0].id;
            setActiveTabId(validId);
          }
        }
      })
      .catch(() => {})
      .finally(() => setIsLoaded(true));
  }, []);

  // ── Persist on every change ──────────────────────────────────────────────

  useEffect(() => {
    if (!isLoaded) return;
    AsyncStorage.setItem(STORAGE_KEY, JSON.stringify({ tabs, activeTabId })).catch(() => {});
  }, [tabs, activeTabId, isLoaded]);

  // ── Derived ─────────────────────────────────────────────────────────────

  const activeTab = tabs.find((t) => t.id === activeTabId) ?? tabs[0];

  // ── Actions ─────────────────────────────────────────────────────────────

  const addTab = useCallback((url?: string) => {
    const tab = makeTab(url);
    setTabs((prev) => [...prev, tab]);
    setActiveTabId(tab.id);
  }, []);

  const closeTab = useCallback(
    (id: string) => {
      setTabs((prev) => {
        if (prev.length === 1) return prev; // never close last tab
        const idx = prev.findIndex((t) => t.id === id);
        const next = prev.filter((t) => t.id !== id);
        if (id === activeTabId) {
          const newActive = next[Math.max(0, idx - 1)];
          setActiveTabId(newActive.id);
        }
        return next;
      });
    },
    [activeTabId]
  );

  const switchTab = useCallback((id: string) => {
    setActiveTabId(id);
  }, []);

  const updateActiveTab = useCallback(
    (partial: Partial<Omit<Tab, 'id'>>) => {
      setTabs((prev) =>
        prev.map((t) => (t.id === activeTabId ? { ...t, ...partial } : t))
      );
    },
    [activeTabId]
  );

  const saveTabScroll = useCallback((id: string, scrollPercent: number) => {
    setTabs((prev) =>
      prev.map((t) => (t.id === id ? { ...t, scrollPercent } : t))
    );
  }, []);

  return { tabs, activeTab, activeTabId, isLoaded, addTab, closeTab, switchTab, updateActiveTab, saveTabScroll };
}

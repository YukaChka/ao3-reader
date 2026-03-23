import { useState, useEffect, useCallback } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  ReaderSettings,
  DEFAULT_READER_SETTINGS,
  ThemeMode,
  FontSize,
  LineSpacing,
  FontFamily,
  THEMES,
  ThemeColors,
} from '../types';

const STORAGE_KEY = '@ao3reader/reader_settings';

// ─── Hook ─────────────────────────────────────────────────────────────────────

export interface UseReaderSettingsReturn {
  settings: ReaderSettings;
  theme: ThemeColors;
  isLoading: boolean;
  setTheme: (theme: ThemeMode) => void;
  setFontSize: (size: FontSize) => void;
  setLineSpacing: (spacing: LineSpacing) => void;
  setFontFamily: (family: FontFamily) => void;
  setShowImages: (show: boolean) => void;
  setAutoTranslate: (auto: boolean) => void;
  setTargetLanguage: (lang: string) => void;
  setSourceLanguage: (lang: string) => void;
  increaseFontSize: () => void;
  decreaseFontSize: () => void;
  cycleTheme: () => void;
  resetSettings: () => void;
  updateSettings: (partial: Partial<ReaderSettings>) => void;
}

const FONT_SIZE_ORDER: FontSize[] = ['small', 'medium', 'large', 'xl'];
const THEME_ORDER: ThemeMode[] = ['dark', 'light', 'sepia'];

export function useReaderSettings(): UseReaderSettingsReturn {
  const [settings, setSettings] = useState<ReaderSettings>(DEFAULT_READER_SETTINGS);
  const [isLoading, setIsLoading] = useState(true);

  // Load persisted settings
  useEffect(() => {
    (async () => {
      try {
        const stored = await AsyncStorage.getItem(STORAGE_KEY);
        if (stored) {
          const parsed = JSON.parse(stored) as Partial<ReaderSettings>;
          setSettings({ ...DEFAULT_READER_SETTINGS, ...parsed });
        }
      } catch (err) {
        console.warn('[useReaderSettings] Failed to load settings:', err);
      } finally {
        setIsLoading(false);
      }
    })();
  }, []);

  // Persist whenever settings change
  useEffect(() => {
    if (isLoading) return; // Don't persist the initial load
    AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(settings)).catch((err) =>
      console.warn('[useReaderSettings] Failed to save settings:', err)
    );
  }, [settings, isLoading]);

  // ── Setters ───────────────────────────────────────────────────────────────

  const updateSettings = useCallback((partial: Partial<ReaderSettings>) => {
    setSettings((prev) => ({ ...prev, ...partial }));
  }, []);

  const setTheme = useCallback(
    (theme: ThemeMode) => updateSettings({ theme }),
    [updateSettings]
  );

  const setFontSize = useCallback(
    (fontSize: FontSize) => updateSettings({ fontSize }),
    [updateSettings]
  );

  const setLineSpacing = useCallback(
    (lineSpacing: LineSpacing) => updateSettings({ lineSpacing }),
    [updateSettings]
  );

  const setFontFamily = useCallback(
    (fontFamily: FontFamily) => updateSettings({ fontFamily }),
    [updateSettings]
  );

  const setShowImages = useCallback(
    (showImages: boolean) => updateSettings({ showImages }),
    [updateSettings]
  );

  const setAutoTranslate = useCallback(
    (autoTranslate: boolean) => updateSettings({ autoTranslate }),
    [updateSettings]
  );

  const setTargetLanguage = useCallback(
    (targetLanguage: string) => updateSettings({ targetLanguage }),
    [updateSettings]
  );

  const setSourceLanguage = useCallback(
    (sourceLanguage: string) => updateSettings({ sourceLanguage }),
    [updateSettings]
  );

  // ── Convenience actions ───────────────────────────────────────────────────

  const increaseFontSize = useCallback(() => {
    setSettings((prev) => {
      const idx = FONT_SIZE_ORDER.indexOf(prev.fontSize);
      const nextIdx = Math.min(idx + 1, FONT_SIZE_ORDER.length - 1);
      return { ...prev, fontSize: FONT_SIZE_ORDER[nextIdx] };
    });
  }, []);

  const decreaseFontSize = useCallback(() => {
    setSettings((prev) => {
      const idx = FONT_SIZE_ORDER.indexOf(prev.fontSize);
      const nextIdx = Math.max(idx - 1, 0);
      return { ...prev, fontSize: FONT_SIZE_ORDER[nextIdx] };
    });
  }, []);

  const cycleTheme = useCallback(() => {
    setSettings((prev) => {
      const idx = THEME_ORDER.indexOf(prev.theme);
      const next = THEME_ORDER[(idx + 1) % THEME_ORDER.length];
      return { ...prev, theme: next };
    });
  }, []);

  const resetSettings = useCallback(() => {
    setSettings(DEFAULT_READER_SETTINGS);
  }, []);

  return {
    settings,
    theme: THEMES[settings.theme],
    isLoading,
    setTheme,
    setFontSize,
    setLineSpacing,
    setFontFamily,
    setShowImages,
    setAutoTranslate,
    setTargetLanguage,
    setSourceLanguage,
    increaseFontSize,
    decreaseFontSize,
    cycleTheme,
    resetSettings,
    updateSettings,
  };
}

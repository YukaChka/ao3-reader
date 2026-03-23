import { useState, useEffect, useCallback } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as FileSystem from 'expo-file-system/legacy';

const META_KEY = '@ao3reader/saved_works';
const WORKS_DIR = FileSystem.documentDirectory + 'saved_works/';

export interface SavedWork {
  id: string;
  title: string;
  chapterTitle: string;
  author: string;
  fandoms: string;
  url: string;
  savedAt: number;
  isTranslated: boolean;
  fileName: string;
  scrollPercent?: number;
}

export const SAVED_THEMES = {
  dark:  { label: '🌙', bg: '#0f0f1a', text: '#e8e8f0', muted: '#6a6a88', accent: '#8b7cf8', border: '#2a2a45', blockBg: '#1a1a2e', link: '#a899ff' },
  light: { label: '☀️', bg: '#fafafa', text: '#1a1a2e', muted: '#8a8aaa', accent: '#E8784F', border: '#e8e0da', blockBg: '#fdf4f0', link: '#E8784F' },
  sepia: { label: '📜', bg: '#f4ede0', text: '#3b2f1e', muted: '#9c8870', accent: '#8b6914', border: '#d4c4a8', blockBg: '#ede4d3', link: '#7a5010' },
} as const;

export type SavedTheme = keyof typeof SAVED_THEMES;

export const SAVED_FONT_FAMILIES = [
  { label: 'Georgia',  value: 'Georgia, serif' },
  { label: 'Palatino', value: "'Palatino Linotype', Palatino, Book Antiqua, serif" },
  { label: 'Serif',    value: 'Georgia, Times, serif' },
  { label: 'System',   value: "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" },
] as const;

export const SAVED_LINE_HEIGHTS = [1.5, 1.7, 1.9, 2.2] as const;

export interface SavedReaderSettings {
  theme: SavedTheme;
  fontSize: number;       // 14 | 17 | 20 | 24
  fontFamilyIdx: number;  // index into SAVED_FONT_FAMILIES
  lineHeightIdx: number;  // index into SAVED_LINE_HEIGHTS
}

export const DEFAULT_SAVED_READER_SETTINGS: SavedReaderSettings = {
  theme: 'light',
  fontSize: 17,
  fontFamilyIdx: 0,
  lineHeightIdx: 1,
};

export function buildSavedHtml(params: {
  title: string;
  chapterTitle: string;
  author: string;
  fandoms: string;
  url: string;
  isTranslated: boolean;
  bodyHtml: string;
  readerSettings?: SavedReaderSettings;
}): string {
  const {
    title, chapterTitle, author, fandoms, isTranslated, bodyHtml,
    readerSettings = DEFAULT_SAVED_READER_SETTINGS,
  } = params;

  const c = SAVED_THEMES[readerSettings.theme];
  const font = SAVED_FONT_FAMILIES[readerSettings.fontFamilyIdx]?.value ?? 'Georgia, serif';
  const lh = SAVED_LINE_HEIGHTS[readerSettings.lineHeightIdx] ?? 1.7;
  const fs = readerSettings.fontSize;
  const savedDate = new Date().toLocaleDateString('ru-RU');
  const translatedBadge = isTranslated ? ' [переведено]' : '';

  return `<!DOCTYPE html>
<html lang="ru"><head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${title}</title>
<style>
:root{--rd-bg:${c.bg};--rd-text:${c.text};--rd-muted:${c.muted};--rd-accent:${c.accent};
  --rd-border:${c.border};--rd-block-bg:${c.blockBg};--rd-link:${c.link};
  --rd-font:${font};--rd-size:${fs}px;--rd-lh:${lh}}
*{box-sizing:border-box}
body{background:var(--rd-bg);color:var(--rd-text);font-family:var(--rd-font);
  font-size:var(--rd-size);line-height:var(--rd-lh);
  max-width:720px;margin:0 auto;padding:20px 20px 80px}
p{margin-bottom:1.3em}em,i{font-style:italic}strong,b{font-weight:700}
h1,h2,h3,h4,h5,h6{color:var(--rd-text)}
a{color:var(--rd-link);text-decoration:none}
hr{border:none;height:1px;background:var(--rd-border);margin:2em auto;max-width:200px;display:block}
blockquote{padding:.5em 1em;font-style:italic;margin:1em 0;
  border-left:3px solid var(--rd-accent);background:var(--rd-block-bg)}
.ao3r-meta{font-size:13px;margin-bottom:28px;padding-bottom:16px;
  border-bottom:1px solid var(--rd-border);color:var(--rd-muted)}
.ao3r-meta h1{color:var(--rd-text);font-size:1.4em;margin:0 0 4px}
.ao3r-chapter{color:var(--rd-accent);font-size:14px;font-weight:500;margin-bottom:4px}
</style></head>
<body>
<div class="ao3r-meta">
  <h1>${title}${translatedBadge}</h1>
  ${chapterTitle ? `<div class="ao3r-chapter">${chapterTitle}</div>` : ''}
  ${author ? `<div>by <b>${author}</b></div>` : ''}
  ${fandoms ? `<div style="font-size:12px;margin-top:4px;opacity:.7">${fandoms}</div>` : ''}
  <div style="font-size:11px;margin-top:8px;opacity:.5">Сохранено ${savedDate}</div>
</div>
${bodyHtml}
</body></html>`;
}

/**
 * JS to inject into the saved-works WebView to update styles without reloading.
 */
export function buildReaderUpdateJS(settings: SavedReaderSettings): string {
  const c = SAVED_THEMES[settings.theme];
  const font = SAVED_FONT_FAMILIES[settings.fontFamilyIdx]?.value ?? 'Georgia, serif';
  const lh = SAVED_LINE_HEIGHTS[settings.lineHeightIdx] ?? 1.7;
  const fs = settings.fontSize;
  // Escape single quotes in font value
  const fontEsc = font.replace(/'/g, "\\'");
  return `(function(){var r=document.documentElement.style;
r.setProperty('--rd-bg','${c.bg}');r.setProperty('--rd-text','${c.text}');
r.setProperty('--rd-muted','${c.muted}');r.setProperty('--rd-accent','${c.accent}');
r.setProperty('--rd-border','${c.border}');r.setProperty('--rd-block-bg','${c.blockBg}');
r.setProperty('--rd-link','${c.link}');r.setProperty('--rd-font','${fontEsc}');
r.setProperty('--rd-size','${fs}px');r.setProperty('--rd-lh','${lh}');
document.body.style.background='${c.bg}';})();true;`;
}

export function useSavedWorks() {
  const [works, setWorks] = useState<SavedWork[]>([]);
  const [isLoaded, setIsLoaded] = useState(false);

  useEffect(() => {
    AsyncStorage.getItem(META_KEY)
      .then((stored) => {
        if (stored) setWorks(JSON.parse(stored));
      })
      .catch(() => {})
      .finally(() => setIsLoaded(true));
  }, []);

  useEffect(() => {
    if (!isLoaded) return;
    AsyncStorage.setItem(META_KEY, JSON.stringify(works)).catch(() => {});
  }, [works, isLoaded]);

  const saveWork = useCallback(
    async (
      meta: Omit<SavedWork, 'id' | 'savedAt' | 'fileName'>,
      html: string
    ): Promise<SavedWork> => {
      const id = Date.now().toString(36) + Math.random().toString(36).slice(2, 5);
      const fileName = id + '.html';
      await FileSystem.makeDirectoryAsync(WORKS_DIR, { intermediates: true });
      await FileSystem.writeAsStringAsync(WORKS_DIR + fileName, html, {
        encoding: FileSystem.EncodingType.UTF8,
      });
      const work: SavedWork = { ...meta, id, savedAt: Date.now(), fileName };
      setWorks((prev) => [work, ...prev]);
      return work;
    },
    []
  );

  const updateWorkScroll = useCallback((id: string, scrollPercent: number) => {
    setWorks((prev) => {
      const next = prev.map((w) => (w.id === id ? { ...w, scrollPercent } : w));
      AsyncStorage.setItem(META_KEY, JSON.stringify(next)).catch(() => {});
      return next;
    });
  }, []);

  const deleteWork = useCallback(async (id: string) => {
    setWorks((prev) => {
      const work = prev.find((w) => w.id === id);
      if (work) {
        FileSystem.deleteAsync(WORKS_DIR + work.fileName, { idempotent: true }).catch(() => {});
      }
      return prev.filter((w) => w.id !== id);
    });
  }, []);

  const readWorkHtml = useCallback(async (work: SavedWork): Promise<string | null> => {
    try {
      return await FileSystem.readAsStringAsync(WORKS_DIR + work.fileName, {
        encoding: FileSystem.EncodingType.UTF8,
      });
    } catch {
      return null;
    }
  }, []);

  return { works, isLoaded, saveWork, updateWorkScroll, deleteWork, readWorkHtml };
}

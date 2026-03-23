import { useState, useEffect, useCallback } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as FileSystem from 'expo-file-system/legacy';

const META_KEY = '@ao3reader/saved_bundles';
const BUNDLES_DIR = FileSystem.documentDirectory + 'saved_bundles/';

export interface BundleChapter {
  id: string;        // AO3 chapter ID
  title: string;
  number: number;
  url: string;
  fileName: string;
  savedAt: number;
  scrollPercent?: number;
}

export interface SavedBundle {
  id: string;
  workId: string;    // AO3 work ID
  title: string;
  author: string;
  fandoms: string;
  url: string;       // main work URL (/works/{id})
  savedAt: number;
  totalChapters: number;  // total expected chapters
  chapters: BundleChapter[];  // downloaded so far
}

export function useSavedBundles() {
  const [bundles, setBundles] = useState<SavedBundle[]>([]);
  const [isLoaded, setIsLoaded] = useState(false);

  useEffect(() => {
    AsyncStorage.getItem(META_KEY)
      .then((stored) => {
        if (stored) setBundles(JSON.parse(stored));
      })
      .catch(() => {})
      .finally(() => setIsLoaded(true));
  }, []);

  useEffect(() => {
    if (!isLoaded) return;
    AsyncStorage.setItem(META_KEY, JSON.stringify(bundles)).catch(() => {});
  }, [bundles, isLoaded]);

  const createBundle = useCallback(
    async (meta: Omit<SavedBundle, 'id' | 'savedAt' | 'chapters'>): Promise<SavedBundle> => {
      const id = Date.now().toString(36) + Math.random().toString(36).slice(2, 5);
      const bundle: SavedBundle = { ...meta, id, savedAt: Date.now(), chapters: [] };
      await FileSystem.makeDirectoryAsync(BUNDLES_DIR + id, { intermediates: true });
      setBundles((prev) => [bundle, ...prev]);
      return bundle;
    },
    []
  );

  const addChapterToBundle = useCallback(
    async (
      bundleId: string,
      chapter: Omit<BundleChapter, 'fileName' | 'savedAt'>,
      html: string
    ): Promise<void> => {
      const fileName = chapter.id + '.html';
      const dir = BUNDLES_DIR + bundleId + '/';
      await FileSystem.makeDirectoryAsync(dir, { intermediates: true });
      await FileSystem.writeAsStringAsync(dir + fileName, html, {
        encoding: FileSystem.EncodingType.UTF8,
      });
      const bundleChapter: BundleChapter = { ...chapter, fileName, savedAt: Date.now() };
      setBundles((prev) =>
        prev.map((b) => {
          if (b.id !== bundleId) return b;
          // Replace if already exists (re-download), else append
          const exists = b.chapters.some((c) => c.id === chapter.id);
          const chapters = exists
            ? b.chapters.map((c) => (c.id === chapter.id ? bundleChapter : c))
            : [...b.chapters, bundleChapter];
          return { ...b, chapters };
        })
      );
    },
    []
  );

  const deleteBundle = useCallback(async (id: string): Promise<void> => {
    await FileSystem.deleteAsync(BUNDLES_DIR + id, { idempotent: true }).catch(() => {});
    setBundles((prev) => prev.filter((b) => b.id !== id));
  }, []);

  const readChapterHtml = useCallback(
    async (bundleId: string, chapter: BundleChapter): Promise<string | null> => {
      try {
        return await FileSystem.readAsStringAsync(
          BUNDLES_DIR + bundleId + '/' + chapter.fileName,
          { encoding: FileSystem.EncodingType.UTF8 }
        );
      } catch {
        return null;
      }
    },
    []
  );

  const updateChapterScroll = useCallback(
    (bundleId: string, chapterId: string, scrollPercent: number): void => {
      setBundles((prev) => {
        const next = prev.map((b) => {
          if (b.id !== bundleId) return b;
          return {
            ...b,
            chapters: b.chapters.map((c) =>
              c.id === chapterId ? { ...c, scrollPercent } : c
            ),
          };
        });
        AsyncStorage.setItem(META_KEY, JSON.stringify(next)).catch(() => {});
        return next;
      });
    },
    []
  );

  return {
    bundles,
    isLoaded,
    createBundle,
    addChapterToBundle,
    deleteBundle,
    readChapterHtml,
    updateChapterScroll,
  };
}

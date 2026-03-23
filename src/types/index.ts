// ─── Theme ───────────────────────────────────────────────────────────────────

export type ThemeMode = 'dark' | 'light' | 'sepia';

export interface ThemeColors {
  background: string;
  surface: string;
  surfaceElevated: string;
  text: string;
  textSecondary: string;
  textMuted: string;
  accent: string;
  accentLight: string;
  border: string;
  shadow: string;
  toolbarBg: string;
  popupBg: string;
  buttonBg: string;
  buttonText: string;
  successGreen: string;
  errorRed: string;
}

// ─── Reader Settings ──────────────────────────────────────────────────────────

export type FontSize = 'small' | 'medium' | 'large' | 'xl';
export type LineSpacing = 'compact' | 'normal' | 'relaxed' | 'loose';
export type FontFamily = 'system' | 'serif' | 'georgia' | 'palatino' | 'merriweather';

export interface ReaderSettings {
  theme: ThemeMode;
  fontSize: FontSize;
  lineSpacing: LineSpacing;
  fontFamily: FontFamily;
  showImages: boolean;
  autoTranslate: boolean;
  targetLanguage: string;
  sourceLanguage: string;
}

export const DEFAULT_READER_SETTINGS: ReaderSettings = {
  theme: 'dark',
  fontSize: 'medium',
  lineSpacing: 'normal',
  fontFamily: 'georgia',
  showImages: true,
  autoTranslate: false,
  targetLanguage: 'ru',
  sourceLanguage: 'auto',
};

// ─── Font Size Values ─────────────────────────────────────────────────────────

export const FONT_SIZE_VALUES: Record<FontSize, number> = {
  small: 14,
  medium: 17,
  large: 20,
  xl: 24,
};

export const LINE_SPACING_VALUES: Record<LineSpacing, number> = {
  compact: 1.4,
  normal: 1.7,
  relaxed: 2.0,
  loose: 2.4,
};

export const FONT_FAMILY_CSS: Record<FontFamily, string> = {
  system:
    "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif",
  serif: 'Georgia, Times, serif',
  georgia: 'Georgia, serif',
  palatino: "'Palatino Linotype', Palatino, Book Antiqua, serif",
  merriweather: "Merriweather, Georgia, serif",
};

// ─── Translation ──────────────────────────────────────────────────────────────

export interface TranslationResult {
  originalText: string;
  translatedText: string;
  fromLang: string;
  toLang: string;
  timestamp: number;
}

export interface TranslationState {
  isTranslating: boolean;
  isPageTranslating: boolean;
  isPageTranslated: boolean;
  currentTranslation: TranslationResult | null;
  showPopup: boolean;
  error: string | null;
}

// ─── WebView Messages ─────────────────────────────────────────────────────────

export type WebViewMessageType =
  | 'TEXT_SELECTED'
  | 'TEXT_DESELECTED'
  | 'LINK_CLICKED'
  | 'LINK_LONG_PRESS'
  | 'PAGE_LOADED'
  | 'SCROLL_POSITION'
  | 'PARAGRAPH_REQUEST'
  | 'DOWNLOAD_REQUEST'
  | 'WORK_CONTENT';

export interface WebViewMessage {
  type: WebViewMessageType;
  payload: Record<string, unknown>;
}

export interface TextSelectedPayload {
  text: string;
  x: number;
  y: number;
  rect: {
    top: number;
    left: number;
    bottom: number;
    right: number;
    width: number;
    height: number;
  };
}

export interface ScrollPositionPayload {
  scrollY: number;
  totalHeight: number;
  viewportHeight: number;
  percentage: number;
}

export interface ParagraphPayload {
  paragraphs: Array<{ id: string; text: string }>;
}

// ─── Navigation ───────────────────────────────────────────────────────────────

export interface NavigationState {
  canGoBack: boolean;
  canGoForward: boolean;
  currentUrl: string;
  title: string;
  isLoading: boolean;
  loadingProgress: number;
}

// ─── Bookmarks ────────────────────────────────────────────────────────────────

export interface Bookmark {
  id: string;
  url: string;
  title: string;
  author?: string;
  fandom?: string;
  scrollPosition: number;
  createdAt: number;
  updatedAt: number;
  coverColor?: string;
}

// ─── Reading History ──────────────────────────────────────────────────────────

export interface HistoryEntry {
  id: string;
  url: string;
  title: string;
  visitedAt: number;
  readingProgress: number;
}

// ─── Theme Definitions ────────────────────────────────────────────────────────

export const THEMES: Record<ThemeMode, ThemeColors> = {
  dark: {
    background: '#0f0f1a',
    surface: '#1a1a2e',
    surfaceElevated: '#252540',
    text: '#e8e8f0',
    textSecondary: '#b0b0c8',
    textMuted: '#6a6a88',
    accent: '#8b7cf8',
    accentLight: '#a899ff',
    border: '#2e2e4e',
    shadow: 'rgba(0,0,0,0.6)',
    toolbarBg: '#12121f',
    popupBg: '#1e1e32',
    buttonBg: '#2a2a45',
    buttonText: '#e8e8f0',
    successGreen: '#4ade80',
    errorRed: '#f87171',
  },
  light: {
    background: '#fafafa',
    surface: '#ffffff',
    surfaceElevated: '#f5f0ed',
    text: '#1a1a2e',
    textSecondary: '#4a4a6a',
    textMuted: '#8a8aaa',
    accent: '#E8784F',
    accentLight: '#F0A07A',
    border: '#e8e0da',
    shadow: 'rgba(0,0,0,0.12)',
    toolbarBg: '#ffffff',
    popupBg: '#ffffff',
    buttonBg: '#fdf4f0',
    buttonText: '#1a1a2e',
    successGreen: '#22c55e',
    errorRed: '#ef4444',
  },
  sepia: {
    background: '#f4ede0',
    surface: '#fdf6ec',
    surfaceElevated: '#ede4d3',
    text: '#3b2f1e',
    textSecondary: '#6b5a45',
    textMuted: '#9c8870',
    accent: '#8b6914',
    accentLight: '#c09a30',
    border: '#d4c4a8',
    shadow: 'rgba(60,40,10,0.2)',
    toolbarBg: '#ede4d3',
    popupBg: '#fdf6ec',
    buttonBg: '#e8dcc8',
    buttonText: '#3b2f1e',
    successGreen: '#5a8a3c',
    errorRed: '#c0392b',
  },
};

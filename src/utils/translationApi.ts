// ─── Google Translate (unofficial) ────────────────────────────────────────────
// No API key required, generous limits
// Endpoint: https://translate.googleapis.com/translate_a/single?client=gtx&sl=auto&tl=ru&dt=t&q=TEXT

const GOOGLE_TRANSLATE_BASE = 'https://translate.googleapis.com/translate_a/single';
const MAX_CHUNK_SIZE = 1000;
const REQUEST_DELAY_MS = 50;

// ─── Translation Cache ────────────────────────────────────────────────────────

interface CacheEntry {
  translatedText: string;
  timestamp: number;
}

const translationCache = new Map<string, CacheEntry>();
const CACHE_TTL_MS = 30 * 60 * 1000; // 30 minutes

function getCacheKey(text: string, from: string, to: string): string {
  return `${from}|${to}|${text}`;
}

function getFromCache(key: string): string | null {
  const entry = translationCache.get(key);
  if (!entry) return null;
  if (Date.now() - entry.timestamp > CACHE_TTL_MS) {
    translationCache.delete(key);
    return null;
  }
  return entry.translatedText;
}

function setInCache(key: string, translatedText: string): void {
  // Limit cache size to 500 entries
  if (translationCache.size >= 500) {
    const firstKey = translationCache.keys().next().value;
    if (firstKey) translationCache.delete(firstKey);
  }
  translationCache.set(key, { translatedText, timestamp: Date.now() });
}

// ─── Utilities ────────────────────────────────────────────────────────────────

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function splitIntoChunks(text: string, maxSize: number): string[] {
  if (text.length <= maxSize) return [text];

  const chunks: string[] = [];
  // Try to split on sentence boundaries first
  const sentences = text.match(/[^.!?]+[.!?]+/g) || [text];
  let current = '';

  for (const sentence of sentences) {
    if (sentence.length > maxSize) {
      // Sentence itself is too long — split on word boundary
      if (current) {
        chunks.push(current.trim());
        current = '';
      }
      const words = sentence.split(' ');
      let wordChunk = '';
      for (const word of words) {
        if ((wordChunk + ' ' + word).length > maxSize) {
          if (wordChunk) chunks.push(wordChunk.trim());
          wordChunk = word;
        } else {
          wordChunk = wordChunk ? wordChunk + ' ' + word : word;
        }
      }
      if (wordChunk) current = wordChunk;
    } else if ((current + ' ' + sentence).length > maxSize) {
      chunks.push(current.trim());
      current = sentence;
    } else {
      current = current ? current + ' ' + sentence : sentence;
    }
  }

  if (current.trim()) chunks.push(current.trim());
  return chunks.filter(Boolean);
}

// ─── Single Chunk Translator ──────────────────────────────────────────────────

async function translateChunk(
  text: string,
  from: string,
  to: string,
  retries = 2
): Promise<string> {
  const cleanText = text.trim();
  if (!cleanText) return '';

  const cacheKey = getCacheKey(cleanText, from, to);
  const cached = getFromCache(cacheKey);
  if (cached !== null) return cached;

  const url = `${GOOGLE_TRANSLATE_BASE}?client=gtx&sl=${encodeURIComponent(from)}&tl=${encodeURIComponent(to)}&dt=t&q=${encodeURIComponent(cleanText)}`;

  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      const response = await fetch(url, {
        method: 'GET',
        headers: { Accept: 'application/json' },
      });

      if (!response.ok) {
        throw new Error(`HTTP ${response.status}: ${response.statusText}`);
      }

      // Response format: [[[translated, original], ...], null, sourceLang, ...]
      const data = await response.json();
      if (!Array.isArray(data) || !data[0]) {
        throw new Error('Unexpected response format');
      }

      const translated = (data[0] as Array<[string, string]>)
        .map((chunk) => chunk[0] || '')
        .join('');

      setInCache(cacheKey, translated);
      return translated;
    } catch (err) {
      if (attempt === retries) {
        console.warn('[TranslationAPI] Failed after retries:', err);
        // Return original text as fallback
        return cleanText;
      }
      // Exponential backoff
      await sleep(REQUEST_DELAY_MS * Math.pow(2, attempt));
    }
  }

  return cleanText;
}

// ─── Public API ───────────────────────────────────────────────────────────────

/**
 * Translate `text` from `from` language to `to` language.
 * Handles chunking for long texts automatically.
 *
 * @example
 * const russian = await translateText("Hello world", "en", "ru");
 */
export async function translateText(
  text: string,
  from = 'en',
  to = 'ru'
): Promise<string> {
  const trimmed = text.trim();
  if (!trimmed) return '';

  // Check whole-text cache first
  const cacheKey = getCacheKey(trimmed, from, to);
  const cached = getFromCache(cacheKey);
  if (cached !== null) return cached;

  const chunks = splitIntoChunks(trimmed, MAX_CHUNK_SIZE);

  if (chunks.length === 1) {
    return translateChunk(chunks[0], from, to);
  }

  // Translate chunks with slight delay between requests
  const translated: string[] = [];
  for (let i = 0; i < chunks.length; i++) {
    if (i > 0) await sleep(REQUEST_DELAY_MS);
    const result = await translateChunk(chunks[i], from, to);
    translated.push(result);
  }

  const fullTranslation = translated.join(' ');
  setInCache(cacheKey, fullTranslation);
  return fullTranslation;
}

/**
 * Translate multiple texts in parallel (with concurrency limit).
 */
export async function translateBatch(
  texts: string[],
  from = 'en',
  to = 'ru',
  concurrency = 3
): Promise<string[]> {
  const results: string[] = new Array(texts.length).fill('');
  const queue = texts.map((text, index) => ({ text, index }));

  async function processQueue(): Promise<void> {
    while (queue.length > 0) {
      const item = queue.shift();
      if (!item) break;
      results[item.index] = await translateText(item.text, from, to);
    }
  }

  const workers = Array.from({ length: Math.min(concurrency, texts.length) }, processQueue);
  await Promise.all(workers);
  return results;
}

/**
 * Clear the translation cache.
 */
export function clearTranslationCache(): void {
  translationCache.clear();
}

/**
 * Get cache statistics.
 */
export function getCacheStats(): { size: number; maxSize: number } {
  return { size: translationCache.size, maxSize: 500 };
}

// ─── Language Pairs ───────────────────────────────────────────────────────────

export const SOURCE_LANGUAGES: Array<{ code: string; name: string }> = [
  { code: 'auto', name: '🔍 Авто-определение' },
  { code: 'af', name: 'Afrikaans' },
  { code: 'sq', name: 'Albanian' },
  { code: 'am', name: 'Amharic' },
  { code: 'ar', name: 'Arabic' },
  { code: 'hy', name: 'Armenian' },
  { code: 'az', name: 'Azerbaijani' },
  { code: 'eu', name: 'Basque' },
  { code: 'be', name: 'Belarusian' },
  { code: 'bn', name: 'Bengali' },
  { code: 'bs', name: 'Bosnian' },
  { code: 'bg', name: 'Bulgarian' },
  { code: 'ca', name: 'Catalan' },
  { code: 'ceb', name: 'Cebuano' },
  { code: 'zh-CN', name: 'Chinese (Simplified)' },
  { code: 'zh-TW', name: 'Chinese (Traditional)' },
  { code: 'co', name: 'Corsican' },
  { code: 'hr', name: 'Croatian' },
  { code: 'cs', name: 'Czech' },
  { code: 'da', name: 'Danish' },
  { code: 'nl', name: 'Dutch' },
  { code: 'en', name: 'English' },
  { code: 'eo', name: 'Esperanto' },
  { code: 'et', name: 'Estonian' },
  { code: 'fi', name: 'Finnish' },
  { code: 'fr', name: 'French' },
  { code: 'fy', name: 'Frisian' },
  { code: 'gl', name: 'Galician' },
  { code: 'ka', name: 'Georgian' },
  { code: 'de', name: 'German' },
  { code: 'el', name: 'Greek' },
  { code: 'gu', name: 'Gujarati' },
  { code: 'ht', name: 'Haitian Creole' },
  { code: 'ha', name: 'Hausa' },
  { code: 'haw', name: 'Hawaiian' },
  { code: 'iw', name: 'Hebrew' },
  { code: 'hi', name: 'Hindi' },
  { code: 'hmn', name: 'Hmong' },
  { code: 'hu', name: 'Hungarian' },
  { code: 'is', name: 'Icelandic' },
  { code: 'ig', name: 'Igbo' },
  { code: 'id', name: 'Indonesian' },
  { code: 'ga', name: 'Irish' },
  { code: 'it', name: 'Italian' },
  { code: 'ja', name: 'Japanese' },
  { code: 'jw', name: 'Javanese' },
  { code: 'kn', name: 'Kannada' },
  { code: 'kk', name: 'Kazakh' },
  { code: 'km', name: 'Khmer' },
  { code: 'ko', name: 'Korean' },
  { code: 'ku', name: 'Kurdish' },
  { code: 'ky', name: 'Kyrgyz' },
  { code: 'lo', name: 'Lao' },
  { code: 'la', name: 'Latin' },
  { code: 'lv', name: 'Latvian' },
  { code: 'lt', name: 'Lithuanian' },
  { code: 'lb', name: 'Luxembourgish' },
  { code: 'mk', name: 'Macedonian' },
  { code: 'mg', name: 'Malagasy' },
  { code: 'ms', name: 'Malay' },
  { code: 'ml', name: 'Malayalam' },
  { code: 'mt', name: 'Maltese' },
  { code: 'mi', name: 'Maori' },
  { code: 'mr', name: 'Marathi' },
  { code: 'mn', name: 'Mongolian' },
  { code: 'my', name: 'Myanmar (Burmese)' },
  { code: 'ne', name: 'Nepali' },
  { code: 'no', name: 'Norwegian' },
  { code: 'ny', name: 'Nyanja (Chichewa)' },
  { code: 'ps', name: 'Pashto' },
  { code: 'fa', name: 'Persian' },
  { code: 'pl', name: 'Polish' },
  { code: 'pt', name: 'Portuguese' },
  { code: 'pa', name: 'Punjabi' },
  { code: 'ro', name: 'Romanian' },
  { code: 'ru', name: 'Russian' },
  { code: 'sm', name: 'Samoan' },
  { code: 'gd', name: 'Scots Gaelic' },
  { code: 'sr', name: 'Serbian' },
  { code: 'st', name: 'Sesotho' },
  { code: 'sn', name: 'Shona' },
  { code: 'sd', name: 'Sindhi' },
  { code: 'si', name: 'Sinhala' },
  { code: 'sk', name: 'Slovak' },
  { code: 'sl', name: 'Slovenian' },
  { code: 'so', name: 'Somali' },
  { code: 'es', name: 'Spanish' },
  { code: 'su', name: 'Sundanese' },
  { code: 'sw', name: 'Swahili' },
  { code: 'sv', name: 'Swedish' },
  { code: 'tl', name: 'Tagalog (Filipino)' },
  { code: 'tg', name: 'Tajik' },
  { code: 'ta', name: 'Tamil' },
  { code: 'te', name: 'Telugu' },
  { code: 'th', name: 'Thai' },
  { code: 'tr', name: 'Turkish' },
  { code: 'uk', name: 'Ukrainian' },
  { code: 'ur', name: 'Urdu' },
  { code: 'uz', name: 'Uzbek' },
  { code: 'vi', name: 'Vietnamese' },
  { code: 'cy', name: 'Welsh' },
  { code: 'xh', name: 'Xhosa' },
  { code: 'yi', name: 'Yiddish' },
  { code: 'yo', name: 'Yoruba' },
  { code: 'zu', name: 'Zulu' },
];

export const SUPPORTED_LANGUAGES: Array<{ code: string; name: string }> = [
  { code: 'ru', name: 'Russian' },
  { code: 'es', name: 'Spanish' },
  { code: 'fr', name: 'French' },
  { code: 'de', name: 'German' },
  { code: 'it', name: 'Italian' },
  { code: 'pt', name: 'Portuguese' },
  { code: 'ja', name: 'Japanese' },
  { code: 'zh', name: 'Chinese' },
  { code: 'ko', name: 'Korean' },
  { code: 'ar', name: 'Arabic' },
  { code: 'uk', name: 'Ukrainian' },
  { code: 'pl', name: 'Polish' },
];

export const TARGET_LANGUAGES: Array<{ code: string; name: string }> = [
  { code: 'ru', name: 'Русский' },
  { code: 'en', name: 'English' },
  { code: 'uk', name: 'Українська' },
  { code: 'de', name: 'Deutsch' },
  { code: 'fr', name: 'Français' },
  { code: 'es', name: 'Español' },
  { code: 'it', name: 'Italiano' },
  { code: 'pt', name: 'Português' },
  { code: 'pl', name: 'Polski' },
  { code: 'nl', name: 'Nederlands' },
  { code: 'sv', name: 'Svenska' },
  { code: 'tr', name: 'Türkçe' },
  { code: 'zh-CN', name: '中文 (简体)' },
  { code: 'zh-TW', name: '中文 (繁體)' },
  { code: 'ja', name: '日本語' },
  { code: 'ko', name: '한국어' },
  { code: 'ar', name: 'العربية' },
];

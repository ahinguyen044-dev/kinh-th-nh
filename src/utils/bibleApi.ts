import { BOOK_BY_NR } from '../data/books';
import { SEED_VERSES } from '../data/seedVerses';
import { SEED_VERSES_EDE } from '../data/seedVersesEde';
import type {
  BibleTranslation,
  ParsedReference,
  ResolvedPassage,
  VerseItem,
} from '../types/bible';
import {
  filterVersesByRanges,
  getTranslationLabel,
  normalizeScriptureText,
  parseBibleReference,
  parseEdeChapterHtml,
} from './bibleParser';

const VI_CACHE_PREFIX = 'lhs_chapter_v1_';
const EDE_CACHE_PREFIX = 'lhs_chapter_ede_v1_';
const memoryViCache = new Map<string, VerseItem[]>();
const memoryEdeCache = new Map<string, VerseItem[]>();

function getChapterCacheKey(bookNr: number, chapter: number): string {
  return `${bookNr}:${chapter}`;
}

function readLocalChapter(
  bookNr: number,
  chapter: number,
  lang: 'vi' | 'ede'
): VerseItem[] | null {
  const key = getChapterCacheKey(bookNr, chapter);
  const mem = lang === 'ede' ? memoryEdeCache : memoryViCache;
  if (mem.has(key)) {
    return mem.get(key)!;
  }
  if (typeof window === 'undefined') return null;
  const prefix = lang === 'ede' ? EDE_CACHE_PREFIX : VI_CACHE_PREFIX;
  try {
    const raw = window.localStorage.getItem(prefix + key);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as VerseItem[];
    if (Array.isArray(parsed) && parsed.length > 0) {
      mem.set(key, parsed);
      return parsed;
    }
  } catch {
    return null;
  }
  return null;
}

function saveLocalChapter(
  bookNr: number,
  chapter: number,
  verses: VerseItem[],
  lang: 'vi' | 'ede'
): void {
  const key = getChapterCacheKey(bookNr, chapter);
  const mem = lang === 'ede' ? memoryEdeCache : memoryViCache;
  mem.set(key, verses);
  if (typeof window === 'undefined') return;
  const prefix = lang === 'ede' ? EDE_CACHE_PREFIX : VI_CACHE_PREFIX;
  try {
    window.localStorage.setItem(prefix + key, JSON.stringify(verses));
  } catch {
    // Ignore storage quota errors gracefully
  }
}

function getSeedVerses(
  bookNr: number,
  chapter: number,
  ranges: ParsedReference['ranges'],
  lang: 'vi' | 'ede'
): VerseItem[] | null {
  if (ranges.length === 0) return null;
  const key = getChapterCacheKey(bookNr, chapter);
  const sourceMap = lang === 'ede' ? SEED_VERSES_EDE[key] : SEED_VERSES[key];
  if (!sourceMap) return null;

  const collected: VerseItem[] = [];
  for (const range of ranges) {
    for (let v = range.start; v <= range.end; v += 1) {
      const text = sourceMap[v];
      if (!text) return null;
      collected.push({ chapter, verse: v, text });
    }
  }
  return collected.length > 0 ? collected : null;
}

interface GetBibleVerseJson {
  chapter: number;
  verse: number;
  text: string;
}

interface GetBibleChapterJson {
  verses: GetBibleVerseJson[];
}

export async function fetchSingleLangChapter(
  bookNr: number,
  chapter: number,
  lang: 'vi' | 'ede'
): Promise<{ verses: VerseItem[]; source: 'cache' | 'api' }> {
  const cached = readLocalChapter(bookNr, chapter, lang);
  if (cached) {
    return { verses: cached, source: 'cache' };
  }

  if (lang === 'ede') {
    const book = BOOK_BY_NR[bookNr];
    if (!book) {
      throw new Error('Không tìm thấy sách Kinh Thánh này.');
    }
    const response = await fetch(
      `https://kinhthanh.httlvn.org/doc-kinh-thanh/${book.httlvnSlug}/${chapter}?v=RRB`,
      { method: 'GET' }
    );
    if (!response.ok) {
      throw new Error(
        'Không thể tải bản Kinh Thánh tiếng Ê-đê lúc này. Vui lòng kiểm tra kết nối mạng.'
      );
    }
    const html = await response.text();
    const verses = parseEdeChapterHtml(html, chapter);
    if (verses.length === 0) {
      throw new Error('Không tìm thấy nội dung tiếng Ê-đê cho chương này.');
    }
    saveLocalChapter(bookNr, chapter, verses, 'ede');
    return { verses, source: 'api' };
  }

  const response = await fetch(
    `https://api.getbible.net/v2/vietnamese/${bookNr}/${chapter}.json`,
    { method: 'GET' }
  );
  if (!response.ok) {
    throw new Error(
      'Không thể tải đoạn Kinh Thánh này. Vui lòng kiểm tra kết nối mạng.'
    );
  }
  const data = (await response.json()) as GetBibleChapterJson;
  if (!Array.isArray(data.verses) || data.verses.length === 0) {
    throw new Error('Không tìm thấy dữ liệu câu Kinh Thánh cho chương này.');
  }

  const verses: VerseItem[] = data.verses.map((v) => ({
    chapter: v.chapter,
    verse: v.verse,
    text: normalizeScriptureText(v.text),
  }));

  saveLocalChapter(bookNr, chapter, verses, 'vi');
  return { verses, source: 'api' };
}

function mergeBilingualVerses(viVerses: VerseItem[], edeVerses: VerseItem[]): VerseItem[] {
  const edeMap = new Map(edeVerses.map((v) => [v.verse, v.text]));
  return viVerses.map((v) => ({
    chapter: v.chapter,
    verse: v.verse,
    text: v.text,
    secondaryText: edeMap.get(v.verse),
  }));
}

export async function fetchChapter(
  bookNr: number,
  chapter: number,
  translation: BibleTranslation = 'vi'
): Promise<{ verses: VerseItem[]; source: 'cache' | 'api' }> {
  if (translation === 'bilingual') {
    const [viRes, edeRes] = await Promise.all([
      fetchSingleLangChapter(bookNr, chapter, 'vi'),
      fetchSingleLangChapter(bookNr, chapter, 'ede'),
    ]);
    return {
      verses: mergeBilingualVerses(viRes.verses, edeRes.verses),
      source: viRes.source === 'api' || edeRes.source === 'api' ? 'api' : 'cache',
    };
  }
  return fetchSingleLangChapter(bookNr, chapter, translation);
}

async function resolveSingleLangPassage(
  ref: ParsedReference,
  lang: 'vi' | 'ede'
): Promise<{ verses: VerseItem[]; source: 'cache' | 'api' | 'seed' }> {
  const cached = readLocalChapter(ref.bookNr, ref.chapter, lang);
  if (cached) {
    const filtered = filterVersesByRanges(cached, ref.ranges);
    if (filtered.length > 0) {
      return { verses: filtered, source: 'cache' };
    }
  }

  if (!ref.isWholeChapter) {
    const seeded = getSeedVerses(ref.bookNr, ref.chapter, ref.ranges, lang);
    if (seeded) {
      return { verses: seeded, source: 'seed' };
    }
  }

  const { verses, source } = await fetchSingleLangChapter(ref.bookNr, ref.chapter, lang);
  const filtered = filterVersesByRanges(verses, ref.ranges);
  if (filtered.length === 0) {
    throw new Error(`Không tìm thấy câu được chỉ định trong ${ref.canonicalLabel}.`);
  }
  return { verses: filtered, source };
}

/**
 * Resolve a ParsedReference in Vietnamese (1926), Ê-đê (2015), or Bilingual mode.
 */
export async function resolvePassage(
  ref: ParsedReference,
  translation: BibleTranslation = 'vi'
): Promise<ResolvedPassage> {
  if (translation === 'bilingual') {
    const [viRes, edeRes] = await Promise.all([
      resolveSingleLangPassage(ref, 'vi'),
      resolveSingleLangPassage(ref, 'ede'),
    ]);
    return {
      reference: ref,
      verses: mergeBilingualVerses(viRes.verses, edeRes.verses),
      source:
        viRes.source === 'api' || edeRes.source === 'api'
          ? 'api'
          : viRes.source === 'cache' && edeRes.source === 'cache'
            ? 'cache'
            : 'seed',
      translation: 'bilingual',
      translationLabel: getTranslationLabel('bilingual'),
    };
  }

  const result = await resolveSingleLangPassage(ref, translation);
  return {
    reference: ref,
    verses: result.verses,
    source: result.source,
    translation,
    translationLabel: getTranslationLabel(translation),
  };
}

/**
 * Synchronous instant preview helper (from cache or offline seed) for tooltips & verse index.
 */
export function getCachedVersePreview(
  refOrText: ParsedReference | string,
  translation: BibleTranslation = 'vi'
): string | null {
  const ref = typeof refOrText === 'string' ? parseBibleReference(refOrText) : refOrText;
  if (!ref) return null;

  const lang: 'vi' | 'ede' = translation === 'ede' ? 'ede' : 'vi';
  const cached = readLocalChapter(ref.bookNr, ref.chapter, lang);
  if (cached) {
    const filtered = filterVersesByRanges(cached, ref.ranges);
    if (filtered.length > 0) return filtered[0].text;
  }

  const key = getChapterCacheKey(ref.bookNr, ref.chapter);
  const seedMap = lang === 'ede' ? SEED_VERSES_EDE[key] : SEED_VERSES[key];
  if (!seedMap) return null;

  const firstVerseNum = ref.ranges[0]?.start ?? 1;
  return seedMap[firstVerseNum] ?? null;
}

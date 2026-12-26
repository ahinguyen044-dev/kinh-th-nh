import { BIBLE_BOOKS, BOOK_BY_NR } from '../data/books';
import type {
  BibleBook,
  BibleTranslation,
  ParsedReference,
  VerseItem,
  VerseRange,
} from '../types/bible';

export function getTranslationLabel(translation: BibleTranslation): string {
  switch (translation) {
    case 'ede':
      return 'Klei Aê Diê Blŭ 2015';
    case 'bilingual':
      return 'Việt 1926 · Ê-đê 2015';
    default:
      return 'Bản Truyền Thống 1926';
  }
}

/**
 * Strip Vietnamese and Ê-đê diacritics and normalize spaces, hyphens, Eth (Ð/ð),
 * barred b (ƀ/Ƀ), caron c (č/Č), and dashes for reliable lookup.
 */
export function normalizeForMatch(input: string): string {
  return input
    .replace(/\u00D0/g, 'D')
    .replace(/\u00F0/g, 'd')
    .replace(/Đ/g, 'D')
    .replace(/đ/g, 'd')
    .replace(/Ƀ/g, 'B')
    .replace(/ƀ/g, 'b')
    .replace(/['’ʼ]/g, '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[\u2013\u2014\u2212]/g, '-')
    .replace(/[-_./]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

/**
 * Normalize Vietnamese scripture text returned by the 1934 API:
 * - Convert Ð (U+00D0) -> Đ (U+0110) and ð (U+00F0) -> đ (U+0111)
 * - Clean stray spaces before punctuation marks (",", ".", ";", ":")
 * - Collapse duplicate whitespace
 */
export function normalizeScriptureText(raw: string): string {
  return raw
    .replace(/\u00D0/g, '\u0110')
    .replace(/\u00F0/g, '\u0111')
    .replace(/\s+([,.;:!?])/g, '$1')
    .replace(/([,.;:!?])(?=[\p{L}\p{N}])/gu, '$1 ')
    .replace(/\s+/g, ' ')
    .trim();
}

interface AliasEntry {
  normalizedAlias: string;
  book: BibleBook;
}

const BOOK_ALIASES: AliasEntry[] = (() => {
  const entries: AliasEntry[] = [];
  const seen = new Set<string>();

  const pushAlias = (raw: string, book: BibleBook) => {
    const norm = normalizeForMatch(raw);
    if (!norm) return;
    const key = `${book.nr}:${norm}`;
    if (seen.has(key)) return;
    seen.add(key);
    entries.push({ normalizedAlias: norm, book });
  };

  for (const book of BIBLE_BOOKS) {
    pushAlias(book.name, book);
    pushAlias(book.edeName, book);
    pushAlias(book.shortName, book);
    for (const alias of book.aliases) {
      pushAlias(alias, book);
    }
    // Automatically add Roman <-> Arabic numeral variants for numbered books
    const addNumeralVariants = (raw: string) => {
      const normName = normalizeForMatch(raw);
      if (normName.startsWith('i ')) {
        pushAlias('1 ' + normName.slice(2), book);
        pushAlias('1' + normName.slice(2).replace(/\s+/g, ''), book);
      } else if (normName.startsWith('ii ')) {
        pushAlias('2 ' + normName.slice(3), book);
        pushAlias('2' + normName.slice(3).replace(/\s+/g, ''), book);
      } else if (normName.startsWith('iii ')) {
        pushAlias('3 ' + normName.slice(4), book);
        pushAlias('3' + normName.slice(4).replace(/\s+/g, ''), book);
      }
    };
    addNumeralVariants(book.name);
    addNumeralVariants(book.edeName);
  }

  // Sort longest first so "i co rinh to" beats "co", "i giang" beats "giang"
  return entries.sort((a, b) => b.normalizedAlias.length - a.normalizedAlias.length);
})();

const ALIAS_MAP = new Map<string, BibleBook>();
for (const entry of BOOK_ALIASES) {
  if (!ALIAS_MAP.has(entry.normalizedAlias)) {
    ALIAS_MAP.set(entry.normalizedAlias, entry.book);
  }
}

export function findBookByQuery(query: string): BibleBook | null {
  const norm = normalizeForMatch(query);
  if (!norm) return null;
  if (ALIAS_MAP.has(norm)) {
    return ALIAS_MAP.get(norm)!;
  }
  // Handle compact numeral prefixes like "1co", "2ti", "1giang"
  const compact = norm.replace(/^([123])([a-z])/, '$1 $2');
  if (ALIAS_MAP.has(compact)) {
    return ALIAS_MAP.get(compact)!;
  }
  // Handle Roman prefix conversion like "i giang" / "ii ti mo the"
  const romanNorm = norm
    .replace(/^iii\b/, '3')
    .replace(/^ii\b/, '2')
    .replace(/^i\b/, '1');
  if (ALIAS_MAP.has(romanNorm)) {
    return ALIAS_MAP.get(romanNorm)!;
  }
  return null;
}

export function parseVerseRanges(versePart: string): VerseRange[] {
  const cleaned = versePart
    .replace(/[\u2013\u2014\u2212]/g, '-')
    .replace(/\s+/g, '');
  if (!cleaned) return [];

  const tokens = cleaned.split(',').filter(Boolean);
  const ranges: VerseRange[] = [];

  for (const token of tokens) {
    const match = token.match(/^(\d+)[a-c]?(?:-(\d+)[a-c]?)?$/i);
    if (!match) continue;
    const start = Number.parseInt(match[1], 10);
    const end = match[2] ? Number.parseInt(match[2], 10) : start;
    if (!Number.isFinite(start) || start <= 0) continue;
    const normalizedEnd = Number.isFinite(end) && end >= start ? end : start;
    ranges.push({ start, end: normalizedEnd });
  }

  return ranges;
}

export function formatVerseRanges(ranges: VerseRange[]): string {
  return ranges
    .map((r) => (r.start === r.end ? `${r.start}` : `${r.start}-${r.end}`))
    .join(', ');
}

export function formatReferenceLabel(
  bookName: string,
  chapter: number,
  ranges: VerseRange[]
): string {
  if (ranges.length === 0) {
    return `${bookName} ${chapter}`;
  }
  return `${bookName} ${chapter}:${formatVerseRanges(ranges)}`;
}

/**
 * Parse a standalone Bible reference string such as:
 * - "Giăng 3:16"
 * - "I Cô-rinh-tô 13:4-8"
 * - "1Co 13:4-7, 13"
 * - "Thi-thiên 23"
 * - "Rô-ma 8:28-39"
 * - "Giu-đe 24" (single-chapter book convenience)
 */
export function parseBibleReference(input: string): ParsedReference | null {
  const trimmed = input
    .trim()
    .replace(/[\u2013\u2014\u2212]/g, '-')
    .replace(/\s+/g, ' ');
  if (!trimmed) return null;

  // Match book prefix (including combining diacritical marks \p{M} and apostrophes like H'Rut)
  // + chapter + optional :verses (or .verses)
  const match = trimmed.match(
    /^([123IVXivx]{0,3}\s*[\p{L}][\p{L}\p{M}\s'’ʼ-]*?)\s+(\d+)(?:\s*[:.]\s*(\d+[a-c]?(?:\s*-\s*\d+[a-c]?)?(?:\s*,\s*\d+[a-c]?(?:\s*-\s*\d+[a-c]?)?)*))?$/iu
  );
  if (!match) return null;

  const [, rawBook, rawChapter, rawVerses] = match;
  const book = findBookByQuery(rawBook);
  if (!book) return null;

  let chapter = Number.parseInt(rawChapter, 10);
  let ranges = rawVerses ? parseVerseRanges(rawVerses) : [];

  if (!Number.isFinite(chapter) || chapter <= 0) return null;

  // Convenience for 1-chapter books (e.g., "Giu-đe 24" -> chapter 1, verse 24)
  if (book.chapters === 1 && !rawVerses && chapter > 1) {
    ranges = [{ start: chapter, end: chapter }];
    chapter = 1;
  }

  if (chapter > book.chapters) return null;

  const isWholeChapter = ranges.length === 0;
  return {
    bookNr: book.nr,
    bookName: book.name,
    edeBookName: book.edeName,
    chapter,
    ranges,
    isWholeChapter,
    canonicalLabel: formatReferenceLabel(book.name, chapter, ranges),
    edeCanonicalLabel: formatReferenceLabel(book.edeName, chapter, ranges),
  };
}

export interface DetectedReferenceSpan {
  start: number;
  end: number;
  raw: string;
  parsed: ParsedReference;
}

function buildBookPatternSource(): string {
  // Build a flexible pattern from actual Vietnamese & common aliases (excluding tiny 2-char
  // ambiguous abbreviations like "co", "ga", "es", "ad", "am", "ge", "gn", "gs", "lc", "mc"
  // inside free-form prose so normal Vietnamese words are never falsely flagged as Bible links).
  const proseSafeSet = new Set<string>();
  const skipShort = new Set([
    'co', 'ga', 'es', 'ad', 'am', 'ge', 'gn', 'gs', 'gc', 'gd', 'gl',
    'dn', 'dt', 'ds', 'ep', 'ex', 'gi', 'it', 'jn', 'kt', 'lv', 'mc',
    'mk', 'mt', 'nc', 'os', 'ph', 'pl', 'pr', 'ps', 'pt', 'rm', 'rt',
    'st', 'td', 'tt', 'tv', 'xh', 'lc', 'cv', 'kh', 'he', 'ct', 'cn',
    'ma', 'ti', 'da', 'ha', 'na', 'sa', 'la', 'ba', 'ca',
  ]);

  const candidates = new Set<string>();

  for (const book of BIBLE_BOOKS) {
    candidates.add(book.name);
    candidates.add(book.edeName);
    candidates.add(book.shortName);
    // Add unhyphenated name forms
    candidates.add(book.name.replace(/-/g, ' '));
    candidates.add(book.edeName.replace(/-/g, ' '));
    // Add unprefixed Ê-đê forms (e.g., "Y-Yôhan" -> "Yôhan", "I Y-Yôhan" -> "I Yôhan")
    const strippedEde = book.edeName.replace(/^(I{1,3}\s+)?Y-/i, '$1');
    if (strippedEde !== book.edeName && strippedEde.length >= 4) {
      candidates.add(strippedEde);
    }
    // Add numeral variants for books starting with I/II/III
    for (const label of [book.name, book.edeName]) {
      if (/^I{1,3}\s+/.test(label)) {
        const rest = label.replace(/^I{1,3}\s+/, '');
        const num = label.startsWith('III ') ? '3' : label.startsWith('II ') ? '2' : '1';
        candidates.add(`${num} ${rest}`);
        candidates.add(`${num} ${rest.replace(/-/g, ' ')}`);
      }
    }
    // Add traditional getBible / Catholic-adjacent variants commonly pasted by pastors
    if (book.nr === 2) candidates.add('Xuất Hành Ký');
    if (book.nr === 4) candidates.add('Số Đếm Ký');
    if (book.nr === 7) candidates.add('Các Thủ Lãnh');
    if (book.nr === 25) candidates.add('Ai Ca');
    if (book.nr === 28) candidates.add('Hô-sêa');
    if (book.nr === 37) candidates.add('A-gê');
    if (book.nr === 44) candidates.add('Công-vụ');
    if (book.nr === 60) {
      candidates.add('I Phi-rơ');
      candidates.add('1 Phi-rơ');
    }
    if (book.nr === 61) {
      candidates.add('II Phi-rơ');
      candidates.add('2 Phi-rơ');
    }
    // Include safe explicit >= 3-char abbreviations
    for (const alias of book.aliases) {
      const norm = normalizeForMatch(alias);
      if (norm.length >= 3 && !skipShort.has(norm)) {
        candidates.add(alias);
      }
    }
  }

  // Filter out 2-letter lowercase prose words
  for (const cand of candidates) {
    const clean = cand.trim();
    const norm = normalizeForMatch(clean);
    if (!norm) continue;
    if (norm.length <= 2 && skipShort.has(norm)) continue;
    proseSafeSet.add(clean);
  }

  // Sort longest first so multi-word and numbered names match first
  const sorted = Array.from(proseSafeSet).sort((a, b) => b.length - a.length);

  return sorted
    .map((phrase) => {
      const escaped = phrase.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      // Allow hyphen or space interchangeably
      return escaped.replace(/[-\s]+/g, '[-\\s]+');
    })
    .join('|');
}

const BOOK_REGEX_SOURCE = buildBookPatternSource();

/**
 * Scan any Vietnamese sermon manuscript and extract clickable Bible reference spans.
 * Requires a chapter:verse delimiter (e.g. "Giăng 3:16", "Thi-thiên 23:1-6", "Rô-ma 8:28, 31-32")
 * so prose like "2 phần" or "I. Tình yêu" is never falsely highlighted.
 */
export function extractBibleReferences(text: string): DetectedReferenceSpan[] {
  if (!text) return [];
  const pattern = new RegExp(
    `(?<![\\p{L}\\p{M}\\p{N}])(${BOOK_REGEX_SOURCE})\\s+(\\d{1,3})\\s*[:.]\\s*(\\d{1,3}[a-c]?(?:\\s*[-\\u2013\\u2014]\\s*\\d{1,3}[a-c]?)?(?:\\s*,\\s*\\d{1,3}[a-c]?(?:\\s*[-\\u2013\\u2014]\\s*\\d{1,3}[a-c]?)?)*)(?![\\p{L}\\p{M}\\p{N}])`,
    'giu'
  );

  const results: DetectedReferenceSpan[] = [];
  let match: RegExpExecArray | null;

  while ((match = pattern.exec(text)) !== null) {
    const raw = match[0];
    const parsed = parseBibleReference(raw);
    if (!parsed) continue;

    const start = match.index;
    const end = start + raw.length;
    results.push({ start, end, raw, parsed });
  }

  return results;
}

export type TextSegment =
  | { type: 'text'; value: string }
  | { type: 'ref'; value: string; parsed: ParsedReference };

export function splitTextIntoSegments(text: string): TextSegment[] {
  const spans = extractBibleReferences(text);
  if (spans.length === 0) {
    return [{ type: 'text', value: text }];
  }

  const segments: TextSegment[] = [];
  let cursor = 0;

  for (const span of spans) {
    if (span.start > cursor) {
      segments.push({ type: 'text', value: text.slice(cursor, span.start) });
    }
    segments.push({ type: 'ref', value: span.raw, parsed: span.parsed });
    cursor = span.end;
  }

  if (cursor < text.length) {
    segments.push({ type: 'text', value: text.slice(cursor) });
  }

  return segments;
}

export function extractUniqueReferencesFromSermon(content: string): ParsedReference[] {
  const spans = extractBibleReferences(content);
  const seen = new Set<string>();
  const unique: ParsedReference[] = [];
  for (const span of spans) {
    const key = span.parsed.canonicalLabel;
    if (seen.has(key)) continue;
    seen.add(key);
    unique.push(span.parsed);
  }
  return unique;
}

export function filterVersesByRanges(
  chapterVerses: VerseItem[],
  ranges: VerseRange[]
): VerseItem[] {
  if (ranges.length === 0) return chapterVerses;
  return chapterVerses.filter((v) =>
    ranges.some((r) => v.verse >= r.start && v.verse <= r.end)
  );
}

/**
 * Split a passage into presentation slides based on versesPerSlide.
 * versesPerSlide === 0 keeps all verses together on a single slide.
 */
export function chunkVersesIntoSlides(
  verses: VerseItem[],
  versesPerSlide: 0 | 1 | 2 | 3
): VerseItem[][] {
  if (verses.length === 0) return [];
  if (versesPerSlide === 0 || verses.length <= versesPerSlide) {
    return [verses];
  }
  const slides: VerseItem[][] = [];
  for (let i = 0; i < verses.length; i += versesPerSlide) {
    slides.push(verses.slice(i, i + versesPerSlide));
  }
  return slides;
}

export function getBookByNumber(bookNr: number): BibleBook | undefined {
  return BOOK_BY_NR[bookNr];
}

function decodeHtmlEntities(input: string): string {
  return input
    .replace(/&#x([0-9a-fA-F]+);/g, (_, hex) =>
      String.fromCharCode(Number.parseInt(hex, 16))
    )
    .replace(/&#(\d+);/g, (_, dec) =>
      String.fromCharCode(Number.parseInt(dec, 10))
    )
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&nbsp;/g, ' ')
    .replace(/&emsp;/g, ' ')
    .replace(/&ldquo;/g, '“')
    .replace(/&rdquo;/g, '”')
    .replace(/&lsquo;/g, '‘')
    .replace(/&rsquo;/g, '’')
    .replace(/&ndash;/g, '–')
    .replace(/&mdash;/g, '—')
    .replace(/&hellip;/g, '…');
}

/**
 * Parse chapter HTML from kinhthanh.httlvn.org/doc-kinh-thanh/{slug}/{chapter}?v=RRB
 * into clean normalized VerseItem entries.
 */
export function parseEdeChapterHtml(html: string, chapter: number): VerseItem[] {
  if (!html) return [];
  const versePattern = /<span class="verse [^"]*_(\d+)">([\s\S]*?)<\/span>/g;
  const map = new Map<number, string>();

  for (const match of html.matchAll(versePattern)) {
    const verseNum = Number.parseInt(match[1], 10);
    if (!Number.isFinite(verseNum) || verseNum <= 0) continue;
    const withoutSup = match[2].replace(/<sup[^>]*>[\s\S]*?<\/sup>/gi, ' ');
    const withoutTags = withoutSup.replace(/<[^>]+>/g, ' ');
    const cleanText = decodeHtmlEntities(withoutTags)
      .replace(/\s+/g, ' ')
      .replace(/\s+([,.;:!?])/g, '$1')
      .trim();
    if (!cleanText) continue;
    map.set(verseNum, cleanText);
  }

  return Array.from(map.entries())
    .sort((a, b) => a[0] - b[0])
    .map(([verse, text]) => ({ chapter, verse, text }));
}

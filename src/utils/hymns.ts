import type {
  BackdropId,
  Hymn,
  HymnCategory,
  HymnLanguage,
  HymnSection,
  Sermon,
  SermonSlide,
} from '../types/bible';
import { getBackdropById } from '../data/backdrops';
import { extractBibleReferences } from './bibleParser';

export const HYMN_CATEGORY_LABELS: Record<HymnCategory, string> = {
  worship: 'Thờ phượng',
  praise: 'Ngợi khen',
  grace: 'Ân điển & Bình an',
  holiday: 'Lễ Giáng Sinh & Phục Sinh',
  thanksgiving: 'Cảm tạ',
};

export const HYMN_LANGUAGE_LABELS: Record<HymnLanguage, string> = {
  vi: 'Tiếng Việt',
  ede: 'Tiếng Ê-đê',
};

export function normalizeSearchText(input: string): string {
  return input
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/ƀ/g, 'b')
    .replace(/č/g, 'c')
    .replace(/ñ/g, 'n')
    .trim();
}

export function filterHymns(
  hymns: Hymn[],
  query: string,
  language: 'all' | HymnLanguage,
  category: 'all' | HymnCategory
): Hymn[] {
  const q = normalizeSearchText(query);
  return hymns.filter((h) => {
    if (language !== 'all' && h.language !== language) return false;
    if (category !== 'all' && h.category !== category) return false;
    if (!q) return true;

    const hay = normalizeSearchText(
      [
        h.number ?? '',
        h.title,
        h.subtitle ?? '',
        h.author ?? '',
        h.scriptureRef ?? '',
        ...h.sections.flatMap((s) => [s.label, ...s.lines]),
      ].join(' ')
    );
    return hay.includes(q);
  });
}

function defaultBackdropForCategory(category: HymnCategory): BackdropId {
  switch (category) {
    case 'holiday':
      return 'christmas-star';
    case 'worship':
      return 'worship-light';
    case 'praise':
      return 'dawn-mountain';
    case 'thanksgiving':
      return 'autumn-forest';
    case 'grace':
    default:
      return 'peaceful-lake';
  }
}

/**
 * Converts a Hymn into a full-screen SermonSlide deck so it reuses
 * DeckPresenter (including direct inline editing, per-selection formatting,
 * themed backgrounds, keyboard navigation, and Bible link projection).
 */
export function hymnToSermonDeck(hymn: Hymn): Sermon {
  const backdropId = hymn.defaultBackdropId ?? defaultBackdropForCategory(hymn.category);
  const backdrop = getBackdropById(backdropId);
  const baseStyle = {
    backgroundUrl: backdrop.imageUrl,
    backgroundScrim: backdrop.isLight ? 0 : 42,
    textAlign: 'center' as const,
    verticalAlign: 'middle' as const,
    contentWidth: 'wide' as const,
    titleSizePx: 54,
    bodySizePx: 36,
    lineHeight: 1.55,
    fontFamily: 'lora',
    showRefButtons: true,
  };

  const slides: SermonSlide[] = [];

  // Title slide
  const titleBody: string[] = [];
  if (hymn.subtitle) titleBody.push(hymn.subtitle);
  const metaParts: string[] = [
    hymn.language === 'ede' ? 'Thánh Ca Ê-đê' : 'Thánh Ca Tin Lành Việt Nam',
  ];
  if (hymn.number) metaParts.push(`Số ${hymn.number}`);
  if (hymn.author) metaParts.push(hymn.author);
  titleBody.push(metaParts.join(' · '));
  if (hymn.scriptureRef) titleBody.push(hymn.scriptureRef);

  const titleRefs = hymn.scriptureRef
    ? extractBibleReferences(hymn.scriptureRef).map((s) => s.parsed.canonicalLabel)
    : [];

  slides.push({
    index: 1,
    title: hymn.number ? `${hymn.title}` : hymn.title,
    body: titleBody,
    references: Array.from(new Set(titleRefs)),
    style: {
      ...baseStyle,
      titleSizePx: 62,
      bodySizePx: 26,
    },
  });

  // One slide per verse / chorus section
  for (const section of hymn.sections) {
    const joined = section.lines.join('\n');
    const refs = extractBibleReferences(joined).map((s) => s.parsed.canonicalLabel);
    slides.push({
      index: slides.length + 1,
      title: section.label,
      body: [...section.lines],
      references: Array.from(new Set(refs)),
      style: {
        ...baseStyle,
        titleSizePx: 30,
        titleColor: backdrop.isLight ? '#846114' : '#E3C170',
        titleUppercase: true,
        bodySizePx: 38,
      },
    });
  }

  return {
    id: `hymn-deck-${hymn.id}`,
    title: hymn.number ? `${hymn.number}. ${hymn.title}` : hymn.title,
    speaker: hymn.author ?? (hymn.language === 'ede' ? 'Thánh Ca Ê-đê' : 'Thánh Ca Việt'),
    date: '',
    mainReference: hymn.scriptureRef ?? '',
    summary: hymn.subtitle ?? '',
    content: hymn.sections
      .map((s) => `${s.label}\n${s.lines.join('\n')}`)
      .join('\n\n'),
    slides,
    updatedAt: hymn.updatedAt,
  };
}

/**
 * Splits raw pasted hymn lyrics into structured sections (verses & chorus)
 * separated by blank lines. Recognizes Vietnamese & Ê-đê section headers.
 */
export function parseRawLyricsToSections(rawText: string): HymnSection[] {
  const blocks = rawText
    .split(/\r?\n\s*\r?\n/)
    .map((b) =>
      b
        .split(/\r?\n/)
        .map((l) => l.trim())
        .filter(Boolean)
    )
    .filter((lines) => lines.length > 0);

  if (blocks.length === 0) return [];

  let verseCounter = 0;
  return blocks.map((lines, idx) => {
    const first = lines[0];
    const headerMatch = first.match(
      /^(điệp\s*khúc|đk|phần\s*điệp\s*khúc|klwm|câu\s*\d+|lời\s*\d+|\d+)[.:)]?\s*(.*)$/i
    );

    if (headerMatch) {
      const rawLabel = headerMatch[1].trim();
      const rest = headerMatch[2].trim();
      let label: string;
      if (/^(điệp|đk|phần|klwm)/i.test(rawLabel)) {
        label = 'Điệp khúc';
      } else {
        const numMatch = rawLabel.match(/\d+/);
        const num = numMatch ? Number(numMatch[0]) : ++verseCounter;
        verseCounter = Math.max(verseCounter, num);
        label = `Câu ${num}`;
      }
      const bodyLines = rest ? [rest, ...lines.slice(1)] : lines.slice(1);
      return {
        id: `sec-${idx + 1}`,
        label,
        lines: bodyLines.length > 0 ? bodyLines : [first],
      };
    }

    verseCounter++;
    return {
      id: `sec-${idx + 1}`,
      label: `Câu ${verseCounter}`,
      lines,
    };
  });
}

export function sectionsToRawLyrics(sections: HymnSection[]): string {
  return sections
    .map((s) => `${s.label}:\n${s.lines.join('\n')}`)
    .join('\n\n');
}

/**
 * Parses a batch of hymns from either:
 * 1) JSON array (or single JSON hymn object), or
 * 2) Plain text where songs are separated by lines containing `---` or `===`.
 *    Each song starts with `Title` or `Number | Title` (optional `| Subtitle`),
 *    followed by verses separated by blank lines.
 */
export function parseBulkHymns(
  rawText: string,
  defaultLanguage: HymnLanguage = 'ede',
  defaultCategory: HymnCategory = 'worship'
): Hymn[] {
  const trimmed = rawText.trim();
  if (!trimmed) return [];

  const now = Date.now();

  // Mode 1: JSON import
  if (trimmed.startsWith('[') || trimmed.startsWith('{')) {
    try {
      const parsed = JSON.parse(trimmed) as unknown;
      const list = Array.isArray(parsed) ? parsed : [parsed];
      const out: Hymn[] = [];
      for (let i = 0; i < list.length; i++) {
        const item = list[i] as Record<string, unknown>;
        if (!item || typeof item !== 'object') continue;
        const title = typeof item.title === 'string' ? item.title.trim() : '';
        if (!title) continue;

        let sections: HymnSection[] = [];
        if (Array.isArray(item.sections)) {
          sections = item.sections
            .map((s, sIdx) => {
              const sec = s as Record<string, unknown>;
              const label =
                typeof sec?.label === 'string' && sec.label.trim()
                  ? sec.label.trim()
                  : `Câu ${sIdx + 1}`;
              const lines = Array.isArray(sec?.lines)
                ? sec.lines
                    .map((l) => (typeof l === 'string' ? l.trim() : ''))
                    .filter(Boolean)
                : [];
              return lines.length > 0
                ? { id: `bulk-${now}-${i}-${sIdx}`, label, lines }
                : null;
            })
            .filter((s): s is HymnSection => Boolean(s));
        } else if (typeof item.lyrics === 'string') {
          sections = parseRawLyricsToSections(item.lyrics);
        }
        if (sections.length === 0) continue;

        const lang: HymnLanguage =
          item.language === 'vi' || item.language === 'ede'
            ? item.language
            : defaultLanguage;
        const validCats: HymnCategory[] = [
          'worship',
          'praise',
          'grace',
          'holiday',
          'thanksgiving',
        ];
        const cat: HymnCategory = validCats.includes(item.category as HymnCategory)
          ? (item.category as HymnCategory)
          : defaultCategory;

        out.push({
          id: `bulk-${now}-${i}-${Math.random().toString(36).slice(2, 6)}`,
          number:
            typeof item.number === 'string' && item.number.trim()
              ? item.number.trim()
              : undefined,
          title,
          subtitle:
            typeof item.subtitle === 'string' && item.subtitle.trim()
              ? item.subtitle.trim()
              : undefined,
          language: lang,
          category: cat,
          author:
            typeof item.author === 'string' && item.author.trim()
              ? item.author.trim()
              : undefined,
          scriptureRef:
            typeof item.scriptureRef === 'string' && item.scriptureRef.trim()
              ? item.scriptureRef.trim()
              : undefined,
          sections,
          updatedAt: now,
        });
      }
      return out;
    } catch {
      return [];
    }
  }

  // Mode 2: Plain text separated by --- or === lines
  const songBlocks = trimmed
    .split(/^\s*(?:---|===)+\s*$/m)
    .map((b) => b.trim())
    .filter(Boolean);

  const results: Hymn[] = [];
  songBlocks.forEach((block, idx) => {
    const lines = block.split(/\r?\n/);
    const header = lines[0]?.trim();
    if (!header) return;

    const rest = lines.slice(1).join('\n').trim();
    const sections = parseRawLyricsToSections(rest);
    if (sections.length === 0) return;

    let number: string | undefined;
    let title = header;
    let subtitle: string | undefined;

    if (header.includes('|')) {
      const parts = header.split('|').map((p) => p.trim()).filter(Boolean);
      if (parts.length >= 2) {
        number = parts[0];
        title = parts[1];
        subtitle = parts[2];
      }
    }

    results.push({
      id: `bulk-${now}-${idx}-${Math.random().toString(36).slice(2, 6)}`,
      number,
      title,
      subtitle,
      language: defaultLanguage,
      category: defaultCategory,
      sections,
      updatedAt: now,
    });
  });

  return results;
}

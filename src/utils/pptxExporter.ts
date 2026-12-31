import type { BackdropOption, Hymn, Sermon, SermonSlide } from '../types/bible';
import { getMediaBlob } from './mediaStore';
import { parseRichTextLines, richTextToPlainText } from './richText';
import {
  DEFAULT_SCRIM_PERCENT,
  isLightHexColor,
  SLIDE_FONT_OPTIONS,
} from './slideStyles';

/**
 * Pure helper: strip hash and validate a 6-digit hex color for pptxgenjs.
 */
export function hexNoHash(raw?: string | null): string | undefined {
  if (!raw) return undefined;
  const cleaned = raw.trim().replace(/^#/, '').toUpperCase();
  if (/^[0-9A-F]{6}$/.test(cleaned)) return cleaned;
  if (/^[0-9A-F]{3}$/.test(cleaned)) {
    return `${cleaned[0]}${cleaned[0]}${cleaned[1]}${cleaned[1]}${cleaned[2]}${cleaned[2]}`;
  }
  return undefined;
}

/**
 * Pure helper: extract first valid hex color from a CSS gradient string.
 */
export function extractPrimaryHexFromGradient(gradient?: string | null): string | undefined {
  if (!gradient) return undefined;
  const match = gradient.match(/#([0-9a-fA-F]{6}|[0-9a-fA-F]{3})\b/);
  return match ? hexNoHash(match[0]) : undefined;
}

/**
 * Pure helper: sanitize a title into a safe `.pptx` filename.
 */
export function sanitizeExportFilename(title: string, fallback = 'bai-giang'): string {
  const cleaned = title
    .replace(/[/\\:*?"<>|]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 80);
  const base = cleaned || fallback;
  return base.toLowerCase().endsWith('.pptx') ? base : `${base}.pptx`;
}

/**
 * Pure helper: convert any sermon (PPTX deck OR plain outline text) into
 * structured 16:9 SermonSlide items suitable for PowerPoint export.
 */
export function sermonToExportSlides(sermon: Sermon): SermonSlide[] {
  if (sermon.slides && sermon.slides.length > 0) {
    return sermon.slides.map((sl, idx) => ({ ...sl, index: idx + 1 }));
  }

  const slides: SermonSlide[] = [
    {
      index: 1,
      title: sermon.title.trim() || 'Bài giảng',
      body: [
        sermon.mainReference ? `Kinh Thánh: ${sermon.mainReference}` : '',
        [sermon.speaker, sermon.date].filter(Boolean).join(' · '),
        sermon.summary ?? '',
      ].filter(Boolean),
      references: sermon.mainReference ? [sermon.mainReference] : [],
    },
  ];

  const blocks = (sermon.content || '')
    .split(/\n{2,}/)
    .map((b) => b.trim())
    .filter(Boolean);

  let currentTitle = '';
  let currentLines: string[] = [];

  const flush = () => {
    if (!currentTitle && currentLines.length === 0) return;
    // Chunk overly long sections into readable slides (max 6 lines per slide)
    const maxLinesPerSlide = 6;
    if (currentLines.length <= maxLinesPerSlide) {
      slides.push({
        index: slides.length + 1,
        title: currentTitle || sermon.title,
        body: currentLines,
        references: [],
      });
    } else {
      for (let i = 0; i < currentLines.length; i += maxLinesPerSlide) {
        const chunk = currentLines.slice(i, i + maxLinesPerSlide);
        slides.push({
          index: slides.length + 1,
          title:
            i === 0
              ? currentTitle || sermon.title
              : `${currentTitle || sermon.title} (tiếp)`,
          body: chunk,
          references: [],
        });
      }
    }
    currentTitle = '';
    currentLines = [];
  };

  for (const block of blocks) {
    const lines = block
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
    if (lines.length === 0) continue;

    const first = lines[0];
    const isHeading =
      /^#{1,3}\s+/.test(first) ||
      /^(I|II|III|IV|V|VI|\d+)\.\s+/.test(first) ||
      (lines.length === 1 && first.length <= 72 && !/[.!?]$/.test(first));

    if (isHeading) {
      flush();
      currentTitle = first.replace(/^#{1,3}\s+/, '').trim();
      currentLines = lines.slice(1);
    } else {
      if (!currentTitle && currentLines.length >= 4) {
        flush();
      }
      currentLines.push(...lines);
    }
  }
  flush();

  return slides;
}

/**
 * Pure helper: convert a Hymn into 16:9 export slides (Title + sections).
 */
export function hymnToExportSlides(hymn: Hymn): SermonSlide[] {
  const subtitleParts = [
    hymn.number ? `Số ${hymn.number}` : '',
    hymn.subtitle ?? '',
    hymn.author ? `Sáng tác: ${hymn.author}` : '',
    hymn.scriptureRef ?? '',
  ].filter(Boolean);

  const slides: SermonSlide[] = [
    {
      index: 1,
      title: hymn.title,
      body: subtitleParts,
      references: hymn.scriptureRef ? [hymn.scriptureRef] : [],
      style: { textAlign: 'center', verticalAlign: 'middle' },
    },
  ];

  for (const section of hymn.sections) {
    slides.push({
      index: slides.length + 1,
      title: section.label,
      body: section.lines.filter((l) => l.trim().length > 0),
      references: [],
      style: { textAlign: 'center', verticalAlign: 'middle' },
    });
  }

  return slides;
}

interface PptxTextRun {
  text: string;
  options: {
    fontFace?: string;
    fontSize?: number;
    color?: string;
    bold?: boolean;
    italic?: boolean;
    underline?: { style: 'sng' };
    breakLine?: boolean;
  };
}

function mapFontFace(fontKey?: string): string {
  if (!fontKey) return 'Arial';
  const match = SLIDE_FONT_OPTIONS.find((opt) => opt.key === fontKey);
  if (!match) return 'Arial';
  const primary = match.stack.split(',')[0].replace(/['"]/g, '').trim();
  if (!primary || primary === 'system-ui') return 'Arial';
  return primary;
}

/**
 * Convert HTML/rich-text line string into pptxgenjs formatted text runs.
 */
export function richTextToPptxRuns(
  input: string,
  defaults: {
    fontFace?: string;
    fontSize?: number;
    color?: string;
    bold?: boolean;
    italic?: boolean;
    underline?: boolean;
  }
): PptxTextRun[] {
  const lines = parseRichTextLines(input || '');
  const runs: PptxTextRun[] = [];

  lines.forEach((line, lineIdx) => {
    const isLastLine = lineIdx === lines.length - 1;
    if (line.runs.length === 0) {
      if (!isLastLine) {
        runs.push({
          text: '',
          options: {
            fontFace: defaults.fontFace,
            fontSize: defaults.fontSize,
            color: hexNoHash(defaults.color) ?? '1D1D1F',
            bold: defaults.bold,
            italic: defaults.italic,
            ...(defaults.underline ? { underline: { style: 'sng' } } : {}),
            breakLine: true,
          },
        });
      }
      return;
    }

    line.runs.forEach((run, runIdx) => {
      const isLastRunInLine = runIdx === line.runs.length - 1;
      const runColor = hexNoHash(run.style.color) ?? hexNoHash(defaults.color) ?? '1D1D1F';
      const bold = run.style.bold ?? defaults.bold ?? false;
      const italic = run.style.italic ?? defaults.italic ?? false;
      const underline = run.style.underline ?? defaults.underline ?? false;
      const fontSize = run.style.fontSizePx
        ? Math.max(10, Math.min(72, Math.round(run.style.fontSizePx * 0.56)))
        : defaults.fontSize;
      const fontFace = run.style.fontFamily
        ? mapFontFace(run.style.fontFamily)
        : defaults.fontFace;

      runs.push({
        text: run.text,
        options: {
          fontFace,
          fontSize,
          color: runColor,
          bold,
          italic,
          ...(underline ? { underline: { style: 'sng' } } : {}),
          ...(isLastRunInLine && !isLastLine ? { breakLine: true } : {}),
        },
      });
    });
  });

  if (runs.length === 0) {
    runs.push({
      text: richTextToPlainText(input),
      options: {
        fontFace: defaults.fontFace,
        fontSize: defaults.fontSize,
        color: hexNoHash(defaults.color) ?? '1D1D1F',
        bold: defaults.bold,
        italic: defaults.italic,
      },
    });
  }
  return runs;
}

async function blobToDataUrl(blob: Blob): Promise<string | null> {
  return new Promise((resolve) => {
    try {
      const reader = new FileReader();
      reader.onload = () => {
        resolve(typeof reader.result === 'string' ? reader.result : null);
      };
      reader.onerror = () => resolve(null);
      reader.readAsDataURL(blob);
    } catch {
      resolve(null);
    }
  });
}

async function imageUrlToDataUrl(url: string): Promise<string | null> {
  try {
    const res = await fetch(url);
    if (!res.ok) return null;
    const blob = await res.blob();
    if (!blob.type.startsWith('image/')) return null;
    return await blobToDataUrl(blob);
  } catch {
    return null;
  }
}

async function resolveBackgroundDataUrl(
  mediaId: string | undefined,
  bgUrl: string | undefined,
  customMediaUrls?: Record<string, string>
): Promise<string | null> {
  if (mediaId) {
    const blob = await getMediaBlob(mediaId);
    if (blob) {
      const dataUrl = await blobToDataUrl(blob);
      if (dataUrl) return dataUrl;
    }
    const fallbackUrl = customMediaUrls?.[mediaId];
    if (fallbackUrl) {
      return await imageUrlToDataUrl(fallbackUrl);
    }
  }
  if (bgUrl) {
    return await imageUrlToDataUrl(bgUrl);
  }
  return null;
}

export interface ExportSermonPptxOptions {
  customMediaUrls?: Record<string, string>;
  defaultBgHex?: string;
  isDarkTheme?: boolean;
  defaultBackdropUrl?: string;
  defaultScrimPercent?: number;
}

/**
 * Generates and downloads a real 16:9 Microsoft PowerPoint (.pptx) file
 * for any Sermon (imported PPTX deck or plain text outline).
 */
export async function exportSermonToPptx(
  sermon: Sermon,
  options: ExportSermonPptxOptions = {}
): Promise<string> {
  const { default: PptxGenJS } = await import('pptxgenjs');
  const pptx = new PptxGenJS();
  pptx.layout = 'LAYOUT_16x9'; // 10 x 5.625 in
  pptx.title = sermon.title;
  pptx.author = sermon.speaker || 'Lời Hằng Sống';
  pptx.subject = sermon.mainReference || 'Bài giảng Kinh Thánh';

  const slides = sermonToExportSlides(sermon);
  const fallbackBg =
    hexNoHash(options.defaultBgHex) ?? (options.isDarkTheme ? '1C1C1E' : 'FFFFFF');

  const cachedDataUrls = new Map<string, string | null>();
  const getBgData = async (mediaId?: string, bgUrl?: string): Promise<string | null> => {
    const key = `${mediaId ?? ''}|${bgUrl ?? ''}`;
    if (key === '|') return null;
    if (cachedDataUrls.has(key)) return cachedDataUrls.get(key) ?? null;
    const dataUrl = await resolveBackgroundDataUrl(mediaId, bgUrl, options.customMediaUrls);
    cachedDataUrls.set(key, dataUrl);
    return dataUrl;
  };

  for (const slideData of slides) {
    const slide = pptx.addSlide();
    const style = slideData.style;

    const bgDataUrl = await getBgData(
      style?.backgroundMediaId,
      style?.backgroundUrl ?? (!style?.backgroundColor && !style?.backgroundGradient ? options.defaultBackdropUrl : undefined)
    );
    const solidBgHex =
      hexNoHash(style?.backgroundColor) ??
      extractPrimaryHexFromGradient(style?.backgroundGradient) ??
      fallbackBg;

    const isDarkSurface = bgDataUrl
      ? true
      : style?.backgroundGradient
        ? true
        : !isLightHexColor(`#${solidBgHex}`);

    if (bgDataUrl) {
      slide.addImage({
        data: bgDataUrl,
        x: 0,
        y: 0,
        w: 10,
        h: 5.625,
        sizing: { type: style?.backgroundFit === 'contain' ? 'contain' : 'cover', w: 10, h: 5.625 },
      });
      const scrimPct = style?.backgroundScrim ?? options.defaultScrimPercent ?? DEFAULT_SCRIM_PERCENT;
      if (scrimPct > 0) {
        slide.addShape(pptx.ShapeType.rect, {
          x: 0,
          y: 0,
          w: 10,
          h: 5.625,
          fill: { color: '080A0E', transparency: Math.max(0, Math.min(95, 100 - scrimPct)) },
          line: { type: 'none' },
        });
      }
    } else {
      slide.background = { color: solidBgHex };
    }

    const align: 'left' | 'center' | 'right' | 'justify' = style?.textAlign ?? 'left';
    const valign: 'top' | 'middle' | 'bottom' = style?.verticalAlign ?? 'middle';
    const fontFace = mapFontFace(style?.fontFamily);
    const titleColor = hexNoHash(style?.titleColor) ?? (isDarkSurface ? 'F6F3EC' : '1D1D1F');
    const bodyColor = hexNoHash(style?.bodyColor) ?? (isDarkSurface ? 'EAE5DA' : '1E293B');

    const titlePt = style?.titleSizePx
      ? Math.max(18, Math.min(54, Math.round(style.titleSizePx * 0.6)))
      : 32;
    const bodyPt = style?.bodySizePx
      ? Math.max(13, Math.min(38, Math.round(style.bodySizePx * 0.56)))
      : 20;

    const padX = Math.max(0.45, Math.min(1.2, ((style?.paddingX ?? 7) / 100) * 10));
    const textW = 10 - padX * 2;
    const hasBody = slideData.body.some((line) => richTextToPlainText(line).trim().length > 0);

    const titleText = style?.titleUppercase
      ? richTextToPlainText(slideData.title).toUpperCase()
      : slideData.title;

    if (hasBody) {
      slide.addText(
        richTextToPptxRuns(titleText, {
          fontFace,
          fontSize: titlePt,
          color: titleColor,
          bold: style?.titleBold ?? true,
          italic: style?.titleItalic ?? false,
          underline: style?.titleUnderline ?? false,
        }),
        {
          x: padX,
          y: 0.65,
          w: textW,
          h: 1.25,
          align,
          valign: 'bottom',
          wrap: true,
          margin: 4,
        }
      );

      const combinedBodyRuns: PptxTextRun[] = [];
      const cleanLines = slideData.body.filter(
        (l) => richTextToPlainText(l).trim().length > 0
      );
      cleanLines.forEach((line, lineIdx) => {
        const lineRuns = richTextToPptxRuns(line, {
          fontFace,
          fontSize: bodyPt,
          color: bodyColor,
          bold: style?.bodyBold ?? false,
          italic: style?.bodyItalic ?? false,
          underline: style?.bodyUnderline ?? false,
        });
        lineRuns.forEach((r, rIdx) => {
          const isEndOfLine = rIdx === lineRuns.length - 1;
          combinedBodyRuns.push(
            isEndOfLine && lineIdx < cleanLines.length - 1
              ? { ...r, options: { ...r.options, breakLine: true } }
              : r
          );
        });
      });

      slide.addText(combinedBodyRuns, {
        x: padX,
        y: 2.05,
        w: textW,
        h: 3.05,
        align,
        valign: valign === 'top' ? 'top' : valign === 'bottom' ? 'bottom' : 'top',
        wrap: true,
        lineSpacingMultiple: Math.max(1.05, Math.min(2.0, style?.lineHeight ?? 1.28)),
        paraSpaceAfter: 6,
        margin: 4,
      });
    } else {
      slide.addText(
        richTextToPptxRuns(titleText, {
          fontFace,
          fontSize: Math.min(54, titlePt + 6),
          color: titleColor,
          bold: style?.titleBold ?? true,
          italic: style?.titleItalic ?? false,
          underline: style?.titleUnderline ?? false,
        }),
        {
          x: padX,
          y: 0.9,
          w: textW,
          h: 3.8,
          align: style?.textAlign ?? 'center',
          valign: 'middle',
          wrap: true,
          margin: 6,
        }
      );
    }

    if (slideData.notes) {
      slide.addNotes(richTextToPlainText(slideData.notes));
    }
  }

  const fileName = sanitizeExportFilename(sermon.title, 'bai-giang');
  await pptx.writeFile({ fileName });
  return fileName;
}

/**
 * Generates and downloads a real 16:9 Microsoft PowerPoint (.pptx) file for a Hymn.
 */
export async function exportHymnToPptx(
  hymn: Hymn,
  backdrop?: BackdropOption
): Promise<string> {
  const { default: PptxGenJS } = await import('pptxgenjs');
  const pptx = new PptxGenJS();
  pptx.layout = 'LAYOUT_16x9';
  pptx.title = hymn.title;
  pptx.author = hymn.author || 'Lời Hằng Sống';
  pptx.subject = hymn.language === 'ede' ? 'Thánh Ca Ê-đê' : 'Thánh Ca Tin Lành';

  const bgDataUrl = backdrop?.imageUrl
    ? await imageUrlToDataUrl(backdrop.imageUrl)
    : null;
  const isLight = Boolean(backdrop?.isLight);
  const scrimPct = isLight ? 72 : Math.max(45, backdrop?.defaultScrim ?? 55);
  const solidHex = isLight ? 'F6F1E6' : '151A22';
  const titleColor = isLight ? '007AFF' : 'FDE68A';
  const bodyColor = isLight ? '18191D' : 'F7F5EE';

  const slides = hymnToExportSlides(hymn);

  for (let i = 0; i < slides.length; i++) {
    const s = slides[i];
    const slide = pptx.addSlide();

    if (bgDataUrl) {
      slide.addImage({
        data: bgDataUrl,
        x: 0,
        y: 0,
        w: 10,
        h: 5.625,
        sizing: { type: 'cover', w: 10, h: 5.625 },
      });
      slide.addShape(pptx.ShapeType.rect, {
        x: 0,
        y: 0,
        w: 10,
        h: 5.625,
        fill: {
          color: isLight ? 'FFFFFF' : '080A0E',
          transparency: Math.max(10, Math.min(90, 100 - scrimPct)),
        },
        line: { type: 'none' },
      });
    } else {
      slide.background = { color: solidHex };
    }

    if (i === 0) {
      slide.addText(hymn.title, {
        x: 0.75,
        y: 1.55,
        w: 8.5,
        h: 1.5,
        fontFace: 'Georgia',
        fontSize: 40,
        bold: true,
        color: isLight ? '18191D' : 'FFFFFF',
        align: 'center',
        valign: 'middle',
        wrap: true,
      });
      if (s.body.length > 0) {
        slide.addText(s.body.join('\n'), {
          x: 1,
          y: 3.15,
          w: 8,
          h: 1.4,
          fontFace: 'Arial',
          fontSize: 18,
          color: isLight ? '475569' : 'E5E7EB',
          align: 'center',
          valign: 'top',
          lineSpacingMultiple: 1.35,
          wrap: true,
        });
      }
    } else {
      slide.addText(s.title, {
        x: 0.75,
        y: 0.55,
        w: 8.5,
        h: 0.65,
        fontFace: 'Arial',
        fontSize: 20,
        bold: true,
        color: titleColor,
        align: 'center',
        valign: 'middle',
      });
      slide.addText(s.body.join('\n'), {
        x: 0.75,
        y: 1.3,
        w: 8.5,
        h: 3.7,
        fontFace: 'Georgia',
        fontSize: 26,
        color: bodyColor,
        align: 'center',
        valign: 'middle',
        lineSpacingMultiple: 1.38,
        wrap: true,
      });
    }
  }

  const prefix = hymn.number ? `${hymn.number} - ` : '';
  const fileName = sanitizeExportFilename(`${prefix}${hymn.title}`, 'thanh-ca');
  await pptx.writeFile({ fileName });
  return fileName;
}

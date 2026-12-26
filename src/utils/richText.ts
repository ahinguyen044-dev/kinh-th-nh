import {
  SLIDE_FONT_OPTIONS,
  clampNumber,
  sanitizeHexColor,
} from './slideStyles';

export interface RichRunStyle {
  bold?: boolean;
  italic?: boolean;
  underline?: boolean;
  color?: string; // Validated #RRGGBB
  fontSizePx?: number; // Clamped 12 - 140
  fontFamily?: string; // Key from SLIDE_FONT_OPTIONS
}

export interface RichTextRun {
  text: string;
  style: RichRunStyle;
}

export interface RichTextLine {
  runs: RichTextRun[];
}

const ALLOWED_TAGS = new Set(['b', 'strong', 'i', 'em', 'u', 'span', 'br', 'font']);
const DROP_WITH_CONTENT_TAGS = new Set(['script', 'style', 'iframe', 'object', 'svg', 'math']);
const BLOCK_BREAK_TAGS = new Set(['div', 'p', 'li']);

export const RICH_FONT_SIZE_MIN = 14;
export const RICH_FONT_SIZE_MAX = 128;

export const RICH_FONT_SIZE_PRESETS = [
  18, 22, 26, 30, 36, 42, 48, 56, 64, 72, 88, 96,
];

function decodeHtmlEntities(input: string): string {
  return input
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/&#(\d+);/g, (_, code) => {
      const n = Number(code);
      return Number.isFinite(n) && n > 0 && n < 0x110000 ? String.fromCodePoint(n) : '';
    });
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function parseRgbColorToHex(raw: string): string | undefined {
  const hex = sanitizeHexColor(raw);
  if (hex) return hex;
  const rgbMatch = raw.match(/rgba?\(\s*(\d{1,3})\s*,\s*(\d{1,3})\s*,\s*(\d{1,3})/i);
  if (!rgbMatch) return undefined;
  const toHex = (v: string) =>
    Math.min(255, Math.max(0, Number(v)))
      .toString(16)
      .padStart(2, '0')
      .toUpperCase();
  return `#${toHex(rgbMatch[1])}${toHex(rgbMatch[2])}${toHex(rgbMatch[3])}`;
}

export function normalizeFontFamilyKey(raw?: string | null): string | undefined {
  if (!raw) return undefined;
  const lower = raw.trim().toLowerCase().replace(/['"]/g, '');
  if (!lower) return undefined;
  for (const opt of SLIDE_FONT_OPTIONS) {
    if (opt.key === lower || opt.label.toLowerCase() === lower) return opt.key;
    const primary = opt.stack.split(',')[0].trim().toLowerCase().replace(/['"]/g, '');
    if (lower === primary || lower.startsWith(primary)) return opt.key;
  }
  return undefined;
}

function parseInlineStyleAttr(styleStr: string): RichRunStyle {
  const style: RichRunStyle = {};
  const declarations = styleStr.split(';');
  for (const decl of declarations) {
    const colonIdx = decl.indexOf(':');
    if (colonIdx === -1) continue;
    const prop = decl.slice(0, colonIdx).trim().toLowerCase();
    const val = decl.slice(colonIdx + 1).trim();
    if (!val) continue;

    if (prop === 'color') {
      const hex = parseRgbColorToHex(val);
      if (hex) style.color = hex;
    } else if (prop === 'font-size') {
      const pxMatch = val.match(/^(\d+(?:\.\d+)?)px$/i);
      if (pxMatch) {
        style.fontSizePx = clampNumber(
          parseFloat(pxMatch[1]),
          RICH_FONT_SIZE_MIN,
          RICH_FONT_SIZE_MAX
        );
      }
    } else if (prop === 'font-family') {
      const key = normalizeFontFamilyKey(val);
      if (key) style.fontFamily = key;
    } else if (prop === 'font-weight') {
      if (val === 'bold' || val === 'bolder' || Number(val) >= 600) {
        style.bold = true;
      } else if (val === 'normal' || Number(val) === 400) {
        style.bold = false;
      }
    } else if (prop === 'font-style') {
      if (val === 'italic' || val === 'oblique') style.italic = true;
      else if (val === 'normal') style.italic = false;
    } else if (prop === 'text-decoration' || prop === 'text-decoration-line') {
      if (val.includes('underline')) style.underline = true;
      else if (val === 'none') style.underline = false;
    }
  }
  return style;
}

function extractAttr(attrs: string, name: string): string | undefined {
  const regex = new RegExp(`\\b${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s>]+))`, 'i');
  const match = attrs.match(regex);
  if (!match) return undefined;
  return decodeHtmlEntities(match[1] ?? match[2] ?? match[3] ?? '');
}

/**
 * Pure, DOM-free parser converting safe formatted HTML or plain text
 * into structured lines of RichTextRun tokens. Completely immune to XSS.
 */
export function parseRichTextLines(input: string): RichTextLine[] {
  if (!input) return [{ runs: [] }];

  // Fast path: plain text without HTML tags
  if (!/<[a-z/!]/i.test(input)) {
    return input.split(/\r?\n/).map((line) => ({
      runs: line ? [{ text: line, style: {} }] : [],
    }));
  }

  const lines: RichTextLine[] = [{ runs: [] }];
  const pushText = (text: string, style: RichRunStyle) => {
    if (!text) return;
    const parts = text.split(/\r?\n/);
    for (let i = 0; i < parts.length; i++) {
      if (i > 0) lines.push({ runs: [] });
      const chunk = parts[i];
      if (!chunk) continue;
      const current = lines[lines.length - 1].runs;
      const prev = current[current.length - 1];
      if (
        prev &&
        prev.style.bold === style.bold &&
        prev.style.italic === style.italic &&
        prev.style.underline === style.underline &&
        prev.style.color === style.color &&
        prev.style.fontSizePx === style.fontSizePx &&
        prev.style.fontFamily === style.fontFamily
      ) {
        prev.text += chunk;
      } else {
        current.push({ text: chunk, style: { ...style } });
      }
    }
  };

  const pushNewLine = () => {
    lines.push({ runs: [] });
  };

  const styleStack: Array<{ tag: string; style: RichRunStyle }> = [
    { tag: 'root', style: {} },
  ];

  // Tokenize HTML tags vs text nodes
  const tokenRegex = /<!--[\s\S]*?-->|<\/?([a-zA-Z0-9-]+)([^>]*)>|([^<]+)/g;
  let match: RegExpExecArray | null;
  let skipDepth = 0;
  let skipTag = '';

  while ((match = tokenRegex.exec(input)) !== null) {
    const raw = match[0];
    if (raw.startsWith('<!--')) continue;

    if (match[3] !== undefined) {
      if (skipDepth === 0) {
        pushText(decodeHtmlEntities(match[3]), styleStack[styleStack.length - 1].style);
      }
      continue;
    }

    const isClosing = raw.startsWith('</');
    const tag = (match[1] ?? '').toLowerCase();
    const attrs = match[2] ?? '';

    if (DROP_WITH_CONTENT_TAGS.has(tag)) {
      if (!isClosing && !raw.endsWith('/>')) {
        if (skipDepth === 0) skipTag = tag;
        skipDepth++;
      } else if (isClosing && skipDepth > 0 && tag === skipTag) {
        skipDepth--;
      }
      continue;
    }
    if (skipDepth > 0) continue;

    if (tag === 'br') {
      pushNewLine();
      continue;
    }

    if (BLOCK_BREAK_TAGS.has(tag)) {
      if (!isClosing) {
        const curRuns = lines[lines.length - 1].runs;
        if (curRuns.length > 0) pushNewLine();
      }
      continue;
    }

    if (!ALLOWED_TAGS.has(tag)) continue;

    if (isClosing) {
      // Pop matching tag from stack
      for (let i = styleStack.length - 1; i > 0; i--) {
        if (styleStack[i].tag === tag) {
          styleStack.splice(i, 1);
          break;
        }
      }
      continue;
    }

    const parent = styleStack[styleStack.length - 1].style;
    const nextStyle: RichRunStyle = { ...parent };

    if (tag === 'b' || tag === 'strong') nextStyle.bold = true;
    if (tag === 'i' || tag === 'em') nextStyle.italic = true;
    if (tag === 'u') nextStyle.underline = true;

    if (tag === 'font') {
      const colorAttr = extractAttr(attrs, 'color');
      const hex = colorAttr ? parseRgbColorToHex(colorAttr) : undefined;
      if (hex) nextStyle.color = hex;
      const faceAttr = extractAttr(attrs, 'face');
      const fontKey = normalizeFontFamilyKey(faceAttr);
      if (fontKey) nextStyle.fontFamily = fontKey;
    }

    const styleAttr = extractAttr(attrs, 'style');
    if (styleAttr) {
      Object.assign(nextStyle, parseInlineStyleAttr(styleAttr));
    }

    styleStack.push({ tag, style: nextStyle });
  }

  return lines;
}

export function serializeRunStyleToCss(style: RichRunStyle): string {
  const parts: string[] = [];
  if (style.color) {
    const safeColor = sanitizeHexColor(style.color);
    if (safeColor) parts.push(`color:${safeColor}`);
  }
  if (style.fontSizePx) {
    const clamped = clampNumber(
      style.fontSizePx,
      RICH_FONT_SIZE_MIN,
      RICH_FONT_SIZE_MAX
    );
    parts.push(`font-size:${clamped}px`);
  }
  if (style.fontFamily) {
    const opt = SLIDE_FONT_OPTIONS.find((o) => o.key === style.fontFamily);
    if (opt) parts.push(`font-family:${opt.key}`);
  }
  if (style.bold === true) parts.push('font-weight:700');
  if (style.bold === false) parts.push('font-weight:400');
  if (style.italic === true) parts.push('font-style:italic');
  if (style.italic === false) parts.push('font-style:normal');
  if (style.underline === true) parts.push('text-decoration:underline');
  if (style.underline === false) parts.push('text-decoration:none');
  return parts.join(';');
}

/**
 * Normalizes and sanitizes rich text HTML into minimal safe HTML containing
 * only `<span style="...">` and `<br>`, or plain text when unformatted.
 */
export function sanitizeRichTextHtml(input: string): string {
  if (!input) return '';
  const lines = parseRichTextLines(input);
  const hasAnyStyle = lines.some((line) =>
    line.runs.some((run) => hasStyleKeys(run.style))
  );
  if (!hasAnyStyle) {
    return lines.map((line) => line.runs.map((r) => r.text).join('')).join('\n');
  }

  return lines
    .map((line) =>
      line.runs
        .map((run) => {
          const escaped = escapeHtml(run.text);
          const css = serializeRunStyleToCss(run.style);
          if (!css) return escaped;
          return `<span style="${css}">${escaped}</span>`;
        })
        .join('')
    )
    .join('<br>');
}

export function hasStyleKeys(style: RichRunStyle): boolean {
  return (
    style.bold !== undefined ||
    style.italic !== undefined ||
    style.underline !== undefined ||
    style.color !== undefined ||
    style.fontSizePx !== undefined ||
    style.fontFamily !== undefined
  );
}

export function hasRichFormatting(input?: string | null): boolean {
  if (!input) return false;
  if (!/<[a-z/!]/i.test(input)) return false;
  const lines = parseRichTextLines(input);
  return lines.some((line) => line.runs.some((run) => hasStyleKeys(run.style)));
}

/**
 * Extracts pure plain text (preserving line breaks) for search, Bible reference
 * scanning, and unformatted previews.
 */
export function richTextToPlainText(input?: string | null): string {
  if (!input) return '';
  if (!/<[a-z/!]/i.test(input)) return input;
  const lines = parseRichTextLines(input);
  return lines.map((line) => line.runs.map((r) => r.text).join('')).join('\n');
}

/**
 * Maps a style key (fontFamily) into a valid CSS font-family stack.
 */
export function resolveRunFontStack(fontKey?: string): string | undefined {
  if (!fontKey) return undefined;
  const opt = SLIDE_FONT_OPTIONS.find((o) => o.key === fontKey);
  return opt?.stack;
}

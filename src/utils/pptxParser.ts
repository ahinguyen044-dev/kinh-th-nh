import JSZip from 'jszip';
import type {
  Sermon,
  SermonSlide,
  SlideMediaRef,
  SlideStyle,
  SlideTextAlign,
} from '../types/bible';
import { extractBibleReferences } from './bibleParser';
import {
  detectImageMimeFromPath,
  isSafeImageMime,
  MAX_MEDIA_BYTES,
  sniffImageMimeFromBytes,
} from './mediaStore';
import {
  BODY_SIZE_MAX,
  BODY_SIZE_MIN,
  clampFloat,
  clampNumber,
  DEFAULT_SCRIM_PERCENT,
  mapPptxFontToKey,
  sanitizeGradientCss,
  sanitizeHexColor,
  TITLE_SIZE_MAX,
  TITLE_SIZE_MIN,
} from './slideStyles';

import { extractSlideLayout } from './pptxLayout';

const MAX_PPTX_BYTES = 40 * 1024 * 1024; // 40 MB
const MAX_SLIDES = 200;
const MAX_ZIP_ENTRIES = 5000;
const MAX_XML_ENTRY_BYTES = 5 * 1024 * 1024; // 5 MB per XML entry
const MAX_GALLERY_ASSETS = 64;
const DEFAULT_SLIDE_CX = 12192000; // 16:9 standard EMU width
const DEFAULT_SLIDE_CY = 6858000; // 16:9 standard EMU height

export interface PptxMediaAsset {
  id: string;
  mime: string;
  bytes: Uint8Array;
  fileName: string;
}

export interface ParsedPptxDeck {
  title: string;
  speaker: string;
  fileName: string;
  slides: SermonSlide[];
  totalReferences: number;
  uniqueReferences: string[];
  mediaAssets: PptxMediaAsset[];
}

export function decodeXmlEntities(raw: string): string {
  return raw
    .replace(/&#x([0-9a-fA-F]+);/g, (_, hex) => {
      const cp = Number.parseInt(hex, 16);
      return Number.isFinite(cp) && cp >= 0 && cp <= 0x10ffff
        ? String.fromCodePoint(cp)
        : '';
    })
    .replace(/&#(\d+);/g, (_, dec) => {
      const cp = Number.parseInt(dec, 10);
      return Number.isFinite(cp) && cp >= 0 && cp <= 0x10ffff
        ? String.fromCodePoint(cp)
        : '';
    })
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, '&');
}

function cleanLine(text: string): string {
  return text
    .replace(/\u00a0/g, ' ')
    .replace(/[ \t]+/g, ' ')
    .trim();
}

function extractParagraphsFromXml(xml: string): string[] {
  const paragraphs: string[] = [];
  const pRegex = /<a:p(?:\s[^>]*)?>([\s\S]*?)<\/a:p>/g;
  let pMatch: RegExpExecArray | null;

  while ((pMatch = pRegex.exec(xml)) !== null) {
    const pInner = pMatch[1];
    const tokenRegex =
      /<a:t(?:\s[^>]*)?>([\s\S]*?)<\/a:t>|<a:br(?:\s[^>]*)?\/>|<a:tab(?:\s[^>]*)?\/>/g;
    let buf = '';
    let tMatch: RegExpExecArray | null;

    while ((tMatch = tokenRegex.exec(pInner)) !== null) {
      if (tMatch[1] !== undefined) {
        buf += decodeXmlEntities(tMatch[1]);
      } else if (tMatch[0].startsWith('<a:br')) {
        buf += '\n';
      } else {
        buf += ' ';
      }
    }

    const lines = buf
      .split('\n')
      .map(cleanLine)
      .filter(Boolean);
    for (const line of lines) {
      paragraphs.push(line);
    }
  }

  return paragraphs;
}

function getPlaceholderType(shapeXml: string): string | null {
  const match = shapeXml.match(/<p:ph\b[^>]*\btype="([^"]+)"/i);
  return match ? match[1] : null;
}

export type ThemeColorMap = Record<string, string>;

function resolveXmlColor(
  xmlFragment: string,
  themeColors: ThemeColorMap
): string | undefined {
  const srgbMatch = xmlFragment.match(/<a:srgbClr\b[^>]*\bval="([0-9a-fA-F]{6})"/i);
  if (srgbMatch) {
    return sanitizeHexColor(srgbMatch[1]);
  }
  const sysMatch = xmlFragment.match(/<a:sysClr\b[^>]*\blastClr="([0-9a-fA-F]{6})"/i);
  if (sysMatch) {
    return sanitizeHexColor(sysMatch[1]);
  }
  const schemeMatch = xmlFragment.match(/<a:schemeClr\b[^>]*\bval="([^"]+)"/i);
  if (schemeMatch) {
    const key = schemeMatch[1].toLowerCase();
    const mapped = themeColors[key];
    if (mapped) return sanitizeHexColor(mapped);
  }
  return undefined;
}

export function parseThemeColors(themeXml: string | null): ThemeColorMap {
  const colors: ThemeColorMap = {
    dk1: '#1C1917',
    lt1: '#FFFFFF',
    tx1: '#1C1917',
    bg1: '#FFFFFF',
    dk2: '#334155',
    lt2: '#F5EFE4',
    tx2: '#334155',
    bg2: '#F5EFE4',
  };
  if (!themeXml) return colors;

  const clrSchemeMatch = themeXml.match(
    /<a:clrScheme\b[^>]*>([\s\S]*?)<\/a:clrScheme>/i
  );
  if (!clrSchemeMatch) return colors;

  const schemeBody = clrSchemeMatch[1];
  const entryRegex =
    /<a:(dk1|lt1|dk2|lt2|accent1|accent2|accent3|accent4|accent5|accent6|hlink|folHlink)\b[^>]*>([\s\S]*?)<\/a:\1>/gi;
  let m: RegExpExecArray | null;
  while ((m = entryRegex.exec(schemeBody)) !== null) {
    const key = m[1].toLowerCase();
    const val = resolveXmlColor(m[2], {});
    if (val) {
      colors[key] = val;
    }
  }
  colors.tx1 = colors.dk1;
  colors.bg1 = colors.lt1;
  colors.tx2 = colors.dk2;
  colors.bg2 = colors.lt2;
  return colors;
}

function parseGradientCss(
  gradXml: string,
  themeColors: ThemeColorMap
): string | undefined {
  const gsRegex = /<a:gs\b[^>]*\bpos="(\d+)"[^>]*>([\s\S]*?)<\/a:gs>/gi;
  const stops: Array<{ pos: number; color: string }> = [];
  let gsMatch: RegExpExecArray | null;
  while ((gsMatch = gsRegex.exec(gradXml)) !== null) {
    const rawPos = Number.parseInt(gsMatch[1], 10);
    const pct = clampNumber(rawPos / 1000, 0, 100);
    const color = resolveXmlColor(gsMatch[2], themeColors);
    if (color) {
      stops.push({ pos: pct, color });
    }
  }
  if (stops.length < 2) return undefined;
  stops.sort((a, b) => a.pos - b.pos);
  const linMatch = gradXml.match(/<a:lin\b[^>]*\bang="(-?\d+)"/i);
  const ooxmlDeg = linMatch ? Number.parseInt(linMatch[1], 10) / 60000 : 90;
  const cssDeg = Math.round(((ooxmlDeg + 90) % 360 + 360) % 360);
  const cssStops = stops
    .slice(0, 6)
    .map((s) => `${s.color} ${s.pos}%`)
    .join(', ');
  return sanitizeGradientCss(`linear-gradient(${cssDeg}deg, ${cssStops})`);
}

function parseSlideSize(presentationXml: string | null): { cx: number; cy: number } {
  if (!presentationXml) {
    return { cx: DEFAULT_SLIDE_CX, cy: DEFAULT_SLIDE_CY };
  }
  const sldSzMatch = presentationXml.match(/<p:sldSz\b([^>]*)\/?>/i);
  if (!sldSzMatch) {
    return { cx: DEFAULT_SLIDE_CX, cy: DEFAULT_SLIDE_CY };
  }
  const cxMatch = sldSzMatch[1].match(/\bcx="(\d+)"/i);
  const cyMatch = sldSzMatch[1].match(/\bcy="(\d+)"/i);
  const cx = cxMatch ? Number.parseInt(cxMatch[1], 10) : DEFAULT_SLIDE_CX;
  const cy = cyMatch ? Number.parseInt(cyMatch[1], 10) : DEFAULT_SLIDE_CY;
  return {
    cx: cx > 0 ? cx : DEFAULT_SLIDE_CX,
    cy: cy > 0 ? cy : DEFAULT_SLIDE_CY,
  };
}

export type ExtractedBackground =
  | { kind: 'image'; rId: string }
  | { kind: 'gradient'; css: string }
  | { kind: 'solid'; color: string; isBgRef?: boolean };

function extractBlipRId(xmlFragment: string): string | null {
  const m = xmlFragment.match(/<a:blip\b[^>]*\br:(?:embed|link)="([^"]+)"/i);
  return m ? m[1] : null;
}

/**
 * Extract top-level <p:bg> from a slide, slideLayout, or slideMaster XML document.
 * Resolves <a:blipFill>, <a:gradFill>, <a:solidFill>, and <p:bgRef>.
 */
export function extractBackgroundSpec(
  xml: string,
  themeColors: ThemeColorMap = {},
  themeXml?: string | null
): ExtractedBackground | null {
  const bgMatch = xml.match(/<p:bg\b[^>]*>([\s\S]*?)<\/p:bg>/i);
  if (!bgMatch) return null;

  const bgBody = bgMatch[1];

  // 1) Embedded image fill (<a:blipFill>)
  const blipFillMatch = bgBody.match(/<a:blipFill\b[^>]*>([\s\S]*?)<\/a:blipFill>/i);
  if (blipFillMatch) {
    const rId = extractBlipRId(blipFillMatch[1]);
    if (rId) {
      return { kind: 'image', rId };
    }
  }

  // 2) Gradient fill (<a:gradFill>)
  const gradFillMatch = bgBody.match(/<a:gradFill\b[^>]*>([\s\S]*?)<\/a:gradFill>/i);
  if (gradFillMatch) {
    const css = parseGradientCss(gradFillMatch[1], themeColors);
    if (css) {
      return { kind: 'gradient', css };
    }
  }

  // 3) Explicit solid fill (<a:solidFill>)
  const solidMatch = bgBody.match(/<a:solidFill\b[^>]*>([\s\S]*?)<\/a:solidFill>/i);
  if (solidMatch) {
    const color = resolveXmlColor(solidMatch[1], themeColors);
    if (color) {
      return { kind: 'solid', color };
    }
  }

  // 4) Background reference (<p:bgRef idx="1001..1003">)
  const bgRefMatch = bgBody.match(/<p:bgRef\b([^>]*)>([\s\S]*?)<\/p:bgRef>/i);
  if (bgRefMatch) {
    const idxMatch = bgRefMatch[1].match(/\bidx="(\d+)"/i);
    const idx = idxMatch ? Number.parseInt(idxMatch[1], 10) : 0;
    const overrideColor = resolveXmlColor(bgRefMatch[2], themeColors);

    // Check theme <a:bgFillStyleLst> for gradient backgrounds when idx >= 1001
    if (themeXml && idx >= 1001) {
      const listMatch = themeXml.match(
        /<a:bgFillStyleLst\b[^>]*>([\s\S]*?)<\/a:bgFillStyleLst>/i
      );
      if (listMatch) {
        const entryRegex =
          /<a:(solidFill|gradFill|blipFill)\b[^>]*>([\s\S]*?)<\/a:\1>/gi;
        const entries: Array<{ type: string; body: string }> = [];
        let em: RegExpExecArray | null;
        while ((em = entryRegex.exec(listMatch[1])) !== null) {
          entries.push({ type: em[1].toLowerCase(), body: em[2] });
        }
        const entry = entries[idx - 1001];
        if (entry && entry.type === 'gradfill') {
          const css = parseGradientCss(
            entry.body,
            overrideColor ? { ...themeColors, phclr: overrideColor } : themeColors
          );
          if (css) return { kind: 'gradient', css };
        }
      }
    }

    if (overrideColor) {
      return { kind: 'solid', color: overrideColor, isBgRef: true };
    }
  }

  return null;
}

/**
 * Detect a full-bleed or large background image from either:
 * - <p:pic> shapes (including those nested inside <p:grpSp>)
 * - <p:sp> shapes filled with <a:blipFill> (very common in church & Canva PPTX files)
 * Uses a 45% area threshold so slightly cropped/letterboxed wallpapers still load!
 */
export function extractFullBleedPictureRId(
  xml: string,
  slideCx = DEFAULT_SLIDE_CX,
  slideCy = DEFAULT_SLIDE_CY,
  isMasterOrLayout = false
): string | null {
  const slideArea = slideCx * slideCy;
  if (slideArea <= 0) return null;
  const threshold = isMasterOrLayout ? 0.35 : 0.45;

  let bestRId: string | null = null;
  let bestArea = 0;

  const inspectBlock = (blockXml: string) => {
    const rId = extractBlipRId(blockXml);
    if (!rId) return;

    const extMatch = blockXml.match(/<a:xfrm\b[^>]*>[\s\S]*?<a:ext\b([^>]*)\/?>/i);
    if (!extMatch) {
      // On slideLayout/slideMaster, an image without explicit ext is commonly full-screen
      if (isMasterOrLayout && bestArea === 0) {
        bestArea = slideArea * 0.5;
        bestRId = rId;
      }
      return;
    }
    const cxMatch = extMatch[1].match(/\bcx="(\d+)"/i);
    const cyMatch = extMatch[1].match(/\bcy="(\d+)"/i);
    if (!cxMatch || !cyMatch) return;

    const cx = Number.parseInt(cxMatch[1], 10);
    const cy = Number.parseInt(cyMatch[1], 10);
    const area = cx * cy;

    if (area >= slideArea * threshold && area > bestArea) {
      bestArea = area;
      bestRId = rId;
    }
  };

  // Scan <p:pic> shapes
  const picRegex = /<p:pic(?:\s[^>]*)?>([\s\S]*?)<\/p:pic>/gi;
  let match: RegExpExecArray | null;
  while ((match = picRegex.exec(xml)) !== null) {
    inspectBlock(match[1]);
  }

  // Scan <p:sp> shapes that use <a:blipFill> (rectangle wallpaper shapes)
  const spRegex = /<p:sp(?:\s[^>]*)?>([\s\S]*?)<\/p:sp>/gi;
  while ((match = spRegex.exec(xml)) !== null) {
    if (/<a:blipFill\b/i.test(match[1])) {
      inspectBlock(match[1]);
    }
  }

  return bestRId;
}

interface ShapeTextMetrics {
  fontFamily?: string;
  sizePt?: number;
  color?: string;
  align?: SlideTextAlign;
  bold?: boolean;
  italic?: boolean;
  underline?: boolean;
  lineHeight?: number;
}

function extractShapeTextMetrics(
  shapeXml: string,
  themeColors: ThemeColorMap
): ShapeTextMetrics {
  const metrics: ShapeTextMetrics = {};

  const algnMatch = shapeXml.match(/<a:pPr\b[^>]*\balgn="([^"]+)"/i);
  if (algnMatch) {
    const algn = algnMatch[1].toLowerCase();
    if (algn === 'l') metrics.align = 'left';
    else if (algn === 'ctr') metrics.align = 'center';
    else if (algn === 'r') metrics.align = 'right';
    else if (algn === 'just') metrics.align = 'justify';
  }

  const lnSpcMatch = shapeXml.match(
    /<a:lnSpc\b[^>]*>[\s\S]*?<a:spcPct\b[^>]*\bval="(\d+)"/i
  );
  if (lnSpcMatch) {
    const pct = Number.parseInt(lnSpcMatch[1], 10) / 100000;
    if (Number.isFinite(pct) && pct >= 0.9 && pct <= 2.4) {
      metrics.lineHeight = clampFloat(pct, 1.0, 2.2);
    }
  }

  const rPrRegex =
    /<a:(?:rPr|defRPr)\b([^>]*?)(?:\/>|>([\s\S]*?)<\/a:(?:rPr|defRPr)>)/gi;
  let m: RegExpExecArray | null;
  while ((m = rPrRegex.exec(shapeXml)) !== null) {
    const attrs = m[1] || '';
    const inner = m[2] || '';

    if (metrics.sizePt === undefined) {
      const szMatch = attrs.match(/\bsz="(\d+)"/i);
      if (szMatch) {
        const pt = Number.parseInt(szMatch[1], 10) / 100;
        if (pt >= 8 && pt <= 160) {
          metrics.sizePt = pt;
        }
      }
    }

    if (metrics.bold === undefined && /\bb="(?:1|true)"/i.test(attrs)) {
      metrics.bold = true;
    }
    if (metrics.italic === undefined && /\bi="(?:1|true)"/i.test(attrs)) {
      metrics.italic = true;
    }
    if (
      metrics.underline === undefined &&
      /\bu="(?!none\b)[^"]+"/i.test(attrs)
    ) {
      metrics.underline = true;
    }

    if (!metrics.color && inner) {
      const solidMatch = inner.match(/<a:solidFill\b[^>]*>([\s\S]*?)<\/a:solidFill>/i);
      if (solidMatch) {
        const c = resolveXmlColor(solidMatch[1], themeColors);
        if (c) metrics.color = c;
      }
    }

    if (!metrics.fontFamily && inner) {
      const latinMatch = inner.match(/<a:latin\b[^>]*\btypeface="([^"]+)"/i);
      if (latinMatch) {
        const mapped = mapPptxFontToKey(latinMatch[1]);
        if (mapped) metrics.fontFamily = mapped;
      }
    }

    if (metrics.sizePt !== undefined && metrics.color && metrics.fontFamily) {
      break;
    }
  }

  return metrics;
}

export function parseSlideXml(
  xml: string,
  index: number,
  notesXml?: string,
  themeColors: ThemeColorMap = {}
): SermonSlide {
  const titleParts: string[] = [];
  const subTitleParts: string[] = [];
  const bodyParts: string[] = [];
  let titleMetrics: ShapeTextMetrics | null = null;
  let bodyMetrics: ShapeTextMetrics | null = null;

  const spRegex = /<p:sp(?:\s[^>]*)?>([\s\S]*?)<\/p:sp>/gi;
  let spMatch: RegExpExecArray | null;
  while ((spMatch = spRegex.exec(xml)) !== null) {
    const shapeXml = spMatch[1];
    const phType = getPlaceholderType(shapeXml);
    if (phType === 'sldNum' || phType === 'ftr' || phType === 'dt') continue;

    const lines = extractParagraphsFromXml(shapeXml);
    if (lines.length === 0) continue;

    if (phType === 'title' || phType === 'ctrTitle') {
      titleParts.push(...lines);
      if (!titleMetrics) {
        titleMetrics = extractShapeTextMetrics(shapeXml, themeColors);
      }
    } else if (phType === 'subTitle') {
      subTitleParts.push(...lines);
      if (!bodyMetrics) {
        bodyMetrics = extractShapeTextMetrics(shapeXml, themeColors);
      }
    } else {
      bodyParts.push(...lines);
      if (!bodyMetrics) {
        bodyMetrics = extractShapeTextMetrics(shapeXml, themeColors);
      }
    }
  }

  const tblRegex = /<a:tbl(?:\s[^>]*)?>([\s\S]*?)<\/a:tbl>/gi;
  let tblMatch: RegExpExecArray | null;
  while ((tblMatch = tblRegex.exec(xml)) !== null) {
    const trRegex = /<a:tr(?:\s[^>]*)?>([\s\S]*?)<\/a:tr>/gi;
    let trMatch: RegExpExecArray | null;
    while ((trMatch = trRegex.exec(tblMatch[1])) !== null) {
      const cells: string[] = [];
      const tcRegex = /<a:tc(?:\s[^>]*)?>([\s\S]*?)<\/a:tc>/gi;
      let tcMatch: RegExpExecArray | null;
      while ((tcMatch = tcRegex.exec(trMatch[1])) !== null) {
        const cellText = extractParagraphsFromXml(tcMatch[1]).join(' ');
        if (cellText) cells.push(cellText);
      }
      if (cells.length > 0) {
        bodyParts.push(cells.join(' · '));
      }
    }
  }

  let notes = '';
  if (notesXml) {
    const noteLines: string[] = [];
    const nSpRegex = /<p:sp(?:\s[^>]*)?>([\s\S]*?)<\/p:sp>/gi;
    let nMatch: RegExpExecArray | null;
    while ((nMatch = nSpRegex.exec(notesXml)) !== null) {
      const shapeXml = nMatch[1];
      const phType = getPlaceholderType(shapeXml);
      if (
        phType === 'sldImg' ||
        phType === 'sldNum' ||
        phType === 'hdr' ||
        phType === 'ftr' ||
        phType === 'dt'
      ) {
        continue;
      }
      const lines = extractParagraphsFromXml(shapeXml);
      noteLines.push(...lines);
    }
    notes = noteLines.join('\n').trim();
  }

  let title = titleParts.join(' — ').trim();
  const body: string[] = [...subTitleParts, ...bodyParts];

  if (!title && body.length > 0 && body[0].length <= 90) {
    title = body.shift()!;
  }
  if (!title) {
    title = `Trang ${index}`;
  }

  const combined = [title, ...body, notes].filter(Boolean).join('\n');
  const seen = new Set<string>();
  const references: string[] = [];
  for (const span of extractBibleReferences(combined)) {
    const label = span.parsed.canonicalLabel;
    if (!seen.has(label)) {
      seen.add(label);
      references.push(label);
    }
  }

  const initialStyle: SlideStyle = {};
  const chosenFont = titleMetrics?.fontFamily ?? bodyMetrics?.fontFamily;
  if (chosenFont) initialStyle.fontFamily = chosenFont;
  if (titleMetrics?.sizePt !== undefined) {
    initialStyle.titleSizePx = clampNumber(
      titleMetrics.sizePt * 1.15,
      TITLE_SIZE_MIN,
      TITLE_SIZE_MAX
    );
  }
  if (bodyMetrics?.sizePt !== undefined) {
    initialStyle.bodySizePx = clampNumber(
      bodyMetrics.sizePt * 1.1,
      BODY_SIZE_MIN,
      BODY_SIZE_MAX
    );
  }
  if (titleMetrics?.color) initialStyle.titleColor = titleMetrics.color;
  if (bodyMetrics?.color) initialStyle.bodyColor = bodyMetrics.color;
  if (titleMetrics?.bold) initialStyle.titleBold = true;
  if (titleMetrics?.italic) initialStyle.titleItalic = true;
  if (titleMetrics?.underline) initialStyle.titleUnderline = true;
  if (bodyMetrics?.bold) initialStyle.bodyBold = true;
  if (bodyMetrics?.italic) initialStyle.bodyItalic = true;
  if (bodyMetrics?.underline) initialStyle.bodyUnderline = true;
  const chosenAlign = titleMetrics?.align ?? bodyMetrics?.align;
  if (chosenAlign) initialStyle.textAlign = chosenAlign;
  const chosenLh = bodyMetrics?.lineHeight ?? titleMetrics?.lineHeight;
  if (chosenLh) initialStyle.lineHeight = chosenLh;

  return {
    index,
    title,
    body,
    notes: notes || undefined,
    references,
    style: Object.keys(initialStyle).length > 0 ? initialStyle : undefined,
  };
}

function safeDecodeUri(input: string): string {
  try {
    return decodeURIComponent(input);
  } catch {
    return input;
  }
}

function resolveRelativeTarget(baseDir: string, target: string): string {
  const cleanTarget = safeDecodeUri(target).replace(/\\/g, '/');
  if (cleanTarget.startsWith('/')) {
    return cleanTarget.slice(1);
  }
  const parts = (baseDir ? `${baseDir}/${cleanTarget}` : cleanTarget).split('/');
  const stack: string[] = [];
  for (const part of parts) {
    if (!part || part === '.') continue;
    if (part === '..') {
      stack.pop();
    } else {
      stack.push(part);
    }
  }
  return stack.join('/');
}

function findZipEntry(zip: JSZip, targetPath: string): JSZip.JSZipObject | null {
  const exact = zip.file(targetPath);
  if (exact) return exact;
  const decoded = safeDecodeUri(targetPath);
  const exactDecoded = zip.file(decoded);
  if (exactDecoded) return exactDecoded;
  const lower = decoded.toLowerCase();
  for (const name of Object.keys(zip.files)) {
    if (name.toLowerCase() === lower && !zip.files[name].dir) {
      return zip.files[name];
    }
  }
  return null;
}

function parseRelsMap(relsXml: string): Map<string, string> {
  const map = new Map<string, string>();
  const relRegex = /<Relationship\b([^>]*)\/?>/gi;
  let match: RegExpExecArray | null;
  while ((match = relRegex.exec(relsXml)) !== null) {
    const attrs = match[1];
    const idMatch = attrs.match(/\bId="([^"]+)"/i);
    const targetMatch = attrs.match(/\bTarget="([^"]+)"/i);
    if (idMatch && targetMatch) {
      map.set(idMatch[1], decodeXmlEntities(targetMatch[1]));
    }
  }
  return map;
}

function extractTagValue(xml: string, tagName: string): string {
  const regex = new RegExp(`<${tagName}(?:\\s[^>]*)?>([\\s\\S]*?)<\\/${tagName}>`, 'i');
  const match = xml.match(regex);
  return match ? cleanLine(decodeXmlEntities(match[1])) : '';
}

function stripExtension(fileName: string): string {
  return fileName.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').trim();
}

function getOrderedSlidePaths(
  zip: JSZip,
  presentationXml: string | null,
  presentationRelsXml: string | null
): string[] {
  if (presentationXml && presentationRelsXml) {
    const rels = parseRelsMap(presentationRelsXml);
    const ordered: string[] = [];
    const seen = new Set<string>();
    const sldIdRegex = /<p:sldId\b[^>]*\br:id="([^"]+)"[^>]*\/?>/gi;
    let m: RegExpExecArray | null;
    while ((m = sldIdRegex.exec(presentationXml)) !== null) {
      const target = rels.get(m[1]);
      if (!target) continue;
      const resolved = resolveRelativeTarget('ppt', target);
      const entry = findZipEntry(zip, resolved);
      if (entry && !seen.has(entry.name)) {
        seen.add(entry.name);
        ordered.push(entry.name);
      }
    }
    if (ordered.length > 0) return ordered;
  }

  return Object.keys(zip.files)
    .filter((name) => /^ppt\/slides\/slide\d+\.xml$/i.test(name))
    .sort((a, b) => {
      const numA = Number.parseInt(a.match(/slide(\d+)\.xml$/i)?.[1] ?? '0', 10);
      const numB = Number.parseInt(b.match(/slide(\d+)\.xml$/i)?.[1] ?? '0', 10);
      return numA - numB;
    });
}

async function readSafeXml(zip: JSZip, path: string): Promise<string | null> {
  const entry = findZipEntry(zip, path);
  if (!entry) return null;
  const content = await entry.async('string');
  if (content.length > MAX_XML_ENTRY_BYTES) {
    throw new Error('Nội dung trang PowerPoint quá lớn.');
  }
  return content;
}

export async function parsePptxBuffer(
  data: ArrayBuffer | Uint8Array,
  fileName: string
): Promise<ParsedPptxDeck> {
  const lower = fileName.toLowerCase();
  if (lower.endsWith('.ppt')) {
    throw new Error(
      'Chưa hỗ trợ định dạng cũ (.ppt). Hãy mở tệp bằng PowerPoint và lưu lại dưới định dạng .pptx.'
    );
  }
  if (!lower.endsWith('.pptx')) {
    throw new Error('Vui lòng chọn tệp PowerPoint có phần mở rộng .pptx.');
  }

  const byteLength = data instanceof Uint8Array ? data.byteLength : data.byteLength;
  if (byteLength === 0) {
    throw new Error('Tệp PowerPoint đang trống.');
  }
  if (byteLength > MAX_PPTX_BYTES) {
    throw new Error('Tệp PowerPoint vượt quá giới hạn 40 MB.');
  }

  let zip: JSZip;
  try {
    zip = await JSZip.loadAsync(data);
  } catch {
    throw new Error('Không thể đọc tệp .pptx. Tệp có thể bị lỗi hoặc đặt mật khẩu.');
  }

  const entryCount = Object.keys(zip.files).length;
  if (entryCount > MAX_ZIP_ENTRIES) {
    throw new Error('Cấu trúc tệp PowerPoint quá phức tạp hoặc không hợp lệ.');
  }

  const presentationXml = await readSafeXml(zip, 'ppt/presentation.xml');
  const presentationRelsXml = await readSafeXml(
    zip,
    'ppt/_rels/presentation.xml.rels'
  );
  const coreXml = await readSafeXml(zip, 'docProps/core.xml');
  const themeXml = await readSafeXml(zip, 'ppt/theme/theme1.xml');
  const themeColors = parseThemeColors(themeXml);
  const slideSize = parseSlideSize(presentationXml);

  const slidePaths = getOrderedSlidePaths(zip, presentationXml, presentationRelsXml);
  if (slidePaths.length === 0) {
    throw new Error('Không tìm thấy trang chiếu nào trong tệp PowerPoint này.');
  }
  if (slidePaths.length > MAX_SLIDES) {
    throw new Error(
      `Tệp có quá nhiều trang (${slidePaths.length}). Giới hạn tối đa là ${MAX_SLIDES} trang.`
    );
  }

  const mediaAssets: PptxMediaAsset[] = [];
  const mediaIdByZipPath = new Map<string, string>();
  const xmlCache = new Map<string, string | null>();
  const relsCache = new Map<string, Map<string, string>>();

  const getCachedXml = async (path: string): Promise<string | null> => {
    const key = path.toLowerCase();
    if (xmlCache.has(key)) return xmlCache.get(key)!;
    const val = await readSafeXml(zip, path);
    xmlCache.set(key, val);
    return val;
  };

  const getCachedRels = async (xmlPath: string): Promise<Map<string, string>> => {
    const key = xmlPath.toLowerCase();
    if (relsCache.has(key)) return relsCache.get(key)!;
    const parts = xmlPath.split('/');
    const baseName = parts.pop() ?? '';
    const dir = parts.join('/');
    const relsPath = dir ? `${dir}/_rels/${baseName}.rels` : `_rels/${baseName}.rels`;
    const relsXml = await getCachedXml(relsPath);
    const map = relsXml ? parseRelsMap(relsXml) : new Map<string, string>();
    relsCache.set(key, map);
    return map;
  };

  const extractSafeImageByZipPath = async (
    rawZipPath: string,
    minBytes = 0
  ): Promise<string | undefined> => {
    const entry = findZipEntry(zip, rawZipPath);
    if (!entry) return undefined;
    const normKey = entry.name.toLowerCase();
    if (mediaIdByZipPath.has(normKey)) {
      return mediaIdByZipPath.get(normKey)!;
    }

    // Reject SVG/XML/HTML explicitly by extension first
    if (/\.(svg|svgz|html|htm|xml|emf|wmf)$/i.test(entry.name)) {
      return undefined;
    }

    const bytes = await entry.async('uint8array');
    if (bytes.byteLength === 0 || bytes.byteLength < minBytes || bytes.byteLength > MAX_MEDIA_BYTES) {
      return undefined;
    }

    // Detect MIME from extension OR magic bytes
    const mime =
      detectImageMimeFromPath(entry.name) ?? sniffImageMimeFromBytes(bytes);
    if (!mime || !isSafeImageMime(mime)) {
      return undefined;
    }

    const fileName = entry.name.split('/').pop() ?? `bg-${mediaAssets.length + 1}`;
    const id = `pptx-bg-${Date.now()}-${mediaAssets.length + 1}-${Math.random().toString(36).slice(2, 6)}`;
    mediaAssets.push({ id, mime, bytes, fileName });
    mediaIdByZipPath.set(normKey, id);
    return id;
  };

  const extractSafeImageAsset = async (
    baseDir: string,
    target: string
  ): Promise<string | undefined> => {
    if (/^https?:\/\//i.test(target)) return undefined;
    const zipPath = resolveRelativeTarget(baseDir, target);
    return extractSafeImageByZipPath(zipPath, 0);
  };

  type ResolvedBg = {
    mediaId?: string;
    gradient?: string;
    color?: string;
    isBgRef?: boolean;
  };

  const resolveBackgroundForLayer = async (
    xmlPath: string,
    xmlContent: string,
    isMasterOrLayout: boolean
  ): Promise<ResolvedBg | null> => {
    const parts = xmlPath.split('/');
    parts.pop();
    const baseDir = parts.join('/');
    const rels = await getCachedRels(xmlPath);

    const bgSpec = extractBackgroundSpec(xmlContent, themeColors, themeXml);

    // 1) Explicit <p:bg><p:bgPr><a:blipFill> image always wins
    if (bgSpec?.kind === 'image') {
      const target = rels.get(bgSpec.rId);
      if (target) {
        const mediaId = await extractSafeImageAsset(baseDir, target);
        if (mediaId) return { mediaId };
      }
    }

    // 2) Full-bleed <p:pic> OR <p:sp> with <a:blipFill> beats plain solid/bgRef
    const fullBleedRId = extractFullBleedPictureRId(
      xmlContent,
      slideSize.cx,
      slideSize.cy,
      isMasterOrLayout
    );
    if (fullBleedRId) {
      const target = rels.get(fullBleedRId);
      if (target) {
        const mediaId = await extractSafeImageAsset(baseDir, target);
        if (mediaId) return { mediaId };
      }
    }

    // 3) Gradient fill
    if (bgSpec?.kind === 'gradient') {
      return { gradient: bgSpec.css };
    }

    // 4) Solid fill or bgRef fallback
    if (bgSpec?.kind === 'solid') {
      return { color: bgSpec.color, isBgRef: bgSpec.isBgRef };
    }

    return null;
  };

  const resolveSlideBackgroundStyle = async (
    slidePath: string,
    slideXml: string
  ): Promise<ResolvedBg | null> => {
    const candidates: ResolvedBg[] = [];

    // 1) Slide itself
    const fromSlide = await resolveBackgroundForLayer(slidePath, slideXml, false);
    if (fromSlide?.mediaId) return fromSlide;
    if (fromSlide) candidates.push(fromSlide);

    // 2) Slide layout (<p:sldLayout>)
    const slideRels = await getCachedRels(slidePath);
    let layoutPath: string | null = null;
    for (const target of slideRels.values()) {
      if (/slideLayout/i.test(target)) {
        layoutPath = resolveRelativeTarget('ppt/slides', target);
        break;
      }
    }
    if (layoutPath) {
      const layoutXml = await getCachedXml(layoutPath);
      if (layoutXml) {
        const fromLayout = await resolveBackgroundForLayer(layoutPath, layoutXml, true);
        if (fromLayout?.mediaId) return fromLayout;
        if (fromLayout) candidates.push(fromLayout);

        // 3) Slide master (<p:sldMaster>)
        const layoutRels = await getCachedRels(layoutPath);
        let masterPath: string | null = null;
        for (const target of layoutRels.values()) {
          if (/slideMaster/i.test(target)) {
            masterPath = resolveRelativeTarget('ppt/slideLayouts', target);
            break;
          }
        }
        if (masterPath) {
          const masterXml = await getCachedXml(masterPath);
          if (masterXml) {
            const fromMaster = await resolveBackgroundForLayer(
              masterPath,
              masterXml,
              true
            );
            if (fromMaster?.mediaId) return fromMaster;
            if (fromMaster) candidates.push(fromMaster);
          }
        }
      }
    }

    // Prefer explicit non-bgRef gradient or solid color over generic bgRef
    const explicitGradient = candidates.find((c) => c.gradient);
    if (explicitGradient) return explicitGradient;
    const explicitSolid = candidates.find((c) => c.color && !c.isBgRef);
    if (explicitSolid) return explicitSolid;
    return candidates[0] ?? null;
  };

  const slides: SermonSlide[] = [];
  const deckUniqueRefs: string[] = [];
  const seenDeckRefs = new Set<string>();
  let totalReferences = 0;

  for (let i = 0; i < slidePaths.length; i += 1) {
    const slidePath = slidePaths[i];
    const slideXml = await getCachedXml(slidePath);
    if (!slideXml) continue;

    let notesXml: string | null = null;
    const slideRels = await getCachedRels(slidePath);
    for (const target of slideRels.values()) {
      if (/notesSlide/i.test(target)) {
        const notesPath = resolveRelativeTarget('ppt/slides', target);
        notesXml = await getCachedXml(notesPath);
        break;
      }
    }

    const slide = parseSlideXml(slideXml, i + 1, notesXml ?? undefined, themeColors);

    const resolvedBg = await resolveSlideBackgroundStyle(slidePath, slideXml);
    if (resolvedBg) {
      const nextStyle: SlideStyle = { ...(slide.style ?? {}) };
      if (resolvedBg.mediaId) {
        nextStyle.backgroundMediaId = resolvedBg.mediaId;
        nextStyle.backgroundScrim = DEFAULT_SCRIM_PERCENT;
      } else if (resolvedBg.gradient) {
        nextStyle.backgroundGradient = resolvedBg.gradient;
      } else if (resolvedBg.color) {
        nextStyle.backgroundColor = resolvedBg.color;
      }
      slide.style = nextStyle;
    }

    // Pre-resolve all inline image rIds inside this slide so exact layout rendering
    // displays every embedded PowerPoint photo/icon in its original position.
    const slideMediaMap = new Map<string, string>();
    const blipRIdRegex = /<a:blip\b[^>]*\br:(?:embed|link)="([^"]+)"/gi;
    let bm: RegExpExecArray | null;
    while ((bm = blipRIdRegex.exec(slideXml)) !== null) {
      const rId = bm[1];
      if (slideMediaMap.has(rId)) continue;
      const target = slideRels.get(rId);
      if (!target) continue;
      const mediaId = await extractSafeImageAsset('ppt/slides', target);
      if (mediaId) {
        slideMediaMap.set(rId, mediaId);
      }
    }

    // Only skip a full-bleed slide-level image if it was actually promoted to background
    const slideFullBleedRId = resolvedBg?.mediaId
      ? extractFullBleedPictureRId(slideXml, slideSize.cx, slideSize.cy, false)
      : null;
    const skipRId =
      slideFullBleedRId && slideMediaMap.get(slideFullBleedRId) === resolvedBg?.mediaId
        ? slideFullBleedRId
        : null;

    const layout = extractSlideLayout({
      slideXml,
      slideCx: slideSize.cx,
      slideCy: slideSize.cy,
      themeColors,
      backgroundColor: resolvedBg?.color,
      backgroundGradient: resolvedBg?.gradient,
      backgroundMediaId: resolvedBg?.mediaId,
      skipFullBleedRId: skipRId,
      resolveMediaRId: (rId) => slideMediaMap.get(rId),
    });
    if (layout) {
      slide.layout = layout;
    }

    slides.push(slide);

    totalReferences += slide.references.length;
    for (const ref of slide.references) {
      if (!seenDeckRefs.has(ref)) {
        seenDeckRefs.add(ref);
        deckUniqueRefs.push(ref);
      }
    }
  }

  // Also scan ppt/media/* so EVERY safe raster image embedded in the .pptx
  // is available inside the slide editor's "Ảnh từ tệp PPTX" gallery!
  const mediaEntries = Object.keys(zip.files)
    .filter((name) => /^ppt\/media\//i.test(name) && !zip.files[name].dir)
    .sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));

  for (const mediaPath of mediaEntries) {
    if (mediaAssets.length >= MAX_GALLERY_ASSETS) break;
    await extractSafeImageByZipPath(mediaPath, 1024);
  }

  const coreTitle = coreXml ? extractTagValue(coreXml, 'dc:title') : '';
  const coreCreator = coreXml ? extractTagValue(coreXml, 'dc:creator') : '';
  const fileTitle = stripExtension(fileName);
  const firstSlideTitle = slides[0]?.title ?? '';

  const title =
    (firstSlideTitle && !/^Trang \d+$/.test(firstSlideTitle)
      ? firstSlideTitle
      : '') ||
    coreTitle ||
    fileTitle ||
    'Bài giảng từ PowerPoint';

  return {
    title,
    speaker: coreCreator || 'Diễn giả',
    fileName,
    slides,
    totalReferences,
    uniqueReferences: deckUniqueRefs,
    mediaAssets,
  };
}

export function buildSermonFromPptx(
  deck: ParsedPptxDeck,
  customTitle?: string,
  customSpeaker?: string
): Sermon {
  const title = (customTitle?.trim() || deck.title).trim();
  const speaker = (customSpeaker?.trim() || deck.speaker).trim();
  const mainReference = deck.uniqueReferences[0] ?? '';

  const contentBlocks = deck.slides.map((slide) => {
    const lines = [`## ${slide.index}. ${slide.title}`];
    if (slide.body.length > 0) {
      lines.push(slide.body.join('\n\n'));
    }
    if (slide.notes) {
      lines.push(`Ghi chú: ${slide.notes}`);
    }
    return lines.join('\n\n');
  });

  const dateLabel = new Intl.DateTimeFormat('vi-VN', {
    weekday: 'long',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  }).format(new Date());

  const mediaRefs: SlideMediaRef[] = deck.mediaAssets.map((a, idx) => ({
    id: a.id,
    label: a.fileName || `Ảnh ${idx + 1}`,
  }));

  const summary =
    deck.uniqueReferences.length > 0
      ? `Nhập từ ${deck.fileName} · ${deck.slides.length} trang chiếu · Phát hiện ${deck.uniqueReferences.length} địa chỉ Kinh Thánh tự động liên kết.`
      : `Nhập từ ${deck.fileName} · ${deck.slides.length} trang chiếu.`;

  return {
    id: `pptx-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    title,
    speaker,
    date: dateLabel,
    mainReference,
    summary,
    content: contentBlocks.join('\n\n'),
    slides: deck.slides,
    mediaRefs: mediaRefs.length > 0 ? mediaRefs : undefined,
    sourceFileName: deck.fileName,
    updatedAt: Date.now(),
  };
}

import type {
  SlideLayout,
  SlideLayoutElement,
  SlideLayoutImageElement,
  SlideLayoutParagraph,
  SlideLayoutRun,
  SlideLayoutShapeElement,
  SlideLayoutShapePreset,
  SlideLayoutTableCell,
  SlideLayoutTableElement,
  SlideLayoutTableRow,
  SlideTextAlign,
  SlideVerticalAlign,
} from '../types/bible';
import {
  clampFloat,
  clampNumber,
  mapPptxFontToKey,
  sanitizeGradientCss,
  sanitizeHexColor,
} from './slideStyles';

const EMU_PER_PT = 12700;
const MAX_LAYOUT_ELEMENTS = 180;
const MAX_TABLE_ROWS = 40;
const MAX_TABLE_COLS = 20;

export interface XmlNodeMatch {
  tag: string;
  attrs: string;
  inner: string;
  full: string;
}

export interface ColorWithOpacity {
  color: string;
  opacity?: number;
}

interface CoordSpace {
  // Target rectangle on slide in % (0..100)
  xPct: number;
  yPct: number;
  wPct: number;
  hPct: number;
  // Child coordinate space inside this container (EMU)
  chOffX: number;
  chOffY: number;
  chExtX: number;
  chExtY: number;
}

function decodeEntities(raw: string): string {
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

/**
 * Lightweight depth-aware XML direct-child element extractor.
 * Correctly handles nested tags with the same name (e.g. <p:grpSp> inside <p:grpSp>).
 */
export function extractDirectChildren(xml: string, allowedTags?: Set<string>): XmlNodeMatch[] {
  const results: XmlNodeMatch[] = [];
  let i = 0;
  const len = xml.length;

  while (i < len) {
    const lt = xml.indexOf('<', i);
    if (lt === -1) break;

    const nextChar = xml[lt + 1];
    // Skip comments, processing instructions, CDATA, and stray closing tags
    if (nextChar === '!' || nextChar === '?') {
      const commentEnd = xml.startsWith('<!--', lt)
        ? xml.indexOf('-->', lt + 4)
        : xml.indexOf('>', lt + 2);
      if (commentEnd === -1) break;
      i = xml.startsWith('<!--', lt) ? commentEnd + 3 : commentEnd + 1;
      continue;
    }
    if (nextChar === '/') {
      const gt = xml.indexOf('>', lt + 2);
      if (gt === -1) break;
      i = gt + 1;
      continue;
    }

    // Read opening tag name
    const nameMatch = xml.slice(lt + 1, lt + 80).match(/^([A-Za-z0-9_:-]+)/);
    if (!nameMatch) {
      i = lt + 1;
      continue;
    }
    const tag = nameMatch[1];
    const openEnd = findTagEnd(xml, lt + 1 + tag.length);
    if (openEnd === -1) break;

    const rawAttrs = xml.slice(lt + 1 + tag.length, openEnd);
    const selfClosing = rawAttrs.trimEnd().endsWith('/');
    const attrs = selfClosing ? rawAttrs.trimEnd().slice(0, -1) : rawAttrs;

    if (selfClosing) {
      if (!allowedTags || allowedTags.has(tag)) {
        results.push({ tag, attrs, inner: '', full: xml.slice(lt, openEnd + 1) });
      }
      i = openEnd + 1;
      continue;
    }

    // Scan forward counting nested tags with identical name
    let depth = 1;
    let cursor = openEnd + 1;
    let closeStart = -1;
    let closeEnd = -1;

    while (cursor < len && depth > 0) {
      const nextLt = xml.indexOf('<', cursor);
      if (nextLt === -1) break;
      if (xml.startsWith('<!--', nextLt)) {
        const cEnd = xml.indexOf('-->', nextLt + 4);
        cursor = cEnd === -1 ? len : cEnd + 3;
        continue;
      }
      const isClose = xml[nextLt + 1] === '/';
      const scanStart = isClose ? nextLt + 2 : nextLt + 1;
      if (xml.startsWith(tag, scanStart)) {
        const afterName = xml[scanStart + tag.length] ?? '';
        if (afterName === '>' || afterName === '/' || /\s/.test(afterName)) {
          const endGt = findTagEnd(xml, scanStart + tag.length);
          if (endGt === -1) break;
          if (isClose) {
            depth -= 1;
            if (depth === 0) {
              closeStart = nextLt;
              closeEnd = endGt;
              break;
            }
          } else {
            const innerAttrs = xml.slice(scanStart + tag.length, endGt);
            if (!innerAttrs.trimEnd().endsWith('/')) {
              depth += 1;
            }
          }
          cursor = endGt + 1;
          continue;
        }
      }
      cursor = nextLt + 1;
    }

    if (closeStart !== -1 && closeEnd !== -1) {
      if (!allowedTags || allowedTags.has(tag)) {
        results.push({
          tag,
          attrs,
          inner: xml.slice(openEnd + 1, closeStart),
          full: xml.slice(lt, closeEnd + 1),
        });
      }
      i = closeEnd + 1;
    } else {
      i = openEnd + 1;
    }
  }

  return results;
}

function findTagEnd(xml: string, start: number): number {
  let quote: string | null = null;
  for (let i = start; i < xml.length; i += 1) {
    const ch = xml[i];
    if (quote) {
      if (ch === quote) quote = null;
    } else if (ch === '"' || ch === "'") {
      quote = ch;
    } else if (ch === '>') {
      return i;
    }
  }
  return -1;
}

function findFirstChild(xml: string, tag: string): XmlNodeMatch | null {
  const list = extractDirectChildren(xml, new Set([tag]));
  return list[0] ?? null;
}

function parseIntAttr(attrs: string, name: string): number | undefined {
  const re = new RegExp(`\\b${name}="(-?\\d+)"`, 'i');
  const m = attrs.match(re);
  if (!m) return undefined;
  const val = Number.parseInt(m[1], 10);
  return Number.isFinite(val) ? val : undefined;
}

function parseStrAttr(attrs: string, name: string): string | undefined {
  const re = new RegExp(`\\b${name}="([^"]*)"`, 'i');
  const m = attrs.match(re);
  return m ? decodeEntities(m[1]) : undefined;
}

function applyLuminanceMods(hex: string, colorXml: string): string {
  const lumModMatch = colorXml.match(/<a:lumMod\b[^>]*\bval="(\d+)"/i);
  const lumOffMatch = colorXml.match(/<a:lumOff\b[^>]*\bval="(-?\d+)"/i);
  const tintMatch = colorXml.match(/<a:tint\b[^>]*\bval="(\d+)"/i);
  const shadeMatch = colorXml.match(/<a:shade\b[^>]*\bval="(\d+)"/i);
  if (!lumModMatch && !lumOffMatch && !tintMatch && !shadeMatch) return hex;

  const clean = hex.replace('#', '');
  if (clean.length !== 6) return hex;
  let r = Number.parseInt(clean.slice(0, 2), 16);
  let g = Number.parseInt(clean.slice(2, 4), 16);
  let b = Number.parseInt(clean.slice(4, 6), 16);

  if (lumModMatch) {
    const f = Number.parseInt(lumModMatch[1], 10) / 100000;
    r = Math.round(r * f);
    g = Math.round(g * f);
    b = Math.round(b * f);
  }
  if (lumOffMatch) {
    const off = (Number.parseInt(lumOffMatch[1], 10) / 100000) * 255;
    r = Math.round(r + off);
    g = Math.round(g + off);
    b = Math.round(b + off);
  }
  if (tintMatch) {
    const f = Number.parseInt(tintMatch[1], 10) / 100000;
    r = Math.round(r + (255 - r) * (1 - f));
    g = Math.round(g + (255 - g) * (1 - f));
    b = Math.round(b + (255 - b) * (1 - f));
  }
  if (shadeMatch) {
    const f = Number.parseInt(shadeMatch[1], 10) / 100000;
    r = Math.round(r * f);
    g = Math.round(g * f);
    b = Math.round(b * f);
  }

  const clampByte = (n: number) =>
    Math.max(0, Math.min(255, n)).toString(16).padStart(2, '0');
  return `#${clampByte(r)}${clampByte(g)}${clampByte(b)}`.toUpperCase();
}

export function resolveColorWithOpacity(
  xmlFragment: string,
  themeColors: Record<string, string>
): ColorWithOpacity | null {
  const srgb = findFirstChild(xmlFragment, 'a:srgbClr') ?? xmlFragment.match(/<a:srgbClr\b([^>]*?)(?:\/>|>([\s\S]*?)<\/a:srgbClr>)/i);
  let baseHex: string | undefined;
  let modXml = '';

  const srgbNode = xmlFragment.match(/<a:srgbClr\b([^>]*?)(?:\/>|>([\s\S]*?)<\/a:srgbClr>)/i);
  if (srgbNode) {
    const val = parseStrAttr(srgbNode[1], 'val');
    baseHex = val ? sanitizeHexColor(val) : undefined;
    modXml = srgbNode[2] ?? '';
  }

  if (!baseHex) {
    const sysNode = xmlFragment.match(/<a:sysClr\b([^>]*?)(?:\/>|>([\s\S]*?)<\/a:sysClr>)/i);
    if (sysNode) {
      const val = parseStrAttr(sysNode[1], 'lastClr');
      baseHex = val ? sanitizeHexColor(val) : undefined;
      modXml = sysNode[2] ?? '';
    }
  }

  if (!baseHex) {
    const schemeNode = xmlFragment.match(/<a:schemeClr\b([^>]*?)(?:\/>|>([\s\S]*?)<\/a:schemeClr>)/i);
    if (schemeNode) {
      const key = (parseStrAttr(schemeNode[1], 'val') ?? '').toLowerCase();
      const mapped = themeColors[key];
      baseHex = mapped ? sanitizeHexColor(mapped) : undefined;
      modXml = schemeNode[2] ?? '';
    }
  }

  if (!baseHex) {
    void srgb;
    return null;
  }

  const finalHex = applyLuminanceMods(baseHex, modXml);
  const alphaMatch = modXml.match(/<a:alpha\b[^>]*\bval="(\d+)"/i);
  const opacity = alphaMatch
    ? clampFloat(Number.parseInt(alphaMatch[1], 10) / 100000, 0, 1)
    : undefined;

  return opacity !== undefined && opacity < 1
    ? { color: finalHex, opacity }
    : { color: finalHex };
}

export function hexWithOpacity(hex?: string, opacity?: number): string | undefined {
  if (!hex) return undefined;
  const safe = sanitizeHexColor(hex);
  if (!safe) return undefined;
  if (opacity === undefined || opacity >= 0.999) return safe;
  const clean = safe.replace('#', '');
  const r = Number.parseInt(clean.slice(0, 2), 16);
  const g = Number.parseInt(clean.slice(2, 4), 16);
  const b = Number.parseInt(clean.slice(4, 6), 16);
  const a = clampFloat(opacity, 0, 1).toFixed(3);
  return `rgba(${r}, ${g}, ${b}, ${a})`;
}

function parseLinearGradientCss(
  gradXml: string,
  themeColors: Record<string, string>
): string | undefined {
  const gsRegex = /<a:gs\b([^>]*)>([\s\S]*?)<\/a:gs>/gi;
  const stops: Array<{ pos: number; cssColor: string }> = [];
  let m: RegExpExecArray | null;
  while ((m = gsRegex.exec(gradXml)) !== null) {
    const rawPos = parseIntAttr(m[1], 'pos') ?? 0;
    const pct = clampNumber(rawPos / 1000, 0, 100);
    const col = resolveColorWithOpacity(m[2], themeColors);
    if (col) {
      stops.push({
        pos: pct,
        cssColor: hexWithOpacity(col.color, col.opacity) ?? col.color,
      });
    }
  }
  if (stops.length < 2) return undefined;
  stops.sort((a, b) => a.pos - b.pos);
  const linMatch = gradXml.match(/<a:lin\b[^>]*\bang="(-?\d+)"/i);
  const ooxmlDeg = linMatch ? Number.parseInt(linMatch[1], 10) / 60000 : 90;
  const cssDeg = Math.round(((ooxmlDeg + 90) % 360 + 360) % 360);
  const cssStops = stops
    .slice(0, 6)
    .map((s) => `${s.cssColor} ${s.pos}%`)
    .join(', ');
  return sanitizeGradientCss(`linear-gradient(${cssDeg}deg, ${cssStops})`);
}

function parseXfrmBox(
  xfrmXml: string | null,
  space: CoordSpace
): {
  x: number;
  y: number;
  w: number;
  h: number;
  rotationDeg?: number;
  flipH?: boolean;
  flipV?: boolean;
  offX: number;
  offY: number;
  extX: number;
  extY: number;
} | null {
  if (!xfrmXml) return null;
  const offMatch = xfrmXml.match(/<a:off\b([^>]*)\/?>/i);
  const extMatch = xfrmXml.match(/<a:ext\b([^>]*)\/?>/i);
  if (!offMatch || !extMatch) return null;

  const offX = parseIntAttr(offMatch[1], 'x') ?? 0;
  const offY = parseIntAttr(offMatch[1], 'y') ?? 0;
  const extX = parseIntAttr(extMatch[1], 'cx') ?? 0;
  const extY = parseIntAttr(extMatch[1], 'cy') ?? 0;

  if (space.chExtX <= 0 || space.chExtY <= 0) return null;

  const x = space.xPct + ((offX - space.chOffX) / space.chExtX) * space.wPct;
  const y = space.yPct + ((offY - space.chOffY) / space.chExtY) * space.hPct;
  const w = (extX / space.chExtX) * space.wPct;
  const h = (extY / space.chExtY) * space.hPct;

  const openAttrs = xfrmXml.match(/<a:xfrm\b([^>]*)>/i)?.[1] ?? '';
  const rotRaw = parseIntAttr(openAttrs, 'rot');
  const rotationDeg =
    rotRaw !== undefined && rotRaw !== 0 ? Math.round((rotRaw / 60000) * 100) / 100 : undefined;
  const flipH = /\bflipH="(?:1|true)"/i.test(openAttrs) || undefined;
  const flipV = /\bflipV="(?:1|true)"/i.test(openAttrs) || undefined;

  return { x, y, w, h, rotationDeg, flipH, flipV, offX, offY, extX, extY };
}

function mapAlign(algn?: string): SlideTextAlign | undefined {
  switch ((algn ?? '').toLowerCase()) {
    case 'l':
      return 'left';
    case 'ctr':
      return 'center';
    case 'r':
      return 'right';
    case 'just':
    case 'dist':
      return 'justify';
    default:
      return undefined;
  }
}

function mapVerticalAlign(anchor?: string): SlideVerticalAlign | undefined {
  switch ((anchor ?? '').toLowerCase()) {
    case 't':
      return 'top';
    case 'ctr':
      return 'middle';
    case 'b':
      return 'bottom';
    default:
      return undefined;
  }
}

function mapPresetGeometry(prst?: string): SlideLayoutShapePreset {
  const p = (prst ?? '').toLowerCase();
  if (p === 'rect' || p === 'snip1rect' || p === 'snip2samerect') return 'rect';
  if (p === 'roundrect' || p === 'round1rect' || p === 'round2samerect') return 'roundRect';
  if (p === 'ellipse' || p === 'oval') return 'ellipse';
  if (p === 'line' || p === 'straightconnector1') return 'line';
  if (p === 'triangle' || p === 'rttriangle') return 'triangle';
  return 'other';
}

function extractRunStyle(
  rPrAttrs: string,
  rPrInner: string,
  themeColors: Record<string, string>
): Omit<SlideLayoutRun, 'text'> {
  const style: Omit<SlideLayoutRun, 'text'> = {};
  const szRaw = parseIntAttr(rPrAttrs, 'sz');
  if (szRaw !== undefined && szRaw > 0) {
    style.sizePt = clampFloat(szRaw / 100, 6, 200);
  }
  const bAttr = parseStrAttr(rPrAttrs, 'b');
  if (bAttr === '1' || bAttr === 'true') style.bold = true;
  else if (bAttr === '0' || bAttr === 'false') style.bold = false;

  const iAttr = parseStrAttr(rPrAttrs, 'i');
  if (iAttr === '1' || iAttr === 'true') style.italic = true;
  else if (iAttr === '0' || iAttr === 'false') style.italic = false;

  const uAttr = parseStrAttr(rPrAttrs, 'u');
  if (uAttr && uAttr !== 'none') style.underline = true;

  const strikeAttr = parseStrAttr(rPrAttrs, 'strike');
  if (strikeAttr && strikeAttr !== 'noStrike') style.strike = true;

  if (rPrInner) {
    const solidFill = findFirstChild(rPrInner, 'a:solidFill');
    if (solidFill) {
      const col = resolveColorWithOpacity(solidFill.inner, themeColors);
      if (col) {
        style.color = col.color;
        if (col.opacity !== undefined) style.opacity = col.opacity;
      }
    }
    const latin = rPrInner.match(/<a:latin\b[^>]*\btypeface="([^"]+)"/i);
    if (latin) {
      const mapped = mapPptxFontToKey(latin[1]);
      if (mapped) style.fontFamily = mapped;
    }
  }
  return style;
}

function parseParagraphs(
  containerXml: string,
  themeColors: Record<string, string>
): SlideLayoutParagraph[] {
  const pNodes = extractDirectChildren(containerXml, new Set(['a:p']));
  const paragraphs: SlideLayoutParagraph[] = [];

  for (const pNode of pNodes) {
    const pPrNode = findFirstChild(pNode.inner, 'a:pPr');
    let align: SlideTextAlign | undefined;
    let lineHeight: number | undefined;
    let spaceBeforePt: number | undefined;
    let spaceAfterPt: number | undefined;
    let level: number | undefined;
    let bulletChar: string | undefined;
    let defRunStyle: Omit<SlideLayoutRun, 'text'> = {};

    if (pPrNode) {
      align = mapAlign(parseStrAttr(pPrNode.attrs, 'algn'));
      const lvl = parseIntAttr(pPrNode.attrs, 'lvl');
      if (lvl !== undefined && lvl > 0) level = clampNumber(lvl, 0, 5);

      const lnSpc = findFirstChild(pPrNode.inner, 'a:lnSpc');
      if (lnSpc) {
        const spcPct = lnSpc.inner.match(/<a:spcPct\b[^>]*\bval="(\d+)"/i);
        if (spcPct) {
          lineHeight = clampFloat(Number.parseInt(spcPct[1], 10) / 100000, 0.9, 2.5);
        }
      }

      const spcBef = findFirstChild(pPrNode.inner, 'a:spcBef');
      if (spcBef) {
        const spcPts = spcBef.inner.match(/<a:spcPts\b[^>]*\bval="(\d+)"/i);
        if (spcPts) spaceBeforePt = clampFloat(Number.parseInt(spcPts[1], 10) / 100, 0, 80);
      }

      const spcAft = findFirstChild(pPrNode.inner, 'a:spcAft');
      if (spcAft) {
        const spcPts = spcAft.inner.match(/<a:spcPts\b[^>]*\bval="(\d+)"/i);
        if (spcPts) spaceAfterPt = clampFloat(Number.parseInt(spcPts[1], 10) / 100, 0, 80);
      }

      const buNone = /<a:buNone\b/i.test(pPrNode.inner);
      if (!buNone) {
        const buCharMatch = pPrNode.inner.match(/<a:buChar\b[^>]*\bchar="([^"]+)"/i);
        if (buCharMatch) {
          bulletChar = decodeEntities(buCharMatch[1]);
        } else if (/<a:buAutoNum\b/i.test(pPrNode.inner)) {
          bulletChar = '•';
        }
      }

      const defRPr = findFirstChild(pPrNode.inner, 'a:defRPr');
      if (defRPr) {
        defRunStyle = extractRunStyle(defRPr.attrs, defRPr.inner, themeColors);
      }
    }

    const runs: SlideLayoutRun[] = [];
    const childNodes = extractDirectChildren(
      pNode.inner,
      new Set(['a:r', 'a:br', 'a:fld'])
    );
    for (const ch of childNodes) {
      if (ch.tag === 'a:br') {
        runs.push({ text: '\n' });
        continue;
      }
      const rPr = findFirstChild(ch.inner, 'a:rPr');
      const tNode = findFirstChild(ch.inner, 'a:t');
      if (!tNode) continue;
      const text = decodeEntities(tNode.inner);
      if (!text) continue;
      const runStyle = rPr
        ? extractRunStyle(rPr.attrs, rPr.inner, themeColors)
        : {};
      runs.push({
        ...defRunStyle,
        ...runStyle,
        text,
      });
    }

    if (runs.length > 0) {
      paragraphs.push({
        align,
        lineHeight,
        spaceBeforePt,
        spaceAfterPt,
        level,
        bulletChar,
        runs,
      });
    }
  }

  return paragraphs;
}

function parseSpElement(
  spInner: string,
  id: string,
  space: CoordSpace,
  themeColors: Record<string, string>,
  skipFullBleedRId?: string | null
): SlideLayoutShapeElement | null {
  const spPr = findFirstChild(spInner, 'p:spPr');
  if (!spPr) return null;

  // If this shape is a full-bleed blipFill image that was already promoted to background, skip!
  const blipInSp = spPr.inner.match(/<a:blip\b[^>]*\br:(?:embed|link)="([^"]+)"/i);
  if (blipInSp && skipFullBleedRId && blipInSp[1] === skipFullBleedRId) {
    return null;
  }

  const xfrm = findFirstChild(spPr.inner, 'a:xfrm');
  const box = parseXfrmBox(xfrm ? xfrm.full : null, space);
  if (!box || box.w <= 0 || box.h <= 0) return null;

  const prstMatch = spPr.inner.match(/<a:prstGeom\b[^>]*\bprst="([^"]+)"/i);
  const preset = mapPresetGeometry(prstMatch?.[1]);

  let borderRadiusPct: number | undefined;
  if (preset === 'roundRect') {
    const adjMatch = spPr.inner.match(/<a:gd\b[^>]*\bfmla="val\s+(\d+)"/i);
    if (adjMatch) {
      const adj = clampNumber(Number.parseInt(adjMatch[1], 10) / 1000, 0, 50);
      borderRadiusPct = adj;
    } else {
      borderRadiusPct = 14;
    }
  }

  let fillColor: string | undefined;
  let fillOpacity: number | undefined;
  let fillGradient: string | undefined;

  const hasExplicitNoFill = Boolean(findFirstChild(spPr.inner, 'a:noFill'));
  if (!hasExplicitNoFill) {
    const solidFill = findFirstChild(spPr.inner, 'a:solidFill');
    if (solidFill) {
      const col = resolveColorWithOpacity(solidFill.inner, themeColors);
      if (col) {
        fillColor = col.color;
        fillOpacity = col.opacity;
      }
    } else {
      const gradFill = findFirstChild(spPr.inner, 'a:gradFill');
      if (gradFill) {
        fillGradient = parseLinearGradientCss(gradFill.inner, themeColors);
      }
    }
  }

  let strokeColor: string | undefined;
  let strokeOpacity: number | undefined;
  let strokeWidthPt: number | undefined;
  const lnNode = findFirstChild(spPr.inner, 'a:ln');
  if (lnNode && !findFirstChild(lnNode.inner, 'a:noFill')) {
    const lnSolid = findFirstChild(lnNode.inner, 'a:solidFill');
    if (lnSolid) {
      const col = resolveColorWithOpacity(lnSolid.inner, themeColors);
      if (col) {
        strokeColor = col.color;
        strokeOpacity = col.opacity;
        const wEmu = parseIntAttr(lnNode.attrs, 'w');
        strokeWidthPt = wEmu ? clampFloat(wEmu / EMU_PER_PT, 0.5, 24) : 1;
      }
    }
  }

  const txBody = findFirstChild(spInner, 'p:txBody') ?? findFirstChild(spInner, 'a:txBody');
  let verticalAlign: SlideVerticalAlign | undefined;
  let paddingPt: SlideLayoutShapeElement['paddingPt'];
  let paragraphs: SlideLayoutParagraph[] | undefined;

  if (txBody) {
    const bodyPr = findFirstChild(txBody.inner, 'a:bodyPr');
    if (bodyPr) {
      verticalAlign = mapVerticalAlign(parseStrAttr(bodyPr.attrs, 'anchor'));
      const lIns = parseIntAttr(bodyPr.attrs, 'lIns');
      const rIns = parseIntAttr(bodyPr.attrs, 'rIns');
      const tIns = parseIntAttr(bodyPr.attrs, 'tIns');
      const bIns = parseIntAttr(bodyPr.attrs, 'bIns');
      paddingPt = {
        left: lIns !== undefined ? clampFloat(lIns / EMU_PER_PT, 0, 80) : 7.2,
        right: rIns !== undefined ? clampFloat(rIns / EMU_PER_PT, 0, 80) : 7.2,
        top: tIns !== undefined ? clampFloat(tIns / EMU_PER_PT, 0, 80) : 3.6,
        bottom: bIns !== undefined ? clampFloat(bIns / EMU_PER_PT, 0, 80) : 3.6,
      };
    }
    const parsedParas = parseParagraphs(txBody.inner, themeColors);
    if (parsedParas.length > 0) {
      paragraphs = parsedParas;
    }
  }

  // Skip completely invisible empty shapes
  if (!fillColor && !fillGradient && !strokeColor && (!paragraphs || paragraphs.length === 0)) {
    return null;
  }

  return {
    id,
    kind: 'shape',
    x: round2(box.x),
    y: round2(box.y),
    w: round2(box.w),
    h: round2(box.h),
    rotationDeg: box.rotationDeg,
    flipH: box.flipH,
    flipV: box.flipV,
    preset,
    fillColor,
    fillOpacity,
    fillGradient,
    strokeColor,
    strokeWidthPt,
    strokeOpacity,
    borderRadiusPct,
    verticalAlign,
    paddingPt,
    paragraphs,
  };
}

function parsePicElement(
  picInner: string,
  id: string,
  space: CoordSpace,
  resolveMediaRId: (rId: string) => string | undefined,
  skipFullBleedRId?: string | null
): SlideLayoutImageElement | null {
  const blipFill = findFirstChild(picInner, 'p:blipFill');
  if (!blipFill) return null;

  const blipMatch = blipFill.inner.match(/<a:blip\b([^>]*?)(?:\/>|>([\s\S]*?)<\/a:blip>)/i);
  if (!blipMatch) return null;

  const rId =
    parseStrAttr(blipMatch[1], 'r:embed') ?? parseStrAttr(blipMatch[1], 'r:link');
  if (!rId) return null;
  if (skipFullBleedRId && rId === skipFullBleedRId) return null;

  const mediaId = resolveMediaRId(rId);
  if (!mediaId) return null;

  const spPr = findFirstChild(picInner, 'p:spPr');
  if (!spPr) return null;
  const xfrm = findFirstChild(spPr.inner, 'a:xfrm');
  const box = parseXfrmBox(xfrm ? xfrm.full : null, space);
  if (!box || box.w <= 0 || box.h <= 0) return null;

  let opacity: number | undefined;
  const alphaMod = (blipMatch[2] ?? '').match(/<a:alphaModFix\b[^>]*\bamt="(\d+)"/i);
  if (alphaMod) {
    const val = clampFloat(Number.parseInt(alphaMod[1], 10) / 100000, 0, 1);
    if (val < 1) opacity = val;
  }

  let crop: SlideLayoutImageElement['crop'];
  const srcRect = blipFill.inner.match(/<a:srcRect\b([^>]*)\/?>/i);
  if (srcRect) {
    const l = parseIntAttr(srcRect[1], 'l');
    const t = parseIntAttr(srcRect[1], 't');
    const r = parseIntAttr(srcRect[1], 'r');
    const b = parseIntAttr(srcRect[1], 'b');
    const parsedCrop = {
      l: l && l > 0 ? clampFloat(l / 100000, 0, 0.9) : undefined,
      t: t && t > 0 ? clampFloat(t / 100000, 0, 0.9) : undefined,
      r: r && r > 0 ? clampFloat(r / 100000, 0, 0.9) : undefined,
      b: b && b > 0 ? clampFloat(b / 100000, 0, 0.9) : undefined,
    };
    if (parsedCrop.l || parsedCrop.t || parsedCrop.r || parsedCrop.b) {
      crop = parsedCrop;
    }
  }

  return {
    id,
    kind: 'image',
    x: round2(box.x),
    y: round2(box.y),
    w: round2(box.w),
    h: round2(box.h),
    rotationDeg: box.rotationDeg,
    flipH: box.flipH,
    flipV: box.flipV,
    mediaId,
    opacity,
    crop,
  };
}

function parseGraphicFrameTable(
  gfInner: string,
  id: string,
  space: CoordSpace,
  themeColors: Record<string, string>
): SlideLayoutTableElement | null {
  const tblMatch = gfInner.match(/<a:tbl\b[^>]*>([\s\S]*?)<\/a:tbl>/i);
  if (!tblMatch) return null;

  const xfrmNode = findFirstChild(gfInner, 'p:xfrm') ?? findFirstChild(gfInner, 'a:xfrm');
  const box = parseXfrmBox(xfrmNode ? xfrmNode.full : null, space);
  if (!box || box.w <= 0 || box.h <= 0) return null;

  const tblXml = tblMatch[1];
  const tblGrid = findFirstChild(tblXml, 'a:tblGrid');
  const colWidthsRaw: number[] = [];
  if (tblGrid) {
    for (const col of extractDirectChildren(tblGrid.inner, new Set(['a:gridCol'])).slice(
      0,
      MAX_TABLE_COLS
    )) {
      const w = parseIntAttr(col.attrs, 'w') ?? 1;
      colWidthsRaw.push(w > 0 ? w : 1);
    }
  }
  const totalColW = colWidthsRaw.reduce((a, b) => a + b, 0) || 1;
  const colWidthsPct = colWidthsRaw.map((w) => round2((w / totalColW) * 100));

  const trNodes = extractDirectChildren(tblXml, new Set(['a:tr'])).slice(
    0,
    MAX_TABLE_ROWS
  );
  if (trNodes.length === 0) return null;

  const rawHeights = trNodes.map((tr) => parseIntAttr(tr.attrs, 'h') ?? 0);
  const totalH = rawHeights.reduce((a, b) => a + b, 0);

  const rows: SlideLayoutTableRow[] = [];
  for (let rIdx = 0; rIdx < trNodes.length; rIdx += 1) {
    const tr = trNodes[rIdx];
    const tcNodes = extractDirectChildren(tr.inner, new Set(['a:tc'])).slice(
      0,
      MAX_TABLE_COLS
    );
    const cells: SlideLayoutTableCell[] = [];
    for (const tc of tcNodes) {
      if (/\bhMerge="(?:1|true)"/i.test(tc.attrs) || /\bvMerge="(?:1|true)"/i.test(tc.attrs)) {
        continue;
      }
      const gridSpan = parseIntAttr(tc.attrs, 'gridSpan');
      const rowSpan = parseIntAttr(tc.attrs, 'rowSpan');
      const tcPr = findFirstChild(tc.inner, 'a:tcPr');

      let fillColor: string | undefined;
      let fillOpacity: number | undefined;
      let borderColor: string | undefined;
      let verticalAlign: SlideVerticalAlign | undefined;

      if (tcPr) {
        verticalAlign = mapVerticalAlign(parseStrAttr(tcPr.attrs, 'anchor'));
        const solidFill = findFirstChild(tcPr.inner, 'a:solidFill');
        if (solidFill) {
          const col = resolveColorWithOpacity(solidFill.inner, themeColors);
          if (col) {
            fillColor = col.color;
            fillOpacity = col.opacity;
          }
        }
        const borderNode =
          findFirstChild(tcPr.inner, 'a:lnB') ?? findFirstChild(tcPr.inner, 'a:lnR');
        if (borderNode && !findFirstChild(borderNode.inner, 'a:noFill')) {
          const bFill = findFirstChild(borderNode.inner, 'a:solidFill');
          if (bFill) {
            const col = resolveColorWithOpacity(bFill.inner, themeColors);
            if (col) borderColor = col.color;
          }
        }
      }

      const txBody = findFirstChild(tc.inner, 'a:txBody');
      const paragraphs = txBody ? parseParagraphs(txBody.inner, themeColors) : [];

      cells.push({
        colSpan: gridSpan && gridSpan > 1 ? gridSpan : undefined,
        rowSpan: rowSpan && rowSpan > 1 ? rowSpan : undefined,
        fillColor,
        fillOpacity,
        borderColor,
        verticalAlign,
        paragraphs,
      });
    }
    rows.push({
      heightPct: totalH > 0 && rawHeights[rIdx] > 0 ? round2((rawHeights[rIdx] / totalH) * 100) : undefined,
      cells,
    });
  }

  return {
    id,
    kind: 'table',
    x: round2(box.x),
    y: round2(box.y),
    w: round2(box.w),
    h: round2(box.h),
    rotationDeg: box.rotationDeg,
    flipH: box.flipH,
    flipV: box.flipV,
    colWidthsPct,
    rows,
  };
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

export interface ExtractSlideLayoutOptions {
  slideXml: string;
  slideCx: number;
  slideCy: number;
  themeColors: Record<string, string>;
  backgroundColor?: string;
  backgroundGradient?: string;
  backgroundMediaId?: string;
  skipFullBleedRId?: string | null;
  resolveMediaRId: (rId: string) => string | undefined;
}

/**
 * Extracts a faithful, Z-ordered SlideLayout from a PowerPoint slide XML.
 */
export function extractSlideLayout(opts: ExtractSlideLayoutOptions): SlideLayout | undefined {
  const {
    slideXml,
    slideCx,
    slideCy,
    themeColors,
    backgroundColor,
    backgroundGradient,
    backgroundMediaId,
    skipFullBleedRId,
    resolveMediaRId,
  } = opts;

  if (slideCx <= 0 || slideCy <= 0) return undefined;

  const spTreeMatch = slideXml.match(/<p:spTree\b[^>]*>([\s\S]*?)<\/p:spTree>/i);
  if (!spTreeMatch) return undefined;

  const elements: SlideLayoutElement[] = [];
  let seq = 0;

  const rootSpace: CoordSpace = {
    xPct: 0,
    yPct: 0,
    wPct: 100,
    hPct: 100,
    chOffX: 0,
    chOffY: 0,
    chExtX: slideCx,
    chExtY: slideCy,
  };

  const walk = (containerXml: string, space: CoordSpace) => {
    const children = extractDirectChildren(
      containerXml,
      new Set(['p:sp', 'p:pic', 'p:grpSp', 'p:graphicFrame', 'p:cxnSp'])
    );
    for (const child of children) {
      if (elements.length >= MAX_LAYOUT_ELEMENTS) return;
      seq += 1;
      const id = `el-${seq}`;

      if (child.tag === 'p:grpSp') {
        const grpSpPr = findFirstChild(child.inner, 'p:grpSpPr');
        const xfrm = grpSpPr ? findFirstChild(grpSpPr.inner, 'a:xfrm') : null;
        if (!xfrm) {
          walk(child.inner, space);
          continue;
        }
        const box = parseXfrmBox(xfrm.full, space);
        if (!box) {
          walk(child.inner, space);
          continue;
        }
        const chOffMatch = xfrm.inner.match(/<a:chOff\b([^>]*)\/?>/i);
        const chExtMatch = xfrm.inner.match(/<a:chExt\b([^>]*)\/?>/i);
        const chOffX = chOffMatch ? (parseIntAttr(chOffMatch[1], 'x') ?? box.offX) : box.offX;
        const chOffY = chOffMatch ? (parseIntAttr(chOffMatch[1], 'y') ?? box.offY) : box.offY;
        const chExtX = chExtMatch ? (parseIntAttr(chExtMatch[1], 'cx') ?? box.extX) : box.extX;
        const chExtY = chExtMatch ? (parseIntAttr(chExtMatch[1], 'cy') ?? box.extY) : box.extY;

        walk(child.inner, {
          xPct: box.x,
          yPct: box.y,
          wPct: box.w,
          hPct: box.h,
          chOffX,
          chOffY,
          chExtX: chExtX > 0 ? chExtX : box.extX,
          chExtY: chExtY > 0 ? chExtY : box.extY,
        });
        continue;
      }

      if (child.tag === 'p:sp' || child.tag === 'p:cxnSp') {
        const el = parseSpElement(child.inner, id, space, themeColors, skipFullBleedRId);
        if (el) elements.push(el);
      } else if (child.tag === 'p:pic') {
        const el = parsePicElement(child.inner, id, space, resolveMediaRId, skipFullBleedRId);
        if (el) elements.push(el);
      } else if (child.tag === 'p:graphicFrame') {
        const tbl = parseGraphicFrameTable(child.inner, id, space, themeColors);
        if (tbl) elements.push(tbl);
      }
    }
  };

  walk(spTreeMatch[1], rootSpace);

  if (elements.length === 0 && !backgroundColor && !backgroundGradient && !backgroundMediaId) {
    return undefined;
  }

  return {
    widthPt: round2(slideCx / EMU_PER_PT),
    heightPt: round2(slideCy / EMU_PER_PT),
    backgroundColor,
    backgroundGradient,
    backgroundMediaId,
    elements,
  };
}

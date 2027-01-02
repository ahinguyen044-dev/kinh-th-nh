import type { Sermon, SermonSlide, SlideMediaRef } from '../types/bible';
import { extractBibleReferences } from './bibleParser.ts';

export const MAX_PDF_BYTES = 60 * 1024 * 1024; // 60 MB
export const MAX_PDF_PAGES = 120;
const TARGET_LONG_EDGE_PX = 1920;
const MAX_RENDER_SCALE = 3;

export interface PdfTextLikeItem {
  str: string;
  transform?: number[];
  hasEOL?: boolean;
}

export interface PdfMediaAsset {
  id: string;
  fileName: string;
  blob: Blob;
  mime: string;
}

export interface ParsedPdfDeck {
  title: string;
  speaker: string;
  fileName: string;
  slides: SermonSlide[];
  totalReferences: number;
  uniqueReferences: string[];
  mediaAssets: PdfMediaAsset[];
}

function stripExtension(name: string): string {
  return name.replace(/\.[^.]+$/, '').trim();
}

function createPdfMediaId(pageIndex: number): string {
  const rand = Math.random().toString(36).slice(2, 6);
  return `pdf-pg-${Date.now()}-${pageIndex}-${rand}`;
}

export function validatePdfBuffer(
  bytes: Uint8Array,
  fileName: string
): { ok: boolean; error?: string } {
  if (!/\.pdf$/i.test(fileName.trim()) && bytes.length < 5) {
    return {
      ok: false,
      error: 'Vui lòng chọn tệp PDF (.pdf) hợp lệ.',
    };
  }
  if (bytes.byteLength > MAX_PDF_BYTES) {
    return {
      ok: false,
      error: 'Tệp PDF vượt quá giới hạn 60 MB. Hãy chia nhỏ hoặc nén bớt ảnh trong tệp.',
    };
  }
  if (bytes.byteLength < 5) {
    return {
      ok: false,
      error: 'Tệp PDF rỗng hoặc bị hỏng.',
    };
  }
  // Check %PDF- signature within first 1024 bytes (per PDF spec)
  const searchLen = Math.min(bytes.byteLength, 1024);
  let hasSignature = false;
  for (let i = 0; i <= searchLen - 5; i++) {
    if (
      bytes[i] === 0x25 && // %
      bytes[i + 1] === 0x50 && // P
      bytes[i + 2] === 0x44 && // D
      bytes[i + 3] === 0x46 && // F
      bytes[i + 4] === 0x2d // -
    ) {
      hasSignature = true;
      break;
    }
  }
  if (!hasSignature) {
    return {
      ok: false,
      error: 'Không nhận diện được định dạng PDF. Vui lòng xuất lại bằng File → Save As → PDF.',
    };
  }
  return { ok: true };
}

export function computePdfRenderScale(
  pageWidthPt: number,
  pageHeightPt: number,
  targetLongEdgePx = TARGET_LONG_EDGE_PX
): number {
  const safeW = pageWidthPt > 0 ? pageWidthPt : 960;
  const safeH = pageHeightPt > 0 ? pageHeightPt : 540;
  const longEdge = Math.max(safeW, safeH);
  const raw = targetLongEdgePx / longEdge;
  return Math.min(MAX_RENDER_SCALE, Math.max(1, Number(raw.toFixed(3))));
}

/**
 * Group pdf.js text content items into readable lines ordered top-to-bottom, left-to-right.
 */
export function groupPdfTextItemsIntoLines(items: PdfTextLikeItem[]): string[] {
  const positioned: Array<{ text: string; x: number; y: number; h: number }> = [];
  for (const item of items) {
    const raw = (item.str ?? '').replace(/\s+/g, ' ');
    if (!raw.trim() && !item.hasEOL) continue;
    const t = item.transform;
    const x = t && t.length >= 6 && Number.isFinite(t[4]) ? t[4] : 0;
    const y = t && t.length >= 6 && Number.isFinite(t[5]) ? t[5] : 0;
    const h =
      t && t.length >= 4 && Number.isFinite(t[3]) ? Math.max(8, Math.abs(t[3])) : 12;
    if (raw.trim()) {
      positioned.push({ text: raw.trim(), x, y, h });
    }
  }
  if (positioned.length === 0) return [];

  // PDF y grows upward, so sort descending by y first
  positioned.sort((a, b) => b.y - a.y || a.x - b.x);

  const buckets: Array<{ y: number; h: number; chunks: Array<{ x: number; text: string }> }> = [];
  for (const entry of positioned) {
    const last = buckets[buckets.length - 1];
    const tolerance = Math.max(4, Math.min(entry.h, last?.h ?? entry.h) * 0.55);
    if (last && Math.abs(last.y - entry.y) <= tolerance) {
      last.chunks.push({ x: entry.x, text: entry.text });
      last.y = (last.y + entry.y) / 2;
    } else {
      buckets.push({
        y: entry.y,
        h: entry.h,
        chunks: [{ x: entry.x, text: entry.text }],
      });
    }
  }

  return buckets
    .map((b) => {
      b.chunks.sort((a, c) => a.x - c.x);
      return b.chunks
        .map((c) => c.text)
        .join(' ')
        .replace(/\s+/g, ' ')
        .trim();
    })
    .filter(Boolean);
}

export function buildSlideMetaFromPdfText(
  lines: string[],
  pageIndex: number
): { title: string; body: string[]; references: string[] } {
  const cleaned = lines.map((l) => l.trim()).filter(Boolean);
  const fullText = cleaned.join('\n');
  const seenRefs = new Set<string>();
  const references: string[] = [];

  for (const span of extractBibleReferences(fullText)) {
    const canonical = span.parsed.canonicalLabel;
    if (!seenRefs.has(canonical)) {
      seenRefs.add(canonical);
      references.push(canonical);
    }
  }

  const title = cleaned[0] ? cleaned[0].slice(0, 140) : `Trang ${pageIndex}`;
  const body = cleaned.slice(1);
  return { title, body, references };
}

function canvasToBlob(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (webpBlob) => {
        if (webpBlob && webpBlob.size > 0) {
          resolve(webpBlob);
          return;
        }
        canvas.toBlob(
          (pngBlob) => {
            if (pngBlob && pngBlob.size > 0) {
              resolve(pngBlob);
            } else {
              reject(new Error('Không thể xuất ảnh trang PDF.'));
            }
          },
          'image/png'
        );
      },
      'image/webp',
      0.92
    );
  });
}

let workerInitialized = false;

async function loadPdfJs() {
  const pdfjs = await import('pdfjs-dist');
  if (!workerInitialized && typeof window !== 'undefined') {
    const workerModule = await import('pdfjs-dist/build/pdf.worker.min.mjs?url');
    pdfjs.GlobalWorkerOptions.workerSrc = workerModule.default;
    workerInitialized = true;
  }
  return pdfjs;
}

export async function parsePdfBuffer(
  buffer: ArrayBuffer,
  fileName: string,
  onProgress?: (current: number, total: number) => void
): Promise<ParsedPdfDeck> {
  const bytes = new Uint8Array(buffer);
  const check = validatePdfBuffer(bytes, fileName);
  if (!check.ok) {
    throw new Error(check.error || 'Tệp PDF không hợp lệ.');
  }

  const pdfjs = await loadPdfJs();
  const loadingTask = pdfjs.getDocument({
    data: bytes.slice(),
    useSystemFonts: true,
  });

  const pdfDoc = await loadingTask.promise;
  try {
    const totalPages = pdfDoc.numPages;
    if (totalPages <= 0) {
      throw new Error('Tệp PDF không có trang nào.');
    }
    if (totalPages > MAX_PDF_PAGES) {
      throw new Error(
        `Tệp PDF có ${totalPages} trang (giới hạn tối đa ${MAX_PDF_PAGES} trang). Vui lòng chia thành nhiều bài giảng nhỏ hơn.`
      );
    }

    const slides: SermonSlide[] = [];
    const mediaAssets: PdfMediaAsset[] = [];
    const seenDeckRefs = new Set<string>();
    const uniqueReferences: string[] = [];
    let totalReferences = 0;

    let metaTitle = '';
    let metaAuthor = '';
    try {
      const meta = await pdfDoc.getMetadata();
      const info = meta.info as Record<string, unknown> | undefined;
      if (info && typeof info.Title === 'string' && info.Title.trim()) {
        metaTitle = info.Title.trim();
      }
      if (info && typeof info.Author === 'string' && info.Author.trim()) {
        metaAuthor = info.Author.trim();
      }
    } catch {
      // Optional metadata
    }

    for (let pageNum = 1; pageNum <= totalPages; pageNum++) {
      onProgress?.(pageNum, totalPages);
      const page = await pdfDoc.getPage(pageNum);
      try {
        const baseViewport = page.getViewport({ scale: 1 });
        const widthPt = Math.max(100, Number(baseViewport.width.toFixed(2)));
        const heightPt = Math.max(100, Number(baseViewport.height.toFixed(2)));
        const renderScale = computePdfRenderScale(widthPt, heightPt);
        const viewport = page.getViewport({ scale: renderScale });

        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(viewport.width));
        canvas.height = Math.max(1, Math.round(viewport.height));
        const ctx = canvas.getContext('2d', { alpha: false });
        if (!ctx) {
          throw new Error('Trình duyệt không hỗ trợ dựng hình canvas cho PDF.');
        }

        // White background matches PowerPoint PDF slide pages cleanly
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, canvas.width, canvas.height);

        await page.render({
          canvas,
          canvasContext: ctx,
          viewport,
          background: '#FFFFFF',
        }).promise;

        const blob = await canvasToBlob(canvas);
        const mediaId = createPdfMediaId(pageNum);
        const ext = blob.type === 'image/webp' ? 'webp' : 'png';
        mediaAssets.push({
          id: mediaId,
          fileName: `trang-${pageNum}.${ext}`,
          blob,
          mime: blob.type || 'image/webp',
        });

        // Release backing store early for large decks
        canvas.width = 0;
        canvas.height = 0;

        let lines: string[] = [];
        try {
          const textContent = await page.getTextContent();
          lines = groupPdfTextItemsIntoLines(
            textContent.items as PdfTextLikeItem[]
          );
        } catch {
          lines = [];
        }

        const { title, body, references } = buildSlideMetaFromPdfText(lines, pageNum);
        totalReferences += references.length;
        for (const ref of references) {
          if (!seenDeckRefs.has(ref)) {
            seenDeckRefs.add(ref);
            uniqueReferences.push(ref);
          }
        }

        slides.push({
          index: pageNum,
          title,
          body,
          references,
          style: {
            backgroundColor: '#FFFFFF',
            backgroundMediaId: mediaId,
            backgroundScrim: 0,
            layoutMode: 'exact',
          },
          layout: {
            widthPt,
            heightPt,
            backgroundColor: '#FFFFFF',
            elements: [
              {
                id: `pdf-page-${pageNum}`,
                kind: 'image',
                x: 0,
                y: 0,
                w: 100,
                h: 100,
                mediaId,
              },
            ],
          },
        });
      } finally {
        page.cleanup();
      }
    }

    const firstSlideTitle = slides[0]?.title ?? '';
    const title =
      (firstSlideTitle && !/^Trang \d+$/.test(firstSlideTitle)
        ? firstSlideTitle
        : '') ||
      metaTitle ||
      stripExtension(fileName) ||
      'Bài giảng từ PDF';

    return {
      title,
      speaker: metaAuthor || 'Diễn giả',
      fileName,
      slides,
      totalReferences,
      uniqueReferences,
      mediaAssets,
    };
  } finally {
    await loadingTask.destroy();
  }
}

export function buildSermonFromPdf(
  deck: ParsedPdfDeck,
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
    label: a.fileName || `Trang ${idx + 1}`,
  }));

  const summary =
    deck.uniqueReferences.length > 0
      ? `Nhập từ PDF (${deck.fileName}) · ${deck.slides.length} trang gốc · Phát hiện ${deck.uniqueReferences.length} địa chỉ Kinh Thánh tự động liên kết.`
      : `Nhập từ PDF (${deck.fileName}) · ${deck.slides.length} trang giữ nguyên 100% bố cục gốc.`;

  return {
    id: `pdf-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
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

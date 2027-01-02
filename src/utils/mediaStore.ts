import { useEffect, useMemo, useRef, useState } from 'react';
import type { SermonSlide } from '../types/bible';

const DB_NAME = 'lhs_media_v1';
const DB_VERSION = 1;
const STORE_NAME = 'blobs';

export const MAX_MEDIA_BYTES = 16 * 1024 * 1024; // 16 MB per image

export const ALLOWED_IMAGE_MIMES = new Set([
  'image/png',
  'image/jpeg',
  'image/webp',
  'image/gif',
  'image/bmp',
]);

const EXT_TO_MIME: Record<string, string> = {
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  jfif: 'image/jpeg',
  webp: 'image/webp',
  gif: 'image/gif',
  bmp: 'image/bmp',
};

export function detectImageMimeFromPath(filePath: string): string | null {
  const clean = filePath.split('?')[0].split('#')[0];
  const match = clean.toLowerCase().match(/\.([a-z0-9]+)$/);
  if (!match) return null;
  return EXT_TO_MIME[match[1]] ?? null;
}

/**
 * Inspect file header magic bytes to reliably identify raster images even when
 * PowerPoint stores them with unusual or missing extensions. Never accepts SVG/HTML.
 */
export function sniffImageMimeFromBytes(bytes: Uint8Array): string | null {
  if (bytes.byteLength < 12) return null;
  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47
  ) {
    return 'image/png';
  }
  // JPEG: FF D8 FF
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return 'image/jpeg';
  }
  // GIF: GIF87a / GIF89a
  if (
    bytes[0] === 0x47 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x38
  ) {
    return 'image/gif';
  }
  // WebP: RIFF....WEBP
  if (
    bytes[0] === 0x52 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x46 &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x45 &&
    bytes[10] === 0x42 &&
    bytes[11] === 0x50
  ) {
    return 'image/webp';
  }
  // BMP: BM
  if (bytes[0] === 0x42 && bytes[1] === 0x4d) {
    return 'image/bmp';
  }
  return null;
}

export function isSafeImageMime(mime?: string | null): boolean {
  if (!mime) return false;
  return ALLOWED_IMAGE_MIMES.has(mime.toLowerCase().trim());
}

export function createMediaId(prefix = 'bg'): string {
  const rand = Math.random().toString(36).slice(2, 10);
  return `${prefix}-${Date.now()}-${rand}`;
}

function hasIndexedDb(): boolean {
  return typeof indexedDB !== 'undefined' && indexedDB !== null;
}

function openMediaDb(): Promise<IDBDatabase | null> {
  if (!hasIndexedDb()) return Promise.resolve(null);
  return new Promise((resolve) => {
    try {
      const request = indexedDB.open(DB_NAME, DB_VERSION);
      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME);
        }
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => resolve(null);
      request.onblocked = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export async function saveMediaBlob(id: string, blob: Blob): Promise<void> {
  if (!id || !isSafeImageMime(blob.type)) {
    throw new Error('Định dạng hình ảnh không được hỗ trợ. Chỉ chấp nhận PNG, JPG, WebP hoặc GIF.');
  }
  if (blob.size > MAX_MEDIA_BYTES) {
    throw new Error('Hình nền vượt quá giới hạn 12 MB.');
  }
  const db = await openMediaDb();
  if (!db) return;

  await new Promise<void>((resolve, reject) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).put(blob, id);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error ?? new Error('Không thể lưu hình nền vào bộ nhớ.'));
    } catch (err) {
      reject(err);
    }
  });
}

export async function getMediaBlob(id: string): Promise<Blob | null> {
  if (!id) return null;
  const db = await openMediaDb();
  if (!db) return null;

  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).get(id);
      req.onsuccess = () => {
        const result = req.result;
        if (result instanceof Blob && isSafeImageMime(result.type)) {
          resolve(result);
        } else {
          resolve(null);
        }
      };
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export async function deleteMediaBlobs(ids: string[]): Promise<void> {
  const uniqueIds = Array.from(new Set(ids.filter(Boolean)));
  if (uniqueIds.length === 0) return;
  const db = await openMediaDb();
  if (!db) return;

  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      for (const id of uniqueIds) {
        store.delete(id);
      }
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

/**
 * Gently resize large raster backgrounds (max 1920px wide/tall) so IndexedDB stays fast.
 * Preserves GIF animations and small images untouched. Rejects SVG/HTML.
 */
export async function compressImageBlob(
  blob: Blob,
  maxDimension = 1920,
  quality = 0.84
): Promise<Blob> {
  if (!isSafeImageMime(blob.type)) {
    throw new Error('Chỉ hỗ trợ ảnh nền PNG, JPG, WebP hoặc GIF (không chấp nhận SVG).');
  }
  if (blob.type === 'image/gif' || blob.size < 450 * 1024) {
    return blob;
  }
  if (typeof document === 'undefined' || typeof createImageBitmap === 'undefined') {
    return blob;
  }

  let bitmap: ImageBitmap | null = null;
  try {
    bitmap = await createImageBitmap(blob);
    const { width, height } = bitmap;
    const scale = Math.min(1, maxDimension / Math.max(width, height));
    if (scale >= 1 && blob.size < 1.8 * 1024 * 1024) {
      return blob;
    }

    const targetW = Math.max(1, Math.round(width * scale));
    const targetH = Math.max(1, Math.round(height * scale));
    const canvas = document.createElement('canvas');
    canvas.width = targetW;
    canvas.height = targetH;
    const ctx = canvas.getContext('2d');
    if (!ctx) return blob;
    ctx.drawImage(bitmap, 0, 0, targetW, targetH);

    const outMime = blob.type === 'image/png' ? 'image/webp' : 'image/jpeg';
    const compressed = await new Promise<Blob | null>((resolve) => {
      canvas.toBlob((res) => resolve(res), outMime, quality);
    });
    if (compressed && compressed.size < blob.size && isSafeImageMime(compressed.type)) {
      return compressed;
    }
    return blob;
  } catch {
    return blob;
  } finally {
    bitmap?.close();
  }
}

export async function processAndSaveImageFile(file: File): Promise<string> {
  const mime = isSafeImageMime(file.type)
    ? file.type
    : detectImageMimeFromPath(file.name);
  if (!mime || !isSafeImageMime(mime)) {
    throw new Error('Định dạng ảnh không được hỗ trợ. Hãy chọn PNG, JPG, WebP hoặc GIF.');
  }
  if (file.size > MAX_MEDIA_BYTES) {
    throw new Error('Hình nền vượt quá giới hạn 12 MB.');
  }
  const typedBlob = file.type === mime ? file : new Blob([file], { type: mime });
  const finalBlob = await compressImageBlob(typedBlob);
  const id = createMediaId('bg');
  await saveMediaBlob(id, finalBlob);
  return id;
}

export function collectSlideMediaIds(slides?: SermonSlide[]): string[] {
  if (!slides || slides.length === 0) return [];
  const ids = new Set<string>();
  for (const slide of slides) {
    if (slide.style?.backgroundMediaId) {
      ids.add(slide.style.backgroundMediaId);
    }
    if (slide.layout?.backgroundMediaId) {
      ids.add(slide.layout.backgroundMediaId);
    }
    if (slide.layout?.elements) {
      for (const el of slide.layout.elements) {
        if (el.kind === 'image' && el.mediaId) {
          ids.add(el.mediaId);
        }
      }
    }
  }
  return Array.from(ids);
}

/**
 * React hook that loads IndexedDB background images for a list of slides
 * and cleanly revokes object URLs when slides change or unmount.
 */
export function useSlideMediaUrls(
  slides?: SermonSlide[],
  extraIds?: string[]
): Record<string, string> {
  const idsKey = useMemo(() => {
    const merged = new Set<string>(collectSlideMediaIds(slides));
    if (extraIds) {
      for (const id of extraIds) {
        if (id) merged.add(id);
      }
    }
    return Array.from(merged).sort().join('|');
  }, [slides, extraIds]);

  const [urls, setUrls] = useState<Record<string, string>>({});
  const urlsRef = useRef<Record<string, string>>({});

  useEffect(() => {
    let cancelled = false;
    const requestedIds = idsKey ? idsKey.split('|') : [];

    if (requestedIds.length === 0) {
      const prev = urlsRef.current;
      if (Object.keys(prev).length > 0) {
        Object.values(prev).forEach((url) => URL.revokeObjectURL(url));
        urlsRef.current = {};
        setUrls({});
      }
      return;
    }

    (async () => {
      const next: Record<string, string> = {};
      const prev = urlsRef.current;

      // Reuse already-created object URLs for unchanged IDs
      const missing: string[] = [];
      for (const id of requestedIds) {
        if (prev[id]) {
          next[id] = prev[id];
        } else {
          missing.push(id);
        }
      }

      if (missing.length > 0) {
        await Promise.all(
          missing.map(async (id) => {
            const blob = await getMediaBlob(id);
            if (blob && !cancelled) {
              next[id] = URL.createObjectURL(blob);
            }
          })
        );
      }

      if (cancelled) {
        // Revoke any newly created URLs that won't be used
        for (const [id, url] of Object.entries(next)) {
          if (!prev[id]) {
            URL.revokeObjectURL(url);
          }
        }
        return;
      }

      // Revoke stale URLs
      for (const [id, url] of Object.entries(prev)) {
        if (!next[id]) {
          URL.revokeObjectURL(url);
        }
      }

      urlsRef.current = next;
      setUrls(next);
    })();

    return () => {
      cancelled = true;
    };
  }, [idsKey]);

  useEffect(() => {
    return () => {
      Object.values(urlsRef.current).forEach((url) => URL.revokeObjectURL(url));
      urlsRef.current = {};
    };
  }, []);

  return urls;
}

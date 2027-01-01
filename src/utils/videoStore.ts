export type VideoFitMode = 'contain' | 'cover';

export interface StoredVideoItem {
  id: string;
  title: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  durationSec: number;
  thumbnailDataUrl?: string;
  createdAt: number;
}

export const ALLOWED_VIDEO_MIMES = new Set([
  'video/mp4',
  'video/webm',
  'video/ogg',
  'video/quicktime',
  'video/x-matroska',
  'video/x-msvideo',
]);

const VIDEO_EXT_TO_MIME: Record<string, string> = {
  mp4: 'video/mp4',
  m4v: 'video/mp4',
  mov: 'video/quicktime',
  webm: 'video/webm',
  ogv: 'video/ogg',
  ogg: 'video/ogg',
  mkv: 'video/x-matroska',
  avi: 'video/x-msvideo',
};

export const MAX_VIDEO_BYTES = 500 * 1024 * 1024; // 500 MB per local video

export function detectVideoMimeFromFile(file: { name: string; type?: string }): string | null {
  const rawType = (file.type ?? '').toLowerCase().trim();
  if (rawType && ALLOWED_VIDEO_MIMES.has(rawType)) return rawType;
  const cleanName = file.name.split('?')[0].split('#')[0];
  const extMatch = cleanName.toLowerCase().match(/\.([a-z0-9]+)$/);
  if (!extMatch) return null;
  return VIDEO_EXT_TO_MIME[extMatch[1]] ?? null;
}

export function isSupportedVideoFile(file: { name: string; type?: string; size?: number }): {
  ok: boolean;
  mime?: string;
  error?: string;
} {
  const mime = detectVideoMimeFromFile(file);
  if (!mime) {
    return {
      ok: false,
      error: 'Chỉ hỗ trợ tệp video MP4, WebM, MOV, M4V, OGG hoặc MKV.',
    };
  }
  if (typeof file.size === 'number' && file.size > MAX_VIDEO_BYTES) {
    return {
      ok: false,
      error: 'Tệp video vượt quá giới hạn 500 MB.',
    };
  }
  return { ok: true, mime };
}

export function formatVideoDuration(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds <= 0) return '00:00';
  const total = Math.floor(seconds);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  if (h > 0) {
    return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  }
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export function formatFileSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 MB';
  if (bytes < 1024 * 1024) {
    return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  }
  const mb = bytes / (1024 * 1024);
  if (mb < 1024) return `${mb.toFixed(1)} MB`;
  return `${(mb / 1024).toFixed(2)} GB`;
}

export function sanitizeVideoTitleFromFileName(fileName: string): string {
  const base = fileName.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').replace(/\s+/g, ' ').trim();
  return base.slice(0, 120) || 'Video mới';
}

export function sanitizeStoredVideoItem(raw: unknown): StoredVideoItem | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  if (typeof obj.id !== 'string' || !obj.id.trim()) return null;
  const fileName = typeof obj.fileName === 'string' ? obj.fileName : 'video.mp4';
  const mimeType =
    typeof obj.mimeType === 'string' && ALLOWED_VIDEO_MIMES.has(obj.mimeType)
      ? obj.mimeType
      : 'video/mp4';
  const thumb =
    typeof obj.thumbnailDataUrl === 'string' &&
    obj.thumbnailDataUrl.startsWith('data:image/')
      ? obj.thumbnailDataUrl
      : undefined;
  return {
    id: obj.id,
    title:
      typeof obj.title === 'string' && obj.title.trim()
        ? obj.title.slice(0, 120)
        : sanitizeVideoTitleFromFileName(fileName),
    fileName,
    mimeType,
    sizeBytes:
      typeof obj.sizeBytes === 'number' && Number.isFinite(obj.sizeBytes) && obj.sizeBytes >= 0
        ? obj.sizeBytes
        : 0,
    durationSec:
      typeof obj.durationSec === 'number' && Number.isFinite(obj.durationSec) && obj.durationSec >= 0
        ? obj.durationSec
        : 0,
    thumbnailDataUrl: thumb,
    createdAt:
      typeof obj.createdAt === 'number' && Number.isFinite(obj.createdAt)
        ? obj.createdAt
        : Date.now(),
  };
}

const DB_NAME = 'lhs_videos_v1';
const DB_VERSION = 1;
const META_STORE = 'meta';
const BLOB_STORE = 'blobs';

function hasIndexedDb(): boolean {
  return typeof indexedDB !== 'undefined' && indexedDB !== null;
}

function openVideoDb(): Promise<IDBDatabase | null> {
  if (!hasIndexedDb()) return Promise.resolve(null);
  return new Promise((resolve) => {
    try {
      const request = indexedDB.open(DB_NAME, DB_VERSION);
      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains(META_STORE)) {
          db.createObjectStore(META_STORE, { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains(BLOB_STORE)) {
          db.createObjectStore(BLOB_STORE);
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

async function probeVideoMetadataAndThumb(
  file: Blob
): Promise<{ durationSec: number; thumbnailDataUrl?: string }> {
  if (typeof document === 'undefined' || typeof URL === 'undefined') {
    return { durationSec: 0 };
  }
  const url = URL.createObjectURL(file);
  const video = document.createElement('video');
  video.preload = 'metadata';
  video.muted = true;
  video.playsInline = true;
  video.src = url;

  return new Promise((resolve) => {
    let settled = false;
    const finish = (durationSec: number, thumbnailDataUrl?: string) => {
      if (settled) return;
      settled = true;
      video.removeAttribute('src');
      video.load();
      URL.revokeObjectURL(url);
      resolve({ durationSec, thumbnailDataUrl });
    };

    const timer = window.setTimeout(() => finish(0), 6000);

    video.onloadedmetadata = () => {
      const duration = Number.isFinite(video.duration) ? video.duration : 0;
      const seekTarget = duration > 0 ? Math.min(1, duration * 0.25) : 0;
      try {
        video.currentTime = seekTarget;
      } catch {
        window.clearTimeout(timer);
        finish(duration);
      }
    };

    video.onseeked = () => {
      window.clearTimeout(timer);
      const duration = Number.isFinite(video.duration) ? video.duration : 0;
      try {
        const maxW = 480;
        const w = video.videoWidth || 480;
        const h = video.videoHeight || 270;
        const scale = Math.min(1, maxW / w);
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(w * scale));
        canvas.height = Math.max(1, Math.round(h * scale));
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
          const dataUrl = canvas.toDataURL('image/jpeg', 0.72);
          finish(duration, dataUrl);
          return;
        }
      } catch {
        // Ignore thumbnail generation error (e.g. unsupported codec frame)
      }
      finish(duration);
    };

    video.onerror = () => {
      window.clearTimeout(timer);
      finish(0);
    };
  });
}

export async function importVideoFile(file: File): Promise<StoredVideoItem> {
  const check = isSupportedVideoFile(file);
  if (!check.ok || !check.mime) {
    throw new Error(check.error ?? 'Tệp video không hợp lệ.');
  }
  const typedBlob = file.type === check.mime ? file : new Blob([file], { type: check.mime });
  const { durationSec, thumbnailDataUrl } = await probeVideoMetadataAndThumb(typedBlob);
  const item: StoredVideoItem = {
    id: `vid-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    title: sanitizeVideoTitleFromFileName(file.name),
    fileName: file.name,
    mimeType: check.mime,
    sizeBytes: file.size,
    durationSec,
    thumbnailDataUrl,
    createdAt: Date.now(),
  };

  const db = await openVideoDb();
  if (!db) {
    throw new Error('Trình duyệt không hỗ trợ lưu trữ video cục bộ (IndexedDB).');
  }

  await new Promise<void>((resolve, reject) => {
    try {
      const tx = db.transaction([META_STORE, BLOB_STORE], 'readwrite');
      tx.objectStore(META_STORE).put(item);
      tx.objectStore(BLOB_STORE).put(typedBlob, item.id);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error ?? new Error('Không thể lưu video vào bộ nhớ máy.'));
    } catch (err) {
      reject(err);
    }
  });

  return item;
}

export async function listStoredVideos(): Promise<StoredVideoItem[]> {
  const db = await openVideoDb();
  if (!db) return [];
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(META_STORE, 'readonly');
      const req = tx.objectStore(META_STORE).getAll();
      req.onsuccess = () => {
        const rawList = Array.isArray(req.result) ? req.result : [];
        const items = rawList
          .map(sanitizeStoredVideoItem)
          .filter((x): x is StoredVideoItem => x !== null)
          .sort((a, b) => b.createdAt - a.createdAt);
        resolve(items);
      };
      req.onerror = () => resolve([]);
    } catch {
      resolve([]);
    }
  });
}

export async function updateStoredVideoTitle(
  id: string,
  title: string
): Promise<StoredVideoItem | null> {
  const cleanTitle = title.trim().slice(0, 120);
  if (!id || !cleanTitle) return null;
  const db = await openVideoDb();
  if (!db) return null;
  return new Promise<StoredVideoItem | null>((resolve) => {
    let updated: StoredVideoItem | null = null;
    try {
      const tx = db.transaction(META_STORE, 'readwrite');
      const store = tx.objectStore(META_STORE);
      const getReq = store.get(id);
      getReq.onsuccess = () => {
        const existing = sanitizeStoredVideoItem(getReq.result);
        if (existing) {
          updated = { ...existing, title: cleanTitle };
          store.put(updated);
        }
      };
      tx.oncomplete = () => resolve(updated);
      tx.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export async function deleteStoredVideo(id: string): Promise<void> {
  if (!id) return;
  const db = await openVideoDb();
  if (!db) return;
  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction([META_STORE, BLOB_STORE], 'readwrite');
      tx.objectStore(META_STORE).delete(id);
      tx.objectStore(BLOB_STORE).delete(id);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

export async function getStoredVideoBlob(id: string): Promise<Blob | null> {
  if (!id) return null;
  const db = await openVideoDb();
  if (!db) return null;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(BLOB_STORE, 'readonly');
      const req = tx.objectStore(BLOB_STORE).get(id);
      req.onsuccess = () => {
        const res = req.result;
        resolve(res instanceof Blob ? res : null);
      };
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

import type { BackdropOption } from '../types/bible';

export interface CustomBackdrop {
  id: string;
  label: string;
  source: 'file' | 'url';
  mediaId?: string; // IndexedDB key when source === 'file'
  url?: string; // Safe https:// or http:// URL when source === 'url'
  isLight?: boolean;
  defaultScrim: number;
  createdAt: number;
}

const STORAGE_KEY = 'lhs_custom_backdrops_v1';

/**
 * Validates external image URLs strictly: allows only http:// or https://,
 * rejects javascript:, data:, file:, blob:, and malformed strings.
 */
export function sanitizeExternalImageUrl(raw?: string | null): string | null {
  if (!raw || typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > 2048) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return null;
    }
    if (!parsed.hostname || parsed.hostname.length < 2) {
      return null;
    }
    return parsed.toString();
  } catch {
    return null;
  }
}

export function deriveBackdropLabelFromUrl(url: string): string {
  try {
    const parsed = new URL(url);
    const segment = parsed.pathname.split('/').filter(Boolean).pop() ?? '';
    const cleaned = decodeURIComponent(segment)
      .replace(/\.[a-z0-9]{2,5}$/i, '')
      .replace(/[-_]+/g, ' ')
      .trim();
    if (cleaned.length >= 2) {
      return cleaned.slice(0, 36);
    }
    return parsed.hostname.replace(/^www\./, '').slice(0, 36);
  } catch {
    return 'Ảnh ngoài';
  }
}

export function deriveBackdropLabelFromFileName(name: string): string {
  const cleaned = name
    .replace(/\.[a-z0-9]{2,5}$/i, '')
    .replace(/[-_]+/g, ' ')
    .trim();
  return (cleaned || 'Ảnh tải lên').slice(0, 36);
}

export function createUrlCustomBackdrop(
  rawUrl: string,
  customLabel?: string
): CustomBackdrop {
  const safeUrl = sanitizeExternalImageUrl(rawUrl);
  if (!safeUrl) {
    throw new Error(
      'Đường dẫn ảnh không hợp lệ. Hãy nhập link bắt đầu bằng https:// hoặc http://'
    );
  }
  const label = (customLabel?.trim() || deriveBackdropLabelFromUrl(safeUrl)).slice(0, 40);
  return {
    id: `custom-url-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    label,
    source: 'url',
    url: safeUrl,
    isLight: false,
    defaultScrim: 38,
    createdAt: Date.now(),
  };
}

export function buildCustomBackdropOption(
  item: CustomBackdrop,
  mediaUrls: Record<string, string>
): BackdropOption {
  const resolvedUrl =
    item.source === 'file' && item.mediaId
      ? mediaUrls[item.mediaId]
      : item.url
        ? sanitizeExternalImageUrl(item.url) ?? undefined
        : undefined;

  return {
    id: item.id as BackdropOption['id'],
    label: item.label,
    subtitle: item.source === 'url' ? 'Nguồn ngoài (URL)' : 'Tải lên từ máy',
    category: 'classic',
    imageUrl: resolvedUrl,
    bgClass: 'bg-[#12161E]',
    isLight: Boolean(item.isLight),
    defaultScrim: Number.isFinite(item.defaultScrim) ? item.defaultScrim : 38,
  };
}

export function loadCustomBackdrops(): CustomBackdrop[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is CustomBackdrop =>
        item &&
        typeof item === 'object' &&
        typeof item.id === 'string' &&
        typeof item.label === 'string' &&
        (item.source === 'file' || item.source === 'url') &&
        (item.source === 'file'
          ? typeof item.mediaId === 'string'
          : Boolean(sanitizeExternalImageUrl(item.url)))
    );
  } catch {
    return [];
  }
}

export function saveCustomBackdrops(items: CustomBackdrop[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(items));
  } catch {
    // Ignore storage quota issues
  }
}

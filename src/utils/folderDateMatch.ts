import type { SermonFolder } from '../types/bible';

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

function isValidCalendarDate(year: number, month: number, day: number): boolean {
  if (year < 1900 || year > 2200) return false;
  if (month < 1 || month > 12) return false;
  if (day < 1 || day > 31) return false;
  const check = new Date(year, month - 1, day);
  return (
    check.getFullYear() === year &&
    check.getMonth() === month - 1 &&
    check.getDate() === day
  );
}

/**
 * Formats a timestamp or Date as a local calendar key `YYYY-MM-DD`.
 */
export function toLocalDateKey(input: number | Date): string | null {
  const date = input instanceof Date ? input : new Date(input);
  if (Number.isNaN(date.getTime())) return null;
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;
}

/**
 * Extracts a canonical `YYYY-MM-DD` date key from common Vietnamese and ISO
 * date strings (e.g. `2027-01-02`, `Chúa Nhật, 02/01/2027`, `2-1-2027`,
 * `02.01.2027`, or `ngày 2 tháng 1 năm 2027`).
 */
export function extractDateKeyFromText(input?: string | null): string | null {
  if (!input) return null;
  const text = input.trim();
  if (!text) return null;

  // ISO: YYYY-MM-DD (optionally followed by T...)
  const isoMatch = text.match(/(?:^|\D)(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})(?:\D|$)/);
  if (isoMatch) {
    const year = Number(isoMatch[1]);
    const month = Number(isoMatch[2]);
    const day = Number(isoMatch[3]);
    if (isValidCalendarDate(year, month, day)) {
      return `${year}-${pad2(month)}-${pad2(day)}`;
    }
  }

  // Vietnamese long form: "ngày 2 tháng 1 năm 2027"
  const viLongMatch = text.match(
    /(?:ng[aà]y\s+)?(\d{1,2})\s+th[aá]ng\s+(\d{1,2})(?:\s*,?\s*n[aă]m|\s*,?)\s+(\d{4})/i
  );
  if (viLongMatch) {
    const day = Number(viLongMatch[1]);
    const month = Number(viLongMatch[2]);
    const year = Number(viLongMatch[3]);
    if (isValidCalendarDate(year, month, day)) {
      return `${year}-${pad2(month)}-${pad2(day)}`;
    }
  }

  // Common Vietnamese short form: dd/mm/yyyy, d-m-yyyy, dd.mm.yyyy
  const dmyMatch = text.match(/(?:^|\D)(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})(?:\D|$)/);
  if (dmyMatch) {
    const day = Number(dmyMatch[1]);
    const month = Number(dmyMatch[2]);
    const year = Number(dmyMatch[3]);
    if (isValidCalendarDate(year, month, day)) {
      return `${year}-${pad2(month)}-${pad2(day)}`;
    }
  }

  return null;
}

/**
 * Formats a Date in the standard Vietnamese sermon label used by the app.
 */
export function formatVietnameseSermonDate(date: Date = new Date()): string {
  return new Intl.DateTimeFormat('vi-VN', {
    weekday: 'long',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  }).format(date);
}

/**
 * Finds the best existing folder matching a sermon's date:
 * 1. Prefer a folder whose name explicitly contains that exact date.
 * 2. Otherwise match an existing folder created on that exact local calendar day.
 * When multiple folders match at the same priority, returns the most recently updated/created.
 */
export function findFolderForSermonDate(
  folders: SermonFolder[],
  sermonDate?: string | null,
  fallbackTimestamp?: number
): SermonFolder | undefined {
  if (!folders.length) return undefined;

  const targetKey =
    extractDateKeyFromText(sermonDate) ??
    (fallbackTimestamp !== undefined ? toLocalDateKey(fallbackTimestamp) : null);

  if (!targetKey) return undefined;

  const namedMatches = folders
    .filter((f) => extractDateKeyFromText(f.name) === targetKey)
    .sort((a, b) => (b.updatedAt - a.updatedAt) || (b.createdAt - a.createdAt));

  if (namedMatches.length > 0) {
    return namedMatches[0];
  }

  const createdSameDay = folders
    .filter((f) => toLocalDateKey(f.createdAt) === targetKey)
    .sort((a, b) => (b.createdAt - a.createdAt) || (b.updatedAt - a.updatedAt));

  return createdSameDay[0];
}

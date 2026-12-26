import type {
  Hymn,
  ProjectionSettings,
  QueueItem,
  Sermon,
} from '../types/bible';
import {
  sanitizeExternalImageUrl,
  type CustomBackdrop,
} from './customBackdropsLogic';

export interface AppBackupPayload {
  format: 'loi-hang-song-backup';
  version: 1;
  exportedAt: string;
  sermons: Sermon[];
  hymns: Hymn[];
  queue: QueueItem[];
  settings?: ProjectionSettings;
  externalBackdrops: CustomBackdrop[];
}

export function buildBackupPayload(input: {
  sermons: Sermon[];
  hymns: Hymn[];
  queue: QueueItem[];
  settings: ProjectionSettings;
  customBackdrops: CustomBackdrop[];
}): AppBackupPayload {
  // Only include external URL backdrops in JSON (binary files live in IndexedDB)
  const externalBackdrops = input.customBackdrops.filter(
    (b) => b.source === 'url' && sanitizeExternalImageUrl(b.url)
  );
  return {
    format: 'loi-hang-song-backup',
    version: 1,
    exportedAt: new Date().toISOString(),
    sermons: input.sermons,
    hymns: input.hymns,
    queue: input.queue,
    settings: input.settings,
    externalBackdrops,
  };
}

export function parseBackupPayload(rawJson: string): AppBackupPayload {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawJson);
  } catch {
    throw new Error('Tệp sao lưu không đúng định dạng JSON.');
  }
  if (!parsed || typeof parsed !== 'object') {
    throw new Error('Tệp sao lưu không hợp lệ.');
  }
  const obj = parsed as Partial<AppBackupPayload>;
  if (obj.format !== 'loi-hang-song-backup' || obj.version !== 1) {
    throw new Error('Đây không phải tệp sao lưu của Lời Hằng Sống.');
  }

  const sermons = Array.isArray(obj.sermons)
    ? obj.sermons.filter(
        (s): s is Sermon =>
          Boolean(s && typeof s.id === 'string' && typeof s.title === 'string')
      )
    : [];
  const hymns = Array.isArray(obj.hymns)
    ? obj.hymns.filter(
        (h): h is Hymn =>
          Boolean(
            h &&
              typeof h.id === 'string' &&
              typeof h.title === 'string' &&
              Array.isArray(h.sections)
          )
      )
    : [];
  const queue = Array.isArray(obj.queue)
    ? obj.queue.filter(
        (q): q is QueueItem =>
          Boolean(q && typeof q.id === 'string' && typeof q.reference === 'string')
      )
    : [];
  const externalBackdrops = Array.isArray(obj.externalBackdrops)
    ? obj.externalBackdrops.filter(
        (b): b is CustomBackdrop =>
          Boolean(
            b &&
              typeof b.id === 'string' &&
              typeof b.label === 'string' &&
              b.source === 'url' &&
              sanitizeExternalImageUrl(b.url)
          )
      )
    : [];

  return {
    format: 'loi-hang-song-backup',
    version: 1,
    exportedAt: typeof obj.exportedAt === 'string' ? obj.exportedAt : new Date().toISOString(),
    sermons,
    hymns,
    queue,
    settings: obj.settings,
    externalBackdrops,
  };
}

export function downloadBackupFile(payload: AppBackupPayload): void {
  const json = JSON.stringify(payload, null, 2);
  const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const stamp = new Date().toISOString().slice(0, 10);
  const a = document.createElement('a');
  a.href = url;
  a.download = `loi-hang-song-backup-${stamp}.json`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

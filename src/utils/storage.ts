import { DEFAULT_PROJECTION_SETTINGS } from '../data/backdrops';
import { SEED_HYMNS } from '../data/seedHymns';
import { SEED_QUEUE, SEED_SERMONS } from '../data/seedSermons';
import type {
  BibleTranslation,
  Hymn,
  ProjectionSettings,
  QueueItem,
  Sermon,
  SermonFolder,
  WorkspaceTheme,
} from '../types/bible';

import { sanitizeIdleScreenConfig } from './idleScreen';
import { isValidWorkspaceTheme } from './themes';

const KEYS = {
  sermons: 'lhs_sermons_v1',
  folders: 'lhs_folders_v1',
  hymns: 'lhs_hymns_v1',
  hymnsDeleted: 'lhs_hymns_deleted_v1',
  queue: 'lhs_queue_v1',
  settings: 'lhs_projection_settings_v1',
  theme: 'lhs_workspace_theme_v1',
  translation: 'lhs_translation_v1',
  slideLayout: 'lhs_slide_layout_v1',
};

export const DEFAULT_SERMON_FOLDERS: SermonFolder[] = [
  {
    id: 'folder-sunday',
    name: 'Bài giảng Chúa Nhật',
    color: '#007AFF',
    createdAt: 1700000000000,
    updatedAt: 1700000000000,
  },
  {
    id: 'folder-holiday',
    name: 'Lễ đặc biệt',
    color: '#B45309',
    createdAt: 1700000000000,
    updatedAt: 1700000000000,
  },
  {
    id: 'folder-drafts',
    name: 'Bản nháp cá nhân',
    color: '#059669',
    createdAt: 1700000000000,
    updatedAt: 1700000000000,
  },
];

export type SlideLayoutMode = 'grid' | 'list';

function safeRead<T>(key: string, fallback: T): T {
  if (typeof window === 'undefined') return fallback;
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function safeWrite<T>(key: string, value: T): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore storage quota issues
  }
}

export function loadSermons(): Sermon[] {
  const saved = safeRead<Sermon[] | null>(KEYS.sermons, null);
  if (Array.isArray(saved) && saved.length > 0) return saved;
  return SEED_SERMONS;
}

export function saveSermons(sermons: Sermon[]): void {
  safeWrite(KEYS.sermons, sermons);
}

export function mergeSeedHymns(
  saved: Hymn[],
  seeds: Hymn[],
  deletedIds: string[] = []
): Hymn[] {
  const existingIds = new Set(saved.map((h) => h.id));
  const deletedSet = new Set(deletedIds);
  const additions = seeds.filter(
    (seed) => !existingIds.has(seed.id) && !deletedSet.has(seed.id)
  );
  if (additions.length === 0) return saved;
  return [...saved, ...additions];
}

export function loadHymns(): Hymn[] {
  const saved = safeRead<Hymn[] | null>(KEYS.hymns, null);
  const deletedIds = safeRead<string[]>(KEYS.hymnsDeleted, []);
  if (Array.isArray(saved) && saved.length > 0) {
    return mergeSeedHymns(saved, SEED_HYMNS, deletedIds);
  }
  return SEED_HYMNS;
}

export function saveHymns(hymns: Hymn[]): void {
  safeWrite(KEYS.hymns, hymns);
}

export function recordDeletedHymnId(id: string): void {
  const current = safeRead<string[]>(KEYS.hymnsDeleted, []);
  if (!current.includes(id)) {
    safeWrite(KEYS.hymnsDeleted, [...current, id]);
  }
}

export function loadQueue(): QueueItem[] {
  const saved = safeRead<QueueItem[] | null>(KEYS.queue, null);
  if (Array.isArray(saved)) return saved;
  return SEED_QUEUE;
}

export function saveQueue(queue: QueueItem[]): void {
  safeWrite(KEYS.queue, queue);
}

export function loadProjectionSettings(): ProjectionSettings {
  const saved = safeRead<Partial<ProjectionSettings> | null>(KEYS.settings, null);
  if (!saved || typeof saved !== 'object') return DEFAULT_PROJECTION_SETTINGS;
  const merged = { ...DEFAULT_PROJECTION_SETTINGS, ...saved };
  const rawScale = Number(merged.fontScale);
  merged.fontScale = Number.isFinite(rawScale)
    ? Math.min(3, Math.max(0.5, Math.round(rawScale * 100) / 100))
    : DEFAULT_PROJECTION_SETTINGS.fontScale;
  merged.idleScreen = sanitizeIdleScreenConfig(saved.idleScreen);
  return merged;
}

export function saveProjectionSettings(settings: ProjectionSettings): void {
  safeWrite(KEYS.settings, settings);
}

export function loadWorkspaceTheme(): WorkspaceTheme {
  const saved = safeRead<string | null>(KEYS.theme, null);
  return isValidWorkspaceTheme(saved) ? saved : 'light';
}

export function saveWorkspaceTheme(theme: WorkspaceTheme): void {
  safeWrite(KEYS.theme, theme);
}

export function loadBibleTranslation(): BibleTranslation {
  const saved = safeRead<string | null>(KEYS.translation, null);
  if (saved === 'ede' || saved === 'bilingual' || saved === 'vi') return saved;
  return 'vi';
}

export function saveBibleTranslation(translation: BibleTranslation): void {
  safeWrite(KEYS.translation, translation);
}

export function loadSlideLayout(): SlideLayoutMode {
  const saved = safeRead<string | null>(KEYS.slideLayout, null);
  return saved === 'list' ? 'list' : 'grid';
}

export function saveSlideLayout(layout: SlideLayoutMode): void {
  safeWrite(KEYS.slideLayout, layout);
}

export function loadFolders(): SermonFolder[] {
  const saved = safeRead<SermonFolder[] | null>(KEYS.folders, null);
  if (Array.isArray(saved) && saved.length > 0) return saved;
  return DEFAULT_SERMON_FOLDERS;
}

export function saveFolders(folders: SermonFolder[]): void {
  safeWrite(KEYS.folders, folders);
}

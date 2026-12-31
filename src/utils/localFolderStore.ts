import type { Sermon, SermonFolder } from '../types/bible';
import { richTextToPlainText } from './richText';

export const WORKSPACE_MANIFEST_FILE = 'lhs-workspace.json';
const HANDLE_DB_NAME = 'lhs_fs_handles_v1';
const HANDLE_DB_VERSION = 1;
const HANDLE_STORE = 'handles';
const WORKSPACE_DIR_KEY = 'workspace-dir';

export interface WorkspaceFolderManifest {
  version: 1;
  exportedAt: string;
  folders: SermonFolder[];
  sermons: Sermon[];
}

export interface DirectoryAccessStatus {
  supported: boolean;
  inIframe: boolean;
}

/**
 * Pure helper: sanitize a folder or file name for Windows/macOS/Linux file systems.
 * Preserves Vietnamese diacritics while stripping illegal path chars and traversal tokens.
 */
export function sanitizePathSegment(raw: string, fallback = 'thu-muc'): string {
  const cleaned = raw
    .replace(/\.\./g, ' ')
    .replace(/[/\\:*?"<>|\u0000-\u001F]/g, ' ')
    .replace(/\s+/g, ' ')
    .replace(/[. ]+$/g, '')
    .trim()
    .slice(0, 72);
  return cleaned || fallback;
}

/**
 * Pure helper: produce a clean, readable Markdown representation of a sermon
 * so users can also view/back up their lessons directly inside their computer folder.
 */
export function sermonToMarkdown(sermon: Sermon, folderName?: string): string {
  const meta: string[] = [
    `# ${sermon.title || 'Bài giảng'}`,
    '',
    `- **Diễn giả:** ${sermon.speaker || '—'}`,
    `- **Ngày:** ${sermon.date || '—'}`,
  ];
  if (sermon.mainReference) {
    meta.push(`- **Kinh Thánh chính:** ${sermon.mainReference}`);
  }
  if (folderName) {
    meta.push(`- **Thư mục:** ${folderName}`);
  }
  if (sermon.summary) {
    meta.push('', `> ${sermon.summary}`);
  }
  meta.push('', '---', '');

  if (sermon.content?.trim()) {
    meta.push(sermon.content.trim(), '');
  }

  if (sermon.slides && sermon.slides.length > 0) {
    meta.push('---', '', `## Các trang chiếu (${sermon.slides.length})`, '');
    for (const slide of sermon.slides) {
      meta.push(`### Trang ${slide.index}: ${richTextToPlainText(slide.title)}`);
      for (const line of slide.body) {
        const plain = richTextToPlainText(line).trim();
        if (plain) meta.push(plain);
      }
      if (slide.notes) {
        meta.push('', `*Ghi chú:* ${richTextToPlainText(slide.notes)}`);
      }
      meta.push('');
    }
  }

  return meta.join('\n').trimEnd() + '\n';
}

/**
 * Pure helper: parse a plain `.md` or `.txt` file dropped into a local folder into a Sermon draft.
 */
export function textFileToSermon(
  rawText: string,
  fileName: string,
  folderId?: string
): Sermon {
  const cleanTitleFromFile = fileName.replace(/\.(md|txt)$/i, '').trim() || 'Bài mới';
  const lines = rawText.replace(/\r\n/g, '\n').split('\n');
  let title = cleanTitleFromFile;
  let bodyStart = 0;

  if (lines[0]?.startsWith('# ')) {
    title = lines[0].replace(/^#\s+/, '').trim() || cleanTitleFromFile;
    bodyStart = 1;
  }

  const content = lines.slice(bodyStart).join('\n').trim();
  const idSlug = sanitizePathSegment(cleanTitleFromFile, 'draft')
    .toLowerCase()
    .replace(/\s+/g, '-')
    .slice(0, 32);

  return {
    id: `local-${idSlug}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    folderId,
    title,
    speaker: '',
    date: new Date().toISOString().slice(0, 10),
    mainReference: '',
    summary: '',
    content,
    sourceFileName: fileName,
    updatedAt: Date.now(),
  };
}

/**
 * Pure helper: serialize folders and sermons into a versioned local manifest JSON.
 */
export function buildFolderManifest(
  folders: SermonFolder[],
  sermons: Sermon[]
): WorkspaceFolderManifest {
  return {
    version: 1,
    exportedAt: new Date().toISOString(),
    folders,
    sermons,
  };
}

/**
 * Pure helper: validate and parse a workspace folder manifest JSON string.
 */
export function parseFolderManifest(raw: string): WorkspaceFolderManifest | null {
  try {
    const parsed = JSON.parse(raw) as Partial<WorkspaceFolderManifest>;
    if (!parsed || typeof parsed !== 'object') return null;
    if (!Array.isArray(parsed.folders) || !Array.isArray(parsed.sermons)) return null;
    const validFolders: SermonFolder[] = parsed.folders
      .filter((f): f is SermonFolder => Boolean(f && typeof f.id === 'string' && typeof f.name === 'string'))
      .map((f) => ({
        id: f.id,
        name: f.name.trim() || 'Thư mục',
        color: typeof f.color === 'string' ? f.color : '#007AFF',
        createdAt: typeof f.createdAt === 'number' ? f.createdAt : Date.now(),
        updatedAt: typeof f.updatedAt === 'number' ? f.updatedAt : Date.now(),
      }));
    const validSermons: Sermon[] = parsed.sermons.filter(
      (s): s is Sermon => Boolean(s && typeof s.id === 'string' && typeof s.title === 'string')
    );
    return {
      version: 1,
      exportedAt: typeof parsed.exportedAt === 'string' ? parsed.exportedAt : new Date().toISOString(),
      folders: validFolders,
      sermons: validSermons,
    };
  } catch {
    return null;
  }
}

export function getDirectoryAccessStatus(): DirectoryAccessStatus {
  if (typeof window === 'undefined') {
    return { supported: false, inIframe: false };
  }
  const hasPicker = 'showDirectoryPicker' in window;
  let inIframe = false;
  try {
    inIframe = window.self !== window.top;
  } catch {
    inIframe = true;
  }
  return { supported: hasPicker, inIframe };
}

function openHandleDb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined' || !indexedDB) return Promise.resolve(null);
  return new Promise((resolve) => {
    try {
      const req = indexedDB.open(HANDLE_DB_NAME, HANDLE_DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(HANDLE_STORE)) {
          db.createObjectStore(HANDLE_STORE);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
      req.onblocked = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export async function saveDirectoryHandle(
  handle: FileSystemDirectoryHandle
): Promise<void> {
  const db = await openHandleDb();
  if (!db) return;
  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(HANDLE_STORE, 'readwrite');
      tx.objectStore(HANDLE_STORE).put(handle, WORKSPACE_DIR_KEY);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

export async function loadDirectoryHandle(): Promise<FileSystemDirectoryHandle | null> {
  const db = await openHandleDb();
  if (!db) return null;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(HANDLE_STORE, 'readonly');
      const req = tx.objectStore(HANDLE_STORE).get(WORKSPACE_DIR_KEY);
      req.onsuccess = () => {
        const val = req.result;
        resolve(val && typeof val === 'object' && 'kind' in val && val.kind === 'directory' ? (val as FileSystemDirectoryHandle) : null);
      };
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export async function clearDirectoryHandle(): Promise<void> {
  const db = await openHandleDb();
  if (!db) return;
  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(HANDLE_STORE, 'readwrite');
      tx.objectStore(HANDLE_STORE).delete(WORKSPACE_DIR_KEY);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

type PermissionHandle = FileSystemDirectoryHandle & {
  queryPermission?: (opts: { mode: 'read' | 'readwrite' }) => Promise<PermissionState>;
  requestPermission?: (opts: { mode: 'read' | 'readwrite' }) => Promise<PermissionState>;
};

export async function queryDirectoryPermission(
  handle: FileSystemDirectoryHandle,
  mode: 'read' | 'readwrite' = 'readwrite'
): Promise<PermissionState> {
  const h = handle as PermissionHandle;
  if (typeof h.queryPermission !== 'function') return 'prompt';
  try {
    return await h.queryPermission({ mode });
  } catch {
    return 'prompt';
  }
}

export async function ensureDirectoryPermission(
  handle: FileSystemDirectoryHandle,
  mode: 'read' | 'readwrite' = 'readwrite'
): Promise<boolean> {
  const h = handle as PermissionHandle;
  if (typeof h.queryPermission !== 'function') return true;
  try {
    const cur = await h.queryPermission({ mode });
    if (cur === 'granted') return true;
    if (typeof h.requestPermission === 'function') {
      const next = await h.requestPermission({ mode });
      return next === 'granted';
    }
    return false;
  } catch {
    return false;
  }
}

export async function pickLocalDirectory(): Promise<FileSystemDirectoryHandle> {
  const win = window as unknown as {
    showDirectoryPicker?: (opts?: {
      id?: string;
      mode?: 'read' | 'readwrite';
      startIn?: string;
    }) => Promise<FileSystemDirectoryHandle>;
  };
  if (typeof win.showDirectoryPicker !== 'function') {
    throw new Error('Trình duyệt này chưa hỗ trợ chọn thư mục trực tiếp.');
  }
  return await win.showDirectoryPicker({
    id: 'loi-hang-song-folders',
    mode: 'readwrite',
    startIn: 'documents',
  });
}

async function writeTextFile(
  dir: FileSystemDirectoryHandle,
  fileName: string,
  content: string
): Promise<void> {
  const fileHandle = await dir.getFileHandle(fileName, { create: true });
  const writable = await fileHandle.createWritable();
  await writable.write(content);
  await writable.close();
}

/**
 * Sync all folders and sermons into a real local computer directory:
 * - Writes `lhs-workspace.json` at root for full lossless restore
 * - Creates a real subfolder per app folder
 * - Writes `<title>.md` (human readable) and `<title>.json` (full data) in each subfolder
 */
export async function syncWorkspaceToDirectory(
  rootHandle: FileSystemDirectoryHandle,
  folders: SermonFolder[],
  sermons: Sermon[]
): Promise<{ filesWritten: number; folderCount: number }> {
  const granted = await ensureDirectoryPermission(rootHandle, 'readwrite');
  if (!granted) {
    throw new Error('Chưa được cấp quyền ghi vào thư mục trên máy.');
  }

  let filesWritten = 0;
  const manifest = buildFolderManifest(folders, sermons);
  await writeTextFile(
    rootHandle,
    WORKSPACE_MANIFEST_FILE,
    JSON.stringify(manifest, null, 2)
  );
  filesWritten++;

  const folderMap = new Map<string, SermonFolder>();
  const dirHandles = new Map<string, FileSystemDirectoryHandle>();
  for (const folder of folders) {
    folderMap.set(folder.id, folder);
    const dirName = sanitizePathSegment(folder.name, 'thu-muc');
    const subHandle = await rootHandle.getDirectoryHandle(dirName, { create: true });
    dirHandles.set(folder.id, subHandle);
  }

  const usedNamesByDir = new Map<string, Set<string>>();

  for (const sermon of sermons) {
    const folder = sermon.folderId ? folderMap.get(sermon.folderId) : undefined;
    const targetDir = (folder && dirHandles.get(folder.id)) || rootHandle;
    const dirKey = folder?.id ?? '__root__';
    let used = usedNamesByDir.get(dirKey);
    if (!used) {
      used = new Set<string>();
      usedNamesByDir.set(dirKey, used);
    }

    let baseName = sanitizePathSegment(sermon.title, 'bai-giang');
    if (used.has(baseName.toLowerCase())) {
      baseName = `${baseName} (${sermon.id.slice(-4)})`;
    }
    used.add(baseName.toLowerCase());

    await writeTextFile(
      targetDir,
      `${baseName}.md`,
      sermonToMarkdown(sermon, folder?.name)
    );
    filesWritten++;

    await writeTextFile(
      targetDir,
      `${baseName}.json`,
      JSON.stringify(sermon, null, 2)
    );
    filesWritten++;
  }

  return { filesWritten, folderCount: folders.length };
}

/**
 * Load folders and sermons back from a local computer directory.
 * Prefers `lhs-workspace.json`, and also discovers `.md` / `.txt` / `.json` files in subfolders.
 */
export async function readWorkspaceFromDirectory(
  rootHandle: FileSystemDirectoryHandle
): Promise<{ folders: SermonFolder[]; sermons: Sermon[]; importedFromFiles: number }> {
  const granted = await ensureDirectoryPermission(rootHandle, 'read');
  if (!granted) {
    throw new Error('Chưa được cấp quyền đọc thư mục trên máy.');
  }

  try {
    const manifestHandle = await rootHandle.getFileHandle(WORKSPACE_MANIFEST_FILE);
    const file = await manifestHandle.getFile();
    const manifest = parseFolderManifest(await file.text());
    if (manifest && (manifest.folders.length > 0 || manifest.sermons.length > 0)) {
      return {
        folders: manifest.folders,
        sermons: manifest.sermons,
        importedFromFiles: manifest.sermons.length,
      };
    }
  } catch {
    // Manifest missing — scan directory entries instead
  }

  const folders: SermonFolder[] = [];
  const sermons: Sermon[] = [];
  const seenTitles = new Set<string>();

  type IterableDir = FileSystemDirectoryHandle & {
    entries?: () => AsyncIterable<[string, FileSystemHandle]>;
  };

  const scanDir = async (dir: FileSystemDirectoryHandle, folderId?: string) => {
    const iterable = dir as IterableDir;
    if (typeof iterable.entries !== 'function') return;

    for await (const [entryName, handle] of iterable.entries()) {
      if (handle.kind === 'directory' && !folderId) {
        const subDir = handle as FileSystemDirectoryHandle;
        const newFolder: SermonFolder = {
          id: `local-folder-${sanitizePathSegment(entryName, 'dir').toLowerCase().replace(/\s+/g, '-')}-${Date.now()}-${folders.length}`,
          name: entryName,
          color: '#007AFF',
          createdAt: Date.now(),
          updatedAt: Date.now(),
        };
        folders.push(newFolder);
        await scanDir(subDir, newFolder.id);
      } else if (handle.kind === 'file') {
        if (entryName === WORKSPACE_MANIFEST_FILE) continue;
        const fileHandle = handle as FileSystemFileHandle;
        const lower = entryName.toLowerCase();
        if (lower.endsWith('.json')) {
          try {
            const file = await fileHandle.getFile();
            const parsed = JSON.parse(await file.text()) as Partial<Sermon>;
            if (parsed && typeof parsed.title === 'string' && typeof parsed.content === 'string') {
              sermons.push({
                id: parsed.id || `local-${Date.now()}-${sermons.length}`,
                folderId: folderId ?? parsed.folderId,
                title: parsed.title,
                speaker: parsed.speaker ?? '',
                date: parsed.date ?? new Date().toISOString().slice(0, 10),
                mainReference: parsed.mainReference ?? '',
                summary: parsed.summary ?? '',
                content: parsed.content,
                slides: Array.isArray(parsed.slides) ? parsed.slides : undefined,
                mediaRefs: Array.isArray(parsed.mediaRefs) ? parsed.mediaRefs : undefined,
                sourceFileName: parsed.sourceFileName ?? entryName,
                updatedAt: typeof parsed.updatedAt === 'number' ? parsed.updatedAt : Date.now(),
              });
              seenTitles.add(entryName.replace(/\.json$/i, '').toLowerCase());
            }
          } catch {
            // Skip malformed json
          }
        } else if (lower.endsWith('.md') || lower.endsWith('.txt')) {
          const base = entryName.replace(/\.(md|txt)$/i, '').toLowerCase();
          if (seenTitles.has(base)) continue;
          try {
            const file = await fileHandle.getFile();
            const text = await file.text();
            sermons.push(textFileToSermon(text, entryName, folderId));
          } catch {
            // Skip unreadable file
          }
        }
      }
    }
  };

  await scanDir(rootHandle);
  return { folders, sermons, importedFromFiles: sermons.length };
}

/**
 * Fallback download helper: download a complete folders+sermons JSON file or single Markdown file.
 */
export function downloadTextFile(fileName: string, content: string, mime = 'application/json;charset=utf-8'): void {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

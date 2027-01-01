import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  Download,
  FileDown,
  FilePlus2,
  FileText,
  FileUp,
  Folder,
  FolderOpen,
  FolderPlus,
  HardDrive,
  Pencil,
  Presentation,
  RefreshCw,
  Save,
  Search,
  Trash2,
  Unplug,
  Upload,
} from 'lucide-react';
import { useVietnameseSpeech } from '../hooks/useVietnameseSpeech';
import type {
  ParsedReference,
  Sermon,
  SermonFolder,
} from '../types/bible';
import { extractUniqueReferencesFromSermon } from '../utils/bibleParser';
import {
  countPowerPointSermons,
  filterFoldersByQuery,
  filterSermonsInFolderWorkspace,
  isPowerPointSermon,
  type FolderContentFilter,
} from '../utils/folderSearch';
import {
  buildFolderManifest,
  downloadTextFile,
  getDirectoryAccessStatus,
  parseFolderManifest,
  sanitizePathSegment,
  sermonToMarkdown,
  textFileToSermon,
} from '../utils/localFolderStore';
import { normalizeVoiceDictationText } from '../utils/voiceBible';
import { VoiceMicButton } from './VoiceMicButton';

const FOLDER_COLORS = [
  '#007AFF',
  '#B45309',
  '#059669',
  '#6366F1',
  '#0284C7',
  '#E11D48',
];

interface FolderWorkspaceProps {
  folders: SermonFolder[];
  sermons: Sermon[];
  linkedFolderName: string | null;
  localPermission: PermissionState | 'none';
  autoSaveLocal: boolean;
  lastSavedAt: number | null;
  isSyncingLocal: boolean;
  onCreateFolder: (name: string, color: string) => SermonFolder;
  onRenameFolder: (id: string, name: string) => void;
  onDeleteFolder: (id: string) => void;
  onCreateSermonDraft: (folderId?: string) => Sermon;
  onUpdateSermon: (id: string, patch: Partial<Sermon>) => void;
  onDeleteSermon: (id: string) => void;
  onOpenInSermonStudio: (sermonId: string) => void;
  onImportPptx?: () => void;
  onExportPptx: (sermon: Sermon) => void;
  onProjectReference: (ref: ParsedReference, ctx: ParsedReference[]) => void;
  onPickLocalFolder: () => void;
  onSyncToLocalFolder: () => void;
  onLoadFromLocalFolder: () => void;
  onDisconnectLocalFolder: () => void;
  onToggleAutoSaveLocal: (enabled: boolean) => void;
  onImportFallbackBundle: (folders: SermonFolder[], sermons: Sermon[]) => void;
  onNotify: (msg: string) => void;
}

export function FolderWorkspace({
  folders,
  sermons,
  linkedFolderName,
  localPermission,
  autoSaveLocal,
  lastSavedAt,
  isSyncingLocal,
  onCreateFolder,
  onRenameFolder,
  onDeleteFolder,
  onCreateSermonDraft,
  onUpdateSermon,
  onDeleteSermon,
  onOpenInSermonStudio,
  onImportPptx,
  onExportPptx,
  onProjectReference,
  onPickLocalFolder,
  onSyncToLocalFolder,
  onLoadFromLocalFolder,
  onDisconnectLocalFolder,
  onToggleAutoSaveLocal,
  onImportFallbackBundle,
  onNotify,
}: FolderWorkspaceProps) {
  const [selectedFolderId, setSelectedFolderId] = useState<string>('all');
  const [selectedSermonId, setSelectedSermonId] = useState<string>(sermons[0]?.id ?? '');
  const [folderSearchQuery, setFolderSearchQuery] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [contentFilter, setContentFilter] = useState<FolderContentFilter>('all');
  const [creatingFolder, setCreatingFolder] = useState(false);
  const [newFolderName, setNewFolderName] = useState('');
  const [newFolderColor, setNewFolderColor] = useState(FOLDER_COLORS[0]);
  const [renamingFolderId, setRenamingFolderId] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const contentTextareaRef = useRef<HTMLTextAreaElement | null>(null);

  const accessStatus = useMemo(() => getDirectoryAccessStatus(), []);
  const totalPptxCount = useMemo(() => countPowerPointSermons(sermons), [sermons]);

  const visibleFolders = useMemo(
    () => filterFoldersByQuery(folders, sermons, folderSearchQuery),
    [folders, sermons, folderSearchQuery]
  );

  // Keep valid selection if items change
  const filteredSermons = useMemo(
    () =>
      filterSermonsInFolderWorkspace({
        sermons,
        folders,
        selectedFolderId,
        query: searchQuery,
        filterMode: contentFilter,
      }),
    [sermons, folders, selectedFolderId, searchQuery, contentFilter]
  );

  const activeSermon = useMemo(
    () =>
      filteredSermons.find((s) => s.id === selectedSermonId) ??
      sermons.find((s) => s.id === selectedSermonId) ??
      filteredSermons[0] ??
      null,
    [filteredSermons, sermons, selectedSermonId]
  );

  // Local controlled draft state so typing stays instant & smooth
  const [draftTitle, setDraftTitle] = useState('');
  const [draftSpeaker, setDraftSpeaker] = useState('');
  const [draftDate, setDraftDate] = useState('');
  const [draftRef, setDraftRef] = useState('');
  const [draftSummary, setDraftSummary] = useState('');
  const [draftContent, setDraftContent] = useState('');
  const [draftFolderId, setDraftFolderId] = useState('');
  const [saveTick, setSaveTick] = useState(false);

  const syncedSermonIdRef = useRef<string | null>(null);

  useEffect(() => {
    if (!activeSermon) {
      syncedSermonIdRef.current = null;
      return;
    }
    if (syncedSermonIdRef.current !== activeSermon.id) {
      syncedSermonIdRef.current = activeSermon.id;
      setDraftTitle(activeSermon.title);
      setDraftSpeaker(activeSermon.speaker);
      setDraftDate(activeSermon.date);
      setDraftRef(activeSermon.mainReference);
      setDraftSummary(activeSermon.summary);
      setDraftContent(activeSermon.content);
      setDraftFolderId(activeSermon.folderId ?? '');
      setConfirmDeleteId(null);
    }
  }, [activeSermon]);

  const speech = useVietnameseSpeech({
    continuous: true,
    onFinalTranscript: (spoken) => {
      const cleaned = normalizeVoiceDictationText(spoken);
      if (!cleaned) return;
      setDraftContent((prev) => {
        const el = contentTextareaRef.current;
        if (el && typeof el.selectionStart === 'number') {
          const start = el.selectionStart;
          const end = el.selectionEnd ?? start;
          const before = prev.slice(0, start);
          const after = prev.slice(end);
          const sep = before && !/[\s\n]$/.test(before) && !/^[.,;:!?\n]/.test(cleaned) ? ' ' : '';
          const next = `${before}${sep}${cleaned}${after}`;
          const nextCursor = before.length + sep.length + cleaned.length;
          window.requestAnimationFrame(() => {
            if (contentTextareaRef.current) {
              contentTextareaRef.current.selectionStart = nextCursor;
              contentTextareaRef.current.selectionEnd = nextCursor;
            }
          });
          if (activeSermon) {
            onUpdateSermon(activeSermon.id, { content: next });
          }
          return next;
        }
        const next = prev.trim() ? `${prev.trim()} ${cleaned}` : cleaned;
        if (activeSermon) {
          onUpdateSermon(activeSermon.id, { content: next });
        }
        return next;
      });
    },
    onError: (msg) => onNotify(msg),
  });

  const extractedRefs = useMemo(() => {
    if (!activeSermon) return [];
    return extractUniqueReferencesFromSermon(`${draftContent}\n${draftRef}`);
  }, [activeSermon, draftContent, draftRef]);

  const commitDraft = (overrides?: Partial<Sermon>) => {
    if (!activeSermon) return;
    onUpdateSermon(activeSermon.id, {
      title: overrides?.title ?? (draftTitle.trim() || 'Bài giảng chưa đặt tên'),
      speaker: overrides?.speaker ?? draftSpeaker,
      date: overrides?.date ?? draftDate,
      mainReference: overrides?.mainReference ?? draftRef,
      summary: overrides?.summary ?? draftSummary,
      content: overrides?.content ?? draftContent,
      folderId:
        overrides && 'folderId' in overrides
          ? overrides.folderId
          : draftFolderId || undefined,
    });
    setSaveTick(true);
    window.setTimeout(() => setSaveTick(false), 1200);
  };

  const countForFolder = (folderId: string) =>
    sermons.filter((s) => s.folderId === folderId).length;
  const unfiledCount = sermons.filter(
    (s) => !s.folderId || !folders.some((f) => f.id === s.folderId)
  ).length;

  const handleCreateFolderSubmit = () => {
    const trimmed = newFolderName.trim();
    if (!trimmed) return;
    const created = onCreateFolder(trimmed, newFolderColor);
    setSelectedFolderId(created.id);
    setNewFolderName('');
    setCreatingFolder(false);
  };

  const handleCreateDraftClick = () => {
    const targetFolder =
      selectedFolderId !== 'all' && selectedFolderId !== 'unfiled'
        ? selectedFolderId
        : undefined;
    const created = onCreateSermonDraft(targetFolder);
    setSelectedSermonId(created.id);
    syncedSermonIdRef.current = null;
  };

  const handleDownloadJsonBundle = () => {
    const manifest = buildFolderManifest(folders, sermons);
    downloadTextFile(
      'lhs-workspace.json',
      JSON.stringify(manifest, null, 2),
      'application/json;charset=utf-8'
    );
    onNotify('Đã tải xuống gói thư mục (lhs-workspace.json).');
  };

  const handleDownloadSingleMd = () => {
    if (!activeSermon) return;
    const folderName = folders.find((f) => f.id === (draftFolderId || activeSermon.folderId))?.name;
    const md = sermonToMarkdown(
      {
        ...activeSermon,
        title: draftTitle,
        speaker: draftSpeaker,
        date: draftDate,
        mainReference: draftRef,
        summary: draftSummary,
        content: draftContent,
      },
      folderName
    );
    const fileName = `${sanitizePathSegment(draftTitle || activeSermon.title, 'bai-giang')}.md`;
    downloadTextFile(fileName, md, 'text/markdown;charset=utf-8');
    onNotify(`Đã tải file: ${fileName}`);
  };

  const handleImportFiles = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    const targetFolder =
      selectedFolderId !== 'all' && selectedFolderId !== 'unfiled'
        ? selectedFolderId
        : undefined;

    const importedFolders: SermonFolder[] = [];
    const importedSermons: Sermon[] = [];

    for (const file of Array.from(files)) {
      const text = await file.text();
      if (file.name.toLowerCase().endsWith('.json')) {
        const manifest = parseFolderManifest(text);
        if (manifest) {
          importedFolders.push(...manifest.folders);
          importedSermons.push(...manifest.sermons);
          continue;
        }
        try {
          const parsed = JSON.parse(text) as Partial<Sermon>;
          if (parsed && typeof parsed.title === 'string') {
            importedSermons.push({
              id: parsed.id || `imp-${Date.now()}-${importedSermons.length}`,
              folderId: parsed.folderId ?? targetFolder,
              title: parsed.title,
              speaker: parsed.speaker ?? '',
              date: parsed.date ?? new Date().toISOString().slice(0, 10),
              mainReference: parsed.mainReference ?? '',
              summary: parsed.summary ?? '',
              content: parsed.content ?? '',
              slides: parsed.slides,
              updatedAt: Date.now(),
            });
          }
        } catch {
          // Ignore invalid JSON
        }
      } else {
        importedSermons.push(textFileToSermon(text, file.name, targetFolder));
      }
    }

    if (importedSermons.length === 0 && importedFolders.length === 0) {
      onNotify('Không tìm thấy dữ liệu bài giảng hợp lệ trong tệp đã chọn.');
      return;
    }

    onImportFallbackBundle(importedFolders, importedSermons);
    if (importedSermons[0]) {
      setSelectedSermonId(importedSermons[0].id);
      syncedSermonIdRef.current = null;
    }
  };

  const formattedLastSaved = lastSavedAt
    ? new Date(lastSavedAt).toLocaleTimeString('vi-VN', {
        hour: '2-digit',
        minute: '2-digit',
      })
    : null;

  return (
    <div className="w-full px-3 sm:px-4 lg:px-5 xl:px-6 py-4 md:py-5">
      <div className="grid grid-cols-1 lg:grid-cols-[260px_276px_minmax(0,1fr)] gap-4 items-start">
        {/* Pane 1: Local Disk Connection & Folders Tree */}
        <aside className="space-y-4 lg:sticky lg:top-[76px]">
          {/* Local Computer Folder Card */}
          <div className="rounded-[16px] app-sidebar backdrop-blur-xl border p-4 space-y-3">
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <span className="p-1.5 rounded-[8px] bg-[var(--app-accent-soft)] app-accent-text shrink-0">
                  <HardDrive className="w-4 h-4" aria-hidden="true" />
                </span>
                <div className="min-w-0">
                  <h2 className="text-[13px] font-semibold text-[var(--app-text)] leading-tight">
                    Thư mục trên máy
                  </h2>
                  <p className="text-[11px] text-[var(--app-muted)] truncate mt-0.5">
                    {linkedFolderName
                      ? linkedFolderName
                      : 'Chưa liên kết thư mục'}
                  </p>
                </div>
              </div>
              {linkedFolderName && (
                <button
                  type="button"
                  onClick={onDisconnectLocalFolder}
                  title="Ngắt liên kết thư mục trên máy"
                  aria-label="Ngắt liên kết thư mục trên máy"
                  className="p-1 rounded-[6px] text-[var(--app-muted)] hover:text-rose-500 app-hover cursor-pointer shrink-0"
                >
                  <Unplug className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              )}
            </div>

            {linkedFolderName ? (
              <div className="space-y-2.5">
                <div className="flex items-center justify-between text-[11px] text-[var(--app-muted)]">
                  <span>
                    {localPermission === 'granted'
                      ? 'Đã cấp quyền ghi'
                      : 'Cần xác nhận quyền lại'}
                  </span>
                  {formattedLastSaved && (
                    <span className="font-mono tabular-nums">
                      Lưu {formattedLastSaved}
                    </span>
                  )}
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    disabled={isSyncingLocal}
                    onClick={onSyncToLocalFolder}
                    className="inline-flex items-center justify-center gap-1 px-2.5 py-1.5 text-[11.5px] font-semibold rounded-[8px] app-accent-btn disabled:opacity-60 cursor-pointer whitespace-nowrap"
                  >
                    <Save className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>{isSyncingLocal ? 'Đang lưu...' : 'Lưu xuống máy'}</span>
                  </button>
                  <button
                    type="button"
                    disabled={isSyncingLocal}
                    onClick={onLoadFromLocalFolder}
                    className="inline-flex items-center justify-center gap-1 px-2.5 py-1.5 text-[11.5px] font-medium rounded-[8px] border border-[var(--app-border)] bg-[var(--app-card)] text-[var(--app-text)] app-hover cursor-pointer whitespace-nowrap"
                  >
                    <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Đọc từ máy</span>
                  </button>
                </div>
                <label className="flex items-center justify-between text-[11.5px] text-[var(--app-text)] cursor-pointer select-none pt-0.5">
                  <span>Tự động lưu khi chỉnh sửa</span>
                  <input
                    type="checkbox"
                    checked={autoSaveLocal}
                    onChange={(e) => onToggleAutoSaveLocal(e.target.checked)}
                    className="w-3.5 h-3.5 accent-[var(--app-accent)]"
                  />
                </label>
              </div>
            ) : (
              <div className="space-y-2">
                <button
                  type="button"
                  onClick={onPickLocalFolder}
                  disabled={!accessStatus.supported}
                  className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-[9px] app-accent-btn disabled:opacity-50 cursor-pointer whitespace-nowrap"
                >
                  <FolderOpen className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Chọn thư mục lưu trên máy</span>
                </button>
                {accessStatus.inIframe && (
                  <p className="text-[11px] leading-relaxed text-[var(--app-muted)]">
                    Đang xem trong khung nhúng — mở app ở tab riêng trên Chrome/Edge để chọn thư mục trực tiếp trên máy, hoặc dùng nút tải gói dự phòng bên dưới.
                  </p>
                )}
              </div>
            )}

            <div className="pt-2.5 border-t border-[var(--app-border)] flex items-center gap-1.5">
              <button
                type="button"
                onClick={handleDownloadJsonBundle}
                className="flex-1 inline-flex items-center justify-center gap-1 px-2 py-1.5 text-[11px] font-medium rounded-[7px] border border-[var(--app-border)] bg-[var(--app-card)] text-[var(--app-text)] app-hover cursor-pointer whitespace-nowrap"
              >
                <Download className="w-3 h-3" aria-hidden="true" />
                <span>Tải gói .json</span>
              </button>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="flex-1 inline-flex items-center justify-center gap-1 px-2 py-1.5 text-[11px] font-medium rounded-[7px] border border-[var(--app-border)] bg-[var(--app-card)] text-[var(--app-text)] app-hover cursor-pointer whitespace-nowrap"
              >
                <Upload className="w-3 h-3" aria-hidden="true" />
                <span>Mở tệp</span>
              </button>
              <input
                ref={fileInputRef}
                type="file"
                multiple
                accept=".json,.md,.txt"
                onChange={(e) => {
                  void handleImportFiles(e.target.files);
                  e.target.value = '';
                }}
                className="hidden"
              />
            </div>
          </div>

          {/* Folders List */}
          <div className="rounded-[16px] app-sidebar backdrop-blur-xl border p-3.5 space-y-2">
            <div className="flex items-center justify-between px-1">
              <h2 className="text-[12px] font-semibold text-[var(--app-muted)]">
                Thư mục bài soạn
              </h2>
              <button
                type="button"
                onClick={() => setCreatingFolder((v) => !v)}
                aria-label="Tạo thư mục mới"
                className="inline-flex items-center gap-1 text-[11.5px] font-medium app-accent-text hover:opacity-75 cursor-pointer whitespace-nowrap"
              >
                <FolderPlus className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Mới</span>
              </button>
            </div>

            {creatingFolder && (
              <div className="p-2 rounded-[10px] border border-[var(--app-border)] bg-[var(--app-card)] space-y-2">
                <input
                  type="text"
                  autoFocus
                  value={newFolderName}
                  onChange={(e) => setNewFolderName(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') handleCreateFolderSubmit();
                    if (e.key === 'Escape') setCreatingFolder(false);
                  }}
                  placeholder="Tên thư mục (VD: Mùa Giáng Sinh)"
                  className="w-full px-2.5 py-1.5 text-xs rounded-[7px] app-input border border-transparent focus:border-[var(--app-accent)] outline-none"
                />
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1">
                    {FOLDER_COLORS.map((hex) => (
                      <button
                        key={hex}
                        type="button"
                        onClick={() => setNewFolderColor(hex)}
                        aria-label={`Chọn màu ${hex}`}
                        style={{
                          backgroundColor: hex,
                          boxShadow:
                            newFolderColor === hex
                              ? `0 0 0 2px var(--app-card), 0 0 0 3.5px ${hex}`
                              : undefined,
                        }}
                        className="w-4 h-4 rounded-full cursor-pointer"
                      />
                    ))}
                  </div>
                  <button
                    type="button"
                    onClick={handleCreateFolderSubmit}
                    className="px-2.5 py-1 text-[11px] font-semibold rounded-[6px] app-accent-btn cursor-pointer"
                  >
                    Tạo
                  </button>
                </div>
              </div>
            )}

            {/* Folder search bar */}
            <div className="relative">
              <Search
                className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-[var(--app-muted)]"
                aria-hidden="true"
              />
              <input
                type="search"
                value={folderSearchQuery}
                onChange={(e) => setFolderSearchQuery(e.target.value)}
                placeholder="Tìm thư mục hoặc PowerPoint..."
                aria-label="Tìm thư mục hoặc bài PowerPoint"
                className="w-full pl-8 pr-2.5 py-1.5 text-xs rounded-[8px] app-input border border-transparent focus:border-[var(--app-accent)] outline-none"
              />
            </div>

            <nav aria-label="Danh sách thư mục" className="space-y-0.5">
              <button
                type="button"
                onClick={() => setSelectedFolderId('all')}
                className={`w-full flex items-center justify-between px-2.5 py-2 text-[13px] rounded-[9px] transition-colors cursor-pointer ${
                  selectedFolderId === 'all'
                    ? 'bg-[var(--app-accent-soft)] text-[var(--app-accent-ink)] font-semibold'
                    : 'text-[var(--app-text)] app-hover'
                }`}
              >
                <span className="inline-flex items-center gap-2 truncate">
                  <FolderOpen className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>Tất cả bài viết</span>
                </span>
                <span className="text-[11px] font-mono tabular-nums text-[var(--app-muted)]">
                  {sermons.length}
                </span>
              </button>

              <button
                type="button"
                onClick={() => setSelectedFolderId('pptx')}
                className={`w-full flex items-center justify-between px-2.5 py-2 text-[13px] rounded-[9px] transition-colors cursor-pointer ${
                  selectedFolderId === 'pptx'
                    ? 'bg-[var(--app-accent-soft)] text-[var(--app-accent-ink)] font-semibold'
                    : 'text-[var(--app-text)] app-hover'
                }`}
              >
                <span className="inline-flex items-center gap-2 truncate">
                  <Presentation className="w-4 h-4 shrink-0 text-amber-600 dark:text-amber-400" aria-hidden="true" />
                  <span>Bài PowerPoint</span>
                </span>
                <span className="text-[11px] font-mono tabular-nums text-[var(--app-muted)]">
                  {totalPptxCount}
                </span>
              </button>

              {visibleFolders.length === 0 && folderSearchQuery.trim() && (
                <p className="px-2.5 py-2 text-[11.5px] text-[var(--app-muted)]">
                  Không thấy thư mục khớp "{folderSearchQuery.trim()}".
                </p>
              )}

              {visibleFolders.map((folder) => {
                const active = selectedFolderId === folder.id;
                const isRenaming = renamingFolderId === folder.id;
                const count = countForFolder(folder.id);

                return (
                  <div
                    key={folder.id}
                    className={`group flex items-center gap-1 rounded-[9px] transition-colors ${
                      active
                        ? 'bg-[var(--app-accent-soft)] text-[var(--app-accent-ink)]'
                        : 'text-[var(--app-text)] app-hover'
                    }`}
                  >
                    {isRenaming ? (
                      <div className="flex-1 flex items-center gap-1 p-1.5">
                        <input
                          type="text"
                          autoFocus
                          value={renameDraft}
                          onChange={(e) => setRenameDraft(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' && renameDraft.trim()) {
                              onRenameFolder(folder.id, renameDraft.trim());
                              setRenamingFolderId(null);
                            }
                            if (e.key === 'Escape') setRenamingFolderId(null);
                          }}
                          className="flex-1 min-w-0 px-2 py-1 text-xs rounded-[6px] bg-[var(--app-card)] text-[var(--app-text)] border border-[var(--app-accent)] outline-none"
                        />
                        <button
                          type="button"
                          onClick={() => {
                            if (renameDraft.trim()) {
                              onRenameFolder(folder.id, renameDraft.trim());
                            }
                            setRenamingFolderId(null);
                          }}
                          className="p-1 text-[var(--app-accent)] cursor-pointer"
                          aria-label="Lưu tên thư mục"
                        >
                          <Check className="w-3.5 h-3.5" aria-hidden="true" />
                        </button>
                      </div>
                    ) : (
                      <>
                        <button
                          type="button"
                          onClick={() => setSelectedFolderId(folder.id)}
                          className="flex-1 min-w-0 flex items-center gap-2 px-2.5 py-2 text-[13px] text-left cursor-pointer"
                        >
                          <Folder
                            className="w-4 h-4 shrink-0"
                            style={{ color: folder.color ?? 'var(--app-accent)' }}
                            aria-hidden="true"
                          />
                          <span className={`truncate ${active ? 'font-semibold' : ''}`}>
                            {folder.name}
                          </span>
                        </button>
                        <div className="flex items-center pr-1.5 gap-0.5 shrink-0">
                          <span className="text-[11px] font-mono tabular-nums text-[var(--app-muted)] group-hover:hidden px-1">
                            {count}
                          </span>
                          <button
                            type="button"
                            onClick={() => {
                              setRenamingFolderId(folder.id);
                              setRenameDraft(folder.name);
                            }}
                            title="Đổi tên thư mục"
                            aria-label={`Đổi tên ${folder.name}`}
                            className="hidden group-hover:inline-flex p-1 rounded-[5px] text-[var(--app-muted)] hover:text-[var(--app-text)] cursor-pointer"
                          >
                            <Pencil className="w-3 h-3" aria-hidden="true" />
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              onDeleteFolder(folder.id);
                              if (selectedFolderId === folder.id) {
                                setSelectedFolderId('all');
                              }
                            }}
                            title="Xóa thư mục (giữ lại bài giảng)"
                            aria-label={`Xóa thư mục ${folder.name}`}
                            className="hidden group-hover:inline-flex p-1 rounded-[5px] text-[var(--app-muted)] hover:text-rose-500 cursor-pointer"
                          >
                            <Trash2 className="w-3 h-3" aria-hidden="true" />
                          </button>
                        </div>
                      </>
                    )}
                  </div>
                );
              })}

              {unfiledCount > 0 && (
                <button
                  type="button"
                  onClick={() => setSelectedFolderId('unfiled')}
                  className={`w-full flex items-center justify-between px-2.5 py-2 text-[13px] rounded-[9px] transition-colors cursor-pointer ${
                    selectedFolderId === 'unfiled'
                      ? 'bg-[var(--app-accent-soft)] text-[var(--app-accent-ink)] font-semibold'
                      : 'text-[var(--app-muted)] app-hover'
                  }`}
                >
                  <span className="inline-flex items-center gap-2 truncate">
                    <FileText className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span>Chưa phân loại</span>
                  </span>
                  <span className="text-[11px] font-mono tabular-nums">
                    {unfiledCount}
                  </span>
                </button>
              )}
            </nav>
          </div>
        </aside>

        {/* Pane 2: Notes / Sermons List in Selected Folder */}
        <section className="rounded-[16px] app-sidebar backdrop-blur-xl border p-3.5 space-y-3 lg:sticky lg:top-[76px]">
          <div className="space-y-2">
            <h2 className="text-[14px] font-semibold text-[var(--app-text)] leading-snug">
              {selectedFolderId === 'all'
                ? 'Tất cả bài viết'
                : selectedFolderId === 'pptx'
                  ? 'Bài soạn PowerPoint'
                  : selectedFolderId === 'unfiled'
                    ? 'Chưa phân loại'
                    : folders.find((f) => f.id === selectedFolderId)?.name ?? 'Thư mục'}
            </h2>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={handleCreateDraftClick}
                className="flex-1 inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold rounded-[8px] app-accent-btn cursor-pointer whitespace-nowrap"
              >
                <FilePlus2 className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Soạn mới</span>
              </button>
              {onImportPptx && (
                <button
                  type="button"
                  onClick={onImportPptx}
                  title="Nhập file PowerPoint (.pptx) vào thư mục"
                  aria-label="Nhập file PowerPoint"
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-[8px] border border-[var(--app-border)] bg-[var(--app-card)] text-[var(--app-text)] app-hover cursor-pointer whitespace-nowrap shrink-0"
                >
                  <FileUp className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>.pptx</span>
                </button>
              )}
            </div>
          </div>

          <div className="relative">
            <Search
              className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-[var(--app-muted)]"
              aria-hidden="true"
            />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Tìm bài giảng, nội dung, tệp .pptx..."
              aria-label="Tìm bài giảng, nội dung hoặc tệp PowerPoint"
              className="w-full pl-8 pr-2.5 py-1.5 text-xs rounded-[8px] app-input border border-transparent focus:border-[var(--app-accent)] outline-none"
            />
          </div>

          <div
            role="group"
            aria-label="Lọc loại bài soạn"
            className="grid grid-cols-3 gap-0.5 p-0.5 rounded-[9px] app-seg-track"
          >
            {(
              [
                { id: 'all', label: 'Tất cả' },
                { id: 'pptx', label: 'PowerPoint' },
                { id: 'draft', label: 'Bài soạn' },
              ] as const
            ).map((opt) => {
              const active = contentFilter === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setContentFilter(opt.id)}
                  className={`py-1 text-[11px] font-medium rounded-[7px] transition-all cursor-pointer whitespace-nowrap ${
                    active
                      ? 'app-seg-thumb font-semibold'
                      : 'text-[var(--app-muted)] hover:text-[var(--app-text)]'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>

          <div className="max-h-[540px] overflow-y-auto -mx-1 px-1 space-y-1">
            {filteredSermons.length === 0 ? (
              <div className="py-10 text-center space-y-2">
                <p className="text-xs text-[var(--app-muted)]">
                  {searchQuery.trim() || contentFilter === 'pptx'
                    ? 'Không tìm thấy bài phù hợp.'
                    : 'Thư mục này chưa có bài nào.'}
                </p>
                <button
                  type="button"
                  onClick={() => {
                    if (searchQuery.trim() || contentFilter !== 'all') {
                      setSearchQuery('');
                      setContentFilter('all');
                    } else {
                      handleCreateDraftClick();
                    }
                  }}
                  className="text-xs font-semibold app-accent-text hover:underline cursor-pointer"
                >
                  {searchQuery.trim() || contentFilter !== 'all'
                    ? 'Xóa bộ lọc tìm kiếm'
                    : '+ Tạo bài soạn đầu tiên'}
                </button>
              </div>
            ) : (
              filteredSermons.map((s) => {
                const selected = activeSermon?.id === s.id;
                const folder = folders.find((f) => f.id === s.folderId);
                const isPptx = isPowerPointSermon(s);
                return (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => {
                      setSelectedSermonId(s.id);
                      syncedSermonIdRef.current = null;
                    }}
                    className={`w-full text-left px-3 py-2.5 rounded-[10px] transition-colors cursor-pointer ${
                      selected
                        ? 'bg-[var(--app-accent-soft)] text-[var(--app-accent-ink)]'
                        : 'text-[var(--app-text)] app-hover'
                    }`}
                  >
                    <p className="text-[13px] font-semibold leading-snug line-clamp-2">
                      {s.title || 'Bài giảng chưa đặt tên'}
                    </p>
                    <div className="mt-1 flex items-center flex-wrap gap-x-1.5 gap-y-0.5 text-[11px] text-[var(--app-muted)]">
                      {isPptx && (
                        <span className="inline-flex items-center gap-0.5 font-medium text-amber-700 dark:text-amber-300">
                          <Presentation className="w-3 h-3 shrink-0" aria-hidden="true" />
                          <span>
                            PPTX{s.slides?.length ? ` · ${s.slides.length} tr` : ''}
                          </span>
                        </span>
                      )}
                      {s.mainReference && <span className="truncate">{s.mainReference}</span>}
                      {folder && selectedFolderId === 'all' && (
                        <span className="truncate">· {folder.name}</span>
                      )}
                      {!isPptx && !s.mainReference && !folder && <span>{s.date}</span>}
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </section>

        {/* Pane 3: Distraction-free Local Sermon Composer */}
        <article className="app-card border rounded-[18px] p-5 sm:p-7 min-h-[600px] lg:min-h-[calc(100vh-118px)] flex flex-col">
          {!activeSermon ? (
            <div className="flex-1 flex flex-col items-center justify-center text-center py-16 space-y-3">
              <FolderOpen className="w-9 h-9 app-accent-text opacity-80" aria-hidden="true" />
              <h1 className="text-lg font-bold text-[var(--app-text)]">
                Bắt đầu soạn bài trong thư mục
              </h1>
              <p className="text-sm text-[var(--app-muted)] max-w-md">
                Chọn một bài viết ở danh sách bên trái hoặc bấm Soạn mới. Bạn có thể lưu trực tiếp vào thư mục trên máy tính để dùng qua nhiều phiên làm việc.
              </p>
              <button
                type="button"
                onClick={handleCreateDraftClick}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-semibold rounded-[10px] app-accent-btn cursor-pointer"
              >
                <FilePlus2 className="w-4 h-4" aria-hidden="true" />
                <span>Soạn bài mới</span>
              </button>
            </div>
          ) : (
            <div className="flex-1 flex flex-col gap-4">
              {/* Top Editor Toolbar */}
              <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[var(--app-border)]">
                <div className="flex items-center gap-2 min-w-0">
                  <select
                    value={draftFolderId}
                    onChange={(e) => {
                      const next = e.target.value;
                      setDraftFolderId(next);
                      commitDraft({ folderId: next || undefined });
                    }}
                    aria-label="Chọn thư mục lưu bài"
                    className="px-2.5 py-1.5 text-xs font-medium rounded-[8px] border border-[var(--app-border)] app-input outline-none cursor-pointer"
                  >
                    <option value="">Chưa phân loại</option>
                    {folders.map((f) => (
                      <option key={f.id} value={f.id}>
                        {f.name}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    onClick={() => commitDraft()}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold rounded-[8px] app-accent-soft-btn cursor-pointer whitespace-nowrap"
                  >
                    {saveTick ? (
                      <>
                        <Check className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Đã lưu</span>
                      </>
                    ) : (
                      <>
                        <Save className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Lưu bài</span>
                      </>
                    )}
                  </button>
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={handleDownloadSingleMd}
                    title="Tải xuống bản thảo Markdown (.md)"
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-[8px] border border-[var(--app-border)] bg-[var(--app-card)] text-[var(--app-text)] app-hover cursor-pointer whitespace-nowrap"
                  >
                    <FileDown className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Tải .md</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      commitDraft();
                      onExportPptx({
                        ...activeSermon,
                        title: draftTitle,
                        speaker: draftSpeaker,
                        date: draftDate,
                        mainReference: draftRef,
                        summary: draftSummary,
                        content: draftContent,
                      });
                    }}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-[8px] border border-[var(--app-border)] bg-[var(--app-card)] text-[var(--app-text)] app-hover cursor-pointer whitespace-nowrap"
                  >
                    <FileDown className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Xuất .pptx</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      commitDraft();
                      onOpenInSermonStudio(activeSermon.id);
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-[8px] app-accent-btn cursor-pointer whitespace-nowrap"
                  >
                    <Presentation className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Mở trình chiếu</span>
                  </button>
                  {confirmDeleteId === activeSermon.id ? (
                    <button
                      type="button"
                      onClick={() => {
                        onDeleteSermon(activeSermon.id);
                        setConfirmDeleteId(null);
                      }}
                      className="px-2.5 py-1.5 text-xs font-semibold rounded-[8px] bg-rose-600 text-white cursor-pointer whitespace-nowrap"
                    >
                      Xác nhận xóa
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteId(activeSermon.id)}
                      aria-label="Xóa bài soạn này"
                      className="p-1.5 rounded-[8px] text-[var(--app-muted)] hover:text-rose-500 app-hover cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                  )}
                </div>
              </div>

              {/* Title & Metadata Fields */}
              <input
                type="text"
                value={draftTitle}
                onChange={(e) => setDraftTitle(e.target.value)}
                onBlur={() => commitDraft()}
                placeholder="Tiêu đề bài giảng..."
                aria-label="Tiêu đề bài giảng"
                className="w-full bg-transparent text-2xl font-bold tracking-[-0.025em] text-[var(--app-text)] placeholder:text-[var(--app-muted)]/60 outline-none"
              />

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <input
                  type="text"
                  value={draftRef}
                  onChange={(e) => setDraftRef(e.target.value)}
                  onBlur={() => commitDraft()}
                  placeholder="Kinh Thánh (VD: Giăng 3:16)"
                  aria-label="Kinh Thánh nền tảng"
                  className="px-3 py-1.5 text-xs rounded-[8px] app-input border border-transparent focus:border-[var(--app-accent)] outline-none"
                />
                <input
                  type="text"
                  value={draftSpeaker}
                  onChange={(e) => setDraftSpeaker(e.target.value)}
                  onBlur={() => commitDraft()}
                  placeholder="Diễn giả"
                  aria-label="Diễn giả"
                  className="px-3 py-1.5 text-xs rounded-[8px] app-input border border-transparent focus:border-[var(--app-accent)] outline-none"
                />
                <input
                  type="text"
                  value={draftDate}
                  onChange={(e) => setDraftDate(e.target.value)}
                  onBlur={() => commitDraft()}
                  placeholder="Ngày giảng (YYYY-MM-DD)"
                  aria-label="Ngày giảng"
                  className="px-3 py-1.5 text-xs rounded-[8px] app-input border border-transparent focus:border-[var(--app-accent)] outline-none"
                />
              </div>

              <input
                type="text"
                value={draftSummary}
                onChange={(e) => setDraftSummary(e.target.value)}
                onBlur={() => commitDraft()}
                placeholder="Tóm tắt ngắn hoặc ý chính..."
                aria-label="Tóm tắt ngắn"
                className="px-3 py-1.5 text-xs rounded-[8px] app-input border border-transparent focus:border-[var(--app-accent)] outline-none"
              />

              {/* Main Writing Area with Vietnamese Voice Dictation */}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-[11.5px] font-medium text-[var(--app-muted)]">
                  Nội dung bài giảng {speech.listening ? '— đang nghe tiếng Việt...' : ''}
                </span>
                <VoiceMicButton
                  listening={speech.listening}
                  supported={speech.supported}
                  label="Đọc để viết (VN)"
                  activeLabel="Dừng đọc"
                  ariaLabel="Nhập liệu bài giảng bằng giọng nói tiếng Việt"
                  size="xs"
                  onClick={speech.toggle}
                  title="Đọc tiếng Việt để nhập trực tiếp (có thể nói: chấm, phẩy, xuống dòng)"
                />
              </div>

              {speech.interimText && (
                <p
                  aria-live="polite"
                  className="text-xs italic px-3 py-1.5 rounded-[8px] bg-rose-500/10 text-rose-700 dark:text-rose-300"
                >
                  “{speech.interimText}…”
                </p>
              )}

              {speech.error && (
                <p role="alert" className="text-xs text-rose-600 dark:text-rose-400">
                  {speech.error}
                </p>
              )}

              <textarea
                ref={contentTextareaRef}
                value={draftContent}
                onChange={(e) => setDraftContent(e.target.value)}
                onBlur={() => commitDraft()}
                placeholder="Soạn dàn ý bài giảng tại đây hoặc bấm “Đọc để viết (VN)” để đọc tiếng Việt...&#10;&#10;I. Mở đầu&#10;Ghi chú ý chính hoặc địa chỉ Kinh Thánh (VD: Giăng 3:16, Thi-thiên 23:1-6) — hệ thống sẽ tự nhận diện để bạn bấm chiếu ngay!"
                aria-label="Nội dung bài giảng"
                className="flex-1 min-h-[380px] lg:min-h-[460px] w-full resize-y rounded-[12px] p-4 app-card-subtle border border-[var(--app-border)] text-[14.5px] leading-relaxed text-[var(--app-text)] placeholder:text-[var(--app-muted)]/70 outline-none focus:border-[var(--app-accent)] font-sans"
              />

              {/* Detected Bible References quick chips */}
              {extractedRefs.length > 0 && (
                <div className="pt-2 border-t border-[var(--app-border)] flex flex-wrap items-center gap-1.5">
                  <span className="text-[11px] font-medium text-[var(--app-muted)] mr-1">
                    Địa chỉ nhận diện:
                  </span>
                  {extractedRefs.map((ref) => (
                    <button
                      key={ref.canonicalLabel}
                      type="button"
                      onClick={() => onProjectReference(ref, extractedRefs)}
                      className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium rounded-[6px] app-accent-soft-btn cursor-pointer whitespace-nowrap"
                    >
                      <Presentation className="w-3 h-3" aria-hidden="true" />
                      <span>{ref.canonicalLabel}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}
        </article>
      </div>
    </div>
  );
}

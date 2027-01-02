import { useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  BookOpen,
  Check,
  FileDown,
  FileText,
  FileUp,
  GripVertical,
  LayoutGrid,
  List,
  ListPlus,
  Palette,
  Pencil,
  Play,
  Plus,
  Presentation,
  ScanText,
  Search,
  Trash2,
  Type,
} from 'lucide-react';
import { useVietnameseSpeech } from '../hooks/useVietnameseSpeech';
import type {
  BibleTranslation,
  ParsedReference,
  Sermon,
  SlideStyle,
  WorkspaceTheme,
} from '../types/bible';
import { getCachedVersePreview } from '../utils/bibleApi';
import {
  extractUniqueReferencesFromSermon,
  parseBibleReference,
} from '../utils/bibleParser';
import { hasActiveTextSelection } from '../utils/clipboard';
import { useSlideMediaUrls } from '../utils/mediaStore';
import { BACKDROP_OPTIONS } from '../data/backdrops';
import { useCustomBackdrops } from '../context/CustomBackdropContext';
import { InlineSlideTextSurface } from './InlineSlideTextSurface';
import { RichSlideText } from './RichSlideText';
import {
  clampNumber,
  DEFAULT_SCRIM_PERCENT,
  isLightHexColor,
  resolveObjectFitClass,
  resolveSlideFontStack,
  resolveTextShadowCss,
  sanitizeBackdropDisplayUrl,
  sanitizeGradientCss,
  sanitizeHexColor,
} from '../utils/slideStyles';
import { InlineLinkedText, RichSermonText } from './RichSermonText';
import { SlideStyleToolbar } from './SlideStyleToolbar';
import { ThemePicker } from './ThemePicker';
import { TranslationSwitch } from './TranslationSwitch';
import {
  loadSlideLayout,
  saveSlideLayout,
  type SlideLayoutMode,
} from '../utils/storage';
import { isDarkWorkspaceTheme } from '../utils/themes';
import { parseSpokenBibleReference } from '../utils/voiceBible';
import { VoiceMicButton } from './VoiceMicButton';

interface SermonStudioProps {
  sermons: Sermon[];
  activeSermonId: string;
  activeProjectionLabel: string | null;
  workspaceTheme: WorkspaceTheme;
  translation: BibleTranslation;
  onChangeTranslation: (translation: BibleTranslation) => void;
  onSelectTheme: (theme: WorkspaceTheme) => void;
  onSelectSermon: (id: string) => void;
  onNewSermon: () => void;
  onImportPptx: () => void;
  onImportPdf: () => void;
  onScanHandwriting: () => void;
  onExportPptx: (sermon: Sermon) => void;
  onPresentDeck: (sermon: Sermon, startIndex?: number) => void;
  onUpdateSlideStyle: (
    sermonId: string,
    slideIndex: number,
    patch: Partial<SlideStyle>
  ) => void;
  onUpdateSlideContent: (
    sermonId: string,
    slideIndex: number,
    patch: { title?: string; body?: string[]; notes?: string }
  ) => void;
  onAddSlideAfter: (sermonId: string, slideIndex: number) => void;
  onDuplicateSlide: (sermonId: string, slideIndex: number) => void;
  onDeleteSlide: (sermonId: string, slideIndex: number) => void;
  onMoveSlide: (sermonId: string, slideIndex: number, direction: -1 | 1) => void;
  onReorderSlide: (sermonId: string, fromPos: number, toPos: number) => void;
  onApplySlideStyleAll: (sermonId: string, style: SlideStyle) => void;
  onResetSlideStyle: (sermonId: string, slideIndex: number) => void;
  onReplaceSlideBackground: (
    sermonId: string,
    slideIndex: number,
    file: File
  ) => Promise<void>;
  onRemoveSlideBackground: (sermonId: string, slideIndex: number) => void;
  onEditSermon: (sermon: Sermon) => void;
  onDeleteSermon: (id: string) => void;
  onProjectReference: (ref: ParsedReference, contextRefs: ParsedReference[]) => void;
  onAddToQueue: (ref: ParsedReference) => void;
}

export function SermonStudio({
  sermons,
  activeSermonId,
  activeProjectionLabel,
  workspaceTheme,
  translation,
  onChangeTranslation,
  onSelectTheme,
  onSelectSermon,
  onNewSermon,
  onImportPptx,
  onImportPdf,
  onScanHandwriting,
  onExportPptx,
  onPresentDeck,
  onUpdateSlideStyle,
  onUpdateSlideContent,
  onAddSlideAfter,
  onDuplicateSlide,
  onDeleteSlide,
  onMoveSlide,
  onReorderSlide,
  onApplySlideStyleAll,
  onResetSlideStyle,
  onReplaceSlideBackground,
  onRemoveSlideBackground,
  onEditSermon,
  onDeleteSermon,
  onProjectReference,
  onAddToQueue,
}: SermonStudioProps) {
  const [quickQuery, setQuickQuery] = useState('');
  const [quickError, setQuickError] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [sermonViewMode, setSermonViewMode] = useState<'slides' | 'outline'>('slides');
  const [slideLayout, setSlideLayout] = useState<SlideLayoutMode>(() => loadSlideLayout());
  const [editingStyleSlide, setEditingStyleSlide] = useState<number | null>(null);
  const [editingTextSlide, setEditingTextSlide] = useState<number | null>(null);
  const [draggedPos, setDraggedPos] = useState<number | null>(null);
  const [dragOverPos, setDragOverPos] = useState<number | null>(null);
  const isDark = isDarkWorkspaceTheme(workspaceTheme);

  const handleChangeSlideLayout = (next: SlideLayoutMode) => {
    setSlideLayout(next);
    saveSlideLayout(next);
  };

  const activeSermon =
    sermons.find((s) => s.id === activeSermonId) ?? sermons[0] ?? null;

  const { customMediaUrls } = useCustomBackdrops();
  const hasSlides = Boolean(activeSermon?.slides && activeSermon.slides.length > 0);
  const deckMediaIds = useMemo(
    () => (activeSermon?.mediaRefs ?? []).map((m) => m.id),
    [activeSermon?.mediaRefs]
  );
  const rawSlideMediaUrls = useSlideMediaUrls(activeSermon?.slides, deckMediaIds);
  const slideMediaUrls = useMemo(
    () => ({ ...customMediaUrls, ...rawSlideMediaUrls }),
    [customMediaUrls, rawSlideMediaUrls]
  );

  useEffect(() => {
    setSermonViewMode(hasSlides ? 'slides' : 'outline');
    setEditingStyleSlide(null);
  }, [activeSermon?.id, hasSlides]);

  const sermonRefs = useMemo(() => {
    if (!activeSermon) return [];
    const combined = activeSermon.mainReference
      ? `${activeSermon.content}\n${activeSermon.mainReference}`
      : activeSermon.content;
    return extractUniqueReferencesFromSermon(combined);
  }, [activeSermon]);

  const voiceLookup = useVietnameseSpeech({
    continuous: false,
    onFinalTranscript: (spoken) => {
      setQuickQuery(spoken);
      const parsed = parseSpokenBibleReference(spoken);
      if (!parsed) {
        setQuickError(`Chưa nhận ra địa chỉ từ "${spoken}". Ví dụ: "Giăng 3 câu 16"`);
        return;
      }
      setQuickError('');
      setQuickQuery(parsed.canonicalLabel);
      onProjectReference(parsed, sermonRefs);
    },
    onError: (msg) => setQuickError(msg),
  });

  const handleQuickJump = (e: FormEvent) => {
    e.preventDefault();
    const parsed = parseBibleReference(quickQuery) ?? parseSpokenBibleReference(quickQuery);
    if (!parsed) {
      setQuickError('Chưa nhận ra địa chỉ. Ví dụ: Giăng 3:16, Rm 8:28, Thi 23:1-6');
      return;
    }
    setQuickError('');
    setQuickQuery('');
    onProjectReference(parsed, sermonRefs);
  };

  return (
    <div className="w-full px-3 sm:px-4 lg:px-5 xl:px-6 py-4 md:py-5">
      <div className="grid grid-cols-1 lg:grid-cols-[264px_minmax(0,1fr)_286px] gap-4 items-start">
        {/* Left pane: frosted themed sidebar */}
        <aside className="space-y-5 lg:sticky lg:top-[76px] rounded-[16px] app-sidebar backdrop-blur-xl border p-4">
          <form onSubmit={handleQuickJump} className="space-y-2">
            <label
              htmlFor="quick-verse-input"
              className="block text-[12px] font-semibold text-[#6E6E73] dark:text-[#A1A1A6]"
            >
              Mở nhanh địa chỉ Kinh Thánh
            </label>
            <div className="flex items-center gap-2 rounded-[10px] bg-black/[0.045] dark:bg-white/[0.08] border border-transparent focus-within:border-[#007AFF]/60 focus-within:bg-white dark:focus-within:bg-[#1C1C1E] px-3 py-2 transition-colors">
              <Search
                className="w-4 h-4 text-[#86868B] dark:text-[#8E8E93] shrink-0"
                aria-hidden="true"
              />
              <input
                id="quick-verse-input"
                type="text"
                value={quickQuery}
                onChange={(e) => {
                  setQuickQuery(e.target.value);
                  if (quickError) setQuickError('');
                }}
                placeholder="VD: Giăng 3:16"
                className="flex-1 min-w-0 bg-transparent text-[13px] text-[#1D1D1F] dark:text-[#F5F5F7] placeholder:text-[#86868B] outline-none"
              />
              <VoiceMicButton
                listening={voiceLookup.listening}
                supported={voiceLookup.supported}
                compact
                size="xs"
                ariaLabel="Tìm địa chỉ Kinh Thánh bằng giọng nói"
                title="Đọc địa chỉ câu Kinh Thánh (VD: Giăng 3 câu 16)"
                onClick={voiceLookup.toggle}
              />
              <button
                type="submit"
                className="text-xs font-semibold app-accent-text hover:opacity-75 whitespace-nowrap shrink-0 cursor-pointer"
              >
                Chiếu
              </button>
            </div>
            {voiceLookup.listening && (
              <p aria-live="polite" className="text-[11px] text-rose-600 dark:text-rose-400">
                {voiceLookup.interimText
                  ? `Đang nghe: “${voiceLookup.interimText}…”`
                  : 'Hãy nói địa chỉ (VD: Giăng 3 câu 16)…'}
              </p>
            )}
            {quickError && (
              <p role="alert" className="text-xs text-[#FF3B30] dark:text-[#FF453A]">
                {quickError}
              </p>
            )}
          </form>

          <div className="space-y-2">
            <span className="block text-[12px] font-semibold text-[#6E6E73] dark:text-[#A1A1A6]">
              Bản dịch Kinh Thánh
            </span>
            <TranslationSwitch value={translation} onChange={onChangeTranslation} />
          </div>

          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <h2 className="text-[12px] font-semibold text-[#6E6E73] dark:text-[#A1A1A6]">
                Bài giảng đã lưu
              </h2>
              <button
                type="button"
                onClick={onNewSermon}
                className="inline-flex items-center gap-1 text-xs font-medium app-accent-text hover:opacity-75 cursor-pointer whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Tạo mới</span>
              </button>
            </div>

            <div className="space-y-1">
              {sermons.map((sermon) => {
                const selected = sermon.id === activeSermon?.id;
                return (
                  <button
                    key={sermon.id}
                    type="button"
                    onClick={() => {
                      setConfirmDeleteId(null);
                      onSelectSermon(sermon.id);
                    }}
                    className={`w-full text-left px-3 py-2.5 rounded-[10px] transition-all duration-150 cursor-pointer ${
                      selected
                        ? 'bg-[var(--app-accent-soft)] text-[var(--app-accent-ink)]'
                        : 'text-[var(--app-text)] app-hover'
                    }`}
                  >
                    <p className="text-[13.5px] font-semibold leading-snug line-clamp-2">
                      {sermon.title}
                    </p>
                    <p
                      className={`mt-1 text-[11.5px] truncate ${
                        selected
                          ? 'text-[var(--app-accent-ink)] opacity-85'
                          : 'text-[var(--app-muted)]'
                      }`}
                    >
                      {sermon.slides && sermon.slides.length > 0
                        ? `${/\.pdf$/i.test(sermon.sourceFileName ?? '') ? 'PDF' : 'PPTX'} · ${sermon.slides.length} trang${sermon.mainReference ? ` · ${sermon.mainReference}` : ''}`
                        : sermon.mainReference || sermon.date}
                    </p>
                  </button>
                );
              })}
            </div>

            <div className="space-y-2">
              <button
                type="button"
                onClick={onImportPdf}
                title="Nhập PDF xuất từ PowerPoint (File → Save As → PDF) để giữ nguyên 100% từng pixel"
                className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 text-xs font-medium rounded-[10px] border border-[#007AFF]/35 dark:border-[#0A84FF]/40 bg-[#007AFF]/[0.07] dark:bg-[#0A84FF]/[0.12] text-[#005FCC] dark:text-[#64B5FF] hover:bg-[#007AFF]/[0.13] dark:hover:bg-[#0A84FF]/[0.20] transition-colors cursor-pointer whitespace-nowrap"
              >
                <FileText className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>Nhập từ PDF (y chang 100%)</span>
              </button>
              <button
                type="button"
                onClick={onImportPptx}
                className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 text-xs font-medium rounded-[10px] border border-black/[0.09] dark:border-white/[0.12] bg-white/80 dark:bg-white/[0.06] text-[#1D1D1F] dark:text-[#E5E5EA] hover:bg-white dark:hover:bg-white/[0.12] transition-colors cursor-pointer whitespace-nowrap"
              >
                <FileUp className="w-3.5 h-3.5 app-accent-text shrink-0" aria-hidden="true" />
                <span>Nhập từ PowerPoint (.pptx)</span>
              </button>
              <button
                type="button"
                onClick={onScanHandwriting}
                title="Quét ảnh chụp chữ viết tay hoặc bảng biểu thành văn bản / Excel kẻ ô"
                className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 text-xs font-medium rounded-[10px] border border-black/[0.09] dark:border-white/[0.12] bg-white/80 dark:bg-white/[0.06] text-[#1D1D1F] dark:text-[#E5E5EA] hover:bg-white dark:hover:bg-white/[0.12] transition-colors cursor-pointer whitespace-nowrap"
              >
                <ScanText className="w-3.5 h-3.5 app-accent-text shrink-0" aria-hidden="true" />
                <span>Quét chữ / bảng Excel</span>
              </button>
            </div>
          </div>

          <div className="pt-3.5 border-t border-[var(--app-border)] space-y-2">
            <span className="block text-xs font-medium text-[var(--app-muted)] whitespace-nowrap">
              Giao diện
            </span>
            <ThemePicker
              value={workspaceTheme}
              onChange={onSelectTheme}
              variant="swatches"
            />
          </div>
        </aside>

        {/* Center column: Editorial Sermon Manuscript */}
        <article className="min-w-0">
          {!activeSermon ? (
            <div className="py-20 text-center space-y-4 bg-white dark:bg-[#2C2C2E] border border-black/[0.07] dark:border-white/[0.08] rounded-[18px] px-6 shadow-[0_1px_4px_rgba(0,0,0,0.04)]">
              <h1 className="text-2xl font-bold tracking-[-0.025em] text-[#1D1D1F] dark:text-[#F5F5F7]">
                Chưa có bài giảng nào
              </h1>
              <p className="text-sm text-[#6E6E73] dark:text-[#A1A1A6] max-w-md mx-auto">
                Tạo dàn ý bài giảng đầu tiên. Mọi địa chỉ Kinh Thánh bạn viết sẽ tự động trở thành nút bấm chiếu toàn màn hình.
              </p>
              <button
                type="button"
                onClick={onNewSermon}
                className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold rounded-[10px] bg-[#007AFF] text-white hover:bg-[#0066D6] dark:bg-[#0A84FF] dark:hover:bg-[#409CFF] cursor-pointer"
              >
                <Plus className="w-4 h-4" aria-hidden="true" />
                <span>Tạo bài giảng mới</span>
              </button>
            </div>
          ) : (
            <div className="app-card border rounded-[18px] px-5 py-6 sm:px-8 sm:py-8">
              {/* Quiet unboxed metadata row */}
              <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-black/[0.06] dark:border-white/[0.08]">
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[#6E6E73] dark:text-[#A1A1A6]">
                  <span>{activeSermon.speaker}</span>
                  <span aria-hidden="true">·</span>
                  <span>{activeSermon.date}</span>
                  {activeSermon.mainReference && (
                    <>
                      <span aria-hidden="true">·</span>
                      <button
                        type="button"
                        onClick={() => {
                          const parsed = parseBibleReference(activeSermon.mainReference);
                          if (parsed) {
                            onProjectReference(parsed, sermonRefs);
                          }
                        }}
                        className="font-medium app-accent-text hover:underline cursor-pointer"
                      >
                        {activeSermon.mainReference}
                      </button>
                    </>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-1">
                  <button
                    type="button"
                    onClick={() => onExportPptx(activeSermon)}
                    aria-label={`Xuất PowerPoint ${activeSermon.title}`}
                    title="Xuất file .pptx để mở trên Microsoft PowerPoint"
                    className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-[8px] app-accent-soft-btn transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <FileDown className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Xuất .pptx</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onEditSermon(activeSermon)}
                    aria-label={`Chỉnh sửa ${activeSermon.title}`}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-[8px] text-[var(--app-muted)] app-hover hover:text-[var(--app-text)] transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Sửa</span>
                  </button>

                  {confirmDeleteId === activeSermon.id ? (
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => {
                          onDeleteSermon(activeSermon.id);
                          setConfirmDeleteId(null);
                        }}
                        className="px-2.5 py-1.5 text-xs font-semibold rounded-[8px] bg-[#FF3B30] text-white hover:bg-[#D70015] cursor-pointer whitespace-nowrap"
                      >
                        Xác nhận xóa
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(null)}
                        className="px-2 py-1.5 text-xs text-[#6E6E73] dark:text-[#A1A1A6] hover:underline cursor-pointer"
                      >
                        Hủy
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteId(activeSermon.id)}
                      aria-label={`Xóa ${activeSermon.title}`}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-[8px] text-[#6E6E73] hover:text-[#FF3B30] hover:bg-[#FF3B30]/[0.08] dark:text-[#A1A1A6] dark:hover:text-[#FF453A] dark:hover:bg-[#FF453A]/[0.14] transition-colors cursor-pointer whitespace-nowrap"
                    >
                      <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Xóa</span>
                    </button>
                  )}
                </div>
              </div>

              <header className="pt-6 pb-6 space-y-2.5">
                <h1 className="text-2xl sm:text-[32px] font-bold leading-tight tracking-[-0.025em] text-[#1D1D1F] dark:text-[#F5F5F7] text-balance">
                  {activeSermon.title}
                </h1>
                {activeSermon.summary && (
                  <p className="text-[15px] leading-relaxed text-[#6E6E73] dark:text-[#A1A1A6] max-w-[65ch]">
                    {activeSermon.summary}
                  </p>
                )}
                <p className="pt-1 text-xs text-[var(--app-accent-ink)]">
                  Bấm trực tiếp vào bất kỳ địa chỉ Kinh Thánh được gạch chân bên dưới để chuyển thẳng sang màn chiếu.
                </p>
              </header>

              {hasSlides && (
                <div className="mb-5 flex flex-wrap items-center justify-between gap-2.5">
                  <div className="flex items-center gap-2">
                    <div className="flex items-center gap-0.5 p-[3px] rounded-[9px] app-seg-track w-fit">
                      <button
                        type="button"
                        onClick={() => setSermonViewMode('slides')}
                        className={`px-3 py-1.5 text-xs font-medium rounded-[7px] transition-all cursor-pointer whitespace-nowrap ${
                          sermonViewMode === 'slides'
                            ? 'app-seg-thumb font-semibold'
                            : 'text-[var(--app-muted)]'
                        }`}
                      >
                        Trang chiếu ({activeSermon.slides!.length})
                      </button>
                      <button
                        type="button"
                        onClick={() => setSermonViewMode('outline')}
                        className={`px-3 py-1.5 text-xs font-medium rounded-[7px] transition-all cursor-pointer whitespace-nowrap ${
                          sermonViewMode === 'outline'
                            ? 'app-seg-thumb font-semibold'
                            : 'text-[var(--app-muted)]'
                        }`}
                      >
                        Dàn ý văn bản
                      </button>
                    </div>

                    {sermonViewMode === 'slides' && (
                      <div
                        role="group"
                        aria-label="Chế độ sắp xếp trang chiếu"
                        className="flex items-center gap-0.5 p-[3px] rounded-[9px] app-seg-track"
                      >
                        <button
                          type="button"
                          onClick={() => handleChangeSlideLayout('grid')}
                          aria-pressed={slideLayout === 'grid'}
                          title="Dạng lưới ô thu nhỏ (kéo thả sắp xếp)"
                          className={`inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-[7px] transition-all cursor-pointer whitespace-nowrap ${
                            slideLayout === 'grid'
                              ? 'app-seg-thumb font-semibold'
                              : 'text-[var(--app-muted)]'
                          }`}
                        >
                          <LayoutGrid className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Lưới ô</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleChangeSlideLayout('list')}
                          aria-pressed={slideLayout === 'list'}
                          title="Dạng cuộn chi tiết"
                          className={`inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-[7px] transition-all cursor-pointer whitespace-nowrap ${
                            slideLayout === 'list'
                              ? 'app-seg-thumb font-semibold'
                              : 'text-[var(--app-muted)]'
                          }`}
                        >
                          <List className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Chi tiết</span>
                        </button>
                      </div>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={() => onPresentDeck(activeSermon, 0)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-[9px] app-accent-btn shadow-sm transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <Play className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    <span>Trình chiếu slide</span>
                  </button>
                </div>
              )}

              {hasSlides && sermonViewMode === 'slides' && slideLayout === 'grid' ? (
                <div className="space-y-4">
                  <div className="flex items-center justify-between text-[11.5px] text-[var(--app-muted)]">
                    <span className="inline-flex items-center gap-1.5">
                      <GripVertical className="w-3.5 h-3.5" aria-hidden="true" />
                      Kéo thả các ô để đổi thứ tự trang · Bấm vào ô để trình chiếu ngay
                    </span>
                    <span className="font-mono tabular-nums">
                      {activeSermon.slides!.length} trang · 16:9
                    </span>
                  </div>

                  <ol
                    aria-label="Sắp xếp trang chiếu dạng ô thu nhỏ"
                    className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4 gap-3.5"
                  >
                    {activeSermon.slides!.map((slide, idx) => {
                      const style = slide.style;
                      const safePresetBgUrl = sanitizeBackdropDisplayUrl(style?.backgroundUrl);
                      const presetBgMeta = safePresetBgUrl
                        ? BACKDROP_OPTIONS.find((opt) => opt.imageUrl === safePresetBgUrl)
                        : undefined;
                      const bgUrl =
                        (style?.backgroundMediaId
                          ? slideMediaUrls[style.backgroundMediaId]
                          : undefined) ?? safePresetBgUrl;
                      const safeGradient = sanitizeGradientCss(style?.backgroundGradient);
                      const safeBgColor = sanitizeHexColor(style?.backgroundColor);
                      const hasCustomBg = Boolean(bgUrl || safeGradient || safeBgColor);
                      const isCardDarkSurface = bgUrl
                        ? presetBgMeta
                          ? !presetBgMeta.isLight
                          : true
                        : safeGradient
                          ? true
                          : safeBgColor
                            ? !isLightHexColor(safeBgColor)
                            : isDark;
                      const scrimAlpha =
                        (style?.backgroundScrim ?? DEFAULT_SCRIM_PERCENT) / 100;
                      const fontStack = style?.fontFamily
                        ? resolveSlideFontStack(style.fontFamily)
                        : undefined;
                      const titleColor = sanitizeHexColor(style?.titleColor);
                      const bodyColor = sanitizeHexColor(style?.bodyColor);
                      const alignClass =
                        style?.textAlign === 'center'
                          ? 'text-center'
                          : style?.textAlign === 'right'
                            ? 'text-right'
                            : 'text-left';
                      const bgFitClass = resolveObjectFitClass(style?.backgroundFit);
                      const textShadowCss = resolveTextShadowCss(
                        style?.textShadow ?? (hasCustomBg && isCardDarkSurface ? 'soft' : 'none'),
                        !isCardDarkSurface
                      );
                      const isEditingThis = editingStyleSlide === slide.index;
                      const isPdfExactThumb = Boolean(
                        bgUrl &&
                          (style?.layoutMode ?? 'exact') === 'exact' &&
                          slide.layout?.elements.length === 1 &&
                          slide.layout.elements[0].kind === 'image' &&
                          slide.layout.elements[0].id.startsWith('pdf-page-')
                      );
                      const isDraggingThis = draggedPos === idx;
                      const isDropTarget = dragOverPos === idx && draggedPos !== null && draggedPos !== idx;

                      return (
                        <li
                          key={`${slide.index}-${idx}`}
                          draggable
                          onDragStart={(e) => {
                            setDraggedPos(idx);
                            e.dataTransfer.effectAllowed = 'move';
                            e.dataTransfer.setData('text/plain', String(idx));
                          }}
                          onDragOver={(e) => {
                            e.preventDefault();
                            e.dataTransfer.dropEffect = 'move';
                            if (dragOverPos !== idx) setDragOverPos(idx);
                          }}
                          onDragLeave={() => {
                            if (dragOverPos === idx) setDragOverPos(null);
                          }}
                          onDrop={(e) => {
                            e.preventDefault();
                            const rawFrom = Number.parseInt(
                              e.dataTransfer.getData('text/plain'),
                              10
                            );
                            const from = Number.isFinite(rawFrom) ? rawFrom : draggedPos;
                            if (from !== null && from !== idx) {
                              onReorderSlide(activeSermon.id, from, idx);
                              setEditingStyleSlide(null);
                            }
                            setDraggedPos(null);
                            setDragOverPos(null);
                          }}
                          onDragEnd={() => {
                            setDraggedPos(null);
                            setDragOverPos(null);
                          }}
                          className={`group rounded-[13px] border p-2 transition-all app-card-subtle ${
                            isEditingThis
                              ? 'border-[var(--app-accent)] ring-2 ring-[var(--app-accent)]/30'
                              : isDropTarget
                                ? 'border-[var(--app-accent)] ring-2 ring-[var(--app-accent)]/45 scale-[1.01]'
                                : 'border-[var(--app-border)] hover:border-[var(--app-accent)]/55'
                          } ${isDraggingThis ? 'opacity-45 scale-[0.98]' : ''}`}
                        >
                          {/* 16:9 Slide Thumbnail Surface */}
                          <button
                            type="button"
                            onClick={() => onPresentDeck(activeSermon, idx)}
                            style={{
                              backgroundColor: hasCustomBg ? safeBgColor : undefined,
                              backgroundImage:
                                !bgUrl && safeGradient ? safeGradient : undefined,
                              fontFamily: fontStack,
                              textShadow: textShadowCss,
                            }}
                            title={`Bấm để trình chiếu Trang ${slide.index}`}
                            className={`relative aspect-video w-full overflow-hidden rounded-[8px] px-3 py-2.5 flex flex-col justify-center cursor-pointer transition-transform ${alignClass} ${
                              hasCustomBg
                                ? 'border border-black/15 dark:border-white/15'
                                : 'bg-[var(--app-card)] border border-[var(--app-border)]'
                            }`}
                          >
                            {bgUrl && (
                              <>
                                <img
                                  src={bgUrl}
                                  alt=""
                                  aria-hidden="true"
                                  referrerPolicy="no-referrer"
                                  className={`absolute inset-0 h-full w-full ${
                                    isPdfExactThumb ? 'object-contain bg-white' : bgFitClass
                                  } pointer-events-none`}
                                />
                                {!isPdfExactThumb && scrimAlpha > 0 && (
                                  <div
                                    aria-hidden="true"
                                    className="absolute inset-0 pointer-events-none"
                                    style={{
                                      background: `rgba(8,10,14,${Math.min(0.85, Math.max(0, scrimAlpha))})`,
                                    }}
                                  />
                                )}
                              </>
                            )}

                            {/* Top-left crisp slide number pill */}
                            <span className="absolute top-1.5 left-1.5 z-20 px-1.5 py-0.5 text-[10px] font-mono font-semibold tabular-nums rounded-[5px] bg-black/55 text-white backdrop-blur-sm">
                              {String(slide.index).padStart(2, '0')}
                            </span>

                            {/* Hover play overlay */}
                            <span
                              aria-hidden="true"
                              className="absolute inset-0 z-20 flex items-center justify-center bg-black/30 opacity-0 group-hover:opacity-100 transition-opacity"
                            >
                              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-white/92 text-[#1D1D1F] text-[11px] font-semibold shadow-md">
                                <Play className="w-3 h-3 fill-current" />
                                Chiếu trang
                              </span>
                            </span>

                            {!isPdfExactThumb && (
                            <div className="relative z-10 w-full space-y-1 overflow-hidden">
                              <p
                                style={{
                                  color: titleColor,
                                  fontWeight: (style?.titleBold ?? true) ? 700 : 400,
                                  fontStyle: style?.titleItalic ? 'italic' : 'normal',
                                  textTransform: style?.titleUppercase
                                    ? 'uppercase'
                                    : undefined,
                                }}
                                className={`text-[11.5px] leading-tight line-clamp-2 ${
                                  !fontStack ? 'font-serif' : ''
                                } ${
                                  !titleColor
                                    ? isCardDarkSurface
                                      ? 'text-[#F6F3EC]'
                                      : 'text-[#1D1D1F]'
                                    : ''
                                }`}
                              >
                                {slide.title.replace(/<[^>]+>/g, '') || 'Không có tiêu đề'}
                              </p>
                              {slide.body.length > 0 && (
                                <p
                                  style={{ color: bodyColor }}
                                  className={`text-[9.5px] leading-snug line-clamp-3 opacity-90 ${
                                    !bodyColor
                                      ? isCardDarkSurface
                                        ? 'text-[#EAE5DA]'
                                        : 'text-[#475569]'
                                      : ''
                                  }`}
                                >
                                  {slide.body
                                    .map((b) => b.replace(/<[^>]+>/g, '').trim())
                                    .filter(Boolean)
                                    .join(' · ')}
                                </p>
                              )}
                            </div>
                            )}
                          </button>

                          {/* Compact Tile Footer Controls */}
                          <div className="mt-2 px-0.5 flex items-center justify-between gap-1">
                            <div className="flex items-center gap-0.5">
                              <button
                                type="button"
                                disabled={idx === 0}
                                onClick={() => onMoveSlide(activeSermon.id, slide.index, -1)}
                                title="Chuyển sang trái"
                                aria-label={`Chuyển trang ${slide.index} sang trái`}
                                className="p-1 rounded-[6px] text-[var(--app-muted)] hover:text-[var(--app-text)] app-hover disabled:opacity-30 cursor-pointer disabled:cursor-not-allowed"
                              >
                                <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
                              </button>
                              <button
                                type="button"
                                disabled={idx === activeSermon.slides!.length - 1}
                                onClick={() => onMoveSlide(activeSermon.id, slide.index, 1)}
                                title="Chuyển sang phải"
                                aria-label={`Chuyển trang ${slide.index} sang phải`}
                                className="p-1 rounded-[6px] text-[var(--app-muted)] hover:text-[var(--app-text)] app-hover disabled:opacity-30 cursor-pointer disabled:cursor-not-allowed"
                              >
                                <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                              </button>
                              {slide.references.length > 0 && (
                                <span
                                  title={`${slide.references.length} câu Kinh Thánh: ${slide.references.join(', ')}`}
                                  className="ml-1 inline-flex items-center gap-0.5 text-[10.5px] font-medium text-[var(--app-accent)]"
                                >
                                  <BookOpen className="w-3 h-3" aria-hidden="true" />
                                  {slide.references.length}
                                </span>
                              )}
                            </div>

                            <div className="flex items-center gap-0.5">
                              <button
                                type="button"
                                onClick={() =>
                                  setEditingStyleSlide((cur) =>
                                    cur === slide.index ? null : slide.index
                                  )
                                }
                                title="Chỉnh sửa định dạng / nội dung trang"
                                aria-label={`Định dạng trang ${slide.index}`}
                                aria-expanded={isEditingThis}
                                className={`inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium rounded-[6px] transition-colors cursor-pointer whitespace-nowrap ${
                                  isEditingThis
                                    ? 'app-accent-btn'
                                    : 'text-[var(--app-muted)] hover:text-[var(--app-text)] app-hover'
                                }`}
                              >
                                <Palette className="w-3 h-3" aria-hidden="true" />
                                <span>Sửa</span>
                              </button>
                            </div>
                          </div>
                        </li>
                      );
                    })}
                  </ol>

                  {/* Full-width Inline Style Editor below the sorter grid */}
                  {editingStyleSlide !== null && (() => {
                    const editingSlide = activeSermon.slides!.find(
                      (s) => s.index === editingStyleSlide
                    );
                    if (!editingSlide) return null;
                    const editingStyle = editingSlide.style;
                    const editingSafeBg = sanitizeBackdropDisplayUrl(editingStyle?.backgroundUrl);
                    const editingPresetBgMeta = editingSafeBg
                      ? BACKDROP_OPTIONS.find((opt) => opt.imageUrl === editingSafeBg)
                      : undefined;
                    const editingBgUrl =
                      (editingStyle?.backgroundMediaId
                        ? slideMediaUrls[editingStyle.backgroundMediaId]
                        : undefined) ?? editingSafeBg;
                    const editingSafeGradient = sanitizeGradientCss(editingStyle?.backgroundGradient);
                    const editingSafeBgColor = sanitizeHexColor(editingStyle?.backgroundColor);
                    const editingHasCustomBg = Boolean(
                      editingBgUrl || editingSafeGradient || editingSafeBgColor
                    );
                    const editingIsDark = editingBgUrl
                      ? editingPresetBgMeta
                        ? !editingPresetBgMeta.isLight
                        : true
                      : editingSafeGradient
                        ? true
                        : editingSafeBgColor
                          ? !isLightHexColor(editingSafeBgColor)
                          : isDark;
                    const editingScrimAlpha =
                      (editingStyle?.backgroundScrim ?? DEFAULT_SCRIM_PERCENT) / 100;
                    const editingFontStack = editingStyle?.fontFamily
                      ? resolveSlideFontStack(editingStyle.fontFamily)
                      : undefined;
                    const editingAlignClass =
                      editingStyle?.textAlign === 'center'
                        ? 'text-center'
                        : editingStyle?.textAlign === 'right'
                          ? 'text-right'
                          : editingStyle?.textAlign === 'justify'
                            ? 'text-justify'
                            : 'text-left';
                    const editingTitleColor = sanitizeHexColor(editingStyle?.titleColor);
                    const editingBodyColor = sanitizeHexColor(editingStyle?.bodyColor);
                    const editingTitlePx = editingStyle?.titleSizePx
                      ? clampNumber(editingStyle.titleSizePx * 0.48, 17, 32)
                      : undefined;
                    const editingBodyPx = editingStyle?.bodySizePx
                      ? clampNumber(editingStyle.bodySizePx * 0.58, 13, 24)
                      : undefined;
                    const editingBgFitClass = resolveObjectFitClass(editingStyle?.backgroundFit);
                    const editingShadowCss = resolveTextShadowCss(
                      editingStyle?.textShadow ??
                        (editingHasCustomBg && editingIsDark ? 'soft' : 'none'),
                      !editingIsDark
                    );

                    return (
                      <div className="pt-2 space-y-3">
                        {/* Live Editable Slide Preview above toolbar */}
                        <div
                          style={{
                            backgroundColor: editingHasCustomBg ? editingSafeBgColor : undefined,
                            backgroundImage:
                              !editingBgUrl && editingSafeGradient
                                ? editingSafeGradient
                                : undefined,
                            fontFamily: editingFontStack,
                            textShadow: editingShadowCss,
                          }}
                          className={`relative overflow-hidden rounded-[12px] px-5 py-5 sm:px-7 sm:py-6 ${editingAlignClass} ${
                            editingHasCustomBg
                              ? 'border border-black/15 dark:border-white/15'
                              : 'app-card border border-[var(--app-border)]'
                          }`}
                        >
                          {editingBgUrl && (
                            <>
                              <img
                                src={editingBgUrl}
                                alt=""
                                aria-hidden="true"
                                referrerPolicy="no-referrer"
                                className={`absolute inset-0 h-full w-full ${editingBgFitClass}`}
                              />
                              {editingScrimAlpha > 0 && (
                                <div
                                  aria-hidden="true"
                                  className="absolute inset-0"
                                  style={{
                                    background: `rgba(8,10,14,${Math.min(0.85, Math.max(0, editingScrimAlpha))})`,
                                  }}
                                />
                              )}
                            </>
                          )}
                          <InlineSlideTextSurface
                            slide={editingSlide}
                            titleColor={editingTitleColor}
                            bodyColor={editingBodyColor}
                            previewTitlePx={editingTitlePx}
                            previewBodyPx={editingBodyPx}
                            fontStack={editingFontStack}
                            isCardDarkSurface={editingIsDark}
                            alignClass={editingAlignClass}
                            onUpdateContent={(patch) =>
                              onUpdateSlideContent(activeSermon.id, editingSlide.index, patch)
                            }
                            onExit={() => setEditingStyleSlide(null)}
                          />
                        </div>

                        <SlideStyleToolbar
                          variant="inline"
                          slide={editingSlide}
                          totalSlides={activeSermon.slides!.length}
                          hasBackgroundImage={Boolean(editingBgUrl)}
                          deckMediaRefs={activeSermon.mediaRefs}
                          mediaUrls={slideMediaUrls}
                          onUpdateStyle={(patch) =>
                            onUpdateSlideStyle(activeSermon.id, editingSlide.index, patch)
                          }
                          onUpdateContent={(patch) =>
                            onUpdateSlideContent(activeSermon.id, editingSlide.index, patch)
                          }
                          onAddSlideAfter={() => {
                            onAddSlideAfter(activeSermon.id, editingSlide.index);
                            setEditingStyleSlide(editingSlide.index + 1);
                          }}
                          onDuplicateSlide={() => {
                            onDuplicateSlide(activeSermon.id, editingSlide.index);
                            setEditingStyleSlide(editingSlide.index + 1);
                          }}
                          onDeleteSlide={() => {
                            onDeleteSlide(activeSermon.id, editingSlide.index);
                            setEditingStyleSlide(null);
                          }}
                          onApplyAll={() =>
                            onApplySlideStyleAll(activeSermon.id, editingStyle ?? {})
                          }
                          onResetStyle={() =>
                            onResetSlideStyle(activeSermon.id, editingSlide.index)
                          }
                          onReplaceBackgroundImage={(file) =>
                            onReplaceSlideBackground(
                              activeSermon.id,
                              editingSlide.index,
                              file
                            )
                          }
                          onRemoveBackground={() =>
                            onRemoveSlideBackground(activeSermon.id, editingSlide.index)
                          }
                          onClose={() => setEditingStyleSlide(null)}
                        />
                      </div>
                    );
                  })()}
                </div>
              ) : hasSlides && sermonViewMode === 'slides' ? (
                <ol className="space-y-4">
                  {activeSermon.slides!.map((slide, idx) => {
                    const style = slide.style;
                    const safePresetBgUrl = sanitizeBackdropDisplayUrl(style?.backgroundUrl);
                    const presetBgMeta = safePresetBgUrl
                      ? BACKDROP_OPTIONS.find((opt) => opt.imageUrl === safePresetBgUrl)
                      : undefined;
                    const bgUrl =
                      (style?.backgroundMediaId
                        ? slideMediaUrls[style.backgroundMediaId]
                        : undefined) ?? safePresetBgUrl;
                    const safeGradient = sanitizeGradientCss(style?.backgroundGradient);
                    const safeBgColor = sanitizeHexColor(style?.backgroundColor);
                    const hasCustomBg = Boolean(bgUrl || safeGradient || safeBgColor);
                    const isCardDarkSurface = bgUrl
                      ? presetBgMeta
                        ? !presetBgMeta.isLight
                        : true
                      : safeGradient
                        ? true
                        : safeBgColor
                          ? !isLightHexColor(safeBgColor)
                          : isDark;
                    const scrimAlpha =
                      (style?.backgroundScrim ?? DEFAULT_SCRIM_PERCENT) / 100;
                    const fontStack = style?.fontFamily
                      ? resolveSlideFontStack(style.fontFamily)
                      : undefined;
                    const titleColor = sanitizeHexColor(style?.titleColor);
                    const bodyColor = sanitizeHexColor(style?.bodyColor);
                    const linkColor = sanitizeHexColor(style?.linkColor);
                    const alignClass =
                      style?.textAlign === 'center'
                        ? 'text-center'
                        : style?.textAlign === 'right'
                          ? 'text-right'
                          : style?.textAlign === 'justify'
                            ? 'text-justify'
                            : 'text-left';
                    const bgFitClass = resolveObjectFitClass(style?.backgroundFit);
                    const textShadowCss = resolveTextShadowCss(
                      style?.textShadow ?? (hasCustomBg && isCardDarkSurface ? 'soft' : 'none'),
                      !isCardDarkSurface
                    );
                    const isEditingThis = editingStyleSlide === slide.index;
                    const isEditingTextThis = editingTextSlide === slide.index;

                    const previewTitlePx = style?.titleSizePx
                      ? clampNumber(style.titleSizePx * 0.48, 17, 32)
                      : undefined;
                    const previewBodyPx = style?.bodySizePx
                      ? clampNumber(style.bodySizePx * 0.58, 13, 24)
                      : undefined;

                    return (
                      <li
                        key={slide.index}
                        className="rounded-[14px] border border-black/[0.07] dark:border-white/[0.08] bg-[#F5F5F7]/75 dark:bg-[#1C1C1E]/75 p-4 sm:p-5 space-y-3"
                      >
                        {/* Slide Header Row */}
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-1.5">
                            <span className="font-mono text-xs tabular-nums text-[#007AFF] dark:text-[#0A84FF]">
                              Trang {String(slide.index).padStart(2, '0')}
                            </span>
                            <button
                              type="button"
                              disabled={idx === 0}
                              onClick={() => onMoveSlide(activeSermon.id, slide.index, -1)}
                              title="Chuyển trang lên"
                              aria-label={`Chuyển trang ${slide.index} lên`}
                              className="p-1 rounded-md text-[#6E6E73] dark:text-[#A1A1A6] hover:text-[#1D1D1F] dark:hover:text-[#F5F5F7] hover:bg-black/[0.06] dark:hover:bg-white/[0.10] disabled:opacity-30 cursor-pointer disabled:cursor-not-allowed"
                            >
                              <ArrowUp className="w-3 h-3" aria-hidden="true" />
                            </button>
                            <button
                              type="button"
                              disabled={idx === activeSermon.slides!.length - 1}
                              onClick={() => onMoveSlide(activeSermon.id, slide.index, 1)}
                              title="Chuyển trang xuống"
                              aria-label={`Chuyển trang ${slide.index} xuống`}
                              className="p-1 rounded-md text-[#6E6E73] dark:text-[#A1A1A6] hover:text-[#1D1D1F] dark:hover:text-[#F5F5F7] hover:bg-black/[0.06] dark:hover:bg-white/[0.10] disabled:opacity-30 cursor-pointer disabled:cursor-not-allowed"
                            >
                              <ArrowDown className="w-3 h-3" aria-hidden="true" />
                            </button>
                          </div>
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() =>
                                setEditingTextSlide((cur) =>
                                  cur === slide.index ? null : slide.index
                                )
                              }
                              aria-pressed={isEditingTextThis}
                              className={`inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                                isEditingTextThis
                                  ? 'bg-emerald-600 text-white hover:bg-emerald-700 font-semibold'
                                  : 'text-[#6E6E73] dark:text-[#A1A1A6] hover:bg-black/[0.06] dark:hover:bg-white/[0.10] hover:text-[#1D1D1F] dark:hover:text-[#F5F5F7]'
                              }`}
                            >
                              {isEditingTextThis ? (
                                <>
                                  <Check className="w-3.5 h-3.5" aria-hidden="true" />
                                  <span>Xong</span>
                                </>
                              ) : (
                                <>
                                  <Type className="w-3.5 h-3.5" aria-hidden="true" />
                                  <span>Sửa chữ</span>
                                </>
                              )}
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                setEditingStyleSlide((cur) =>
                                  cur === slide.index ? null : slide.index
                                )
                              }
                              aria-expanded={isEditingThis}
                              className={`inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                                isEditingThis
                                  ? 'bg-[#007AFF] text-white dark:bg-[#0A84FF] dark:text-white'
                                  : 'text-[#6E6E73] dark:text-[#A1A1A6] hover:bg-black/[0.06] dark:hover:bg-white/[0.10] hover:text-[#1D1D1F] dark:hover:text-[#F5F5F7]'
                              }`}
                            >
                              <Palette className="w-3.5 h-3.5" aria-hidden="true" />
                              <span>Định dạng</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => onPresentDeck(activeSermon, idx)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium rounded-md text-[#6E6E73] dark:text-[#A1A1A6] hover:bg-black/[0.06] dark:hover:bg-white/[0.10] hover:text-[#1D1D1F] dark:hover:text-[#F5F5F7] transition-colors cursor-pointer whitespace-nowrap shrink-0"
                            >
                              <Presentation className="w-3.5 h-3.5" aria-hidden="true" />
                              <span>Chiếu trang</span>
                            </button>
                          </div>
                        </div>

                        {/* Live Slide Visual Preview Surface */}
                        <div
                          style={{
                            backgroundColor: hasCustomBg ? safeBgColor : undefined,
                            backgroundImage:
                              !bgUrl && safeGradient ? safeGradient : undefined,
                            fontFamily: fontStack,
                            textShadow: textShadowCss,
                          }}
                          className={`relative overflow-hidden rounded-lg px-5 py-5 sm:px-7 sm:py-6 space-y-2.5 ${alignClass} ${
                            hasCustomBg
                              ? 'border border-black/15 dark:border-white/15'
                              : 'bg-white/80 dark:bg-[#2C2C2E] border border-black/[0.08] dark:border-white/[0.09]'
                          }`}
                        >
                          {bgUrl && (
                            <>
                              <img
                                src={bgUrl}
                                alt=""
                                aria-hidden="true"
                                referrerPolicy="no-referrer"
                                data-testid={`slide-card-bg-${slide.index}`}
                                className={`absolute inset-0 h-full w-full ${bgFitClass}`}
                              />
                              {scrimAlpha > 0 && (
                                <div
                                  aria-hidden="true"
                                  className="absolute inset-0"
                                  style={{
                                    background: `rgba(8,10,14,${Math.min(0.85, Math.max(0, scrimAlpha))})`,
                                  }}
                                />
                              )}
                            </>
                          )}

                          {isEditingTextThis ? (
                            <InlineSlideTextSurface
                              slide={slide}
                              titleColor={titleColor}
                              bodyColor={bodyColor}
                              previewTitlePx={previewTitlePx}
                              previewBodyPx={previewBodyPx}
                              fontStack={fontStack}
                              isCardDarkSurface={isCardDarkSurface}
                              alignClass={alignClass}
                              onUpdateContent={(patch) =>
                                onUpdateSlideContent(activeSermon.id, slide.index, patch)
                              }
                              onExit={() => setEditingTextSlide(null)}
                            />
                          ) : (
                            <div
                              onDoubleClick={() => setEditingTextSlide(slide.index)}
                              title="Bấm đúp để sửa chữ trực tiếp trên trang"
                              className="relative z-10 space-y-2 cursor-text"
                            >
                              <h3
                                style={{
                                  color: titleColor,
                                  fontSize: previewTitlePx
                                    ? `${previewTitlePx}px`
                                    : undefined,
                                  fontWeight: (style?.titleBold ?? true) ? 700 : 400,
                                  fontStyle: style?.titleItalic ? 'italic' : 'normal',
                                  textDecorationLine: style?.titleUnderline
                                    ? 'underline'
                                    : undefined,
                                  textTransform: style?.titleUppercase
                                    ? 'uppercase'
                                    : undefined,
                                }}
                                className={`leading-snug ${
                                  !fontStack ? 'font-serif' : ''
                                } ${!previewTitlePx ? 'text-lg' : ''} ${
                                  !titleColor
                                    ? isCardDarkSurface
                                      ? 'text-[#F6F3EC]'
                                      : 'text-[#1D1D1F]'
                                    : ''
                                }`}
                              >
                                <RichSlideText
                                  text={slide.title}
                                  isLight={!isCardDarkSurface}
                                  linkColor={
                                    linkColor ??
                                    (hasCustomBg && isCardDarkSurface
                                      ? '#FDE047'
                                      : undefined)
                                  }
                                  formatRefDisplay={(ref) =>
                                    translation === 'ede'
                                      ? ref.edeCanonicalLabel
                                      : ref.canonicalLabel
                                  }
                                  onProjectReference={(ref) =>
                                    onProjectReference(ref, sermonRefs)
                                  }
                                />
                              </h3>

                              {slide.body.length > 0 && (
                                <div className="space-y-1.5 w-full">
                                  {slide.body.map((line, lineIdx) => (
                                    <p
                                      key={lineIdx}
                                      style={{
                                        color: bodyColor,
                                        fontSize: previewBodyPx
                                          ? `${previewBodyPx}px`
                                          : undefined,
                                        fontWeight: style?.bodyBold ? 700 : 400,
                                        fontStyle: style?.bodyItalic ? 'italic' : 'normal',
                                        textDecorationLine: style?.bodyUnderline
                                          ? 'underline'
                                          : undefined,
                                        lineHeight: style?.lineHeight,
                                      }}
                                      className={`leading-relaxed ${
                                        !previewBodyPx ? 'text-[15px]' : ''
                                      } ${
                                        !bodyColor
                                          ? isCardDarkSurface
                                            ? 'text-[#EAE5DA]'
                                            : 'text-[#1E293B]'
                                          : ''
                                      }`}
                                    >
                                      <RichSlideText
                                        text={line}
                                        isLight={!isCardDarkSurface}
                                        linkColor={
                                          linkColor ??
                                          (hasCustomBg && isCardDarkSurface
                                            ? '#FDE047'
                                            : undefined)
                                        }
                                        formatRefDisplay={(ref) =>
                                          translation === 'ede'
                                            ? ref.edeCanonicalLabel
                                            : ref.canonicalLabel
                                        }
                                        onProjectReference={(ref) =>
                                          onProjectReference(ref, sermonRefs)
                                        }
                                      />
                                    </p>
                                  ))}
                                </div>
                              )}
                            </div>
                          )}
                        </div>

                        {/* Inline 4-tab PowerPoint Style Editor */}
                        {isEditingThis && (
                          <SlideStyleToolbar
                            variant="inline"
                            slide={slide}
                            totalSlides={activeSermon.slides!.length}
                            hasBackgroundImage={Boolean(bgUrl)}
                            deckMediaRefs={activeSermon.mediaRefs}
                            mediaUrls={slideMediaUrls}
                            onUpdateStyle={(patch) =>
                              onUpdateSlideStyle(activeSermon.id, slide.index, patch)
                            }
                            onUpdateContent={(patch) =>
                              onUpdateSlideContent(activeSermon.id, slide.index, patch)
                            }
                            onAddSlideAfter={() => {
                              onAddSlideAfter(activeSermon.id, slide.index);
                              setEditingStyleSlide(slide.index + 1);
                            }}
                            onDuplicateSlide={() => {
                              onDuplicateSlide(activeSermon.id, slide.index);
                              setEditingStyleSlide(slide.index + 1);
                            }}
                            onDeleteSlide={() => {
                              onDeleteSlide(activeSermon.id, slide.index);
                              setEditingStyleSlide(null);
                            }}
                            onApplyAll={() =>
                              onApplySlideStyleAll(activeSermon.id, style ?? {})
                            }
                            onResetStyle={() =>
                              onResetSlideStyle(activeSermon.id, slide.index)
                            }
                            onReplaceBackgroundImage={(file) =>
                              onReplaceSlideBackground(
                                activeSermon.id,
                                slide.index,
                                file
                              )
                            }
                            onRemoveBackground={() =>
                              onRemoveSlideBackground(activeSermon.id, slide.index)
                            }
                            onClose={() => setEditingStyleSlide(null)}
                          />
                        )}

                        {slide.notes && (
                          <p className="pt-1 text-xs leading-relaxed text-[#64748B] dark:text-[#94A3B8] whitespace-pre-line">
                            <span className="font-semibold text-[#475569] dark:text-[#94A3B8]">
                              Ghi chú:{' '}
                            </span>
                            <InlineLinkedText
                              text={slide.notes}
                              translation={translation}
                              activeLabel={activeProjectionLabel}
                              onProjectReference={(ref) =>
                                onProjectReference(ref, sermonRefs)
                              }
                            />
                          </p>
                        )}

                        {slide.references.length > 0 && (
                          <div className="pt-0.5 flex flex-wrap items-center gap-x-3 gap-y-1.5">
                            {slide.references.map((label) => {
                              const parsed = parseBibleReference(label);
                              if (!parsed) return null;
                              const display =
                                translation === 'ede'
                                  ? parsed.edeCanonicalLabel
                                  : translation === 'bilingual'
                                    ? `${parsed.canonicalLabel} · ${parsed.edeBookName}`
                                    : parsed.canonicalLabel;
                              return (
                                <button
                                  key={label}
                                  type="button"
                                  onClick={() => onProjectReference(parsed, sermonRefs)}
                                  className="inline-flex items-center gap-1 text-xs font-medium text-[#007AFF] dark:text-[#0A84FF] hover:underline cursor-pointer whitespace-nowrap"
                                >
                                  <Presentation className="w-3 h-3 shrink-0" aria-hidden="true" />
                                  <span>Chiếu {display}</span>
                                </button>
                              );
                            })}
                          </div>
                        )}
                      </li>
                    );
                  })}
                </ol>
              ) : (
                <div
                  data-copyable="true"
                  className="pt-2 max-w-[68ch] select-text cursor-text"
                >
                  <RichSermonText
                    content={activeSermon.content}
                    translation={translation}
                    activeLabel={activeProjectionLabel}
                    onProjectReference={(ref) => onProjectReference(ref, sermonRefs)}
                  />
                </div>
              )}
            </div>
          )}
        </article>

        {/* Right pane: Inspector */}
        <aside className="space-y-3 lg:sticky lg:top-[76px] rounded-[16px] app-sidebar backdrop-blur-xl border p-4">
          <div className="flex items-baseline justify-between">
            <h2 className="text-[12px] font-semibold text-[#6E6E73] dark:text-[#A1A1A6]">
              Các câu trong bài giảng
            </h2>
            <span className="text-xs font-mono tabular-nums text-[#86868B] dark:text-[#8E8E93]">
              {sermonRefs.length}
            </span>
          </div>

          {sermonRefs.length === 0 ? (
            <p className="text-sm text-[#6E6E73] dark:text-[#A1A1A6] leading-relaxed">
              Chưa tìm thấy địa chỉ Kinh Thánh nào trong nội dung bài giảng.
            </p>
          ) : (
            <ul className="divide-y divide-black/[0.06] dark:divide-white/[0.07]">
              {sermonRefs.map((ref) => {
                const preview = getCachedVersePreview(ref, translation);
                const isActive = activeProjectionLabel === ref.canonicalLabel;
                const displayRef =
                  translation === 'ede'
                    ? ref.edeCanonicalLabel
                    : translation === 'bilingual'
                      ? `${ref.canonicalLabel} · ${ref.edeBookName}`
                      : ref.canonicalLabel;
                return (
                  <li key={ref.canonicalLabel} className="py-3 first:pt-1 last:pb-1">
                    <div className="flex items-start justify-between gap-2">
                      <div
                        data-copyable="true"
                        onClick={() => {
                          if (hasActiveTextSelection()) return;
                          onProjectReference(ref, sermonRefs);
                        }}
                        className="flex-1 min-w-0 text-left group select-text cursor-text"
                      >
                        <p
                          className={`font-serif text-[14.5px] font-semibold leading-snug transition-colors ${
                            isActive
                              ? 'text-[#007AFF] dark:text-[#0A84FF]'
                              : 'text-[#1D1D1F] dark:text-[#F5F5F7] group-hover:text-[#007AFF] dark:group-hover:text-[#0A84FF]'
                          }`}
                        >
                          {displayRef}
                        </p>
                        {preview && (
                          <p className="mt-1 text-xs leading-relaxed text-[#6E6E73] dark:text-[#A1A1A6] line-clamp-2">
                            {preview}
                          </p>
                        )}
                      </div>

                      <div className="flex items-center gap-0.5 shrink-0 pt-0.5">
                        <button
                          type="button"
                          onClick={() => onProjectReference(ref, sermonRefs)}
                          aria-label={`Chiếu ${ref.canonicalLabel}`}
                          title="Chiếu toàn màn hình"
                          className="p-1.5 rounded-[7px] app-accent-text hover:bg-[var(--app-accent-soft)] transition-colors cursor-pointer"
                        >
                          <Presentation className="w-4 h-4" aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onAddToQueue(ref)}
                          aria-label={`Thêm ${ref.canonicalLabel} vào danh sách chiếu`}
                          title="Thêm vào danh sách chiếu"
                          className="p-1.5 rounded-[7px] text-[#86868B] dark:text-[#A1A1A6] hover:bg-black/[0.06] dark:hover:bg-white/[0.1] transition-colors cursor-pointer"
                        >
                          <ListPlus className="w-4 h-4" aria-hidden="true" />
                        </button>
                      </div>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </aside>
      </div>
    </div>
  );
}

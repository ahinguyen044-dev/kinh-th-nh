import { useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  ArrowDown,
  ArrowUp,
  FileUp,
  ListPlus,
  Moon,
  Palette,
  Pencil,
  Play,
  Plus,
  Presentation,
  Search,
  Sun,
  Trash2,
} from 'lucide-react';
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
import { useSlideMediaUrls } from '../utils/mediaStore';
import { BACKDROP_OPTIONS } from '../data/backdrops';
import { useCustomBackdrops } from '../context/CustomBackdropContext';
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
import { TranslationSwitch } from './TranslationSwitch';

interface SermonStudioProps {
  sermons: Sermon[];
  activeSermonId: string;
  activeProjectionLabel: string | null;
  workspaceTheme: WorkspaceTheme;
  translation: BibleTranslation;
  onChangeTranslation: (translation: BibleTranslation) => void;
  onToggleTheme: () => void;
  onSelectSermon: (id: string) => void;
  onNewSermon: () => void;
  onImportPptx: () => void;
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
  onToggleTheme,
  onSelectSermon,
  onNewSermon,
  onImportPptx,
  onPresentDeck,
  onUpdateSlideStyle,
  onUpdateSlideContent,
  onAddSlideAfter,
  onDuplicateSlide,
  onDeleteSlide,
  onMoveSlide,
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
  const [editingStyleSlide, setEditingStyleSlide] = useState<number | null>(null);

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

  const handleQuickJump = (e: FormEvent) => {
    e.preventDefault();
    const parsed = parseBibleReference(quickQuery);
    if (!parsed) {
      setQuickError('Chưa nhận ra địa chỉ. Ví dụ: Giăng 3:16, Rm 8:28, Thi 23:1-6');
      return;
    }
    setQuickError('');
    setQuickQuery('');
    onProjectReference(parsed, sermonRefs);
  };

  return (
    <div className="max-w-[1440px] mx-auto px-4 md:px-8 py-6 md:py-8">
      <div className="grid grid-cols-1 lg:grid-cols-[270px_minmax(0,1fr)_310px] gap-8 items-start">
        {/* Left column: Quick Jump + Sermon List */}
        <aside className="space-y-6 lg:sticky lg:top-24">
          <form onSubmit={handleQuickJump} className="space-y-2">
            <label
              htmlFor="quick-verse-input"
              className="block text-xs font-semibold text-[#5A5E66] dark:text-[#98A0AE]"
            >
              Mở nhanh địa chỉ Kinh Thánh
            </label>
            <div className="flex items-center gap-2 rounded-lg border border-[#D8D4C9] dark:border-[#242C3B] bg-white dark:bg-[#141922] px-3 py-2">
              <Search
                className="w-4 h-4 text-[#7D828C] dark:text-[#7E8796] shrink-0"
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
                className="flex-1 min-w-0 bg-transparent text-sm text-[#1C1D20] dark:text-[#F4F1EA] placeholder:text-[#8E929B] outline-none"
              />
              <button
                type="submit"
                className="text-xs font-semibold text-[#8C6719] dark:text-[#DFBE6F] hover:opacity-80 whitespace-nowrap shrink-0 cursor-pointer"
              >
                Chiếu
              </button>
            </div>
            {quickError && (
              <p role="alert" className="text-xs text-[#B42318] dark:text-[#F97066]">
                {quickError}
              </p>
            )}
          </form>

          <div className="space-y-2">
            <span className="block text-xs font-semibold text-[#5A5E66] dark:text-[#98A0AE]">
              Bản dịch Kinh Thánh
            </span>
            <TranslationSwitch value={translation} onChange={onChangeTranslation} />
          </div>

          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-xs font-semibold text-[#5A5E66] dark:text-[#98A0AE]">
                Bài giảng đã lưu
              </h2>
              <button
                type="button"
                onClick={onNewSermon}
                className="inline-flex items-center gap-1 text-xs font-medium text-[#8C6719] dark:text-[#DFBE6F] hover:underline cursor-pointer whitespace-nowrap"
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
                    className={`w-full text-left px-3 py-2.5 rounded-lg transition-colors duration-150 cursor-pointer ${
                      selected
                        ? 'bg-[#EAE6DC] dark:bg-[#19202C] text-[#1C1D20] dark:text-[#F4F1EA]'
                        : 'text-[#4A4E57] dark:text-[#A9B1BE] hover:bg-[#EFECE4] dark:hover:bg-[#141A24]'
                    }`}
                  >
                    <p className="font-serif text-sm font-semibold leading-snug line-clamp-2">
                      {sermon.title}
                    </p>
                    <p className="mt-1 text-xs text-[#6E727B] dark:text-[#848D9D] truncate">
                      {sermon.slides && sermon.slides.length > 0
                        ? `PPTX · ${sermon.slides.length} trang${sermon.mainReference ? ` · ${sermon.mainReference}` : ''}`
                        : sermon.mainReference || sermon.date}
                    </p>
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              onClick={onImportPptx}
              className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 text-xs font-medium rounded-lg border border-dashed border-[#C9C4B6] dark:border-[#2C3546] text-[#4A4E57] dark:text-[#C8CFD9] hover:border-[#9A7422] hover:text-[#8C6719] dark:hover:border-[#D4AE58] dark:hover:text-[#DFBE6F] hover:bg-[#EFECE4]/60 dark:hover:bg-[#171D28] transition-colors cursor-pointer whitespace-nowrap"
            >
              <FileUp className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>Nhập từ PowerPoint (.pptx)</span>
            </button>
          </div>

          <div className="pt-4 border-t border-[#E5E2D9] dark:border-[#1E2430] flex items-center justify-between">
            <span className="text-xs text-[#62666D] dark:text-[#8E96A4]">
              Nền bàn soạn
            </span>
            <button
              type="button"
              onClick={onToggleTheme}
              aria-label={
                workspaceTheme === 'dark'
                  ? 'Chuyển sang giao diện sáng'
                  : 'Chuyển sang giao diện tối'
              }
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-md border border-[#DCD8CD] dark:border-[#242C3B] text-[#3E424A] dark:text-[#C8CFD9] hover:bg-[#ECEAE3] dark:hover:bg-[#19202C] transition-colors cursor-pointer"
            >
              {workspaceTheme === 'dark' ? (
                <>
                  <Sun className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Sáng</span>
                </>
              ) : (
                <>
                  <Moon className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Tối</span>
                </>
              )}
            </button>
          </div>
        </aside>

        {/* Center column: Editorial Sermon Manuscript */}
        <article className="min-w-0">
          {!activeSermon ? (
            <div className="py-20 text-center space-y-4 border border-dashed border-[#D5D1C6] dark:border-[#2A3242] rounded-xl px-6">
              <h1 className="font-serif text-2xl font-semibold text-[#1C1D20] dark:text-[#F4F1EA]">
                Chưa có bài giảng nào
              </h1>
              <p className="text-sm text-[#62666D] dark:text-[#98A0AE] max-w-md mx-auto">
                Tạo dàn ý bài giảng đầu tiên. Mọi địa chỉ Kinh Thánh bạn viết sẽ tự động trở thành nút bấm chiếu toàn màn hình.
              </p>
              <button
                type="button"
                onClick={onNewSermon}
                className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium rounded-lg bg-[#1C1D20] text-[#F7F6F2] dark:bg-[#D4AE58] dark:text-[#0D1016] cursor-pointer"
              >
                <Plus className="w-4 h-4" aria-hidden="true" />
                <span>Tạo bài giảng mới</span>
              </button>
            </div>
          ) : (
            <div className="bg-[#FDFCF9] dark:bg-[#12161F] border border-[#E5E2D9] dark:border-[#1E2430] rounded-xl px-6 py-7 sm:px-10 sm:py-9">
              {/* Quiet unboxed metadata row (zero pills) */}
              <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-[#ECE8DE] dark:border-[#1E2430]">
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[#62666D] dark:text-[#98A0AE]">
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
                        className="font-medium text-[#8C6719] dark:text-[#DFBE6F] hover:underline cursor-pointer"
                      >
                        {activeSermon.mainReference}
                      </button>
                    </>
                  )}
                </div>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => onEditSermon(activeSermon)}
                    aria-label={`Chỉnh sửa ${activeSermon.title}`}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-md text-[#4A4E57] hover:bg-[#EFECE4] dark:text-[#B8C0CC] dark:hover:bg-[#1D2432] transition-colors cursor-pointer whitespace-nowrap"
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
                        className="px-2.5 py-1.5 text-xs font-medium rounded-md bg-[#B42318] text-white hover:bg-[#912018] cursor-pointer whitespace-nowrap"
                      >
                        Xác nhận xóa
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(null)}
                        className="px-2 py-1.5 text-xs text-[#62666D] dark:text-[#98A0AE] hover:underline cursor-pointer"
                      >
                        Hủy
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteId(activeSermon.id)}
                      aria-label={`Xóa ${activeSermon.title}`}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-md text-[#62666D] hover:text-[#B42318] hover:bg-[#FEE4E2]/50 dark:text-[#98A0AE] dark:hover:text-[#F97066] dark:hover:bg-[#4A1C1A]/40 transition-colors cursor-pointer whitespace-nowrap"
                    >
                      <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Xóa</span>
                    </button>
                  )}
                </div>
              </div>

              <header className="pt-6 pb-6 space-y-3">
                <h1 className="font-serif text-2xl sm:text-[32px] font-semibold leading-tight tracking-tight text-[#1C1D20] dark:text-[#F4F1EA] text-balance">
                  {activeSermon.title}
                </h1>
                {activeSermon.summary && (
                  <p className="text-[15px] leading-relaxed text-[#585C65] dark:text-[#A3ACB9] max-w-[65ch]">
                    {activeSermon.summary}
                  </p>
                )}
                <p className="pt-1 text-xs text-[#7D6530] dark:text-[#C8AE72]">
                  Bấm trực tiếp vào bất kỳ địa chỉ Kinh Thánh được gạch chân bên dưới để mở ngay màn chiếu toàn màn hình.
                </p>
              </header>

              {hasSlides && (
                <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-1 p-1 rounded-lg bg-[#ECEAE3] dark:bg-[#161B25] w-fit">
                    <button
                      type="button"
                      onClick={() => setSermonViewMode('slides')}
                      className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                        sermonViewMode === 'slides'
                          ? 'bg-white dark:bg-[#232B3A] text-[#1C1D20] dark:text-[#F4F1EA] shadow-xs'
                          : 'text-[#62666D] dark:text-[#98A0AE]'
                      }`}
                    >
                      Trang chiếu ({activeSermon.slides!.length})
                    </button>
                    <button
                      type="button"
                      onClick={() => setSermonViewMode('outline')}
                      className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                        sermonViewMode === 'outline'
                          ? 'bg-white dark:bg-[#232B3A] text-[#1C1D20] dark:text-[#F4F1EA] shadow-xs'
                          : 'text-[#62666D] dark:text-[#98A0AE]'
                      }`}
                    >
                      Dàn ý văn bản
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={() => onPresentDeck(activeSermon, 0)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg border border-[#9A7422]/45 dark:border-[#D4AE58]/50 text-[#8C6719] dark:text-[#DFBE6F] hover:bg-[#9A7422]/10 dark:hover:bg-[#D4AE58]/15 transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <Play className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    <span>Trình chiếu slide</span>
                  </button>
                </div>
              )}

              {hasSlides && sermonViewMode === 'slides' ? (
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
                          : workspaceTheme === 'dark';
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

                    const previewTitlePx = style?.titleSizePx
                      ? clampNumber(style.titleSizePx * 0.48, 17, 32)
                      : undefined;
                    const previewBodyPx = style?.bodySizePx
                      ? clampNumber(style.bodySizePx * 0.58, 13, 24)
                      : undefined;

                    return (
                      <li
                        key={slide.index}
                        className="rounded-xl border border-[#E5E2D9] dark:border-[#202735] bg-[#F9F8F4] dark:bg-[#161C27] p-4 sm:p-5 space-y-3"
                      >
                        {/* Slide Header Row */}
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-1.5">
                            <span className="font-mono text-xs tabular-nums text-[#8C6719] dark:text-[#DFBE6F]">
                              Trang {String(slide.index).padStart(2, '0')}
                            </span>
                            <button
                              type="button"
                              disabled={idx === 0}
                              onClick={() => onMoveSlide(activeSermon.id, slide.index, -1)}
                              title="Chuyển trang lên"
                              aria-label={`Chuyển trang ${slide.index} lên`}
                              className="p-1 rounded text-[#7D828C] hover:text-[#1C1D20] dark:hover:text-[#F4F1EA] hover:bg-[#EAE6DC] dark:hover:bg-[#222B3B] disabled:opacity-30 cursor-pointer disabled:cursor-not-allowed"
                            >
                              <ArrowUp className="w-3 h-3" aria-hidden="true" />
                            </button>
                            <button
                              type="button"
                              disabled={idx === activeSermon.slides!.length - 1}
                              onClick={() => onMoveSlide(activeSermon.id, slide.index, 1)}
                              title="Chuyển trang xuống"
                              aria-label={`Chuyển trang ${slide.index} xuống`}
                              className="p-1 rounded text-[#7D828C] hover:text-[#1C1D20] dark:hover:text-[#F4F1EA] hover:bg-[#EAE6DC] dark:hover:bg-[#222B3B] disabled:opacity-30 cursor-pointer disabled:cursor-not-allowed"
                            >
                              <ArrowDown className="w-3 h-3" aria-hidden="true" />
                            </button>
                          </div>
                          <div className="flex items-center gap-1">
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
                                  ? 'bg-[#8C6719] text-white dark:bg-[#D4AE58] dark:text-[#0D1016]'
                                  : 'text-[#62666D] dark:text-[#98A0AE] hover:bg-[#EAE6DC] dark:hover:bg-[#222B3B] hover:text-[#1C1D20] dark:hover:text-[#F4F1EA]'
                              }`}
                            >
                              <Palette className="w-3.5 h-3.5" aria-hidden="true" />
                              <span>Định dạng</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => onPresentDeck(activeSermon, idx)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium rounded-md text-[#62666D] dark:text-[#98A0AE] hover:bg-[#EAE6DC] dark:hover:bg-[#222B3B] hover:text-[#1C1D20] dark:hover:text-[#F4F1EA] transition-colors cursor-pointer whitespace-nowrap shrink-0"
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
                              : 'bg-white/75 dark:bg-[#111620] border border-[#ECE8DE] dark:border-[#242C3B]'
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

                          <div className="relative z-10 space-y-2">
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
                                    : 'text-[#1C1D20]'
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
                                          : 'text-[#2F3238]'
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
                          <p className="pt-1 text-xs leading-relaxed text-[#62666D] dark:text-[#98A0AE] whitespace-pre-line">
                            <span className="font-semibold text-[#5A5E66] dark:text-[#B8C0CC]">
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
                                  className="inline-flex items-center gap-1 text-xs font-medium text-[#8C6719] dark:text-[#DFBE6F] hover:underline cursor-pointer whitespace-nowrap"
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
                <div className="pt-2 max-w-[68ch]">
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

        {/* Right column: Extracted Scripture Index */}
        <aside className="space-y-4 lg:sticky lg:top-24">
          <div className="flex items-baseline justify-between">
            <h2 className="text-xs font-semibold text-[#5A5E66] dark:text-[#98A0AE]">
              Các câu trong bài giảng
            </h2>
            <span className="text-xs font-mono tabular-nums text-[#7D828C] dark:text-[#7E8796]">
              {sermonRefs.length}
            </span>
          </div>

          {sermonRefs.length === 0 ? (
            <p className="text-sm text-[#62666D] dark:text-[#8E96A4] leading-relaxed">
              Chưa tìm thấy địa chỉ Kinh Thánh nào trong nội dung bài giảng.
            </p>
          ) : (
            <ul className="divide-y divide-[#E5E2D9] dark:divide-[#1E2430] border-t border-b border-[#E5E2D9] dark:border-[#1E2430]">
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
                  <li key={ref.canonicalLabel} className="py-3">
                    <div className="flex items-start justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => onProjectReference(ref, sermonRefs)}
                        className="flex-1 min-w-0 text-left group cursor-pointer"
                      >
                        <p
                          className={`font-serif text-[15px] font-semibold leading-snug transition-colors ${
                            isActive
                              ? 'text-[#8C6719] dark:text-[#E3C170]'
                              : 'text-[#1C1D20] dark:text-[#F1EFE9] group-hover:text-[#8C6719] dark:group-hover:text-[#E3C170]'
                          }`}
                        >
                          {displayRef}
                        </p>
                        {preview && (
                          <p className="mt-1 text-xs leading-relaxed text-[#62666D] dark:text-[#929BA9] line-clamp-2">
                            {preview}
                          </p>
                        )}
                      </button>

                      <div className="flex items-center gap-0.5 shrink-0 pt-0.5">
                        <button
                          type="button"
                          onClick={() => onProjectReference(ref, sermonRefs)}
                          aria-label={`Chiếu ${ref.canonicalLabel}`}
                          title="Chiếu toàn màn hình"
                          className="p-1.5 rounded-md text-[#8C6719] dark:text-[#DFBE6F] hover:bg-[#9A7422]/12 dark:hover:bg-[#D4AE58]/15 transition-colors cursor-pointer"
                        >
                          <Presentation className="w-4 h-4" aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onAddToQueue(ref)}
                          aria-label={`Thêm ${ref.canonicalLabel} vào danh sách chiếu`}
                          title="Thêm vào danh sách chiếu"
                          className="p-1.5 rounded-md text-[#62666D] dark:text-[#98A0AE] hover:bg-[#EAE6DC] dark:hover:bg-[#1E2532] transition-colors cursor-pointer"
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

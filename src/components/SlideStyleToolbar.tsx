import { useRef, useState } from 'react';
import {
  AlignCenter,
  AlignJustify,
  AlignLeft,
  AlignRight,
  AlignVerticalJustifyCenter,
  AlignVerticalJustifyEnd,
  AlignVerticalJustifyStart,
  Bold,
  Copy,
  CopyCheck,
  ImagePlus,
  Italic,
  Minus,
  Plus,
  RotateCcw,
  Trash2,
  Underline,
  X,
} from 'lucide-react';
import { BACKDROP_CATEGORIES, BACKDROP_OPTIONS } from '../data/backdrops';
import { useCustomBackdrops } from '../context/CustomBackdropContext';
import { CustomBackdropManager } from './CustomBackdropManager';
import type {
  BackdropCategory,
  SermonSlide,
  SlideBackgroundFit,
  SlideContentWidth,
  SlideMediaRef,
  SlideStyle,
  SlideTextShadow,
  SlideVerticalAlign,
} from '../types/bible';
import { richTextToPlainText } from '../utils/richText';
import {
  BODY_SIZE_MAX,
  BODY_SIZE_MIN,
  clampFloat,
  clampNumber,
  DEFAULT_SCRIM_PERCENT,
  SLIDE_BG_SWATCHES,
  SLIDE_FONT_OPTIONS,
  SLIDE_GRADIENT_PRESETS,
  SLIDE_LINK_SWATCHES,
  SLIDE_TEXT_SWATCHES,
  TITLE_SIZE_MAX,
  TITLE_SIZE_MIN,
} from '../utils/slideStyles';

type ToolbarTab = 'text' | 'frame' | 'background' | 'content';

interface SlideStyleToolbarProps {
  variant: 'inline' | 'overlay';
  slide: SermonSlide;
  totalSlides: number;
  hasBackgroundImage?: boolean;
  deckMediaRefs?: SlideMediaRef[];
  mediaUrls?: Record<string, string>;
  onUpdateStyle: (patch: Partial<SlideStyle>) => void;
  onUpdateContent: (patch: { title?: string; body?: string[]; notes?: string }) => void;
  onAddSlideAfter: () => void;
  onDuplicateSlide: () => void;
  onDeleteSlide: () => void;
  onApplyAll: () => void;
  onResetStyle: () => void;
  onReplaceBackgroundImage: (file: File) => Promise<void>;
  onRemoveBackground: () => void;
  onClose?: () => void;
}

export function SlideStyleToolbar({
  variant,
  slide,
  totalSlides,
  hasBackgroundImage = false,
  deckMediaRefs = [],
  mediaUrls = {},
  onUpdateStyle,
  onUpdateContent,
  onAddSlideAfter,
  onDuplicateSlide,
  onDeleteSlide,
  onApplyAll,
  onResetStyle,
  onReplaceBackgroundImage,
  onRemoveBackground,
  onClose,
}: SlideStyleToolbarProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [activeTab, setActiveTab] = useState<ToolbarTab>('text');
  const [bgCategory, setBgCategory] = useState<'all' | BackdropCategory>('all');
  const [uploadBusy, setUploadBusy] = useState(false);
  const [uploadError, setUploadError] = useState('');
  const { customBackdrops } = useCustomBackdrops();
  const [appliedNotice, setAppliedNotice] = useState(false);

  const selectedCustomId = customBackdrops.find((b) =>
    b.source === 'file'
      ? b.mediaId && b.mediaId === slide.style?.backgroundMediaId
      : b.url && b.url === slide.style?.backgroundUrl
  )?.id;

  const photoBackdrops = BACKDROP_OPTIONS.filter(
    (opt) =>
      Boolean(opt.imageUrl) &&
      (bgCategory === 'all' || opt.category === bgCategory)
  );

  const style = slide.style;
  const isOverlay = variant === 'overlay';
  const currentFont = style?.fontFamily ?? 'lora';
  const currentAlign = style?.textAlign ?? 'left';
  const currentVerticalAlign: SlideVerticalAlign = style?.verticalAlign ?? 'middle';
  const currentWidth: SlideContentWidth = style?.contentWidth ?? 'wide';
  const currentTitleSize = style?.titleSizePx ?? (isOverlay ? 52 : 44);
  const currentBodySize = style?.bodySizePx ?? (isOverlay ? 28 : 24);
  const currentTitleColor = style?.titleColor ?? '#FFFFFF';
  const currentBodyColor = style?.bodyColor ?? '#F5EFE4';
  const currentLinkColor = style?.linkColor ?? '#FDE047';
  const currentBgColor = style?.backgroundColor ?? '#1C1917';
  const currentBgFit: SlideBackgroundFit = style?.backgroundFit ?? 'cover';
  const currentScrim = style?.backgroundScrim ?? DEFAULT_SCRIM_PERCENT;
  const currentLineHeight = style?.lineHeight ?? 1.45;
  const currentLetterSpacing = style?.letterSpacingPx ?? 0;
  const currentPaddingX = style?.paddingX ?? 5;
  const currentPaddingY = style?.paddingY ?? 6;
  const currentShadow: SlideTextShadow = style?.textShadow ?? 'soft';

  const containerClass = isOverlay
    ? 'w-[min(96vw,840px)] max-h-[54vh] overflow-y-auto rounded-2xl border border-white/15 bg-stone-950/94 p-4 text-stone-100 shadow-2xl backdrop-blur-xl'
    : 'mt-3 rounded-xl border border-stone-200 bg-stone-50/95 p-3.5 text-stone-800 dark:border-stone-800 dark:bg-stone-900/95 dark:text-stone-100';

  const labelClass = isOverlay
    ? 'text-[11px] font-medium uppercase tracking-wider text-stone-400 whitespace-nowrap'
    : 'text-[11px] font-medium uppercase tracking-wider text-stone-500 dark:text-stone-400 whitespace-nowrap';

  const controlClass = isOverlay
    ? 'rounded-lg border border-white/15 bg-white/10 text-stone-100 hover:bg-white/15 focus:outline-none focus:ring-2 focus:ring-amber-400/60'
    : 'rounded-lg border border-stone-300 bg-white text-stone-800 hover:bg-stone-100 focus:outline-none focus:ring-2 focus:ring-amber-600/40 dark:border-stone-700 dark:bg-stone-800 dark:text-stone-100 dark:hover:bg-stone-700';

  const chipBtnClass = (active: boolean) =>
    `inline-flex h-8 items-center justify-center gap-1 rounded-lg border px-2.5 text-xs font-medium transition cursor-pointer whitespace-nowrap ${
      active
        ? 'border-amber-500 bg-amber-500/20 text-amber-400 dark:text-amber-300'
        : isOverlay
          ? 'border-white/15 bg-white/5 text-stone-300 hover:bg-white/15'
          : 'border-stone-300 bg-white text-stone-600 hover:bg-stone-100 dark:border-stone-700 dark:bg-stone-800 dark:text-stone-300 dark:hover:bg-stone-700'
    }`;

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setUploadError('');
    setUploadBusy(true);
    try {
      await onReplaceBackgroundImage(file);
    } catch (err) {
      setUploadError(
        err instanceof Error ? err.message : 'Không thể tải lên hình nền.'
      );
    } finally {
      setUploadBusy(false);
    }
  };

  const handleApplyAll = () => {
    onApplyAll();
    setAppliedNotice(true);
    window.setTimeout(() => setAppliedNotice(false), 1800);
  };

  const renderColorRow = (
    label: string,
    value: string,
    swatches: string[],
    onChange: (hex: string) => void
  ) => (
    <div className="space-y-1.5 min-w-0">
      <div className="flex items-center justify-between gap-2">
        <span className={labelClass}>{label}</span>
        <span className="font-mono text-[11px] opacity-70 shrink-0">
          {value.toUpperCase()}
        </span>
      </div>
      <div className="flex flex-wrap items-center gap-1.5">
        {swatches.map((hex) => {
          const active = value.toUpperCase() === hex.toUpperCase();
          return (
            <button
              key={hex}
              type="button"
              onClick={() => onChange(hex)}
              title={hex}
              aria-label={`${label} ${hex}`}
              className={`h-6 w-6 rounded-md border transition-transform hover:scale-110 cursor-pointer ${
                active
                  ? 'ring-2 ring-amber-500 ring-offset-1 border-white ring-offset-stone-900'
                  : isOverlay
                    ? 'border-white/30'
                    : 'border-black/20 dark:border-white/25'
              }`}
              style={{ backgroundColor: hex }}
            />
          );
        })}
        <label
          className={`flex h-6 cursor-pointer items-center gap-1 px-1.5 text-[11px] ${controlClass}`}
          title="Chọn màu tùy ý"
        >
          <input
            type="color"
            value={/^#[0-9a-fA-F]{6}$/.test(value) ? value : '#FFFFFF'}
            onChange={(e) => onChange(e.target.value.toUpperCase())}
            className="h-3.5 w-3.5 cursor-pointer border-0 bg-transparent p-0"
          />
          <span>Khác</span>
        </label>
      </div>
    </div>
  );

  const tabs: Array<{ id: ToolbarTab; label: string }> = [
    { id: 'text', label: 'Chữ' },
    { id: 'frame', label: 'Khung & Căn' },
    { id: 'background', label: 'Nền' },
    { id: 'content', label: 'Nội dung' },
  ];

  const availableGallery = deckMediaRefs.filter((m) => Boolean(mediaUrls[m.id]));

  return (
    <div className={containerClass} onClick={(e) => e.stopPropagation()}>
      <input
        ref={fileInputRef}
        type="file"
        accept="image/png,image/jpeg,image/webp,image/gif,image/bmp"
        onChange={handleFileChange}
        className="hidden"
      />

      {/* Header + Tabs */}
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b border-current/10 pb-2.5">
        <div className="flex items-center gap-3 min-w-0">
          <span className="text-xs font-semibold whitespace-nowrap">
            Định dạng trang {slide.index}
          </span>
          <div className="flex items-center gap-1 rounded-lg bg-black/10 dark:bg-white/10 p-0.5">
            {tabs.map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`px-2.5 py-1 text-[11px] font-medium rounded-md transition cursor-pointer whitespace-nowrap ${
                  activeTab === tab.id
                    ? isOverlay
                      ? 'bg-amber-500 text-stone-950'
                      : 'bg-white text-stone-900 shadow-xs dark:bg-stone-700 dark:text-white'
                    : isOverlay
                      ? 'text-stone-300 hover:text-white'
                      : 'text-stone-600 hover:text-stone-900 dark:text-stone-400 dark:hover:text-white'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={handleApplyAll}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-[11px] font-medium whitespace-nowrap cursor-pointer ${
              appliedNotice
                ? 'rounded-lg bg-emerald-600 text-white'
                : isOverlay
                  ? 'rounded-lg bg-amber-500 text-stone-950 hover:bg-amber-400'
                  : 'rounded-lg bg-amber-700 text-white hover:bg-amber-800 dark:bg-amber-600 dark:hover:bg-amber-500'
            }`}
          >
            <CopyCheck className="h-3.5 w-3.5" />
            <span>{appliedNotice ? 'Đã áp dụng' : 'Áp dụng cho tất cả trang'}</span>
          </button>
          <button
            type="button"
            onClick={onResetStyle}
            title="Đặt lại định dạng trang này"
            className={`inline-flex h-7 w-7 items-center justify-center cursor-pointer ${controlClass}`}
          >
            <RotateCcw className="h-3.5 w-3.5" />
          </button>
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              aria-label="Đóng bảng định dạng"
              className={`inline-flex h-7 w-7 items-center justify-center cursor-pointer ${controlClass}`}
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* TAB 1: Chữ */}
      {activeTab === 'text' && (
        <div className="space-y-3">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-12">
            <div className="space-y-1 sm:col-span-5">
              <label className={labelClass} htmlFor={`slide-font-${variant}-${slide.index}`}>
                Phông chữ
              </label>
              <select
                id={`slide-font-${variant}-${slide.index}`}
                value={currentFont}
                onChange={(e) => onUpdateStyle({ fontFamily: e.target.value })}
                className={`h-8 w-full px-2 text-xs ${controlClass}`}
              >
                {SLIDE_FONT_OPTIONS.map((opt) => (
                  <option
                    key={opt.key}
                    value={opt.key}
                    className="bg-stone-900 text-stone-100"
                  >
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1 sm:col-span-7">
              <span className={labelClass}>Đổ bóng / viền chữ (dễ đọc trên ảnh nền)</span>
              <div className="flex flex-wrap gap-1.5">
                {(
                  [
                    { id: 'none', label: 'Không' },
                    { id: 'soft', label: 'Nhẹ' },
                    { id: 'strong', label: 'Đậm' },
                    { id: 'outline', label: 'Viền' },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => onUpdateStyle({ textShadow: opt.id })}
                    className={`${chipBtnClass(currentShadow === opt.id)} flex-1`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Title & Body sizes + B/I/U/UPPER */}
          <div className="grid grid-cols-1 gap-3 border-t border-current/10 pt-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <span className={labelClass}>Tiêu đề — Cỡ &amp; kiểu</span>
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  aria-label="Giảm cỡ tiêu đề"
                  onClick={() =>
                    onUpdateStyle({
                      titleSizePx: clampNumber(
                        currentTitleSize - 2,
                        TITLE_SIZE_MIN,
                        TITLE_SIZE_MAX
                      ),
                    })
                  }
                  className={`flex h-8 w-8 items-center justify-center cursor-pointer ${controlClass}`}
                >
                  <Minus className="h-3 w-3" />
                </button>
                <input
                  type="number"
                  min={TITLE_SIZE_MIN}
                  max={TITLE_SIZE_MAX}
                  aria-label="Nhập cỡ tiêu đề"
                  value={currentTitleSize}
                  onChange={(e) =>
                    onUpdateStyle({
                      titleSizePx: clampNumber(
                        Number(e.target.value),
                        TITLE_SIZE_MIN,
                        TITLE_SIZE_MAX
                      ),
                    })
                  }
                  className={`h-8 w-14 text-center font-mono text-xs tabular-nums ${controlClass}`}
                />
                <button
                  type="button"
                  aria-label="Tăng cỡ tiêu đề"
                  onClick={() =>
                    onUpdateStyle({
                      titleSizePx: clampNumber(
                        currentTitleSize + 2,
                        TITLE_SIZE_MIN,
                        TITLE_SIZE_MAX
                      ),
                    })
                  }
                  className={`flex h-8 w-8 items-center justify-center cursor-pointer ${controlClass}`}
                >
                  <Plus className="h-3 w-3" />
                </button>
                <button
                  type="button"
                  aria-label="In đậm tiêu đề"
                  title="Đậm (Bold)"
                  onClick={() => onUpdateStyle({ titleBold: !(style?.titleBold ?? true) })}
                  className={chipBtnClass(style?.titleBold ?? true)}
                >
                  <Bold className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  aria-label="In nghiêng tiêu đề"
                  title="Nghiêng (Italic)"
                  onClick={() => onUpdateStyle({ titleItalic: !style?.titleItalic })}
                  className={chipBtnClass(Boolean(style?.titleItalic))}
                >
                  <Italic className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  aria-label="Gạch chân tiêu đề"
                  title="Gạch chân (Underline)"
                  onClick={() =>
                    onUpdateStyle({ titleUnderline: !style?.titleUnderline })
                  }
                  className={chipBtnClass(Boolean(style?.titleUnderline))}
                >
                  <Underline className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  aria-label="In hoa tiêu đề"
                  title="Chữ IN HOA"
                  onClick={() =>
                    onUpdateStyle({ titleUppercase: !style?.titleUppercase })
                  }
                  className={chipBtnClass(Boolean(style?.titleUppercase))}
                >
                  <span className="font-semibold text-[11px]">AA</span>
                </button>
              </div>
            </div>

            <div className="space-y-1.5">
              <span className={labelClass}>Nội dung — Cỡ &amp; kiểu</span>
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  aria-label="Giảm cỡ nội dung"
                  onClick={() =>
                    onUpdateStyle({
                      bodySizePx: clampNumber(
                        currentBodySize - 2,
                        BODY_SIZE_MIN,
                        BODY_SIZE_MAX
                      ),
                    })
                  }
                  className={`flex h-8 w-8 items-center justify-center cursor-pointer ${controlClass}`}
                >
                  <Minus className="h-3 w-3" />
                </button>
                <input
                  type="number"
                  min={BODY_SIZE_MIN}
                  max={BODY_SIZE_MAX}
                  aria-label="Nhập cỡ nội dung"
                  value={currentBodySize}
                  onChange={(e) =>
                    onUpdateStyle({
                      bodySizePx: clampNumber(
                        Number(e.target.value),
                        BODY_SIZE_MIN,
                        BODY_SIZE_MAX
                      ),
                    })
                  }
                  className={`h-8 w-14 text-center font-mono text-xs tabular-nums ${controlClass}`}
                />
                <button
                  type="button"
                  aria-label="Tăng cỡ nội dung"
                  onClick={() =>
                    onUpdateStyle({
                      bodySizePx: clampNumber(
                        currentBodySize + 2,
                        BODY_SIZE_MIN,
                        BODY_SIZE_MAX
                      ),
                    })
                  }
                  className={`flex h-8 w-8 items-center justify-center cursor-pointer ${controlClass}`}
                >
                  <Plus className="h-3 w-3" />
                </button>
                <button
                  type="button"
                  aria-label="In đậm nội dung"
                  title="Đậm (Bold)"
                  onClick={() => onUpdateStyle({ bodyBold: !style?.bodyBold })}
                  className={chipBtnClass(Boolean(style?.bodyBold))}
                >
                  <Bold className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  aria-label="In nghiêng nội dung"
                  title="Nghiêng (Italic)"
                  onClick={() => onUpdateStyle({ bodyItalic: !style?.bodyItalic })}
                  className={chipBtnClass(Boolean(style?.bodyItalic))}
                >
                  <Italic className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  aria-label="Gạch chân nội dung"
                  title="Gạch chân (Underline)"
                  onClick={() =>
                    onUpdateStyle({ bodyUnderline: !style?.bodyUnderline })
                  }
                  className={chipBtnClass(Boolean(style?.bodyUnderline))}
                >
                  <Underline className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          </div>

          {/* Colors */}
          <div
            className={`grid grid-cols-1 gap-3 border-t border-current/10 pt-3 ${
              isOverlay ? 'sm:grid-cols-3' : 'sm:grid-cols-2'
            }`}
          >
            {renderColorRow('Màu tiêu đề', currentTitleColor, SLIDE_TEXT_SWATCHES, (hex) =>
              onUpdateStyle({ titleColor: hex })
            )}
            {renderColorRow('Màu nội dung', currentBodyColor, SLIDE_TEXT_SWATCHES, (hex) =>
              onUpdateStyle({ bodyColor: hex })
            )}
            {renderColorRow('Màu địa chỉ KT', currentLinkColor, SLIDE_LINK_SWATCHES, (hex) =>
              onUpdateStyle({ linkColor: hex })
            )}
          </div>
        </div>
      )}

      {/* TAB 2: Khung & Căn */}
      {activeTab === 'frame' && (
        <div className="space-y-3">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div className="space-y-1.5">
              <span className={labelClass}>Độ rộng khung chữ</span>
              <div className="flex gap-1">
                {(
                  [
                    { id: 'normal', label: 'Vừa' },
                    { id: 'wide', label: 'Rộng' },
                    { id: 'full', label: 'Đầy màn' },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() =>
                      onUpdateStyle({
                        contentWidth: opt.id,
                        ...(opt.id === 'full' ? { paddingX: 3 } : {}),
                      })
                    }
                    className={`${chipBtnClass(currentWidth === opt.id)} flex-1`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1.5">
              <span className={labelClass}>Căn ngang</span>
              <div className="flex gap-1">
                {(
                  [
                    { id: 'left', icon: AlignLeft, title: 'Căn trái' },
                    { id: 'center', icon: AlignCenter, title: 'Căn giữa' },
                    { id: 'right', icon: AlignRight, title: 'Căn phải' },
                    { id: 'justify', icon: AlignJustify, title: 'Căn đều' },
                  ] as const
                ).map((opt) => {
                  const Icon = opt.icon;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      title={opt.title}
                      aria-label={opt.title}
                      onClick={() => onUpdateStyle({ textAlign: opt.id })}
                      className={`${chipBtnClass(currentAlign === opt.id)} flex-1 px-0`}
                    >
                      <Icon className="h-3.5 w-3.5" />
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-1.5">
              <span className={labelClass}>Căn dọc</span>
              <div className="flex gap-1">
                {(
                  [
                    { id: 'top', icon: AlignVerticalJustifyStart, title: 'Trên cùng' },
                    { id: 'middle', icon: AlignVerticalJustifyCenter, title: 'Giữa màn' },
                    { id: 'bottom', icon: AlignVerticalJustifyEnd, title: 'Dưới cùng' },
                  ] as const
                ).map((opt) => {
                  const Icon = opt.icon;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      title={opt.title}
                      aria-label={opt.title}
                      onClick={() => onUpdateStyle({ verticalAlign: opt.id })}
                      className={`${chipBtnClass(currentVerticalAlign === opt.id)} flex-1 px-0`}
                    >
                      <Icon className="h-3.5 w-3.5" />
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 border-t border-current/10 pt-3 sm:grid-cols-2">
            <div className="space-y-1">
              <div className="flex items-center justify-between">
                <span className={labelClass}>Lề ngang (trái/phải)</span>
                <span className="font-mono text-[11px] opacity-75">{currentPaddingX}%</span>
              </div>
              <input
                type="range"
                min={1}
                max={16}
                step={1}
                value={currentPaddingX}
                onChange={(e) => onUpdateStyle({ paddingX: Number(e.target.value) })}
                className="h-1.5 w-full cursor-pointer accent-amber-500"
              />
            </div>

            <div className="space-y-1">
              <div className="flex items-center justify-between">
                <span className={labelClass}>Lề dọc (trên/dưới)</span>
                <span className="font-mono text-[11px] opacity-75">{currentPaddingY}%</span>
              </div>
              <input
                type="range"
                min={2}
                max={16}
                step={1}
                value={currentPaddingY}
                onChange={(e) => onUpdateStyle({ paddingY: Number(e.target.value) })}
                className="h-1.5 w-full cursor-pointer accent-amber-500"
              />
            </div>

            <div className="space-y-1">
              <div className="flex items-center justify-between">
                <span className={labelClass}>Dãn dòng</span>
                <span className="font-mono text-[11px] opacity-75">
                  {currentLineHeight.toFixed(2)}×
                </span>
              </div>
              <input
                type="range"
                min={1.0}
                max={2.2}
                step={0.05}
                value={currentLineHeight}
                onChange={(e) =>
                  onUpdateStyle({ lineHeight: clampFloat(Number(e.target.value), 1.0, 2.2) })
                }
                className="h-1.5 w-full cursor-pointer accent-amber-500"
              />
            </div>

            <div className="space-y-1">
              <div className="flex items-center justify-between">
                <span className={labelClass}>Dãn chữ</span>
                <span className="font-mono text-[11px] opacity-75">
                  {currentLetterSpacing}px
                </span>
              </div>
              <input
                type="range"
                min={-1}
                max={6}
                step={0.5}
                value={currentLetterSpacing}
                onChange={(e) =>
                  onUpdateStyle({
                    letterSpacingPx: clampFloat(Number(e.target.value), -1, 6),
                  })
                }
                className="h-1.5 w-full cursor-pointer accent-amber-500"
              />
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: Nền */}
      {activeTab === 'background' && (
        <div className="space-y-3">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <span className={labelClass}>Hình nền</span>
                {hasBackgroundImage && (
                  <button
                    type="button"
                    onClick={() => onUpdateStyle({ backgroundScrim: 0 })}
                    className="font-mono text-[11px] text-amber-500 hover:underline cursor-pointer"
                  >
                    Lớp phủ: {currentScrim}% (Bấm về 0%)
                  </button>
                )}
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={uploadBusy}
                  onClick={() => fileInputRef.current?.click()}
                  className={`inline-flex h-8 items-center gap-1.5 px-2.5 text-xs font-medium whitespace-nowrap cursor-pointer ${controlClass} disabled:opacity-50`}
                >
                  <ImagePlus className="h-3.5 w-3.5" />
                  <span>
                    {uploadBusy
                      ? 'Đang lưu...'
                      : hasBackgroundImage
                        ? 'Đổi ảnh nền'
                        : 'Tải ảnh nền'}
                  </span>
                </button>
                {(hasBackgroundImage ||
                  style?.backgroundUrl ||
                  style?.backgroundGradient ||
                  style?.backgroundColor) && (
                  <button
                    type="button"
                    onClick={onRemoveBackground}
                    className={`inline-flex h-8 items-center gap-1.5 px-2.5 text-xs cursor-pointer ${controlClass}`}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    <span>Gỡ nền riêng</span>
                  </button>
                )}
              </div>

              {hasBackgroundImage && (
                <div className="space-y-2 pt-1">
                  <div className="flex gap-1">
                    {(
                      [
                        { id: 'cover', label: 'Phủ kín' },
                        { id: 'contain', label: 'Vừa khung' },
                        { id: 'fill', label: 'Kéo đầy' },
                      ] as const
                    ).map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => onUpdateStyle({ backgroundFit: opt.id })}
                        className={`${chipBtnClass(currentBgFit === opt.id)} flex-1`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={85}
                    step={5}
                    value={currentScrim}
                    onChange={(e) =>
                      onUpdateStyle({ backgroundScrim: Number(e.target.value) })
                    }
                    aria-label="Độ tối lớp phủ hình nền"
                    className="h-1.5 w-full cursor-pointer accent-amber-500"
                  />
                </div>
              )}
              {uploadError && (
                <p className="text-[11px] text-rose-400">{uploadError}</p>
              )}
            </div>

            {renderColorRow('Màu nền trang', currentBgColor, SLIDE_BG_SWATCHES, (hex) =>
              onUpdateStyle({
                backgroundColor: hex,
                backgroundGradient: undefined,
                backgroundMediaId: undefined,
                backgroundUrl: undefined,
              })
            )}
          </div>

          {/* Gradient Presets */}
          <div className="space-y-1.5 border-t border-current/10 pt-2.5">
            <span className={labelClass}>Màu chuyển sắc mẫu</span>
            <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">
              {SLIDE_GRADIENT_PRESETS.map((preset) => {
                const active = style?.backgroundGradient === preset.css;
                return (
                  <button
                    key={preset.label}
                    type="button"
                    title={preset.label}
                    onClick={() =>
                      onUpdateStyle({
                        backgroundGradient: preset.css,
                        backgroundMediaId: undefined,
                        backgroundUrl: undefined,
                        backgroundColor: undefined,
                      })
                    }
                    className={`h-9 rounded-lg border text-[10px] font-medium transition cursor-pointer overflow-hidden relative ${
                      active
                        ? 'ring-2 ring-amber-500 border-white'
                        : isOverlay
                          ? 'border-white/25 hover:border-white/60'
                          : 'border-black/15 hover:border-amber-600'
                    }`}
                    style={{ backgroundImage: preset.css }}
                  >
                    <span className="sr-only">{preset.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Curated Church Theme Backdrop Library */}
          <div className="space-y-1.5 border-t border-current/10 pt-2.5">
            <div className="flex flex-wrap items-center justify-between gap-1.5">
              <span className={labelClass}>Kho hình nền theo đề tài</span>
              <div className="flex flex-wrap items-center gap-1">
                {BACKDROP_CATEGORIES.filter((c) => c.id !== 'classic').map((cat) => {
                  const active = bgCategory === cat.id;
                  return (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => setBgCategory(cat.id)}
                      className={`px-1.5 py-0.5 text-[10px] font-medium rounded cursor-pointer transition whitespace-nowrap ${
                        active
                          ? 'bg-amber-500 text-stone-950'
                          : isOverlay
                            ? 'bg-white/10 text-stone-300 hover:bg-white/20'
                            : 'bg-stone-200 text-stone-700 hover:bg-stone-300'
                      }`}
                    >
                      {cat.label}
                    </button>
                  );
                })}
              </div>
            </div>
            <div className="flex gap-2 overflow-x-auto pb-1">
              {photoBackdrops.map((opt) => {
                const active = style?.backgroundUrl === opt.imageUrl;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    title={`${opt.label} — ${opt.subtitle}`}
                    onClick={() =>
                      onUpdateStyle({
                        backgroundUrl: opt.imageUrl,
                        backgroundMediaId: undefined,
                        backgroundGradient: undefined,
                        backgroundColor: undefined,
                        backgroundScrim: opt.defaultScrim,
                        ...(opt.isLight
                          ? {
                              titleColor: '#1C1917',
                              bodyColor: '#2B2E35',
                              linkColor: '#92400E',
                              textShadow: 'none',
                            }
                          : {}),
                      })
                    }
                    className={`group relative h-12 w-22 shrink-0 overflow-hidden rounded-lg border transition cursor-pointer ${
                      active
                        ? 'ring-2 ring-amber-500 border-white'
                        : isOverlay
                          ? 'border-white/20 hover:border-amber-400'
                          : 'border-black/15 hover:border-amber-600'
                    }`}
                  >
                    {opt.imageUrl && (
                      <img
                        src={opt.imageUrl}
                        alt={opt.label}
                        className="h-full w-full object-cover"
                      />
                    )}
                    <span
                      className={`absolute inset-x-0 bottom-0 px-1 py-0.5 text-[9px] font-semibold leading-none truncate ${
                        opt.isLight
                          ? 'bg-[#F6F1E6]/85 text-[#1C1D20]'
                          : 'bg-black/60 text-white'
                      }`}
                    >
                      {opt.label}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Custom External Backdrop Library (Multi-file upload, drag & drop, URL) */}
          <div className="border-t border-current/10 pt-2.5">
            <CustomBackdropManager
              variant="compact"
              selectedId={selectedCustomId}
              onSelect={(opt) => {
                const match = customBackdrops.find((b) => b.id === opt.id);
                if (match?.source === 'file' && match.mediaId) {
                  onUpdateStyle({
                    backgroundMediaId: match.mediaId,
                    backgroundUrl: undefined,
                    backgroundGradient: undefined,
                    backgroundColor: undefined,
                    backgroundScrim: opt.defaultScrim,
                  });
                } else if (opt.imageUrl) {
                  onUpdateStyle({
                    backgroundUrl: opt.imageUrl,
                    backgroundMediaId: undefined,
                    backgroundGradient: undefined,
                    backgroundColor: undefined,
                    backgroundScrim: opt.defaultScrim,
                  });
                }
              }}
            />
          </div>

          {/* Embedded PPTX Media Library */}
          {availableGallery.length > 0 && (
            <div className="space-y-1.5 border-t border-current/10 pt-2.5">
              <span className={labelClass}>
                Ảnh từ tệp PowerPoint ({availableGallery.length}) — Bấm để dùng làm nền
              </span>
              <div className="flex gap-2 overflow-x-auto pb-1">
                {availableGallery.map((asset) => {
                  const active = style?.backgroundMediaId === asset.id;
                  return (
                    <button
                      key={asset.id}
                      type="button"
                      title={asset.label}
                      onClick={() =>
                        onUpdateStyle({
                          backgroundMediaId: asset.id,
                          backgroundUrl: undefined,
                          backgroundGradient: undefined,
                          backgroundScrim: style?.backgroundScrim ?? DEFAULT_SCRIM_PERCENT,
                        })
                      }
                      className={`h-12 w-20 shrink-0 overflow-hidden rounded-lg border transition cursor-pointer ${
                        active
                          ? 'ring-2 ring-amber-500 border-white'
                          : 'border-white/20 hover:border-amber-400'
                      }`}
                    >
                      <img
                        src={mediaUrls[asset.id]}
                        alt={asset.label}
                        className="h-full w-full object-cover"
                      />
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB 4: Nội dung (PowerPoint slide editing & management) */}
      {activeTab === 'content' && (
        <div className="space-y-2.5">
          <div className="space-y-1">
            <label className={labelClass} htmlFor={`slide-title-edit-${variant}-${slide.index}`}>
              Tiêu đề trang
            </label>
            <input
              id={`slide-title-edit-${variant}-${slide.index}`}
              type="text"
              value={richTextToPlainText(slide.title)}
              onChange={(e) => onUpdateContent({ title: e.target.value })}
              className={`h-9 w-full px-3 text-sm ${controlClass}`}
            />
          </div>

          <div className="space-y-1">
            <label className={labelClass} htmlFor={`slide-body-edit-${variant}-${slide.index}`}>
              Nội dung (mỗi dòng là một đoạn — tự động liên kết câu Kinh Thánh)
            </label>
            <textarea
              id={`slide-body-edit-${variant}-${slide.index}`}
              rows={3}
              value={slide.body.map((b) => richTextToPlainText(b)).join('\n')}
              onChange={(e) =>
                onUpdateContent({
                  body: e.target.value
                    .split('\n')
                    .map((line) => line.trim())
                    .filter(Boolean),
                })
              }
              className={`w-full px-3 py-2 text-xs leading-relaxed ${controlClass}`}
            />
          </div>

          <div className="space-y-1">
            <label className={labelClass} htmlFor={`slide-notes-edit-${variant}-${slide.index}`}>
              Ghi chú diễn giả
            </label>
            <textarea
              id={`slide-notes-edit-${variant}-${slide.index}`}
              rows={2}
              value={slide.notes ?? ''}
              onChange={(e) => onUpdateContent({ notes: e.target.value })}
              className={`w-full px-3 py-1.5 text-xs leading-relaxed ${controlClass}`}
            />
          </div>

          <div className="flex flex-wrap items-center gap-2 border-t border-current/10 pt-2.5">
            <button
              type="button"
              onClick={onAddSlideAfter}
              className={`inline-flex h-8 items-center gap-1.5 px-3 text-xs font-medium cursor-pointer ${controlClass}`}
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Thêm trang sau</span>
            </button>
            <button
              type="button"
              onClick={onDuplicateSlide}
              className={`inline-flex h-8 items-center gap-1.5 px-3 text-xs font-medium cursor-pointer ${controlClass}`}
            >
              <Copy className="h-3.5 w-3.5" />
              <span>Nhân bản trang</span>
            </button>
            <button
              type="button"
              disabled={totalSlides <= 1}
              onClick={onDeleteSlide}
              className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-rose-500/40 px-3 text-xs font-medium text-rose-500 hover:bg-rose-500/10 disabled:opacity-35 cursor-pointer disabled:cursor-not-allowed"
            >
              <Trash2 className="h-3.5 w-3.5" />
              <span>Xóa trang</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

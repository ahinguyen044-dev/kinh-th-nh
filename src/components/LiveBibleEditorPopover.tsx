import { useEffect, useState } from 'react';
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  RotateCcw,
  Type,
  X,
} from 'lucide-react';
import type { BibleTranslation, ProjectionSettings } from '../types/bible';
import type { ProjectorBiblePayload, ProjectorBibleVerse } from '../types/projector';
import { chunkVersesIntoSlides } from '../utils/bibleParser';
import {
  BIBLE_PADDING_X_MAX,
  BIBLE_PADDING_X_MIN,
  BIBLE_REF_SCALE_MAX,
  BIBLE_REF_SCALE_MIN,
  ZOOM_MAX_SCALE,
  ZOOM_MIN_SCALE,
  clampBiblePaddingX,
  clampBibleRefScale,
  clampFontScale,
  resolveBiblePaddingPercent,
} from '../utils/slideStyles';

const VERSE_COLOR_SWATCHES = [
  '#FFFFFF',
  '#F6F3EC',
  '#FDE047',
  '#E3C170',
  '#7DD3FC',
  '#86EFAC',
  '#FDA4AF',
  '#18191D',
];

const REF_COLOR_SWATCHES = [
  '#E3C170',
  '#FDE047',
  '#64D2FF',
  '#FFFFFF',
  '#86EFAC',
  '#FDBA74',
  '#846114',
  '#1D1D1F',
];

const FONT_SCALE_PRESETS = [0.75, 1, 1.25, 1.5, 2, 2.5];

interface LiveBibleEditorPopoverProps {
  payload: ProjectorBiblePayload;
  settings: ProjectionSettings;
  translation: BibleTranslation;
  onUpdateSettings: (patch: Partial<ProjectionSettings>) => void;
  onUpdateBiblePayload: (patch: {
    titleOverride?: string;
    verses?: ProjectorBibleVerse[];
  }) => void;
  onResetBibleText?: () => void;
  onClose: () => void;
}

export function LiveBibleEditorPopover({
  payload,
  settings,
  translation,
  onUpdateSettings,
  onUpdateBiblePayload,
  onResetBibleText,
  onClose,
}: LiveBibleEditorPopoverProps) {
  const [tab, setTab] = useState<'style' | 'text'>('style');

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const chunks = chunkVersesIntoSlides(
    payload.verses.map((v) => ({
      chapter: payload.chapter,
      verse: v.verse,
      text: v.text,
      secondaryText: v.secondaryText,
    })),
    settings.versesPerSlide
  );
  const safeSlideIdx = Math.min(
    Math.max(0, payload.slideIndex),
    Math.max(0, chunks.length - 1)
  );
  const activeChunk = chunks[safeSlideIdx] ?? [];

  const autoSlideLabel = (() => {
    let suffix = '';
    if (activeChunk.length > 0) {
      const first = activeChunk[0].verse;
      const last = activeChunk[activeChunk.length - 1].verse;
      suffix = first === last ? `:${first}` : `:${first}-${last}`;
    }
    if (translation === 'ede') {
      return `${payload.edeBookName} ${payload.chapter}${suffix}`;
    }
    if (translation === 'bilingual') {
      return `${payload.bookName} ${payload.chapter}${suffix} · ${payload.edeBookName} ${payload.chapter}${suffix}`;
    }
    return `${payload.bookName} ${payload.chapter}${suffix}`;
  })();

  const activeTitleValue = payload.titleOverride ?? '';
  const refScale = clampBibleRefScale(settings.bibleRefScale);
  const activeWidth = settings.bibleContentWidth ?? 'normal';
  const activePaddingX = resolveBiblePaddingPercent(activeWidth, settings.biblePaddingX);

  const handleVerseChange = (
    verseNum: number,
    field: 'text' | 'secondaryText',
    value: string
  ) => {
    const nextVerses = payload.verses.map((v) =>
      v.verse === verseNum ? { ...v, [field]: value } : v
    );
    onUpdateBiblePayload({ verses: nextVerses });
  };

  return (
    <section
      role="dialog"
      aria-label="Chỉnh sửa câu Kinh Thánh đang chiếu trên màn 2"
      data-testid="live-bible-editor"
      onClick={(e) => e.stopPropagation()}
      className="fixed bottom-[76px] left-1/2 -translate-x-1/2 z-50 w-[min(94vw,470px)] max-h-[min(82vh,680px)] flex flex-col rounded-2xl bg-[#1C1C1E]/95 backdrop-blur-2xl backdrop-saturate-150 border border-white/[0.16] text-[#F5F5F7] shadow-[0_24px_56px_rgba(0,0,0,0.45)] overflow-hidden"
    >
      {/* Header */}
      <div className="flex items-center justify-between gap-2 px-4 py-2.5 border-b border-white/[0.10] shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          <Type className="w-4 h-4 text-[#0A84FF] shrink-0" aria-hidden="true" />
          <h2 className="text-xs font-semibold truncate">
            Chỉnh trực tiếp trên Màn 2
          </h2>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Đóng bảng chỉnh sửa"
          className="p-1 rounded-md hover:bg-white/12 text-[#A1A1A6] hover:text-white cursor-pointer"
        >
          <X className="w-4 h-4" aria-hidden="true" />
        </button>
      </div>

      {/* Always-accessible Title Override */}
      <div className="px-4 pt-3 pb-2.5 border-b border-white/[0.08] space-y-1.5 shrink-0">
        <div className="flex items-center justify-between gap-2">
          <label
            htmlFor="live-bible-title-input"
            className="text-[11px] font-medium text-[#D1D1D6]"
          >
            Tiêu đề câu Kinh Thánh
          </label>
          {activeTitleValue.trim() && (
            <button
              type="button"
              onClick={() => onUpdateBiblePayload({ titleOverride: '' })}
              className="inline-flex items-center gap-1 text-[11px] text-[#64D2FF] hover:text-white cursor-pointer"
            >
              <RotateCcw className="w-3 h-3" aria-hidden="true" />
              <span>Mặc định</span>
            </button>
          )}
        </div>
        <input
          id="live-bible-title-input"
          type="text"
          value={activeTitleValue}
          onChange={(e) => onUpdateBiblePayload({ titleOverride: e.target.value })}
          placeholder={autoSlideLabel}
          maxLength={180}
          className="w-full h-8.5 px-2.5 text-xs rounded-[8px] bg-white/[0.08] border border-white/[0.14] text-white placeholder:text-[#8E8E93] outline-none focus:border-[#0A84FF] focus:bg-white/[0.11]"
        />
      </div>

      {/* Mode Switch */}
      <div className="px-4 pt-2.5 pb-1 shrink-0">
        <div className="grid grid-cols-2 gap-1 p-[3px] rounded-[9px] bg-white/[0.08]">
          <button
            type="button"
            onClick={() => setTab('style')}
            className={`py-1.5 text-xs font-medium rounded-[7px] transition-all cursor-pointer ${
              tab === 'style'
                ? 'bg-[#0A84FF] text-white shadow-sm'
                : 'text-[#D1D1D6] hover:text-white'
            }`}
          >
            Cỡ chữ, màu &amp; lề
          </button>
          <button
            type="button"
            onClick={() => setTab('text')}
            className={`py-1.5 text-xs font-medium rounded-[7px] transition-all cursor-pointer ${
              tab === 'text'
                ? 'bg-[#0A84FF] text-white shadow-sm'
                : 'text-[#D1D1D6] hover:text-white'
            }`}
          >
            Nội dung câu ({activeChunk.length})
          </button>
        </div>
      </div>

      {/* Scrollable body */}
      <div className="flex-1 overflow-y-auto px-4 py-3 space-y-3.5">
        {tab === 'style' ? (
          <>
            {/* Alignment */}
            <div className="space-y-1.5">
              <span className="block text-[11px] font-medium text-[#D1D1D6]">
                Canh lề câu Kinh Thánh
              </span>
              <div className="grid grid-cols-3 gap-1.5">
                {(
                  [
                    { id: 'left', label: 'Trái', Icon: AlignLeft },
                    { id: 'center', label: 'Giữa', Icon: AlignCenter },
                    { id: 'right', label: 'Phải', Icon: AlignRight },
                  ] as const
                ).map(({ id, label, Icon }) => {
                  const active = settings.textAlign === id;
                  return (
                    <button
                      key={id}
                      type="button"
                      aria-pressed={active}
                      onClick={() => onUpdateSettings({ textAlign: id })}
                      className={`inline-flex items-center justify-center gap-1.5 py-1.5 text-xs font-medium rounded-[8px] border transition-colors cursor-pointer ${
                        active
                          ? 'bg-[#0A84FF] border-[#0A84FF] text-white'
                          : 'bg-white/[0.06] border-white/[0.12] text-[#E5E5EA] hover:bg-white/[0.12]'
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>{label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Full-screen Width & Side Margin */}
            <div className="space-y-2">
              <span className="block text-[11px] font-medium text-[#D1D1D6]">
                Độ rộng khung chữ khi chiếu
              </span>
              <div className="grid grid-cols-3 gap-1.5">
                {(
                  [
                    { id: 'normal', label: 'Vừa' },
                    { id: 'wide', label: 'Rộng' },
                    { id: 'full', label: 'Tràn màn hình' },
                  ] as const
                ).map(({ id, label }) => {
                  const active = activeWidth === id;
                  return (
                    <button
                      key={id}
                      type="button"
                      aria-pressed={active}
                      onClick={() =>
                        onUpdateSettings({
                          bibleContentWidth: id,
                          biblePaddingX: undefined,
                        })
                      }
                      className={`py-1.5 text-xs font-medium rounded-[8px] border transition-colors cursor-pointer whitespace-nowrap px-1.5 ${
                        active
                          ? 'bg-[#0A84FF] border-[#0A84FF] text-white'
                          : 'bg-white/[0.06] border-white/[0.12] text-[#E5E5EA] hover:bg-white/[0.12]'
                      }`}
                    >
                      {label}
                    </button>
                  );
                })}
              </div>
              <div className="space-y-1">
                <div className="flex items-center justify-between text-[11px]">
                  <label htmlFor="live-bible-pad-x" className="text-[#A1A1A6]">
                    Lề trái / phải
                  </label>
                  <span className="font-mono tabular-nums text-[#64D2FF]">
                    {activePaddingX}%
                  </span>
                </div>
                <input
                  id="live-bible-pad-x"
                  type="range"
                  min={BIBLE_PADDING_X_MIN}
                  max={BIBLE_PADDING_X_MAX}
                  step={0.5}
                  value={activePaddingX}
                  onChange={(e) =>
                    onUpdateSettings({
                      biblePaddingX: clampBiblePaddingX(Number(e.target.value)),
                    })
                  }
                  className="w-full accent-[#0A84FF] cursor-pointer"
                />
              </div>
            </div>

            {/* Verse Font Size */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-[11px]">
                <label htmlFor="live-bible-scale" className="font-medium text-[#D1D1D6]">
                  Kích thước câu Kinh Thánh
                </label>
                <span className="font-mono tabular-nums text-[#64D2FF]">
                  {Math.round(settings.fontScale * 100)}%
                </span>
              </div>
              <input
                id="live-bible-scale"
                type="range"
                min={ZOOM_MIN_SCALE}
                max={ZOOM_MAX_SCALE}
                step={0.05}
                value={settings.fontScale}
                onChange={(e) =>
                  onUpdateSettings({ fontScale: clampFontScale(Number(e.target.value)) })
                }
                className="w-full accent-[#0A84FF] cursor-pointer"
              />
              <div className="flex flex-wrap gap-1">
                {FONT_SCALE_PRESETS.map((preset) => {
                  const active = Math.abs(settings.fontScale - preset) < 0.02;
                  return (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => onUpdateSettings({ fontScale: preset })}
                      className={`px-2 py-0.5 text-[11px] font-mono tabular-nums rounded-md border transition-colors cursor-pointer ${
                        active
                          ? 'bg-[#0A84FF] border-[#0A84FF] text-white'
                          : 'bg-white/[0.06] border-white/[0.12] text-[#D1D1D6] hover:bg-white/[0.12]'
                      }`}
                    >
                      {Math.round(preset * 100)}%
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Reference Title Font Size */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-[11px]">
                <label
                  htmlFor="live-bible-ref-scale"
                  className="font-medium text-[#D1D1D6]"
                >
                  Kích thước tiêu đề địa chỉ
                </label>
                <span className="font-mono tabular-nums text-[#64D2FF]">
                  {Math.round(refScale * 100)}%
                </span>
              </div>
              <input
                id="live-bible-ref-scale"
                type="range"
                min={BIBLE_REF_SCALE_MIN}
                max={BIBLE_REF_SCALE_MAX}
                step={0.05}
                value={refScale}
                onChange={(e) =>
                  onUpdateSettings({
                    bibleRefScale: clampBibleRefScale(Number(e.target.value)),
                  })
                }
                className="w-full accent-[#0A84FF] cursor-pointer"
              />
            </div>

            {/* Verse Text Color */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-[11px]">
                <span className="font-medium text-[#D1D1D6]">Màu chữ câu Kinh Thánh</span>
                {settings.bibleTextColor && (
                  <button
                    type="button"
                    onClick={() => onUpdateSettings({ bibleTextColor: undefined })}
                    className="text-[11px] text-[#64D2FF] hover:text-white cursor-pointer"
                  >
                    Theo nền
                  </button>
                )}
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                {VERSE_COLOR_SWATCHES.map((hex) => {
                  const active = settings.bibleTextColor?.toUpperCase() === hex;
                  return (
                    <button
                      key={hex}
                      type="button"
                      aria-label={`Chọn màu câu ${hex}`}
                      onClick={() => onUpdateSettings({ bibleTextColor: hex })}
                      style={{ backgroundColor: hex }}
                      className={`w-6 h-6 rounded-full border transition-transform hover:scale-110 cursor-pointer ${
                        active
                          ? 'border-[#0A84FF] ring-2 ring-[#0A84FF]/60 scale-110'
                          : 'border-white/30'
                      }`}
                    />
                  );
                })}
                <label
                  title="Chọn màu tùy chỉnh cho câu Kinh Thánh"
                  className="relative w-6 h-6 rounded-full border border-dashed border-white/50 flex items-center justify-center text-[10px] font-bold hover:border-[#0A84FF] cursor-pointer overflow-hidden"
                >
                  <span>A</span>
                  <input
                    type="color"
                    aria-label="Màu chữ câu Kinh Thánh tùy chỉnh"
                    value={settings.bibleTextColor ?? '#F6F3EC'}
                    onChange={(e) =>
                      onUpdateSettings({ bibleTextColor: e.target.value.toUpperCase() })
                    }
                    className="absolute inset-0 opacity-0 cursor-pointer"
                  />
                </label>
              </div>
            </div>

            {/* Reference Title Color */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-[11px]">
                <span className="font-medium text-[#D1D1D6]">Màu tiêu đề địa chỉ</span>
                {settings.bibleRefColor && (
                  <button
                    type="button"
                    onClick={() => onUpdateSettings({ bibleRefColor: undefined })}
                    className="text-[11px] text-[#64D2FF] hover:text-white cursor-pointer"
                  >
                    Theo nền
                  </button>
                )}
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                {REF_COLOR_SWATCHES.map((hex) => {
                  const active = settings.bibleRefColor?.toUpperCase() === hex;
                  return (
                    <button
                      key={hex}
                      type="button"
                      aria-label={`Chọn màu tiêu đề ${hex}`}
                      onClick={() => onUpdateSettings({ bibleRefColor: hex })}
                      style={{ backgroundColor: hex }}
                      className={`w-6 h-6 rounded-full border transition-transform hover:scale-110 cursor-pointer ${
                        active
                          ? 'border-[#0A84FF] ring-2 ring-[#0A84FF]/60 scale-110'
                          : 'border-white/30'
                      }`}
                    />
                  );
                })}
                <label
                  title="Chọn màu tùy chỉnh cho tiêu đề địa chỉ"
                  className="relative w-6 h-6 rounded-full border border-dashed border-white/50 flex items-center justify-center text-[10px] font-bold hover:border-[#0A84FF] cursor-pointer overflow-hidden"
                >
                  <span>A</span>
                  <input
                    type="color"
                    aria-label="Màu tiêu đề địa chỉ tùy chỉnh"
                    value={settings.bibleRefColor ?? '#E3C170'}
                    onChange={(e) =>
                      onUpdateSettings({ bibleRefColor: e.target.value.toUpperCase() })
                    }
                    className="absolute inset-0 opacity-0 cursor-pointer"
                  />
                </label>
              </div>
            </div>
          </>
        ) : (
          <div className="space-y-3">
            {activeChunk.length === 0 ? (
              <p className="text-xs text-[#A1A1A6]">Không có câu nào trên trang hiện tại.</p>
            ) : (
              activeChunk.map((v) => (
                <div key={v.verse} className="space-y-1.5">
                  <label
                    htmlFor={`live-verse-${v.verse}`}
                    className="text-[11px] font-medium text-[#E3C170]"
                  >
                    Câu {v.verse}
                    {translation === 'bilingual' ? ' (Việt)' : ''}
                  </label>
                  <textarea
                    id={`live-verse-${v.verse}`}
                    rows={3}
                    value={v.text}
                    onChange={(e) => handleVerseChange(v.verse, 'text', e.target.value)}
                    className="w-full px-2.5 py-2 text-xs leading-relaxed rounded-[8px] bg-white/[0.08] border border-white/[0.14] text-white outline-none focus:border-[#0A84FF] focus:bg-white/[0.11] resize-y"
                  />
                  {translation === 'bilingual' && (
                    <div className="space-y-1">
                      <label
                        htmlFor={`live-verse-sec-${v.verse}`}
                        className="text-[11px] font-medium text-[#98D4FF]"
                      >
                        Câu {v.verse} (Ê-đê)
                      </label>
                      <textarea
                        id={`live-verse-sec-${v.verse}`}
                        rows={2}
                        value={v.secondaryText ?? ''}
                        onChange={(e) =>
                          handleVerseChange(v.verse, 'secondaryText', e.target.value)
                        }
                        className="w-full px-2.5 py-2 text-xs leading-relaxed rounded-[8px] bg-white/[0.08] border border-white/[0.14] text-white outline-none focus:border-[#0A84FF] focus:bg-white/[0.11] resize-y"
                      />
                    </div>
                  )}
                </div>
              ))
            )}

            {onResetBibleText && (
              <div className="flex items-center justify-between pt-1">
                <span className="text-[11px] text-[#A1A1A6]">
                  Tự động cập nhật sang Màn 2 khi gõ
                </span>
                <button
                  type="button"
                  onClick={onResetBibleText}
                  className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium rounded-md bg-white/[0.08] hover:bg-white/[0.14] text-[#D1D1D6] hover:text-white cursor-pointer"
                >
                  <RotateCcw className="w-3 h-3" aria-hidden="true" />
                  <span>Khôi phục bản gốc</span>
                </button>
              </div>
            )}
          </div>
        )}
      </div>
    </section>
  );
}

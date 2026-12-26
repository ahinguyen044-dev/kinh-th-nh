import {
  Bold,
  Italic,
  Minus,
  Plus,
  RemoveFormatting,
  Underline,
} from 'lucide-react';
import {
  RICH_FONT_SIZE_MAX,
  RICH_FONT_SIZE_MIN,
  RICH_FONT_SIZE_PRESETS,
  type RichRunStyle,
} from '../utils/richText';
import { SLIDE_FONT_OPTIONS, SLIDE_TEXT_SWATCHES } from '../utils/slideStyles';
import type { SelectionSnapshot } from './RichEditableField';

interface SelectionFormatToolbarProps {
  selection: SelectionSnapshot;
  onApplyStyle: (patch: RichRunStyle) => void;
  onClearFormatting: () => void;
}

const TOOLBAR_SWATCHES = [...SLIDE_TEXT_SWATCHES, '#F87171', '#C084FC'];

export function SelectionFormatToolbar({
  selection,
  onApplyStyle,
  onClearFormatting,
}: SelectionFormatToolbarProps) {
  const { hasSelection, computedStyle } = selection;
  const currentSize = computedStyle.fontSizePx ?? 32;

  // Keep text selection alive when clicking toolbar buttons
  const keepSelection = (e: React.MouseEvent) => {
    e.preventDefault();
  };

  return (
    <div
      data-testid="selection-format-toolbar"
      role="toolbar"
      aria-label="Thanh định dạng vùng chữ đang chọn"
      onMouseDown={(e) => {
        // Only prevent default for buttons so <select> and <input type="color"> still work smoothly
        if ((e.target as HTMLElement).closest('button')) {
          e.preventDefault();
        }
      }}
      className={`flex flex-wrap items-center justify-center gap-1.5 px-3 py-2 rounded-xl border backdrop-blur-xl shadow-2xl transition-all duration-150 ${
        hasSelection
          ? 'bg-[#12151C]/95 border-[#D4AE58]/70 text-[#F4F1EA]'
          : 'bg-black/65 border-white/15 text-[#A7B0BF]'
      }`}
    >
      {!hasSelection ? (
        <span className="text-xs px-2 py-0.5">
          Bôi đen bất kỳ từ hoặc câu nào bên dưới để đổi <strong>màu chữ</strong>,{' '}
          <strong>cỡ chữ</strong>, <strong>font</strong>, <strong>đậm/nghiêng</strong> riêng cho đoạn đó
        </span>
      ) : (
        <>
          {/* Font family */}
          <select
            aria-label="Font chữ vùng đang chọn"
            value={computedStyle.fontFamily ?? ''}
            onChange={(e) => {
              if (e.target.value) {
                onApplyStyle({ fontFamily: e.target.value });
              }
            }}
            className="h-8 px-2 text-xs rounded-lg bg-white/10 border border-white/15 text-[#F4F1EA] outline-none focus:border-[#D4AE58] cursor-pointer max-w-[140px]"
          >
            <option value="" className="bg-[#12151C]">
              Font chữ
            </option>
            {SLIDE_FONT_OPTIONS.map((opt) => (
              <option key={opt.key} value={opt.key} className="bg-[#12151C]">
                {opt.label.split(' (')[0]}
              </option>
            ))}
          </select>

          <span aria-hidden="true" className="h-5 w-px bg-white/15 mx-0.5" />

          {/* Font size stepper + preset dropdown */}
          <div className="flex items-center gap-1">
            <button
              type="button"
              onMouseDown={keepSelection}
              onClick={() =>
                onApplyStyle({
                  fontSizePx: Math.max(RICH_FONT_SIZE_MIN, currentSize - 4),
                })
              }
              aria-label="Giảm cỡ chữ vùng chọn"
              className="w-7 h-7 flex items-center justify-center rounded-md hover:bg-white/15 cursor-pointer"
            >
              <Minus className="w-3.5 h-3.5" aria-hidden="true" />
            </button>

            <select
              aria-label="Cỡ chữ vùng đang chọn"
              value={RICH_FONT_SIZE_PRESETS.includes(currentSize) ? currentSize : ''}
              onChange={(e) => {
                const next = Number(e.target.value);
                if (Number.isFinite(next) && next >= RICH_FONT_SIZE_MIN) {
                  onApplyStyle({ fontSizePx: next });
                }
              }}
              className="h-7 px-1.5 text-xs font-mono tabular-nums rounded-md bg-white/10 border border-white/15 text-[#F4F1EA] outline-none focus:border-[#D4AE58] cursor-pointer"
            >
              {!RICH_FONT_SIZE_PRESETS.includes(currentSize) && (
                <option value="" className="bg-[#12151C]">
                  {currentSize}px
                </option>
              )}
              {RICH_FONT_SIZE_PRESETS.map((sz) => (
                <option key={sz} value={sz} className="bg-[#12151C]">
                  {sz}px
                </option>
              ))}
            </select>

            <button
              type="button"
              onMouseDown={keepSelection}
              onClick={() =>
                onApplyStyle({
                  fontSizePx: Math.min(RICH_FONT_SIZE_MAX, currentSize + 4),
                })
              }
              aria-label="Tăng cỡ chữ vùng chọn"
              className="w-7 h-7 flex items-center justify-center rounded-md hover:bg-white/15 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          </div>

          <span aria-hidden="true" className="h-5 w-px bg-white/15 mx-0.5" />

          {/* Bold / Italic / Underline */}
          <div className="flex items-center gap-0.5">
            <button
              type="button"
              onMouseDown={keepSelection}
              onClick={() => onApplyStyle({ bold: !computedStyle.bold })}
              aria-label="In đậm vùng chọn"
              aria-pressed={Boolean(computedStyle.bold)}
              className={`w-7 h-7 flex items-center justify-center rounded-md transition-colors cursor-pointer ${
                computedStyle.bold
                  ? 'bg-[#D4AE58] text-[#0D1016]'
                  : 'hover:bg-white/15'
              }`}
            >
              <Bold className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
            <button
              type="button"
              onMouseDown={keepSelection}
              onClick={() => onApplyStyle({ italic: !computedStyle.italic })}
              aria-label="In nghiêng vùng chọn"
              aria-pressed={Boolean(computedStyle.italic)}
              className={`w-7 h-7 flex items-center justify-center rounded-md transition-colors cursor-pointer ${
                computedStyle.italic
                  ? 'bg-[#D4AE58] text-[#0D1016]'
                  : 'hover:bg-white/15'
              }`}
            >
              <Italic className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
            <button
              type="button"
              onMouseDown={keepSelection}
              onClick={() => onApplyStyle({ underline: !computedStyle.underline })}
              aria-label="Gạch chân vùng chọn"
              aria-pressed={Boolean(computedStyle.underline)}
              className={`w-7 h-7 flex items-center justify-center rounded-md transition-colors cursor-pointer ${
                computedStyle.underline
                  ? 'bg-[#D4AE58] text-[#0D1016]'
                  : 'hover:bg-white/15'
              }`}
            >
              <Underline className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          </div>

          <span aria-hidden="true" className="h-5 w-px bg-white/15 mx-0.5" />

          {/* Text color swatches + custom picker */}
          <div className="flex items-center gap-1">
            {TOOLBAR_SWATCHES.map((hex) => {
              const active = computedStyle.color?.toUpperCase() === hex.toUpperCase();
              return (
                <button
                  key={hex}
                  type="button"
                  onMouseDown={keepSelection}
                  onClick={() => onApplyStyle({ color: hex })}
                  aria-label={`Màu chữ ${hex}`}
                  title={`Đổi màu vùng chọn sang ${hex}`}
                  style={{ backgroundColor: hex }}
                  className={`w-5 h-5 rounded-full border transition-transform cursor-pointer hover:scale-110 ${
                    active
                      ? 'border-[#D4AE58] ring-2 ring-[#D4AE58]/60 scale-110'
                      : 'border-white/35'
                  }`}
                />
              );
            })}
            <label
              title="Chọn màu chữ tùy chỉnh"
              className="relative w-6 h-6 rounded-full border border-dashed border-white/50 flex items-center justify-center text-[10px] font-bold cursor-pointer hover:border-[#D4AE58] overflow-hidden"
            >
              <span>A</span>
              <input
                type="color"
                aria-label="Màu chữ tùy chỉnh cho vùng chọn"
                value={computedStyle.color ?? '#FDE047'}
                onChange={(e) => onApplyStyle({ color: e.target.value.toUpperCase() })}
                className="absolute inset-0 opacity-0 cursor-pointer"
              />
            </label>
          </div>

          <span aria-hidden="true" className="h-5 w-px bg-white/15 mx-0.5" />

          {/* Clear inline formatting */}
          <button
            type="button"
            onMouseDown={keepSelection}
            onClick={onClearFormatting}
            aria-label="Xóa định dạng vùng chọn"
            title="Xóa định dạng riêng của vùng đang chọn"
            className="inline-flex items-center gap-1 px-2 py-1 text-xs rounded-md hover:bg-white/15 text-[#D7DCE4] cursor-pointer whitespace-nowrap"
          >
            <RemoveFormatting className="w-3.5 h-3.5" aria-hidden="true" />
            <span className="hidden md:inline">Xóa kiểu</span>
          </button>
        </>
      )}
    </div>
  );
}

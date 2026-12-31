import { useCallback, useEffect, useRef, useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import type { SermonSlide } from '../types/bible';
import type { RichRunStyle } from '../utils/richText';
import {
  RichEditableField,
  type RichEditableHandle,
  type SelectionSnapshot,
} from './RichEditableField';
import { SelectionFormatToolbar } from './SelectionFormatToolbar';

interface InlineSlideTextSurfaceProps {
  slide: SermonSlide;
  titleColor?: string;
  bodyColor?: string;
  previewTitlePx?: number;
  previewBodyPx?: number;
  fontStack?: string;
  isCardDarkSurface: boolean;
  alignClass: string;
  onUpdateContent: (patch: { title?: string; body?: string[] }) => void;
  onExit: () => void;
}

const EMPTY_SELECTION: SelectionSnapshot = {
  hasSelection: false,
  rect: null,
  computedStyle: {},
};

export function InlineSlideTextSurface({
  slide,
  titleColor,
  bodyColor,
  previewTitlePx,
  previewBodyPx,
  fontStack,
  isCardDarkSurface,
  alignClass,
  onUpdateContent,
  onExit,
}: InlineSlideTextSurfaceProps) {
  const style = slide.style;
  const titleRef = useRef<RichEditableHandle | null>(null);
  const bodyRefs = useRef<Array<RichEditableHandle | null>>([]);
  const activeFieldRef = useRef<{ type: 'title' } | { type: 'body'; idx: number }>({
    type: 'title',
  });
  const [selection, setSelection] = useState<SelectionSnapshot>(EMPTY_SELECTION);

  // Allow Esc to finish inline editing cleanly
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onExit();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onExit]);

  const getActiveHandle = useCallback((): RichEditableHandle | null => {
    const active = activeFieldRef.current;
    if (active.type === 'title') return titleRef.current;
    return bodyRefs.current[active.idx] ?? null;
  }, []);

  const handleApplyStyle = useCallback(
    (patch: RichRunStyle) => {
      const handle = getActiveHandle();
      if (handle?.hasActiveSelection()) {
        handle.applyStyle(patch);
        return;
      }
      if (titleRef.current?.hasActiveSelection()) {
        activeFieldRef.current = { type: 'title' };
        titleRef.current.applyStyle(patch);
        return;
      }
      for (let i = 0; i < bodyRefs.current.length; i++) {
        const b = bodyRefs.current[i];
        if (b?.hasActiveSelection()) {
          activeFieldRef.current = { type: 'body', idx: i };
          b.applyStyle(patch);
          return;
        }
      }
    },
    [getActiveHandle]
  );

  const handleClearFormatting = useCallback(() => {
    const handle = getActiveHandle();
    if (handle?.hasActiveSelection()) {
      handle.clearSelectionFormatting();
      return;
    }
    if (titleRef.current?.hasActiveSelection()) {
      titleRef.current.clearSelectionFormatting();
      return;
    }
    for (const b of bodyRefs.current) {
      if (b?.hasActiveSelection()) {
        b.clearSelectionFormatting();
        return;
      }
    }
  }, [getActiveHandle]);

  const handleAddLine = () => {
    const nextBody = [...slide.body, ''];
    onUpdateContent({ body: nextBody });
    window.setTimeout(() => {
      const last = bodyRefs.current[nextBody.length - 1];
      activeFieldRef.current = { type: 'body', idx: nextBody.length - 1 };
      last?.focus();
    }, 30);
  };

  const handleRemoveLine = (idx: number) => {
    const nextBody = slide.body.filter((_, i) => i !== idx);
    onUpdateContent({ body: nextBody });
  };

  const dashedBorder = isCardDarkSurface
    ? 'border-white/35 bg-black/20 focus:border-[#0A84FF]'
    : 'border-[#007AFF]/45 bg-white/55 focus:border-[#007AFF]';

  return (
    <div className="relative z-10 space-y-3">
      {/* Compact inline rich-text selection toolbar */}
      <div className="flex justify-center pb-1">
        <SelectionFormatToolbar
          selection={selection}
          onApplyStyle={handleApplyStyle}
          onClearFormatting={handleClearFormatting}
        />
      </div>

      {/* Editable Slide Title */}
      <RichEditableField
        ref={titleRef}
        autoFocus
        ariaLabel={`Sửa tiêu đề trang ${slide.index}`}
        placeholder="Nhập tiêu đề trang chiếu..."
        value={slide.title}
        onChange={(html) => {
          activeFieldRef.current = { type: 'title' };
          onUpdateContent({ title: html });
        }}
        onSelectionChange={(snap) => {
          if (snap.hasSelection) activeFieldRef.current = { type: 'title' };
          setSelection(snap);
        }}
        style={{
          color: titleColor,
          fontSize: previewTitlePx ? `${previewTitlePx}px` : undefined,
          fontWeight: (style?.titleBold ?? true) ? 700 : 400,
          fontStyle: style?.titleItalic ? 'italic' : 'normal',
          textDecorationLine: style?.titleUnderline ? 'underline' : undefined,
          textTransform: style?.titleUppercase ? 'uppercase' : undefined,
        }}
        className={`w-full rounded-[8px] border border-dashed px-3 py-1.5 leading-snug cursor-text select-text transition-colors ${alignClass} ${dashedBorder} ${
          !fontStack ? 'font-serif' : ''
        } ${!previewTitlePx ? 'text-lg' : ''} ${
          !titleColor
            ? isCardDarkSurface
              ? 'text-[#F6F3EC]'
              : 'text-[#1D1D1F]'
            : ''
        }`}
      />

      {/* Editable Body Lines */}
      <div className="space-y-1.5 w-full">
        {slide.body.map((line, lineIdx) => (
          <div key={lineIdx} className="group/line flex items-start gap-1.5">
            <RichEditableField
              ref={(el) => {
                bodyRefs.current[lineIdx] = el;
              }}
              ariaLabel={`Sửa dòng ${lineIdx + 1} của trang ${slide.index}`}
              placeholder={`Nội dung dòng ${lineIdx + 1}...`}
              value={line}
              onChange={(html) => {
                activeFieldRef.current = { type: 'body', idx: lineIdx };
                const nextBody = [...slide.body];
                nextBody[lineIdx] = html;
                onUpdateContent({ body: nextBody });
              }}
              onSelectionChange={(snap) => {
                if (snap.hasSelection) {
                  activeFieldRef.current = { type: 'body', idx: lineIdx };
                }
                setSelection(snap);
              }}
              style={{
                color: bodyColor,
                fontSize: previewBodyPx ? `${previewBodyPx}px` : undefined,
                fontWeight: style?.bodyBold ? 700 : 400,
                fontStyle: style?.bodyItalic ? 'italic' : 'normal',
                textDecorationLine: style?.bodyUnderline ? 'underline' : undefined,
                lineHeight: style?.lineHeight,
              }}
              className={`flex-1 rounded-[8px] border border-dashed px-3 py-1 leading-relaxed cursor-text select-text transition-colors ${alignClass} ${dashedBorder} ${
                !previewBodyPx ? 'text-[15px]' : ''
              } ${
                !bodyColor
                  ? isCardDarkSurface
                    ? 'text-[#EAE5DA]'
                    : 'text-[#1E293B]'
                  : ''
              }`}
            />
            <button
              type="button"
              onClick={() => handleRemoveLine(lineIdx)}
              title="Xóa dòng này"
              aria-label={`Xóa dòng ${lineIdx + 1}`}
              className={`mt-1 p-1.5 rounded-[7px] opacity-65 hover:opacity-100 hover:bg-rose-500/20 hover:text-rose-500 transition-all cursor-pointer shrink-0 ${
                isCardDarkSurface ? 'text-white/75' : 'text-[#64748B]'
              }`}
            >
              <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          </div>
        ))}
      </div>

      {/* Add Body Line button + quick hint */}
      <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
        <button
          type="button"
          onClick={handleAddLine}
          className={`inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium rounded-[7px] border border-dashed transition-colors cursor-pointer ${
            isCardDarkSurface
              ? 'border-white/35 text-white/90 hover:bg-white/10'
              : 'border-[#007AFF]/45 text-[#0066D6] hover:bg-[#007AFF]/10'
          }`}
        >
          <Plus className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Thêm dòng</span>
        </button>
        <span
          className={`text-[11px] ${
            isCardDarkSurface ? 'text-white/70' : 'text-[#64748B]'
          }`}
        >
          Tự động lưu khi gõ · Nhấn Esc để xong
        </span>
      </div>
    </div>
  );
}

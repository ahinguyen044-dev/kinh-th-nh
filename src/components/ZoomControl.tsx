import { useEffect, useRef, useState } from 'react';
import { Minus, Plus, RotateCcw } from 'lucide-react';
import {
  clampFontScale,
  stepFontScale,
  ZOOM_MAX_SCALE,
  ZOOM_MIN_SCALE,
  ZOOM_PRESETS,
} from '../utils/slideStyles';

interface ZoomControlProps {
  scale: number;
  onChange: (nextScale: number) => void;
}

export function ZoomControl({ scale, onChange }: ZoomControlProps) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const percent = Math.round(clampFontScale(scale) * 100);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        setOpen(false);
      }
    };
    window.addEventListener('mousedown', onPointerDown);
    window.addEventListener('keydown', onKeyDown, true);
    return () => {
      window.removeEventListener('mousedown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown, true);
    };
  }, [open]);

  return (
    <div ref={rootRef} className="relative flex items-center">
      <button
        type="button"
        onClick={() => onChange(stepFontScale(scale, 'out'))}
        disabled={scale <= ZOOM_MIN_SCALE}
        aria-label="Thu nhỏ"
        title="Thu nhỏ (-)"
        className="p-2 rounded-lg hover:bg-white/12 disabled:opacity-30 disabled:cursor-not-allowed transition-colors cursor-pointer"
      >
        <Minus className="w-4 h-4" aria-hidden="true" />
      </button>

      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-label={`Mức phóng to ${percent}%, bấm để chọn nhanh đến 300%`}
        title="Chọn nhanh mức phóng to (50% – 300%)"
        className={`min-w-[50px] px-1.5 py-1.5 text-xs font-mono tabular-nums text-center rounded-lg transition-colors cursor-pointer ${
          open
            ? 'bg-[#0A84FF]/25 text-[#64D2FF]'
            : 'text-[#D1D1D6] hover:bg-white/12'
        }`}
      >
        {percent}%
      </button>

      <button
        type="button"
        onClick={() => onChange(stepFontScale(scale, 'in'))}
        disabled={scale >= ZOOM_MAX_SCALE}
        aria-label="Phóng to"
        title="Phóng to (+, tối đa 300%)"
        className="p-2 rounded-lg hover:bg-white/12 disabled:opacity-30 disabled:cursor-not-allowed transition-colors cursor-pointer"
      >
        <Plus className="w-4 h-4" aria-hidden="true" />
      </button>

      {open && (
        <div
          role="group"
          aria-label="Chọn mức phóng to từ 50% đến 300%"
          onClick={(e) => e.stopPropagation()}
          className="absolute bottom-full left-1/2 -translate-x-1/2 mb-3 z-50 w-72 rounded-[14px] bg-[#1D1D1F]/92 backdrop-blur-2xl border border-white/[0.14] shadow-2xl p-3.5 text-[#F5F5F7] space-y-3"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-[#D1D1D6]">
              Phóng to màn chiếu
            </span>
            <div className="flex items-center gap-1.5">
              <span className="font-mono text-xs tabular-nums font-semibold text-[#64D2FF]">
                {percent}%
              </span>
              {percent !== 100 && (
                <button
                  type="button"
                  onClick={() => onChange(1)}
                  aria-label="Đặt lại 100%"
                  title="Đặt lại 100% (phím 0)"
                  className="p-1 rounded hover:bg-white/12 text-[#A1A1A6] hover:text-white cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              )}
            </div>
          </div>

          <input
            type="range"
            aria-label="Thanh kéo mức phóng to"
            min={ZOOM_MIN_SCALE}
            max={ZOOM_MAX_SCALE}
            step={0.05}
            value={clampFontScale(scale)}
            onChange={(e) => onChange(clampFontScale(Number.parseFloat(e.target.value)))}
            className="w-full h-1.5 cursor-pointer accent-[#0A84FF]"
          />

          <div className="grid grid-cols-4 gap-1.5">
            {([50, ...ZOOM_PRESETS] as const).map((preset) => {
              const targetScale = preset / 100;
              const active = percent === preset;
              return (
                <button
                  key={preset}
                  type="button"
                  onClick={() => {
                    onChange(targetScale);
                    setOpen(false);
                  }}
                  className={`py-1.5 text-xs font-mono tabular-nums whitespace-nowrap rounded-[8px] border transition-colors cursor-pointer ${
                    active
                      ? 'bg-[#0A84FF] border-[#0A84FF] text-white font-semibold'
                      : 'bg-white/[0.08] border-white/[0.12] text-[#D1D1D6] hover:bg-white/[0.16]'
                  }`}
                >
                  {preset}%
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}

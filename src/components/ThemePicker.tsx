import { useEffect, useRef, useState } from 'react';
import { Check, Palette } from 'lucide-react';
import type { WorkspaceTheme } from '../types/bible';
import { getWorkspaceThemeMeta, WORKSPACE_THEMES } from '../utils/themes';

interface ThemePickerProps {
  value: WorkspaceTheme;
  onChange: (theme: WorkspaceTheme) => void;
  variant?: 'popover' | 'grid' | 'swatches';
  align?: 'left' | 'right';
}

export function ThemePicker({
  value,
  onChange,
  variant = 'popover',
  align = 'right',
}: ThemePickerProps) {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const activeMeta = getWorkspaceThemeMeta(value);

  useEffect(() => {
    if (!open || variant !== 'popover') return;
    const handleClickOutside = (event: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(event.target as Node)
      ) {
        setOpen(false);
      }
    };
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKey);
    };
  }, [open, variant]);

  if (variant === 'swatches') {
    return (
      <div
        role="radiogroup"
        aria-label="Chọn giao diện ứng dụng"
        className="grid grid-cols-5 w-fit gap-2"
      >
        {WORKSPACE_THEMES.map((theme) => {
          const selected = theme.id === value;
          return (
            <button
              key={theme.id}
              type="button"
              role="radio"
              aria-checked={selected}
              aria-label={theme.name}
              title={`${theme.name} — ${theme.subtitle}`}
              onClick={() => onChange(theme.id)}
              style={{
                background:
                  theme.swatch.dotGradient ??
                  `linear-gradient(135deg, ${theme.swatch.bg} 48%, ${theme.swatch.accent} 48%)`,
                boxShadow: selected
                  ? `0 0 0 2px var(--app-card), 0 0 0 3.5px ${theme.swatch.accent}`
                  : 'inset 0 0 0 1px rgba(128,128,128,0.45)',
              }}
              className="w-5 h-5 rounded-full transition-transform hover:scale-115 cursor-pointer shrink-0"
            />
          );
        })}
      </div>
    );
  }

  if (variant === 'grid') {
    return (
      <div
        role="radiogroup"
        aria-label="Chọn chủ đề giao diện ứng dụng"
        className="grid grid-cols-2 gap-2"
      >
        {WORKSPACE_THEMES.map((theme) => {
          const selected = theme.id === value;
          return (
            <button
              key={theme.id}
              type="button"
              role="radio"
              aria-checked={selected}
              onClick={() => onChange(theme.id)}
              style={{
                borderColor: selected ? theme.swatch.accent : 'var(--app-border)',
                background: theme.swatch.gradient ?? theme.swatch.bg,
              }}
              className="relative group rounded-[12px] border-2 p-2.5 text-left transition-transform hover:-translate-y-0.5 cursor-pointer overflow-hidden"
            >
              {/* Miniature app chrome preview */}
              <div
                style={{
                  backgroundColor: theme.swatch.card,
                  borderColor: theme.isDark
                    ? 'rgba(255,255,255,0.1)'
                    : 'rgba(0,0,0,0.08)',
                }}
                className="rounded-[7px] border p-2 mb-2 flex items-center gap-1.5"
              >
                <span
                  style={{ backgroundColor: theme.swatch.accent }}
                  className="w-2.5 h-2.5 rounded-full shrink-0"
                />
                <span
                  style={{
                    backgroundColor: theme.isDark
                      ? 'rgba(255,255,255,0.22)'
                      : 'rgba(0,0,0,0.14)',
                  }}
                  className="h-1.5 rounded-full flex-1"
                />
                <span
                  style={{
                    backgroundColor: theme.isDark
                      ? 'rgba(255,255,255,0.12)'
                      : 'rgba(0,0,0,0.07)',
                  }}
                  className="h-1.5 rounded-full w-5"
                />
              </div>

              <div className="flex items-center justify-between gap-1">
                <div className="min-w-0">
                  <p
                    style={{ color: theme.swatch.text }}
                    className="text-xs font-semibold truncate"
                  >
                    {theme.name}
                  </p>
                  <p
                    style={{
                      color: theme.isDark
                        ? 'rgba(255,255,255,0.58)'
                        : 'rgba(0,0,0,0.52)',
                    }}
                    className="text-[10.5px] truncate mt-0.5"
                  >
                    {theme.subtitle}
                  </p>
                </div>
                {selected && (
                  <span
                    style={{ backgroundColor: theme.swatch.accent }}
                    className="w-4.5 h-4.5 rounded-full flex items-center justify-center shrink-0 text-white"
                  >
                    <Check className="w-3 h-3" aria-hidden="true" />
                  </span>
                )}
              </div>
            </button>
          );
        })}
      </div>
    );
  }

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((cur) => !cur)}
        aria-expanded={open}
        aria-haspopup="menu"
        aria-label={`Đổi giao diện (${activeMeta.name})`}
        title={`Giao diện: ${activeMeta.name}`}
        className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-[9px] border border-[var(--app-border)] bg-[var(--app-card)] text-[var(--app-text)] app-hover transition-colors cursor-pointer whitespace-nowrap shrink-0"
      >
        <span
          aria-hidden="true"
          style={{
            background:
              activeMeta.swatch.dotGradient ??
              `linear-gradient(135deg, ${activeMeta.swatch.bg} 45%, ${activeMeta.swatch.accent} 45%)`,
          }}
          className="w-3.5 h-3.5 rounded-full border border-black/15 dark:border-white/20 shrink-0"
        />
        <span className="hidden 2xl:inline">{activeMeta.name}</span>
        <Palette className="w-3.5 h-3.5 text-[var(--app-muted)] 2xl:hidden" aria-hidden="true" />
      </button>

      {open && (
        <div
          role="menu"
          aria-label="Chọn giao diện ứng dụng"
          className={`absolute top-full mt-2 w-[312px] z-50 rounded-[16px] border border-[var(--app-border)] bg-[var(--app-card)] shadow-[0_18px_46px_rgba(0,0,0,0.22)] p-2.5 space-y-2.5 backdrop-blur-2xl ${
            align === 'right' ? 'right-0' : 'left-0'
          }`}
        >
          <div className="px-1 pt-0.5 flex items-center justify-between">
            <span className="text-[11px] font-semibold text-[var(--app-muted)]">
              Liquid Glass
            </span>
            <span className="text-[10.5px] font-medium text-[var(--app-muted)]">
              {WORKSPACE_THEMES.length} mẫu
            </span>
          </div>

          {/* Balanced 2x2 grid of Liquid Glass themes */}
          <div className="grid grid-cols-2 gap-1.5">
            {WORKSPACE_THEMES.filter((t) => t.isLiquid).map((theme) => {
              const selected = theme.id === value;
              return (
                <button
                  key={theme.id}
                  type="button"
                  role="menuitemradio"
                  aria-checked={selected}
                  onClick={() => {
                    onChange(theme.id);
                    setOpen(false);
                  }}
                  style={{
                    background: theme.swatch.gradient ?? theme.swatch.bg,
                    borderColor: selected
                      ? theme.swatch.accent
                      : theme.isDark
                      ? 'rgba(255,255,255,0.22)'
                      : 'rgba(15,23,42,0.14)',
                    boxShadow: theme.isDark
                      ? 'inset 0 1px 0 rgba(255,255,255,0.20)'
                      : 'inset 0 1px 0 rgba(255,255,255,0.92)',
                  }}
                  className="rounded-[11px] border px-2.5 py-2 text-left transition-transform active:scale-[0.98] hover:brightness-[1.03] cursor-pointer"
                >
                  <div className="flex items-center justify-between gap-1 mb-1">
                    <span
                      className="w-4.5 h-4.5 rounded-[5px] shrink-0 border border-white/60"
                      style={{
                        background: theme.swatch.dotGradient ?? theme.swatch.accent,
                      }}
                    />
                    {selected && (
                      <Check
                        style={{ color: theme.swatch.accent }}
                        className="w-3.5 h-3.5 shrink-0"
                        aria-hidden="true"
                      />
                    )}
                  </div>
                  <p
                    style={{ color: theme.swatch.text }}
                    className="text-[11.5px] font-bold leading-tight truncate"
                  >
                    {theme.name}
                  </p>
                  <p
                    style={{
                      color: theme.isDark
                        ? 'rgba(255,255,255,0.68)'
                        : 'rgba(15,23,42,0.62)',
                    }}
                    className="text-[10px] leading-tight truncate mt-0.5"
                  >
                    {theme.subtitle}
                  </p>
                </button>
              );
            })}
          </div>

          <div className="border-t border-[var(--app-border)] pt-2 space-y-1.5">
            <span className="block px-1 text-[11px] font-semibold text-[var(--app-muted)]">
              Cổ điển
            </span>
            <div className="grid grid-cols-2 gap-1.5">
              {WORKSPACE_THEMES.filter((t) => !t.isLiquid).map((theme) => {
                const selected = theme.id === value;
                return (
                  <button
                    key={theme.id}
                    type="button"
                    role="menuitemradio"
                    aria-checked={selected}
                    onClick={() => {
                      onChange(theme.id);
                      setOpen(false);
                    }}
                    style={{
                      borderColor: selected ? theme.swatch.accent : 'var(--app-border)',
                      backgroundColor: theme.swatch.bg,
                    }}
                    className="rounded-[10px] border p-2 text-left transition-transform active:scale-[0.98] hover:brightness-[0.98] cursor-pointer"
                  >
                    <div className="flex items-center justify-between gap-1 mb-1.5">
                      <div className="flex items-center gap-1">
                        <span
                          style={{ backgroundColor: theme.swatch.card }}
                          className="w-3.5 h-3.5 rounded-[4px] border border-black/15"
                        />
                        <span
                          style={{ backgroundColor: theme.swatch.accent }}
                          className="w-2.5 h-2.5 rounded-full"
                        />
                      </div>
                      {selected && (
                        <Check
                          style={{ color: theme.swatch.accent }}
                          className="w-3.5 h-3.5 shrink-0"
                          aria-hidden="true"
                        />
                      )}
                    </div>
                    <p
                      style={{ color: theme.swatch.text }}
                      className="text-[11.5px] font-semibold leading-tight truncate"
                    >
                      {theme.name}
                    </p>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

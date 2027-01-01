import type { BackdropOption, IdleScreenConfig } from '../types/bible';
import {
  DEFAULT_IDLE_SCREEN,
  isLightSolidColor,
  isSundayWorshipText,
  resolveIdleFontClass,
  sanitizeIdleScreenConfig,
} from '../utils/idleScreen';

interface IdleScreenCanvasProps {
  config?: IdleScreenConfig;
  backdrop: BackdropOption;
  globalScrimOpacity: number;
  preview?: boolean;
}

export function IdleScreenCanvas({
  config,
  backdrop,
  globalScrimOpacity,
  preview = false,
}: IdleScreenCanvasProps) {
  const idle = config ? sanitizeIdleScreenConfig(config) : DEFAULT_IDLE_SCREEN;
  const usingSolidBg = Boolean(idle.backgroundColor);
  const effectiveScrim =
    idle.scrimOpacity !== undefined ? idle.scrimOpacity : globalScrimOpacity;
  const isLight = usingSolidBg
    ? isLightSolidColor(idle.backgroundColor)
    : backdrop.isLight;

  const isWorshipStyle =
    idle.titleFont === 'worship' ||
    idle.titleFont === 'playfair' ||
    idle.titleFont === 'script' ||
    isSundayWorshipText(idle.title);

  const fontClass = resolveIdleFontClass(
    isSundayWorshipText(idle.title) && idle.titleFont === 'serif'
      ? 'worship'
      : idle.titleFont
  );

  const titleColor =
    idle.titleColor ?? (isLight ? (isWorshipStyle ? '#7C4F08' : '#18191D') : '#F6F3EC');
  const subtitleColor =
    idle.subtitleColor ??
    (isLight ? 'rgba(65, 72, 84, 0.88)' : 'rgba(220, 224, 232, 0.88)');
  const verseColor = isLight ? 'rgba(30, 35, 44, 0.88)' : 'rgba(240, 236, 226, 0.92)';
  const refColor = isLight ? '#0066D6' : '#E3C170';
  const ornamentColor = isLight ? 'rgba(158, 107, 18, 0.55)' : 'rgba(245, 220, 147, 0.68)';

  const alignClass =
    idle.textAlign === 'left'
      ? 'text-left items-start'
      : idle.textAlign === 'right'
        ? 'text-right items-end'
        : 'text-center items-center';

  const isScript = fontClass === 'font-worship-script';
  const sizeBoost = isScript ? 1.18 : fontClass === 'font-worship' ? 1.1 : 1;

  const titleFontSize = preview
    ? `clamp(1.2rem, ${(2.3 * idle.titleSizeScale * sizeBoost).toFixed(2)}vw, ${(2.8 * idle.titleSizeScale * sizeBoost).toFixed(2)}rem)`
    : `clamp(2.2rem, ${(4.2 * idle.titleSizeScale * sizeBoost).toFixed(2)}vw, ${(5.8 * idle.titleSizeScale * sizeBoost).toFixed(2)}rem)`;

  const subtitleFontSize = preview
    ? `clamp(0.72rem, ${(0.88 * Math.max(0.85, idle.titleSizeScale * 0.95)).toFixed(2)}vw, 1.05rem)`
    : `clamp(0.95rem, ${(1.15 * Math.max(0.9, idle.titleSizeScale * 0.92)).toFixed(2)}vw, 1.55rem)`;

  const verseFontSize = preview
    ? `clamp(0.68rem, ${(0.92 * Math.max(0.85, idle.titleSizeScale * 0.88)).toFixed(2)}vw, 1.02rem)`
    : `clamp(1rem, ${(1.35 * Math.max(0.9, idle.titleSizeScale * 0.85)).toFixed(2)}vw, 1.85rem)`;

  return (
    <div
      style={
        usingSolidBg ? { backgroundColor: idle.backgroundColor } : undefined
      }
      className={`relative w-full h-full flex flex-col justify-center overflow-hidden ${
        !usingSolidBg ? backdrop.bgClass : ''
      } ${preview ? 'px-8 sm:px-12 py-6' : 'px-8 sm:px-16 md:px-24 lg:px-32 py-12'}`}
    >
      {/* Background image (when not overridden by solid color) */}
      {!usingSolidBg && backdrop.imageUrl && (
        <>
          <img
            src={backdrop.imageUrl}
            alt=""
            aria-hidden="true"
            referrerPolicy="no-referrer"
            className="absolute inset-0 w-full h-full object-cover object-center pointer-events-none"
          />
          {!backdrop.isLight && effectiveScrim > 0 && (
            <div
              aria-hidden="true"
              className="absolute inset-0 pointer-events-none"
              style={{
                background: `linear-gradient(180deg, rgba(8,10,14,${Math.min(0.94, effectiveScrim / 100 + 0.14)}) 0%, rgba(8,10,14,${Math.min(0.92, effectiveScrim / 100 + 0.06)}) 50%, rgba(8,10,14,${Math.min(0.96, effectiveScrim / 100 + 0.2)}) 100%)`,
              }}
            />
          )}
        </>
      )}

      {/* Content */}
      <div
        className={`relative z-10 flex flex-col gap-3 sm:gap-4 max-w-[1180px] w-full mx-auto animate-backdrop-fade ${alignClass}`}
      >
        {isWorshipStyle && (
          <div
            aria-hidden="true"
            style={{ color: ornamentColor }}
            className="flex items-center gap-3 w-full max-w-[260px]"
          >
            <span className="flex-1 h-[1px] bg-current opacity-70" />
            <span className={preview ? 'text-[10px]' : 'text-xs'}>✦</span>
            <span className="flex-1 h-[1px] bg-current opacity-70" />
          </div>
        )}

        <h1
          style={{
            color: titleColor,
            fontSize: titleFontSize,
            lineHeight: isScript ? 1.24 : 1.12,
          }}
          className={`${fontClass} ${
            isScript
              ? 'font-bold tracking-[0.01em]'
              : fontClass === 'font-worship'
                ? 'font-semibold tracking-[0.03em]'
                : fontClass === 'font-worship-display'
                  ? 'font-bold tracking-[0.01em]'
                  : 'font-semibold tracking-[-0.025em]'
          } text-balance ${
            isWorshipStyle
              ? isLight
                ? 'worship-title-glow-light'
                : 'worship-title-glow-dark'
              : isLight
                ? ''
                : 'drop-shadow-[0_3px_22px_rgba(0,0,0,0.48)]'
          }`}
        >
          {idle.title.trim() || 'Lời Hằng Sống'}
        </h1>

        {isWorshipStyle && (
          <div
            aria-hidden="true"
            style={{ color: ornamentColor }}
            className="flex items-center gap-2.5 w-full max-w-[180px]"
          >
            <span className="flex-1 h-[1px] bg-current opacity-60" />
            <span className={preview ? 'text-[8px]' : 'text-[10px]'}>◆</span>
            <span className="flex-1 h-[1px] bg-current opacity-60" />
          </div>
        )}

        {idle.showSubtitle && idle.subtitle.trim() && (
          <p
            style={{
              color: subtitleColor,
              fontSize: subtitleFontSize,
            }}
            className={`${isWorshipStyle ? 'font-worship italic tracking-[0.04em]' : 'tracking-[0.015em] font-normal'} max-w-3xl text-balance`}
          >
            {idle.subtitle}
          </p>
        )}

        {idle.verse && idle.verse.trim() && (
          <div className="pt-2 sm:pt-3 max-w-3xl space-y-1.5">
            <p
              style={{
                color: verseColor,
                fontSize: verseFontSize,
                lineHeight: 1.5,
              }}
              className="font-serif italic text-balance"
            >
              “{idle.verse.trim()}”
            </p>
            {idle.verseRef && idle.verseRef.trim() && (
              <p
                style={{ color: refColor }}
                className={`${preview ? 'text-[11px]' : 'text-sm sm:text-base'} font-semibold tracking-wide`}
              >
                {idle.verseRef.trim()}
              </p>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

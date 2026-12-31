import type {
  SlideBackgroundFit,
  SlideContentWidth,
  SlideTextShadow,
  SlideVerticalAlign,
} from '../types/bible';
import { sanitizeExternalImageUrl } from './customBackdropsLogic';

export interface SlideFontOption {
  key: string;
  label: string;
  stack: string;
}

export const SLIDE_FONT_OPTIONS: SlideFontOption[] = [
  { key: 'lora', label: 'Lora (Cổ điển)', stack: "'Lora', Georgia, serif" },
  {
    key: 'be-vietnam-pro',
    label: 'Be Vietnam Pro (Hiện đại)',
    stack: "'Be Vietnam Pro', system-ui, -apple-system, sans-serif",
  },
  {
    key: 'merriweather',
    label: 'Merriweather (Trang trọng)',
    stack: "'Merriweather', Georgia, serif",
  },
  {
    key: 'roboto',
    label: 'Roboto (Rõ nét)',
    stack: "'Roboto', 'Be Vietnam Pro', system-ui, sans-serif",
  },
  {
    key: 'times',
    label: 'Times New Roman',
    stack: "'Times New Roman', 'Lora', Georgia, serif",
  },
  {
    key: 'georgia',
    label: 'Georgia',
    stack: "Georgia, 'Lora', serif",
  },
  {
    key: 'arial',
    label: 'Arial',
    stack: "Arial, 'Be Vietnam Pro', sans-serif",
  },
  {
    key: 'jetbrains-mono',
    label: 'JetBrains Mono',
    stack: "'JetBrains Mono', ui-monospace, SFMono-Regular, monospace",
  },
];

export const SLIDE_TEXT_SWATCHES = [
  '#FFFFFF',
  '#F5EFE4',
  '#FDE047',
  '#E5B55B',
  '#F59E0B',
  '#7DD3FC',
  '#86EFAC',
  '#FDA4AF',
  '#1C1917',
];

export const SLIDE_LINK_SWATCHES = [
  '#FDE047',
  '#F59E0B',
  '#FBBF24',
  '#7DD3FC',
  '#6EE7B7',
  '#FFFFFF',
  '#B45309',
  '#1D4ED8',
];

export const SLIDE_BG_SWATCHES = [
  '#1C1917',
  '#0F172A',
  '#1E293B',
  '#3F1D2E',
  '#450A0A',
  '#14261E',
  '#F5EFE4',
  '#FFFFFF',
];

export const SLIDE_GRADIENT_PRESETS = [
  {
    label: 'Đêm xanh thánh',
    css: 'linear-gradient(135deg, #0F172A 0%, #1E3A5F 100%)',
  },
  {
    label: 'Đỏ Giáng Sinh',
    css: 'linear-gradient(135deg, #3B0A0A 0%, #7F1D1D 100%)',
  },
  {
    label: 'Vàng đồng ấm',
    css: 'linear-gradient(135deg, #1C1917 0%, #78350F 100%)',
  },
  {
    label: 'Rừng thông',
    css: 'linear-gradient(135deg, #052E16 0%, #14532D 100%)',
  },
  {
    label: 'Tím hoàng hôn',
    css: 'linear-gradient(135deg, #1E1B4B 0%, #581C87 100%)',
  },
  {
    label: 'Kem sáng',
    css: 'linear-gradient(135deg, #FAF6EF 0%, #E7DFCE 100%)',
  },
];

export const TITLE_SIZE_MIN = 20;
export const TITLE_SIZE_MAX = 120;
export const BODY_SIZE_MIN = 14;
export const BODY_SIZE_MAX = 72;
export const DEFAULT_SCRIM_PERCENT = 20;

export function clampNumber(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.min(max, Math.max(min, Math.round(value)));
}

export function clampFloat(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.min(max, Math.max(min, Math.round(value * 100) / 100));
}

export const ZOOM_MIN_SCALE = 0.5;
export const ZOOM_MAX_SCALE = 3.0;
export const ZOOM_PRESETS = [75, 100, 125, 150, 200, 250, 300] as const;

export function clampFontScale(value: number): number {
  if (!Number.isFinite(value)) return 1;
  return Math.min(ZOOM_MAX_SCALE, Math.max(ZOOM_MIN_SCALE, Math.round(value * 100) / 100));
}

export function stepFontScale(current: number, direction: 'in' | 'out'): number {
  const safe = clampFontScale(current);
  // Larger steps above 150% so operators can jump quickly to 200%–300%
  const step =
    direction === 'in'
      ? safe >= 1.5
        ? 0.25
        : 0.1
      : safe > 1.5
        ? 0.25
        : 0.1;
  const next = direction === 'in' ? safe + step : safe - step;
  return clampFontScale(next);
}

export const BIBLE_REF_SCALE_MIN = 0.6;
export const BIBLE_REF_SCALE_MAX = 1.8;

export function clampBibleRefScale(value?: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return 1;
  return Math.min(
    BIBLE_REF_SCALE_MAX,
    Math.max(BIBLE_REF_SCALE_MIN, Math.round(value * 100) / 100)
  );
}

/**
 * Fluid CSS font-size for the Bible reference title when projecting Scripture.
 * Scales smoothly from compact viewports to sanctuary projectors and follows
 * operator zoom gently so the address stays bold and readable from afar.
 */
export function computeBibleRefFontSize(
  fontScale: number,
  refScaleOverride = 1
): string {
  const safe = clampFontScale(fontScale);
  const custom = clampBibleRefScale(refScaleOverride);
  const refScale = Math.min(1.55, Math.max(0.85, 1 + (safe - 1) * 0.45)) * custom;
  const minRem = (1.75 * refScale).toFixed(2);
  const vw = (2.6 * refScale).toFixed(2);
  const maxRem = (3.4 * refScale).toFixed(2);
  return `clamp(${minRem}rem, ${vw}vw + 0.9rem, ${maxRem}rem)`;
}

export const BIBLE_PADDING_X_MIN = 0;
export const BIBLE_PADDING_X_MAX = 12;

export function clampBiblePaddingX(value?: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return 4;
  return Math.min(
    BIBLE_PADDING_X_MAX,
    Math.max(BIBLE_PADDING_X_MIN, Math.round(value * 2) / 2)
  );
}

export function resolveBibleWidthClass(width?: SlideContentWidth): string {
  if (width === 'full') return 'max-w-none';
  if (width === 'wide') return 'max-w-[94vw]';
  return 'max-w-[1160px]';
}

export function resolveBiblePaddingPercent(
  width?: SlideContentWidth,
  paddingX?: number
): number {
  if (typeof paddingX === 'number' && Number.isFinite(paddingX)) {
    return clampBiblePaddingX(paddingX);
  }
  if (width === 'full') return 1.5;
  if (width === 'wide') return 3.5;
  return 6;
}

export function sanitizeHexColor(raw?: string | null): string | undefined {
  if (!raw) return undefined;
  const cleaned = raw.trim().replace(/^#/, '');
  if (/^[0-9a-fA-F]{6}$/.test(cleaned)) {
    return `#${cleaned.toUpperCase()}`;
  }
  if (/^[0-9a-fA-F]{3}$/.test(cleaned)) {
    const expanded = cleaned
      .split('')
      .map((ch) => ch + ch)
      .join('');
    return `#${expanded.toUpperCase()}`;
  }
  return undefined;
}

const SAFE_GRADIENT_REGEX =
  /^linear-gradient\(\s*\d{1,3}deg(?:\s*,\s*#[0-9A-Fa-f]{6}\s+\d{1,3}%){2,6}\s*\)$/;

export function sanitizeGradientCss(raw?: string | null): string | undefined {
  if (!raw) return undefined;
  const trimmed = raw.trim();
  return SAFE_GRADIENT_REGEX.test(trimmed) ? trimmed : undefined;
}

const SAFE_LOCAL_BACKDROP_REGEX = /^\/src\/assets\/images\/[A-Za-z0-9_.-]+\.(?:jpg|jpeg|png|webp)$/i;

export function sanitizeLocalBackdropUrl(raw?: string | null): string | undefined {
  if (!raw) return undefined;
  const trimmed = raw.trim();
  if (trimmed.includes('..')) return undefined;
  return SAFE_LOCAL_BACKDROP_REGEX.test(trimmed) ? trimmed : undefined;
}

export function sanitizeBackdropDisplayUrl(raw?: string | null): string | undefined {
  return sanitizeLocalBackdropUrl(raw) ?? sanitizeExternalImageUrl(raw) ?? undefined;
}

export function resolveSlideFontStack(fontFamily?: string): string {
  if (!fontFamily) return SLIDE_FONT_OPTIONS[0].stack;
  const match = SLIDE_FONT_OPTIONS.find(
    (opt) => opt.key === fontFamily.toLowerCase() || opt.label === fontFamily
  );
  return match ? match.stack : SLIDE_FONT_OPTIONS[0].stack;
}

export function mapPptxFontToKey(typeface?: string | null): string | undefined {
  if (!typeface) return undefined;
  const norm = typeface.trim().toLowerCase();
  if (!norm || norm.startsWith('+')) return undefined;
  if (norm.includes('lora')) return 'lora';
  if (norm.includes('merriweather')) return 'merriweather';
  if (norm.includes('vietnam')) return 'be-vietnam-pro';
  if (norm.includes('roboto') || norm.includes('calibri') || norm.includes('segoe')) {
    return 'roboto';
  }
  if (norm.includes('times') || norm.includes('cambria') || norm.includes('garamond')) {
    return 'times';
  }
  if (norm.includes('georgia') || norm.includes('palatino')) return 'georgia';
  if (norm.includes('mono') || norm.includes('consolas') || norm.includes('courier')) {
    return 'jetbrains-mono';
  }
  if (
    norm.includes('arial') ||
    norm.includes('helvetica') ||
    norm.includes('verdana') ||
    norm.includes('tahoma') ||
    norm.includes('open sans') ||
    norm.includes('inter') ||
    norm.includes('montserrat')
  ) {
    return 'arial';
  }
  return undefined;
}

export function isLightHexColor(hex?: string | null): boolean {
  const valid = sanitizeHexColor(hex);
  if (!valid) return false;
  const r = parseInt(valid.slice(1, 3), 16);
  const g = parseInt(valid.slice(3, 5), 16);
  const b = parseInt(valid.slice(5, 7), 16);
  const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return luminance > 0.62;
}

export function resolveTextShadowCss(
  shadow?: SlideTextShadow,
  isLight = false
): string | undefined {
  if (shadow === 'none') return 'none';
  if (shadow === 'soft') {
    return isLight
      ? '0 1px 4px rgba(255,255,255,0.65)'
      : '0 2px 14px rgba(0,0,0,0.55)';
  }
  if (shadow === 'strong') {
    return '0 3px 18px rgba(0,0,0,0.9), 0 1px 4px rgba(0,0,0,0.95)';
  }
  if (shadow === 'outline') {
    return isLight
      ? '-1px -1px 0 rgba(255,255,255,0.95), 1px -1px 0 rgba(255,255,255,0.95), -1px 1px 0 rgba(255,255,255,0.95), 1px 1px 0 rgba(255,255,255,0.95)'
      : '-1.5px -1.5px 0 rgba(0,0,0,0.9), 1.5px -1.5px 0 rgba(0,0,0,0.9), -1.5px 1.5px 0 rgba(0,0,0,0.9), 1.5px 1.5px 0 rgba(0,0,0,0.9), 0 2px 10px rgba(0,0,0,0.7)';
  }
  return undefined;
}

export function resolveContentWidthClass(width?: SlideContentWidth): string {
  if (width === 'full') return 'w-full max-w-none';
  if (width === 'wide') return 'w-full max-w-[1280px]';
  return 'w-full max-w-5xl';
}

export function resolveVerticalAlignClass(align?: SlideVerticalAlign): string {
  if (align === 'top') return 'items-start';
  if (align === 'bottom') return 'items-end';
  return 'items-center';
}

export function resolveObjectFitClass(fit?: SlideBackgroundFit): string {
  if (fit === 'contain') return 'object-contain';
  if (fit === 'fill') return 'object-fill';
  return 'object-cover';
}

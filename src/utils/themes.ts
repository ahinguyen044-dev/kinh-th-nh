import type { WorkspaceTheme } from '../types/bible';

export interface WorkspaceThemeDefinition {
  id: WorkspaceTheme;
  name: string;
  subtitle: string;
  isDark: boolean;
  isLiquid?: boolean;
  swatch: {
    bg: string;
    card: string;
    accent: string;
    text: string;
    gradient?: string;
    dotGradient?: string;
  };
}

export const WORKSPACE_THEMES: WorkspaceThemeDefinition[] = [
  {
    id: 'light',
    name: 'macOS Sáng',
    subtitle: 'Sáng sạch, xanh Apple',
    isDark: false,
    swatch: {
      bg: '#F5F5F7',
      card: '#FFFFFF',
      accent: '#007AFF',
      text: '#1D1D1F',
    },
  },
  {
    id: 'dark',
    name: 'macOS Tối',
    subtitle: 'Dịu mắt ban đêm',
    isDark: true,
    swatch: {
      bg: '#1C1C1E',
      card: '#2C2C2E',
      accent: '#0A84FF',
      text: '#F5F5F7',
    },
  },
  {
    id: 'liquid',
    name: 'Liquid Sky',
    subtitle: 'Kính lỏng xanh ngọc',
    isDark: false,
    isLiquid: true,
    swatch: {
      bg: '#DCEBFF',
      card: 'rgba(255,255,255,0.68)',
      accent: '#0A6CFF',
      text: '#0F172A',
      gradient: 'linear-gradient(130deg, rgba(219,234,254,0.96) 0%, rgba(237,233,254,0.96) 54%, rgba(207,250,254,0.96) 100%)',
      dotGradient: 'linear-gradient(135deg, #38BDF8 0%, #6366F1 55%, #A855F7 100%)',
    },
  },
  {
    id: 'liquid-dark',
    name: 'Liquid Obsidian',
    subtitle: 'Kính đêm tím xanh',
    isDark: true,
    isLiquid: true,
    swatch: {
      bg: '#0E1222',
      card: 'rgba(255,255,255,0.12)',
      accent: '#818CF8',
      text: '#F1F5F9',
      gradient: 'linear-gradient(130deg, #0F172A 0%, #1E1B4B 54%, #111827 100%)',
      dotGradient: 'linear-gradient(135deg, #38BDF8 0%, #818CF8 55%, #C084FC 100%)',
    },
  },
  {
    id: 'liquid-sunset',
    name: 'Liquid Sunset',
    subtitle: 'Kính lỏng nắng ấm',
    isDark: false,
    isLiquid: true,
    swatch: {
      bg: '#FFF1EB',
      card: 'rgba(255,255,255,0.68)',
      accent: '#E11D48',
      text: '#2A161D',
      gradient: 'linear-gradient(130deg, rgba(255,237,213,0.96) 0%, rgba(254,226,226,0.96) 50%, rgba(243,232,255,0.96) 100%)',
      dotGradient: 'linear-gradient(135deg, #FB923C 0%, #F43F5E 55%, #C084FC 100%)',
    },
  },
  {
    id: 'liquid-aurora',
    name: 'Liquid Aurora',
    subtitle: 'Cực quang xanh ngọc',
    isDark: true,
    isLiquid: true,
    swatch: {
      bg: '#061B1A',
      card: 'rgba(255,255,255,0.10)',
      accent: '#10B981',
      text: '#ECFDF5',
      gradient: 'linear-gradient(130deg, #042F2E 0%, #0C4A6E 52%, #064E3B 100%)',
      dotGradient: 'linear-gradient(135deg, #2DD4BF 0%, #0EA5E9 52%, #34D399 100%)',
    },
  },
  {
    id: 'warm',
    name: 'Giấy Ấm',
    subtitle: 'Phong cách Notion ấm áp',
    isDark: false,
    swatch: {
      bg: '#F4EFE6',
      card: '#FFFDF9',
      accent: '#B45309',
      text: '#231F1A',
    },
  },
  {
    id: 'midnight',
    name: 'Đêm Thẳm',
    subtitle: 'Phong cách Linear tối sâu',
    isDark: true,
    swatch: {
      bg: '#0D1117',
      card: '#161B22',
      accent: '#6366F1',
      text: '#E6EDF3',
    },
  },
  {
    id: 'ocean',
    name: 'Đại Dương',
    subtitle: 'Xanh Nord thoáng mắt',
    isDark: false,
    swatch: {
      bg: '#ECF3F7',
      card: '#FFFFFF',
      accent: '#0284C7',
      text: '#0F293A',
    },
  },
  {
    id: 'sage',
    name: 'Rừng Thông',
    subtitle: 'Xanh ngọc dịu nhẹ',
    isDark: false,
    swatch: {
      bg: '#EEF3EF',
      card: '#FFFFFF',
      accent: '#059669',
      text: '#1A2B22',
    },
  },
];

const THEME_ID_SET = new Set<string>(WORKSPACE_THEMES.map((t) => t.id));

export function isValidWorkspaceTheme(value: unknown): value is WorkspaceTheme {
  return typeof value === 'string' && THEME_ID_SET.has(value);
}

export function getWorkspaceThemeMeta(id: WorkspaceTheme): WorkspaceThemeDefinition {
  return WORKSPACE_THEMES.find((t) => t.id === id) ?? WORKSPACE_THEMES[0];
}

export function isDarkWorkspaceTheme(id: WorkspaceTheme): boolean {
  return getWorkspaceThemeMeta(id).isDark;
}

export function isLiquidWorkspaceTheme(id: WorkspaceTheme): boolean {
  return Boolean(getWorkspaceThemeMeta(id).isLiquid);
}

/**
 * Pure macOS Dock magnification curve (smooth cosine falloff).
 * Returns scale factor in [1, maxScale] based on horizontal pixel distance from pointer.
 */
export function computeDockScale(
  distancePx: number,
  options?: { maxScale?: number; radiusPx?: number }
): number {
  const maxScale = options?.maxScale ?? 1.24;
  const radiusPx = options?.radiusPx ?? 150;
  if (!Number.isFinite(distancePx) || radiusPx <= 0) return 1;
  const d = Math.abs(distancePx);
  if (d >= radiusPx) return 1;
  const influence = 0.5 * (1 + Math.cos((Math.PI * d) / radiusPx));
  return 1 + (maxScale - 1) * influence;
}

export function computeDockLift(
  scale: number,
  options?: { maxScale?: number; maxLiftPx?: number }
): number {
  const maxScale = options?.maxScale ?? 1.24;
  const maxLiftPx = options?.maxLiftPx ?? 3;
  if (maxScale <= 1) return 0;
  const t = Math.max(0, Math.min(1, (scale - 1) / (maxScale - 1)));
  return t * maxLiftPx;
}

/**
 * Pure immutable array reorder helper used by drag-and-drop Slide Sorter.
 * Re-indexes `.index` fields to 1..N when objects carry numeric slide indices.
 */
export function reorderArray<T>(
  items: readonly T[],
  fromIndex: number,
  toIndex: number
): T[] {
  if (
    fromIndex < 0 ||
    toIndex < 0 ||
    fromIndex >= items.length ||
    toIndex >= items.length ||
    fromIndex === toIndex
  ) {
    return items.slice();
  }
  const copy = items.slice();
  const [moved] = copy.splice(fromIndex, 1);
  copy.splice(toIndex, 0, moved);
  return copy;
}

export function reorderSlides<T extends { index: number }>(
  slides: readonly T[],
  fromPos: number,
  toPos: number
): T[] {
  const reordered = reorderArray(slides, fromPos, toPos);
  return reordered.map((slide, idx) => ({ ...slide, index: idx + 1 }));
}

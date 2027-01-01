import type {
  BackdropId,
  IdleScreenConfig,
  IdleScreenTitleFont,
} from '../types/bible';

export const DEFAULT_BRAND_TITLE = 'Lời Hằng Sống';

export const IDLE_TITLE_FONT_OPTIONS: Array<{
  id: IdleScreenTitleFont;
  label: string;
  fontName: string;
  sampleClass: string;
}> = [
  { id: 'serif', label: 'Cổ điển', fontName: 'Lora', sampleClass: 'font-serif' },
  { id: 'sans', label: 'SF Pro', fontName: 'Mac', sampleClass: 'font-sans' },
  { id: 'worship', label: 'Thờ phượng', fontName: 'Cormorant', sampleClass: 'font-worship' },
  { id: 'playfair', label: 'Lễ nghi', fontName: 'Playfair', sampleClass: 'font-worship-display' },
  { id: 'script', label: 'Thư pháp', fontName: 'Dancing Script', sampleClass: 'font-worship-script' },
];

const ALLOWED_TITLE_FONTS = new Set<string>(IDLE_TITLE_FONT_OPTIONS.map((f) => f.id));

export const DEFAULT_IDLE_SCREEN: IdleScreenConfig = {
  title: 'Lời Hằng Sống',
  subtitle: 'Sẵn sàng trình chiếu',
  verse: '',
  verseRef: '',
  titleFont: 'serif',
  titleSizeScale: 1,
  textAlign: 'center',
  syncBrandTitle: false,
  showSubtitle: true,
};

export const SUNDAY_WORSHIP_PRESET: Partial<IdleScreenConfig> = {
  title: 'Thờ Phượng Sáng Chúa Nhật',
  subtitle: 'Chào mừng Hội Thánh đến với thì giờ thờ phượng Đức Chúa Trời',
  titleFont: 'script',
  titleSizeScale: 1.25,
  titleColor: '#F5E1A4',
  textAlign: 'center',
  showSubtitle: true,
};

const HEX_COLOR_RE = /^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/;

export function sanitizeHexColor(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined;
  const trimmed = value.trim();
  return HEX_COLOR_RE.test(trimmed) ? trimmed : undefined;
}

export function clampIdleScale(value: unknown): number {
  const num = Number(value);
  if (!Number.isFinite(num)) return 1;
  return Math.min(1.8, Math.max(0.6, Math.round(num * 100) / 100));
}

export function clampScrim(value: unknown): number | undefined {
  if (value === undefined || value === null || value === '') return undefined;
  const num = Number(value);
  if (!Number.isFinite(num)) return undefined;
  return Math.min(85, Math.max(0, Math.round(num)));
}

export function sanitizeIdleTitleFont(value: unknown): IdleScreenTitleFont {
  if (typeof value === 'string' && ALLOWED_TITLE_FONTS.has(value)) {
    return value as IdleScreenTitleFont;
  }
  return 'serif';
}

export function resolveIdleFontClass(font: IdleScreenTitleFont): string {
  switch (font) {
    case 'sans':
      return 'font-sans';
    case 'worship':
      return 'font-worship';
    case 'playfair':
      return 'font-worship-display';
    case 'script':
      return 'font-worship-script';
    default:
      return 'font-serif';
  }
}

export function isSundayWorshipText(text?: string | null): boolean {
  if (!text) return false;
  const normalized = text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd');
  return (
    normalized.includes('tho phuong') ||
    normalized.includes('chua nhat') ||
    normalized.includes('giang sinh') ||
    normalized.includes('phuc sinh')
  );
}

export function sanitizeIdleScreenConfig(raw: unknown): IdleScreenConfig {
  if (!raw || typeof raw !== 'object') {
    return { ...DEFAULT_IDLE_SCREEN };
  }
  const obj = raw as Record<string, unknown>;
  const title =
    typeof obj.title === 'string'
      ? obj.title.slice(0, 120)
      : DEFAULT_IDLE_SCREEN.title;
  const subtitle =
    typeof obj.subtitle === 'string'
      ? obj.subtitle.slice(0, 180)
      : DEFAULT_IDLE_SCREEN.subtitle;
  const verse = typeof obj.verse === 'string' ? obj.verse.slice(0, 320) : '';
  const verseRef = typeof obj.verseRef === 'string' ? obj.verseRef.slice(0, 80) : '';
  const backdropId =
    typeof obj.backdropId === 'string' && obj.backdropId.trim()
      ? (obj.backdropId.trim() as BackdropId)
      : undefined;
  const backgroundColor = sanitizeHexColor(obj.backgroundColor);
  const scrimOpacity = clampScrim(obj.scrimOpacity);
  const titleFont = sanitizeIdleTitleFont(obj.titleFont);
  const titleSizeScale = clampIdleScale(obj.titleSizeScale);
  const titleColor = sanitizeHexColor(obj.titleColor);
  const subtitleColor = sanitizeHexColor(obj.subtitleColor);
  const textAlign: 'center' | 'left' | 'right' =
    obj.textAlign === 'left' || obj.textAlign === 'right' ? obj.textAlign : 'center';
  const syncBrandTitle = Boolean(obj.syncBrandTitle);
  const showSubtitle = obj.showSubtitle !== false;

  return {
    title,
    subtitle,
    verse,
    verseRef,
    ...(backdropId ? { backdropId } : {}),
    ...(backgroundColor ? { backgroundColor } : {}),
    ...(scrimOpacity !== undefined ? { scrimOpacity } : {}),
    titleFont,
    titleSizeScale,
    ...(titleColor ? { titleColor } : {}),
    ...(subtitleColor ? { subtitleColor } : {}),
    textAlign,
    syncBrandTitle,
    showSubtitle,
  };
}

export function resolveEffectiveBrandTitle(idle?: Partial<IdleScreenConfig> | null): string {
  if (!idle?.syncBrandTitle) return DEFAULT_BRAND_TITLE;
  const cleaned = typeof idle.title === 'string' ? idle.title.trim() : '';
  return cleaned || DEFAULT_BRAND_TITLE;
}

export function isLightSolidColor(hex?: string): boolean {
  if (!hex || !HEX_COLOR_RE.test(hex.trim())) return false;
  let body = hex.trim().slice(1);
  if (body.length === 3) {
    body = body
      .split('')
      .map((ch) => ch + ch)
      .join('');
  }
  const r = Number.parseInt(body.slice(0, 2), 16);
  const g = Number.parseInt(body.slice(2, 4), 16);
  const b = Number.parseInt(body.slice(4, 6), 16);
  return (0.299 * r + 0.587 * g + 0.114 * b) / 255 > 0.6;
}

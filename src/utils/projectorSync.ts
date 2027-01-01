import type {
  BibleTranslation,
  ProjectionSettings,
  SermonSlide,
  SlideContentWidth,
} from '../types/bible';
import type {
  DualScreenMode,
  ProjectorBiblePayload,
  ProjectorMessage,
  ProjectorPayload,
  ProjectorSlidePayload,
  ProjectorState,
  ProjectorVideoPayload,
  ScreenBounds,
} from '../types/projector';
import { sanitizeIdleScreenConfig } from './idleScreen';
import { sanitizeProjectorQuizPayload } from './quizLogic';
import {
  clampBiblePaddingX,
  clampBibleRefScale,
  clampFontScale,
  sanitizeBackdropDisplayUrl,
  sanitizeHexColor,
} from './slideStyles';

export const PROJECTOR_CHANNEL_NAME = 'lhs_dual_screen_v1';
export const PROJECTOR_STORAGE_KEY = 'lhs_dual_screen_msg_v1';
export const PROJECTOR_QUERY_PARAM = 'projector';
export const PROJECTOR_WINDOW_NAME = 'lhs_projector_screen';
export const DUAL_SCREEN_MODE_KEY = 'lhs_dual_screen_mode_v2';

const VALID_MODES = new Set<DualScreenMode>(['auto', 'always', 'single']);

const VALID_TRANSLATIONS = new Set<BibleTranslation>(['vi', 'ede', 'bilingual']);
const VALID_VERSES_PER_SLIDE = new Set([0, 1, 2, 3]);

export function isProjectorWindow(search?: string): boolean {
  const qs =
    search !== undefined
      ? search
      : typeof window !== 'undefined'
        ? window.location.search
        : '';
  try {
    const params = new URLSearchParams(qs);
    return params.get(PROJECTOR_QUERY_PARAM) === '1';
  } catch {
    return false;
  }
}

export function buildProjectorUrl(
  href?: string,
  opts?: { autoFullscreen?: boolean }
): string {
  const base =
    href ?? (typeof window !== 'undefined' ? window.location.href : 'http://localhost:3000/');
  try {
    const url = new URL(base);
    url.searchParams.set(PROJECTOR_QUERY_PARAM, '1');
    if (opts?.autoFullscreen) {
      url.searchParams.set('autofullscreen', '1');
    } else {
      url.searchParams.delete('autofullscreen');
    }
    url.hash = '';
    return url.toString();
  } catch {
    return opts?.autoFullscreen
      ? `?${PROJECTOR_QUERY_PARAM}=1&autofullscreen=1`
      : `?${PROJECTOR_QUERY_PARAM}=1`;
  }
}

export function sanitizeSlideIndex(index: number, total: number): number {
  if (total <= 0 || !Number.isFinite(index)) return 0;
  return Math.min(total - 1, Math.max(0, Math.floor(index)));
}

export function stepProjectorIndex(
  current: number,
  total: number,
  direction: -1 | 1
): number {
  return sanitizeSlideIndex(current + direction, total);
}

function sanitizeSettings(raw: unknown): ProjectionSettings {
  const obj = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  const rawVerses = Number(obj.versesPerSlide);
  return {
    backdropId:
      typeof obj.backdropId === 'string' && obj.backdropId.trim()
        ? (obj.backdropId as ProjectionSettings['backdropId'])
        : 'dawn-mountain',
    scrimOpacity:
      typeof obj.scrimOpacity === 'number' && Number.isFinite(obj.scrimOpacity)
        ? Math.min(85, Math.max(0, Math.round(obj.scrimOpacity)))
        : 45,
    fontFamily: obj.fontFamily === 'sans' ? 'sans' : 'serif',
    fontScale: clampFontScale(typeof obj.fontScale === 'number' ? obj.fontScale : 1),
    textAlign:
      obj.textAlign === 'left'
        ? 'left'
        : obj.textAlign === 'right'
          ? 'right'
          : 'center',
    versesPerSlide: VALID_VERSES_PER_SLIDE.has(rawVerses)
      ? (rawVerses as 0 | 1 | 2 | 3)
      : 2,
    showVerseNumbers: obj.showVerseNumbers !== false,
    showTranslationCredit: obj.showTranslationCredit !== false,
    bibleTextColor:
      typeof obj.bibleTextColor === 'string'
        ? sanitizeHexColor(obj.bibleTextColor)
        : undefined,
    bibleRefColor:
      typeof obj.bibleRefColor === 'string'
        ? sanitizeHexColor(obj.bibleRefColor)
        : undefined,
    bibleRefScale:
      typeof obj.bibleRefScale === 'number'
        ? clampBibleRefScale(obj.bibleRefScale)
        : undefined,
    bibleContentWidth:
      obj.bibleContentWidth === 'full' ||
      obj.bibleContentWidth === 'wide' ||
      obj.bibleContentWidth === 'normal'
        ? (obj.bibleContentWidth as SlideContentWidth)
        : undefined,
    biblePaddingX:
      typeof obj.biblePaddingX === 'number'
        ? clampBiblePaddingX(obj.biblePaddingX)
        : undefined,
    idleScreen: sanitizeIdleScreenConfig(obj.idleScreen),
  };
}

function sanitizeSlide(raw: unknown, fallbackIndex: number): SermonSlide | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  const title = typeof obj.title === 'string' ? obj.title : '';
  const body = Array.isArray(obj.body)
    ? obj.body.filter((line): line is string => typeof line === 'string')
    : [];
  const references = Array.isArray(obj.references)
    ? obj.references.filter((r): r is string => typeof r === 'string')
    : [];

  let style: SermonSlide['style'];
  if (obj.style && typeof obj.style === 'object') {
    const rawStyle = obj.style as Record<string, unknown>;
    const cleanStyle: NonNullable<SermonSlide['style']> = { ...rawStyle };
    if (typeof rawStyle.backgroundUrl === 'string') {
      const safe = sanitizeBackdropDisplayUrl(rawStyle.backgroundUrl);
      if (safe) {
        cleanStyle.backgroundUrl = safe;
      } else {
        delete cleanStyle.backgroundUrl;
      }
    }
    style = cleanStyle;
  }

  return {
    index:
      typeof obj.index === 'number' && Number.isFinite(obj.index) && obj.index >= 1
        ? Math.floor(obj.index)
        : fallbackIndex,
    title,
    body,
    notes: typeof obj.notes === 'string' ? obj.notes : undefined,
    references,
    style,
  };
}

function sanitizePayload(raw: unknown): ProjectorPayload {
  if (!raw || typeof raw !== 'object') return { kind: 'idle' };
  const obj = raw as Record<string, unknown>;

  if (obj.kind === 'bible') {
    const verses = Array.isArray(obj.verses)
      ? obj.verses
          .filter(
            (v): v is { verse: number; text: string; secondaryText?: string } =>
              Boolean(
                v &&
                  typeof v === 'object' &&
                  typeof (v as { verse?: unknown }).verse === 'number' &&
                  typeof (v as { text?: unknown }).text === 'string'
              )
          )
          .map((v) => ({
            verse: Math.max(1, Math.floor(v.verse)),
            text: v.text,
            secondaryText:
              typeof v.secondaryText === 'string' ? v.secondaryText : undefined,
          }))
      : [];

    const payload: ProjectorBiblePayload = {
      kind: 'bible',
      canonicalLabel:
        typeof obj.canonicalLabel === 'string' ? obj.canonicalLabel : '',
      bookName: typeof obj.bookName === 'string' ? obj.bookName : '',
      edeBookName: typeof obj.edeBookName === 'string' ? obj.edeBookName : '',
      chapter:
        typeof obj.chapter === 'number' && Number.isFinite(obj.chapter)
          ? Math.max(1, Math.floor(obj.chapter))
          : 1,
      isWholeChapter: Boolean(obj.isWholeChapter),
      translationLabel:
        typeof obj.translationLabel === 'string' ? obj.translationLabel : '',
      titleOverride:
        typeof obj.titleOverride === 'string' && obj.titleOverride.trim()
          ? obj.titleOverride.slice(0, 180)
          : undefined,
      verses,
      slideIndex:
        typeof obj.slideIndex === 'number' && Number.isFinite(obj.slideIndex)
          ? Math.max(0, Math.floor(obj.slideIndex))
          : 0,
    };
    return payload.verses.length > 0 ? payload : { kind: 'idle' };
  }

  if (obj.kind === 'slide') {
    const rawSlides = Array.isArray(obj.slides) ? obj.slides : [];
    const slides = rawSlides
      .map((s, idx) => sanitizeSlide(s, idx + 1))
      .filter((s): s is SermonSlide => s !== null);
    if (slides.length === 0) return { kind: 'idle' };

    const payload: ProjectorSlidePayload = {
      kind: 'slide',
      sourceType: obj.sourceType === 'hymn' ? 'hymn' : 'sermon',
      deckId: typeof obj.deckId === 'string' ? obj.deckId : '',
      deckTitle: typeof obj.deckTitle === 'string' ? obj.deckTitle : '',
      totalSlides: slides.length,
      slideIndex: sanitizeSlideIndex(
        typeof obj.slideIndex === 'number' ? obj.slideIndex : 0,
        slides.length
      ),
      slides,
    };
    return payload;
  }

  if (obj.kind === 'video') {
    const videoId = typeof obj.videoId === 'string' ? obj.videoId.trim() : '';
    if (!videoId) return { kind: 'idle' };
    const currentTime =
      typeof obj.currentTime === 'number' && Number.isFinite(obj.currentTime)
        ? Math.max(0, obj.currentTime)
        : 0;
    const volume =
      typeof obj.volume === 'number' && Number.isFinite(obj.volume)
        ? Math.min(1, Math.max(0, obj.volume))
        : 1;
    const playbackSeq =
      typeof obj.playbackSeq === 'number' && Number.isFinite(obj.playbackSeq)
        ? Math.max(0, Math.floor(obj.playbackSeq))
        : 0;
    const payload: ProjectorVideoPayload = {
      kind: 'video',
      videoId,
      title:
        typeof obj.title === 'string' && obj.title.trim()
          ? obj.title.slice(0, 140)
          : 'Video',
      playing: Boolean(obj.playing),
      currentTime,
      playbackSeq,
      muted: Boolean(obj.muted),
      volume,
      loop: Boolean(obj.loop),
      fit: obj.fit === 'cover' ? 'cover' : 'contain',
      duration:
        typeof obj.duration === 'number' && Number.isFinite(obj.duration) && obj.duration >= 0
          ? obj.duration
          : undefined,
    };
    return payload;
  }

  if (obj.kind === 'quiz') {
    return sanitizeProjectorQuizPayload(obj) ?? { kind: 'idle' };
  }

  return { kind: 'idle' };
}

export function sanitizeProjectorState(raw: unknown): ProjectorState | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  if (obj.version !== 1) return null;

  const translation = VALID_TRANSLATIONS.has(obj.translation as BibleTranslation)
    ? (obj.translation as BibleTranslation)
    : 'vi';

  return {
    version: 1,
    updatedAt:
      typeof obj.updatedAt === 'number' && Number.isFinite(obj.updatedAt)
        ? obj.updatedAt
        : Date.now(),
    payload: sanitizePayload(obj.payload),
    settings: sanitizeSettings(obj.settings),
    translation,
    deckZoom: clampFontScale(typeof obj.deckZoom === 'number' ? obj.deckZoom : 1),
    blackout: Boolean(obj.blackout),
    whiteout: Boolean(obj.whiteout),
    hideText: Boolean(obj.hideText),
  };
}

export function sanitizeScreenBounds(raw: unknown): ScreenBounds | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  const left = Number(obj.left);
  const top = Number(obj.top);
  const width = Number(obj.width);
  const height = Number(obj.height);
  if (
    !Number.isFinite(left) ||
    !Number.isFinite(top) ||
    !Number.isFinite(width) ||
    !Number.isFinite(height) ||
    width <= 0 ||
    height <= 0
  ) {
    return null;
  }
  return {
    left: Math.round(left),
    top: Math.round(top),
    width: Math.round(width),
    height: Math.round(height),
    isPrimary: typeof obj.isPrimary === 'boolean' ? obj.isPrimary : undefined,
    isInternal: typeof obj.isInternal === 'boolean' ? obj.isInternal : undefined,
    label: typeof obj.label === 'string' ? obj.label : undefined,
  };
}

export function sanitizeProjectorMessage(raw: unknown): ProjectorMessage | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  const ts =
    typeof obj.ts === 'number' && Number.isFinite(obj.ts) ? obj.ts : Date.now();

  if (obj.type === 'STATE_UPDATE') {
    const state = sanitizeProjectorState(obj.state);
    return state ? { type: 'STATE_UPDATE', state, ts } : null;
  }
  if (obj.type === 'PROJECTOR_READY') {
    return { type: 'PROJECTOR_READY', ts };
  }
  if (obj.type === 'PROJECTOR_CLOSED') {
    return { type: 'PROJECTOR_CLOSED', ts };
  }
  if (obj.type === 'MOVE_TO_SCREEN') {
    const bounds = sanitizeScreenBounds(obj.bounds);
    if (!bounds) return null;
    return {
      type: 'MOVE_TO_SCREEN',
      bounds,
      ...(typeof obj.autoFullscreen === 'boolean'
        ? { autoFullscreen: obj.autoFullscreen }
        : {}),
      ts,
    };
  }
  if (obj.type === 'PING') {
    return { type: 'PING', ts };
  }
  if (obj.type === 'PONG') {
    return { type: 'PONG', ts };
  }
  return null;
}

export interface ProjectorTransport {
  send: (msg: ProjectorMessage) => void;
  dispose: () => void;
}

export function createProjectorTransport(
  onMessage: (msg: ProjectorMessage) => void
): ProjectorTransport {
  let channel: BroadcastChannel | null = null;
  if (typeof BroadcastChannel !== 'undefined') {
    try {
      channel = new BroadcastChannel(PROJECTOR_CHANNEL_NAME);
      channel.onmessage = (event: MessageEvent) => {
        const clean = sanitizeProjectorMessage(event.data);
        if (clean) onMessage(clean);
      };
    } catch {
      channel = null;
    }
  }

  const onStorage = (event: StorageEvent) => {
    if (event.key !== PROJECTOR_STORAGE_KEY || !event.newValue) return;
    try {
      const parsed = JSON.parse(event.newValue);
      const clean = sanitizeProjectorMessage(parsed);
      if (clean) onMessage(clean);
    } catch {
      // Ignore malformed storage payloads
    }
  };

  if (typeof window !== 'undefined') {
    window.addEventListener('storage', onStorage);
  }

  const send = (msg: ProjectorMessage) => {
    if (channel) {
      try {
        channel.postMessage(msg);
      } catch {
        // Fallback to localStorage below
      }
    }
    if (typeof window !== 'undefined') {
      try {
        window.localStorage.setItem(PROJECTOR_STORAGE_KEY, JSON.stringify(msg));
      } catch {
        // Ignore storage quota errors (e.g. very large decks)
      }
    }
  };

  const dispose = () => {
    if (channel) {
      try {
        channel.close();
      } catch {
        // Ignore close error
      }
      channel = null;
    }
    if (typeof window !== 'undefined') {
      window.removeEventListener('storage', onStorage);
    }
  };

  return { send, dispose };
}

export function getProjectorSummaryLabel(state: ProjectorState): string {
  const { payload, translation } = state;
  if (payload.kind === 'idle') return 'Màn chờ';
  if (payload.kind === 'video') {
    return `${payload.playing ? 'Đang phát' : 'Tạm dừng'} · ${payload.title}`;
  }
  if (payload.kind === 'quiz') {
    if (payload.mode === 'window-reveal') {
      return `Mở ô ${payload.openedTileNumbers.length}/${payload.tiles.length} · ${payload.title}`;
    }
    return `Câu ${payload.questionIndex + 1}/${Math.max(1, payload.questions.length)} · ${payload.title}`;
  }
  if (payload.kind === 'bible') {
    const customTitle = payload.titleOverride?.trim();
    if (customTitle) return customTitle;
    const label =
      translation === 'ede'
        ? `${payload.edeBookName} ${payload.chapter}`
        : payload.canonicalLabel || `${payload.bookName} ${payload.chapter}`;
    return label || 'Kinh Thánh';
  }
  const current = payload.slides[payload.slideIndex];
  const slideNum = current ? current.index : payload.slideIndex + 1;
  return `${payload.deckTitle || (payload.sourceType === 'hymn' ? 'Thánh ca' : 'Bài giảng')} · Trang ${slideNum}/${payload.slides.length}`;
}

export function getDefaultDualScreenMode(isElectron?: boolean): DualScreenMode {
  const desktop =
    isElectron !== undefined
      ? isElectron
      : typeof window !== 'undefined' && Boolean(window.lhsDesktop);
  return desktop ? 'auto' : 'always';
}

export function loadDualScreenMode(): DualScreenMode {
  const fallback = getDefaultDualScreenMode();
  if (typeof window === 'undefined') return fallback;
  try {
    const raw = window.localStorage.getItem(DUAL_SCREEN_MODE_KEY);
    return raw && VALID_MODES.has(raw as DualScreenMode)
      ? (raw as DualScreenMode)
      : fallback;
  } catch {
    return fallback;
  }
}

export function saveDualScreenMode(mode: DualScreenMode): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(DUAL_SCREEN_MODE_KEY, mode);
  } catch {
    // Ignore storage quota errors
  }
}

export function shouldRouteToSecondScreen(
  mode: DualScreenMode,
  isConnected: boolean,
  hasSecondaryDisplay: boolean
): boolean {
  if (isConnected) return true;
  if (mode === 'always') return true;
  if (mode === 'auto') return hasSecondaryDisplay;
  return false;
}

export function detectWebExtendedDisplay(): boolean {
  if (typeof window === 'undefined') return false;
  const extended = (window.screen as Screen & { isExtended?: boolean })?.isExtended;
  return extended === true;
}

export interface WindowScreenDetailsLike {
  currentScreen?: ScreenBounds & Screen;
  screens: Array<ScreenBounds & Screen>;
  addEventListener?: (type: string, listener: () => void) => void;
  removeEventListener?: (type: string, listener: () => void) => void;
}

function getScreenDetailsFn():
  | (() => Promise<WindowScreenDetailsLike>)
  | undefined {
  if (typeof window === 'undefined') return undefined;
  const fn = (
    window as Window & {
      getScreenDetails?: () => Promise<WindowScreenDetailsLike>;
    }
  ).getScreenDetails;
  return typeof fn === 'function' ? fn.bind(window) : undefined;
}

export function supportsWindowManagement(): boolean {
  return Boolean(getScreenDetailsFn());
}

export async function queryWindowManagementPermission(): Promise<
  PermissionState | 'unsupported'
> {
  if (!supportsWindowManagement()) return 'unsupported';
  if (typeof navigator === 'undefined' || !navigator.permissions?.query) {
    return 'prompt';
  }
  try {
    const status = await navigator.permissions.query({
      name: 'window-management' as PermissionName,
    });
    return status.state;
  } catch {
    return 'prompt';
  }
}

export async function requestScreenDetailsSafe(): Promise<WindowScreenDetailsLike | null> {
  const fn = getScreenDetailsFn();
  if (!fn) return null;
  try {
    return await fn();
  } catch {
    return null;
  }
}

function isSameScreenGeometry(a: ScreenBounds, b: ScreenBounds): boolean {
  return (
    Math.round(a.left) === Math.round(b.left) &&
    Math.round(a.top) === Math.round(b.top) &&
    Math.round(a.width) === Math.round(b.width) &&
    Math.round(a.height) === Math.round(b.height)
  );
}

export function selectSecondaryScreen<T extends ScreenBounds>(
  screens: T[],
  current?: ScreenBounds | null
): T | null {
  if (!Array.isArray(screens) || screens.length <= 1) return null;
  const candidates = current
    ? screens.filter((s) => s !== current && !isSameScreenGeometry(s, current))
    : screens.filter((s) => s.isPrimary === false);

  const pool = candidates.length > 0 ? candidates : screens.slice(1);
  return (
    pool.find((s) => s.isInternal === false) ??
    pool.find((s) => s.isPrimary === false) ??
    pool[0] ??
    null
  );
}

/**
 * Resolve which monitor the projector receiver window itself should fullscreen on.
 * Unlike selectSecondaryScreen() (which runs on Screen 1 and excludes Screen 1),
 * this helper MUST keep the projector on Monitor 2 when it is already there or when
 * Screen 1 explicitly targeted Monitor 2 bounds.
 */
export function resolveProjectorScreen<T extends ScreenBounds>(
  screens: T[],
  current?: T | null,
  preferredBounds?: ScreenBounds | null
): T | null {
  if (!Array.isArray(screens) || screens.length === 0) return null;
  if (screens.length === 1) return screens[0];

  if (preferredBounds) {
    const matched = screens.find((s) => isSameScreenGeometry(s, preferredBounds));
    if (matched) return matched;
  }

  // Already placed on a secondary/external screen — stay on it instead of jumping back to Monitor 1
  if (current && (current.isPrimary === false || current.isInternal === false)) {
    return current;
  }

  return (
    screens.find((s) => s.isInternal === false && s.isPrimary === false) ??
    screens.find((s) => s.isPrimary === false) ??
    screens.find((s) => s.isInternal === false) ??
    current ??
    screens[1] ??
    screens[0] ??
    null
  );
}

export function buildPopupFeaturesForScreen(bounds: ScreenBounds): string {
  const left = Math.round(bounds.left);
  const top = Math.round(bounds.top);
  const width = Math.max(640, Math.round(bounds.width));
  const height = Math.max(400, Math.round(bounds.height));
  return `popup=yes,fullscreen=yes,left=${left},top=${top},width=${width},height=${height},menubar=no,toolbar=no,location=no,status=no,scrollbars=no`;
}

export function openProjectorTabSafe(): void {
  if (typeof document === 'undefined') return;
  const anchor = document.createElement('a');
  anchor.href = buildProjectorUrl(undefined, { autoFullscreen: true });
  anchor.target = PROJECTOR_WINDOW_NAME;
  anchor.rel = 'opener';
  anchor.style.display = 'none';
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
}

/**
 * Move/resize a same-origin projector popup onto the secondary monitor (twice to
 * avoid Windows mixed-DPI coordinate clamping) and request fullscreen directly
 * using the caller's active user gesture when possible.
 */
export async function tryFullscreenPopupWindow(
  win: Window | null,
  bounds: ScreenBounds | null,
  targetScreen?: Screen | null
): Promise<boolean> {
  if (!win || win.closed) return false;
  if (bounds) {
    const left = Math.round(bounds.left);
    const top = Math.round(bounds.top);
    const width = Math.max(640, Math.round(bounds.width));
    const height = Math.max(400, Math.round(bounds.height));
    try {
      win.moveTo(left, top);
      win.resizeTo(width, height);
      win.moveTo(left, top);
      win.resizeTo(width, height);
    } catch {
      // Ignore if browser forbids moveTo/resizeTo on this window
    }
  }
  try {
    const doc = win.document;
    if (!doc || doc.fullscreenElement) return Boolean(doc?.fullscreenElement);
    const el = doc.documentElement as HTMLElement & {
      requestFullscreen?: (options?: {
        navigationUI?: FullscreenNavigationUI;
        screen?: Screen;
      }) => Promise<void>;
    };
    if (typeof el?.requestFullscreen !== 'function') return false;
    if (targetScreen) {
      await el.requestFullscreen({ screen: targetScreen });
      return true;
    }
    await el.requestFullscreen();
    return true;
  } catch {
    // Only fall back to unscoped fullscreen if no specific secondary screen was requested,
    // preventing Chromium from fullscreening onto Monitor 1 unexpectedly.
    if (!targetScreen) {
      try {
        const el = win.document?.documentElement;
        if (el && typeof el.requestFullscreen === 'function') {
          await el.requestFullscreen();
          return true;
        }
      } catch {
        // Browser requires user gesture inside the popup document itself
      }
    }
    return false;
  }
}

/**
 * When a secondary Extend monitor's exact screen coordinates are known (from the
 * W3C Window Management API in Chrome/Edge), open the projector directly onto that
 * monitor as a positioned fullscreen-ready popup window. Falls back seamlessly to
 * a named tab when blocked, inside a sandboxed iframe, or when coordinates are unavailable.
 */
export function openProjectorOnScreen(
  bounds: ScreenBounds | null
): { mode: 'popup' | 'tab'; win: Window | null } {
  if (typeof window !== 'undefined' && bounds) {
    try {
      const openPopup = window['open'];
      if (typeof openPopup === 'function') {
        const win = openPopup.call(
          window,
          buildProjectorUrl(undefined, { autoFullscreen: true }),
          PROJECTOR_WINDOW_NAME,
          buildPopupFeaturesForScreen(bounds)
        );
        if (win) {
          const left = Math.round(bounds.left);
          const top = Math.round(bounds.top);
          const width = Math.max(640, Math.round(bounds.width));
          const height = Math.max(400, Math.round(bounds.height));
          try {
            win.moveTo(left, top);
            win.resizeTo(width, height);
            win.moveTo(left, top);
            win.resizeTo(width, height);
          } catch {
            // Browser may clamp or ignore moveTo on already-placed popups
          }
          return { mode: 'popup', win };
        }
      }
    } catch {
      // Fallback to safe anchor tab below
    }
  }
  openProjectorTabSafe();
  return { mode: 'tab', win: null };
}

export async function requestFullscreenOnScreen(
  targetScreen?: Screen | null
): Promise<boolean> {
  if (typeof document === 'undefined') return false;
  const el = document.documentElement;
  try {
    if (targetScreen) {
      await (
        el as HTMLElement & {
          requestFullscreen: (options?: {
            navigationUI?: FullscreenNavigationUI;
            screen?: Screen;
          }) => Promise<void>;
        }
      ).requestFullscreen({ screen: targetScreen });
      return true;
    }
    await el.requestFullscreen();
    return true;
  } catch {
    try {
      await el.requestFullscreen();
      return true;
    } catch {
      return false;
    }
  }
}

export function readFreshStoredProjectorState(
  maxAgeMs = 15000,
  now = Date.now()
): ProjectorState | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(PROJECTOR_STORAGE_KEY);
    if (!raw) return null;
    const msg = sanitizeProjectorMessage(JSON.parse(raw));
    if (!msg || msg.type !== 'STATE_UPDATE') return null;
    if (msg.state.payload.kind === 'idle') return null;
    if (Math.abs(now - msg.ts) > maxAgeMs) return null;
    return msg.state;
  } catch {
    return null;
  }
}

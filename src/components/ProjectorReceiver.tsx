import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Maximize2, Minimize2, Volume2, X } from 'lucide-react';
import { BACKDROP_OPTIONS } from '../data/backdrops';
import { useCustomBackdrops } from '../context/CustomBackdropContext';
import { useVideoObjectUrl } from '../hooks/useVideoObjectUrl';
import type { SermonSlide } from '../types/bible';
import type { ProjectorState, ScreenBounds } from '../types/projector';
import { chunkVersesIntoSlides } from '../utils/bibleParser';
import { IdleScreenCanvas } from './IdleScreenCanvas';
import { QuizStageView } from './QuizStageView';
import { SlideLayoutCanvas } from './SlideLayoutCanvas';
import { useSlideMediaUrls } from '../utils/mediaStore';
import {
  createProjectorTransport,
  queryWindowManagementPermission,
  readFreshStoredProjectorState,
  requestFullscreenOnScreen,
  requestScreenDetailsSafe,
  resolveProjectorScreen,
  sanitizeProjectorState,
  type ProjectorTransport,
  type WindowScreenDetailsLike,
} from '../utils/projectorSync';
import {
  DEFAULT_SCRIM_PERCENT,
  computeBibleRefFontSize,
  isLightHexColor,
  resolveBiblePaddingPercent,
  resolveBibleWidthClass,
  resolveContentWidthClass,
  resolveObjectFitClass,
  resolveSlideFontStack,
  resolveTextShadowCss,
  resolveVerticalAlignClass,
  sanitizeBackdropDisplayUrl,
  sanitizeGradientCss,
  sanitizeHexColor,
} from '../utils/slideStyles';
import { loadBibleTranslation, loadProjectionSettings } from '../utils/storage';
import { RichSlideText } from './RichSlideText';
import { SelectionCopyBar } from './SelectionCopyBar';

function buildInitialIdleState(): ProjectorState {
  const fresh = readFreshStoredProjectorState(15000);
  if (fresh) return fresh;
  return {
    version: 1,
    updatedAt: Date.now(),
    payload: { kind: 'idle' },
    settings: loadProjectionSettings(),
    translation: loadBibleTranslation(),
    deckZoom: 1,
    blackout: false,
    whiteout: false,
    hideText: false,
  };
}

export function ProjectorReceiver() {
  const { resolveBackdrop, customMediaUrls } = useCustomBackdrops();
  const [state, setState] = useState<ProjectorState>(() => buildInitialIdleState());
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [needsFsGesture, setNeedsFsGesture] = useState(() => {
    if (typeof window === 'undefined' || window.lhsDesktop) return false;
    try {
      return new URLSearchParams(window.location.search).get('autofullscreen') === '1';
    } catch {
      return false;
    }
  });
  const [chromeVisible, setChromeVisible] = useState(true);
  const transportRef = useRef<ProjectorTransport | null>(null);
  const idleTimerRef = useRef<number | null>(null);
  const screenDetailsRef = useRef<WindowScreenDetailsLike | null>(null);
  const preferredBoundsRef = useRef<ScreenBounds | null>(null);
  const secondaryScreenRef = useRef<(Screen & { left: number; top: number; width: number; height: number }) | null>(null);

  const pickTargetScreen = useCallback(() => {
    const details = screenDetailsRef.current;
    if (!details) return secondaryScreenRef.current;
    const chosen = resolveProjectorScreen(
      details.screens,
      details.currentScreen,
      preferredBoundsRef.current
    );
    secondaryScreenRef.current = chosen;
    return chosen;
  }, []);

  // Sync window title so operators can recognize Screen 2 in Alt+Tab / taskbar
  useEffect(() => {
    document.title = 'Lời Hằng Sống — Màn Chiếu Rời';
  }, []);

  // Auto-cache target Extend screen if Window Management permission is granted
  useEffect(() => {
    if (window.lhsDesktop) return;
    let active = true;
    let details: WindowScreenDetailsLike | null = null;
    const syncSecondary = () => {
      if (!details) return;
      screenDetailsRef.current = details;
      secondaryScreenRef.current = resolveProjectorScreen(
        details.screens,
        details.currentScreen,
        preferredBoundsRef.current
      );
    };
    void queryWindowManagementPermission().then(async (perm) => {
      if (!active || perm !== 'granted') return;
      const fetched = await requestScreenDetailsSafe();
      if (!active || !fetched) return;
      details = fetched;
      syncSecondary();
      fetched.addEventListener?.('screenschange', syncSecondary);
      // Try auto-expanding to Monitor 2 fullscreen immediately if launched with autofullscreen=1
      try {
        const wantsFs =
          new URLSearchParams(window.location.search).get('autofullscreen') === '1';
        if (wantsFs && !document.fullscreenElement) {
          const ok = await requestFullscreenOnScreen(pickTargetScreen());
          if (active) setNeedsFsGesture(!ok);
        }
      } catch {
        if (active) setNeedsFsGesture(true);
      }
    });
    return () => {
      active = false;
      details?.removeEventListener?.('screenschange', syncSecondary);
    };
  }, [pickTargetScreen]);

  // Connect to Screen 1 controller via BroadcastChannel + storage fallback
  useEffect(() => {
    const transport = createProjectorTransport((msg) => {
      if (msg.type === 'STATE_UPDATE') {
        const clean = sanitizeProjectorState(msg.state);
        if (clean) setState(clean);
      } else if (msg.type === 'MOVE_TO_SCREEN') {
        preferredBoundsRef.current = msg.bounds;
        const left = Math.round(msg.bounds.left);
        const top = Math.round(msg.bounds.top);
        const width = Math.max(640, Math.round(msg.bounds.width));
        const height = Math.max(400, Math.round(msg.bounds.height));
        try {
          window.moveTo(left, top);
          window.resizeTo(width, height);
          window.moveTo(left, top);
          window.resizeTo(width, height);
        } catch {
          // Browsers only allow moveTo on popup windows, not normal tabs
        }
        const target = pickTargetScreen();
        if (msg.autoFullscreen && !window.lhsDesktop && !document.fullscreenElement) {
          void requestFullscreenOnScreen(target).then((ok) => {
            setNeedsFsGesture(!ok);
          });
        }
      } else if (msg.type === 'PING') {
        transport.send({ type: 'PONG', ts: Date.now() });
      }
    });
    transportRef.current = transport;
    transport.send({ type: 'PROJECTOR_READY', ts: Date.now() });

    const onBeforeUnload = () => {
      transport.send({ type: 'PROJECTOR_CLOSED', ts: Date.now() });
    };
    window.addEventListener('beforeunload', onBeforeUnload);

    return () => {
      window.removeEventListener('beforeunload', onBeforeUnload);
      transport.send({ type: 'PROJECTOR_CLOSED', ts: Date.now() });
      transport.dispose();
      transportRef.current = null;
    };
  }, [pickTargetScreen]);

  const bumpChrome = useCallback(() => {
    setChromeVisible(true);
    if (idleTimerRef.current) window.clearTimeout(idleTimerRef.current);
    idleTimerRef.current = window.setTimeout(() => {
      setChromeVisible(false);
    }, 2600);
  }, []);

  useEffect(() => {
    bumpChrome();
    return () => {
      if (idleTimerRef.current) window.clearTimeout(idleTimerRef.current);
    };
  }, [bumpChrome]);

  const toggleFullscreen = useCallback(async () => {
    try {
      if (!document.fullscreenElement) {
        if (!window.lhsDesktop) {
          if (!screenDetailsRef.current) {
            const perm = await queryWindowManagementPermission();
            if (perm === 'granted') {
              const details = await requestScreenDetailsSafe();
              if (details) {
                screenDetailsRef.current = details;
              }
            }
          }
          const target = pickTargetScreen();
          const ok = await requestFullscreenOnScreen(target);
          if (ok) setNeedsFsGesture(false);
        } else {
          const ok = await requestFullscreenOnScreen(null);
          if (ok) setNeedsFsGesture(false);
        }
      } else {
        await document.exitFullscreen();
      }
    } catch {
      // Ignore fullscreen denial inside restricted sandboxes
    }
  }, [pickTargetScreen]);

  useEffect(() => {
    const onFsChange = () => {
      const fs = Boolean(document.fullscreenElement);
      setIsFullscreen(fs);
      if (fs) setNeedsFsGesture(false);
    };
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  // Keyboard shortcuts directly on Screen 2 (fullscreen / close)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key.toLowerCase() === 'f') {
        void toggleFullscreen();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [toggleFullscreen]);

  const handleCloseWindow = useCallback(() => {
    transportRef.current?.send({ type: 'PROJECTOR_CLOSED', ts: Date.now() });
    if (window.lhsDesktop) {
      void window.lhsDesktop.closeProjectorWindow();
      return;
    }
    window.close();
  }, []);

  const { payload, settings, translation, deckZoom, blackout, whiteout, hideText } =
    state;
  const globalBackdrop = resolveBackdrop(settings.backdropId);

  // Synced video playback on Screen 2
  const activeVideoPayload = payload.kind === 'video' ? payload : null;
  const { url: videoUrl, error: videoError } = useVideoObjectUrl(
    activeVideoPayload?.videoId ?? null
  );
  const videoElRef = useRef<HTMLVideoElement | null>(null);
  const lastPlaybackSeqRef = useRef<number>(-1);
  const [videoNeedsGesture, setVideoNeedsGesture] = useState(false);

  useEffect(() => {
    const el = videoElRef.current;
    if (!el || !activeVideoPayload || !videoUrl) return;

    el.muted = activeVideoPayload.muted;
    el.volume = Math.min(1, Math.max(0, activeVideoPayload.volume));
    el.loop = activeVideoPayload.loop;

    const seqChanged = lastPlaybackSeqRef.current !== activeVideoPayload.playbackSeq;
    const drift = Math.abs(el.currentTime - activeVideoPayload.currentTime);
    if (seqChanged || drift > 1.3) {
      try {
        el.currentTime = activeVideoPayload.currentTime;
      } catch {
        // Metadata not yet ready; will re-attempt on loadedmetadata
      }
      lastPlaybackSeqRef.current = activeVideoPayload.playbackSeq;
    }

    if (activeVideoPayload.playing && !blackout && !whiteout) {
      const p = el.play();
      if (p && typeof p.catch === 'function') {
        p.then(() => setVideoNeedsGesture(false)).catch(() => {
          setVideoNeedsGesture(true);
        });
      }
    } else {
      el.pause();
    }
  }, [activeVideoPayload, videoUrl, blackout, whiteout]);

  const deckSlides: SermonSlide[] = useMemo(
    () => (payload.kind === 'slide' ? payload.slides : []),
    [payload]
  );
  const rawMediaUrls = useSlideMediaUrls(deckSlides, []);
  const mediaUrls = useMemo(
    () => ({ ...customMediaUrls, ...rawMediaUrls }),
    [customMediaUrls, rawMediaUrls]
  );

  // Active slide rendering state
  const activeSlide =
    payload.kind === 'slide' ? payload.slides[payload.slideIndex] ?? null : null;
  const activeStyle = activeSlide?.style;

  const safePresetBgUrl = sanitizeBackdropDisplayUrl(activeStyle?.backgroundUrl);
  const presetBgMeta = safePresetBgUrl
    ? BACKDROP_OPTIONS.find((opt) => opt.imageUrl === safePresetBgUrl)
    : undefined;
  const slideBgUrl =
    payload.kind === 'slide'
      ? (activeStyle?.backgroundMediaId
          ? mediaUrls[activeStyle.backgroundMediaId]
          : undefined) ?? safePresetBgUrl
      : undefined;
  const safeGradient =
    payload.kind === 'slide' ? sanitizeGradientCss(activeStyle?.backgroundGradient) : undefined;
  const safeBgColor =
    payload.kind === 'slide' ? sanitizeHexColor(activeStyle?.backgroundColor) : undefined;
  const hasCustomSlideBg = Boolean(slideBgUrl || safeGradient || safeBgColor);

  const isLight =
    payload.kind === 'slide'
      ? slideBgUrl
        ? Boolean(presetBgMeta?.isLight)
        : safeBgColor && !safeGradient
          ? isLightHexColor(safeBgColor)
          : safeGradient
            ? false
            : globalBackdrop.isLight
      : globalBackdrop.isLight;

  // Bible chunked view
  const bibleSlides = useMemo(() => {
    if (payload.kind !== 'bible') return [];
    const versesWithChapter = payload.verses.map((v) => ({
      chapter: payload.chapter,
      verse: v.verse,
      text: v.text,
      secondaryText: v.secondaryText,
    }));
    return chunkVersesIntoSlides(versesWithChapter, settings.versesPerSlide);
  }, [payload, settings.versesPerSlide]);

  const currentBibleChunk =
    payload.kind === 'bible'
      ? bibleSlides[Math.min(Math.max(0, payload.slideIndex), Math.max(0, bibleSlides.length - 1))] ??
        []
      : [];

  const bibleSlideLabel = useMemo(() => {
    if (payload.kind !== 'bible') return '';
    let suffix = '';
    if (currentBibleChunk.length > 0) {
      const first = currentBibleChunk[0].verse;
      const last = currentBibleChunk[currentBibleChunk.length - 1].verse;
      suffix = first === last ? `:${first}` : `:${first}-${last}`;
    }
    if (translation === 'ede') return `${payload.edeBookName} ${payload.chapter}${suffix}`;
    if (translation === 'bilingual') {
      return `${payload.bookName} ${payload.chapter}${suffix} · ${payload.edeBookName} ${payload.chapter}${suffix}`;
    }
    return `${payload.bookName} ${payload.chapter}${suffix}`;
  }, [payload, currentBibleChunk, translation]);

  const bibleTotalChars = currentBibleChunk.reduce(
    (sum, v) =>
      sum +
      v.text.length +
      (translation === 'bilingual' ? (v.secondaryText?.length ?? 0) : 0),
    0
  );
  const bibleBaseRem =
    bibleTotalChars < 95
      ? 3.15
      : bibleTotalChars < 175
        ? 2.65
        : bibleTotalChars < 280
          ? 2.2
          : bibleTotalChars < 430
            ? 1.85
            : bibleTotalChars < 640
              ? 1.55
              : 1.35;
  const bibleFontSize = `clamp(1.1rem, ${(bibleBaseRem * settings.fontScale * 0.92).toFixed(2)}vw + 0.55rem, ${(bibleBaseRem * settings.fontScale).toFixed(2)}rem)`;
  const bibleRefFontSize = computeBibleRefFontSize(
    settings.fontScale,
    settings.bibleRefScale
  );

  const isLightTheme = isLight && !blackout;
  const textColor = isLightTheme ? 'text-[#18191D]' : 'text-[#F6F3EC]';
  const secondaryTextColor = isLightTheme ? 'text-[#3F434B]' : 'text-[#E7E2D4]/90';
  const refColor = isLightTheme ? 'text-[#846114]' : 'text-[#E3C170]';
  const refShadow = isLightTheme ? '' : 'drop-shadow-[0_2px_12px_rgba(0,0,0,0.48)]';
  const creditColor = isLightTheme ? 'text-[#5A5E66]' : 'text-[#C6C9D0]/85';
  const customBibleTextColor = sanitizeHexColor(settings.bibleTextColor);
  const customBibleRefColor = sanitizeHexColor(settings.bibleRefColor);
  const bibleAlignClass =
    settings.textAlign === 'left'
      ? 'text-left'
      : settings.textAlign === 'right'
        ? 'text-right'
        : 'text-center';
  const bibleJustifyClass =
    settings.textAlign === 'left'
      ? 'justify-start'
      : settings.textAlign === 'right'
        ? 'justify-end'
        : 'justify-center';
  const displayedBibleTitle =
    payload.kind === 'bible'
      ? payload.titleOverride?.trim() || bibleSlideLabel
      : '';
  const bibleWidthClass = resolveBibleWidthClass(settings.bibleContentWidth);
  const biblePaddingX = resolveBiblePaddingPercent(
    settings.bibleContentWidth,
    settings.biblePaddingX
  );
  const bibleIsFull = settings.bibleContentWidth === 'full';

  // Slide typography calculations
  const isTitleSlide =
    payload.kind === 'slide' &&
    payload.slideIndex === 0 &&
    (activeSlide?.body.length ?? 0) <= 2;
  const resolvedAlign =
    activeStyle?.textAlign ?? (isTitleSlide ? 'center' : 'left');
  const alignClass =
    resolvedAlign === 'center'
      ? 'text-center'
      : resolvedAlign === 'right'
        ? 'text-right'
        : resolvedAlign === 'justify'
          ? 'text-justify'
          : 'text-left';
  const widthClass = resolveContentWidthClass(activeStyle?.contentWidth ?? 'wide');
  const verticalAlignClass = resolveVerticalAlignClass(activeStyle?.verticalAlign);
  const bgFitClass = resolveObjectFitClass(activeStyle?.backgroundFit);
  const paddingX = activeStyle?.paddingX ?? 5;
  const paddingY = activeStyle?.paddingY ?? 6;
  const lineHeight = activeStyle?.lineHeight ?? 1.45;
  const letterSpacing = activeStyle?.letterSpacingPx ?? 0;
  const textShadowCss = resolveTextShadowCss(
    activeStyle?.textShadow ?? (isLight ? 'none' : 'soft'),
    isLight
  );
  const scrimAlpha =
    (activeStyle?.backgroundScrim ?? DEFAULT_SCRIM_PERCENT) / 100;
  const useExactSlideLayout = Boolean(
    payload.kind === 'slide' &&
      activeSlide?.layout &&
      (activeStyle?.layoutMode ?? 'exact') === 'exact'
  );

  return (
    <div
      data-testid="projector-receiver"
      onMouseMove={bumpChrome}
      onClick={() => {
        bumpChrome();
        if (needsFsGesture && !isFullscreen && !window.lhsDesktop) {
          void toggleFullscreen();
        }
      }}
      onDoubleClick={() => void toggleFullscreen()}
      style={{
        backgroundColor: hasCustomSlideBg ? safeBgColor : undefined,
        backgroundImage: !slideBgUrl && safeGradient ? safeGradient : undefined,
      }}
      className={`fixed inset-0 flex flex-col justify-center overflow-hidden ${
        !hasCustomSlideBg ? globalBackdrop.bgClass : ''
      }`}
    >
      {/* Background photograph for custom slide */}
      {slideBgUrl && (
        <>
          <img
            src={slideBgUrl}
            alt=""
            aria-hidden="true"
            referrerPolicy="no-referrer"
            className={`absolute inset-0 w-full h-full pointer-events-none ${bgFitClass}`}
          />
          {scrimAlpha > 0 && (
            <div
              aria-hidden="true"
              className="absolute inset-0 pointer-events-none"
              style={{
                background: `rgba(8,10,14,${Math.min(0.85, Math.max(0, scrimAlpha))})`,
              }}
            />
          )}
        </>
      )}

      {/* Global backdrop photograph */}
      {!hasCustomSlideBg && globalBackdrop.imageUrl && (
        <>
          <img
            src={globalBackdrop.imageUrl}
            alt=""
            aria-hidden="true"
            referrerPolicy="no-referrer"
            className="absolute inset-0 w-full h-full object-cover object-center pointer-events-none"
          />
          {!globalBackdrop.isLight && settings.scrimOpacity > 0 && (
            <div
              aria-hidden="true"
              className="absolute inset-0 pointer-events-none"
              style={{
                background: `linear-gradient(180deg, rgba(8,10,14,${Math.min(0.94, settings.scrimOpacity / 100 + 0.14)}) 0%, rgba(8,10,14,${Math.min(0.92, settings.scrimOpacity / 100 + 0.06)}) 50%, rgba(8,10,14,${Math.min(0.96, settings.scrimOpacity / 100 + 0.2)}) 100%)`,
              }}
            />
          )}
        </>
      )}

      {/* Blackout / Whiteout */}
      {blackout && (
        <div
          aria-label="Màn đen"
          className="absolute inset-0 z-30 bg-black animate-backdrop-fade"
        />
      )}
      {whiteout && (
        <div
          aria-label="Màn trắng"
          className="absolute inset-0 z-30 bg-[#FCFBF7] animate-backdrop-fade"
        />
      )}

      {/* Hover-only minimal corner controls (never distracts congregation) */}
      <div
        className={`fixed top-4 right-4 z-40 flex items-center gap-1.5 select-none transition-opacity duration-200 ${
          chromeVisible ? 'opacity-100' : 'opacity-0 pointer-events-none'
        }`}
      >
        <button
          type="button"
          onClick={() => void toggleFullscreen()}
          title="Toàn màn hình (F / F11)"
          aria-label={isFullscreen ? 'Thoát toàn màn hình' : 'Bật toàn màn hình'}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg bg-black/55 border border-white/15 text-[#F4F1EA] hover:bg-black/75 backdrop-blur-md cursor-pointer"
        >
          {isFullscreen ? (
            <Minimize2 className="w-3.5 h-3.5" aria-hidden="true" />
          ) : (
            <Maximize2 className="w-3.5 h-3.5" aria-hidden="true" />
          )}
          <span>{isFullscreen ? 'Thu nhỏ' : 'Toàn màn hình'}</span>
        </button>
        <button
          type="button"
          onClick={handleCloseWindow}
          title="Đóng màn chiếu rời"
          aria-label="Đóng màn chiếu rời"
          className="p-1.5 rounded-lg bg-black/55 border border-white/15 text-[#F4F1EA] hover:bg-rose-600/80 backdrop-blur-md cursor-pointer"
        >
          <X className="w-3.5 h-3.5" aria-hidden="true" />
        </button>
      </div>

      {/* One-click auto-fullscreen fallback if browser requires interaction inside Screen 2 */}
      {needsFsGesture && !isFullscreen && !window.lhsDesktop && (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            void toggleFullscreen();
          }}
          className="fixed bottom-6 left-1/2 -translate-x-1/2 z-40 inline-flex items-center gap-2 px-4 py-2 text-xs sm:text-sm font-medium rounded-full bg-[#1D1D1F]/88 text-[#F5F5F7] border border-white/[0.16] shadow-2xl backdrop-blur-2xl hover:bg-[#0A84FF] hover:border-[#0A84FF] transition-colors cursor-pointer whitespace-nowrap select-none"
        >
          <Maximize2 className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>Bấm 1 lần để mở toàn màn hình trên màn 2 (hoặc nhấn F)</span>
        </button>
      )}

      {/* Main Content Stage */}
      <main
        style={
          payload.kind === 'slide' && !useExactSlideLayout
            ? {
                paddingLeft: `${paddingX}%`,
                paddingRight: `${paddingX}%`,
                paddingTop: `${paddingY}%`,
                paddingBottom: `${paddingY}%`,
              }
            : payload.kind === 'bible'
              ? {
                  paddingLeft: `${biblePaddingX}%`,
                  paddingRight: `${biblePaddingX}%`,
                }
              : undefined
        }
        className={`relative z-10 flex-1 flex justify-center overflow-y-auto overflow-x-auto transition-opacity duration-200 ${
          hideText || blackout || whiteout ? 'opacity-0' : 'opacity-100'
        } ${
          payload.kind === 'slide'
            ? useExactSlideLayout
              ? 'items-stretch p-0 bg-black'
              : deckZoom > 1.25
                ? 'items-start'
                : verticalAlignClass
            : payload.kind === 'idle' || payload.kind === 'video' || payload.kind === 'quiz'
              ? 'items-stretch p-0'
              : bibleIsFull
                ? 'items-center py-3 sm:py-5'
                : 'items-center py-8'
        }`}
      >
        {payload.kind === 'quiz' && <QuizStageView payload={payload} />}

        {payload.kind === 'video' && (
          <div className="relative w-full h-full bg-black flex items-center justify-center overflow-hidden">
            {videoError ? (
              <p className="text-sm text-[#F4F1EA]/85 px-6 text-center">{videoError}</p>
            ) : videoUrl ? (
              <video
                ref={videoElRef}
                src={videoUrl}
                playsInline
                muted={payload.muted}
                loop={payload.loop}
                onLoadedMetadata={(e) => {
                  const v = e.currentTarget;
                  if (payload.currentTime > 0) {
                    try {
                      v.currentTime = payload.currentTime;
                    } catch {
                      // Ignore seek error before ready
                    }
                  }
                  v.muted = payload.muted;
                  v.volume = Math.min(1, Math.max(0, payload.volume));
                  if (payload.playing && !blackout && !whiteout) {
                    void v.play().catch(() => setVideoNeedsGesture(true));
                  }
                }}
                className={`w-full h-full ${
                  payload.fit === 'cover' ? 'object-cover' : 'object-contain'
                }`}
              />
            ) : (
              <p className="text-sm text-[#F4F1EA]/70">Đang tải video...</p>
            )}
            {videoNeedsGesture && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  const v = videoElRef.current;
                  if (!v) return;
                  v.muted = false;
                  void v.play().then(() => setVideoNeedsGesture(false)).catch(() => {
                    v.muted = true;
                    void v.play().then(() => setVideoNeedsGesture(false));
                  });
                }}
                className="fixed bottom-16 left-1/2 -translate-x-1/2 z-40 inline-flex items-center gap-2 px-4 py-2 text-xs sm:text-sm font-medium rounded-full bg-[#1D1D1F]/90 text-white border border-white/20 shadow-2xl cursor-pointer"
              >
                <Volume2 className="w-4 h-4" aria-hidden="true" />
                <span>Bấm 1 lần để phát video có âm thanh trên màn 2</span>
              </button>
            )}
          </div>
        )}

        {payload.kind === 'idle' && (
          <IdleScreenCanvas
            config={settings.idleScreen}
            backdrop={
              settings.idleScreen?.backdropId
                ? resolveBackdrop(settings.idleScreen.backdropId)
                : globalBackdrop
            }
            globalScrimOpacity={settings.scrimOpacity}
          />
        )}

        {payload.kind === 'bible' && (
          <div
            key={`${payload.canonicalLabel}-${payload.slideIndex}`}
            className={`w-full ${bibleWidthClass} mx-auto my-auto animate-projection-in space-y-6 md:space-y-8 ${bibleAlignClass}`}
          >
            <div
              data-copyable="true"
              style={{
                fontSize: bibleFontSize,
                lineHeight: bibleIsFull ? 1.38 : 1.48,
                color: customBibleTextColor,
              }}
              className={`${settings.fontFamily === 'serif' ? 'font-serif' : 'font-sans'} font-normal tracking-[-0.005em] ${!customBibleTextColor ? textColor : ''} drop-shadow-[0_2px_18px_rgba(0,0,0,0.45)] space-y-4 select-text cursor-text`}
            >
              {currentBibleChunk.map((v) => (
                <div key={v.verse} className="space-y-2">
                  <p className={bibleIsFull ? '' : 'text-balance'}>
                    {settings.showVerseNumbers && (
                      <sup
                        style={{ color: customBibleRefColor }}
                        className={`mr-2 text-[0.5em] font-mono font-medium tabular-nums align-super ${!customBibleRefColor ? refColor : ''}`}
                      >
                        {v.verse}
                      </sup>
                    )}
                    <span>{v.text}</span>
                  </p>
                  {translation === 'bilingual' && v.secondaryText && (
                    <p
                      style={{ color: customBibleTextColor ? customBibleTextColor : undefined }}
                      className={`${bibleIsFull ? '' : 'text-balance'} text-[0.86em] italic leading-[1.42] ${customBibleTextColor ? 'opacity-90' : secondaryTextColor}`}
                    >
                      {settings.showVerseNumbers && (
                        <sup
                          style={{ color: customBibleRefColor }}
                          className={`mr-1.5 not-italic text-[0.52em] font-mono font-medium tabular-nums align-super ${!customBibleRefColor ? refColor : ''} opacity-80`}
                        >
                          {v.verse}
                        </sup>
                      )}
                      <span>{v.secondaryText}</span>
                    </p>
                  )}
                </div>
              ))}
            </div>

            <div
              data-copyable="true"
              className={`flex flex-wrap items-center gap-x-4 gap-y-1.5 pt-1 select-text cursor-text ${bibleJustifyClass}`}
            >
              <span
                data-testid="bible-reference-title"
                style={{ fontSize: bibleRefFontSize, color: customBibleRefColor }}
                className={`font-serif font-bold leading-tight tracking-tight ${!customBibleRefColor ? refColor : ''} ${refShadow}`}
              >
                {displayedBibleTitle}
              </span>
              {settings.showTranslationCredit && payload.translationLabel && (
                <>
                  <span aria-hidden="true" className={`text-lg ${creditColor}`}>
                    ·
                  </span>
                  <span className={`text-base md:text-lg font-medium ${creditColor}`}>
                    {payload.translationLabel}
                  </span>
                </>
              )}
            </div>
          </div>
        )}

        {payload.kind === 'slide' && activeSlide && useExactSlideLayout && activeSlide.layout && (
          <div
            key={`${payload.deckId}-${payload.slideIndex}-exact`}
            className="w-full h-full flex items-center justify-center bg-black"
            style={
              deckZoom !== 1
                ? { transform: `scale(${deckZoom})`, transformOrigin: 'center center' }
                : undefined
            }
          >
            <SlideLayoutCanvas
              layout={activeSlide.layout}
              mediaUrls={mediaUrls}
              interactiveRefs={false}
            />
          </div>
        )}

        {payload.kind === 'slide' && activeSlide && !useExactSlideLayout && (
          <div
            key={`${payload.deckId}-${payload.slideIndex}`}
            style={{
              fontFamily: resolveSlideFontStack(activeStyle?.fontFamily),
              letterSpacing: letterSpacing ? `${letterSpacing}px` : undefined,
              textShadow: textShadowCss,
              zoom: deckZoom !== 1 ? deckZoom : undefined,
            }}
            className={`${widthClass} ${deckZoom > 1.25 ? 'my-auto' : ''} space-y-5 animate-projection-in ${alignClass}`}
          >
            <h1
              style={{
                color: sanitizeHexColor(activeStyle?.titleColor),
                fontSize: activeStyle?.titleSizePx
                  ? `${activeStyle.titleSizePx}px`
                  : undefined,
                fontWeight: (activeStyle?.titleBold ?? true) ? 700 : 400,
                fontStyle: activeStyle?.titleItalic ? 'italic' : 'normal',
                textDecorationLine: activeStyle?.titleUnderline
                  ? 'underline'
                  : undefined,
                textTransform: activeStyle?.titleUppercase
                  ? 'uppercase'
                  : undefined,
                lineHeight: Math.min(1.5, Math.max(1.05, lineHeight - 0.15)),
              }}
              className={`tracking-tight text-balance select-text cursor-text ${
                !sanitizeHexColor(activeStyle?.titleColor)
                  ? isLight
                    ? 'text-[#18191D]'
                    : 'text-[#F6F3EC]'
                  : ''
              } ${
                !activeStyle?.titleSizePx
                  ? isTitleSlide
                    ? 'text-4xl sm:text-5xl lg:text-6xl'
                    : 'text-3xl sm:text-4xl lg:text-5xl'
                  : ''
              }`}
              data-copyable="true"
            >
              <RichSlideText
                text={activeSlide.title}
                linkColor={sanitizeHexColor(activeStyle?.linkColor)}
                isLight={isLight}
                formatRefDisplay={(ref) =>
                  translation === 'ede' ? ref.edeCanonicalLabel : ref.canonicalLabel
                }
                onProjectReference={() => {}}
              />
            </h1>

            {activeSlide.body.length > 0 && (
              <div data-copyable="true" className="space-y-4 w-full select-text cursor-text">
                {activeSlide.body.map((line, idx) => (
                  <p
                    key={idx}
                    style={{
                      color: sanitizeHexColor(activeStyle?.bodyColor),
                      fontSize: activeStyle?.bodySizePx
                        ? `${activeStyle.bodySizePx}px`
                        : undefined,
                      fontWeight: activeStyle?.bodyBold ? 700 : 400,
                      fontStyle: activeStyle?.bodyItalic ? 'italic' : 'normal',
                      textDecorationLine: activeStyle?.bodyUnderline
                        ? 'underline'
                        : undefined,
                      lineHeight,
                    }}
                    className={`${
                      !sanitizeHexColor(activeStyle?.bodyColor)
                        ? isLight
                          ? 'text-[#2B2E35]'
                          : 'text-[#EAE5DA]/95'
                        : ''
                    } ${
                      !activeStyle?.bodySizePx
                        ? isTitleSlide
                          ? 'text-xl sm:text-2xl lg:text-3xl'
                          : 'text-lg sm:text-2xl lg:text-[28px]'
                        : ''
                    }`}
                  >
                    <RichSlideText
                      text={line}
                      linkColor={sanitizeHexColor(activeStyle?.linkColor)}
                      isLight={isLight}
                      formatRefDisplay={(ref) =>
                        translation === 'ede'
                          ? ref.edeCanonicalLabel
                          : ref.canonicalLabel
                      }
                      onProjectReference={() => {}}
                    />
                  </p>
                ))}
              </div>
            )}
          </div>
        )}
      </main>
      <SelectionCopyBar />
    </div>
  );
}

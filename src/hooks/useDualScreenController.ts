import { useCallback, useEffect, useRef, useState } from 'react';
import type {
  BibleTranslation,
  ProjectionSettings,
  ResolvedPassage,
  Sermon,
} from '../types/bible';
import type {
  DualScreenMode,
  ProjectorBibleVerse,
  ProjectorPayload,
  ProjectorQuizPayload,
  ProjectorState,
  ProjectorVideoPayload,
  ScreenBounds,
} from '../types/projector';
import type { BibleQuiz, QuizLiveState } from '../types/quiz';
import { buildProjectorQuizPayload } from '../utils/quizLogic';
import type { StoredVideoItem } from '../utils/videoStore';
import { chunkVersesIntoSlides } from '../utils/bibleParser';
import {
  createProjectorTransport,
  detectWebExtendedDisplay,
  loadDualScreenMode,
  openProjectorOnScreen,
  queryWindowManagementPermission,
  requestScreenDetailsSafe,
  sanitizeSlideIndex,
  saveDualScreenMode,
  selectSecondaryScreen,
  shouldRouteToSecondScreen,
  stepProjectorIndex,
  supportsWindowManagement,
  tryFullscreenPopupWindow,
  type ProjectorTransport,
  type WindowScreenDetailsLike,
} from '../utils/projectorSync';
import { clampFontScale } from '../utils/slideStyles';

interface UseDualScreenOptions {
  settings: ProjectionSettings;
  translation: BibleTranslation;
  sermons: Sermon[];
  onNotify?: (message: string) => void;
}

export function useDualScreenController({
  settings,
  translation,
  sermons,
  onNotify,
}: UseDualScreenOptions) {
  const [isConnected, setIsConnected] = useState(false);
  const [awaitingOpen, setAwaitingOpen] = useState(false);
  const [dualScreenMode, setDualScreenModeState] = useState<DualScreenMode>(() =>
    loadDualScreenMode()
  );
  const isElectron =
    typeof window !== 'undefined' && Boolean(window.lhsDesktop);
  const [hasSecondaryDisplay, setHasSecondaryDisplay] = useState(() =>
    detectWebExtendedDisplay()
  );
  const [extendPermission, setExtendPermission] = useState<
    PermissionState | 'unsupported' | 'electron'
  >(() =>
    isElectron
      ? 'electron'
      : supportsWindowManagement()
        ? 'prompt'
        : 'unsupported'
  );
  const [secondaryScreen, setSecondaryScreen] = useState<ScreenBounds | null>(
    null
  );
  const [projectorState, setProjectorState] = useState<ProjectorState>(() => ({
    version: 1,
    updatedAt: Date.now(),
    payload: { kind: 'idle' },
    settings,
    translation,
    deckZoom: 1,
    blackout: false,
    whiteout: false,
    hideText: false,
  }));

  const stateRef = useRef<ProjectorState>(projectorState);
  stateRef.current = projectorState;

  const secondaryScreenRef = useRef<ScreenBounds | null>(secondaryScreen);
  secondaryScreenRef.current = secondaryScreen;

  const screenDetailsRef = useRef<WindowScreenDetailsLike | null>(null);
  const projectorWinRef = useRef<Window | null>(null);
  const transportRef = useRef<ProjectorTransport | null>(null);
  const lastPongRef = useRef<number>(0);
  const originalBibleVersesRef = useRef<ProjectorBibleVerse[] | null>(null);

  const getSecondaryScreenObject = useCallback((): Screen | null => {
    const details = screenDetailsRef.current;
    if (!details) return null;
    return selectSecondaryScreen(details.screens, details.currentScreen);
  }, []);

  const pushState = useCallback((next: ProjectorState) => {
    const stamped: ProjectorState = { ...next, updatedAt: Date.now() };
    stateRef.current = stamped;
    setProjectorState(stamped);
    transportRef.current?.send({
      type: 'STATE_UPDATE',
      state: stamped,
      ts: stamped.updatedAt,
    });
  }, []);

  // Detect Electron secondary display & hot-plug / closed events
  useEffect(() => {
    const bridge = window.lhsDesktop;
    if (bridge) {
      let active = true;
      void bridge.getDisplayInfo().then((info) => {
        if (active) setHasSecondaryDisplay(info.hasSecondary);
      });
      void bridge.isProjectorWindowOpen().then((open) => {
        if (active && open) {
          setIsConnected(true);
          lastPongRef.current = Date.now();
        }
      });
      const unsubClosed = bridge.onProjectorClosed(() => {
        setIsConnected(false);
        setAwaitingOpen(false);
      });
      const unsubDisplays = bridge.onDisplaysChanged?.((info) => {
        setHasSecondaryDisplay(info.hasSecondary);
      });
      return () => {
        active = false;
        unsubClosed();
        unsubDisplays?.();
      };
    }

    const applyScreenDetails = (details: WindowScreenDetailsLike) => {
      const picked = selectSecondaryScreen(details.screens, details.currentScreen);
      const cleanBounds: ScreenBounds | null = picked
        ? {
            left: Math.round(picked.left),
            top: Math.round(picked.top),
            width: Math.round(picked.width),
            height: Math.round(picked.height),
            isPrimary: picked.isPrimary,
            isInternal: picked.isInternal,
            label: picked.label,
          }
        : null;
      secondaryScreenRef.current = cleanBounds;
      setSecondaryScreen(cleanBounds);
      setHasSecondaryDisplay(
        Boolean(cleanBounds) || detectWebExtendedDisplay()
      );
    };

    // Web mode: detect Chromium screen.isExtended changes dynamically
    let active = true;
    let attachedDetails: WindowScreenDetailsLike | null = null;
    const onScreensChange = () => {
      if (attachedDetails) {
        applyScreenDetails(attachedDetails);
      } else {
        setHasSecondaryDisplay(detectWebExtendedDisplay());
      }
    };

    const syncWebScreen = () => {
      if (screenDetailsRef.current) {
        applyScreenDetails(screenDetailsRef.current);
      } else {
        setHasSecondaryDisplay(detectWebExtendedDisplay());
      }
    };
    syncWebScreen();

    // Auto-hydrate Window Management API if user already granted permission earlier
    void queryWindowManagementPermission().then(async (perm) => {
      if (!active) return;
      setExtendPermission(perm);
      if (perm === 'granted') {
        const details = await requestScreenDetailsSafe();
        if (!active || !details) return;
        screenDetailsRef.current = details;
        attachedDetails = details;
        applyScreenDetails(details);
        details.addEventListener?.('screenschange', onScreensChange);
      }
    });

    const scr = window.screen as Screen & {
      addEventListener?: (type: string, listener: () => void) => void;
      removeEventListener?: (type: string, listener: () => void) => void;
    };
    scr?.addEventListener?.('change', syncWebScreen);
    return () => {
      active = false;
      scr?.removeEventListener?.('change', syncWebScreen);
      attachedDetails?.removeEventListener?.('screenschange', onScreensChange);
    };
  }, []);

  // Initialize BroadcastChannel + storage transport
  useEffect(() => {
    const transport = createProjectorTransport((msg) => {
      if (msg.type === 'PROJECTOR_READY') {
        lastPongRef.current = Date.now();
        setIsConnected(true);
        setAwaitingOpen(false);
        transport.send({
          type: 'STATE_UPDATE',
          state: stateRef.current,
          ts: Date.now(),
        });
      } else if (msg.type === 'PONG') {
        lastPongRef.current = Date.now();
        setIsConnected(true);
        setAwaitingOpen(false);
      } else if (msg.type === 'PROJECTOR_CLOSED') {
        setIsConnected(false);
        setAwaitingOpen(false);
      }
    });
    transportRef.current = transport;
    // Check if a projector tab was already open before reload
    transport.send({ type: 'PING', ts: Date.now() });

    return () => {
      transport.dispose();
      transportRef.current = null;
    };
  }, []);

  // Honest heartbeat check while connected (auto-clears if tab crashed/closed silently)
  useEffect(() => {
    if (!isConnected) return;
    const timer = window.setInterval(() => {
      if (Date.now() - lastPongRef.current > 8500) {
        setIsConnected(false);
        return;
      }
      transportRef.current?.send({ type: 'PING', ts: Date.now() });
    }, 3000);
    return () => window.clearInterval(timer);
  }, [isConnected]);

  // Clear awaitingOpen timeout cleanly if user closed the new tab quickly
  useEffect(() => {
    if (!awaitingOpen) return;
    const timer = window.setTimeout(() => setAwaitingOpen(false), 6000);
    return () => window.clearTimeout(timer);
  }, [awaitingOpen]);

  // Keep global ProjectionSettings & translation synced onto Screen 2
  useEffect(() => {
    if (!isConnected) return;
    const cur = stateRef.current;
    if (cur.settings === settings && cur.translation === translation) return;
    pushState({ ...cur, settings, translation });
  }, [settings, translation, isConnected, pushState]);

  // Live-sync edits made on Screen 1 to the currently projected sermon slide
  useEffect(() => {
    if (!isConnected) return;
    const cur = stateRef.current;
    const slidePayload = cur.payload;
    if (slidePayload.kind !== 'slide' || slidePayload.sourceType !== 'sermon') return;
    const matching = sermons.find((s) => s.id === slidePayload.deckId);
    if (!matching || !matching.slides?.length) return;
    if (matching.slides === slidePayload.slides) return;
    const safeIdx = sanitizeSlideIndex(slidePayload.slideIndex, matching.slides.length);
    pushState({
      ...cur,
      payload: {
        ...slidePayload,
        deckTitle: matching.title,
        totalSlides: matching.slides.length,
        slideIndex: safeIdx,
        slides: matching.slides,
      },
    });
  }, [sermons, isConnected, pushState]);

  const setDualScreenMode = useCallback((mode: DualScreenMode) => {
    setDualScreenModeState(mode);
    saveDualScreenMode(mode);
  }, []);

  const shouldUseSecondScreen = shouldRouteToSecondScreen(
    dualScreenMode,
    isConnected,
    hasSecondaryDisplay
  );

  const enableWebExtend = useCallback(async (): Promise<ScreenBounds | null> => {
    if (window.lhsDesktop) return null;
    if (!supportsWindowManagement()) {
      setExtendPermission('unsupported');
      onNotify?.(
        'Trình duyệt này chưa hỗ trợ tự đặt cửa sổ sang màn 2. Hãy dùng Chrome/Edge hoặc bản .exe Electron.'
      );
      return null;
    }
    const details = await requestScreenDetailsSafe();
    if (!details) {
      const perm = await queryWindowManagementPermission();
      setExtendPermission(perm);
      const inIframe = (() => {
        try {
          return window.self !== window.top;
        } catch {
          return true;
        }
      })();
      onNotify?.(
        inIframe
          ? 'Hãy mở ứng dụng ra tab Chrome/Edge riêng để cấp quyền đặt cửa sổ sang màn 2 (khung xem trước không hỗ trợ quyền này).'
          : 'Chưa có quyền đặt cửa sổ sang màn 2. Bấm biểu tượng thanh trượt (hoặc ổ khóa) ở góc trái thanh địa chỉ → Cài đặt trang web → Quản lý cửa sổ → Cho phép, rồi tải lại trang.'
      );
      return null;
    }
    screenDetailsRef.current = details;
    setExtendPermission('granted');
    const picked = selectSecondaryScreen(details.screens, details.currentScreen);
    const bounds: ScreenBounds | null = picked
      ? {
          left: Math.round(picked.left),
          top: Math.round(picked.top),
          width: Math.round(picked.width),
          height: Math.round(picked.height),
          isPrimary: picked.isPrimary,
          isInternal: picked.isInternal,
          label: picked.label,
        }
      : null;
    secondaryScreenRef.current = bounds;
    setSecondaryScreen(bounds);
    setHasSecondaryDisplay(Boolean(bounds) || detectWebExtendedDisplay());
    if (bounds) {
      transportRef.current?.send({
        type: 'MOVE_TO_SCREEN',
        bounds,
        autoFullscreen: true,
        ts: Date.now(),
      });
      onNotify?.(
        'Đã nhận màn hình 2 (Extend). Bấm Chiếu hoặc Sang màn 2 để mở toàn màn hình trên màn phụ.'
      );
    } else {
      onNotify?.(
        'Chưa thấy màn hình phụ ở chế độ Extend (nhấn Win + P → Extend trên Windows).'
      );
    }
    return bounds;
  }, [onNotify]);

  const openProjector = useCallback(
    async (opts?: { skipWebOpen?: boolean }) => {
      const bridge = window.lhsDesktop;
      if (bridge) {
        const result = await bridge.openProjectorWindow();
        if (result.opened) {
          setAwaitingOpen(true);
          onNotify?.(
            result.onSecondary
              ? 'Đã mở màn chiếu toàn màn hình trên màn hình 2 (Extend).'
              : 'Đã mở cửa sổ màn chiếu rời (chưa thấy màn hình phụ).'
          );
        }
        return;
      }
      if (!opts?.skipWebOpen) {
        const { mode, win } = openProjectorOnScreen(secondaryScreenRef.current);
        if (win) projectorWinRef.current = win;
        setAwaitingOpen(true);
        if (mode === 'popup' && secondaryScreenRef.current) {
          const fsOk = await tryFullscreenPopupWindow(
            win,
            secondaryScreenRef.current,
            getSecondaryScreenObject()
          );
          transportRef.current?.send({
            type: 'MOVE_TO_SCREEN',
            bounds: secondaryScreenRef.current,
            autoFullscreen: true,
            ts: Date.now(),
          });
          onNotify?.(
            fsOk
              ? 'Đã mở toàn màn hình trên màn 2 (Extend).'
              : 'Đã mở thẳng trên màn 2 (Extend). Bấm 1 lần vào màn 2 hoặc nhấn F để phủ kín toàn màn hình.'
          );
          return;
        }
      } else {
        setAwaitingOpen(true);
      }
      onNotify?.(
        secondaryScreenRef.current
          ? 'Đã mở màn chiếu 2. Hãy bấm Sang màn 2 hoặc F11 để toàn màn hình trên màn phụ.'
          : 'Đã mở tab màn chiếu 2. Kéo sang màn phụ (Extend) hoặc bật "Đặt thẳng lên màn 2" trong Giao diện chiếu.'
      );
    },
    [getSecondaryScreenObject, onNotify]
  );

  // Trigger Screen 2 opening synchronously inside a user click gesture (before any await)
  const ensureProjectorOpen = useCallback(() => {
    if (isConnected) {
      if (window.lhsDesktop?.moveProjectorToSecondary) {
        void window.lhsDesktop.moveProjectorToSecondary();
      } else if (secondaryScreenRef.current) {
        void tryFullscreenPopupWindow(
          projectorWinRef.current,
          secondaryScreenRef.current,
          getSecondaryScreenObject()
        );
        transportRef.current?.send({
          type: 'MOVE_TO_SCREEN',
          bounds: secondaryScreenRef.current,
          autoFullscreen: true,
          ts: Date.now(),
        });
      } else if (projectorWinRef.current && !projectorWinRef.current.closed) {
        void tryFullscreenPopupWindow(projectorWinRef.current, null, null);
      }
      return;
    }
    const bridge = window.lhsDesktop;
    if (bridge) {
      setAwaitingOpen(true);
      void bridge.openProjectorWindow().then((result) => {
        if (result.opened && result.onSecondary) {
          onNotify?.('Đã tự động chiếu toàn màn hình sang màn 2 (Extend).');
        }
      });
      return;
    }
    setAwaitingOpen(true);
    const { mode, win } = openProjectorOnScreen(secondaryScreenRef.current);
    if (win) projectorWinRef.current = win;
    if (mode === 'popup' && secondaryScreenRef.current) {
      void tryFullscreenPopupWindow(
        win,
        secondaryScreenRef.current,
        getSecondaryScreenObject()
      );
      onNotify?.(
        'Đã tự động mở sang màn 2 (Extend) — toàn màn hình.'
      );
    }
  }, [getSecondaryScreenObject, isConnected, onNotify]);

  const moveProjectorToSecondary = useCallback(async () => {
    const bridge = window.lhsDesktop;
    if (bridge) {
      if (bridge.moveProjectorToSecondary) {
        const res = await bridge.moveProjectorToSecondary();
        if (res.moved) {
          onNotify?.(
            res.onSecondary
              ? 'Đã chuyển toàn màn hình sang màn 2 (Extend).'
              : 'Chưa thấy màn hình phụ ở chế độ Extend (nhấn Win + P → Extend).'
          );
          return;
        }
      }
      await openProjector();
      return;
    }
    const bounds = secondaryScreenRef.current ?? (await enableWebExtend());
    if (!bounds) return;
    const { mode, win } = openProjectorOnScreen(bounds);
    if (win) projectorWinRef.current = win;
    const fsOk = await tryFullscreenPopupWindow(
      win ?? projectorWinRef.current,
      bounds,
      getSecondaryScreenObject()
    );
    transportRef.current?.send({
      type: 'MOVE_TO_SCREEN',
      bounds,
      autoFullscreen: true,
      ts: Date.now(),
    });
    if (mode === 'popup') {
      onNotify?.(
        fsOk
          ? 'Đã chuyển toàn màn hình sang màn 2 (Extend).'
          : 'Đã đặt cửa sổ chiếu sang màn 2 (Extend). Bấm 1 lần vào màn 2 hoặc nhấn F để phủ kín toàn màn hình.'
      );
    } else {
      onNotify?.(
        'Trình duyệt chặn mở popup sang màn 2 — hãy bấm Toàn màn hình trên màn chiếu để chuyển thẳng sang màn 2.'
      );
    }
  }, [enableWebExtend, getSecondaryScreenObject, onNotify, openProjector]);

  const closeProjector = useCallback(async () => {
    const bridge = window.lhsDesktop;
    if (bridge) {
      await bridge.closeProjectorWindow();
    } else if (projectorWinRef.current && !projectorWinRef.current.closed) {
      try {
        projectorWinRef.current.close();
      } catch {
        // Ignore close error on restricted windows
      }
    }
    projectorWinRef.current = null;
    setIsConnected(false);
    setAwaitingOpen(false);
    onNotify?.('Đã đóng màn chiếu thứ 2.');
  }, [onNotify]);

  const projectBiblePassage = useCallback(
    (passage: ResolvedPassage, slideIndex = 0) => {
      const verses = passage.verses.map((v) => ({
        verse: v.verse,
        text: v.text,
        secondaryText: v.secondaryText,
      }));
      originalBibleVersesRef.current = verses;
      const payload: ProjectorPayload = {
        kind: 'bible',
        canonicalLabel: passage.reference.canonicalLabel,
        bookName: passage.reference.bookName,
        edeBookName: passage.reference.edeBookName,
        chapter: passage.reference.chapter,
        isWholeChapter: passage.reference.isWholeChapter,
        translationLabel: passage.translationLabel,
        verses,
        slideIndex,
      };
      pushState({
        ...stateRef.current,
        payload,
        settings,
        translation,
        blackout: false,
        whiteout: false,
        hideText: false,
      });
    },
    [pushState, settings, translation]
  );

  const updateBiblePayload = useCallback(
    (patch: { titleOverride?: string; verses?: ProjectorBibleVerse[] }) => {
      const cur = stateRef.current;
      if (cur.payload.kind !== 'bible') return;
      const nextPayload = {
        ...cur.payload,
        ...(patch.titleOverride !== undefined
          ? {
              titleOverride: patch.titleOverride.trim()
                ? patch.titleOverride.slice(0, 180)
                : undefined,
            }
          : {}),
        ...(patch.verses !== undefined ? { verses: patch.verses } : {}),
      };
      pushState({
        ...cur,
        payload: nextPayload,
      });
    },
    [pushState]
  );

  const resetBiblePayload = useCallback(() => {
    const cur = stateRef.current;
    if (cur.payload.kind !== 'bible') return;
    const orig = originalBibleVersesRef.current;
    pushState({
      ...cur,
      payload: {
        ...cur.payload,
        titleOverride: undefined,
        ...(orig ? { verses: orig.map((v) => ({ ...v })) } : {}),
      },
    });
  }, [pushState]);

  const projectDeck = useCallback(
    (deck: Sermon, startIndex = 0, sourceType: 'sermon' | 'hymn' = 'sermon') => {
      const slides = deck.slides ?? [];
      if (slides.length === 0) return;
      const safeIndex = sanitizeSlideIndex(startIndex, slides.length);
      const payload: ProjectorPayload = {
        kind: 'slide',
        sourceType,
        deckId: deck.id,
        deckTitle: deck.title,
        totalSlides: slides.length,
        slideIndex: safeIndex,
        slides,
      };
      pushState({
        ...stateRef.current,
        payload,
        settings,
        translation,
        blackout: false,
        whiteout: false,
        hideText: false,
      });
    },
    [pushState, settings, translation]
  );

  const projectVideo = useCallback(
    (
      video: StoredVideoItem,
      opts?: Partial<Omit<ProjectorVideoPayload, 'kind' | 'videoId' | 'title' | 'playbackSeq'>>
    ) => {
      const prevSeq =
        stateRef.current.payload.kind === 'video'
          ? stateRef.current.payload.playbackSeq
          : 0;
      const payload: ProjectorVideoPayload = {
        kind: 'video',
        videoId: video.id,
        title: video.title,
        playing: opts?.playing ?? true,
        currentTime: opts?.currentTime ?? 0,
        playbackSeq: prevSeq + 1,
        muted: opts?.muted ?? false,
        volume: opts?.volume ?? 1,
        loop: opts?.loop ?? false,
        fit: opts?.fit ?? 'contain',
        duration: opts?.duration ?? video.durationSec,
      };
      pushState({
        ...stateRef.current,
        payload,
        settings,
        translation,
        blackout: false,
        whiteout: false,
        hideText: false,
      });
    },
    [pushState, settings, translation]
  );

  const updateVideoPlayback = useCallback(
    (
      patch: Partial<Omit<ProjectorVideoPayload, 'kind' | 'videoId' | 'playbackSeq'>>,
      bumpSeq = false
    ) => {
      const cur = stateRef.current;
      if (cur.payload.kind !== 'video') return;
      pushState({
        ...cur,
        payload: {
          ...cur.payload,
          ...patch,
          playbackSeq: bumpSeq ? cur.payload.playbackSeq + 1 : cur.payload.playbackSeq,
        },
      });
    },
    [pushState]
  );

  const projectQuiz = useCallback(
    (quiz: BibleQuiz, liveState: QuizLiveState) => {
      const payload: ProjectorQuizPayload = buildProjectorQuizPayload(quiz, liveState);
      pushState({
        ...stateRef.current,
        payload,
        settings,
        translation,
        blackout: false,
        whiteout: false,
        hideText: false,
      });
    },
    [pushState, settings, translation]
  );

  const getTotalSteps = useCallback((st: ProjectorState): number => {
    if (st.payload.kind === 'slide') return st.payload.slides.length;
    if (st.payload.kind === 'quiz') {
      return st.payload.mode === 'clue-cards' ? st.payload.questions.length : 0;
    }
    if (st.payload.kind === 'bible') {
      const { chapter, verses } = st.payload;
      return chunkVersesIntoSlides(
        verses.map((v) => ({
          chapter,
          verse: v.verse,
          text: v.text,
          secondaryText: v.secondaryText,
        })),
        st.settings.versesPerSlide
      ).length;
    }
    return 0;
  }, []);

  const stepSlide = useCallback(
    (direction: -1 | 1) => {
      const cur = stateRef.current;
      if (cur.payload.kind === 'video') return;
      if (cur.payload.kind === 'quiz') {
        if (cur.payload.mode !== 'clue-cards') return;
        const total = cur.payload.questions.length;
        if (total <= 1) return;
        const nextIdx = stepProjectorIndex(cur.payload.questionIndex, total, direction);
        pushState({
          ...cur,
          payload: {
            ...cur.payload,
            questionIndex: nextIdx,
            revealedHintsCount: 0,
            questionAnswerRevealed: false,
          },
          blackout: false,
          whiteout: false,
        });
        return;
      }
      const total = getTotalSteps(cur);
      if (total <= 1) return;
      const nextIdx = stepProjectorIndex(
        cur.payload.kind === 'idle' ? 0 : cur.payload.slideIndex,
        total,
        direction
      );
      if (cur.payload.kind === 'slide') {
        pushState({
          ...cur,
          payload: { ...cur.payload, slideIndex: nextIdx },
          blackout: false,
          whiteout: false,
        });
      } else if (cur.payload.kind === 'bible') {
        pushState({
          ...cur,
          payload: { ...cur.payload, slideIndex: nextIdx },
          blackout: false,
          whiteout: false,
        });
      }
    },
    [getTotalSteps, pushState]
  );

  const clearProjector = useCallback(() => {
    pushState({
      ...stateRef.current,
      payload: { kind: 'idle' },
      blackout: false,
      whiteout: false,
      hideText: false,
    });
  }, [pushState]);

  const toggleBlackout = useCallback(() => {
    const cur = stateRef.current;
    pushState({ ...cur, blackout: !cur.blackout, whiteout: false });
  }, [pushState]);

  const toggleWhiteout = useCallback(() => {
    const cur = stateRef.current;
    pushState({ ...cur, whiteout: !cur.whiteout, blackout: false });
  }, [pushState]);

  const toggleHideText = useCallback(() => {
    const cur = stateRef.current;
    pushState({ ...cur, hideText: !cur.hideText });
  }, [pushState]);

  const setProjectorZoom = useCallback(
    (nextScale: number, onUpdateBibleScale?: (scale: number) => void) => {
      const clamped = clampFontScale(nextScale);
      const cur = stateRef.current;
      if (cur.payload.kind === 'bible' && onUpdateBibleScale) {
        onUpdateBibleScale(clamped);
        pushState({
          ...cur,
          settings: { ...cur.settings, fontScale: clamped },
        });
      } else {
        pushState({ ...cur, deckZoom: clamped });
      }
    },
    [pushState]
  );

  return {
    isConnected,
    awaitingOpen,
    hasSecondaryDisplay,
    secondaryScreen,
    extendPermission,
    supportsWebExtend: !isElectron && supportsWindowManagement(),
    dualScreenMode,
    setDualScreenMode,
    shouldUseSecondScreen,
    isElectron,
    projectorState,
    totalSteps: getTotalSteps(projectorState),
    openProjector,
    ensureProjectorOpen,
    enableWebExtend,
    moveProjectorToSecondary,
    closeProjector,
    projectBiblePassage,
    updateBiblePayload,
    resetBiblePayload,
    projectDeck,
    projectVideo,
    updateVideoPlayback,
    projectQuiz,
    stepSlide,
    clearProjector,
    toggleBlackout,
    toggleWhiteout,
    toggleHideText,
    setProjectorZoom,
  };
}

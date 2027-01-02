import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Check,
  ChevronLeft,
  ChevronRight,
  LayoutTemplate,
  Maximize2,
  Minimize2,
  Moon,
  Palette,
  Pencil,
  Plus,
  StickyNote,
  Sun,
  Trash2,
} from 'lucide-react';
import { BACKDROP_OPTIONS } from '../data/backdrops';
import { useCustomBackdrops } from '../context/CustomBackdropContext';
import type {
  BibleTranslation,
  ParsedReference,
  ProjectionSettings,
  Sermon,
  SermonSlide,
  SlideStyle,
} from '../types/bible';
import { parseBibleReference, splitTextIntoSegments } from '../utils/bibleParser';
import { useSlideMediaUrls } from '../utils/mediaStore';
import { SlideLayoutCanvas } from './SlideLayoutCanvas';
import {
  DEFAULT_SCRIM_PERCENT,
  isLightHexColor,
  resolveContentWidthClass,
  resolveObjectFitClass,
  resolveSlideFontStack,
  resolveTextShadowCss,
  resolveVerticalAlignClass,
  sanitizeBackdropDisplayUrl,
  sanitizeGradientCss,
  sanitizeHexColor,
  stepFontScale,
} from '../utils/slideStyles';
import {
  RichEditableField,
  type RichEditableHandle,
  type SelectionSnapshot,
} from './RichEditableField';
import { RichSlideText } from './RichSlideText';
import { SelectionFormatToolbar } from './SelectionFormatToolbar';
import { SlideStyleToolbar } from './SlideStyleToolbar';
import { TranslationSwitch } from './TranslationSwitch';
import { ZoomControl } from './ZoomControl';

interface DeckPresenterProps {
  sermon: Sermon;
  initialSlideIndex: number; // 0-based
  settings: ProjectionSettings;
  translation: BibleTranslation;
  contextRefs: ParsedReference[];
  onChangeTranslation: (translation: BibleTranslation) => void;
  onSlideIndexChange: (index: number) => void;
  onProjectReference: (ref: ParsedReference, contextRefs: ParsedReference[]) => void;
  onUpdateSlideStyle: (slideIndex: number, patch: Partial<SlideStyle>) => void;
  onUpdateSlideContent: (
    slideIndex: number,
    patch: { title?: string; body?: string[]; notes?: string }
  ) => void;
  onAddSlideAfter: (slideIndex: number) => void;
  onDuplicateSlide: (slideIndex: number) => void;
  onDeleteSlide: (slideIndex: number) => void;
  onApplySlideStyleAll: (style: SlideStyle) => void;
  onResetSlideStyle: (slideIndex: number) => void;
  onReplaceSlideBackground: (slideIndex: number, file: File) => Promise<void>;
  onRemoveSlideBackground: (slideIndex: number) => void;
  onClose: () => void;
}

export function DeckPresenter({
  sermon,
  initialSlideIndex,
  settings,
  translation,
  contextRefs,
  onChangeTranslation,
  onSlideIndexChange,
  onProjectReference,
  onUpdateSlideStyle,
  onUpdateSlideContent,
  onAddSlideAfter,
  onDuplicateSlide,
  onDeleteSlide,
  onApplySlideStyleAll,
  onResetSlideStyle,
  onReplaceSlideBackground,
  onRemoveSlideBackground,
  onClose,
}: DeckPresenterProps) {
  const slides: SermonSlide[] = sermon.slides ?? [];
  const safeInitial = Math.max(0, Math.min(Math.max(0, slides.length - 1), initialSlideIndex));
  const [slideIdx, setSlideIdx] = useState(safeInitial);
  const [blankMode, setBlankMode] = useState<'none' | 'black' | 'white'>('none');
  const [showNotes, setShowNotes] = useState(false);
  const [showStyleEditor, setShowStyleEditor] = useState(false);
  const [isEditingText, setIsEditingText] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [deckZoom, setDeckZoom] = useState(1);
  const [controlsVisible, setControlsVisible] = useState(true);
  const hideTimerRef = useRef<number | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const titleEditRef = useRef<RichEditableHandle | null>(null);
  const bodyEditRefs = useRef<Record<number, RichEditableHandle | null>>({});
  const activeFieldRef = useRef<{ type: 'title' } | { type: 'body'; idx: number } | null>(null);
  const [selectionState, setSelectionState] = useState<SelectionSnapshot>({
    hasSelection: false,
    rect: null,
    computedStyle: {},
  });

  const resetSelection = useCallback(() => {
    setSelectionState({ hasSelection: false, rect: null, computedStyle: {} });
  }, []);

  const handleApplySelectionStyle = useCallback(
    (patch: Parameters<RichEditableHandle['applyStyle']>[0]) => {
      // Find whichever field currently holds a live browser selection
      if (titleEditRef.current?.hasActiveSelection()) {
        titleEditRef.current.applyStyle(patch);
        return;
      }
      for (const key of Object.keys(bodyEditRefs.current)) {
        const handle = bodyEditRefs.current[Number(key)];
        if (handle?.hasActiveSelection()) {
          handle.applyStyle(patch);
          return;
        }
      }
      // Fallback to last active field ref
      const last = activeFieldRef.current;
      if (!last) return;
      if (last.type === 'title') {
        titleEditRef.current?.applyStyle(patch);
      } else {
        bodyEditRefs.current[last.idx]?.applyStyle(patch);
      }
    },
    []
  );

  const handleClearSelectionStyle = useCallback(() => {
    if (titleEditRef.current?.hasActiveSelection()) {
      titleEditRef.current.clearSelectionFormatting();
      return;
    }
    for (const key of Object.keys(bodyEditRefs.current)) {
      const handle = bodyEditRefs.current[Number(key)];
      if (handle?.hasActiveSelection()) {
        handle.clearSelectionFormatting();
        return;
      }
    }
  }, []);

  // Clamp slideIdx if slides are deleted live
  useEffect(() => {
    if (slides.length > 0 && slideIdx >= slides.length) {
      setSlideIdx(slides.length - 1);
    }
  }, [slides.length, slideIdx]);

  const { resolveBackdrop, customMediaUrls } = useCustomBackdrops();
  const deckMediaIds = useMemo(
    () => (sermon.mediaRefs ?? []).map((m) => m.id),
    [sermon.mediaRefs]
  );
  const rawMediaUrls = useSlideMediaUrls(slides, deckMediaIds);
  const mediaUrls = useMemo(
    () => ({ ...customMediaUrls, ...rawMediaUrls }),
    [customMediaUrls, rawMediaUrls]
  );

  const activeSlide = slides[slideIdx] ?? null;
  const activeStyle = activeSlide?.style;
  const backdrop = resolveBackdrop(settings.backdropId);

  const safePresetBgUrl = sanitizeBackdropDisplayUrl(activeStyle?.backgroundUrl);
  const presetBgMeta = safePresetBgUrl
    ? BACKDROP_OPTIONS.find((opt) => opt.imageUrl === safePresetBgUrl)
    : undefined;
  const slideBgUrl =
    (activeStyle?.backgroundMediaId
      ? mediaUrls[activeStyle.backgroundMediaId]
      : undefined) ?? safePresetBgUrl;
  const safeGradient = sanitizeGradientCss(activeStyle?.backgroundGradient);
  const safeBgColor = sanitizeHexColor(activeStyle?.backgroundColor);
  const hasCustomBackground = Boolean(slideBgUrl || safeGradient || safeBgColor);

  const isLight = slideBgUrl
    ? Boolean(presetBgMeta?.isLight)
    : safeBgColor && !safeGradient
      ? isLightHexColor(safeBgColor)
      : safeGradient
        ? false
        : backdrop.isLight;

  const activeSlideRefs = useMemo(() => {
    if (!activeSlide) return [];
    return activeSlide.references
      .map((label) => parseBibleReference(label))
      .filter((r): r is ParsedReference => Boolean(r));
  }, [activeSlide]);

  const scheduleHide = useCallback(() => {
    if (hideTimerRef.current !== null) {
      window.clearTimeout(hideTimerRef.current);
    }
    setControlsVisible(true);
    hideTimerRef.current = window.setTimeout(() => {
      if (!showNotes && !showStyleEditor && !isEditingText) {
        setControlsVisible(false);
      }
    }, 3200);
  }, [showNotes, showStyleEditor, isEditingText]);

  useEffect(() => {
    scheduleHide();
    return () => {
      if (hideTimerRef.current !== null) {
        window.clearTimeout(hideTimerRef.current);
      }
    };
  }, [scheduleHide]);

  useEffect(() => {
    onSlideIndexChange(slideIdx);
  }, [slideIdx, onSlideIndexChange]);

  const goPrev = useCallback(() => {
    setBlankMode('none');
    setIsEditingText(false);
    setSlideIdx((i) => Math.max(0, i - 1));
  }, []);

  const goNext = useCallback(() => {
    setBlankMode('none');
    setIsEditingText(false);
    setSlideIdx((i) => Math.min(slides.length - 1, i + 1));
  }, [slides.length]);

  const toggleFullscreen = useCallback(async () => {
    try {
      if (!document.fullscreenElement) {
        await (containerRef.current ?? document.documentElement).requestFullscreen();
      } else {
        await document.exitFullscreen();
      }
    } catch {
      // Ignore fullscreen denial inside sandboxed iframes
    }
  }, []);

  useEffect(() => {
    const onFsChange = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isEditingControl =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'SELECT' ||
          target.tagName === 'TEXTAREA' ||
          target.isContentEditable);

      if (e.key === 'Escape') {
        e.preventDefault();
        if (isEditingText) {
          setIsEditingText(false);
          resetSelection();
        } else if (showStyleEditor) {
          setShowStyleEditor(false);
        } else if (showNotes) {
          setShowNotes(false);
        } else {
          onClose();
        }
        return;
      }
      if (isEditingControl) return;

      if (e.key === 'ArrowRight' || e.key === 'ArrowDown' || e.key === ' ') {
        e.preventDefault();
        goNext();
        scheduleHide();
        return;
      }
      if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') {
        e.preventDefault();
        goPrev();
        scheduleHide();
        return;
      }
      if (e.key === 'Home') {
        e.preventDefault();
        setBlankMode('none');
        setSlideIdx(0);
        scheduleHide();
        return;
      }
      if (e.key === 'End') {
        e.preventDefault();
        setBlankMode('none');
        setSlideIdx(Math.max(0, slides.length - 1));
        scheduleHide();
        return;
      }
      const lower = e.key.toLowerCase();
      if (lower === 'b') {
        e.preventDefault();
        setBlankMode((m) => (m === 'black' ? 'none' : 'black'));
      } else if (lower === 'w') {
        e.preventDefault();
        setBlankMode((m) => (m === 'white' ? 'none' : 'white'));
      } else if (lower === 'n') {
        e.preventDefault();
        setShowNotes((v) => !v);
        setShowStyleEditor(false);
        setControlsVisible(true);
      } else if (lower === 'e') {
        e.preventDefault();
        setShowStyleEditor((v) => !v);
        setShowNotes(false);
        setControlsVisible(true);
      } else if (lower === 't') {
        e.preventDefault();
        setIsEditingText((v) => !v);
        setControlsVisible(true);
      } else if (e.key === '+' || e.key === '=') {
        e.preventDefault();
        setDeckZoom((z) => stepFontScale(z, 'in'));
        scheduleHide();
      } else if (e.key === '-') {
        e.preventDefault();
        setDeckZoom((z) => stepFontScale(z, 'out'));
        scheduleHide();
      } else if (e.key === '0') {
        e.preventDefault();
        setDeckZoom(1);
        scheduleHide();
      } else if (lower === 'f') {
        e.preventDefault();
        void toggleFullscreen();
      } else if (lower === 's' && activeSlideRefs[0]) {
        e.preventDefault();
        onProjectReference(activeSlideRefs[0], contextRefs);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    isEditingText,
    showStyleEditor,
    showNotes,
    onClose,
    goNext,
    goPrev,
    slides.length,
    toggleFullscreen,
    scheduleHide,
    activeSlideRefs,
    onProjectReference,
    contextRefs,
    resetSelection,
  ]);

  const formatRefDisplay = (ref: ParsedReference) => {
    if (translation === 'ede') return ref.edeCanonicalLabel;
    if (translation === 'bilingual') {
      return `${ref.canonicalLabel} · ${ref.edeBookName}`;
    }
    return ref.canonicalLabel;
  };

  const titleColor = sanitizeHexColor(activeStyle?.titleColor);
  const bodyColor = sanitizeHexColor(activeStyle?.bodyColor);
  const linkColor = sanitizeHexColor(activeStyle?.linkColor);
  const fontStack = resolveSlideFontStack(activeStyle?.fontFamily);
  const isTitleSlide = slideIdx === 0 && (activeSlide?.body.length ?? 0) <= 2;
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
  const flexAlignClass =
    resolvedAlign === 'center'
      ? 'justify-center'
      : resolvedAlign === 'right'
        ? 'justify-end'
        : 'justify-start';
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

  const renderRichText = (text: string) => (
    <RichSlideText
      text={text}
      linkColor={linkColor}
      isLight={isLight}
      formatRefDisplay={formatRefDisplay}
      onProjectReference={(parsed) => onProjectReference(parsed, contextRefs)}
    />
  );

  // Also keep simple plain-text linked renderer for speaker notes
  const renderLinkedText = (text: string) => {
    const segments = splitTextIntoSegments(text);
    return segments.map((seg, i) => {
      if (seg.type === 'text') {
        return <span key={i}>{seg.value}</span>;
      }
      const parsed = seg.parsed;
      return (
        <button
          key={`${parsed.canonicalLabel}-${i}`}
          type="button"
          onClick={() => onProjectReference(parsed, contextRefs)}
          title={`Bấm để chiếu đầy đủ ${formatRefDisplay(parsed)}`}
          style={
            linkColor
              ? { color: linkColor, textDecorationColor: linkColor }
              : undefined
          }
          className={`inline font-inherit underline underline-offset-4 decoration-2 transition-colors cursor-pointer ${
            linkColor
              ? 'hover:opacity-85'
              : isLight
                ? 'text-[#846114] decoration-[#846114]/70 hover:text-[#664A0E]'
                : 'text-[#E3C170] decoration-[#E3C170]/75 hover:text-[#F2D893]'
          }`}
        >
          {seg.value}
        </button>
      );
    });
  };

  if (!activeSlide) return null;

  const hasExactLayout = Boolean(activeSlide.layout);
  const useExactLayout = Boolean(
    activeSlide.layout &&
      (activeStyle?.layoutMode ?? 'exact') === 'exact' &&
      !isEditingText &&
      !showStyleEditor
  );

  return (
    <div
      ref={containerRef}
      role="dialog"
      aria-modal="true"
      aria-label={`Trình chiếu bài giảng: ${sermon.title} — Trang ${activeSlide.index}`}
      onMouseMove={scheduleHide}
      data-testid="deck-presenter"
      style={{
        backgroundColor: useExactLayout ? '#000000' : safeBgColor,
        backgroundImage: !useExactLayout && !slideBgUrl ? safeGradient : undefined,
      }}
      className={`fixed inset-0 z-50 flex flex-col justify-between overflow-hidden ${
        !useExactLayout && !hasCustomBackground ? backdrop.bgClass : ''
      }`}
    >
      {/* Exact PowerPoint-faithful layout canvas */}
      {useExactLayout && activeSlide.layout && (
        <div
          className="absolute inset-0 z-0"
          style={
            deckZoom !== 1
              ? { transform: `scale(${deckZoom})`, transformOrigin: 'center center' }
              : undefined
          }
        >
          <SlideLayoutCanvas
            layout={activeSlide.layout}
            mediaUrls={mediaUrls}
            formatRefDisplay={formatRefDisplay}
            onProjectReference={(parsed) => onProjectReference(parsed, contextRefs)}
          />
        </div>
      )}

      {/* Real imported PowerPoint background image (flow/edit mode) */}
      {!useExactLayout && slideBgUrl && (
        <>
          <img
            src={slideBgUrl}
            alt=""
            aria-hidden="true"
            referrerPolicy="no-referrer"
            className={`absolute inset-0 w-full h-full pointer-events-none ${bgFitClass}`}
            data-testid="deck-slide-bg-image"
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

      {/* Fallback global backdrop image when slide has no custom background */}
      {!useExactLayout && !hasCustomBackground && backdrop.imageUrl && (
        <>
          <img
            src={backdrop.imageUrl}
            alt=""
            aria-hidden="true"
            referrerPolicy="no-referrer"
            className="absolute inset-0 w-full h-full object-cover pointer-events-none"
          />
          {!backdrop.isLight && settings.scrimOpacity > 0 && (
            <div
              aria-hidden="true"
              className="absolute inset-0 pointer-events-none"
              style={{
                background: `linear-gradient(180deg, rgba(8,10,14,${Math.min(0.94, settings.scrimOpacity / 100 + 0.16)}) 0%, rgba(8,10,14,${Math.min(0.92, settings.scrimOpacity / 100 + 0.1)}) 50%, rgba(8,10,14,${Math.min(0.96, settings.scrimOpacity / 100 + 0.24)}) 100%)`,
              }}
            />
          )}
        </>
      )}

      {/* Blank overlay */}
      {blankMode !== 'none' && (
        <div
          aria-hidden="true"
          onClick={() => setBlankMode('none')}
          className={`absolute inset-0 z-40 cursor-pointer ${
            blankMode === 'black' ? 'bg-black' : 'bg-white'
          }`}
        />
      )}

      {/* Top minimal chrome */}
      <div
        className={`relative z-20 flex items-center justify-between px-6 py-3.5 select-none transition-opacity duration-300 ${
          controlsVisible ? 'opacity-100' : 'opacity-0 pointer-events-none'
        }`}
      >
        <button
          type="button"
          onClick={onClose}
          className="inline-flex items-center gap-2 px-3.5 py-2 text-xs sm:text-sm font-medium rounded-lg bg-black/45 text-slate-50 hover:bg-black/65 backdrop-blur-md cursor-pointer whitespace-nowrap"
        >
          <ArrowLeft className="w-4 h-4" aria-hidden="true" />
          <span>Quay lại</span>
        </button>

        {isEditingText ? (
          <div className="flex items-center gap-2.5 px-3.5 py-1.5 rounded-lg bg-blue-600 text-white text-xs font-semibold shadow-lg">
            <span>Đang sửa chữ — bôi đen đoạn chữ để đổi màu, cỡ, font riêng</span>
            <button
              type="button"
              onClick={() => {
                setIsEditingText(false);
                resetSelection();
              }}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-[#0D1016] text-slate-50 hover:bg-[#1E2532] cursor-pointer whitespace-nowrap"
            >
              <Check className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Xong</span>
            </button>
          </div>
        ) : (
          <div className="flex items-center gap-2 px-3.5 py-1.5 rounded-lg bg-black/40 text-xs text-[#D7DCE4] backdrop-blur-md">
            <span className="truncate max-w-[300px] hidden sm:inline">
              {sermon.title}
            </span>
            <span aria-hidden="true" className="hidden sm:inline opacity-50">
              ·
            </span>
            <span className="font-mono tabular-nums">
              Trang {activeSlide.index} / {slides.length}
            </span>
          </div>
        )}
      </div>

      {/* PowerPoint-style per-selection formatting bar (shown in direct edit mode) */}
      {isEditingText && (
        <div className="relative z-30 flex justify-center px-4 pb-2">
          <SelectionFormatToolbar
            selection={selectionState}
            onApplyStyle={handleApplySelectionStyle}
            onClearFormatting={handleClearSelectionStyle}
          />
        </div>
      )}

      {/* Main Full-Screen Slide Canvas (flow / edit mode only) */}
      {useExactLayout ? (
        <div className="flex-1 pointer-events-none" aria-hidden="true" />
      ) : (
      <main
        style={{
          paddingLeft: `${paddingX}%`,
          paddingRight: `${paddingX}%`,
          paddingTop: `${paddingY}%`,
          paddingBottom: showStyleEditor ? '1rem' : `${Math.max(paddingY, 8)}%`,
        }}
        className={`relative z-10 flex-1 flex justify-center ${
          deckZoom > 1.25 ? 'items-start' : verticalAlignClass
        } overflow-y-auto overflow-x-auto`}
      >
        <div
          style={{
            fontFamily: fontStack,
            letterSpacing: letterSpacing ? `${letterSpacing}px` : undefined,
            textShadow: textShadowCss,
            zoom: deckZoom !== 1 ? deckZoom : undefined,
          }}
          className={`${widthClass} ${deckZoom > 1.25 ? 'my-auto' : ''} space-y-5 ${alignClass}`}
        >
          {isEditingText ? (
            <RichEditableField
              ref={titleEditRef}
              autoFocus
              ariaLabel="Sửa tiêu đề trực tiếp trên trang"
              value={activeSlide.title}
              onChange={(html) => {
                activeFieldRef.current = { type: 'title' };
                onUpdateSlideContent(activeSlide.index, { title: html });
              }}
              onSelectionChange={(snap) => {
                if (snap.hasSelection) activeFieldRef.current = { type: 'title' };
                setSelectionState(snap);
              }}
              style={{
                color: titleColor,
                fontSize: activeStyle?.titleSizePx
                  ? `${activeStyle.titleSizePx}px`
                  : undefined,
                fontWeight: (activeStyle?.titleBold ?? true) ? 700 : 400,
                fontStyle: activeStyle?.titleItalic ? 'italic' : 'normal',
                textDecorationLine: activeStyle?.titleUnderline ? 'underline' : undefined,
                textTransform: activeStyle?.titleUppercase ? 'uppercase' : undefined,
                lineHeight: Math.min(1.5, Math.max(1.05, lineHeight - 0.15)),
              }}
              className={`w-full rounded-lg border-2 border-dashed border-[#D4AE58]/80 bg-black/15 px-3 py-1.5 focus:border-[#D4AE58] tracking-tight select-text cursor-text ${alignClass} ${
                !titleColor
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
            />
          ) : (
            <h1
              data-copyable="true"
              onDoubleClick={() => {
                setIsEditingText(true);
                setControlsVisible(true);
              }}
              title="Bôi đen để sao chép · Bấm đúp để sửa chữ trực tiếp"
              style={{
                color: titleColor,
                fontSize: activeStyle?.titleSizePx
                  ? `${activeStyle.titleSizePx}px`
                  : undefined,
                fontWeight: (activeStyle?.titleBold ?? true) ? 700 : 400,
                fontStyle: activeStyle?.titleItalic ? 'italic' : 'normal',
                textDecorationLine: activeStyle?.titleUnderline ? 'underline' : undefined,
                textTransform: activeStyle?.titleUppercase ? 'uppercase' : undefined,
                lineHeight: Math.min(1.5, Math.max(1.05, lineHeight - 0.15)),
              }}
              className={`tracking-tight text-balance select-text cursor-text ${
                !titleColor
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
            >
              {renderRichText(activeSlide.title)}
            </h1>
          )}

          {isEditingText ? (
            <div className="space-y-3 w-full">
              {activeSlide.body.map((line, idx) => (
                <div key={idx} className="group relative flex items-start gap-2">
                  <RichEditableField
                    ref={(handle) => {
                      bodyEditRefs.current[idx] = handle;
                    }}
                    ariaLabel={`Sửa dòng nội dung ${idx + 1}`}
                    value={line}
                    onChange={(html) => {
                      activeFieldRef.current = { type: 'body', idx };
                      const nextBody = [...activeSlide.body];
                      nextBody[idx] = html;
                      onUpdateSlideContent(activeSlide.index, { body: nextBody });
                    }}
                    onSelectionChange={(snap) => {
                      if (snap.hasSelection) {
                        activeFieldRef.current = { type: 'body', idx };
                      }
                      setSelectionState(snap);
                    }}
                    style={{
                      color: bodyColor,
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
                    className={`w-full rounded-lg border border-dashed border-[#D4AE58]/65 bg-black/15 px-3 py-1.5 focus:border-[#D4AE58] select-text cursor-text ${alignClass} ${
                      !bodyColor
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
                  />
                  <button
                    type="button"
                    aria-label={`Xóa dòng ${idx + 1}`}
                    onClick={() => {
                      const nextBody = activeSlide.body.filter((_, i) => i !== idx);
                      onUpdateSlideContent(activeSlide.index, { body: nextBody });
                    }}
                    className="mt-2 p-1.5 rounded-lg bg-black/50 text-rose-300 hover:bg-rose-600 hover:text-white transition-colors cursor-pointer shrink-0"
                  >
                    <Trash2 className="w-4 h-4" aria-hidden="true" />
                  </button>
                </div>
              ))}
              <div className={`flex ${flexAlignClass}`} style={{ textShadow: 'none' }}>
                <button
                  type="button"
                  onClick={() =>
                    onUpdateSlideContent(activeSlide.index, {
                      body: [...activeSlide.body, ''],
                    })
                  }
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-dashed border-[#D4AE58]/75 bg-black/45 text-[#E3C170] hover:bg-black/70 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Thêm dòng nội dung</span>
                </button>
              </div>
            </div>
          ) : (
            activeSlide.body.length > 0 && (
              <div
                data-copyable="true"
                onDoubleClick={() => {
                  setIsEditingText(true);
                  setControlsVisible(true);
                }}
                title="Bôi đen để sao chép · Bấm đúp để sửa chữ trực tiếp"
                className="space-y-4 w-full select-text cursor-text"
              >
                {activeSlide.body.map((line, idx) => (
                  <p
                    key={idx}
                    style={{
                      color: bodyColor,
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
                      !bodyColor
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
                    {renderRichText(line)}
                  </p>
                ))}
              </div>
            )
          )}
        </div>
      </main>
      )}

      {/* Live PowerPoint Editor Ribbon Overlay */}
      {showStyleEditor && (
        <div className="relative z-30 mx-auto mb-2.5 flex justify-center px-4">
          <SlideStyleToolbar
            variant="overlay"
            slide={activeSlide}
            totalSlides={slides.length}
            hasBackgroundImage={Boolean(slideBgUrl)}
            deckMediaRefs={sermon.mediaRefs}
            mediaUrls={mediaUrls}
            onUpdateStyle={(patch) => onUpdateSlideStyle(activeSlide.index, patch)}
            onUpdateContent={(patch) => onUpdateSlideContent(activeSlide.index, patch)}
            onAddSlideAfter={() => {
              onAddSlideAfter(activeSlide.index);
              setSlideIdx((i) => i + 1);
            }}
            onDuplicateSlide={() => {
              onDuplicateSlide(activeSlide.index);
              setSlideIdx((i) => i + 1);
            }}
            onDeleteSlide={() => onDeleteSlide(activeSlide.index)}
            onApplyAll={() => onApplySlideStyleAll(activeStyle ?? {})}
            onResetStyle={() => onResetSlideStyle(activeSlide.index)}
            onReplaceBackgroundImage={(file) =>
              onReplaceSlideBackground(activeSlide.index, file)
            }
            onRemoveBackground={() => onRemoveSlideBackground(activeSlide.index)}
            onClose={() => setShowStyleEditor(false)}
          />
        </div>
      )}

      {/* Speaker Notes Drawer */}
      {showNotes && !showStyleEditor && (
        <div className="relative z-30 mx-auto mb-3 w-full max-w-4xl px-6">
          <div className="rounded-xl bg-black/75 border border-white/15 backdrop-blur-xl px-5 py-4 text-sm text-[#ECEAE3] space-y-1.5">
            <p className="text-xs font-semibold text-[#E3C170]">
              Ghi chú diễn giả — Trang {activeSlide.index}
            </p>
            {activeSlide.notes ? (
              <p className="leading-relaxed whitespace-pre-line">
                {renderLinkedText(activeSlide.notes)}
              </p>
            ) : (
              <p className="text-xs text-[#9CA3AF]">
                Trang này không có ghi chú diễn giả.
              </p>
            )}
          </div>
        </div>
      )}

      {/* Floating Bottom Dock */}
      <div
        className={`relative z-20 flex justify-center pb-5 px-4 transition-opacity duration-300 ${
          controlsVisible ? 'opacity-100' : 'opacity-0 pointer-events-none'
        }`}
      >
        <div className="flex flex-wrap items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-black/60 border border-white/12 backdrop-blur-xl text-[#ECEAE3]">
          <button
            type="button"
            disabled={slideIdx === 0}
            onClick={goPrev}
            aria-label="Trang trước"
            className="p-2 rounded-lg hover:bg-white/12 disabled:opacity-30 cursor-pointer disabled:cursor-not-allowed"
          >
            <ChevronLeft className="w-4 h-4" aria-hidden="true" />
          </button>
          <span className="font-mono text-xs tabular-nums px-1.5 text-[#D7DCE4]">
            {slideIdx + 1} / {slides.length}
          </span>
          <button
            type="button"
            disabled={slideIdx === slides.length - 1}
            onClick={goNext}
            aria-label="Trang tiếp theo"
            className="p-2 rounded-lg hover:bg-white/12 disabled:opacity-30 cursor-pointer disabled:cursor-not-allowed"
          >
            <ChevronRight className="w-4 h-4" aria-hidden="true" />
          </button>

          <span aria-hidden="true" className="h-5 w-px bg-white/15 mx-1" />

          <ZoomControl scale={deckZoom} onChange={setDeckZoom} />

          <span aria-hidden="true" className="h-5 w-px bg-white/15 mx-1" />

          <TranslationSwitch
            value={translation}
            onChange={onChangeTranslation}
            variant="overlay"
          />

          <span aria-hidden="true" className="h-5 w-px bg-white/15 mx-1" />

          <button
            type="button"
            onClick={() => {
              setIsEditingText((v) => !v);
              setControlsVisible(true);
            }}
            aria-label={isEditingText ? 'Xong sửa chữ' : 'Sửa chữ trực tiếp trên trang'}
            aria-pressed={isEditingText}
            title="Sửa chữ trực tiếp trên màn chiếu (T hoặc bấm đúp vào chữ)"
            className={`inline-flex items-center gap-1.5 px-2.5 py-2 text-xs font-medium rounded-lg transition-colors cursor-pointer whitespace-nowrap ${
              isEditingText
                ? 'bg-blue-600 text-white'
                : 'hover:bg-white/12'
            }`}
          >
            {isEditingText ? (
              <Check className="w-4 h-4" aria-hidden="true" />
            ) : (
              <Pencil className="w-4 h-4" aria-hidden="true" />
            )}
            <span className="hidden sm:inline">{isEditingText ? 'Xong' : 'Sửa chữ'}</span>
          </button>

          {hasExactLayout && (
            <button
              type="button"
              onClick={() => {
                setIsEditingText(false);
                setShowStyleEditor(false);
                onUpdateSlideStyle(activeSlide.index, {
                  layoutMode: (activeStyle?.layoutMode ?? 'exact') === 'exact' ? 'flow' : 'exact',
                });
                setControlsVisible(true);
              }}
              aria-label="Chuyển đổi bố cục gốc PowerPoint và chế độ chữ"
              aria-pressed={(activeStyle?.layoutMode ?? 'exact') === 'exact'}
              title="Bật/tắt chế độ hiển thị y chang bố cục PowerPoint gốc"
              className={`inline-flex items-center gap-1.5 px-2.5 py-2 text-xs font-medium rounded-lg transition-colors cursor-pointer whitespace-nowrap ${
                (activeStyle?.layoutMode ?? 'exact') === 'exact'
                  ? 'bg-emerald-600 text-white'
                  : 'hover:bg-white/12'
              }`}
            >
              <LayoutTemplate className="w-4 h-4" aria-hidden="true" />
              <span className="hidden sm:inline">
                {(activeStyle?.layoutMode ?? 'exact') === 'exact' ? 'Bố cục gốc' : 'Chế độ chữ'}
              </span>
            </button>
          )}

          <button
            type="button"
            onClick={() => {
              setShowStyleEditor((v) => !v);
              setShowNotes(false);
              setControlsVisible(true);
            }}
            aria-label="Định dạng chữ và nền"
            aria-pressed={showStyleEditor}
            title="Chỉnh chữ, khung, nền và nội dung (E)"
            className={`inline-flex items-center gap-1.5 px-2.5 py-2 text-xs font-medium rounded-lg transition-colors cursor-pointer whitespace-nowrap ${
              showStyleEditor
                ? 'bg-blue-600 text-white'
                : 'hover:bg-white/12'
            }`}
          >
            <Palette className="w-4 h-4" aria-hidden="true" />
            <span className="hidden sm:inline">Định dạng</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setShowNotes((v) => !v);
              setShowStyleEditor(false);
              setControlsVisible(true);
            }}
            aria-label="Ẩn/hiện ghi chú diễn giả"
            aria-pressed={showNotes}
            className={`p-2 rounded-lg transition-colors cursor-pointer ${
              showNotes ? 'bg-blue-600 text-white' : 'hover:bg-white/12'
            }`}
          >
            <StickyNote className="w-4 h-4" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={() => setBlankMode((m) => (m === 'black' ? 'none' : 'black'))}
            aria-label="Bật màn đen"
            aria-pressed={blankMode === 'black'}
            className={`p-2 rounded-lg transition-colors cursor-pointer ${
              blankMode === 'black' ? 'bg-blue-600 text-white' : 'hover:bg-white/12'
            }`}
          >
            <Moon className="w-4 h-4" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={() => setBlankMode((m) => (m === 'white' ? 'none' : 'white'))}
            aria-label="Bật màn trắng"
            aria-pressed={blankMode === 'white'}
            className={`p-2 rounded-lg transition-colors cursor-pointer ${
              blankMode === 'white' ? 'bg-blue-600 text-white' : 'hover:bg-white/12'
            }`}
          >
            <Sun className="w-4 h-4" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={() => void toggleFullscreen()}
            aria-label="Toàn màn hình trình duyệt"
            className="p-2 rounded-lg hover:bg-white/12 cursor-pointer"
          >
            {isFullscreen ? (
              <Minimize2 className="w-4 h-4" aria-hidden="true" />
            ) : (
              <Maximize2 className="w-4 h-4" aria-hidden="true" />
            )}
          </button>
        </div>
      </div>
    </div>
  );
}

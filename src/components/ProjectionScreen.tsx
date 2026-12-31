import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import {
  ArrowLeft,
  BookOpen,
  ChevronLeft,
  ChevronRight,
  Eye,
  EyeOff,
  Image as ImageIcon,
  Maximize2,
  Minimize2,
  Moon,
  Search,
  Sun,
} from 'lucide-react';
import { BACKDROP_OPTIONS } from '../data/backdrops';
import { useCustomBackdrops } from '../context/CustomBackdropContext';
import type {
  BackdropId,
  BibleTranslation,
  ParsedReference,
  ProjectionSettings,
  ResolvedPassage,
} from '../types/bible';
import { chunkVersesIntoSlides, parseBibleReference } from '../utils/bibleParser';
import {
  computeBibleRefFontSize,
  resolveBiblePaddingPercent,
  resolveBibleWidthClass,
  sanitizeHexColor,
  stepFontScale,
} from '../utils/slideStyles';
import { CustomBackdropManager } from './CustomBackdropManager';
import { TranslationSwitch } from './TranslationSwitch';
import { ZoomControl } from './ZoomControl';

interface ProjectionScreenProps {
  passage: ResolvedPassage | null;
  loading: boolean;
  error: string | null;
  requestedLabel: string;
  settings: ProjectionSettings;
  translation: BibleTranslation;
  contextRefs: ParsedReference[];
  currentRefLabel: string | null;
  backLabel?: string;
  onChangeTranslation: (translation: BibleTranslation) => void;
  onUpdateSettings: (patch: Partial<ProjectionSettings>) => void;
  onNavigateReference: (ref: ParsedReference) => void;
  onExpandWholeChapter: () => void;
  onClose: () => void;
}

export function ProjectionScreen({
  passage,
  loading,
  error,
  requestedLabel,
  settings,
  translation,
  contextRefs,
  currentRefLabel,
  backLabel,
  onChangeTranslation,
  onUpdateSettings,
  onNavigateReference,
  onExpandWholeChapter,
  onClose,
}: ProjectionScreenProps) {
  const [slideIndex, setSlideIndex] = useState(0);
  const [blackout, setBlackout] = useState(false);
  const [whiteout, setWhiteout] = useState(false);
  const [hideText, setHideText] = useState(false);
  const [controlsVisible, setControlsVisible] = useState(true);
  const [showBackdrops, setShowBackdrops] = useState(false);
  const [showJumpInput, setShowJumpInput] = useState(false);
  const [jumpQuery, setJumpQuery] = useState('');
  const [jumpError, setJumpError] = useState('');
  const [isFullscreen, setIsFullscreen] = useState(false);

  const idleTimerRef = useRef<number | null>(null);
  const jumpInputRef = useRef<HTMLInputElement>(null);

  const { resolveBackdrop } = useCustomBackdrops();
  const backdrop = resolveBackdrop(settings.backdropId);

  const slides = useMemo(() => {
    if (!passage) return [];
    return chunkVersesIntoSlides(passage.verses, settings.versesPerSlide);
  }, [passage, settings.versesPerSlide]);

  // Reset slide position whenever passage changes
  useEffect(() => {
    setSlideIndex(0);
    setBlackout(false);
    setWhiteout(false);
  }, [passage?.reference.canonicalLabel, passage?.verses.length]);

  useEffect(() => {
    if (slideIndex >= slides.length && slides.length > 0) {
      setSlideIndex(slides.length - 1);
    }
  }, [slides.length, slideIndex]);

  // Auto-hide bottom floating bar gently on idle mouse (keeps accessible on touch/focus)
  const bumpControls = useCallback(() => {
    setControlsVisible(true);
    if (idleTimerRef.current) {
      window.clearTimeout(idleTimerRef.current);
    }
    idleTimerRef.current = window.setTimeout(() => {
      if (!showBackdrops && !showJumpInput) {
        setControlsVisible(false);
      }
    }, 3800);
  }, [showBackdrops, showJumpInput]);

  useEffect(() => {
    bumpControls();
    return () => {
      if (idleTimerRef.current) {
        window.clearTimeout(idleTimerRef.current);
      }
    };
  }, [bumpControls]);

  useEffect(() => {
    if (showJumpInput) {
      jumpInputRef.current?.focus();
    }
  }, [showJumpInput]);

  const currentSlide = slides[slideIndex] ?? [];

  const slideLabel = useMemo(() => {
    if (!passage) return requestedLabel;
    const viName = passage.reference.bookName;
    const edeName = passage.reference.edeBookName;
    const ch = passage.reference.chapter;

    let verseSuffix = '';
    if (currentSlide.length > 0) {
      const first = currentSlide[0].verse;
      const last = currentSlide[currentSlide.length - 1].verse;
      verseSuffix = first === last ? `:${first}` : `:${first}-${last}`;
    } else if (!passage.reference.isWholeChapter) {
      return translation === 'ede'
        ? passage.reference.edeCanonicalLabel
        : translation === 'bilingual'
          ? `${passage.reference.canonicalLabel} · ${passage.reference.edeCanonicalLabel}`
          : passage.reference.canonicalLabel;
    }

    if (translation === 'ede') {
      return `${edeName} ${ch}${verseSuffix}`;
    }
    if (translation === 'bilingual') {
      return `${viName} ${ch}${verseSuffix} · ${edeName} ${ch}${verseSuffix}`;
    }
    return `${viName} ${ch}${verseSuffix}`;
  }, [passage, currentSlide, requestedLabel, translation]);

  const currentRefIndex = useMemo(() => {
    if (!currentRefLabel || contextRefs.length === 0) return -1;
    return contextRefs.findIndex((r) => r.canonicalLabel === currentRefLabel);
  }, [contextRefs, currentRefLabel]);

  const goPrevSlide = useCallback(() => {
    if (slideIndex > 0) {
      setSlideIndex((i) => i - 1);
    } else if (currentRefIndex > 0) {
      onNavigateReference(contextRefs[currentRefIndex - 1]);
    }
  }, [slideIndex, currentRefIndex, contextRefs, onNavigateReference]);

  const goNextSlide = useCallback(() => {
    if (slideIndex < slides.length - 1) {
      setSlideIndex((i) => i + 1);
    } else if (currentRefIndex >= 0 && currentRefIndex < contextRefs.length - 1) {
      onNavigateReference(contextRefs[currentRefIndex + 1]);
    }
  }, [slideIndex, slides.length, currentRefIndex, contextRefs, onNavigateReference]);

  const toggleFullscreen = useCallback(async () => {
    try {
      if (!document.fullscreenElement) {
        await document.documentElement.requestFullscreen();
        setIsFullscreen(true);
      } else {
        await document.exitFullscreen();
        setIsFullscreen(false);
      }
    } catch {
      // Ignore fullscreen denial inside restricted iframes
    }
  }, []);

  useEffect(() => {
    const onFsChange = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  // Keyboard shortcuts for sanctuary operator
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isTyping =
        target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA');

      if (e.key === 'Escape') {
        if (showJumpInput) {
          setShowJumpInput(false);
          setJumpError('');
          return;
        }
        if (showBackdrops) {
          setShowBackdrops(false);
          return;
        }
        onClose();
        return;
      }

      if (isTyping) return;
      bumpControls();

      if (e.key === 'ArrowRight' || e.key === ' ') {
        e.preventDefault();
        goNextSlide();
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        goPrevSlide();
      } else if (e.key.toLowerCase() === 'b') {
        setWhiteout(false);
        setBlackout((v) => !v);
      } else if (e.key.toLowerCase() === 'w') {
        setBlackout(false);
        setWhiteout((v) => !v);
      } else if (e.key.toLowerCase() === 'c') {
        setHideText((v) => !v);
      } else if (e.key.toLowerCase() === 'f') {
        void toggleFullscreen();
      } else if (e.key === '+' || e.key === '=') {
        onUpdateSettings({
          fontScale: stepFontScale(settings.fontScale, 'in'),
        });
      } else if (e.key === '-') {
        onUpdateSettings({
          fontScale: stepFontScale(settings.fontScale, 'out'),
        });
      } else if (e.key === '0') {
        onUpdateSettings({ fontScale: 1 });
      } else if (e.key === '/') {
        e.preventDefault();
        setShowJumpInput(true);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    goNextSlide,
    goPrevSlide,
    onClose,
    onUpdateSettings,
    settings.fontScale,
    showBackdrops,
    showJumpInput,
    toggleFullscreen,
    bumpControls,
  ]);

  const handleJumpSubmit = (e: FormEvent) => {
    e.preventDefault();
    const parsed = parseBibleReference(jumpQuery);
    if (!parsed) {
      setJumpError('Không nhận ra địa chỉ. Ví dụ: Giăng 3:16, Rm 8:28');
      return;
    }
    setJumpError('');
    setJumpQuery('');
    setShowJumpInput(false);
    onNavigateReference(parsed);
  };

  // Compute optimal readable font size based on total characters on slide (including secondary bilingual text)
  const totalChars = currentSlide.reduce(
    (sum, v) => sum + v.text.length + (translation === 'bilingual' ? (v.secondaryText?.length ?? 0) : 0),
    0
  );
  const baseRem =
    totalChars < 95
      ? 3.15
      : totalChars < 175
        ? 2.65
        : totalChars < 280
          ? 2.2
          : totalChars < 430
            ? 1.85
            : totalChars < 640
              ? 1.55
              : 1.35;

  const computedFontSize = `clamp(1.1rem, ${(baseRem * settings.fontScale * 0.92).toFixed(2)}vw + 0.55rem, ${(baseRem * settings.fontScale).toFixed(2)}rem)`;
  const computedRefFontSize = computeBibleRefFontSize(
    settings.fontScale,
    settings.bibleRefScale
  );

  const isLightTheme = backdrop.isLight && !blackout;
  const textColor = isLightTheme ? 'text-[#18191D]' : 'text-[#F6F3EC]';
  const secondaryTextColor = isLightTheme ? 'text-[#3F434B]' : 'text-[#E7E2D4]/90';
  const refColor = isLightTheme ? 'text-[#846114]' : 'text-[#E3C170]';
  const refShadow = isLightTheme ? '' : 'drop-shadow-[0_2px_12px_rgba(0,0,0,0.48)]';
  const creditColor = isLightTheme ? 'text-[#5A5E66]' : 'text-[#C6C9D0]/85';
  const customBibleTextColor = sanitizeHexColor(settings.bibleTextColor);
  const customBibleRefColor = sanitizeHexColor(settings.bibleRefColor);
  const alignClass =
    settings.textAlign === 'left'
      ? 'text-left'
      : settings.textAlign === 'right'
        ? 'text-right'
        : 'text-center';
  const justifyClass =
    settings.textAlign === 'left'
      ? 'justify-start'
      : settings.textAlign === 'right'
        ? 'justify-end'
        : 'justify-center';
  const bibleWidthClass = resolveBibleWidthClass(settings.bibleContentWidth);
  const biblePaddingX = resolveBiblePaddingPercent(
    settings.bibleContentWidth,
    settings.biblePaddingX
  );
  const bibleIsFull = settings.bibleContentWidth === 'full';

  const canGoPrev = slideIndex > 0 || currentRefIndex > 0;
  const canGoNext =
    slideIndex < slides.length - 1 ||
    (currentRefIndex >= 0 && currentRefIndex < contextRefs.length - 1);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Màn chiếu Kinh Thánh: ${slideLabel}`}
      data-testid="projection-screen"
      onMouseMove={bumpControls}
      onClick={bumpControls}
      className={`fixed inset-0 z-50 flex flex-col justify-center overflow-hidden ${backdrop.bgClass} animate-backdrop-fade`}
    >
      {/* Background photograph */}
      {backdrop.imageUrl && (
        <img
          src={backdrop.imageUrl}
          alt=""
          aria-hidden="true"
          referrerPolicy="no-referrer"
          className="absolute inset-0 w-full h-full object-cover object-center pointer-events-none"
        />
      )}

      {/* Measured contrast scrim for crisp readability */}
      {backdrop.imageUrl && !backdrop.isLight && settings.scrimOpacity > 0 && (
        <div
          aria-hidden="true"
          className="absolute inset-0 pointer-events-none"
          style={{
            background: `linear-gradient(180deg, rgba(8,10,14,${Math.min(0.92, settings.scrimOpacity / 100 + 0.14)}) 0%, rgba(8,10,14,${Math.min(0.9, settings.scrimOpacity / 100 + 0.06)}) 50%, rgba(8,10,14,${Math.min(0.94, settings.scrimOpacity / 100 + 0.2)}) 100%)`,
          }}
        />
      )}

      {/* Blackout / Whiteout screens */}
      {blackout && (
        <div
          aria-label="Đang bật màn đen"
          className="absolute inset-0 z-20 bg-black animate-backdrop-fade"
        />
      )}
      {whiteout && (
        <div
          aria-label="Đang bật màn trắng"
          className="absolute inset-0 z-20 bg-[#FCFBF7] animate-backdrop-fade"
        />
      )}

      {/* Top quiet header (shows reference context on hover/active) */}
      <div
        className={`relative z-10 flex items-center justify-between px-6 md:px-10 pt-6 pb-2 select-none transition-opacity duration-200 ${
          controlsVisible ? 'opacity-100' : 'opacity-0 pointer-events-none'
        }`}
      >
        <button
          type="button"
          onClick={onClose}
          className={`inline-flex items-center gap-2 px-3.5 py-2 text-sm font-medium rounded-lg backdrop-blur-md transition-colors cursor-pointer ${
            isLightTheme
              ? 'bg-black/8 text-[#1C1D20] hover:bg-black/14'
              : 'bg-black/45 text-slate-50 hover:bg-black/65 border border-white/12'
          }`}
        >
          <ArrowLeft className="w-4 h-4" aria-hidden="true" />
          <span>{backLabel ?? 'Quay lại'}</span>
        </button>

        {passage && !passage.reference.isWholeChapter && (
          <button
            type="button"
            onClick={onExpandWholeChapter}
            className={`inline-flex items-center gap-2 px-3.5 py-2 text-sm font-medium rounded-lg backdrop-blur-md transition-colors cursor-pointer ${
              isLightTheme
                ? 'bg-black/8 text-[#1C1D20] hover:bg-black/14'
                : 'bg-black/45 text-slate-50 hover:bg-black/65 border border-white/12'
            }`}
          >
            <BookOpen className="w-4 h-4" aria-hidden="true" />
            <span>Mở cả chương {passage.reference.chapter}</span>
          </button>
        )}
      </div>

      {/* Main scripture projection stage */}
      <main
        style={{
          paddingLeft: `${biblePaddingX}%`,
          paddingRight: `${biblePaddingX}%`,
        }}
        className={`relative z-10 flex-1 flex flex-col ${
          bibleIsFull ? 'py-3 sm:py-5' : 'py-8'
        } overflow-y-auto overflow-x-auto transition-opacity duration-200 ${
          hideText || blackout || whiteout ? 'opacity-0' : 'opacity-100'
        }`}
      >
        <div className={`w-full ${bibleWidthClass} mx-auto my-auto ${alignClass}`}>
          {loading ? (
            <div className="space-y-4">
              <p className={`font-serif text-2xl md:text-3xl font-bold tracking-tight ${refColor} ${refShadow}`}>
                {requestedLabel}
              </p>
              <p className={`text-xl md:text-2xl ${textColor} opacity-80`}>
                Đang mở câu Kinh Thánh…
              </p>
            </div>
          ) : error ? (
            <div className="space-y-4 max-w-xl mx-auto">
              <p className={`font-serif text-2xl md:text-3xl font-bold tracking-tight ${refColor} ${refShadow}`}>
                {requestedLabel}
              </p>
              <p className={`text-xl ${textColor}`}>{error}</p>
              <button
                type="button"
                onClick={onClose}
                className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-lg bg-blue-600 text-white hover:bg-blue-700 transition-colors cursor-pointer"
              >
                {backLabel ?? 'Quay lại'}
              </button>
            </div>
          ) : passage ? (
            <div key={`${passage.reference.canonicalLabel}-${slideIndex}`} className="animate-projection-in space-y-6 md:space-y-8">
              {/* Full Scripture Verse Text */}
              <div
                data-copyable="true"
                style={{
                  fontSize: computedFontSize,
                  lineHeight: bibleIsFull ? 1.38 : 1.48,
                  color: customBibleTextColor,
                }}
                className={`${settings.fontFamily === 'serif' ? 'font-serif' : 'font-sans'} font-normal tracking-[-0.005em] ${!customBibleTextColor ? textColor : ''} drop-shadow-[0_2px_18px_rgba(0,0,0,0.45)] space-y-4 select-text cursor-text`}
              >
                {currentSlide.map((v) => (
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
                        style={{ color: customBibleTextColor }}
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

              {/* Clean Scripture Reference Attribution */}
              <div
                data-copyable="true"
                className={`flex flex-wrap items-center gap-x-4 gap-y-1.5 pt-1 select-text cursor-text ${justifyClass}`}
              >
                <span
                  data-testid="bible-reference-title"
                  style={{ fontSize: computedRefFontSize, color: customBibleRefColor }}
                  className={`font-serif font-bold leading-tight tracking-tight ${!customBibleRefColor ? refColor : ''} ${refShadow}`}
                >
                  {slideLabel}
                </span>
                {settings.showTranslationCredit && (
                  <>
                    <span aria-hidden="true" className={`text-lg ${creditColor}`}>
                      ·
                    </span>
                    <span className={`text-base md:text-lg font-medium ${creditColor}`}>
                      {passage.translationLabel}
                    </span>
                  </>
                )}
              </div>
            </div>
          ) : null}
        </div>
      </main>

      {/* Subtle backdrop picker popover */}
      {showBackdrops && (
        <div
          className="fixed bottom-24 left-1/2 -translate-x-1/2 z-40 w-[min(94vw,600px)] max-h-[70vh] overflow-y-auto p-4 rounded-xl bg-[#0F172A]/95 border border-white/15 backdrop-blur-xl shadow-2xl text-slate-50 space-y-3.5"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="flex items-center justify-between">
            <span className="text-sm font-medium">Chọn phông nền trình chiếu</span>
            <button
              type="button"
              onClick={() => setShowBackdrops(false)}
              className="text-xs text-[#98A0AE] hover:text-white cursor-pointer"
            >
              Đóng
            </button>
          </div>
          <div className="grid grid-cols-3 gap-2.5">
            {BACKDROP_OPTIONS.map((opt) => {
              const selected = opt.id === settings.backdropId;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => {
                    onUpdateSettings({
                      backdropId: opt.id as BackdropId,
                      scrimOpacity: opt.defaultScrim,
                    });
                  }}
                  className={`group relative h-16 rounded-lg overflow-hidden border text-left p-2 flex items-end transition-all cursor-pointer ${
                    selected
                      ? 'border-[#D4AE58] ring-1 ring-[#D4AE58]'
                      : 'border-white/15 hover:border-white/40'
                  } ${opt.bgClass}`}
                >
                  {opt.imageUrl && (
                    <img
                      src={opt.imageUrl}
                      alt=""
                      aria-hidden="true"
                      referrerPolicy="no-referrer"
                      className="absolute inset-0 w-full h-full object-cover"
                    />
                  )}
                  <span
                    aria-hidden="true"
                    className={`absolute inset-0 ${
                      opt.isLight ? 'bg-black/5' : 'bg-gradient-to-t from-black/80 to-transparent'
                    }`}
                  />
                  <span
                    className={`relative text-xs font-medium leading-none ${
                      opt.isLight ? 'text-[#1C1D20]' : 'text-white'
                    }`}
                  >
                    {opt.label}
                  </span>
                </button>
              );
            })}
          </div>

          <CustomBackdropManager
            variant="compact"
            selectedId={settings.backdropId}
            onSelect={(opt) => {
              onUpdateSettings({
                backdropId: opt.id as BackdropId,
                scrimOpacity: opt.defaultScrim,
              });
            }}
          />
        </div>
      )}

      {/* Live Quick Jump Input popover */}
      {showJumpInput && (
        <form
          onSubmit={handleJumpSubmit}
          onClick={(e) => e.stopPropagation()}
          className="fixed bottom-24 left-1/2 -translate-x-1/2 z-40 w-[min(92vw,420px)] p-3 rounded-xl bg-[#0F172A]/95 border border-white/15 backdrop-blur-xl shadow-2xl text-slate-50 space-y-2"
        >
          <div className="flex items-center gap-2">
            <Search className="w-4 h-4 text-[#D4AE58] shrink-0" aria-hidden="true" />
            <input
              ref={jumpInputRef}
              type="text"
              value={jumpQuery}
              onChange={(e) => {
                setJumpQuery(e.target.value);
                if (jumpError) setJumpError('');
              }}
              placeholder="Gõ địa chỉ Kinh Thánh (VD: Phi-líp 4:13)"
              className="flex-1 bg-transparent text-sm text-white placeholder:text-[#8E96A4] outline-none"
            />
            <button
              type="submit"
              className="px-3 py-1.5 text-xs font-medium rounded-md bg-blue-600 text-white hover:bg-blue-700 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Chiếu
            </button>
          </div>
          {jumpError && <p className="text-xs text-[#F97066]">{jumpError}</p>}
        </form>
      )}

      {/* Bottom Floating Sanctuary Control Dock */}
      <div
        onClick={(e) => e.stopPropagation()}
        className={`relative z-30 flex items-center justify-center px-4 pb-6 pt-2 transition-opacity duration-200 ${
          controlsVisible || showBackdrops || showJumpInput
            ? 'opacity-100'
            : 'opacity-0 pointer-events-none'
        }`}
      >
        <div className="flex flex-wrap items-center justify-center gap-1 px-2.5 py-1.5 rounded-xl bg-[#0D1016]/82 border border-white/12 backdrop-blur-xl text-slate-50 shadow-2xl">
          <button
            type="button"
            onClick={goPrevSlide}
            disabled={!canGoPrev}
            aria-label="Trang trước"
            className="p-2 rounded-lg hover:bg-white/12 disabled:opacity-30 disabled:cursor-not-allowed transition-colors cursor-pointer"
          >
            <ChevronLeft className="w-4 h-4" aria-hidden="true" />
          </button>

          <span className="px-2 text-xs font-mono tabular-nums text-[#D7DCE4] whitespace-nowrap">
            {slides.length > 0 ? `${slideIndex + 1} / ${slides.length}` : '0 / 0'}
          </span>

          <button
            type="button"
            onClick={goNextSlide}
            disabled={!canGoNext}
            aria-label="Trang tiếp theo"
            className="p-2 rounded-lg hover:bg-white/12 disabled:opacity-30 disabled:cursor-not-allowed transition-colors cursor-pointer"
          >
            <ChevronRight className="w-4 h-4" aria-hidden="true" />
          </button>

          <span aria-hidden="true" className="w-px h-5 bg-white/15 mx-1" />

          <ZoomControl
            scale={settings.fontScale}
            onChange={(nextScale) => onUpdateSettings({ fontScale: nextScale })}
          />

          <span aria-hidden="true" className="w-px h-5 bg-white/15 mx-1" />

          <TranslationSwitch
            value={translation}
            onChange={onChangeTranslation}
            variant="overlay"
          />

          <span aria-hidden="true" className="w-px h-5 bg-white/15 mx-1" />

          <button
            type="button"
            onClick={() => {
              setShowBackdrops(false);
              setShowJumpInput((v) => !v);
            }}
            aria-label="Tìm và chuyển nhanh địa chỉ Kinh Thánh"
            title="Chuyển nhanh địa chỉ (/)"
            className={`p-2 rounded-lg transition-colors cursor-pointer ${
              showJumpInput ? 'bg-blue-500/25 text-blue-300' : 'hover:bg-white/12'
            }`}
          >
            <Search className="w-4 h-4" aria-hidden="true" />
          </button>

          <button
            type="button"
            onClick={() => {
              setShowJumpInput(false);
              setShowBackdrops((v) => !v);
            }}
            aria-label="Đổi phông nền trình chiếu"
            title="Phông nền"
            className={`p-2 rounded-lg transition-colors cursor-pointer ${
              showBackdrops ? 'bg-blue-500/25 text-blue-300' : 'hover:bg-white/12'
            }`}
          >
            <ImageIcon className="w-4 h-4" aria-hidden="true" />
          </button>

          <button
            type="button"
            onClick={() => setHideText((v) => !v)}
            aria-label={hideText ? 'Hiện chữ' : 'Ẩn chữ'}
            title="Ẩn/hiện chữ (C)"
            className={`p-2 rounded-lg transition-colors cursor-pointer ${
              hideText ? 'bg-blue-500/25 text-blue-300' : 'hover:bg-white/12'
            }`}
          >
            {hideText ? (
              <Eye className="w-4 h-4" aria-hidden="true" />
            ) : (
              <EyeOff className="w-4 h-4" aria-hidden="true" />
            )}
          </button>

          <button
            type="button"
            onClick={() => {
              setWhiteout(false);
              setBlackout((v) => !v);
            }}
            aria-label={blackout ? 'Tắt màn đen' : 'Bật màn đen'}
            title="Màn đen (B)"
            className={`p-2 rounded-lg transition-colors cursor-pointer ${
              blackout ? 'bg-blue-500/25 text-blue-300' : 'hover:bg-white/12'
            }`}
          >
            <Moon className="w-4 h-4" aria-hidden="true" />
          </button>

          <button
            type="button"
            onClick={() => {
              setBlackout(false);
              setWhiteout((v) => !v);
            }}
            aria-label={whiteout ? 'Tắt màn trắng' : 'Bật màn trắng'}
            title="Màn trắng (W)"
            className={`p-2 rounded-lg transition-colors cursor-pointer ${
              whiteout ? 'bg-blue-500/25 text-blue-300' : 'hover:bg-white/12'
            }`}
          >
            <Sun className="w-4 h-4" aria-hidden="true" />
          </button>

          <button
            type="button"
            onClick={() => void toggleFullscreen()}
            aria-label={isFullscreen ? 'Thoát toàn màn hình' : 'Toàn màn hình trình duyệt'}
            title="Toàn màn hình (F)"
            className="p-2 rounded-lg hover:bg-white/12 transition-colors cursor-pointer"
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

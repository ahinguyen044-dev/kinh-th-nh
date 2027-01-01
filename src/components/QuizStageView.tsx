import { useEffect, useMemo, useState } from 'react';
import {
  BookOpen,
  CheckCircle2,
  Eye,
  HelpCircle,
  Lock,
  Sparkles,
  Trophy,
  X,
} from 'lucide-react';
import { useCustomBackdrops } from '../context/CustomBackdropContext';
import type { ProjectorQuizPayload } from '../types/projector';
import { getMediaBlob } from '../utils/mediaStore';
import { buildMaskedSecretTokens, getGridDimensions } from '../utils/quizLogic';

interface QuizStageViewProps {
  payload: ProjectorQuizPayload;
  interactive?: boolean; // True on Screen 1 single-screen presenter; false on passive Screen 2
  compact?: boolean; // Used for embedded preview inside QuizStudio
  onTileClick?: (tileNumber: number) => void;
  onRevealTileAnswer?: () => void;
  onOpenActiveTile?: () => void;
  onCloseActiveTile?: () => void;
  onProjectBibleRef?: (refLabel: string) => void;
}

const OPTION_LETTERS = ['A', 'B', 'C', 'D', 'E', 'F'];

const DIFFICULTY_LABELS: Record<string, string> = {
  easy: 'Dễ',
  medium: 'Trung bình',
  hard: 'Khó',
};

export function QuizStageView({
  payload,
  interactive = false,
  compact = false,
  onTileClick,
  onRevealTileAnswer,
  onOpenActiveTile,
  onCloseActiveTile,
  onProjectBibleRef,
}: QuizStageViewProps) {
  const { resolveBackdrop } = useCustomBackdrops();
  const backdrop = resolveBackdrop(payload.backdropId ?? 'worship-light');
  const [secretImgUrl, setSecretImgUrl] = useState<string | null>(null);

  useEffect(() => {
    const mediaId = payload.secretImageMediaId;
    if (!mediaId) {
      setSecretImgUrl(null);
      return;
    }
    let active = true;
    let objUrl: string | null = null;
    void getMediaBlob(mediaId).then((blob) => {
      if (!active || !blob) return;
      objUrl = URL.createObjectURL(blob);
      setSecretImgUrl(objUrl);
    });
    return () => {
      active = false;
      if (objUrl) URL.revokeObjectURL(objUrl);
    };
  }, [payload.secretImageMediaId]);

  const { cols, rows, count: totalTiles } = getGridDimensions(payload.gridLayout);
  const openedSet = useMemo(
    () => new Set(payload.openedTileNumbers),
    [payload.openedTileNumbers]
  );

  const activeTile = useMemo(
    () =>
      payload.activeTileNumber !== null
        ? payload.tiles.find((t) => t.number === payload.activeTileNumber) ?? null
        : null,
    [payload.tiles, payload.activeTileNumber]
  );

  const maskedTokens = useMemo(
    () =>
      buildMaskedSecretTokens(
        payload.secretWord ?? '',
        payload.openedTileNumbers.length,
        totalTiles,
        payload.secretWordRevealed
      ),
    [payload.secretWord, payload.openedTileNumbers.length, totalTiles, payload.secretWordRevealed]
  );

  const activeQuestion = payload.questions[payload.questionIndex] ?? null;

  const isLightBg = backdrop.isLight && !secretImgUrl;

  return (
    <div
      data-testid="quiz-stage-view"
      className={`relative w-full flex flex-col justify-between overflow-hidden select-none ${
        backdrop.bgClass
      } ${compact ? 'rounded-[16px] min-h-[420px] p-4 sm:p-5' : 'h-full px-5 sm:px-10 lg:px-14 py-6 sm:py-8'}`}
    >
      {/* Curated backdrop photograph */}
      {backdrop.imageUrl && (
        <img
          src={backdrop.imageUrl}
          alt=""
          aria-hidden="true"
          className="absolute inset-0 w-full h-full object-cover object-center pointer-events-none"
        />
      )}
      <div
        aria-hidden="true"
        className="absolute inset-0 pointer-events-none"
        style={{
          background: isLightBg
            ? 'linear-gradient(180deg, rgba(252,250,245,0.68) 0%, rgba(248,244,234,0.82) 100%)'
            : 'linear-gradient(180deg, rgba(9,13,24,0.68) 0%, rgba(12,17,31,0.78) 50%, rgba(8,10,18,0.88) 100%)',
        }}
      />

      {/* Top header band: Category + Title + Live Scoreboard toggle */}
      <header className="relative z-10 flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <span
              className={`inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.12em] ${
                isLightBg ? 'text-[#8A5A10]' : 'text-[#F2D28B]'
              }`}
            >
              <Sparkles className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>{payload.category || 'Đố Kinh Thánh'}</span>
            </span>
            <span
              className={`text-[11px] font-mono tabular-nums ${
                isLightBg ? 'text-[#5A5E66]' : 'text-white/65'
              }`}
            >
              ·{' '}
              {payload.mode === 'window-reveal'
                ? `Đã mở ${payload.openedTileNumbers.length}/${totalTiles} ô`
                : `Câu ${payload.questionIndex + 1}/${Math.max(1, payload.questions.length)}`}
            </span>
          </div>
          <h1
            className={`mt-0.5 font-serif font-bold tracking-tight truncate ${
              compact ? 'text-lg sm:text-xl' : 'text-2xl sm:text-3xl lg:text-4xl'
            } ${isLightBg ? 'text-[#1D1D1F]' : 'text-[#FBF7EE] drop-shadow-[0_2px_12px_rgba(0,0,0,0.45)]'}`}
          >
            {payload.title}
          </h1>
        </div>

        {/* Optional compact live scoreboard */}
        {payload.showScoreboard && payload.teams.length > 0 && (
          <div
            aria-label="Bảng điểm các đội"
            className={`flex flex-wrap items-center gap-2 rounded-xl px-3 py-1.5 backdrop-blur-xl border ${
              isLightBg
                ? 'bg-white/75 border-black/10 text-[#1D1D1F]'
                : 'bg-black/45 border-white/15 text-white'
            }`}
          >
            <Trophy
              className={`w-3.5 h-3.5 shrink-0 ${
                isLightBg ? 'text-[#A16207]' : 'text-[#F2D28B]'
              }`}
              aria-hidden="true"
            />
            {payload.teams.map((team) => (
              <div key={team.id} className="flex items-center gap-1.5 text-xs font-medium px-1.5">
                <span className="opacity-85">{team.name}:</span>
                <span className="font-mono font-bold tabular-nums text-[13px]">
                  {team.score}
                </span>
              </div>
            ))}
          </div>
        )}
      </header>

      {/* Main Game Stage */}
      <div className="relative z-10 flex-1 flex flex-col items-center justify-center my-3 min-h-0">
        {payload.mode === 'window-reveal' ? (
          <div className="w-full max-w-[1160px] flex-1 flex flex-col items-center justify-center gap-3 sm:gap-4 min-h-0">
            {/* Mystery word masked letter slots */}
            {payload.showWordSlots && maskedTokens.length > 0 && (
              <div
                aria-label={payload.secretWordRevealed ? 'Từ ẩn số đã mở' : 'Gợi ý từ ẩn số'}
                className="flex flex-wrap items-center justify-center gap-1.5 sm:gap-2"
              >
                {maskedTokens.map((tok, idx) =>
                  tok.isSpacer ? (
                    <span
                      key={idx}
                      className={`font-bold flex items-center justify-center ${
                        tok.char === ' '
                          ? compact
                            ? 'w-3'
                            : 'w-4 sm:w-6'
                          : compact
                            ? 'px-0.5 text-sm'
                            : 'px-1 text-xl sm:text-2xl'
                      } ${isLightBg ? 'text-[#8A5A10]' : 'text-[#F2D28B]'}`}
                    >
                      {tok.char === ' ' ? '' : tok.char}
                    </span>
                  ) : (
                    <span
                      key={idx}
                      className={`inline-flex items-center justify-center font-serif font-bold rounded-[8px] border transition-all duration-500 ${
                        compact
                          ? 'w-6 h-7 text-xs'
                          : 'w-8 h-10 sm:w-11 sm:h-13 text-lg sm:text-2xl'
                      } ${
                        payload.secretWordRevealed
                          ? 'bg-gradient-to-b from-[#FDE68A] to-[#D97706] border-[#FEF3C7] text-[#1C1204] shadow-[0_0_24px_rgba(245,158,11,0.55)] scale-105'
                          : tok.revealed
                            ? isLightBg
                              ? 'bg-white border-[#B45309]/50 text-[#78350F] shadow-sm'
                              : 'bg-white/90 border-[#F2D28B] text-[#1B1914] shadow-md'
                            : isLightBg
                              ? 'bg-black/8 border-black/22 text-black/40'
                              : 'bg-white/12 border-white/30 text-white/55 backdrop-blur-sm'
                      }`}
                    >
                      {tok.revealed ? tok.char : '?'}
                    </span>
                  )
                )}
              </div>
            )}

            {/* Window-tile frame covering the hidden picture / mystery word */}
            <div
              className={`relative w-full rounded-[20px] overflow-hidden border-2 border-white/25 shadow-[0_24px_60px_rgba(0,0,0,0.38)] bg-[#0E1729] ${
                compact ? 'h-[285px] sm:h-[310px]' : 'flex-1 max-h-[560px] min-h-[260px]'
              }`}
            >
              {/* Hidden underneath layer: uploaded picture OR glowing mystery word */}
              {secretImgUrl ? (
                <img
                  src={secretImgUrl}
                  alt={payload.secretWordRevealed ? payload.secretWord || 'Hình ảnh ẩn số' : 'Hình ẩn số'}
                  className="absolute inset-0 w-full h-full object-cover object-center"
                />
              ) : (
                <div
                  aria-hidden="true"
                  className="absolute inset-0 bg-[radial-gradient(circle_at_30%_25%,rgba(245,205,112,0.42),transparent_48%),radial-gradient(circle_at_75%_80%,rgba(56,189,248,0.28),transparent_52%),linear-gradient(135deg,#121F3B_0%,#1E2F52_45%,#3A260D_100%)]"
                />
              )}

              {/* Subtle scrim + centered mystery word display underneath tiles (word stays hidden until revealed to prevent seam spoilers) */}
              <div
                className={`absolute inset-0 flex flex-col items-center justify-center text-center px-6 transition-all duration-500 ${
                  secretImgUrl
                    ? payload.secretWordRevealed
                      ? 'bg-black/48'
                      : 'bg-black/15'
                    : ''
                }`}
              >
                {payload.secretWordRevealed ? (
                  <>
                    <p
                      className={`font-serif font-bold tracking-tight transition-all duration-500 ${
                        compact
                          ? 'text-2xl sm:text-3xl'
                          : 'text-3xl sm:text-5xl lg:text-6xl'
                      } text-[#FDE68A] drop-shadow-[0_4px_26px_rgba(0,0,0,0.75)] animate-projection-in`}
                    >
                      {payload.secretWord || 'TỪ ẨN SỐ'}
                    </p>
                    {payload.secretDescription && (
                      <p
                        className={`mt-3 max-w-2xl text-white/95 drop-shadow-[0_2px_10px_rgba(0,0,0,0.75)] ${
                          compact ? 'text-xs' : 'text-base sm:text-xl'
                        }`}
                      >
                        {payload.secretDescription}
                      </p>
                    )}
                    {payload.secretBibleRef && (
                      <button
                        type="button"
                        disabled={!onProjectBibleRef}
                        onClick={() => onProjectBibleRef?.(payload.secretBibleRef!)}
                        className={`mt-3 inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-black/45 border border-[#FDE68A]/50 text-[#FDE68A] font-serif font-semibold backdrop-blur-md ${
                          compact ? 'text-xs' : 'text-sm sm:text-base'
                        } ${onProjectBibleRef ? 'hover:bg-black/65 cursor-pointer' : 'cursor-default'}`}
                      >
                        <BookOpen className="w-4 h-4" aria-hidden="true" />
                        <span>{payload.secretBibleRef}</span>
                      </button>
                    )}
                  </>
                ) : (
                  !secretImgUrl && (
                    <div
                      aria-hidden="true"
                      className="flex flex-col items-center gap-2 text-[#FDE68A]/35"
                    >
                      <Sparkles className={compact ? 'w-8 h-8' : 'w-14 h-14'} />
                    </div>
                  )
                )}
              </div>

              {/* Grid of numbered window doors */}
              <div
                style={{
                  gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))`,
                  gridTemplateRows: `repeat(${rows}, minmax(0, 1fr))`,
                }}
                className="absolute inset-0 z-10 grid gap-1.5 sm:gap-2 p-1.5 sm:p-2"
              >
                {payload.tiles.slice(0, totalTiles).map((tile) => {
                  const isOpen =
                    payload.secretWordRevealed || openedSet.has(tile.number);
                  const isFocused = payload.activeTileNumber === tile.number;
                  return (
                    <button
                      key={tile.id}
                      type="button"
                      disabled={!interactive || isOpen}
                      onClick={() => onTileClick?.(tile.number)}
                      aria-label={
                        isOpen
                          ? `Ô ${tile.number} đã mở`
                          : `Mở ô cửa số ${tile.number}`
                      }
                      className={`group relative rounded-[12px] border flex flex-col items-center justify-center transition-all duration-500 overflow-hidden ${
                        isOpen
                          ? 'opacity-0 scale-90 pointer-events-none'
                          : isFocused
                            ? 'bg-gradient-to-br from-[#FDE68A] via-[#EAB308] to-[#B45309] border-[#FEF3C7] text-[#1C1204] shadow-[0_0_28px_rgba(250,204,21,0.65)] scale-[0.98]'
                            : 'bg-gradient-to-br from-[#1B4B9B]/96 via-[#163673]/96 to-[#0E244E]/97 border-[#93C5FD]/40 text-[#F8F3E6] shadow-[inset_0_1px_0_rgba(255,255,255,0.28),0_10px_24px_rgba(0,0,0,0.28)]'
                      } ${
                        interactive && !isOpen
                          ? 'hover:brightness-115 hover:scale-[1.015] cursor-pointer'
                          : 'cursor-default'
                      }`}
                    >
                      {/* Window shutter decorative divider lines */}
                      {!isOpen && (
                        <>
                          <span
                            aria-hidden="true"
                            className="absolute inset-x-0 top-1/2 h-px bg-white/15 pointer-events-none"
                          />
                          <span
                            aria-hidden="true"
                            className="absolute inset-y-0 left-1/2 w-px bg-white/15 pointer-events-none"
                          />
                          <span
                            className={`relative z-10 font-serif font-bold tabular-nums drop-shadow-[0_2px_10px_rgba(0,0,0,0.45)] ${
                              compact
                                ? 'text-2xl sm:text-3xl'
                                : cols >= 4
                                  ? 'text-3xl sm:text-4xl lg:text-5xl'
                                  : 'text-4xl sm:text-6xl lg:text-7xl'
                            }`}
                          >
                            {tile.number}
                          </span>
                          {!compact && tile.clue && (
                            <span
                              className={`relative z-10 mt-1 text-[11px] font-medium tracking-wide uppercase opacity-75 ${
                                isFocused ? 'text-[#2D1C03]' : 'text-[#DBEAFE]'
                              }`}
                            >
                              Ô gợi ý
                            </span>
                          )}
                        </>
                      )}
                    </button>
                  );
                })}
              </div>

              {/* Active window clue modal overlay moved out of tile grid clip */}
            </div>

            {activeTile && !payload.secretWordRevealed && (
              <div
                role="dialog"
                aria-label={`Gợi ý ô cửa số ${activeTile.number}`}
                className={`absolute inset-0 z-30 flex items-center justify-center bg-black/60 backdrop-blur-md animate-projection-in overflow-y-auto ${
                  compact ? 'p-3' : 'p-4 sm:p-8'
                }`}
              >
                <div
                  className={`w-full max-w-2xl rounded-[20px] bg-[#101828]/95 border border-[#F2D28B]/45 text-white shadow-[0_24px_60px_rgba(0,0,0,0.55)] text-center my-auto ${
                    compact ? 'p-4 sm:p-5 space-y-3' : 'p-6 sm:p-8 space-y-5'
                  }`}
                >
                  <div className="flex items-center justify-between gap-3">
                    <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-[0.12em] text-[#F2D28B]">
                      <HelpCircle className="w-4 h-4" aria-hidden="true" />
                      <span>Ô cửa sổ số {activeTile.number}</span>
                    </span>
                    {interactive && onCloseActiveTile && (
                      <button
                        type="button"
                        onClick={onCloseActiveTile}
                        aria-label="Đóng ô gợi ý"
                        className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white cursor-pointer"
                      >
                        <X className="w-4 h-4" aria-hidden="true" />
                      </button>
                    )}
                  </div>

                  <p
                    className={`font-serif font-semibold leading-snug text-[#FBF7EE] ${
                      compact ? 'text-base sm:text-lg' : 'text-2xl sm:text-3xl lg:text-[34px]'
                    }`}
                  >
                    {activeTile.clue || 'Chưa có nội dung gợi ý cho ô này.'}
                  </p>

                  {payload.activeTileAnswerRevealed && (
                    <div
                      className={`rounded-[14px] bg-emerald-500/20 border border-emerald-300/45 space-y-1 animate-projection-in ${
                        compact ? 'px-4 py-2.5' : 'px-5 py-3.5 space-y-1.5'
                      }`}
                    >
                      <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-emerald-300 flex items-center justify-center gap-1.5">
                        <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Đáp án</span>
                      </p>
                      <p
                        className={`font-bold text-white ${
                          compact ? 'text-lg' : 'text-2xl sm:text-3xl'
                        }`}
                      >
                        {activeTile.answer || '—'}
                      </p>
                      {activeTile.bibleRef && (
                        <button
                          type="button"
                          disabled={!onProjectBibleRef}
                          onClick={() => onProjectBibleRef?.(activeTile.bibleRef!)}
                          className={`inline-flex items-center gap-1 text-xs sm:text-sm font-medium text-[#FDE68A] ${
                            onProjectBibleRef ? 'underline underline-offset-4 cursor-pointer' : ''
                          }`}
                        >
                          <BookOpen className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>{activeTile.bibleRef}</span>
                        </button>
                      )}
                    </div>
                  )}

                  {interactive && (
                    <div className="flex flex-wrap items-center justify-center gap-2.5 pt-0.5">
                      {!payload.activeTileAnswerRevealed && onRevealTileAnswer && (
                        <button
                          type="button"
                          onClick={onRevealTileAnswer}
                          className="inline-flex items-center gap-1.5 px-4 py-2 text-xs sm:text-sm font-semibold rounded-[10px] bg-amber-500 hover:bg-amber-400 text-[#1C1204] cursor-pointer"
                        >
                          <Eye className="w-4 h-4" aria-hidden="true" />
                          <span>Hiện đáp án ô</span>
                        </button>
                      )}
                      {onOpenActiveTile && (
                        <button
                          type="button"
                          onClick={onOpenActiveTile}
                          className="inline-flex items-center gap-1.5 px-4 py-2 text-xs sm:text-sm font-semibold rounded-[10px] bg-[#0A84FF] hover:bg-[#409CFF] text-white cursor-pointer"
                        >
                          <Sparkles className="w-4 h-4" aria-hidden="true" />
                          <span>Mở hẳn ô cửa này</span>
                        </button>
                      )}
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        ) : (
          /* Mode 2: Progressive Hint / Clue Q&A Cards */
          activeQuestion && (
            <div
              className={`w-full max-w-4xl flex flex-col my-auto ${
                compact ? 'gap-2.5' : 'gap-4 sm:gap-5'
              }`}
            >
              <div className="flex flex-wrap items-center justify-center gap-2 text-xs font-semibold">
                <span
                  className={`px-3 py-0.5 rounded-md border ${
                    isLightBg
                      ? 'bg-amber-100/90 border-amber-300 text-amber-900'
                      : 'bg-[#F2D28B]/15 border-[#F2D28B]/40 text-[#F2D28B]'
                  }`}
                >
                  {DIFFICULTY_LABELS[activeQuestion.difficulty] ?? 'Vừa'} · {activeQuestion.points} điểm
                </span>
              </div>

              <h2
                className={`text-center font-serif font-bold leading-snug text-balance ${
                  compact
                    ? 'text-lg sm:text-xl'
                    : 'text-3xl sm:text-4xl lg:text-5xl'
                } ${
                  isLightBg
                    ? 'text-[#18191D]'
                    : 'text-[#FBF7EE] drop-shadow-[0_2px_16px_rgba(0,0,0,0.45)]'
                }`}
              >
                {activeQuestion.prompt}
              </h2>

              {/* Progressive Hints List */}
              <div className={compact ? 'space-y-1.5' : 'space-y-2.5'}>
                {activeQuestion.hints.map((hint, idx) => {
                  const revealed = idx < payload.revealedHintsCount || payload.questionAnswerRevealed;
                  return (
                    <div
                      key={idx}
                      className={`rounded-[12px] border transition-all duration-300 flex items-center gap-2.5 ${
                        compact ? 'px-3 py-2' : 'rounded-[14px] px-4 sm:px-5 py-3 sm:py-3.5 gap-3'
                      } ${
                        revealed
                          ? isLightBg
                            ? 'bg-white/92 border-[#D97706]/35 text-[#1D1D1F] shadow-sm animate-projection-in'
                            : 'bg-white/14 border-[#F2D28B]/40 text-[#FBF7EE] backdrop-blur-md shadow-lg animate-projection-in'
                          : isLightBg
                            ? 'bg-black/[0.04] border-dashed border-black/15 text-[#6B7280]'
                            : 'bg-white/[0.05] border-dashed border-white/18 text-white/45'
                      }`}
                    >
                      <span
                        className={`w-7 h-7 sm:w-8 sm:h-8 rounded-lg flex items-center justify-center font-mono text-xs sm:text-sm font-bold shrink-0 ${
                          revealed
                            ? 'bg-[#D97706] text-white'
                            : isLightBg
                              ? 'bg-black/10 text-[#6B7280]'
                              : 'bg-white/12 text-white/55'
                        }`}
                      >
                        {revealed ? idx + 1 : <Lock className="w-3.5 h-3.5" aria-hidden="true" />}
                      </span>
                      <p
                        className={`${
                          compact ? 'text-sm' : 'text-lg sm:text-xl lg:text-2xl'
                        } leading-snug ${revealed ? 'font-medium' : 'italic text-sm sm:text-base'}`}
                      >
                        {revealed ? hint : `Gợi ý ${idx + 1} chưa được mở`}
                      </p>
                    </div>
                  );
                })}
              </div>

              {/* Optional Multiple-choice options */}
              {activeQuestion.options && activeQuestion.options.length > 0 && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
                  {activeQuestion.options.map((opt, idx) => {
                    const isCorrect =
                      payload.questionAnswerRevealed &&
                      opt.trim().toLowerCase() === activeQuestion.answer.trim().toLowerCase();
                    return (
                      <div
                        key={idx}
                        className={`rounded-[12px] border px-4 py-2.5 flex items-center gap-3 transition-all ${
                          isCorrect
                            ? 'bg-emerald-600 border-emerald-300 text-white shadow-[0_0_24px_rgba(16,185,129,0.45)]'
                            : isLightBg
                              ? 'bg-white/80 border-black/10 text-[#1D1D1F]'
                              : 'bg-black/35 border-white/15 text-white/90'
                        }`}
                      >
                        <span
                          className={`w-6 h-6 rounded-md flex items-center justify-center font-mono text-xs font-bold shrink-0 ${
                            isCorrect
                              ? 'bg-white text-emerald-700'
                              : isLightBg
                                ? 'bg-black/10 text-[#1D1D1F]'
                                : 'bg-white/15 text-[#F2D28B]'
                          }`}
                        >
                          {OPTION_LETTERS[idx] ?? idx + 1}
                        </span>
                        <span className={compact ? 'text-sm font-medium' : 'text-base sm:text-lg font-medium'}>
                          {opt}
                        </span>
                      </div>
                    );
                  })}
                </div>
              )}

              {/* Answer Reveal Panel */}
              {payload.questionAnswerRevealed && (
                <div className="rounded-[18px] bg-gradient-to-r from-emerald-700/90 via-emerald-600/90 to-teal-700/90 border border-emerald-200/50 px-6 py-4 text-center text-white shadow-2xl animate-projection-in space-y-1.5">
                  <p className="text-[11px] font-bold uppercase tracking-[0.15em] text-emerald-100 flex items-center justify-center gap-1.5">
                    <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
                    <span>Đáp án chính xác</span>
                  </p>
                  <p className={compact ? 'text-xl font-bold' : 'text-3xl sm:text-4xl font-bold'}>
                    {activeQuestion.answer}
                  </p>
                  {activeQuestion.bibleRef && (
                    <button
                      type="button"
                      disabled={!onProjectBibleRef}
                      onClick={() => onProjectBibleRef?.(activeQuestion.bibleRef!)}
                      className={`inline-flex items-center gap-1.5 text-sm font-medium text-[#FEF08A] ${
                        onProjectBibleRef ? 'underline underline-offset-4 cursor-pointer' : ''
                      }`}
                    >
                      <BookOpen className="w-4 h-4" aria-hidden="true" />
                      <span>{activeQuestion.bibleRef}</span>
                    </button>
                  )}
                </div>
              )}
            </div>
          )
        )}
      </div>

      {/* Subtle footer hint line */}
      <footer className="relative z-10 flex items-center justify-between gap-3 text-[11px] opacity-70">
        <span className={isLightBg ? 'text-[#4B5563]' : 'text-white/75'}>
          Lời Hằng Sống · Trò chơi Đố Kinh Thánh
        </span>
        {payload.mode === 'window-reveal' && !payload.secretWordRevealed && (
          <span className={isLightBg ? 'text-[#4B5563]' : 'text-white/75'}>
            {interactive ? 'Bấm trực tiếp vào số ô cửa để mở gợi ý' : 'Đang chờ đội chơi chọn ô cửa sổ'}
          </span>
        )}
      </footer>
    </div>
  );
}

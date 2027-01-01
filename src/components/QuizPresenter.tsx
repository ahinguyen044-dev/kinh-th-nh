import { useCallback, useEffect, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Eye,
  Lightbulb,
  Maximize2,
  Minimize2,
  Moon,
  RotateCcw,
  Sparkles,
  Sun,
  Trophy,
  X,
} from 'lucide-react';
import type { BibleQuiz, QuizLiveState } from '../types/quiz';
import {
  buildProjectorQuizPayload,
  getGridDimensions,
} from '../utils/quizLogic';
import { QuizStageView } from './QuizStageView';

interface QuizPresenterProps {
  quiz: BibleQuiz;
  liveState: QuizLiveState;
  onChangeLiveState: (updater: (prev: QuizLiveState) => QuizLiveState) => void;
  onProjectBibleRef: (refLabel: string) => void;
  onClose: () => void;
}

export function QuizPresenter({
  quiz,
  liveState,
  onChangeLiveState,
  onProjectBibleRef,
  onClose,
}: QuizPresenterProps) {
  const [blackout, setBlackout] = useState(false);
  const [whiteout, setWhiteout] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);

  const payload = buildProjectorQuizPayload(quiz, liveState);
  const totalTiles = getGridDimensions(quiz.gridLayout).count;
  const activeQ = payload.questions[payload.questionIndex];

  const toggleFullscreen = useCallback(async () => {
    try {
      if (!document.fullscreenElement) {
        await document.documentElement.requestFullscreen();
      } else {
        await document.exitFullscreen();
      }
    } catch {
      // Ignore fullscreen denial
    }
  }, []);

  useEffect(() => {
    const onFs = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onFs);
    return () => document.removeEventListener('fullscreenchange', onFs);
  }, []);

  const revealNextHintOrAnswer = useCallback(() => {
    onChangeLiveState((prev) => {
      if (quiz.mode === 'window-reveal') {
        if (prev.activeTileNumber !== null) {
          if (!prev.activeTileAnswerRevealed) {
            return { ...prev, activeTileAnswerRevealed: true };
          }
          return {
            ...prev,
            openedTileNumbers: Array.from(
              new Set([...prev.openedTileNumbers, prev.activeTileNumber])
            ),
            activeTileNumber: null,
            activeTileAnswerRevealed: false,
          };
        }
        return { ...prev, secretWordRevealed: !prev.secretWordRevealed };
      }

      const q = quiz.questions?.[prev.questionIndex];
      const maxHints = q?.hints.length ?? 0;
      if (prev.revealedHintsCount < maxHints) {
        return { ...prev, revealedHintsCount: prev.revealedHintsCount + 1 };
      }
      return { ...prev, questionAnswerRevealed: true };
    });
  }, [quiz, onChangeLiveState]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (liveState.activeTileNumber !== null) {
          onChangeLiveState((prev) => ({
            ...prev,
            activeTileNumber: null,
            activeTileAnswerRevealed: false,
          }));
        } else if (document.fullscreenElement) {
          void document.exitFullscreen();
        } else {
          onClose();
        }
      } else if (e.key === ' ' || e.key === 'Enter') {
        e.preventDefault();
        revealNextHintOrAnswer();
      } else if (e.key === 'ArrowRight' && quiz.mode === 'clue-cards') {
        const count = quiz.questions?.length ?? 1;
        onChangeLiveState((prev) => ({
          ...prev,
          questionIndex: Math.min(count - 1, prev.questionIndex + 1),
          revealedHintsCount: 0,
          questionAnswerRevealed: false,
        }));
      } else if (e.key === 'ArrowLeft' && quiz.mode === 'clue-cards') {
        onChangeLiveState((prev) => ({
          ...prev,
          questionIndex: Math.max(0, prev.questionIndex - 1),
          revealedHintsCount: 0,
          questionAnswerRevealed: false,
        }));
      } else if (e.key.toLowerCase() === 'r' && quiz.mode === 'window-reveal') {
        onChangeLiveState((prev) => ({
          ...prev,
          secretWordRevealed: !prev.secretWordRevealed,
          activeTileNumber: null,
          activeTileAnswerRevealed: false,
        }));
      } else if (e.key.toLowerCase() === 'b') {
        setBlackout((b) => !b);
        setWhiteout(false);
      } else if (e.key.toLowerCase() === 'w') {
        setWhiteout((w) => !w);
        setBlackout(false);
      } else if (e.key.toLowerCase() === 'f') {
        void toggleFullscreen();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    liveState.activeTileNumber,
    onChangeLiveState,
    onClose,
    quiz.mode,
    quiz.questions?.length,
    revealNextHintOrAnswer,
    toggleFullscreen,
  ]);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Trình chiếu đố Kinh Thánh: ${quiz.title}`}
      data-testid="quiz-presenter"
      className="fixed inset-0 z-50 bg-[#0B1220] flex flex-col overflow-hidden"
    >
      {/* Top quick utility bar */}
      <div className="fixed top-3 right-3 z-40 flex items-center gap-1.5">
        <button
          type="button"
          onClick={() => void toggleFullscreen()}
          aria-label={isFullscreen ? 'Thu nhỏ màn hình' : 'Toàn màn hình'}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg bg-black/55 hover:bg-black/75 border border-white/15 text-white backdrop-blur-md cursor-pointer"
        >
          {isFullscreen ? (
            <Minimize2 className="w-3.5 h-3.5" aria-hidden="true" />
          ) : (
            <Maximize2 className="w-3.5 h-3.5" aria-hidden="true" />
          )}
          <span className="hidden sm:inline">{isFullscreen ? 'Thu nhỏ' : 'Toàn màn'}</span>
        </button>
        <button
          type="button"
          onClick={onClose}
          aria-label="Đóng trình chiếu đố Kinh Thánh"
          className="p-2 rounded-lg bg-black/55 hover:bg-rose-600 border border-white/15 text-white backdrop-blur-md cursor-pointer"
        >
          <X className="w-4 h-4" aria-hidden="true" />
        </button>
      </div>

      {/* Main full-screen stage */}
      <div className="flex-1 min-h-0 pb-[72px]">
        <QuizStageView
          payload={payload}
          interactive
          onTileClick={(tileNumber) =>
            onChangeLiveState((prev) => ({
              ...prev,
              activeTileNumber: tileNumber,
              activeTileAnswerRevealed: false,
            }))
          }
          onRevealTileAnswer={() =>
            onChangeLiveState((prev) => ({
              ...prev,
              activeTileAnswerRevealed: true,
            }))
          }
          onOpenActiveTile={() =>
            onChangeLiveState((prev) => {
              if (prev.activeTileNumber === null) return prev;
              return {
                ...prev,
                openedTileNumbers: Array.from(
                  new Set([...prev.openedTileNumbers, prev.activeTileNumber])
                ),
                activeTileNumber: null,
                activeTileAnswerRevealed: false,
              };
            })
          }
          onCloseActiveTile={() =>
            onChangeLiveState((prev) => ({
              ...prev,
              activeTileNumber: null,
              activeTileAnswerRevealed: false,
            }))
          }
          onProjectBibleRef={onProjectBibleRef}
        />
      </div>

      {blackout && <div aria-label="Màn đen" className="fixed inset-0 z-30 bg-black" />}
      {whiteout && <div aria-label="Màn trắng" className="fixed inset-0 z-30 bg-[#FCFBF7]" />}

      {/* Bottom MC floating dock */}
      <div className="fixed bottom-3 left-1/2 -translate-x-1/2 z-40 w-[min(96vw,880px)] rounded-2xl bg-[#1D1D1F]/90 backdrop-blur-2xl border border-white/15 px-3 py-2 text-white shadow-2xl flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          {quiz.mode === 'window-reveal' ? (
            <>
              <button
                type="button"
                onClick={() =>
                  onChangeLiveState((prev) => ({
                    ...prev,
                    openedTileNumbers: Array.from({ length: totalTiles }, (_, i) => i + 1),
                    secretWordRevealed: true,
                    activeTileNumber: null,
                    activeTileAnswerRevealed: false,
                  }))
                }
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg bg-amber-500 hover:bg-amber-400 text-[#1C1204] cursor-pointer whitespace-nowrap"
              >
                <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Mở tất cả & Từ ẩn số</span>
              </button>
              <button
                type="button"
                onClick={() =>
                  onChangeLiveState((prev) => ({
                    ...prev,
                    openedTileNumbers: [],
                    activeTileNumber: null,
                    activeTileAnswerRevealed: false,
                    secretWordRevealed: false,
                  }))
                }
                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-lg bg-white/10 hover:bg-white/20 cursor-pointer whitespace-nowrap"
              >
                <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Đóng lại tất cả</span>
              </button>
            </>
          ) : (
            <>
              <button
                type="button"
                disabled={liveState.questionIndex <= 0}
                onClick={() =>
                  onChangeLiveState((prev) => ({
                    ...prev,
                    questionIndex: Math.max(0, prev.questionIndex - 1),
                    revealedHintsCount: 0,
                    questionAnswerRevealed: false,
                  }))
                }
                aria-label="Câu trước"
                className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 disabled:opacity-35 cursor-pointer"
              >
                <ChevronLeft className="w-4 h-4" aria-hidden="true" />
              </button>
              <button
                type="button"
                disabled={
                  !activeQ ||
                  liveState.revealedHintsCount >= activeQ.hints.length ||
                  liveState.questionAnswerRevealed
                }
                onClick={() =>
                  onChangeLiveState((prev) => ({
                    ...prev,
                    revealedHintsCount: prev.revealedHintsCount + 1,
                  }))
                }
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg bg-[#0A84FF] hover:bg-[#409CFF] disabled:opacity-40 text-white cursor-pointer whitespace-nowrap"
              >
                <Lightbulb className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Mở gợi ý tiếp</span>
              </button>
              <button
                type="button"
                onClick={() =>
                  onChangeLiveState((prev) => ({
                    ...prev,
                    questionAnswerRevealed: !prev.questionAnswerRevealed,
                  }))
                }
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white cursor-pointer whitespace-nowrap"
              >
                <Eye className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{liveState.questionAnswerRevealed ? 'Ẩn đáp án' : 'Hiện đáp án'}</span>
              </button>
              <button
                type="button"
                disabled={liveState.questionIndex >= payload.questions.length - 1}
                onClick={() =>
                  onChangeLiveState((prev) => ({
                    ...prev,
                    questionIndex: Math.min(
                      payload.questions.length - 1,
                      prev.questionIndex + 1
                    ),
                    revealedHintsCount: 0,
                    questionAnswerRevealed: false,
                  }))
                }
                aria-label="Câu tiếp theo"
                className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 disabled:opacity-35 cursor-pointer"
              >
                <ChevronRight className="w-4 h-4" aria-hidden="true" />
              </button>
            </>
          )}
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() =>
              onChangeLiveState((prev) => ({
                ...prev,
                showScoreboard: !prev.showScoreboard,
              }))
            }
            aria-pressed={liveState.showScoreboard}
            className={`inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-lg cursor-pointer ${
              liveState.showScoreboard
                ? 'bg-amber-500 text-[#1C1204]'
                : 'bg-white/10 hover:bg-white/20 text-white'
            }`}
          >
            <Trophy className="w-3.5 h-3.5" aria-hidden="true" />
            <span className="hidden sm:inline">Điểm</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setBlackout((b) => !b);
              setWhiteout(false);
            }}
            aria-label="Màn đen"
            className={`p-1.5 rounded-lg cursor-pointer ${
              blackout ? 'bg-[#0A84FF]' : 'bg-white/10 hover:bg-white/20'
            }`}
          >
            <Moon className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={() => {
              setWhiteout((w) => !w);
              setBlackout(false);
            }}
            aria-label="Màn trắng"
            className={`p-1.5 rounded-lg cursor-pointer ${
              whiteout ? 'bg-[#0A84FF]' : 'bg-white/10 hover:bg-white/20'
            }`}
          >
            <Sun className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        </div>
      </div>
    </div>
  );
}

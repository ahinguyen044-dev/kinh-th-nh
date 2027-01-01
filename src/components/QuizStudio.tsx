import { useMemo, useRef, useState } from 'react';
import {
  Copy,
  Download,
  Eye,
  Grid3X3,
  ImagePlus,
  Lightbulb,
  Minus,
  Pencil,
  Play,
  Plus,
  Presentation,
  RotateCcw,
  Search,
  Sparkles,
  Trash2,
  Trophy,
  X,
} from 'lucide-react';
import { BACKDROP_OPTIONS } from '../data/backdrops';
import { useVietnameseSpeech } from '../hooks/useVietnameseSpeech';
import type { BackdropId } from '../types/bible';
import type {
  BibleQuiz,
  QuizClueQuestion,
  QuizDifficulty,
  QuizGridLayout,
  QuizLiveState,
  QuizMode,
} from '../types/quiz';
import { deleteMediaBlobs, processAndSaveImageFile } from '../utils/mediaStore';
import {
  GRID_LAYOUT_OPTIONS,
  buildEmptyQuiz,
  buildProjectorQuizPayload,
  countQuizItems,
  ensureWindowTiles,
  filterQuizzes,
  getGridDimensions,
  getMissingSeedQuizzes,
} from '../utils/quizLogic';
import { normalizeVoiceDictationText } from '../utils/voiceBible';
import { QuizStageView } from './QuizStageView';
import { VoiceMicButton } from './VoiceMicButton';

interface QuizStudioProps {
  quizzes: BibleQuiz[];
  activeQuizId: string;
  liveState: QuizLiveState;
  isProjectingQuizOnScreen2: boolean;
  onSelectQuiz: (id: string) => void;
  onSaveQuiz: (quiz: BibleQuiz) => void;
  onDeleteQuiz: (id: string) => void;
  onImportMissingSeeds: () => void;
  onChangeLiveState: (updater: (prev: QuizLiveState) => QuizLiveState) => void;
  onPresentQuiz: (quiz: BibleQuiz) => void;
  onProjectBibleRef: (refLabel: string) => void;
  onNotify: (msg: string) => void;
}

type StudioSubView = 'control' | 'edit';
type ListFilter = 'all' | QuizMode;

export function QuizStudio({
  quizzes,
  activeQuizId,
  liveState,
  isProjectingQuizOnScreen2,
  onSelectQuiz,
  onSaveQuiz,
  onDeleteQuiz,
  onImportMissingSeeds,
  onChangeLiveState,
  onPresentQuiz,
  onProjectBibleRef,
  onNotify,
}: QuizStudioProps) {
  const [filter, setFilter] = useState<ListFilter>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [subView, setSubView] = useState<StudioSubView>('control');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [newTeamName, setNewTeamName] = useState('');
  const [activeVoiceTarget, setActiveVoiceTarget] = useState<string | null>(null);
  const voiceApplyRef = useRef<((spoken: string) => void) | null>(null);
  const imageInputRef = useRef<HTMLInputElement | null>(null);

  const missingSeedCount = useMemo(
    () => getMissingSeedQuizzes(quizzes).length,
    [quizzes]
  );

  const totalCollectionItems = useMemo(
    () => quizzes.reduce((sum, q) => sum + countQuizItems(q), 0),
    [quizzes]
  );

  const filteredQuizzes = useMemo(
    () => filterQuizzes(quizzes, filter, searchQuery),
    [quizzes, filter, searchQuery]
  );

  const activeQuiz = useMemo(
    () =>
      quizzes.find((q) => q.id === activeQuizId) ??
      filteredQuizzes[0] ??
      quizzes[0] ??
      null,
    [quizzes, filteredQuizzes, activeQuizId]
  );

  // Shared Vietnamese voice dictation helper for composer fields
  const speech = useVietnameseSpeech({
    lang: 'vi-VN',
    continuous: false,
    onFinalTranscript: (raw) => {
      const cleaned = normalizeVoiceDictationText(raw);
      if (cleaned && voiceApplyRef.current) {
        voiceApplyRef.current(cleaned);
        onNotify('Đã nhận nội dung giọng nói.');
      }
      setActiveVoiceTarget(null);
    },
  });

  const toggleVoiceField = (targetKey: string, onApply: (text: string) => void) => {
    if (speech.listening && activeVoiceTarget === targetKey) {
      speech.stop();
      setActiveVoiceTarget(null);
      return;
    }
    voiceApplyRef.current = onApply;
    setActiveVoiceTarget(targetKey);
    speech.start();
  };

  const handleCreate = (mode: QuizMode) => {
    const created = buildEmptyQuiz(mode);
    onSaveQuiz(created);
    onSelectQuiz(created.id);
    setSubView('edit');
    onNotify(
      mode === 'window-reveal'
        ? 'Đã tạo trò chơi mở ô tìm từ ẩn số mới.'
        : 'Đã tạo bộ câu đố gợi ý mới.'
    );
  };

  const handleDuplicate = (quiz: BibleQuiz) => {
    const clone: BibleQuiz = {
      ...quiz,
      id: `quiz-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      title: `${quiz.title} (Bản sao)`,
      tiles: quiz.tiles?.map((t) => ({ ...t, id: `${t.id}-c-${Date.now().toString(36)}` })),
      questions: quiz.questions?.map((q) => ({
        ...q,
        id: `${q.id}-c-${Date.now().toString(36)}`,
        hints: [...q.hints],
        options: q.options ? [...q.options] : undefined,
      })),
      updatedAt: Date.now(),
    };
    onSaveQuiz(clone);
    onSelectQuiz(clone.id);
    onNotify('Đã nhân bản bộ câu đố.');
  };

  const updateActive = (patch: Partial<BibleQuiz>) => {
    if (!activeQuiz) return;
    onSaveQuiz({
      ...activeQuiz,
      ...patch,
      updatedAt: Date.now(),
    });
  };

  const handleUploadSecretImage = async (file: File | null) => {
    if (!file || !activeQuiz) return;
    try {
      const oldId = activeQuiz.secretImageMediaId;
      const newId = await processAndSaveImageFile(file);
      updateActive({ secretImageMediaId: newId });
      if (oldId && oldId !== newId) {
        void deleteMediaBlobs([oldId]);
      }
      onNotify('Đã gắn ảnh nền ẩn sau các ô cửa sổ.');
    } catch (err) {
      onNotify(
        err instanceof Error ? err.message : 'Không thể tải ảnh nền ẩn.'
      );
    }
  };

  const handleRemoveSecretImage = () => {
    if (!activeQuiz?.secretImageMediaId) return;
    const oldId = activeQuiz.secretImageMediaId;
    updateActive({ secretImageMediaId: undefined });
    void deleteMediaBlobs([oldId]);
  };

  const livePayload = activeQuiz
    ? buildProjectorQuizPayload(activeQuiz, liveState)
    : null;
  const totalTiles = activeQuiz
    ? getGridDimensions(activeQuiz.gridLayout).count
    : 0;
  const activeQuestion = activeQuiz?.questions?.[liveState.questionIndex] ?? null;

  return (
    <div className="w-full px-3 sm:px-4 lg:px-5 xl:px-6 py-4 md:py-5 space-y-5">
      {/* Header row */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-[28px] font-bold tracking-[-0.025em] text-[var(--app-text)]">
            Đố Kinh Thánh & Mở Ô Ẩn Số
          </h1>
          <p className="mt-1 text-sm text-[var(--app-muted)]">
            Soạn trò chơi mở ô cửa sổ tìm từ bí mật hoặc câu đố gợi ý từng bước, chiếu đồng bộ lên màn 2 mà vẫn giữ kín đáp án cho người dẫn.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {missingSeedCount > 0 && (
            <button
              type="button"
              onClick={onImportMissingSeeds}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs sm:text-sm font-semibold rounded-[10px] border border-amber-500/40 bg-amber-500/12 text-amber-800 dark:text-amber-300 hover:bg-amber-500/20 cursor-pointer whitespace-nowrap"
            >
              <Download className="w-4 h-4" aria-hidden="true" />
              <span>Nạp thêm {missingSeedCount} bộ mẫu</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => handleCreate('window-reveal')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs sm:text-sm font-semibold rounded-[10px] app-accent-btn cursor-pointer whitespace-nowrap"
          >
            <Grid3X3 className="w-4 h-4" aria-hidden="true" />
            <span>Tạo mở ô ẩn số</span>
          </button>
          <button
            type="button"
            onClick={() => handleCreate('clue-cards')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs sm:text-sm font-semibold rounded-[10px] border border-[var(--app-border)] bg-[var(--app-card)] text-[var(--app-text)] app-hover cursor-pointer whitespace-nowrap"
          >
            <Lightbulb className="w-4 h-4 text-amber-500" aria-hidden="true" />
            <span>Tạo đố gợi ý</span>
          </button>
        </div>
      </div>

      {/* Main split workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-[300px_minmax(0,1fr)] gap-5 items-start">
        {/* Left sidebar: saved quiz library */}
        <aside className="rounded-[16px] app-sidebar backdrop-blur-xl border p-3.5 space-y-2.5 lg:sticky lg:top-[76px]">
          <div className="flex items-center justify-between text-[11px] font-medium text-[var(--app-muted)] px-0.5">
            <span>Kho câu đố Kinh Thánh</span>
            <span className="font-mono tabular-nums">
              {quizzes.length} bộ · {totalCollectionItems} câu
            </span>
          </div>

          <div className="relative">
            <Search
              className="w-3.5 h-3.5 text-[var(--app-muted)] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Tìm bộ đố, nhân vật, câu gốc..."
              aria-label="Tìm bộ câu đố Kinh Thánh"
              className="w-full pl-8 pr-7 py-1.5 text-xs rounded-[9px] app-input border border-[var(--app-border)] outline-none focus:border-[var(--app-accent)]"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label="Xóa từ khóa tìm kiếm"
                className="p-0.5 text-[var(--app-muted)] hover:text-[var(--app-text)] absolute right-2 top-1/2 -translate-y-1/2 cursor-pointer"
              >
                <X className="w-3 h-3" aria-hidden="true" />
              </button>
            )}
          </div>

          <div className="grid grid-cols-3 gap-1 p-0.5 rounded-[9px] app-seg-track text-[11px]">
            {(
              [
                ['all', 'Tất cả'],
                ['window-reveal', 'Mở ô'],
                ['clue-cards', 'Đố gợi ý'],
              ] as const
            ).map(([id, label]) => {
              const active = filter === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => setFilter(id)}
                  aria-pressed={active}
                  className={`py-1.5 px-1.5 rounded-[7px] font-medium cursor-pointer transition-all whitespace-nowrap ${
                    active
                      ? 'app-seg-thumb font-semibold'
                      : 'text-[var(--app-muted)] hover:text-[var(--app-text)]'
                  }`}
                >
                  {label}
                </button>
              );
            })}
          </div>

          <div className="space-y-2 max-h-[580px] overflow-y-auto -mx-1 px-1">
            {filteredQuizzes.length === 0 ? (
              <p className="py-8 text-center text-xs text-[var(--app-muted)]">
                Chưa có bộ đố nào thuộc mục này.
              </p>
            ) : (
              filteredQuizzes.map((quiz) => {
                const selected = activeQuiz?.id === quiz.id;
                const countLabel =
                  quiz.mode === 'window-reveal'
                    ? `${getGridDimensions(quiz.gridLayout).count} ô cửa`
                    : `${quiz.questions?.length ?? 0} câu hỏi`;
                return (
                  <div
                    key={quiz.id}
                    className={`rounded-[12px] p-2.5 border transition-colors ${
                      selected
                        ? 'bg-[var(--app-accent-soft)] border-[var(--app-accent)]/35'
                        : 'bg-[var(--app-card)] border-[var(--app-border)] app-hover'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => onSelectQuiz(quiz.id)}
                      className="w-full text-left cursor-pointer space-y-1"
                    >
                      <div className="flex items-center gap-1.5 text-[10.5px] font-semibold uppercase tracking-wide text-[var(--app-muted)]">
                        {quiz.mode === 'window-reveal' ? (
                          <Grid3X3 className="w-3 h-3 text-[var(--app-accent)] shrink-0" aria-hidden="true" />
                        ) : (
                          <Lightbulb className="w-3 h-3 text-amber-500 shrink-0" aria-hidden="true" />
                        )}
                        <span className="truncate">{quiz.mode === 'window-reveal' ? 'Mở ô ẩn số' : 'Đố gợi ý'}</span>
                        <span>· {countLabel}</span>
                      </div>
                      <p className="text-[13px] font-semibold text-[var(--app-text)] line-clamp-2 leading-snug">
                        {quiz.title}
                      </p>
                      <p className="text-[11px] text-[var(--app-muted)] truncate">
                        {quiz.category}
                      </p>
                    </button>

                    <div className="mt-2 pt-2 border-t border-[var(--app-border)] flex items-center justify-between gap-1">
                      <button
                        type="button"
                        onClick={() => {
                          onSelectQuiz(quiz.id);
                          onPresentQuiz(quiz);
                        }}
                        className="inline-flex items-center gap-1 text-[11px] font-semibold app-accent-text hover:underline cursor-pointer"
                      >
                        <Play className="w-3 h-3 fill-current" aria-hidden="true" />
                        <span>Chiếu ngay</span>
                      </button>
                      <div className="flex items-center gap-0.5">
                        <button
                          type="button"
                          onClick={() => handleDuplicate(quiz)}
                          aria-label={`Nhân bản ${quiz.title}`}
                          className="p-1 rounded hover:bg-black/5 dark:hover:bg-white/10 text-[var(--app-muted)] cursor-pointer"
                        >
                          <Copy className="w-3 h-3" aria-hidden="true" />
                        </button>
                        {confirmDeleteId === quiz.id ? (
                          <button
                            type="button"
                            onClick={() => {
                              onDeleteQuiz(quiz.id);
                              setConfirmDeleteId(null);
                            }}
                            className="px-1.5 py-0.5 text-[10px] font-semibold rounded bg-rose-600 text-white cursor-pointer"
                          >
                            Xóa
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(quiz.id)}
                            aria-label={`Xóa ${quiz.title}`}
                            className="p-1 rounded hover:text-rose-500 text-[var(--app-muted)] cursor-pointer"
                          >
                            <Trash2 className="w-3 h-3" aria-hidden="true" />
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </aside>

        {/* Right workspace: Live Control Deck OR Quiz Composer */}
        <section className="app-card border rounded-[18px] p-4 sm:p-5 space-y-4 min-w-0">
          {!activeQuiz ? (
            <div className="py-16 text-center space-y-3">
              <Sparkles className="w-10 h-10 mx-auto text-[var(--app-accent)] opacity-80" aria-hidden="true" />
              <p className="text-base font-semibold text-[var(--app-text)]">
                Chọn hoặc tạo một trò chơi Đố Kinh Thánh
              </p>
              <p className="text-sm text-[var(--app-muted)]">
                Bạn có thể soạn kiểu mở ô cửa sổ tìm từ ẩn số hoặc câu đố gợi ý từng bước.
              </p>
            </div>
          ) : (
            <>
              {/* Active Quiz toolbar */}
              <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[var(--app-border)]">
                <div className="inline-flex items-center p-0.5 rounded-[10px] app-seg-track">
                  <button
                    type="button"
                    onClick={() => setSubView('control')}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-[8px] cursor-pointer transition-all ${
                      subView === 'control'
                        ? 'app-seg-thumb font-semibold'
                        : 'text-[var(--app-muted)] hover:text-[var(--app-text)]'
                    }`}
                  >
                    <Play className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Điều khiển & Chơi thử</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setSubView('edit')}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-[8px] cursor-pointer transition-all ${
                      subView === 'edit'
                        ? 'app-seg-thumb font-semibold'
                        : 'text-[var(--app-muted)] hover:text-[var(--app-text)]'
                    }`}
                  >
                    <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Soạn câu đố</span>
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => onPresentQuiz(activeQuiz)}
                  className="inline-flex items-center gap-2 px-4 py-2 text-xs sm:text-sm font-semibold rounded-[10px] app-accent-btn cursor-pointer whitespace-nowrap"
                >
                  <Presentation className="w-4 h-4" aria-hidden="true" />
                  <span>
                    {isProjectingQuizOnScreen2
                      ? 'Đang chiếu trên Màn 2'
                      : 'Chiếu trò chơi ngay'}
                  </span>
                </button>
              </div>

              {subView === 'control' && livePayload && (
                <div className="space-y-4">
                  {/* Interactive live preview canvas */}
                  <div className="rounded-[16px] overflow-hidden border border-[var(--app-border)] shadow-sm">
                    <QuizStageView
                      payload={livePayload}
                      interactive
                      compact
                      onTileClick={(num) =>
                        onChangeLiveState((prev) => ({
                          ...prev,
                          activeTileNumber: num,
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

                  {/* Host MC Private Control Panel */}
                  <div className="rounded-[14px] app-card-subtle border border-[var(--app-border)] p-4 space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <h2 className="text-sm font-bold text-[var(--app-text)]">
                          Bảng điều khiển người dẫn (chỉ hiện trên Màn 1)
                        </h2>
                        {activeQuiz.mode === 'window-reveal' && (
                          <p className="text-xs text-[var(--app-muted)] mt-0.5">
                            Từ ẩn số bí mật:{' '}
                            <span className="font-bold text-amber-700 dark:text-amber-300">
                              {activeQuiz.secretWord || '(Chưa đặt)'}
                            </span>
                          </p>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5">
                        {activeQuiz.mode === 'window-reveal' ? (
                          <>
                            <button
                              type="button"
                              onClick={() =>
                                onChangeLiveState((prev) => ({
                                  ...prev,
                                  showWordSlots: !prev.showWordSlots,
                                }))
                              }
                              aria-pressed={liveState.showWordSlots}
                              className="px-2.5 py-1.5 text-xs font-medium rounded-[8px] border border-[var(--app-border)] bg-[var(--app-card)] text-[var(--app-text)] app-hover cursor-pointer"
                            >
                              {liveState.showWordSlots ? 'Ẩn ô chữ' : 'Hiện ô chữ'}
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                onChangeLiveState((prev) => ({
                                  ...prev,
                                  openedTileNumbers: Array.from(
                                    { length: totalTiles },
                                    (_, i) => i + 1
                                  ),
                                  secretWordRevealed: true,
                                  activeTileNumber: null,
                                  activeTileAnswerRevealed: false,
                                }))
                              }
                              className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold rounded-[8px] bg-amber-500 hover:bg-amber-400 text-[#1C1204] cursor-pointer"
                            >
                              <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
                              <span>Mở từ ẩn số</span>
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
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-[8px] border border-[var(--app-border)] bg-[var(--app-card)] text-[var(--app-text)] app-hover cursor-pointer"
                            >
                              <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                              <span>Chơi lại</span>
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
                              className="px-2.5 py-1.5 text-xs font-medium rounded-[8px] border border-[var(--app-border)] bg-[var(--app-card)] disabled:opacity-40 cursor-pointer"
                            >
                              Câu trước
                            </button>
                            <button
                              type="button"
                              disabled={
                                !activeQuestion ||
                                liveState.revealedHintsCount >= activeQuestion.hints.length ||
                                liveState.questionAnswerRevealed
                              }
                              onClick={() =>
                                onChangeLiveState((prev) => ({
                                  ...prev,
                                  revealedHintsCount: prev.revealedHintsCount + 1,
                                }))
                              }
                              className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold rounded-[8px] app-accent-btn disabled:opacity-40 cursor-pointer"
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
                              className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold rounded-[8px] bg-emerald-600 hover:bg-emerald-500 text-white cursor-pointer"
                            >
                              <Eye className="w-3.5 h-3.5" aria-hidden="true" />
                              <span>
                                {liveState.questionAnswerRevealed ? 'Ẩn đáp án' : 'Hiện đáp án'}
                              </span>
                            </button>
                            <button
                              type="button"
                              disabled={
                                liveState.questionIndex >=
                                (activeQuiz.questions?.length ?? 1) - 1
                              }
                              onClick={() =>
                                onChangeLiveState((prev) => ({
                                  ...prev,
                                  questionIndex: Math.min(
                                    (activeQuiz.questions?.length ?? 1) - 1,
                                    prev.questionIndex + 1
                                  ),
                                  revealedHintsCount: 0,
                                  questionAnswerRevealed: false,
                                }))
                              }
                              className="px-2.5 py-1.5 text-xs font-medium rounded-[8px] border border-[var(--app-border)] bg-[var(--app-card)] disabled:opacity-40 cursor-pointer"
                            >
                              Câu tiếp
                            </button>
                          </>
                        )}
                      </div>
                    </div>

                    {/* Tile quick-matrix for window-reveal OR private answer cue for clue-cards */}
                    {activeQuiz.mode === 'window-reveal' ? (
                      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-2">
                        {ensureWindowTiles(activeQuiz.tiles, activeQuiz.gridLayout).map(
                          (tile) => {
                            const opened = liveState.openedTileNumbers.includes(tile.number);
                            const focused = liveState.activeTileNumber === tile.number;
                            return (
                              <div
                                key={tile.id}
                                className={`rounded-[10px] border p-2.5 space-y-1.5 ${
                                  focused
                                    ? 'bg-amber-500/12 border-amber-500/50'
                                    : opened
                                      ? 'bg-emerald-500/10 border-emerald-500/35 opacity-80'
                                      : 'bg-[var(--app-card)] border-[var(--app-border)]'
                                }`}
                              >
                                <div className="flex items-center justify-between gap-2">
                                  <span className="text-xs font-bold text-[var(--app-text)]">
                                    Ô {tile.number}{' '}
                                    {opened && (
                                      <span className="text-emerald-600 dark:text-emerald-400 font-medium">
                                        · Đã mở
                                      </span>
                                    )}
                                  </span>
                                  <div className="flex items-center gap-1">
                                    <button
                                      type="button"
                                      onClick={() =>
                                        onChangeLiveState((prev) => ({
                                          ...prev,
                                          activeTileNumber: tile.number,
                                          activeTileAnswerRevealed: false,
                                        }))
                                      }
                                      className="px-2 py-0.5 text-[10.5px] font-semibold rounded bg-[var(--app-accent-soft)] app-accent-text cursor-pointer"
                                    >
                                      Chiếu gợi ý
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() =>
                                        onChangeLiveState((prev) => ({
                                          ...prev,
                                          openedTileNumbers: prev.openedTileNumbers.includes(
                                            tile.number
                                          )
                                            ? prev.openedTileNumbers.filter(
                                                (n) => n !== tile.number
                                              )
                                            : [...prev.openedTileNumbers, tile.number],
                                          activeTileNumber:
                                            prev.activeTileNumber === tile.number
                                              ? null
                                              : prev.activeTileNumber,
                                        }))
                                      }
                                      className="px-2 py-0.5 text-[10.5px] font-medium rounded border border-[var(--app-border)] hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
                                    >
                                      {opened ? 'Đóng' : 'Mở ô'}
                                    </button>
                                  </div>
                                </div>
                                <p className="text-[11.5px] text-[var(--app-muted)] line-clamp-2">
                                  {tile.clue || '(Chưa nhập gợi ý)'}
                                </p>
                                <p className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-400">
                                  ĐA: {tile.answer || '—'}
                                  {tile.bibleRef ? ` · ${tile.bibleRef}` : ''}
                                </p>
                              </div>
                            );
                          }
                        )}
                      </div>
                    ) : (
                      activeQuestion && (
                        <div className="rounded-[10px] border border-emerald-500/30 bg-emerald-500/8 p-3 flex flex-wrap items-center justify-between gap-2 text-xs">
                          <div>
                            <span className="font-semibold text-emerald-700 dark:text-emerald-400">
                              Đáp án câu {liveState.questionIndex + 1} (chỉ MC thấy):
                            </span>{' '}
                            <span className="font-bold text-[var(--app-text)]">
                              {activeQuestion.answer || '—'}
                            </span>
                            {activeQuestion.bibleRef && (
                              <span className="text-[var(--app-muted)]">
                                {' '}
                                ({activeQuestion.bibleRef})
                              </span>
                            )}
                          </div>
                          {activeQuestion.bibleRef && (
                            <button
                              type="button"
                              onClick={() => onProjectBibleRef(activeQuestion.bibleRef!)}
                              className="px-2.5 py-1 text-[11px] font-semibold rounded-[7px] bg-[var(--app-accent-soft)] app-accent-text cursor-pointer"
                            >
                              Chiếu câu gốc
                            </button>
                          )}
                        </div>
                      )
                    )}

                    {/* Compact Scoreboard Editor */}
                    <div className="pt-3 border-t border-[var(--app-border)] space-y-2.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--app-text)]">
                          <Trophy className="w-3.5 h-3.5 text-amber-500" aria-hidden="true" />
                          <span>Bảng điểm các đội</span>
                        </span>
                        <label className="inline-flex items-center gap-1.5 text-xs text-[var(--app-muted)] cursor-pointer">
                          <input
                            type="checkbox"
                            checked={liveState.showScoreboard}
                            onChange={(e) =>
                              onChangeLiveState((prev) => ({
                                ...prev,
                                showScoreboard: e.target.checked,
                              }))
                            }
                            className="accent-[var(--app-accent)]"
                          />
                          <span>Hiện bảng điểm trên màn chiếu</span>
                        </label>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        {liveState.teams.map((team) => (
                          <div
                            key={team.id}
                            className="inline-flex items-center gap-1.5 rounded-[9px] border border-[var(--app-border)] bg-[var(--app-card)] px-2.5 py-1.5 text-xs"
                          >
                            <span className="font-semibold text-[var(--app-text)]">
                              {team.name}
                            </span>
                            <button
                              type="button"
                              aria-label={`Trừ 5 điểm cho ${team.name}`}
                              onClick={() =>
                                onChangeLiveState((prev) => ({
                                  ...prev,
                                  teams: prev.teams.map((t) =>
                                    t.id === team.id
                                      ? { ...t, score: Math.max(0, t.score - 5) }
                                      : t
                                  ),
                                }))
                              }
                              className="p-0.5 rounded hover:bg-rose-500/15 text-rose-500 cursor-pointer"
                            >
                              <Minus className="w-3 h-3" aria-hidden="true" />
                            </button>
                            <span className="font-mono font-bold tabular-nums min-w-[24px] text-center">
                              {team.score}
                            </span>
                            <button
                              type="button"
                              aria-label={`Cộng 10 điểm cho ${team.name}`}
                              onClick={() =>
                                onChangeLiveState((prev) => ({
                                  ...prev,
                                  teams: prev.teams.map((t) =>
                                    t.id === team.id ? { ...t, score: t.score + 10 } : t
                                  ),
                                }))
                              }
                              className="px-1.5 py-0.5 rounded bg-[var(--app-accent-soft)] app-accent-text font-semibold text-[10.5px] cursor-pointer"
                            >
                              +10
                            </button>
                            {liveState.teams.length > 1 && (
                              <button
                                type="button"
                                aria-label={`Xóa ${team.name}`}
                                onClick={() =>
                                  onChangeLiveState((prev) => ({
                                    ...prev,
                                    teams: prev.teams.filter((t) => t.id !== team.id),
                                  }))
                                }
                                className="p-0.5 text-[var(--app-muted)] hover:text-rose-500 cursor-pointer"
                              >
                                <X className="w-3 h-3" aria-hidden="true" />
                              </button>
                            )}
                          </div>
                        ))}

                        {liveState.teams.length < 6 && (
                          <div className="inline-flex items-center gap-1">
                            <input
                              type="text"
                              value={newTeamName}
                              onChange={(e) => setNewTeamName(e.target.value)}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter' && newTeamName.trim()) {
                                  const name = newTeamName.trim().slice(0, 30);
                                  onChangeLiveState((prev) => ({
                                    ...prev,
                                    teams: [
                                      ...prev.teams,
                                      {
                                        id: `team-${Date.now()}`,
                                        name,
                                        score: 0,
                                      },
                                    ],
                                  }));
                                  setNewTeamName('');
                                }
                              }}
                              placeholder="Tên đội mới..."
                              aria-label="Tên đội mới"
                              className="w-28 px-2 py-1 text-xs rounded-[8px] app-input border border-[var(--app-border)] outline-none"
                            />
                            <button
                              type="button"
                              onClick={() => {
                                const name =
                                  newTeamName.trim().slice(0, 30) ||
                                  `Đội ${liveState.teams.length + 1}`;
                                onChangeLiveState((prev) => ({
                                  ...prev,
                                  teams: [
                                    ...prev.teams,
                                    { id: `team-${Date.now()}`, name, score: 0 },
                                  ],
                                }));
                                setNewTeamName('');
                              }}
                              aria-label="Thêm đội"
                              className="p-1.5 rounded-[8px] border border-[var(--app-border)] bg-[var(--app-card)] app-hover cursor-pointer"
                            >
                              <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                            </button>
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {subView === 'edit' && (
                <div className="space-y-5">
                  {speech.listening && (
                    <div className="rounded-[10px] bg-rose-500/10 border border-rose-500/30 px-3 py-2 text-xs text-rose-700 dark:text-rose-300 flex items-center justify-between gap-2">
                      <span>
                        Đang lắng nghe giọng nói tiếng Việt...{' '}
                        {speech.interimText && <em>“{speech.interimText}”</em>}
                      </span>
                      <button
                        type="button"
                        onClick={() => speech.stop()}
                        className="font-semibold underline cursor-pointer"
                      >
                        Dừng
                      </button>
                    </div>
                  )}

                  {/* General metadata */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                    <label className="space-y-1 sm:col-span-2 lg:col-span-1">
                      <span className="text-xs font-semibold text-[var(--app-muted)]">
                        Tiêu đề trò chơi
                      </span>
                      <input
                        type="text"
                        value={activeQuiz.title}
                        onChange={(e) => updateActive({ title: e.target.value })}
                        className="w-full px-3 py-2 text-sm rounded-[9px] app-input border border-[var(--app-border)] outline-none focus:border-[var(--app-accent)]"
                      />
                    </label>
                    <label className="space-y-1">
                      <span className="text-xs font-semibold text-[var(--app-muted)]">
                        Chủ đề / Nhóm
                      </span>
                      <input
                        type="text"
                        value={activeQuiz.category}
                        onChange={(e) => updateActive({ category: e.target.value })}
                        placeholder="VD: Cựu Ước, Lễ Giáng Sinh"
                        className="w-full px-3 py-2 text-sm rounded-[9px] app-input border border-[var(--app-border)] outline-none focus:border-[var(--app-accent)]"
                      />
                    </label>
                    <label className="space-y-1">
                      <span className="text-xs font-semibold text-[var(--app-muted)]">
                        Hình nền trình chiếu
                      </span>
                      <select
                        value={activeQuiz.backdropId ?? 'worship-light'}
                        onChange={(e) =>
                          updateActive({ backdropId: e.target.value as BackdropId })
                        }
                        className="w-full px-3 py-2 text-sm rounded-[9px] app-input border border-[var(--app-border)] outline-none focus:border-[var(--app-accent)]"
                      >
                        {BACKDROP_OPTIONS.map((opt) => (
                          <option key={opt.id} value={opt.id}>
                            {opt.label}
                          </option>
                        ))}
                      </select>
                    </label>
                  </div>

                  {/* Mode-specific authoring form */}
                  {activeQuiz.mode === 'window-reveal' ? (
                    <div className="space-y-4">
                      {/* Secret word & hidden image */}
                      <div className="rounded-[14px] app-card-subtle border border-[var(--app-border)] p-4 space-y-3">
                        <h3 className="text-sm font-bold text-[var(--app-text)]">
                          Từ ẩn số & Hình ảnh bí mật phía sau ô cửa sổ
                        </h3>
                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                          <label className="space-y-1">
                            <span className="text-xs font-semibold text-[var(--app-muted)]">
                              Từ ẩn số bí mật
                            </span>
                            <input
                              type="text"
                              value={activeQuiz.secretWord ?? ''}
                              onChange={(e) =>
                                updateActive({ secretWord: e.target.value })
                              }
                              placeholder="VD: GIÊ-XU CHRIST"
                              className="w-full px-3 py-2 text-sm font-semibold rounded-[9px] app-input border border-[var(--app-border)] outline-none focus:border-[var(--app-accent)]"
                            />
                          </label>
                          <label className="space-y-1">
                            <span className="text-xs font-semibold text-[var(--app-muted)]">
                              Địa chỉ Kinh Thánh gốc
                            </span>
                            <input
                              type="text"
                              value={activeQuiz.secretBibleRef ?? ''}
                              onChange={(e) =>
                                updateActive({ secretBibleRef: e.target.value })
                              }
                              placeholder="VD: Giăng 3:16"
                              className="w-full px-3 py-2 text-sm rounded-[9px] app-input border border-[var(--app-border)] outline-none focus:border-[var(--app-accent)]"
                            />
                          </label>
                          <label className="space-y-1">
                            <span className="text-xs font-semibold text-[var(--app-muted)]">
                              Số lượng ô cửa sổ
                            </span>
                            <select
                              value={activeQuiz.gridLayout ?? '2x3'}
                              onChange={(e) => {
                                const nextLayout = e.target.value as QuizGridLayout;
                                updateActive({
                                  gridLayout: nextLayout,
                                  tiles: ensureWindowTiles(activeQuiz.tiles, nextLayout),
                                });
                              }}
                              className="w-full px-3 py-2 text-sm rounded-[9px] app-input border border-[var(--app-border)] outline-none focus:border-[var(--app-accent)]"
                            >
                              {GRID_LAYOUT_OPTIONS.map((opt) => (
                                <option key={opt.id} value={opt.id}>
                                  {opt.label}
                                </option>
                              ))}
                            </select>
                          </label>
                        </div>

                        <label className="block space-y-1">
                          <span className="text-xs font-semibold text-[var(--app-muted)]">
                            Lời giải thích khi mở từ ẩn số (tuỳ chọn)
                          </span>
                          <input
                            type="text"
                            value={activeQuiz.secretDescription ?? ''}
                            onChange={(e) =>
                              updateActive({ secretDescription: e.target.value })
                            }
                            placeholder="VD: Ý nghĩa hoặc câu chuyện ngắn về từ khóa này..."
                            className="w-full px-3 py-2 text-sm rounded-[9px] app-input border border-[var(--app-border)] outline-none focus:border-[var(--app-accent)]"
                          />
                        </label>

                        <div className="flex flex-wrap items-center gap-2 pt-1">
                          <input
                            ref={imageInputRef}
                            type="file"
                            accept="image/png,image/jpeg,image/webp,image/gif"
                            onChange={(e) => {
                              void handleUploadSecretImage(e.target.files?.[0] ?? null);
                              e.target.value = '';
                            }}
                            className="hidden"
                          />
                          <button
                            type="button"
                            onClick={() => imageInputRef.current?.click()}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-[8px] border border-[var(--app-border)] bg-[var(--app-card)] text-[var(--app-text)] app-hover cursor-pointer"
                          >
                            <ImagePlus className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>
                              {activeQuiz.secretImageMediaId
                                ? 'Đổi ảnh ẩn sau ô cửa'
                                : 'Tải ảnh ẩn sau ô cửa (tuỳ chọn)'}
                            </span>
                          </button>
                          {activeQuiz.secretImageMediaId && (
                            <button
                              type="button"
                              onClick={handleRemoveSecretImage}
                              className="px-2.5 py-1.5 text-xs font-medium rounded-[8px] text-rose-600 dark:text-rose-400 hover:bg-rose-500/10 cursor-pointer"
                            >
                              Gỡ ảnh
                            </button>
                          )}
                        </div>
                      </div>

                      {/* Tile clue editors */}
                      <div className="space-y-2.5">
                        <h3 className="text-sm font-bold text-[var(--app-text)]">
                          Câu gợi ý & đáp án từng ô cửa sổ
                        </h3>
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                          {ensureWindowTiles(activeQuiz.tiles, activeQuiz.gridLayout).map(
                            (tile) => {
                              const updateTile = (patch: Partial<typeof tile>) => {
                                const next = ensureWindowTiles(
                                  activeQuiz.tiles,
                                  activeQuiz.gridLayout
                                ).map((t) =>
                                  t.number === tile.number ? { ...t, ...patch } : t
                                );
                                updateActive({ tiles: next });
                              };
                              const key = `tile-${tile.number}`;
                              return (
                                <div
                                  key={tile.id}
                                  className="rounded-[12px] border border-[var(--app-border)] bg-[var(--app-card)] p-3 space-y-2"
                                >
                                  <div className="flex items-center justify-between gap-2">
                                    <span className="text-xs font-bold app-accent-text">
                                      Ô cửa sổ số {tile.number}
                                    </span>
                                    <VoiceMicButton
                                      listening={speech.listening && activeVoiceTarget === key}
                                      supported={speech.supported}
                                      compact
                                      label={`Đọc gợi ý ô ${tile.number}`}
                                      ariaLabel={`Đọc gợi ý ô cửa sổ số ${tile.number}`}
                                      onClick={() =>
                                        toggleVoiceField(key, (spoken) =>
                                          updateTile({
                                            clue: tile.clue
                                              ? `${tile.clue} ${spoken}`
                                              : spoken,
                                          })
                                        )
                                      }
                                    />
                                  </div>
                                  <textarea
                                    rows={2}
                                    value={tile.clue}
                                    onChange={(e) => updateTile({ clue: e.target.value })}
                                    placeholder={`Nhập câu gợi ý cho ô ${tile.number}...`}
                                    className="w-full px-2.5 py-1.5 text-xs rounded-[8px] app-input border border-[var(--app-border)] outline-none focus:border-[var(--app-accent)] resize-y"
                                  />
                                  <div className="grid grid-cols-2 gap-2">
                                    <input
                                      type="text"
                                      value={tile.answer}
                                      onChange={(e) =>
                                        updateTile({ answer: e.target.value })
                                      }
                                      placeholder="Đáp án ô..."
                                      className="px-2.5 py-1.5 text-xs rounded-[8px] app-input border border-[var(--app-border)] outline-none focus:border-[var(--app-accent)]"
                                    />
                                    <input
                                      type="text"
                                      value={tile.bibleRef ?? ''}
                                      onChange={(e) =>
                                        updateTile({ bibleRef: e.target.value })
                                      }
                                      placeholder="Câu KT (tuỳ chọn)"
                                      className="px-2.5 py-1.5 text-xs rounded-[8px] app-input border border-[var(--app-border)] outline-none focus:border-[var(--app-accent)]"
                                    />
                                  </div>
                                </div>
                              );
                            }
                          )}
                        </div>
                      </div>
                    </div>
                  ) : (
                    /* Mode 2: Progressive clue question editor */
                    <div className="space-y-4">
                      {(activeQuiz.questions ?? []).map((q, qIdx) => {
                        const updateQuestion = (patch: Partial<QuizClueQuestion>) => {
                          const next = (activeQuiz.questions ?? []).map((item, idx) =>
                            idx === qIdx ? { ...item, ...patch } : item
                          );
                          updateActive({ questions: next });
                        };
                        return (
                          <div
                            key={q.id}
                            className="rounded-[14px] border border-[var(--app-border)] bg-[var(--app-card)] p-4 space-y-3"
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <span className="text-xs font-bold app-accent-text">
                                Câu đố #{qIdx + 1}
                              </span>
                              <div className="flex items-center gap-2">
                                <select
                                  value={q.difficulty}
                                  onChange={(e) =>
                                    updateQuestion({
                                      difficulty: e.target.value as QuizDifficulty,
                                    })
                                  }
                                  aria-label={`Độ khó câu ${qIdx + 1}`}
                                  className="px-2 py-1 text-xs rounded-[7px] app-input border border-[var(--app-border)]"
                                >
                                  <option value="easy">Dễ</option>
                                  <option value="medium">Trung bình</option>
                                  <option value="hard">Khó</option>
                                </select>
                                <input
                                  type="number"
                                  min={1}
                                  max={500}
                                  value={q.points}
                                  onChange={(e) =>
                                    updateQuestion({
                                      points: Math.max(1, Number(e.target.value) || 10),
                                    })
                                  }
                                  aria-label={`Điểm câu ${qIdx + 1}`}
                                  className="w-16 px-2 py-1 text-xs font-mono rounded-[7px] app-input border border-[var(--app-border)]"
                                />
                                {(activeQuiz.questions?.length ?? 0) > 1 && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      updateActive({
                                        questions: (activeQuiz.questions ?? []).filter(
                                          (_, idx) => idx !== qIdx
                                        ),
                                      })
                                    }
                                    aria-label={`Xóa câu ${qIdx + 1}`}
                                    className="p-1 text-[var(--app-muted)] hover:text-rose-500 cursor-pointer"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                                  </button>
                                )}
                              </div>
                            </div>

                            <div className="flex items-center gap-2">
                              <input
                                type="text"
                                value={q.prompt}
                                onChange={(e) =>
                                  updateQuestion({ prompt: e.target.value })
                                }
                                placeholder="VD: Đây là nhân vật nào trong Cựu Ước?"
                                className="flex-1 px-3 py-2 text-sm font-medium rounded-[9px] app-input border border-[var(--app-border)] outline-none focus:border-[var(--app-accent)]"
                              />
                              <VoiceMicButton
                                listening={
                                  speech.listening &&
                                  activeVoiceTarget === `q-${qIdx}-prompt`
                                }
                                supported={speech.supported}
                                compact
                                label={`Đọc câu hỏi ${qIdx + 1}`}
                                ariaLabel={`Đọc câu hỏi đố số ${qIdx + 1}`}
                                onClick={() =>
                                  toggleVoiceField(`q-${qIdx}-prompt`, (spoken) =>
                                    updateQuestion({
                                      prompt: q.prompt ? `${q.prompt} ${spoken}` : spoken,
                                    })
                                  )
                                }
                              />
                            </div>

                            <div className="space-y-1.5">
                              <div className="flex items-center justify-between">
                                <span className="text-[11px] font-semibold text-[var(--app-muted)]">
                                  Các câu gợi ý (mở lần lượt từng dòng)
                                </span>
                                {q.hints.length < 6 && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      updateQuestion({ hints: [...q.hints, ''] })
                                    }
                                    className="text-[11px] font-semibold app-accent-text hover:underline cursor-pointer"
                                  >
                                    + Thêm gợi ý
                                  </button>
                                )}
                              </div>
                              {q.hints.map((hint, hIdx) => (
                                <div key={hIdx} className="flex items-center gap-2">
                                  <span className="w-5 text-[11px] font-mono text-[var(--app-muted)] text-right shrink-0">
                                    {hIdx + 1}.
                                  </span>
                                  <input
                                    type="text"
                                    value={hint}
                                    onChange={(e) => {
                                      const nextHints = [...q.hints];
                                      nextHints[hIdx] = e.target.value;
                                      updateQuestion({ hints: nextHints });
                                    }}
                                    placeholder={`Nhập gợi ý ${hIdx + 1}...`}
                                    className="flex-1 px-2.5 py-1.5 text-xs rounded-[8px] app-input border border-[var(--app-border)] outline-none focus:border-[var(--app-accent)]"
                                  />
                                  <VoiceMicButton
                                    listening={
                                      speech.listening &&
                                      activeVoiceTarget === `q-${qIdx}-h-${hIdx}`
                                    }
                                    supported={speech.supported}
                                    compact
                                    label={`Đọc gợi ý ${hIdx + 1}`}
                                    ariaLabel={`Đọc gợi ý ${hIdx + 1} của câu ${qIdx + 1}`}
                                    onClick={() =>
                                      toggleVoiceField(`q-${qIdx}-h-${hIdx}`, (spoken) => {
                                        const nextHints = [...q.hints];
                                        nextHints[hIdx] = hint
                                          ? `${hint} ${spoken}`
                                          : spoken;
                                        updateQuestion({ hints: nextHints });
                                      })
                                    }
                                  />
                                  {q.hints.length > 1 && (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        updateQuestion({
                                          hints: q.hints.filter((_, i) => i !== hIdx),
                                        })
                                      }
                                      aria-label={`Xóa gợi ý ${hIdx + 1}`}
                                      className="p-1 text-[var(--app-muted)] hover:text-rose-500 cursor-pointer"
                                    >
                                      <X className="w-3.5 h-3.5" aria-hidden="true" />
                                    </button>
                                  )}
                                </div>
                              ))}
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
                              <input
                                type="text"
                                value={q.answer}
                                onChange={(e) =>
                                  updateQuestion({ answer: e.target.value })
                                }
                                placeholder="Đáp án chính xác..."
                                className="px-3 py-1.5 text-xs font-semibold rounded-[8px] app-input border border-emerald-500/35 outline-none focus:border-emerald-500"
                              />
                              <input
                                type="text"
                                value={q.bibleRef ?? ''}
                                onChange={(e) =>
                                  updateQuestion({ bibleRef: e.target.value })
                                }
                                placeholder="Địa chỉ Kinh Thánh (VD: Giăng 3:16)"
                                className="px-3 py-1.5 text-xs rounded-[8px] app-input border border-[var(--app-border)] outline-none focus:border-[var(--app-accent)]"
                              />
                            </div>
                          </div>
                        );
                      })}

                      <button
                        type="button"
                        onClick={() =>
                          updateActive({
                            questions: [
                              ...(activeQuiz.questions ?? []),
                              {
                                id: `q-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
                                prompt: 'Đây là ai trong Kinh Thánh?',
                                hints: ['Gợi ý 1...', 'Gợi ý 2...', 'Gợi ý 3...'],
                                answer: '',
                                bibleRef: '',
                                difficulty: 'medium',
                                points: 10,
                              },
                            ],
                          })
                        }
                        className="w-full py-2.5 border border-dashed border-[var(--app-border)] hover:border-[var(--app-accent)] rounded-[12px] text-xs font-semibold app-accent-text cursor-pointer"
                      >
                        + Thêm câu đố gợi ý mới
                      </button>
                    </div>
                  )}
                </div>
              )}
            </>
          )}
        </section>
      </div>
    </div>
  );
}

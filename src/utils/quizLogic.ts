import { SEED_QUIZZES } from '../data/seedQuizzes';
import type { BackdropId } from '../types/bible';
import type { ProjectorQuizPayload } from '../types/projector';
import type {
  BibleQuiz,
  QuizClueQuestion,
  QuizDifficulty,
  QuizGridLayout,
  QuizLiveState,
  QuizMode,
  QuizScoreTeam,
  QuizWindowTile,
} from '../types/quiz';

export const QUIZZES_STORAGE_KEY = 'lhs_quizzes_v1';

export const GRID_LAYOUT_OPTIONS: Array<{
  id: QuizGridLayout;
  label: string;
  cols: number;
  rows: number;
  count: number;
}> = [
  { id: '2x2', label: '2 × 2 (4 ô)', cols: 2, rows: 2, count: 4 },
  { id: '2x3', label: '2 × 3 (6 ô)', cols: 3, rows: 2, count: 6 },
  { id: '3x3', label: '3 × 3 (9 ô)', cols: 3, rows: 3, count: 9 },
  { id: '3x4', label: '3 × 4 (12 ô)', cols: 4, rows: 3, count: 12 },
  { id: '4x4', label: '4 × 4 (16 ô)', cols: 4, rows: 4, count: 16 },
];

export function getGridDimensions(layout?: QuizGridLayout): {
  cols: number;
  rows: number;
  count: number;
} {
  const found = GRID_LAYOUT_OPTIONS.find((opt) => opt.id === layout);
  return found ?? GRID_LAYOUT_OPTIONS[1]; // default 2x3 (6 tiles)
}

export function ensureWindowTiles(
  existing: QuizWindowTile[] | undefined,
  layout: QuizGridLayout = '2x3'
): QuizWindowTile[] {
  const { count } = getGridDimensions(layout);
  const byNumber = new Map<number, QuizWindowTile>();
  for (const tile of existing ?? []) {
    if (tile && Number.isFinite(tile.number) && tile.number >= 1) {
      byNumber.set(Math.floor(tile.number), tile);
    }
  }
  const out: QuizWindowTile[] = [];
  for (let i = 1; i <= count; i++) {
    const prev = byNumber.get(i);
    if (prev) {
      out.push({
        id: prev.id || `tile-${i}`,
        number: i,
        clue: prev.clue ?? '',
        answer: prev.answer ?? '',
        bibleRef: prev.bibleRef || undefined,
      });
    } else {
      out.push({
        id: `tile-${i}-${Date.now().toString(36)}`,
        number: i,
        clue: '',
        answer: '',
      });
    }
  }
  return out;
}

export function isRevealableLetter(ch: string): boolean {
  return /[\p{L}\p{N}]/u.test(ch);
}

/**
 * Deterministically mask characters of a Vietnamese secret word/phrase.
 * Preserves spaces, hyphens, and punctuation. As more window tiles are opened,
 * a proportional subset of letters are gently revealed as hints.
 */
export function buildMaskedSecretTokens(
  secretWord: string,
  openedCount: number,
  totalCount: number,
  revealAll: boolean
): Array<{ char: string; isSpacer: boolean; revealed: boolean }> {
  const upper = secretWord.trim().toLocaleUpperCase('vi-VN');
  if (!upper) return [];
  const chars = Array.from(upper);
  const letterIndices: number[] = [];
  chars.forEach((ch, idx) => {
    if (isRevealableLetter(ch)) letterIndices.push(idx);
  });

  if (revealAll) {
    return chars.map((char) => ({
      char,
      isSpacer: !isRevealableLetter(char),
      revealed: true,
    }));
  }

  // Deterministic pseudo-random shuffle based on letter positions & string length
  const ordered = [...letterIndices].sort((a, b) => {
    const scoreA = ((a + 1) * 37 + letterIndices.length * 13) % 97;
    const scoreB = ((b + 1) * 37 + letterIndices.length * 13) % 97;
    return scoreA - scoreB || a - b;
  });

  const safeTotal = Math.max(1, totalCount);
  const ratio = Math.min(1, Math.max(0, openedCount / safeTotal));
  // Never reveal 100% before host hits revealAll so suspense stays alive
  const maxHintReveal = Math.max(0, letterIndices.length - 1);
  const revealCount =
    openedCount <= 0
      ? 0
      : Math.min(maxHintReveal, Math.floor(ratio * letterIndices.length * 0.65));

  const revealedSet = new Set(ordered.slice(0, revealCount));
  return chars.map((char, idx) => ({
    char,
    isSpacer: !isRevealableLetter(char),
    revealed: !isRevealableLetter(char) || revealedSet.has(idx),
  }));
}

export function createInitialQuizLiveState(quiz: BibleQuiz): QuizLiveState {
  return {
    quizId: quiz.id,
    openedTileNumbers: [],
    activeTileNumber: null,
    activeTileAnswerRevealed: false,
    secretWordRevealed: false,
    showWordSlots: true,
    questionIndex: 0,
    revealedHintsCount: 0,
    questionAnswerRevealed: false,
    showScoreboard: false,
    teams: [
      { id: 'team-a', name: 'Đội 1', score: 0 },
      { id: 'team-b', name: 'Đội 2', score: 0 },
    ],
  };
}

export function sanitizeQuizTile(raw: unknown, fallbackNumber: number): QuizWindowTile | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  return {
    id:
      typeof obj.id === 'string' && obj.id.trim()
        ? obj.id.slice(0, 80)
        : `tile-${fallbackNumber}`,
    number:
      typeof obj.number === 'number' && Number.isFinite(obj.number) && obj.number >= 1
        ? Math.floor(obj.number)
        : fallbackNumber,
    clue: typeof obj.clue === 'string' ? obj.clue.slice(0, 400) : '',
    answer: typeof obj.answer === 'string' ? obj.answer.slice(0, 200) : '',
    bibleRef:
      typeof obj.bibleRef === 'string' && obj.bibleRef.trim()
        ? obj.bibleRef.trim().slice(0, 80)
        : undefined,
  };
}

export function sanitizeQuizQuestion(
  raw: unknown,
  fallbackIndex: number
): QuizClueQuestion | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  const hints = Array.isArray(obj.hints)
    ? obj.hints
        .filter((h): h is string => typeof h === 'string')
        .map((h) => h.trim().slice(0, 320))
        .filter(Boolean)
        .slice(0, 6)
    : [];
  const options = Array.isArray(obj.options)
    ? obj.options
        .filter((o): o is string => typeof o === 'string')
        .map((o) => o.trim().slice(0, 120))
        .filter(Boolean)
        .slice(0, 6)
    : undefined;
  const diff: QuizDifficulty =
    obj.difficulty === 'easy' || obj.difficulty === 'hard' ? obj.difficulty : 'medium';
  const points =
    typeof obj.points === 'number' && Number.isFinite(obj.points)
      ? Math.min(500, Math.max(1, Math.round(obj.points)))
      : 10;

  return {
    id:
      typeof obj.id === 'string' && obj.id.trim()
        ? obj.id.slice(0, 80)
        : `q-${fallbackIndex + 1}`,
    prompt: typeof obj.prompt === 'string' ? obj.prompt.slice(0, 300) : '',
    hints: hints.length > 0 ? hints : [''],
    options: options && options.length > 0 ? options : undefined,
    answer: typeof obj.answer === 'string' ? obj.answer.slice(0, 200) : '',
    bibleRef:
      typeof obj.bibleRef === 'string' && obj.bibleRef.trim()
        ? obj.bibleRef.trim().slice(0, 80)
        : undefined,
    difficulty: diff,
    points,
  };
}

export function sanitizeQuiz(raw: unknown): BibleQuiz | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  const id = typeof obj.id === 'string' ? obj.id.trim() : '';
  if (!id) return null;

  const mode: QuizMode = obj.mode === 'clue-cards' ? 'clue-cards' : 'window-reveal';
  const validLayouts = new Set<QuizGridLayout>(['2x2', '2x3', '3x3', '3x4', '4x4']);
  const gridLayout: QuizGridLayout = validLayouts.has(obj.gridLayout as QuizGridLayout)
    ? (obj.gridLayout as QuizGridLayout)
    : '2x3';

  const tiles = Array.isArray(obj.tiles)
    ? obj.tiles
        .map((t, idx) => sanitizeQuizTile(t, idx + 1))
        .filter((t): t is QuizWindowTile => t !== null)
    : undefined;
  const questions = Array.isArray(obj.questions)
    ? obj.questions
        .map((q, idx) => sanitizeQuizQuestion(q, idx))
        .filter((q): q is QuizClueQuestion => q !== null)
    : undefined;

  return {
    id: id.slice(0, 100),
    title:
      typeof obj.title === 'string' && obj.title.trim()
        ? obj.title.trim().slice(0, 140)
        : 'Đố Kinh Thánh mới',
    subtitle:
      typeof obj.subtitle === 'string' && obj.subtitle.trim()
        ? obj.subtitle.trim().slice(0, 220)
        : undefined,
    category:
      typeof obj.category === 'string' && obj.category.trim()
        ? obj.category.trim().slice(0, 60)
        : 'Đố Kinh Thánh',
    mode,
    backdropId:
      typeof obj.backdropId === 'string' && obj.backdropId.trim()
        ? (obj.backdropId as BackdropId)
        : 'worship-light',
    secretWord:
      typeof obj.secretWord === 'string' ? obj.secretWord.slice(0, 100) : undefined,
    secretDescription:
      typeof obj.secretDescription === 'string'
        ? obj.secretDescription.slice(0, 320)
        : undefined,
    secretBibleRef:
      typeof obj.secretBibleRef === 'string' && obj.secretBibleRef.trim()
        ? obj.secretBibleRef.trim().slice(0, 80)
        : undefined,
    secretImageMediaId:
      typeof obj.secretImageMediaId === 'string' && obj.secretImageMediaId.trim()
        ? obj.secretImageMediaId.trim().slice(0, 120)
        : undefined,
    gridLayout,
    tiles: mode === 'window-reveal' ? ensureWindowTiles(tiles, gridLayout) : tiles,
    questions:
      mode === 'clue-cards'
        ? questions && questions.length > 0
          ? questions
          : [
              {
                id: 'q-1',
                prompt: 'Đây là ai trong Kinh Thánh?',
                hints: ['Nhập gợi ý 1...'],
                answer: '',
                difficulty: 'easy',
                points: 10,
              },
            ]
        : questions,
    updatedAt:
      typeof obj.updatedAt === 'number' && Number.isFinite(obj.updatedAt)
        ? obj.updatedAt
        : Date.now(),
  };
}

export function sanitizeQuizTeams(raw: unknown): QuizScoreTeam[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((t): t is Record<string, unknown> => Boolean(t && typeof t === 'object'))
    .slice(0, 6)
    .map((t, idx) => ({
      id: typeof t.id === 'string' && t.id.trim() ? t.id.slice(0, 40) : `team-${idx + 1}`,
      name:
        typeof t.name === 'string' && t.name.trim()
          ? t.name.trim().slice(0, 40)
          : `Đội ${idx + 1}`,
      score: typeof t.score === 'number' && Number.isFinite(t.score) ? Math.round(t.score) : 0,
    }));
}

export function buildProjectorQuizPayload(
  quiz: BibleQuiz,
  liveState: QuizLiveState
): ProjectorQuizPayload {
  const safeTiles =
    quiz.mode === 'window-reveal'
      ? ensureWindowTiles(quiz.tiles, quiz.gridLayout ?? '2x3')
      : [];
  const safeQuestions = quiz.questions ?? [];
  const safeQIdx =
    safeQuestions.length > 0
      ? Math.min(safeQuestions.length - 1, Math.max(0, liveState.questionIndex))
      : 0;
  const activeQ = safeQuestions[safeQIdx];
  const maxHints = activeQ?.hints.length ?? 0;

  return {
    kind: 'quiz',
    quizId: quiz.id,
    title: quiz.title,
    category: quiz.category,
    mode: quiz.mode,
    backdropId: quiz.backdropId,
    secretWord: quiz.secretWord,
    secretDescription: quiz.secretDescription,
    secretBibleRef: quiz.secretBibleRef,
    secretImageMediaId: quiz.secretImageMediaId,
    gridLayout: quiz.gridLayout ?? '2x3',
    tiles: safeTiles,
    openedTileNumbers: liveState.openedTileNumbers,
    activeTileNumber: liveState.activeTileNumber,
    activeTileAnswerRevealed: liveState.activeTileAnswerRevealed,
    secretWordRevealed: liveState.secretWordRevealed,
    showWordSlots: liveState.showWordSlots,
    questions: safeQuestions,
    questionIndex: safeQIdx,
    revealedHintsCount: Math.min(maxHints, Math.max(0, liveState.revealedHintsCount)),
    questionAnswerRevealed: liveState.questionAnswerRevealed,
    showScoreboard: liveState.showScoreboard,
    teams: liveState.teams,
  };
}

export function sanitizeProjectorQuizPayload(raw: unknown): ProjectorQuizPayload | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  const quiz = sanitizeQuiz({
    id: obj.quizId ?? 'quiz',
    title: obj.title,
    category: obj.category,
    mode: obj.mode,
    backdropId: obj.backdropId,
    secretWord: obj.secretWord,
    secretDescription: obj.secretDescription,
    secretBibleRef: obj.secretBibleRef,
    secretImageMediaId: obj.secretImageMediaId,
    gridLayout: obj.gridLayout,
    tiles: obj.tiles,
    questions: obj.questions,
  });
  if (!quiz) return null;

  const totalTiles = getGridDimensions(quiz.gridLayout).count;
  const openedTileNumbers = Array.isArray(obj.openedTileNumbers)
    ? Array.from(
        new Set(
          obj.openedTileNumbers
            .map((n) => Math.floor(Number(n)))
            .filter((n) => Number.isFinite(n) && n >= 1 && n <= totalTiles)
        )
      )
    : [];

  const activeNumRaw = obj.activeTileNumber;
  const activeTileNumber =
    typeof activeNumRaw === 'number' &&
    Number.isFinite(activeNumRaw) &&
    activeNumRaw >= 1 &&
    activeNumRaw <= totalTiles
      ? Math.floor(activeNumRaw)
      : null;

  const qCount = quiz.questions?.length ?? 0;
  const questionIndex =
    qCount > 0 && typeof obj.questionIndex === 'number' && Number.isFinite(obj.questionIndex)
      ? Math.min(qCount - 1, Math.max(0, Math.floor(obj.questionIndex)))
      : 0;
  const hintCount = quiz.questions?.[questionIndex]?.hints.length ?? 0;
  const revealedHintsCount =
    typeof obj.revealedHintsCount === 'number' && Number.isFinite(obj.revealedHintsCount)
      ? Math.min(hintCount, Math.max(0, Math.floor(obj.revealedHintsCount)))
      : 0;

  return {
    kind: 'quiz',
    quizId: quiz.id,
    title: quiz.title,
    category: quiz.category,
    mode: quiz.mode,
    backdropId: quiz.backdropId,
    secretWord: quiz.secretWord,
    secretDescription: quiz.secretDescription,
    secretBibleRef: quiz.secretBibleRef,
    secretImageMediaId: quiz.secretImageMediaId,
    gridLayout: quiz.gridLayout ?? '2x3',
    tiles: quiz.tiles ?? [],
    openedTileNumbers,
    activeTileNumber,
    activeTileAnswerRevealed: Boolean(obj.activeTileAnswerRevealed),
    secretWordRevealed: Boolean(obj.secretWordRevealed),
    showWordSlots: obj.showWordSlots !== false,
    questions: quiz.questions ?? [],
    questionIndex,
    revealedHintsCount,
    questionAnswerRevealed: Boolean(obj.questionAnswerRevealed),
    showScoreboard: Boolean(obj.showScoreboard),
    teams: sanitizeQuizTeams(obj.teams),
  };
}

export function buildEmptyQuiz(mode: QuizMode): BibleQuiz {
  const id = `quiz-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  if (mode === 'window-reveal') {
    return {
      id,
      title: 'Mở ô tìm từ ẩn số mới',
      subtitle: 'Chọn từng ô cửa sổ để trả lời gợi ý và mở khóa từ bí mật',
      category: 'Nhân vật Kinh Thánh',
      mode: 'window-reveal',
      backdropId: 'worship-light',
      secretWord: 'TỪ BÍ MẬT',
      secretDescription: '',
      secretBibleRef: '',
      gridLayout: '2x3',
      tiles: ensureWindowTiles([], '2x3'),
      updatedAt: Date.now(),
    };
  }
  return {
    id,
    title: 'Bộ câu đố gợi ý mới',
    subtitle: 'Mở từng gợi ý theo thứ tự để các đội đoán đáp án',
    category: 'Tổng hợp',
    mode: 'clue-cards',
    backdropId: 'open-scripture',
    questions: [
      {
        id: `q-${Date.now()}`,
        prompt: 'Đây là nhân vật / sự kiện nào trong Kinh Thánh?',
        hints: ['Gợi ý 1...', 'Gợi ý 2...', 'Gợi ý 3...'],
        answer: '',
        bibleRef: '',
        difficulty: 'easy',
        points: 10,
      },
    ],
    updatedAt: Date.now(),
  };
}

export function loadQuizzes(): BibleQuiz[] {
  if (typeof window === 'undefined') return SEED_QUIZZES;
  try {
    const raw = window.localStorage.getItem(QUIZZES_STORAGE_KEY);
    if (!raw) return SEED_QUIZZES;
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return SEED_QUIZZES;
    const clean = parsed
      .map(sanitizeQuiz)
      .filter((q): q is BibleQuiz => q !== null);
    return clean.length > 0 ? clean : SEED_QUIZZES;
  } catch {
    return SEED_QUIZZES;
  }
}

export function saveQuizzes(quizzes: BibleQuiz[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(QUIZZES_STORAGE_KEY, JSON.stringify(quizzes));
  } catch {
    // Ignore storage quota errors
  }
}

function normalizeQuizSearchText(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'd')
    .toLowerCase()
    .trim();
}

export function getMissingSeedQuizzes(current: BibleQuiz[]): BibleQuiz[] {
  const existingIds = new Set(current.map((q) => q.id));
  return SEED_QUIZZES.filter((seed) => !existingIds.has(seed.id));
}

export function mergeMissingSeedQuizzes(current: BibleQuiz[]): BibleQuiz[] {
  const missing = getMissingSeedQuizzes(current);
  if (missing.length === 0) return current;
  return [...current, ...missing];
}

export function countQuizItems(quiz: BibleQuiz): number {
  return quiz.mode === 'window-reveal'
    ? getGridDimensions(quiz.gridLayout).count
    : quiz.questions?.length ?? 0;
}

export function filterQuizzes(
  quizzes: BibleQuiz[],
  modeFilter: 'all' | QuizMode,
  rawQuery: string
): BibleQuiz[] {
  const byMode =
    modeFilter === 'all' ? quizzes : quizzes.filter((q) => q.mode === modeFilter);
  const needle = normalizeQuizSearchText(rawQuery);
  if (!needle) return byMode;

  return byMode.filter((quiz) => {
    const parts: string[] = [
      quiz.title,
      quiz.category,
      quiz.subtitle ?? '',
      quiz.secretWord ?? '',
      quiz.secretBibleRef ?? '',
    ];
    for (const tile of quiz.tiles ?? []) {
      parts.push(tile.clue, tile.answer, tile.bibleRef ?? '');
    }
    for (const q of quiz.questions ?? []) {
      parts.push(q.prompt, q.answer, q.bibleRef ?? '', ...q.hints, ...(q.options ?? []));
    }
    return normalizeQuizSearchText(parts.join(' ')).includes(needle);
  });
}


import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { SEED_QUIZZES } from '../data/seedQuizzes.ts';
import {
  buildEmptyQuiz,
  buildMaskedSecretTokens,
  buildProjectorQuizPayload,
  countQuizItems,
  createInitialQuizLiveState,
  ensureWindowTiles,
  filterQuizzes,
  getGridDimensions,
  getMissingSeedQuizzes,
  mergeMissingSeedQuizzes,
  sanitizeProjectorQuizPayload,
  sanitizeQuiz,
} from './quizLogic.ts';

describe('quizLogic grid and window tile helpers', () => {
  it('resolves grid dimensions and pads/preserves tiles cleanly', () => {
    assert.deepEqual(getGridDimensions('3x3').count, 9);
    const existing = [
      { id: 't1', number: 1, clue: 'Gợi ý 1', answer: 'Đáp án 1' },
      { id: 't2', number: 2, clue: 'Gợi ý 2', answer: 'Đáp án 2' },
    ];
    const resized = ensureWindowTiles(existing, '2x2');
    assert.equal(resized.length, 4);
    assert.equal(resized[0].clue, 'Gợi ý 1');
    assert.equal(resized[1].answer, 'Đáp án 2');
    assert.equal(resized[3].number, 4);
  });

  it('masks Vietnamese secret words deterministically and reveals all when requested', () => {
    const hidden = buildMaskedSecretTokens('GIÊ-XU CHRIST', 0, 6, false);
    assert.ok(hidden.some((t) => t.isSpacer && t.char === '-'));
    assert.ok(hidden.some((t) => t.isSpacer && t.char === ' '));
    assert.equal(hidden.filter((t) => !t.isSpacer && t.revealed).length, 0);

    const partialA = buildMaskedSecretTokens('GIÊ-XU CHRIST', 3, 6, false);
    const partialB = buildMaskedSecretTokens('GIÊ-XU CHRIST', 3, 6, false);
    assert.deepEqual(partialA, partialB);
    const revealedCount = partialA.filter((t) => !t.isSpacer && t.revealed).length;
    assert.ok(revealedCount > 0 && revealedCount < partialA.filter((t) => !t.isSpacer).length);

    const all = buildMaskedSecretTokens('GIÊ-XU CHRIST', 0, 6, true);
    assert.ok(all.every((t) => t.revealed));
  });
});

describe('quizLogic sanitization & projector payload', () => {
  it('creates valid empty quizzes for both modes', () => {
    const win = buildEmptyQuiz('window-reveal');
    assert.equal(win.mode, 'window-reveal');
    assert.equal(win.tiles?.length, 6);

    const clue = buildEmptyQuiz('clue-cards');
    assert.equal(clue.mode, 'clue-cards');
    assert.equal(clue.questions?.length, 1);
  });

  it('sanitizes seed quizzes and projector payloads safely within bounds', () => {
    const seed = SEED_QUIZZES[0];
    const live = createInitialQuizLiveState(seed);
    const payload = buildProjectorQuizPayload(seed, {
      ...live,
      openedTileNumbers: [1, 3, 999],
      activeTileNumber: 2,
      activeTileAnswerRevealed: false,
    });
    const clean = sanitizeProjectorQuizPayload(payload);
    assert.ok(clean);
    assert.equal(clean.kind, 'quiz');
    assert.deepEqual(clean.openedTileNumbers, [1, 3]);
    assert.equal(clean.activeTileNumber, 2);
    assert.equal(clean.tiles.length, 6);

    assert.equal(sanitizeQuiz({ id: '' }), null);
  });

  it('clamps clue-card questionIndex and revealedHintsCount safely', () => {
    const hintDeck = SEED_QUIZZES.find((q) => q.mode === 'clue-cards')!;
    const clean = sanitizeProjectorQuizPayload({
      kind: 'quiz',
      quizId: hintDeck.id,
      title: hintDeck.title,
      mode: 'clue-cards',
      questions: hintDeck.questions,
      questionIndex: 99,
      revealedHintsCount: 50,
      teams: [{ id: 'a', name: 'Đội Thanh Niên', score: 25 }],
    });
    assert.ok(clean);
    assert.equal(clean.questionIndex, hintDeck.questions!.length - 1);
    const lastHintsLen = hintDeck.questions![clean.questionIndex].hints.length;
    assert.equal(clean.revealedHintsCount, lastHintsLen);
    assert.equal(clean.teams[0].score, 25);
  });

  it('validates the full curated SEED_QUIZZES library integrity', () => {
    assert.ok(SEED_QUIZZES.length >= 13);
    const ids = new Set(SEED_QUIZZES.map((q) => q.id));
    assert.equal(ids.size, SEED_QUIZZES.length);
    let totalItems = 0;
    for (const quiz of SEED_QUIZZES) {
      assert.ok(sanitizeQuiz(quiz), `Seed quiz ${quiz.id} should sanitize cleanly`);
      totalItems += countQuizItems(quiz);
      if (quiz.mode === 'window-reveal') {
        const expected = getGridDimensions(quiz.gridLayout).count;
        assert.equal(quiz.tiles?.length, expected, `${quiz.id} tile count mismatch`);
        assert.ok(quiz.secretWord && quiz.secretWord.trim().length > 0);
        for (const t of quiz.tiles ?? []) {
          assert.ok(t.clue.trim().length > 0 && t.answer.trim().length > 0);
        }
      } else {
        assert.ok((quiz.questions?.length ?? 0) >= 5, `${quiz.id} should have >=5 questions`);
        for (const q of quiz.questions ?? []) {
          assert.ok(q.prompt.trim().length > 0 && q.answer.trim().length > 0);
          assert.ok(q.hints.length >= 2);
        }
      }
    }
    assert.ok(totalItems >= 80);
  });

  it('detects/merges missing seed quizzes without overwriting user edits and filters diacritic-insensitively', () => {
    const editedFirst = { ...SEED_QUIZZES[0], title: 'Bản đã chỉnh sửa riêng' };
    const missing = getMissingSeedQuizzes([editedFirst]);
    assert.equal(missing.length, SEED_QUIZZES.length - 1);

    const merged = mergeMissingSeedQuizzes([editedFirst]);
    assert.equal(merged.length, SEED_QUIZZES.length);
    assert.equal(merged[0].title, 'Bản đã chỉnh sửa riêng');

    const byName = filterQuizzes(SEED_QUIZZES, 'all', 'giang sinh');
    assert.ok(byName.some((q) => q.id === 'quiz-seed-christmas-windows'));

    const byInnerClue = filterQuizzes(SEED_QUIZZES, 'clue-cards', 'ba-ti-me');
    assert.ok(byInnerClue.some((q) => q.id === 'quiz-seed-miracles-parables'));

    const empty = filterQuizzes(SEED_QUIZZES, 'window-reveal', 'ba-ti-me');
    assert.equal(empty.length, 0);
  });
});

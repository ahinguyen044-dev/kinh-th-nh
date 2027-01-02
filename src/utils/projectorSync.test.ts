import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  buildPopupFeaturesForScreen,
  buildProjectorUrl,
  getDefaultDualScreenMode,
  getProjectorSummaryLabel,
  isProjectorWindow,
  resolveProjectorScreen,
  sanitizeProjectorMessage,
  sanitizeProjectorState,
  sanitizeScreenBounds,
  selectSecondaryScreen,
  shouldRouteToSecondScreen,
  stepProjectorIndex,
} from './projectorSync.ts';

describe('projector URL detection', () => {
  it('detects ?projector=1 accurately', () => {
    assert.equal(isProjectorWindow('?projector=1'), true);
    assert.equal(isProjectorWindow('?foo=bar&projector=1'), true);
    assert.equal(isProjectorWindow('?projector=0'), false);
    assert.equal(isProjectorWindow(''), false);
  });

  it('builds a clean projector URL preserving origin', () => {
    assert.equal(
      buildProjectorUrl('http://localhost:3000/sermons#top'),
      'http://localhost:3000/sermons?projector=1'
    );
    assert.equal(
      buildProjectorUrl('http://localhost:3000/sermons#top', { autoFullscreen: true }),
      'http://localhost:3000/sermons?projector=1&autofullscreen=1'
    );
  });
});

describe('sanitizeProjectorState', () => {
  it('clamps zoom scales to 0.5-3.0 and strips unsafe backgroundUrl schemes', () => {
    const state = sanitizeProjectorState({
      version: 1,
      updatedAt: 1000,
      translation: 'bilingual',
      deckZoom: 9,
      blackout: false,
      whiteout: false,
      hideText: false,
      settings: {
        backdropId: 'dawn-mountain',
        scrimOpacity: 150,
        fontFamily: 'serif',
        fontScale: 0.1,
        textAlign: 'center',
        versesPerSlide: 2,
        showVerseNumbers: true,
        showTranslationCredit: true,
      },
      payload: {
        kind: 'slide',
        sourceType: 'sermon',
        deckId: 'd1',
        deckTitle: 'Bài giảng',
        totalSlides: 1,
        slideIndex: 5,
        slides: [
          {
            index: 1,
            title: 'Tiêu đề',
            body: ['Nội dung'],
            references: [],
            style: { backgroundUrl: 'javascript:alert(1)' },
          },
        ],
      },
    });

    assert.ok(state);
    assert.equal(state.deckZoom, 3);
    assert.equal(state.settings.fontScale, 0.5);
    assert.equal(state.settings.scrimOpacity, 85);
    assert.equal(state.payload.kind, 'slide');
    if (state.payload.kind === 'slide') {
      assert.equal(state.payload.slideIndex, 0);
      assert.equal(state.payload.slides[0].style?.backgroundUrl, undefined);
    }
  });

  it('rejects unknown version numbers and invalid messages', () => {
    assert.equal(sanitizeProjectorState({ version: 2 }), null);
    assert.equal(sanitizeProjectorMessage({ type: 'UNKNOWN' }), null);
    assert.deepEqual(sanitizeProjectorMessage({ type: 'PROJECTOR_READY', ts: 42 }), {
      type: 'PROJECTOR_READY',
      ts: 42,
    });
  });

  it('falls back to idle when bible verses array is empty', () => {
    const state = sanitizeProjectorState({
      version: 1,
      updatedAt: 1,
      payload: { kind: 'bible', verses: [] },
      settings: {},
      translation: 'vi',
      deckZoom: 1,
      blackout: false,
      whiteout: false,
      hideText: false,
    });
    assert.ok(state);
    assert.equal(state.payload.kind, 'idle');
  });
});

describe('navigation & labels', () => {
  it('steps slide indices cleanly within bounds', () => {
    assert.equal(stepProjectorIndex(0, 3, -1), 0);
    assert.equal(stepProjectorIndex(0, 3, 1), 1);
    assert.equal(stepProjectorIndex(2, 3, 1), 2);
  });

  it('formats concise summary labels for live control bar', () => {
    const idle = sanitizeProjectorState({
      version: 1,
      payload: { kind: 'idle' },
    })!;
    assert.equal(getProjectorSummaryLabel(idle), 'Màn chờ');

    const bible = sanitizeProjectorState({
      version: 1,
      translation: 'ede',
      payload: {
        kind: 'bible',
        canonicalLabel: 'Giăng 3:16',
        bookName: 'Giăng',
        edeBookName: 'Y-Yôhan',
        chapter: 3,
        isWholeChapter: false,
        translationLabel: 'Ede',
        verses: [{ verse: 16, text: 'Klei Aê Diê...' }],
        slideIndex: 0,
      },
    })!;
    assert.equal(getProjectorSummaryLabel(bible), 'Y-Yôhan 3');
  });

  it('routes present actions to Screen 2 according to mode and connected display', () => {
    assert.equal(shouldRouteToSecondScreen('auto', false, false), false);
    assert.equal(shouldRouteToSecondScreen('auto', false, true), true);
    assert.equal(shouldRouteToSecondScreen('auto', true, false), true);
    assert.equal(shouldRouteToSecondScreen('always', false, false), true);
    assert.equal(shouldRouteToSecondScreen('single', false, true), false);
    assert.equal(shouldRouteToSecondScreen('single', true, true), true);
  });

  it('defaults Web mode to always open Screen 2 and Electron to auto display detection', () => {
    assert.equal(getDefaultDualScreenMode(false), 'always');
    assert.equal(getDefaultDualScreenMode(true), 'auto');
  });
});

describe('extend mode secondary display helpers', () => {
  it('selects external secondary monitor distinct from current screen', () => {
    const laptop = { left: 0, top: 0, width: 1536, height: 864, isPrimary: true, isInternal: true };
    const projector = { left: 1536, top: 0, width: 1920, height: 1080, isPrimary: false, isInternal: false };

    assert.equal(selectSecondaryScreen([laptop], laptop), null);
    assert.equal(selectSecondaryScreen([laptop, projector], laptop), projector);
    assert.equal(selectSecondaryScreen([laptop, projector], projector), laptop);
  });

  it('keeps projector fullscreen on Monitor 2 instead of bouncing back to Monitor 1', () => {
    const laptop = { left: 0, top: 0, width: 1536, height: 864, isPrimary: true, isInternal: true };
    const projector = { left: 1536, top: 0, width: 1920, height: 1080, isPrimary: false, isInternal: false };

    // When projector window is currently on Monitor 1, fullscreen jumps to Monitor 2
    assert.equal(resolveProjectorScreen([laptop, projector], laptop), projector);
    // When projector window is ALREADY on Monitor 2, fullscreen stays on Monitor 2
    assert.equal(resolveProjectorScreen([laptop, projector], projector), projector);
    // When Screen 1 explicitly specified Monitor 2 bounds, always prefer those bounds
    assert.equal(resolveProjectorScreen([laptop, projector], laptop, projector), projector);
    assert.equal(resolveProjectorScreen([laptop, projector], projector, projector), projector);
    // Single monitor fallback
    assert.equal(resolveProjectorScreen([laptop], laptop), laptop);
  });

  it('builds valid popup geometry string for Monitor 2 coordinates', () => {
    const features = buildPopupFeaturesForScreen({
      left: 1920.4,
      top: -10.2,
      width: 1280,
      height: 720,
    });
    assert.ok(features.includes('popup=yes'));
    assert.ok(features.includes('fullscreen=yes'));
    assert.ok(features.includes('left=1920'));
    assert.ok(features.includes('top=-10'));
    assert.ok(features.includes('width=1280'));
    assert.ok(features.includes('height=720'));
  });

  it('sanitizes MOVE_TO_SCREEN messages and rejects invalid screen bounds', () => {
    assert.equal(sanitizeScreenBounds({ left: 0, top: 0, width: 0, height: 720 }), null);
    assert.equal(sanitizeProjectorMessage({ type: 'MOVE_TO_SCREEN', bounds: null, ts: 1 }), null);
    assert.deepEqual(
      sanitizeProjectorMessage({
        type: 'MOVE_TO_SCREEN',
        bounds: { left: 1920, top: 0, width: 1280, height: 720, isPrimary: false },
        autoFullscreen: true,
        ts: 99,
      }),
      {
        type: 'MOVE_TO_SCREEN',
        bounds: {
          left: 1920,
          top: 0,
          width: 1280,
          height: 720,
          isPrimary: false,
          isInternal: undefined,
          label: undefined,
        },
        autoFullscreen: true,
        ts: 99,
      }
    );
  });

  it('sanitizes live Bible style overrides and reflects titleOverride in summary label', () => {
    const state = sanitizeProjectorState({
      version: 1,
      updatedAt: 1000,
      translation: 'vi',
      deckZoom: 1,
      blackout: false,
      whiteout: false,
      hideText: false,
      settings: {
        backdropId: 'open-scripture',
        scrimOpacity: 45,
        fontFamily: 'serif',
        fontScale: 1.25,
        textAlign: 'right',
        versesPerSlide: 1,
        showVerseNumbers: true,
        showTranslationCredit: true,
        bibleTextColor: '#fde047',
        bibleRefColor: 'not-a-color',
        bibleRefScale: 5,
        bibleContentWidth: 'full',
        biblePaddingX: -3,
      },
      payload: {
        kind: 'bible',
        canonicalLabel: 'Ma-thi-ơ 4:4',
        bookName: 'Ma-thi-ơ',
        edeBookName: 'Y-Mathiơ',
        chapter: 4,
        isWholeChapter: false,
        translationLabel: 'Bản Truyền Thống 1926',
        titleOverride: 'Lời Hứa Đặc Biệt — Ma-thi-ơ 4:4',
        verses: [{ verse: 4, text: 'Người ta sống chẳng phải chỉ nhờ bánh mà thôi.' }],
        slideIndex: 0,
      },
    });

    assert.ok(state);
    assert.equal(state.settings.textAlign, 'right');
    assert.equal(state.settings.bibleTextColor, '#FDE047');
    assert.equal(state.settings.bibleRefColor, undefined);
    assert.equal(state.settings.bibleRefScale, 1.8);
    assert.equal(state.settings.bibleContentWidth, 'full');
    assert.equal(state.settings.biblePaddingX, 0);
    assert.equal(getProjectorSummaryLabel(state), 'Lời Hứa Đặc Biệt — Ma-thi-ơ 4:4');
  });

  it('sanitizes video projector payload and summarizes playing/paused state', () => {
    const playing = sanitizeProjectorState({
      version: 1,
      updatedAt: 2000,
      translation: 'vi',
      deckZoom: 1,
      blackout: false,
      whiteout: false,
      hideText: false,
      settings: {},
      payload: {
        kind: 'video',
        videoId: 'vid-42',
        title: 'Lời chứng Giáng Sinh',
        playing: true,
        currentTime: -5,
        playbackSeq: 3,
        muted: false,
        volume: 5,
        loop: true,
        fit: 'cover',
        duration: 180,
      },
    });
    assert.ok(playing);
    assert.equal(playing.payload.kind, 'video');
    if (playing.payload.kind === 'video') {
      assert.equal(playing.payload.currentTime, 0);
      assert.equal(playing.payload.volume, 1);
      assert.equal(playing.payload.fit, 'cover');
      assert.equal(playing.payload.loop, true);
    }
    assert.equal(getProjectorSummaryLabel(playing), 'Đang phát · Lời chứng Giáng Sinh');
  });

  it('sanitizes quiz projector payload and formats opened tile progress', () => {
    const quizState = sanitizeProjectorState({
      version: 1,
      updatedAt: 3000,
      translation: 'vi',
      deckZoom: 1,
      blackout: false,
      whiteout: false,
      hideText: false,
      settings: {},
      payload: {
        kind: 'quiz',
        quizId: 'quiz-1',
        title: 'Mở ô tìm Đấng Cứu Thế',
        category: 'Nhân vật',
        mode: 'window-reveal',
        gridLayout: '2x2',
        tiles: [{ id: 't1', number: 1, clue: 'Gợi ý 1', answer: 'Bết-lê-hem' }],
        openedTileNumbers: [1, 2, 99],
        activeTileNumber: 2,
        activeTileAnswerRevealed: false,
        secretWordRevealed: false,
        showWordSlots: true,
        secretWord: 'GIÊ-XU',
      },
    });
    assert.ok(quizState);
    assert.equal(quizState.payload.kind, 'quiz');
    if (quizState.payload.kind === 'quiz') {
      assert.equal(quizState.payload.tiles.length, 4);
      assert.deepEqual(quizState.payload.openedTileNumbers, [1, 2]);
    }
    assert.equal(getProjectorSummaryLabel(quizState), 'Mở ô 2/4 · Mở ô tìm Đấng Cứu Thế');
  });

  it('preserves exact PowerPoint slide.layout during dual-screen sync while sanitizing unsafe colors/gradients', () => {
    const state = sanitizeProjectorState({
      version: 1,
      updatedAt: 4000,
      translation: 'vi',
      deckZoom: 1,
      blackout: false,
      whiteout: false,
      hideText: false,
      settings: {},
      payload: {
        kind: 'slide',
        sourceType: 'sermon',
        deckId: 'pptx-1',
        deckTitle: 'Deck',
        totalSlides: 1,
        slideIndex: 0,
        slides: [
          {
            index: 1,
            title: 'Slide 1',
            body: [],
            references: ['Giăng 3:16'],
            style: { layoutMode: 'exact' },
            layout: {
              widthPt: 960,
              heightPt: 540,
              backgroundGradient: 'linear-gradient(135deg, #0F172A 0%, #1E3A5F 100%)',
              elements: [
                {
                  id: 'el-1',
                  kind: 'shape',
                  x: 8,
                  y: 10,
                  w: 60,
                  h: 25,
                  preset: 'roundRect',
                  fillColor: '#0b1220',
                  fillOpacity: 1.5,
                  fillGradient: 'url(javascript:alert(1))',
                  verticalAlign: 'middle',
                  paragraphs: [
                    {
                      align: 'left',
                      runs: [{ text: 'Giăng 3:16', color: '#fde047', sizePt: 36, bold: true }],
                    },
                  ],
                },
                {
                  id: 'el-2',
                  kind: 'image',
                  x: 75,
                  y: 10,
                  w: 15,
                  h: 25,
                  mediaId: 'pptx-bg-1',
                  crop: { l: 0.1, t: 0, r: 0.2, b: 0 },
                },
              ],
            },
          },
        ],
      },
    });
    assert.ok(state);
    assert.equal(state.payload.kind, 'slide');
    if (state.payload.kind === 'slide') {
      const layout = state.payload.slides[0].layout;
      assert.ok(layout);
      assert.equal(layout.widthPt, 960);
      assert.equal(layout.elements.length, 2);
      const shape = layout.elements[0];
      assert.equal(shape.kind, 'shape');
      if (shape.kind === 'shape') {
        assert.equal(shape.fillColor, '#0B1220');
        assert.equal(shape.fillOpacity, 1);
        assert.equal(shape.fillGradient, undefined);
      }
      const img = layout.elements[1];
      assert.equal(img.kind, 'image');
      if (img.kind === 'image') {
        assert.equal(img.mediaId, 'pptx-bg-1');
      }
    }
  });
});


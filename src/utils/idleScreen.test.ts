import assert from 'node:assert/strict';
import test from 'node:test';
import {
  DEFAULT_BRAND_TITLE,
  DEFAULT_IDLE_SCREEN,
  isLightSolidColor,
  resolveEffectiveBrandTitle,
  sanitizeIdleScreenConfig,
} from './idleScreen';
import { sanitizeProjectorState } from './projectorSync';

test('sanitizeIdleScreenConfig returns defaults for invalid input', () => {
  assert.deepEqual(sanitizeIdleScreenConfig(null), DEFAULT_IDLE_SCREEN);
  assert.deepEqual(sanitizeIdleScreenConfig('oops'), DEFAULT_IDLE_SCREEN);
});

test('sanitizeIdleScreenConfig clamps scale and scrim, validates hex colors, preserves Vietnamese', () => {
  const result = sanitizeIdleScreenConfig({
    title: 'Hội Thánh Tin Lành',
    subtitle: 'Chào mừng quý khách',
    verse: 'Vì Đức Chúa Trời yêu thương thế gian',
    verseRef: 'Giăng 3:16',
    titleFont: 'sans',
    titleSizeScale: 9,
    scrimOpacity: -12,
    titleColor: '#E3C170',
    subtitleColor: 'javascript:alert(1)',
    backgroundColor: '#111827',
    textAlign: 'left',
    syncBrandTitle: true,
    showSubtitle: false,
  });

  assert.equal(result.title, 'Hội Thánh Tin Lành');
  assert.equal(result.subtitle, 'Chào mừng quý khách');
  assert.equal(result.titleFont, 'sans');
  assert.equal(result.titleSizeScale, 1.8);
  assert.equal(result.scrimOpacity, 0);
  assert.equal(result.titleColor, '#E3C170');
  assert.equal(result.subtitleColor, undefined);
  assert.equal(result.backgroundColor, '#111827');
  assert.equal(result.textAlign, 'left');
  assert.equal(result.syncBrandTitle, true);
  assert.equal(result.showSubtitle, false);
});

test('resolveEffectiveBrandTitle syncs only when enabled and non-empty', () => {
  assert.equal(resolveEffectiveBrandTitle(undefined), DEFAULT_BRAND_TITLE);
  assert.equal(
    resolveEffectiveBrandTitle({ title: 'Hội Thánh ABC', syncBrandTitle: false }),
    DEFAULT_BRAND_TITLE
  );
  assert.equal(
    resolveEffectiveBrandTitle({ title: 'Hội Thánh ABC', syncBrandTitle: true }),
    'Hội Thánh ABC'
  );
  assert.equal(
    resolveEffectiveBrandTitle({ title: '   ', syncBrandTitle: true }),
    DEFAULT_BRAND_TITLE
  );
});

test('isLightSolidColor differentiates dark and light hex backgrounds', () => {
  assert.equal(isLightSolidColor('#FFFFFF'), true);
  assert.equal(isLightSolidColor('#F8F6F0'), true);
  assert.equal(isLightSolidColor('#090B0E'), false);
  assert.equal(isLightSolidColor('#1E1B4B'), false);
  assert.equal(isLightSolidColor('invalid'), false);
});

test('sanitizeProjectorState preserves sanitized idleScreen config for Monitor 2 sync', () => {
  const state = sanitizeProjectorState({
    version: 1,
    updatedAt: 1000,
    payload: { kind: 'idle' },
    settings: {
      backdropId: 'open-scripture',
      scrimOpacity: 40,
      fontFamily: 'serif',
      fontScale: 1,
      textAlign: 'center',
      versesPerSlide: 2,
      showVerseNumbers: true,
      showTranslationCredit: true,
      idleScreen: {
        title: 'Bình An Trong Chúa',
        subtitle: 'Lễ Thờ Phượng Chúa Nhật',
        titleFont: 'sans',
        titleSizeScale: 1.25,
        textAlign: 'center',
        syncBrandTitle: true,
        showSubtitle: true,
      },
    },
    translation: 'vi',
    deckZoom: 1,
    blackout: false,
    whiteout: false,
    hideText: false,
  });

  assert.ok(state);
  assert.equal(state.settings.idleScreen?.title, 'Bình An Trong Chúa');
  assert.equal(state.settings.idleScreen?.titleFont, 'sans');
  assert.equal(state.settings.idleScreen?.titleSizeScale, 1.25);
  assert.equal(state.settings.idleScreen?.syncBrandTitle, true);
});

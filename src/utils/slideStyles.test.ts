import test from 'node:test';
import assert from 'node:assert/strict';
import {
  clampFontScale,
  stepFontScale,
  ZOOM_MAX_SCALE,
  ZOOM_MIN_SCALE,
  ZOOM_PRESETS,
} from './slideStyles';

test('clampFontScale supports 50% to 300% bounds and falls back on NaN', () => {
  assert.equal(clampFontScale(0.2), ZOOM_MIN_SCALE);
  assert.equal(clampFontScale(3.5), ZOOM_MAX_SCALE);
  assert.equal(clampFontScale(3), 3);
  assert.equal(clampFontScale(Number.NaN), 1);
  assert.ok(ZOOM_PRESETS.includes(300));
});

test('stepFontScale increments cleanly up to 300% and decrements back to 50%', () => {
  assert.equal(stepFontScale(1, 'in'), 1.1);
  assert.equal(stepFontScale(1.5, 'in'), 1.75);
  assert.equal(stepFontScale(2.75, 'in'), 3);
  assert.equal(stepFontScale(3, 'in'), 3);
  assert.equal(stepFontScale(3, 'out'), 2.75);
  assert.equal(stepFontScale(1.5, 'out'), 1.4);
  assert.equal(stepFontScale(0.5, 'out'), 0.5);
});

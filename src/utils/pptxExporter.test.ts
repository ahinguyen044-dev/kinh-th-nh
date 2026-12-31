import assert from 'node:assert/strict';
import test from 'node:test';
import {
  extractPrimaryHexFromGradient,
  hexNoHash,
  hymnToExportSlides,
  richTextToPptxRuns,
  sanitizeExportFilename,
  sermonToExportSlides,
} from './pptxExporter';
import {
  computeDockLift,
  computeDockScale,
  isDarkWorkspaceTheme,
  isLiquidWorkspaceTheme,
  isValidWorkspaceTheme,
  reorderSlides,
  WORKSPACE_THEMES,
} from './themes';
import type { Hymn, Sermon } from '../types/bible';

test('hexNoHash normalizes valid 3 and 6 digit colors and rejects invalid values', () => {
  assert.equal(hexNoHash('#007aff'), '007AFF');
  assert.equal(hexNoHash('abc'), 'AABBCC');
  assert.equal(hexNoHash('#F5F5F7'), 'F5F5F7');
  assert.equal(hexNoHash('not-a-color'), undefined);
  assert.equal(hexNoHash(''), undefined);
});

test('extractPrimaryHexFromGradient grabs first valid hex color', () => {
  assert.equal(
    extractPrimaryHexFromGradient('linear-gradient(135deg, #1e293b 0%, #0f172a 100%)'),
    '1E293B'
  );
  assert.equal(extractPrimaryHexFromGradient('none'), undefined);
});

test('sanitizeExportFilename removes unsafe chars and enforces .pptx extension', () => {
  assert.equal(
    sanitizeExportFilename('Giáng Sinh: 25/12/2026?'),
    'Giáng Sinh 25 12 2026.pptx'
  );
  assert.equal(sanitizeExportFilename('BaiGiang.PPTX'), 'BaiGiang.PPTX');
  assert.equal(sanitizeExportFilename('   ', 'mac-dinh'), 'mac-dinh.pptx');
});

test('sermonToExportSlides preserves existing deck slides and re-indexes sequentially', () => {
  const sermon: Sermon = {
    id: 's1',
    title: 'Deck',
    speaker: 'MS A',
    date: '2026',
    mainReference: 'Giăng 3:16',
    summary: '',
    content: '',
    slides: [
      { index: 10, title: 'Trang A', body: ['Dòng 1'], references: [] },
      { index: 20, title: 'Trang B', body: ['Dòng 2'], references: [] },
    ],
    updatedAt: 0,
  };
  const result = sermonToExportSlides(sermon);
  assert.equal(result.length, 2);
  assert.equal(result[0].index, 1);
  assert.equal(result[1].index, 2);
  assert.equal(result[1].title, 'Trang B');
});

test('sermonToExportSlides converts outline sermon text into title + section slides', () => {
  const sermon: Sermon = {
    id: 's2',
    title: 'Ân Điển Cứu Rỗi',
    speaker: 'MS B',
    date: '2026-12-25',
    mainReference: 'Ê-phê-sô 2:8-10',
    summary: 'Tóm tắt ngắn',
    content: 'I. Ân điển ban cho\nDòng 1\nDòng 2\n\nII. Đời sống mới\nDòng 3',
    updatedAt: 0,
  };
  const slides = sermonToExportSlides(sermon);
  assert.equal(slides.length, 3);
  assert.equal(slides[0].title, 'Ân Điển Cứu Rỗi');
  assert.equal(slides[1].title, 'I. Ân điển ban cho');
  assert.deepEqual(slides[1].body, ['Dòng 1', 'Dòng 2']);
  assert.equal(slides[2].title, 'II. Đời sống mới');
});

test('hymnToExportSlides builds title slide plus one slide per section', () => {
  const hymn: Hymn = {
    id: 'h1',
    number: '43',
    title: 'Đấng Chăn Hiền',
    language: 'vi',
    category: 'worship',
    sections: [
      { id: 'c1', label: 'Câu 1', lines: ['Dòng A', 'Dòng B'] },
      { id: 'dk', label: 'Điệp khúc', lines: ['Dòng C'] },
    ],
    updatedAt: 0,
  };
  const slides = hymnToExportSlides(hymn);
  assert.equal(slides.length, 3);
  assert.equal(slides[0].title, 'Đấng Chăn Hiền');
  assert.equal(slides[1].title, 'Câu 1');
  assert.deepEqual(slides[2].body, ['Dòng C']);
});

test('richTextToPptxRuns preserves bold, color, and line breaks', () => {
  const runs = richTextToPptxRuns(
    '<span style="color:#FF0000;font-weight:700">Chúa</span> yêu thương<br>thế gian',
    { fontFace: 'Arial', fontSize: 20, color: 'FFFFFF' }
  );
  assert.equal(runs[0].text, 'Chúa');
  assert.equal(runs[0].options.color, 'FF0000');
  assert.equal(runs[0].options.bold, true);
  assert.equal(runs[1].options.breakLine, true);
  assert.equal(runs[2].text, 'thế gian');
});

test('reorderSlides moves slide and re-indexes sequentially', () => {
  const initial = [
    { index: 1, title: 'A' },
    { index: 2, title: 'B' },
    { index: 3, title: 'C' },
  ];
  const moved = reorderSlides(initial, 0, 2);
  assert.deepEqual(
    moved.map((s) => `${s.index}:${s.title}`),
    ['1:B', '2:C', '3:A']
  );
  assert.deepEqual(
    initial.map((s) => `${s.index}:${s.title}`),
    ['1:A', '2:B', '3:C']
  );
});

test('theme helpers validate all 10 themes, 4 Liquid Glass variants, and dark family flags', () => {
  assert.equal(WORKSPACE_THEMES.length, 10);
  for (const id of [
    'light',
    'dark',
    'liquid',
    'liquid-dark',
    'liquid-sunset',
    'liquid-aurora',
    'warm',
    'midnight',
    'ocean',
    'sage',
  ]) {
    assert.equal(isValidWorkspaceTheme(id), true, `Expected ${id} to be valid`);
  }
  assert.equal(isValidWorkspaceTheme('invalid-theme'), false);

  assert.equal(isLiquidWorkspaceTheme('liquid'), true);
  assert.equal(isLiquidWorkspaceTheme('liquid-dark'), true);
  assert.equal(isLiquidWorkspaceTheme('liquid-sunset'), true);
  assert.equal(isLiquidWorkspaceTheme('liquid-aurora'), true);
  assert.equal(isLiquidWorkspaceTheme('light'), false);
  assert.equal(isLiquidWorkspaceTheme('midnight'), false);

  assert.equal(isDarkWorkspaceTheme('liquid'), false);
  assert.equal(isDarkWorkspaceTheme('liquid-sunset'), false);
  assert.equal(isDarkWorkspaceTheme('liquid-dark'), true);
  assert.equal(isDarkWorkspaceTheme('liquid-aurora'), true);
  assert.equal(isDarkWorkspaceTheme('dark'), true);
  assert.equal(isDarkWorkspaceTheme('midnight'), true);
  assert.equal(isDarkWorkspaceTheme('warm'), false);
  assert.equal(isDarkWorkspaceTheme('sage'), false);
});

test('computeDockScale and computeDockLift follow smooth macOS Dock falloff', () => {
  const peak = computeDockScale(0, { maxScale: 1.24, radiusPx: 145 });
  const neighbor = computeDockScale(72.5, { maxScale: 1.24, radiusPx: 145 });
  const far = computeDockScale(160, { maxScale: 1.24, radiusPx: 145 });
  assert.equal(peak, 1.24);
  assert.ok(neighbor > 1.05 && neighbor < 1.2, `Expected smooth neighbor scale, got ${neighbor}`);
  assert.equal(far, 1);
  assert.equal(computeDockScale(Number.NaN), 1);

  assert.equal(computeDockLift(1), 0);
  assert.equal(computeDockLift(1.24, { maxScale: 1.24, maxLiftPx: 3 }), 3);
  assert.ok(computeDockLift(1.12, { maxScale: 1.24, maxLiftPx: 3 }) > 1.4);
});

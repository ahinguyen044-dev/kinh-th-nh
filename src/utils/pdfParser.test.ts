import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildSlideMetaFromPdfText,
  computePdfRenderScale,
  groupPdfTextItemsIntoLines,
  validatePdfBuffer,
} from './pdfParser.ts';

test('validatePdfBuffer accepts valid %PDF- headers and rejects invalid files', () => {
  const valid = Buffer.from('%PDF-1.7\n%âãÏÓ\n1 0 obj\n<<>>\nendobj\n', 'latin1');
  assert.deepEqual(validatePdfBuffer(valid, 'bai-giang.pdf'), { ok: true });

  const invalid = Buffer.from('PK\x03\x04fake-pptx-bytes', 'latin1');
  assert.equal(validatePdfBuffer(invalid, 'bai-giang.pdf').ok, false);
  assert.equal(validatePdfBuffer(new Uint8Array(2), 'empty.pdf').ok, false);
});

test('computePdfRenderScale targets ~1920px long edge and stays within safe bounds', () => {
  const widescreen = computePdfRenderScale(960, 540);
  assert.equal(widescreen, 2);
  const classic = computePdfRenderScale(720, 540);
  assert.ok(classic >= 2.6 && classic <= 2.7);
  const huge = computePdfRenderScale(3000, 1688);
  assert.equal(huge, 1);
  const tiny = computePdfRenderScale(200, 150);
  assert.equal(tiny, 3);
});

test('groupPdfTextItemsIntoLines orders top-to-bottom and left-to-right', () => {
  const lines = groupPdfTextItemsIntoLines([
    { str: 'Giăng 3:16', transform: [18, 0, 0, 18, 220, 420] },
    { str: 'Câu gốc:', transform: [18, 0, 0, 18, 80, 420] },
    { str: 'Tình Yêu Thương', transform: [36, 0, 0, 36, 80, 480] },
    { str: 'Đọc thêm Rô-ma 8:28', transform: [16, 0, 0, 16, 80, 360] },
  ]);
  assert.deepEqual(lines, [
    'Tình Yêu Thương',
    'Câu gốc: Giăng 3:16',
    'Đọc thêm Rô-ma 8:28',
  ]);
});

test('buildSlideMetaFromPdfText detects Vietnamese Bible references cleanly', () => {
  const meta = buildSlideMetaFromPdfText(
    ['Tình Yêu Thương Đời Đời', 'Câu gốc: Giăng 3:16', 'Đọc thêm: Rô-ma 8:28'],
    1
  );
  assert.equal(meta.title, 'Tình Yêu Thương Đời Đời');
  assert.deepEqual(meta.body, ['Câu gốc: Giăng 3:16', 'Đọc thêm: Rô-ma 8:28']);
  assert.deepEqual(meta.references, ['Giăng 3:16', 'Rô-ma 8:28']);
});

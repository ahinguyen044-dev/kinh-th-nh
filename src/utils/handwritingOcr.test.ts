import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildOcrPrompt,
  countWords,
  estimateBase64Bytes,
  MAX_OCR_IMAGE_BYTES,
  parseDataUrlImage,
  suggestSermonTitleFromText,
  validateOcrRequestBody,
} from './handwritingOcr.ts';

const SAMPLE_PNG_BASE64 =
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';

test('validateOcrRequestBody accepts valid image payload and defaults modes', () => {
  const res = validateOcrRequestBody({
    imageBase64: SAMPLE_PNG_BASE64,
    mimeType: 'image/png',
  });
  assert.equal(res.ok, true);
  if (res.ok) {
    assert.equal(res.value.mimeType, 'image/png');
    assert.equal(res.value.language, 'auto');
    assert.equal(res.value.format, 'preserve');
    assert.equal(res.value.imageBase64, SAMPLE_PNG_BASE64);
  }
});

test('validateOcrRequestBody accepts explicit language and format allowlist values', () => {
  const res = validateOcrRequestBody({
    imageBase64: SAMPLE_PNG_BASE64,
    mimeType: 'image/webp',
    language: 'ede',
    format: 'sermon',
  });
  assert.equal(res.ok, true);
  if (res.ok) {
    assert.equal(res.value.language, 'ede');
    assert.equal(res.value.format, 'sermon');
  }
});

test('validateOcrRequestBody rejects unsupported mime type', () => {
  const res = validateOcrRequestBody({
    imageBase64: SAMPLE_PNG_BASE64,
    mimeType: 'image/svg+xml',
  });
  assert.equal(res.ok, false);
});

test('validateOcrRequestBody rejects invalid base64 content', () => {
  const res = validateOcrRequestBody({
    imageBase64: 'not-valid-base64!!!',
    mimeType: 'image/jpeg',
  });
  assert.equal(res.ok, false);
});

test('validateOcrRequestBody falls back safely on unknown language or format', () => {
  const res = validateOcrRequestBody({
    imageBase64: SAMPLE_PNG_BASE64,
    mimeType: 'image/jpeg',
    language: 'unknown-lang',
    format: 'hack',
  });
  assert.equal(res.ok, true);
  if (res.ok) {
    assert.equal(res.value.language, 'auto');
    assert.equal(res.value.format, 'preserve');
  }
});

test('parseDataUrlImage extracts mime and base64 cleanly', () => {
  const dataUrl = `data:image/png;base64,${SAMPLE_PNG_BASE64}`;
  const res = parseDataUrlImage(dataUrl);
  assert.equal(res.ok, true);
  if (res.ok) {
    assert.equal(res.value.mimeType, 'image/png');
    assert.equal(res.value.imageBase64, SAMPLE_PNG_BASE64);
    assert.ok(res.value.byteSize > 0 && res.value.byteSize < MAX_OCR_IMAGE_BYTES);
  }
});

test('parseDataUrlImage rejects oversized payload', () => {
  const big = 'A'.repeat(Math.ceil(((MAX_OCR_IMAGE_BYTES + 1024) * 4) / 3));
  const res = parseDataUrlImage(`data:image/jpeg;base64,${big}`);
  assert.equal(res.ok, false);
});

test('estimateBase64Bytes accounts for padding accurately', () => {
  assert.equal(estimateBase64Bytes(''), 0);
  assert.equal(estimateBase64Bytes('YQ=='), 1);
  assert.equal(estimateBase64Bytes('YWI='), 2);
  assert.equal(estimateBase64Bytes('YWJj'), 3);
});

test('buildOcrPrompt reflects language and sermon formatting options', () => {
  const prompt = buildOcrPrompt({ language: 'bilingual', format: 'sermon' });
  assert.ok(prompt.includes('song ngữ'));
  assert.ok(prompt.includes('dàn ý bài giảng'));
});

test('suggestSermonTitleFromText strips prefixes and truncates neatly', () => {
  assert.equal(
    suggestSermonTitleFromText('Chủ đề: Bình an trong giông bão\nGiăng 14:27'),
    'Bình an trong giông bão'
  );
  assert.equal(suggestSermonTitleFromText('   \n  '), 'Bài giảng từ ảnh viết tay');
  const longLine =
    'Một bài giảng rất dài nói về đức tin vững vàng và sự trông cậy trọn vẹn nơi Chúa trong mọi hoàn cảnh thử thách';
  const title = suggestSermonTitleFromText(longLine);
  assert.ok(title.length <= 73);
  assert.ok(title.endsWith('…'));
});

test('countWords counts Vietnamese words accurately', () => {
  assert.equal(countWords(''), 0);
  assert.equal(countWords('   '), 0);
  assert.equal(countWords('Giăng 3:16\nVì Đức Chúa Trời'), 6);
});

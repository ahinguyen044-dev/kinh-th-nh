import test from 'node:test';
import assert from 'node:assert/strict';
import {
  hasRichFormatting,
  parseRichTextLines,
  richTextToPlainText,
  sanitizeRichTextHtml,
} from './richText';

test('plain text passes through cleanly without wrapping spans', () => {
  const raw = 'Vì Đức Chúa Trời yêu thương thế gian — Giăng 3:16';
  assert.equal(hasRichFormatting(raw), false);
  assert.equal(sanitizeRichTextHtml(raw), raw);
  assert.equal(richTextToPlainText(raw), raw);
});

test('preserves safe color, font-size, font-family, bold, italic, underline on selected spans', () => {
  const raw =
    'Đức <span style="color:#fde047;font-size:52px;font-family:roboto"><b>Chúa</b></span> <i>yêu</i> <u>thương</u>';
  const clean = sanitizeRichTextHtml(raw);
  assert.match(clean, /#FDE047/);
  assert.match(clean, /font-size:52px/);
  assert.match(clean, /font-family:roboto/);
  assert.match(clean, /font-weight:700/);
  assert.match(clean, /font-style:italic/);
  assert.match(clean, /text-decoration:underline/);
  assert.equal(hasRichFormatting(clean), true);
  assert.equal(richTextToPlainText(clean), 'Đức Chúa yêu thương');
});

test('strips XSS payloads, script tags, event handlers, and unsafe CSS', () => {
  const malicious =
    'An toàn <script>alert(1)</script><span style="color:javascript:alert(1);position:fixed" onclick="evil()">bình an</span><img src=x onerror=alert(2)>';
  const clean = sanitizeRichTextHtml(malicious);
  assert.equal(clean.includes('<script'), false);
  assert.equal(clean.includes('alert('), false);
  assert.equal(clean.includes('onclick'), false);
  assert.equal(clean.includes('onerror'), false);
  assert.equal(clean.includes('position:fixed'), false);
  assert.equal(richTextToPlainText(clean), 'An toàn bình an');
});

test('clamps font-size and converts rgb() colors to hex', () => {
  const raw =
    '<span style="color: rgb(253, 224, 71); font-size: 999px">Sáng ngời</span>';
  const lines = parseRichTextLines(raw);
  assert.equal(lines.length, 1);
  assert.equal(lines[0].runs[0].style.color, '#FDE047');
  assert.equal(lines[0].runs[0].style.fontSizePx, 128);
});

test('handles line breaks from <br> and <div> correctly', () => {
  const raw = 'Dòng 1<br><div><b>Dòng 2</b></div>';
  assert.equal(richTextToPlainText(raw), 'Dòng 1\nDòng 2');
});

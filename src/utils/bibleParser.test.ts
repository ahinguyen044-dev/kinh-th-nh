import test from 'node:test';
import assert from 'node:assert/strict';
import {
  chunkVersesIntoSlides,
  extractBibleReferences,
  extractUniqueReferencesFromSermon,
  normalizeScriptureText,
  parseBibleReference,
  parseEdeChapterHtml,
  splitTextIntoSegments,
} from './bibleParser';

test('parses standard Vietnamese Evangelical Bible references', () => {
  const jn = parseBibleReference('Giăng 3:16');
  assert.ok(jn);
  assert.equal(jn.bookNr, 43);
  assert.equal(jn.chapter, 3);
  assert.deepEqual(jn.ranges, [{ start: 16, end: 16 }]);
  assert.equal(jn.canonicalLabel, 'Giăng 3:16');

  const ps = parseBibleReference('Thi-thiên 23:1-6');
  assert.ok(ps);
  assert.equal(ps.bookNr, 19);
  assert.equal(ps.chapter, 23);
  assert.deepEqual(ps.ranges, [{ start: 1, end: 6 }]);
  assert.equal(ps.canonicalLabel, 'Thi-thiên 23:1-6');

  const cor = parseBibleReference('I Cô-rinh-tô 13:4-8');
  assert.ok(cor);
  assert.equal(cor.bookNr, 46);
  assert.equal(cor.chapter, 13);
  assert.equal(cor.canonicalLabel, 'I Cô-rinh-tô 13:4-8');
});

test('parses abbreviations, Roman/Arabic variants, English names, and comma lists', () => {
  const rm = parseBibleReference('Rm 8:28, 31-32');
  assert.ok(rm);
  assert.equal(rm.bookNr, 45);
  assert.equal(rm.chapter, 8);
  assert.deepEqual(rm.ranges, [
    { start: 28, end: 28 },
    { start: 31, end: 32 },
  ]);
  assert.equal(rm.canonicalLabel, 'Rô-ma 8:28, 31-32');

  const co = parseBibleReference('1Co 13:13');
  assert.ok(co);
  assert.equal(co.bookNr, 46);
  assert.equal(co.canonicalLabel, 'I Cô-rinh-tô 13:13');

  const ph = parseBibleReference('Phil 4:13');
  assert.ok(ph);
  assert.equal(ph.bookNr, 50);
  assert.equal(ph.canonicalLabel, 'Phi-líp 4:13');

  const wholeCh = parseBibleReference('Thi-thiên 23');
  assert.ok(wholeCh);
  assert.equal(wholeCh.isWholeChapter, true);
  assert.equal(wholeCh.canonicalLabel, 'Thi-thiên 23');

  const jude = parseBibleReference('Giu-đe 24');
  assert.ok(jude);
  assert.equal(jude.chapter, 1);
  assert.deepEqual(jude.ranges, [{ start: 24, end: 24 }]);
});

test('rejects invalid chapters or unknown books cleanly', () => {
  assert.equal(parseBibleReference('Giăng 99:1'), null);
  assert.equal(parseBibleReference('Sách Không Tồn Tại 1:1'), null);
  assert.equal(parseBibleReference(''), null);
});

test('extracts clickable Bible references from Vietnamese sermon prose accurately', () => {
  const prose =
    'Câu trung tâm là Giăng 3:16-17. Hãy đọc thêm Ê-phê-sô 2:8-10 và I Cô-rinh-tô 13:4-8, cùng Phi-líp 4:13 trong phần 2 bài giảng.';
  const spans = extractBibleReferences(prose);
  assert.deepEqual(
    spans.map((s) => s.parsed.canonicalLabel),
    ['Giăng 3:16-17', 'Ê-phê-sô 2:8-10', 'I Cô-rinh-tô 13:4-8', 'Phi-líp 4:13']
  );

  const unique = extractUniqueReferencesFromSermon(
    'Xem Giăng 3:16 rồi quay lại Giăng 3:16 và Rô-ma 8:28.'
  );
  assert.deepEqual(
    unique.map((r) => r.canonicalLabel),
    ['Giăng 3:16', 'Rô-ma 8:28']
  );

  const segments = splitTextIntoSegments('Đọc Ma-thi-ơ 6:33 trước khi cầu nguyện.');
  assert.equal(segments.length, 3);
  assert.equal(segments[0].type, 'text');
  assert.equal(segments[1].type, 'ref');
  assert.equal(segments[2].type, 'text');
});

test('normalizes Vietnamese scripture Eth characters and punctuation spacing', () => {
  const raw = 'Vì Ðức Chúa Trời yêu thương ,sẽ không có sự chết ,cũng không đau đớn.';
  assert.equal(
    normalizeScriptureText(raw),
    'Vì Đức Chúa Trời yêu thương, sẽ không có sự chết, cũng không đau đớn.'
  );
});

test('chunks multi-verse passages into presentation slides cleanly', () => {
  const verses = [1, 2, 3, 4, 5].map((n) => ({
    chapter: 23,
    verse: n,
    text: `Câu ${n}`,
  }));

  assert.equal(chunkVersesIntoSlides(verses, 2).length, 3);
  assert.equal(chunkVersesIntoSlides(verses, 1).length, 5);
  assert.equal(chunkVersesIntoSlides(verses, 3).length, 2);
  assert.equal(chunkVersesIntoSlides(verses, 0).length, 1);
  assert.equal(chunkVersesIntoSlides([], 2).length, 0);
});

test('parses and extracts Ê-đê (Rade) Bible book names and references', () => {
  const jnEde = parseBibleReference('Y-Yôhan 3:16');
  assert.ok(jnEde);
  assert.equal(jnEde.bookNr, 43);
  assert.equal(jnEde.chapter, 3);
  assert.equal(jnEde.canonicalLabel, 'Giăng 3:16');
  assert.equal(jnEde.edeCanonicalLabel, 'Y-Yôhan 3:16');

  const psEde = parseBibleReference('Klei Mmuñ Hđăp 23:1-6');
  assert.ok(psEde);
  assert.equal(psEde.bookNr, 19);
  assert.equal(psEde.chapter, 23);

  const corEde = parseBibleReference('1 Kôrantô 13:4-8');
  assert.ok(corEde);
  assert.equal(corEde.bookNr, 46);

  const genEde = parseBibleReference('Klei Mphŭn Dơ̆ng 1:1');
  assert.ok(genEde);
  assert.equal(genEde.bookNr, 1);
  assert.equal(genEde.chapter, 1);
  assert.equal(genEde.canonicalLabel, 'Sáng-thế Ký 1:1');
  assert.equal(genEde.edeCanonicalLabel, 'Klei Mphŭn Dơ̆ng 1:1');

  const ruthEde = parseBibleReference("H'Rut 1:16");
  assert.ok(ruthEde);
  assert.equal(ruthEde.bookNr, 8);
  assert.equal(ruthEde.chapter, 1);

  const ephNoAccent = parseBibleReference('Epheso 2:8-10');
  assert.ok(ephNoAccent);
  assert.equal(ephNoAccent.bookNr, 49);

  const extracted = extractBibleReferences(
    'Đọc Klei Mphŭn Dơ̆ng 1:1, Y-Yôhan 3:16 và Êphêsô 2:8-10 cùng Rôm 8:28 trong buổi nhóm.'
  );
  assert.deepEqual(
    extracted.map((s) => s.parsed.edeCanonicalLabel),
    ['Klei Mphŭn Dơ̆ng 1:1', 'Y-Yôhan 3:16', 'Êphêsô 2:8-10', 'Rôm 8:28']
  );
});

test('parses kinhthanh.httlvn.org Ê-đê chapter HTML cleanly', () => {
  const html = `
    <span class="verse gi_3_16">&emsp;<sup>16</sup>Kyuadah Aê Diê khăp êdimi kơ lăn ala.</span>
    <span class="verse gi_3_17"><sup>17</sup>Kyuadah Aê Diê tiŏ hriê leh Anak Ñu&nbsp;kơ lăn ala.<br/></span>
  `;
  const parsed = parseEdeChapterHtml(html, 3);
  assert.equal(parsed.length, 2);
  assert.equal(parsed[0].verse, 16);
  assert.equal(parsed[0].text, 'Kyuadah Aê Diê khăp êdimi kơ lăn ala.');
  assert.equal(parsed[1].verse, 17);
  assert.equal(parsed[1].text, 'Kyuadah Aê Diê tiŏ hriê leh Anak Ñu kơ lăn ala.');
});

test('extracts Mar-kôs, Yô-han, and verse sub-letters like 1:46b from mixed Ê-đê/Vietnamese slides', () => {
  const mk = parseBibleReference('Mar-kôs 5:36');
  assert.ok(mk);
  assert.equal(mk.bookNr, 41);
  assert.equal(mk.chapter, 5);
  assert.deepEqual(mk.ranges, [{ start: 36, end: 36 }]);

  const jn = parseBibleReference('Yô-han 14:6');
  assert.ok(jn);
  assert.equal(jn.bookNr, 43);
  assert.equal(jn.chapter, 14);
  assert.deepEqual(jn.ranges, [{ start: 6, end: 6 }]);

  const jnSub = parseBibleReference('Yô-han 1:46b');
  assert.ok(jnSub);
  assert.equal(jnSub.bookNr, 43);
  assert.equal(jnSub.chapter, 1);
  assert.deepEqual(jnSub.ranges, [{ start: 46, end: 46 }]);

  const slideBody = [
    'III. KLEI BLŬ BŎ HŎNG KLEI PAP & KLEI SIT NIK:',
    'Ê-phê-sô 2:8 ; Mar-kôs 5:36; Ma-thi-ơ 4:4 ; Yô-han 14:6',
    'IV. KLEI BLŬ BI ÊDAH KLEI GUH KƠANG AMA:',
    'Phi-líp 2:7-8 ; Ê-sai 53:2-3 ; Yô-han 1:46b ;',
    'Hê-bơ-rơ 1:3 ; Yô-han 3:16',
  ].join('\n');

  const spans = extractBibleReferences(slideBody);
  assert.deepEqual(
    spans.map((s) => s.parsed.canonicalLabel),
    [
      'Ê-phê-sô 2:8',
      'Mác 5:36',
      'Ma-thi-ơ 4:4',
      'Giăng 14:6',
      'Phi-líp 2:7-8',
      'Ê-sai 53:2-3',
      'Giăng 1:46',
      'Hê-bơ-rơ 1:3',
      'Giăng 3:16',
    ]
  );
  assert.equal(spans[6].raw, 'Yô-han 1:46b');
});


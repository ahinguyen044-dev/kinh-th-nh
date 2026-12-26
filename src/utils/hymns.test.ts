import test from 'node:test';
import assert from 'node:assert/strict';
import { SEED_HYMNS } from '../data/seedHymns';
import {
  filterHymns,
  hymnToSermonDeck,
  parseBulkHymns,
  parseRawLyricsToSections,
} from './hymns';
import { mergeSeedHymns } from './storage';

test('filterHymns filters by language and accent-insensitive Vietnamese/Ede text', () => {
  const viOnly = filterHymns(SEED_HYMNS, '', 'vi', 'all');
  const edeOnly = filterHymns(SEED_HYMNS, '', 'ede', 'all');
  assert.ok(viOnly.length >= 9);
  assert.ok(edeOnly.length >= 22);
  assert.ok(edeOnly.some((h) => h.number === 'KMH 46'));
  assert.ok(edeOnly.some((h) => h.number === 'KMH 117'));
  assert.ok(edeOnly.some((h) => h.number === 'KMH 148'));
  assert.ok(edeOnly.some((h) => h.number === 'KMH 150'));

  const matchFaith = filterHymns(SEED_HYMNS, 'thanh tin chua', 'all', 'all');
  assert.equal(matchFaith[0]?.number, 'TC 43');

  const matchEde = filterHymns(SEED_HYMNS, 'mtlaih kao', 'ede', 'all');
  assert.ok(matchEde.length >= 2);
});

test('parseRawLyricsToSections splits verses and detects chorus labels', () => {
  const raw = `Câu 1:
Giê-hô-va ôi, sự thành tín Chúa rất lớn thay!
Không bóng biến thiên.

Điệp khúc:
Thánh Chúa thành tín dường nào!

2.
Thu, đông, xuân qua.`;
  const sections = parseRawLyricsToSections(raw);
  assert.equal(sections.length, 3);
  assert.equal(sections[0].label, 'Câu 1');
  assert.equal(sections[1].label, 'Điệp khúc');
  assert.equal(sections[2].label, 'Câu 2');
  assert.equal(sections[0].lines.length, 2);
});

test('hymnToSermonDeck builds title slide plus one slide per section and preserves Bible link', () => {
  const hymn = SEED_HYMNS.find((h) => h.id === 'vi-tc-43');
  assert.ok(hymn);
  const deck = hymnToSermonDeck(hymn);
  assert.equal(deck.slides?.length, 1 + hymn.sections.length);
  assert.ok(deck.slides?.[0].style?.backgroundUrl?.startsWith('/src/assets/images/'));
  assert.ok(deck.slides?.[0].references.includes('Ca-thương 3:22-23'));
});

test('parseBulkHymns parses both plain text --- format and JSON arrays', () => {
  const textInput = `KMK 125 | Bi Mni Anăn Yêsu | Ngợi khen
Câu 1:
Aê Diê dôk mbĭt hŏng drei.
---
KMK 14 | Klei Aê Diê Khăp
Câu 1:
Klei Aê Diê khăp prông êdimi.`;
  const parsedTxt = parseBulkHymns(textInput, 'ede', 'worship');
  assert.equal(parsedTxt.length, 2);
  assert.equal(parsedTxt[0].number, 'KMK 125');
  assert.equal(parsedTxt[0].language, 'ede');

  const jsonInput = JSON.stringify([
    {
      number: 'KMK 200',
      title: 'Bài hát thử',
      language: 'ede',
      category: 'praise',
      lyrics: 'Câu 1:\nMmuñ bi mni kơ Aê Diê',
    },
  ]);
  const parsedJson = parseBulkHymns(jsonInput, 'vi', 'worship');
  assert.equal(parsedJson.length, 1);
  assert.equal(parsedJson[0].language, 'ede');
  assert.equal(parsedJson[0].sections.length, 1);
});

test('mergeSeedHymns adds new seed hymns without re-adding deleted ones', () => {
  const existing = [SEED_HYMNS[0]];
  const deleted = [SEED_HYMNS[1].id];
  const merged = mergeSeedHymns(existing, SEED_HYMNS.slice(0, 3), deleted);
  assert.equal(merged.length, 2);
  assert.equal(merged.some((h) => h.id === SEED_HYMNS[1].id), false);
  assert.equal(merged.some((h) => h.id === SEED_HYMNS[2].id), true);
});

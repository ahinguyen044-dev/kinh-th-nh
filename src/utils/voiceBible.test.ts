import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  normalizeVoiceDictationText,
  parseSpokenBibleReference,
  replaceVietnameseNumberWords,
} from './voiceBible.ts';

describe('voiceBible quick lookup parser', () => {
  it('parses direct and command-prefixed Vietnamese spoken references', () => {
    const jn = parseSpokenBibleReference('Chiếu Giăng ba câu mười sáu');
    assert.ok(jn);
    assert.equal(jn.canonicalLabel, 'Giăng 3:16');

    const ps = parseSpokenBibleReference('Mở Thi thiên hai mươi ba câu một đến sáu');
    assert.ok(ps);
    assert.equal(ps.canonicalLabel, 'Thi-thiên 23:1-6');

    const rm = parseSpokenBibleReference('Rô ma đoạn 8 câu 28');
    assert.ok(rm);
    assert.equal(rm.canonicalLabel, 'Rô-ma 8:28');
  });

  it('parses numbered books and compact digit/word forms', () => {
    const cor = parseSpokenBibleReference('nhất Cô-rinh-tô 13 câu 4 đến 8');
    assert.ok(cor);
    assert.equal(cor.canonicalLabel, 'I Cô-rinh-tô 13:4-8');

    const compact = parseSpokenBibleReference('Giăng 3 16');
    assert.ok(compact);
    assert.equal(compact.canonicalLabel, 'Giăng 3:16');

    const wholeCh = parseSpokenBibleReference('Thi thiên chương hai mươi ba');
    assert.ok(wholeCh);
    assert.equal(wholeCh.isWholeChapter, true);
    assert.equal(wholeCh.canonicalLabel, 'Thi-thiên 23');
  });

  it('returns null for empty or non-reference speech', () => {
    assert.equal(parseSpokenBibleReference('   '), null);
    assert.equal(parseSpokenBibleReference('xin chào hội thánh'), null);
  });

  it('converts spoken Vietnamese numbers helper cleanly', () => {
    assert.equal(replaceVietnameseNumberWords('chương hai mươi ba'), 'chương 23');
  });
});

describe('normalizeVoiceDictationText', () => {
  it('converts spoken Vietnamese punctuation commands and capitalizes sentences', () => {
    const out = normalizeVoiceDictationText(
      'chúa là mục tử tôi phẩy tôi sẽ chẳng thiếu thốn gì chấm xuống dòng hãy ca ngợi ngài chấm than'
    );
    assert.equal(
      out,
      'Chúa là mục tử tôi, tôi sẽ chẳng thiếu thốn gì.\nHãy ca ngợi ngài!'
    );
  });
});

import type { ParsedReference } from '../types/bible';
import { normalizeForMatch, parseBibleReference } from './bibleParser';

const UNIT_WORDS: Record<string, number> = {
  khong: 0,
  le: 0,
  linh: 0,
  mot: 1,
  nhat: 1,
  nhut: 1,
  mots: 1,
  hai: 2,
  nhi: 2,
  ba: 3,
  tam: 8,
  bon: 4,
  tu: 4,
  nam: 5,
  lam: 5,
  sau: 6,
  bay: 7,
  chin: 9,
};

function parseVietnameseIntTokens(tokens: string[]): number | null {
  if (tokens.length === 0) return null;
  if (tokens.length === 1 && /^\d+$/.test(tokens[0])) {
    const val = Number.parseInt(tokens[0], 10);
    return Number.isFinite(val) ? val : null;
  }

  let total = 0;
  let current = 0;
  let consumed = false;

  for (const tok of tokens) {
    if (/^\d+$/.test(tok)) {
      const n = Number.parseInt(tok, 10);
      if (current === 0) current = n;
      else current += n;
      consumed = true;
      continue;
    }
    if (tok === 'tram') {
      current = (current === 0 ? 1 : current) * 100;
      total += current;
      current = 0;
      consumed = true;
      continue;
    }
    if (tok === 'muoi' || tok === 'chuc') {
      current = (current === 0 ? 1 : current) * 10;
      consumed = true;
      continue;
    }
    if (tok === 'le' || tok === 'linh') {
      consumed = true;
      continue;
    }
    if (tok === 'ruoi') {
      current += 5;
      consumed = true;
      continue;
    }
    if (tok in UNIT_WORDS) {
      current += UNIT_WORDS[tok];
      consumed = true;
      continue;
    }
    return null;
  }

  if (!consumed) return null;
  return total + current;
}

const SPOKEN_NUMBER_TOKEN =
  /^(?:\d+|khong|le|linh|mot|mots|hai|ba|bon|tu|nam|lam|sau|bay|tam|chin|muoi|chuc|tram|ruoi)$/;

/**
 * Convert sequences of spoken Vietnamese number words inside a normalized string
 * into Arabic digits (e.g. "giang ba muoi sau" -> "giang 3 16" or with chapter/verse).
 */
export function replaceVietnameseNumberWords(input: string): string {
  const words = input.split(/\s+/).filter(Boolean);
  const normWords = words.map((w) => normalizeForMatch(w));
  const out: string[] = [];
  let i = 0;

  while (i < words.length) {
    if (!SPOKEN_NUMBER_TOKEN.test(normWords[i])) {
      out.push(words[i]);
      i += 1;
      continue;
    }

    let j = i;
    while (j < words.length && SPOKEN_NUMBER_TOKEN.test(normWords[j])) {
      j += 1;
    }
    const normRun = normWords.slice(i, j);
    if (normRun.length === 1 && /^\d+$/.test(normRun[0])) {
      out.push(normRun[0]);
      i = j;
      continue;
    }
    const val = parseVietnameseIntTokens(normRun);
    if (val !== null && val > 0) {
      out.push(String(val));
    } else {
      out.push(...words.slice(i, j));
    }
    i = j;
  }

  return out.join(' ');
}

function splitNumberRunToValues(tokens: string[]): number[] {
  if (tokens.length === 0) return [];
  if (tokens.length === 1) {
    const v = parseVietnameseIntTokens(tokens);
    return v !== null && v > 0 ? [v] : [];
  }
  // If tokens contain digits directly (e.g. "3", "16"), preserve each digit group
  if (tokens.every((t) => /^\d+$/.test(t))) {
    return tokens.map((t) => Number.parseInt(t, 10)).filter((n) => n > 0);
  }
  // Try splitting e.g. ["ba", "muoi", "sau"] -> [3, 16] when single number would be improbable or explicit chapter/verse wasn't spoken
  const results: number[] = [];
  const full = parseVietnameseIntTokens(tokens);
  if (full !== null && full > 0) {
    results.push(full);
  }
  return results;
}

/**
 * Parse a spoken Vietnamese Bible reference transcript such as:
 * - "Chiếu Giăng ba câu mười sáu"
 * - "Mở Thi thiên hai mươi ba câu một đến sáu"
 * - "Rô ma đoạn 8 câu 28"
 * - "1 Cô-rinh-tô 13 câu 4 đến 8"
 * - "Giăng chương 3 câu 16"
 * - "Thi thiên 119 câu 105"
 */
export function parseSpokenBibleReference(transcript: string): ParsedReference | null {
  const raw = transcript.trim();
  if (!raw) return null;

  // Fast path: direct typed/recognized reference like "Giăng 3:16"
  const direct = parseBibleReference(raw);
  if (direct) return direct;

  // Normalize accents & spoken punctuation
  let norm = normalizeForMatch(raw)
    .replace(/[:,;]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  // Strip common leading command verbs
  norm = norm
    .replace(/^(?:xin\s+)?(?:hay\s+)?(?:mo|chieu|doc|xem|tim|tra|cho\s+toi|nhay\s+den|nhay\s+toi|chuyen\s+sang|sach)\s+/g, '')
    .replace(/^(?:mo|chieu|doc|xem|tim|tra|sach)\s+/g, '')
    .replace(/\s+(?:nhe|di|giup|len\s+man|tren\s+man|toan\s+man\s+hinh|ngay)$/g, '')
    .trim();

  // Convert numbered book prefix words: "mot co rinh to" -> "1 co rinh to", "nhi ti mo the" -> "2 ti mo the"
  norm = norm
    .replace(/^(?:thu\s+)?(?:nhat|nhut|mot)\s+/, '1 ')
    .replace(/^(?:thu\s+)?(?:nhi|hai)\s+/, '2 ')
    .replace(/^(?:thu\s+)?ba\s+(?=(?:giang|yo|yohan|te|ti|phi|sa|vua|su|co))/, '3 ');

  // Normalize spoken range/separator keywords
  norm = norm
    .replace(/\b(?:chuong|doan|thu)\b/g, ' chuong ')
    .replace(/\b(?:cau|so)\b/g, ' cau ')
    .replace(/\b(?:den|toi|cho\s+den|cho\s+toi)\b/g, ' den ')
    .replace(/\btu\b/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  // Case A: Explicit "cau" separator (e.g. "giang ba cau muoi sau" or "thi thien hai muoi ba cau mot den sau")
  const cauIdx = norm.indexOf(' cau ');
  if (cauIdx > 0) {
    const beforeCau = norm.slice(0, cauIdx).trim();
    const afterCau = norm.slice(cauIdx + 5).trim();

    // Parse book + chapter from beforeCau
    const chTokens = beforeCau
      .replace(/\bchuong\b/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      .split(' ')
      .filter(Boolean);

    // Split trailing number tokens as chapter
    let splitPos = chTokens.length;
    while (splitPos > 1 && SPOKEN_NUMBER_TOKEN.test(chTokens[splitPos - 1])) {
      splitPos -= 1;
    }
    const bookPart = chTokens.slice(0, splitPos).join(' ');
    const chapterNum = parseVietnameseIntTokens(chTokens.slice(splitPos));

    // Parse verse or range after "cau"
    const rangeParts = afterCau.split(' den ').map((p) => p.trim()).filter(Boolean);
    const startVerse = rangeParts[0]
      ? parseVietnameseIntTokens(rangeParts[0].split(/\s+/))
      : null;
    const endVerse = rangeParts[1]
      ? parseVietnameseIntTokens(rangeParts[1].split(/\s+/))
      : null;

    if (bookPart && chapterNum && chapterNum > 0 && startVerse && startVerse > 0) {
      const candidate =
        endVerse && endVerse >= startVerse
          ? `${bookPart} ${chapterNum}:${startVerse}-${endVerse}`
          : `${bookPart} ${chapterNum}:${startVerse}`;
      const parsed = parseBibleReference(candidate);
      if (parsed) return parsed;
    }
  }

  // Case B: Explicit "chuong" separator without "cau" (e.g. "thi thien chuong hai muoi ba")
  const chuongIdx = norm.indexOf(' chuong ');
  if (chuongIdx > 0) {
    const bookPart = norm.slice(0, chuongIdx).trim();
    const restTokens = norm
      .slice(chuongIdx + 8)
      .trim()
      .split(' ')
      .filter(Boolean);
    const chNum = parseVietnameseIntTokens(restTokens);
    if (bookPart && chNum && chNum > 0) {
      const parsed = parseBibleReference(`${bookPart} ${chNum}`);
      if (parsed) return parsed;
    }
  }

  // Case C: Compact spoken phrase like "giang 3 16", "giang ba muoi sau", "rm 8 28", "thi thien 23 1 den 6"
  const rangeParts = norm.split(' den ').map((p) => p.trim()).filter(Boolean);
  if (rangeParts.length === 2) {
    const leftTokens = rangeParts[0].split(/\s+/);
    let splitPos = leftTokens.length;
    while (splitPos > 1 && SPOKEN_NUMBER_TOKEN.test(leftTokens[splitPos - 1])) {
      splitPos -= 1;
    }
    const bookPart = leftTokens.slice(0, splitPos).join(' ');
    const nums = leftTokens.slice(splitPos);
    const endNum = parseVietnameseIntTokens(rangeParts[1].split(/\s+/));
    if (bookPart && nums.length >= 2 && endNum) {
      const ch = parseVietnameseIntTokens([nums[0]]);
      const vStart = parseVietnameseIntTokens(nums.slice(1));
      if (ch && vStart) {
        const parsed = parseBibleReference(`${bookPart} ${ch}:${vStart}-${endNum}`);
        if (parsed) return parsed;
      }
    }
  }

  const allTokens = norm.split(/\s+/).filter(Boolean);
  let numStart = allTokens.length;
  while (numStart > 1 && SPOKEN_NUMBER_TOKEN.test(allTokens[numStart - 1])) {
    numStart -= 1;
  }

  if (numStart > 0 && numStart < allTokens.length) {
    const bookPart = allTokens.slice(0, numStart).join(' ');
    const numTokens = allTokens.slice(numStart);

    // If all numeric tokens are digits (e.g. "giang 3 16"), treat first as chapter & second as verse
    if (numTokens.every((t) => /^\d+$/.test(t))) {
      if (numTokens.length === 1) {
        const parsed = parseBibleReference(`${bookPart} ${numTokens[0]}`);
        if (parsed) return parsed;
      } else if (numTokens.length === 2) {
        const parsed = parseBibleReference(`${bookPart} ${numTokens[0]}:${numTokens[1]}`);
        if (parsed) return parsed;
      } else if (numTokens.length >= 3) {
        const parsed = parseBibleReference(
          `${bookPart} ${numTokens[0]}:${numTokens[1]}-${numTokens[2]}`
        );
        if (parsed) return parsed;
      }
    } else if (numTokens.length >= 2) {
      // Try splitting spoken words into chapter + verse pair (e.g. ["ba", "muoi", "sau"] -> "3:16")
      for (let split = 1; split < numTokens.length; split++) {
        const chVal = parseVietnameseIntTokens(numTokens.slice(0, split));
        const vVal = parseVietnameseIntTokens(numTokens.slice(split));
        if (chVal && vVal && chVal > 0 && vVal > 0) {
          const parsed = parseBibleReference(`${bookPart} ${chVal}:${vVal}`);
          if (parsed) return parsed;
        }
      }
    }

    const wholeValues = splitNumberRunToValues(numTokens);
    if (wholeValues.length === 1) {
      const parsed = parseBibleReference(`${bookPart} ${wholeValues[0]}`);
      if (parsed) return parsed;
    }
  }

  return null;
}

/**
 * Clean up Vietnamese speech-to-text dictation output with spoken punctuation hints.
 */
export function normalizeVoiceDictationText(raw: string): string {
  if (!raw) return '';
  let text = raw
    .replace(/\s+/g, ' ')
    .trim();

  // Spoken Vietnamese punctuation commands (use [ \t]* so explicit newlines survive)
  text = text
    .replace(/[ \t]*\bxuống dòng\b[ \t]*/gi, '\n')
    .replace(/[ \t]*\bchấm hỏi\b[ \t]*/gi, '? ')
    .replace(/[ \t]*\bchấm than\b[ \t]*/gi, '! ')
    .replace(/[ \t]*\bhai chấm\b[ \t]*/gi, ': ')
    .replace(/[ \t]*\bchấm phẩy\b[ \t]*/gi, '; ')
    .replace(/[ \t]*\bchấm\b[ \t]*/gi, '. ')
    .replace(/[ \t]*\bphẩy\b[ \t]*/gi, ', ')
    .replace(/[ \t]+([,.;:!?])/g, '$1')
    .replace(/[ \t]{2,}/g, ' ')
    .replace(/[ \t]*\n[ \t]*/g, '\n');

  // Capitalize first letter of text & after sentence breaks/newlines
  text = text.replace(/(^|[.!?\n]\s*)([\p{L}])/gu, (_match, prefix: string, ch: string) => {
    return `${prefix}${ch.toLocaleUpperCase('vi-VN')}`;
  });

  return text.trim();
}

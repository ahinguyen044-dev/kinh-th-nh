import test from 'node:test';
import assert from 'node:assert/strict';
import type { SermonFolder } from '../types/bible';
import {
  extractDateKeyFromText,
  findFolderForSermonDate,
  toLocalDateKey,
} from './folderDateMatch';

function makeLocalTs(year: number, month: number, day: number, hour = 9): number {
  return new Date(year, month - 1, day, hour, 0, 0, 0).getTime();
}

test('extractDateKeyFromText parses ISO and Vietnamese date formats', () => {
  assert.equal(extractDateKeyFromText('2027-01-02'), '2027-01-02');
  assert.equal(extractDateKeyFromText('2027-01-02T14:30:00Z'), '2027-01-02');
  assert.equal(extractDateKeyFromText('Chúa Nhật, 27/12/2026'), '2026-12-27');
  assert.equal(extractDateKeyFromText('Thờ phượng 2-1-2027'), '2027-01-02');
  assert.equal(extractDateKeyFromText('Bài giảng 05.03.2027'), '2027-03-05');
  assert.equal(extractDateKeyFromText('ngày 2 tháng 1 năm 2027'), '2027-01-02');
});

test('extractDateKeyFromText rejects missing or invalid calendar dates', () => {
  assert.equal(extractDateKeyFromText(''), null);
  assert.equal(extractDateKeyFromText('Chúa Nhật'), null);
  assert.equal(extractDateKeyFromText('32/01/2027'), null);
  assert.equal(extractDateKeyFromText('29/02/2027'), null);
  assert.equal(extractDateKeyFromText('2027-13-01'), null);
});

test('toLocalDateKey formats local calendar day consistently', () => {
  assert.equal(toLocalDateKey(makeLocalTs(2027, 1, 2, 8)), '2027-01-02');
  assert.equal(toLocalDateKey(makeLocalTs(2026, 12, 31, 23)), '2026-12-31');
});

test('findFolderForSermonDate matches existing folder created on the same day', () => {
  const folders: SermonFolder[] = [
    {
      id: 'f-old',
      name: 'Tuần trước',
      createdAt: makeLocalTs(2026, 12, 27, 10),
      updatedAt: makeLocalTs(2026, 12, 27, 10),
    },
    {
      id: 'f-today-1',
      name: 'Thờ phượng sáng',
      createdAt: makeLocalTs(2027, 1, 2, 8),
      updatedAt: makeLocalTs(2027, 1, 2, 8),
    },
    {
      id: 'f-today-2',
      name: 'Nhóm thanh niên',
      createdAt: makeLocalTs(2027, 1, 2, 14),
      updatedAt: makeLocalTs(2027, 1, 2, 14),
    },
  ];

  // Picks the most recently created folder from that day
  assert.equal(
    findFolderForSermonDate(folders, 'Thứ Bảy, 02/01/2027')?.id,
    'f-today-2'
  );
  // Matches ISO format as well
  assert.equal(
    findFolderForSermonDate(folders, '2026-12-27')?.id,
    'f-old'
  );
  // Returns undefined when no folder matches
  assert.equal(
    findFolderForSermonDate(folders, '15/05/2030'),
    undefined
  );
});

test('findFolderForSermonDate prefers explicit date in folder name over creation day', () => {
  const folders: SermonFolder[] = [
    {
      id: 'f-created-jan2',
      name: 'Ghi chú chung',
      createdAt: makeLocalTs(2027, 1, 2, 18),
      updatedAt: makeLocalTs(2027, 1, 2, 18),
    },
    {
      id: 'f-named-jan2',
      name: 'Chúa Nhật 02/01/2027',
      createdAt: makeLocalTs(2026, 12, 28, 9),
      updatedAt: makeLocalTs(2026, 12, 28, 9),
    },
  ];

  assert.equal(
    findFolderForSermonDate(folders, '02/01/2027')?.id,
    'f-named-jan2'
  );
});

test('findFolderForSermonDate uses fallbackTimestamp when sermon date has no numbers', () => {
  const folders: SermonFolder[] = [
    {
      id: 'f-today',
      name: 'Hội Thánh sáng',
      createdAt: makeLocalTs(2027, 1, 2, 7),
      updatedAt: makeLocalTs(2027, 1, 2, 7),
    },
  ];

  assert.equal(
    findFolderForSermonDate(folders, 'Chúa Nhật', makeLocalTs(2027, 1, 2, 10))?.id,
    'f-today'
  );
  assert.equal(
    findFolderForSermonDate(folders, 'Chúa Nhật', makeLocalTs(2027, 1, 5, 10)),
    undefined
  );
});

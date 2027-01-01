import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type { Sermon, SermonFolder } from '../types/bible.ts';
import {
  countPowerPointSermons,
  filterFoldersByQuery,
  filterSermonsInFolderWorkspace,
  isPowerPointSermon,
  normalizeSearchText,
  sermonMatchesQuery,
} from './folderSearch.ts';

const FOLDERS: SermonFolder[] = [
  { id: 'f-sun', name: 'Thờ phượng Chúa Nhật', color: '#007AFF', createdAt: 1, updatedAt: 1 },
  { id: 'f-youth', name: 'Thanh Niên & Tĩnh Nguyện', color: '#059669', createdAt: 2, updatedAt: 2 },
  { id: 'f-empty', name: 'Lưu trữ Giáng Sinh', color: '#B45309', createdAt: 3, updatedAt: 3 },
];

const SERMONS: Sermon[] = [
  {
    id: 's-pptx',
    folderId: 'f-sun',
    title: 'Đức tin bền vững',
    speaker: 'MS An',
    date: '2026-12-27',
    mainReference: 'Hê-bơ-rơ 11:1',
    summary: 'Bài soạn PowerPoint',
    content: '',
    sourceFileName: 'DucTin_BenVung.pptx',
    slides: [
      {
        index: 1,
        title: 'Khởi đầu đức tin',
        body: ['Hãy giữ vững lời hứa của Đức Chúa Trời'],
        references: ['Hê-bơ-rơ 11:1'],
      },
    ],
    updatedAt: 10,
  },
  {
    id: 's-draft',
    folderId: 'f-youth',
    title: 'Bước đi trong ánh sáng',
    speaker: 'Cô Lan',
    date: '2026-12-26',
    mainReference: 'Giăng 8:12',
    summary: 'Ghi chú chia sẻ',
    content: 'Ánh sáng chiếu soi trong đêm tối.',
    updatedAt: 20,
  },
  {
    id: 's-unfiled-pptx',
    title: 'Thờ phượng trong Thần Linh',
    speaker: 'MS Bình',
    date: '2026-12-20',
    mainReference: 'Giăng 4:24',
    summary: '',
    content: '',
    slides: [
      {
        index: 1,
        title: 'Tâm linh và lẽ thật',
        body: ['Đức Chúa Trời là Thần'],
        references: ['Giăng 4:24'],
      },
    ],
    updatedAt: 30,
  },
];

describe('folderSearch utilities', () => {
  it('normalizes Vietnamese accents including Đ/đ', () => {
    assert.equal(normalizeSearchText('  Đức Tin  Bền Vững  '), 'duc tin ben vung');
  });

  it('detects PowerPoint sermons by file extension or slides', () => {
    assert.equal(isPowerPointSermon(SERMONS[0]), true);
    assert.equal(isPowerPointSermon(SERMONS[1]), false);
    assert.equal(isPowerPointSermon(SERMONS[2]), true);
    assert.equal(countPowerPointSermons(SERMONS), 2);
  });

  it('matches sermons across title, sourceFileName, and slide content without accents', () => {
    assert.equal(sermonMatchesQuery(SERMONS[0], normalizeSearchText('ben vung')), true);
    assert.equal(sermonMatchesQuery(SERMONS[0], normalizeSearchText('DucTin_BenVung.pptx')), true);
    assert.equal(sermonMatchesQuery(SERMONS[0], normalizeSearchText('loi hua cua duc chua troi')), true);
    assert.equal(sermonMatchesQuery(SERMONS[1], normalizeSearchText('powerpoint')), false);
  });

  it('filters folders by folder name or nested PowerPoint content', () => {
    assert.deepEqual(
      filterFoldersByQuery(FOLDERS, SERMONS, 'giang sinh').map((f) => f.id),
      ['f-empty']
    );
    assert.deepEqual(
      filterFoldersByQuery(FOLDERS, SERMONS, 'ductin').map((f) => f.id),
      ['f-sun']
    );
  });

  it('filters sermons by virtual folders and content filter mode', () => {
    assert.deepEqual(
      filterSermonsInFolderWorkspace({
        sermons: SERMONS,
        folders: FOLDERS,
        selectedFolderId: 'pptx',
        query: '',
        filterMode: 'all',
      }).map((s) => s.id),
      ['s-pptx', 's-unfiled-pptx']
    );
    assert.deepEqual(
      filterSermonsInFolderWorkspace({
        sermons: SERMONS,
        folders: FOLDERS,
        selectedFolderId: 'all',
        query: '',
        filterMode: 'draft',
      }).map((s) => s.id),
      ['s-draft']
    );
    assert.deepEqual(
      filterSermonsInFolderWorkspace({
        sermons: SERMONS,
        folders: FOLDERS,
        selectedFolderId: 'unfiled',
        query: 'tam linh',
        filterMode: 'pptx',
      }).map((s) => s.id),
      ['s-unfiled-pptx']
    );
  });
});

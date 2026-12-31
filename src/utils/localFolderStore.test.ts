import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildFolderManifest,
  parseFolderManifest,
  sanitizePathSegment,
  sermonToMarkdown,
  textFileToSermon,
} from './localFolderStore';
import type { Sermon, SermonFolder } from '../types/bible';

test('sanitizePathSegment removes illegal path chars and preserves Vietnamese', () => {
  assert.equal(sanitizePathSegment('Bài giảng: Chúa Nhật 01/02?'), 'Bài giảng Chúa Nhật 01 02');
  assert.equal(sanitizePathSegment('../../secret..'), 'secret');
  assert.equal(sanitizePathSegment('   ', 'mac-dinh'), 'mac-dinh');
});

test('sermonToMarkdown renders clean metadata, body, and slide notes', () => {
  const sermon: Sermon = {
    id: 's1',
    title: 'Ân Điển Cứu Rỗi',
    speaker: 'MS A',
    date: '2026-12-25',
    mainReference: 'Ê-phê-sô 2:8',
    summary: 'Sứ điệp ngắn gọn',
    content: 'I. Mở đầu\nChúa yêu thương chúng ta.',
    slides: [
      { index: 1, title: 'Trang bìa', body: ['Chào mừng'], notes: 'Cầu nguyện khai lễ', references: [] },
    ],
    updatedAt: 0,
  };
  const md = sermonToMarkdown(sermon, 'Bài giảng Chúa Nhật');
  assert.match(md, /^# Ân Điển Cứu Rỗi/);
  assert.match(md, /Bài giảng Chúa Nhật/);
  assert.match(md, /### Trang 1: Trang bìa/);
  assert.match(md, /\*Ghi chú:\* Cầu nguyện khai lễ/);
});

test('textFileToSermon extracts heading title and content from markdown draft', () => {
  const sermon = textFileToSermon('# Hy Vọng Mới\n\nNội dung dòng 1\nDòng 2', 'hy-vong.md', 'f1');
  assert.equal(sermon.title, 'Hy Vọng Mới');
  assert.equal(sermon.folderId, 'f1');
  assert.equal(sermon.content, 'Nội dung dòng 1\nDòng 2');
});

test('buildFolderManifest and parseFolderManifest round-trip cleanly and reject garbage', () => {
  const folders: SermonFolder[] = [
    { id: 'f1', name: 'Chúa Nhật', color: '#007AFF', createdAt: 1, updatedAt: 1 },
  ];
  const sermons: Sermon[] = [
    {
      id: 's1',
      folderId: 'f1',
      title: 'Tình Yêu',
      speaker: 'MS B',
      date: '2026-01-01',
      mainReference: 'Giăng 3:16',
      summary: '',
      content: 'Nội dung',
      updatedAt: 1,
    },
  ];
  const raw = JSON.stringify(buildFolderManifest(folders, sermons));
  const parsed = parseFolderManifest(raw);
  assert.ok(parsed);
  assert.equal(parsed.folders.length, 1);
  assert.equal(parsed.folders[0].name, 'Chúa Nhật');
  assert.equal(parsed.sermons.length, 1);
  assert.equal(parsed.sermons[0].title, 'Tình Yêu');
  assert.equal(parseFolderManifest('{bad json'), null);
  assert.equal(parseFolderManifest('{"version":1}'), null);
});

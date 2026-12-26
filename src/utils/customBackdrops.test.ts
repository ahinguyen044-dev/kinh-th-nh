import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { buildBackupPayload, parseBackupPayload } from './backup.ts';
import {
  createUrlCustomBackdrop,
  deriveBackdropLabelFromFileName,
  deriveBackdropLabelFromUrl,
  sanitizeExternalImageUrl,
  type CustomBackdrop,
} from './customBackdropsLogic.ts';
import { sanitizeBackdropDisplayUrl } from './slideStyles.ts';

describe('sanitizeExternalImageUrl', () => {
  it('accepts valid https and http image URLs', () => {
    assert.equal(
      sanitizeExternalImageUrl('  https://example.com/church-bg.jpg  '),
      'https://example.com/church-bg.jpg'
    );
    assert.equal(
      sanitizeExternalImageUrl('http://cdn.example.org/banner.png?w=1920'),
      'http://cdn.example.org/banner.png?w=1920'
    );
  });

  it('rejects unsafe protocols and malformed URLs', () => {
    assert.equal(sanitizeExternalImageUrl('javascript:alert(1)'), null);
    assert.equal(sanitizeExternalImageUrl('data:image/png;base64,abc'), null);
    assert.equal(sanitizeExternalImageUrl('file:///C:/secret.jpg'), null);
    assert.equal(sanitizeExternalImageUrl('blob:https://example.com/123'), null);
    assert.equal(sanitizeExternalImageUrl('not-a-url'), null);
    assert.equal(sanitizeExternalImageUrl(''), null);
    assert.equal(sanitizeExternalImageUrl(null), null);
  });
});

describe('sanitizeBackdropDisplayUrl', () => {
  it('allows local bundled backdrop paths and safe external URLs', () => {
    assert.equal(
      sanitizeBackdropDisplayUrl('/src/assets/images/sanctuary-light.jpg'),
      '/src/assets/images/sanctuary-light.jpg'
    );
    assert.equal(
      sanitizeBackdropDisplayUrl('https://images.example.com/cross.webp'),
      'https://images.example.com/cross.webp'
    );
  });

  it('rejects traversal and dangerous schemes', () => {
    assert.equal(
      sanitizeBackdropDisplayUrl('/src/assets/images/../../etc/passwd.jpg'),
      undefined
    );
    assert.equal(sanitizeBackdropDisplayUrl('javascript:void(0)'), undefined);
  });
});

describe('custom backdrop helpers', () => {
  it('derives clean labels from file names and URLs', () => {
    assert.equal(
      deriveBackdropLabelFromFileName('giang_sinh-2026.jpg'),
      'giang sinh 2026'
    );
    assert.equal(
      deriveBackdropLabelFromUrl('https://example.com/media/nha-tho_sang.webp'),
      'nha tho sang'
    );
    assert.equal(deriveBackdropLabelFromUrl('https://example.com/'), 'example.com');
  });

  it('creates URL backdrop records and rejects invalid links', () => {
    const item = createUrlCustomBackdrop(
      'https://example.com/cross-dawn.jpg',
      'Bình minh thập tự'
    );
    assert.equal(item.source, 'url');
    assert.equal(item.label, 'Bình minh thập tự');
    assert.equal(item.url, 'https://example.com/cross-dawn.jpg');

    assert.throws(() => createUrlCustomBackdrop('javascript:alert(1)'));
  });
});

describe('backup payload build & parse', () => {
  it('round-trips valid backup and excludes binary IndexedDB file entries', () => {
    const customBackdrops: CustomBackdrop[] = [
      {
        id: 'u1',
        label: 'Ảnh URL',
        source: 'url',
        url: 'https://example.com/bg.jpg',
        defaultScrim: 38,
        createdAt: 1,
      },
      {
        id: 'f1',
        label: 'Ảnh máy tính',
        source: 'file',
        mediaId: 'm1',
        defaultScrim: 38,
        createdAt: 2,
      },
    ];

    const payload = buildBackupPayload({
      sermons: [
        {
          id: 's1',
          title: 'Bài giảng Giáng Sinh',
          speaker: 'MS A',
          date: '2026-12-25',
          mainReference: 'Lu-ca 2:10',
          summary: '',
          content: 'Nội dung mẫu',
          updatedAt: 100,
        },
      ],
      hymns: [
        {
          id: 'h1',
          title: 'Đêm Thánh Vô Cùng',
          language: 'vi',
          category: 'holiday',
          sections: [{ id: 'sec-1', label: 'Lời 1', lines: ['Đêm thánh vô cùng'] }],
          updatedAt: 200,
        },
      ],
      queue: [{ id: 'q1', reference: 'Giăng 3:16' }],
      settings: {
        backdropId: 'dawn-mountain',
        fontFamily: 'serif',
        fontScale: 1.5,
        textAlign: 'center',
        versesPerSlide: 1,
        showVerseNumbers: true,
        showTranslationCredit: true,
        scrimOpacity: 38,
      },
      customBackdrops,
    });

    assert.equal(payload.externalBackdrops.length, 1);
    assert.equal(payload.externalBackdrops[0].id, 'u1');

    const restored = parseBackupPayload(JSON.stringify(payload));
    assert.equal(restored.sermons.length, 1);
    assert.equal(restored.hymns.length, 1);
    assert.equal(restored.queue.length, 1);
    assert.equal(restored.settings?.fontScale, 1.5);
    assert.equal(restored.externalBackdrops.length, 1);
  });

  it('rejects malformed JSON and wrong format identifiers', () => {
    assert.throws(() => parseBackupPayload('{not-json'));
    assert.throws(() => parseBackupPayload(JSON.stringify({ format: 'other', version: 1 })));
  });

  it('filters out unsafe external URLs inside an imported backup', () => {
    const raw = JSON.stringify({
      format: 'loi-hang-song-backup',
      version: 1,
      exportedAt: '2026-12-26T00:00:00.000Z',
      sermons: [],
      hymns: [],
      queue: [],
      externalBackdrops: [
        { id: 'bad', label: 'Bad', source: 'url', url: 'javascript:alert(1)', defaultScrim: 38, createdAt: 1 },
        { id: 'good', label: 'Good', source: 'url', url: 'https://example.com/ok.jpg', defaultScrim: 38, createdAt: 2 },
      ],
    });
    const parsed = parseBackupPayload(raw);
    assert.equal(parsed.externalBackdrops.length, 1);
    assert.equal(parsed.externalBackdrops[0].id, 'good');
  });
});

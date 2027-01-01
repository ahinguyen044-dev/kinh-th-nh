import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  MAX_VIDEO_BYTES,
  detectVideoMimeFromFile,
  formatFileSize,
  formatVideoDuration,
  isSupportedVideoFile,
  sanitizeStoredVideoItem,
  sanitizeVideoTitleFromFileName,
} from './videoStore.ts';

describe('videoStore pure helpers', () => {
  it('detects allowed video MIME types from content-type or extension', () => {
    assert.equal(detectVideoMimeFromFile({ name: 'clip.mp4', type: '' }), 'video/mp4');
    assert.equal(detectVideoMimeFromFile({ name: 'clip.MOV', type: '' }), 'video/quicktime');
    assert.equal(detectVideoMimeFromFile({ name: 'clip.webm', type: 'video/webm' }), 'video/webm');
    assert.equal(detectVideoMimeFromFile({ name: 'slide.pptx', type: '' }), null);
  });

  it('validates supported files and rejects oversized files', () => {
    assert.equal(isSupportedVideoFile({ name: 'worship.mp4', size: 1024 }).ok, true);
    assert.equal(isSupportedVideoFile({ name: 'notes.pdf', size: 100 }).ok, false);
    assert.equal(
      isSupportedVideoFile({ name: 'huge.mp4', size: MAX_VIDEO_BYTES + 1 }).ok,
      false
    );
  });

  it('formats durations and file sizes cleanly', () => {
    assert.equal(formatVideoDuration(0), '00:00');
    assert.equal(formatVideoDuration(75), '01:15');
    assert.equal(formatVideoDuration(3725), '1:02:05');
    assert.equal(formatFileSize(512), '1 KB');
    assert.equal(formatFileSize(5.5 * 1024 * 1024), '5.5 MB');
  });

  it('sanitizes titles and stored video metadata records', () => {
    assert.equal(
      sanitizeVideoTitleFromFileName('Tho_Phuong-Chua_Nhat.mp4'),
      'Tho Phuong Chua Nhat'
    );
    const cleaned = sanitizeStoredVideoItem({
      id: 'vid-1',
      title: '   ',
      fileName: 'loi_chung.mp4',
      mimeType: 'text/html',
      sizeBytes: -10,
      durationSec: 120,
      thumbnailDataUrl: 'javascript:alert(1)',
      createdAt: 5000,
    });
    assert.ok(cleaned);
    assert.equal(cleaned.title, 'loi chung');
    assert.equal(cleaned.mimeType, 'video/mp4');
    assert.equal(cleaned.sizeBytes, 0);
    assert.equal(cleaned.thumbnailDataUrl, undefined);
    assert.equal(sanitizeStoredVideoItem({ id: '' }), null);
  });
});

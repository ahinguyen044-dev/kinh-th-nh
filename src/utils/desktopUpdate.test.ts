import test from 'node:test';
import assert from 'node:assert/strict';
import {
  formatUpdateBannerCopy,
  getUpdateBannerDismissKey,
  sanitizeReleaseNotes,
  shouldShowUpdateBanner,
} from './desktopUpdate';

test('getUpdateBannerDismissKey returns null for non-actionable states', () => {
  assert.equal(getUpdateBannerDismissKey(null), null);
  assert.equal(
    getUpdateBannerDismissKey({ state: 'idle', currentVersion: '1.0.0' }),
    null
  );
  assert.equal(
    getUpdateBannerDismissKey({ state: 'checking', currentVersion: '1.0.0' }),
    null
  );
  assert.equal(
    getUpdateBannerDismissKey({ state: 'not-available', currentVersion: '1.0.0' }),
    null
  );
  assert.equal(
    getUpdateBannerDismissKey({ state: 'error', currentVersion: '1.0.0', error: 'fail' }),
    null
  );
});

test('getUpdateBannerDismissKey creates stable state:version keys', () => {
  assert.equal(
    getUpdateBannerDismissKey({
      state: 'available',
      currentVersion: '1.0.0',
      version: '1.0.1',
    }),
    'available:1.0.1'
  );
  assert.equal(
    getUpdateBannerDismissKey({
      state: 'downloaded',
      currentVersion: '1.0.0',
      version: '1.0.1',
    }),
    'downloaded:1.0.1'
  );
  assert.equal(
    getUpdateBannerDismissKey({
      state: 'downloading',
      currentVersion: '1.0.0',
      version: '  ',
      percent: 42,
    }),
    'downloading:latest'
  );
});

test('shouldShowUpdateBanner hides when modal is open or exact state/version is dismissed', () => {
  const available101 = {
    state: 'available' as const,
    currentVersion: '1.0.0',
    version: '1.0.1',
  };
  const downloaded101 = {
    state: 'downloaded' as const,
    currentVersion: '1.0.0',
    version: '1.0.1',
  };
  const available102 = {
    state: 'available' as const,
    currentVersion: '1.0.0',
    version: '1.0.2',
  };

  assert.equal(shouldShowUpdateBanner(available101, null, false), true);
  assert.equal(shouldShowUpdateBanner(available101, null, true), false);
  assert.equal(shouldShowUpdateBanner(available101, 'available:1.0.1', false), false);
  // Re-appears once download completes or a newer version arrives
  assert.equal(shouldShowUpdateBanner(downloaded101, 'available:1.0.1', false), true);
  assert.equal(shouldShowUpdateBanner(available102, 'available:1.0.1', false), true);
});

test('sanitizeReleaseNotes strips HTML tags and truncates cleanly', () => {
  assert.equal(sanitizeReleaseNotes(undefined), null);
  assert.equal(sanitizeReleaseNotes('<p>  </p>'), null);
  assert.equal(
    sanitizeReleaseNotes('<p>Sửa lỗi <strong>tìm kiếm</strong> &amp; cập nhật</p>'),
    'Sửa lỗi tìm kiếm & cập nhật'
  );
  const longText = 'A'.repeat(200);
  const truncated = sanitizeReleaseNotes(longText, 50);
  assert.ok(truncated && truncated.length <= 51 && truncated.endsWith('…'));
});

test('formatUpdateBannerCopy returns natural Vietnamese labels for each active state', () => {
  const available = formatUpdateBannerCopy({
    state: 'available',
    currentVersion: '1.0.0',
    version: '1.1.0',
  });
  assert.equal(available.title, 'Có bản cập nhật mới v1.1.0');
  assert.equal(available.primaryLabel, 'Cập nhật ngay');
  assert.equal(available.dismissLabel, 'Để sau');

  const downloading = formatUpdateBannerCopy({
    state: 'downloading',
    currentVersion: '1.0.0',
    version: '1.1.0',
    percent: 120,
  });
  assert.match(downloading.description, /100%/);
  assert.equal(downloading.primaryLabel, undefined);

  const downloaded = formatUpdateBannerCopy({
    state: 'downloaded',
    currentVersion: '1.0.0',
    version: '1.1.0',
  });
  assert.equal(downloaded.primaryLabel, 'Khởi động lại & cập nhật');
});

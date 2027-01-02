import type { DesktopUpdateStatus } from '../types/projector';

export function getUpdateBannerDismissKey(
  status: DesktopUpdateStatus | null
): string | null {
  if (!status) return null;
  if (
    status.state !== 'available' &&
    status.state !== 'downloading' &&
    status.state !== 'downloaded'
  ) {
    return null;
  }
  const version = status.version?.trim() || 'latest';
  return `${status.state}:${version}`;
}

export function shouldShowUpdateBanner(
  status: DesktopUpdateStatus | null,
  dismissedKey: string | null,
  isModalOpen: boolean
): boolean {
  if (isModalOpen) return false;
  const key = getUpdateBannerDismissKey(status);
  if (!key) return false;
  return key !== dismissedKey;
}

export function sanitizeReleaseNotes(raw?: string, maxLength = 140): string | null {
  if (!raw) return null;
  const plain = raw
    .replace(/<[^>]*>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/\s+/g, ' ')
    .trim();
  if (!plain) return null;
  if (plain.length <= maxLength) return plain;
  return `${plain.slice(0, maxLength).trimEnd()}…`;
}

export interface UpdateBannerCopy {
  title: string;
  description: string;
  primaryLabel?: string;
  dismissLabel: string;
}

export function formatUpdateBannerCopy(status: DesktopUpdateStatus): UpdateBannerCopy {
  const targetVersion = status.version?.trim() ? `v${status.version.trim()}` : 'bản mới';
  const currentVersion = status.currentVersion?.trim()
    ? `v${status.currentVersion.trim()}`
    : '';

  if (status.state === 'downloading') {
    const percent = Math.max(0, Math.min(100, Math.round(status.percent ?? 0)));
    return {
      title: `Đang tải cập nhật ${targetVersion}`,
      description: `Đã tải ${percent}%. Bạn vẫn có thể tiếp tục sử dụng bình thường.`,
      dismissLabel: 'Thu gọn',
    };
  }

  if (status.state === 'downloaded') {
    return {
      title: `Sẵn sàng cập nhật ${targetVersion}`,
      description: 'Đã tải xong. Khởi động lại ứng dụng để áp dụng ngay.',
      primaryLabel: 'Khởi động lại & cập nhật',
      dismissLabel: 'Để sau',
    };
  }

  const fromSuffix = currentVersion ? ` (đang dùng ${currentVersion})` : '';
  return {
    title: `Có bản cập nhật mới ${targetVersion}`,
    description: `Phiên bản mới đã sẵn sàng trên GitHub Releases${fromSuffix}.`,
    primaryLabel: 'Cập nhật ngay',
    dismissLabel: 'Để sau',
  };
}

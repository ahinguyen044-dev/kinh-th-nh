import { createPortal } from 'react-dom';
import { ArrowDownToLine, RefreshCw, Sparkles, X } from 'lucide-react';
import type { DesktopUpdateStatus } from '../types/projector';
import {
  formatUpdateBannerCopy,
  sanitizeReleaseNotes,
} from '../utils/desktopUpdate';

interface DesktopUpdateBannerProps {
  status: DesktopUpdateStatus;
  onDownload: () => void;
  onInstall: () => void;
  onOpenDetails: () => void;
  onDismiss: () => void;
}

export function DesktopUpdateBanner({
  status,
  onDownload,
  onInstall,
  onOpenDetails,
  onDismiss,
}: DesktopUpdateBannerProps) {
  const copy = formatUpdateBannerCopy(status);
  const notes =
    status.state === 'available' ? sanitizeReleaseNotes(status.releaseNotes) : null;
  const percent = Math.max(0, Math.min(100, Math.round(status.percent ?? 0)));
  const isDownloaded = status.state === 'downloaded';
  const isDownloading = status.state === 'downloading';

  return createPortal(
    <aside
      role="status"
      aria-live="polite"
      aria-label={copy.title}
      className="fixed bottom-4 right-4 sm:bottom-5 sm:right-5 z-[90] w-[calc(100vw-2rem)] sm:w-[23rem] rounded-[16px] bg-white/95 dark:bg-[#2C2C2E]/95 backdrop-blur-2xl border border-black/[0.09] dark:border-white/[0.14] shadow-[0_18px_48px_rgba(0,0,0,0.22)] p-4 space-y-3"
    >
      <div className="flex items-start gap-3">
        <div
          className={`w-9 h-9 rounded-[11px] flex items-center justify-center shrink-0 ${
            isDownloaded
              ? 'bg-[#007AFF]/[0.13] dark:bg-[#0A84FF]/[0.22] text-[#007AFF] dark:text-[#64B5FF]'
              : 'bg-emerald-500/[0.14] dark:bg-emerald-400/[0.2] text-emerald-700 dark:text-emerald-300'
          }`}
        >
          {isDownloading ? (
            <ArrowDownToLine className="w-4.5 h-4.5 animate-pulse" aria-hidden="true" />
          ) : isDownloaded ? (
            <RefreshCw className="w-4.5 h-4.5" aria-hidden="true" />
          ) : (
            <Sparkles className="w-4.5 h-4.5" aria-hidden="true" />
          )}
        </div>

        <div className="min-w-0 flex-1 space-y-1">
          <p className="text-[13.5px] font-semibold tracking-[-0.01em] text-[#1D1D1F] dark:text-[#F5F5F7] leading-snug">
            {copy.title}
          </p>
          <p className="text-xs text-[#6E6E73] dark:text-[#A1A1A6] leading-relaxed">
            {copy.description}
          </p>
          {notes && (
            <p className="text-[11px] text-[#3A3A3C] dark:text-[#D1D1D6] bg-black/[0.04] dark:bg-white/[0.07] rounded-[8px] px-2.5 py-1.5 leading-snug line-clamp-2">
              {notes}
            </p>
          )}
        </div>

        <button
          type="button"
          onClick={onDismiss}
          aria-label="Đóng thông báo cập nhật"
          className="p-1 rounded-full text-[#6E6E73] dark:text-[#A1A1A6] hover:bg-black/[0.06] dark:hover:bg-white/[0.12] transition-colors cursor-pointer shrink-0"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {isDownloading && (
        <div className="space-y-1">
          <div className="h-2 rounded-full bg-black/[0.08] dark:bg-white/[0.12] overflow-hidden">
            <div
              className="h-full bg-[#007AFF] dark:bg-[#0A84FF] transition-all duration-200"
              style={{ width: `${percent}%` }}
            />
          </div>
          <p className="text-right font-mono text-[11px] tabular-nums text-[#6E6E73] dark:text-[#A1A1A6]">
            {percent}%
          </p>
        </div>
      )}

      <div className="flex items-center justify-end gap-2 pt-0.5">
        <button
          type="button"
          onClick={onOpenDetails}
          className="px-2.5 py-1.5 text-xs font-medium rounded-[8px] text-[#6E6E73] dark:text-[#A1A1A6] hover:bg-black/[0.05] dark:hover:bg-white/[0.1] transition-colors cursor-pointer"
        >
          Chi tiết
        </button>

        <button
          type="button"
          onClick={onDismiss}
          className="px-3 py-1.5 text-xs font-medium rounded-[8px] border border-black/[0.1] dark:border-white/[0.14] bg-white dark:bg-[#3A3A3C] text-[#1D1D1F] dark:text-[#F5F5F7] hover:bg-black/[0.03] dark:hover:bg-[#48484A] transition-colors cursor-pointer"
        >
          {copy.dismissLabel}
        </button>

        {copy.primaryLabel && (
          <button
            type="button"
            onClick={isDownloaded ? onInstall : onDownload}
            className={`px-3.5 py-1.5 text-xs font-semibold rounded-[8px] text-white transition-colors cursor-pointer whitespace-nowrap ${
              isDownloaded
                ? 'bg-[#007AFF] hover:bg-[#0066D6] dark:bg-[#0A84FF] dark:hover:bg-[#409CFF]'
                : 'bg-emerald-600 hover:bg-emerald-500'
            }`}
          >
            {copy.primaryLabel}
          </button>
        )}
      </div>
    </aside>,
    document.body
  );
}

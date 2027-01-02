import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Check,
  Copy,
  DatabaseBackup,
  Download,
  Monitor,
  Package,
  RefreshCw,
  Upload,
  X,
} from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';
import type { DesktopUpdateStatus } from '../types/projector';
import { DesktopUpdateBanner } from './DesktopUpdateBanner';
import {
  getUpdateBannerDismissKey,
  shouldShowUpdateBanner,
} from '../utils/desktopUpdate';

const ELECTRON_COMMANDS = `npm install --legacy-peer-deps
npm install -D --legacy-peer-deps electron electron-builder
npm run build
npx electron-builder --win --config electron-builder.json`;

export interface BackupStats {
  sermonsCount: number;
  hymnsCount: number;
  queueCount: number;
  externalUrlsCount: number;
}

interface PWAInstallButtonProps {
  backupStats: BackupStats;
  onExportBackup: () => void;
  onImportBackup: (file: File) => Promise<void>;
}

export function PWAInstallButton({
  backupStats,
  onExportBackup,
  onImportBackup,
}: PWAInstallButtonProps) {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);
  const [tab, setTab] = useState<'pwa' | 'electron' | 'backup'>('pwa');
  const [copied, setCopied] = useState(false);
  const [restoreBusy, setRestoreBusy] = useState(false);
  const [restoreError, setRestoreError] = useState('');
  const [updateStatus, setUpdateStatus] = useState<DesktopUpdateStatus | null>(null);
  const [dismissedBannerKey, setDismissedBannerKey] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const isElectron = typeof window !== 'undefined' && Boolean(window.lhsDesktop);

  useEffect(() => {
    const bridge = typeof window !== 'undefined' ? window.lhsDesktop : undefined;
    if (!bridge) return;
    let active = true;
    if (bridge.getUpdateStatus) {
      void bridge.getUpdateStatus().then((status) => {
        if (active && status) setUpdateStatus(status);
      });
    } else if (bridge.getAppVersion) {
      void bridge.getAppVersion().then((ver) => {
        if (active && ver) {
          setUpdateStatus({ state: 'idle', currentVersion: ver });
        }
      });
    }
    const unsub = bridge.onUpdateStatus
      ? bridge.onUpdateStatus((status) => {
          if (active) setUpdateStatus(status);
        })
      : undefined;
    return () => {
      active = false;
      unsub?.();
    };
  }, []);

  useEffect(() => {
    if (!showGuide) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setShowGuide(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [showGuide]);

  const handleCheckUpdates = async () => {
    const bridge = window.lhsDesktop;
    if (!bridge?.checkForUpdates) return;
    setUpdateStatus((prev) => ({
      state: 'checking',
      currentVersion: prev?.currentVersion ?? '1.0.0',
    }));
    await bridge.checkForUpdates();
  };

  const handleDownloadUpdate = async () => {
    await window.lhsDesktop?.downloadUpdate?.();
  };

  const handleInstallUpdate = () => {
    void window.lhsDesktop?.installUpdate?.();
  };

  const hasReadyUpdate =
    updateStatus?.state === 'available' || updateStatus?.state === 'downloaded';

  const bannerKey = getUpdateBannerDismissKey(updateStatus);
  const showUpdateBanner = shouldShowUpdateBanner(
    updateStatus,
    dismissedBannerKey,
    showGuide
  );

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(ELECTRON_COMMANDS);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // Ignore clipboard denial
    }
  };

  const handleClick = async () => {
    if (isInstallable && !isInstalled && !hasReadyUpdate) {
      await install();
    } else {
      if (hasReadyUpdate) {
        setTab('electron');
      }
      setShowGuide(true);
    }
  };

  const handleRestoreFile = async (file: File) => {
    setRestoreError('');
    setRestoreBusy(true);
    try {
      await onImportBackup(file);
    } catch (err) {
      setRestoreError(
        err instanceof Error ? err.message : 'Không thể khôi phục tệp sao lưu.'
      );
    } finally {
      setRestoreBusy(false);
    }
  };

  return (
    <>
      <button
        type="button"
        onClick={() => void handleClick()}
        title="Cài đặt ứng dụng, tạo file .exe hoặc sao lưu dữ liệu"
        className="relative inline-flex items-center gap-1.5 px-2.5 md:px-3 py-1.5 md:py-[7px] text-xs font-medium rounded-[9px] border border-black/[0.09] dark:border-white/[0.12] bg-white/80 dark:bg-white/[0.07] text-[#1D1D1F] dark:text-[#F5F5F7] hover:bg-white dark:hover:bg-white/[0.12] shadow-[0_1px_1px_rgba(0,0,0,0.03)] transition-all whitespace-nowrap shrink-0 cursor-pointer"
      >
        <Download className="w-3.5 h-3.5 text-[#007AFF] dark:text-[#0A84FF]" aria-hidden="true" />
        <span className="hidden sm:inline">Cài app / .exe</span>
        {hasReadyUpdate && (
          <span
            aria-label="Có bản cập nhật mới"
            className="w-2 h-2 rounded-full bg-emerald-500 ring-2 ring-white dark:ring-[#1C1C1E]"
          />
        )}
      </button>

      {showGuide &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="install-guide-title"
            className="fixed inset-0 z-[100] flex items-center justify-center bg-black/60 backdrop-blur-xs p-4"
            onClick={(e) => {
              if (e.target === e.currentTarget) setShowGuide(false);
            }}
          >
            <div className="w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-[18px] bg-white/95 dark:bg-[#2C2C2E]/95 backdrop-blur-2xl border border-black/[0.08] dark:border-white/[0.12] shadow-[0_24px_60px_rgba(0,0,0,0.22)] p-6 space-y-4">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <div className="w-9 h-9 rounded-[10px] bg-[#007AFF]/[0.11] dark:bg-[#0A84FF]/[0.18] flex items-center justify-center shrink-0">
                    {tab === 'electron' ? (
                      <Package className="w-5 h-5 text-[#007AFF] dark:text-[#0A84FF]" aria-hidden="true" />
                    ) : tab === 'backup' ? (
                      <DatabaseBackup className="w-5 h-5 text-[#007AFF] dark:text-[#0A84FF]" aria-hidden="true" />
                    ) : (
                      <Monitor className="w-5 h-5 text-[#007AFF] dark:text-[#0A84FF]" aria-hidden="true" />
                    )}
                  </div>
                  <div>
                    <h2
                      id="install-guide-title"
                      className="text-[17px] font-semibold tracking-[-0.015em] text-[#1D1D1F] dark:text-[#F5F5F7]"
                    >
                      {tab === 'electron'
                        ? 'Tạo file cài đặt .exe (Electron)'
                        : tab === 'backup'
                          ? 'Sao lưu & Khôi phục dữ liệu'
                          : 'Cài đặt lên máy tính'}
                    </h2>
                    <p className="text-xs text-[#6E6E73] dark:text-[#A1A1A6]">
                      {tab === 'electron'
                        ? 'Dự án đã kèm sẵn cấu hình electron/main.cjs và electron-builder.json'
                        : tab === 'backup'
                          ? 'Lưu hoặc chép toàn bộ bài giảng, Thánh ca & cài đặt sang máy chiếu khác'
                          : 'Mở riêng như phần mềm, hỗ trợ dùng ngoại tuyến'}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setShowGuide(false)}
                  aria-label="Đóng"
                  className="p-1.5 rounded-full bg-black/[0.05] dark:bg-white/[0.1] text-[#6E6E73] dark:text-[#A1A1A6] hover:bg-black/[0.1] dark:hover:bg-white/[0.16] cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Tabs */}
              <div
                role="tablist"
                aria-label="Chọn tiện ích"
                className="grid grid-cols-3 gap-0.5 p-[3px] rounded-[9px] bg-black/[0.06] dark:bg-white/[0.09]"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={tab === 'pwa'}
                  onClick={() => setTab('pwa')}
                  className={`py-1.5 px-1 text-xs font-medium rounded-[7px] transition-all cursor-pointer whitespace-nowrap ${
                    tab === 'pwa'
                      ? 'bg-white dark:bg-[#636366]/75 text-[#1D1D1F] dark:text-white font-semibold shadow-[0_1px_2px_rgba(0,0,0,0.1)]'
                      : 'text-[#6E6E73] dark:text-[#A1A1A6]'
                  }`}
                >
                  Cài nhanh (PWA)
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={tab === 'electron'}
                  onClick={() => setTab('electron')}
                  className={`py-1.5 px-1 text-xs font-medium rounded-[7px] transition-all cursor-pointer whitespace-nowrap ${
                    tab === 'electron'
                      ? 'bg-white dark:bg-[#636366]/75 text-[#1D1D1F] dark:text-white font-semibold shadow-[0_1px_2px_rgba(0,0,0,0.1)]'
                      : 'text-[#6E6E73] dark:text-[#A1A1A6]'
                  }`}
                >
                  Tạo file .exe
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={tab === 'backup'}
                  onClick={() => setTab('backup')}
                  className={`py-1.5 px-1 text-xs font-medium rounded-[7px] transition-all cursor-pointer whitespace-nowrap ${
                    tab === 'backup'
                      ? 'bg-white dark:bg-[#636366]/75 text-[#1D1D1F] dark:text-white font-semibold shadow-[0_1px_2px_rgba(0,0,0,0.1)]'
                      : 'text-[#6E6E73] dark:text-[#A1A1A6]'
                  }`}
                >
                  Sao lưu
                </button>
              </div>

              {tab === 'pwa' ? (
                isIOS ? (
                  <ol className="space-y-2 text-sm text-[#3A3A3C] dark:text-[#D1D1D6] list-decimal list-inside leading-relaxed">
                    <li>
                      Bấm nút <strong>Chia sẻ (Share)</strong> ở thanh công cụ Safari.
                    </li>
                    <li>
                      Chọn <strong>Thêm vào Màn hình chính</strong>.
                    </li>
                    <li>
                      Bấm <strong>Thêm</strong> để mở toàn màn hình.
                    </li>
                  </ol>
                ) : (
                  <div className="space-y-3 text-sm text-[#3A3A3C] dark:text-[#D1D1D6] leading-relaxed">
                    <p>
                      Mở ứng dụng trong <strong>Chrome</strong> hoặc <strong>Microsoft Edge</strong> trên Windows, sau đó chọn biểu tượng <strong>Cài đặt ứng dụng</strong> trên thanh địa chỉ (hoặc menu <strong>⋮ → Ứng dụng → Cài đặt trang web này thành ứng dụng</strong>) để tạo biểu tượng ngoài màn hình nền Desktop.
                    </p>
                    <p className="text-xs text-[#6E6E73] dark:text-[#A1A1A6] border-t border-black/[0.07] dark:border-white/[0.08] pt-3">
                      Cần bộ cài đặt <code className="font-mono">.exe</code> độc lập để chép sang máy chiếu khác? Chuyển sang tab <strong>Tạo file .exe</strong> ở trên.
                    </p>
                  </div>
                )
              ) : tab === 'electron' ? (
                <div className="space-y-3 text-sm text-[#3A3A3C] dark:text-[#D1D1D6] leading-relaxed">
                  {/* Online Auto-Update status block */}
                  <div className="rounded-[12px] border border-black/[0.08] dark:border-white/[0.12] bg-[#F5F5F7] dark:bg-[#1C1C1E] p-3.5 space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <p className="text-xs font-semibold text-[#1D1D1F] dark:text-[#F5F5F7]">
                          Cập nhật online qua GitHub Releases
                        </p>
                        <p className="text-[11px] text-[#6E6E73] dark:text-[#A1A1A6]">
                          {isElectron
                            ? `Phiên bản đang cài: v${updateStatus?.currentVersion ?? '1.0.0'}`
                            : 'Đã cấu hình tự kiểm tra bản mới trên kho ahinguyen044-dev/kinh-th-nh'}
                        </p>
                      </div>

                      {isElectron && (
                        <button
                          type="button"
                          disabled={
                            updateStatus?.state === 'checking' ||
                            updateStatus?.state === 'downloading'
                          }
                          onClick={() => void handleCheckUpdates()}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-[11px] font-semibold rounded-[8px] bg-white dark:bg-[#3A3A3C] border border-black/[0.1] dark:border-white/[0.14] text-[#1D1D1F] dark:text-[#F5F5F7] hover:bg-black/[0.03] dark:hover:bg-[#48484A] disabled:opacity-50 cursor-pointer whitespace-nowrap"
                        >
                          <RefreshCw
                            className={`w-3.5 h-3.5 ${
                              updateStatus?.state === 'checking' ? 'animate-spin' : ''
                            }`}
                            aria-hidden="true"
                          />
                          <span>
                            {updateStatus?.state === 'checking'
                              ? 'Đang kiểm tra...'
                              : 'Kiểm tra'}
                          </span>
                        </button>
                      )}
                    </div>

                    {updateStatus?.state === 'available' && (
                      <div className="flex flex-wrap items-center justify-between gap-2 rounded-[9px] bg-emerald-500/12 border border-emerald-500/30 px-3 py-2 text-xs">
                        <span className="font-medium text-emerald-800 dark:text-emerald-300">
                          Đã có bản mới v{updateStatus.version}!
                        </span>
                        <button
                          type="button"
                          onClick={() => void handleDownloadUpdate()}
                          className="px-2.5 py-1 rounded-[7px] bg-emerald-600 hover:bg-emerald-500 text-white font-semibold cursor-pointer"
                        >
                          Tải bản cập nhật
                        </button>
                      </div>
                    )}

                    {updateStatus?.state === 'downloading' && (
                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between text-[11px] text-[#6E6E73] dark:text-[#A1A1A6]">
                          <span>Đang tải bản cập nhật...</span>
                          <span className="font-mono tabular-nums">
                            {updateStatus.percent ?? 0}%
                          </span>
                        </div>
                        <div className="h-2 rounded-full bg-black/[0.08] dark:bg-white/[0.12] overflow-hidden">
                          <div
                            className="h-full bg-[#007AFF] dark:bg-[#0A84FF] transition-all duration-200"
                            style={{ width: `${updateStatus.percent ?? 0}%` }}
                          />
                        </div>
                      </div>
                    )}

                    {updateStatus?.state === 'downloaded' && (
                      <div className="flex flex-wrap items-center justify-between gap-2 rounded-[9px] bg-[#007AFF]/12 border border-[#007AFF]/30 px-3 py-2 text-xs">
                        <span className="font-medium text-[#0055B3] dark:text-[#64B5FF]">
                          Đã tải xong v{updateStatus.version}. Sẵn sàng cập nhật!
                        </span>
                        <button
                          type="button"
                          onClick={handleInstallUpdate}
                          className="px-2.5 py-1 rounded-[7px] bg-[#007AFF] hover:bg-[#0066D6] text-white font-semibold cursor-pointer"
                        >
                          Khởi động lại & cập nhật
                        </button>
                      </div>
                    )}

                    {updateStatus?.state === 'not-available' && (
                      <p className="text-[11px] font-medium text-emerald-700 dark:text-emerald-400">
                        Bạn đang dùng phiên bản mới nhất.
                      </p>
                    )}

                    {updateStatus?.state === 'error' && updateStatus.error && (
                      <p role="alert" className="text-[11px] text-[#FF3B30] dark:text-[#FF453A]">
                        {updateStatus.error}
                      </p>
                    )}

                    {!isElectron && (
                      <p className="text-[11px] text-[#6E6E73] dark:text-[#A1A1A6] leading-relaxed">
                        Khi đồng bộ lên GitHub, vào mục <strong>Actions → Build &amp; Release Windows EXE → Run workflow</strong> (hoặc đẩy tag <code className="font-mono">v1.0.1</code>) để tự đóng gói &amp; phát hành bản mới. Bản <code className="font-mono">.exe</code> đã cài sẽ tự báo có cập nhật online.
                      </p>
                    )}
                  </div>

                  <ol className="space-y-1.5 list-decimal list-inside text-xs sm:text-sm">
                    <li>
                      Xuất / tải mã nguồn dự án về máy Windows (đã cài <strong>Node.js LTS</strong>).
                    </li>
                    <li>
                      Mở <strong>Terminal / PowerShell</strong> tại thư mục dự án và chạy 4 lệnh sau:
                    </li>
                  </ol>

                  <div className="relative rounded-[12px] bg-[#1C1C1E] border border-white/[0.12] p-3.5 text-xs font-mono text-[#F5F5F7] overflow-x-auto">
                    <pre className="whitespace-pre leading-relaxed pr-16">
                      {ELECTRON_COMMANDS}
                    </pre>
                    <button
                      type="button"
                      onClick={() => void handleCopy()}
                      className="absolute top-2.5 right-2.5 inline-flex items-center gap-1 px-2 py-1 rounded-md bg-white/10 hover:bg-white/20 text-[11px] font-sans text-[#F5F5F7] cursor-pointer"
                    >
                      {copied ? (
                        <>
                          <Check className="w-3 h-3 text-emerald-400" aria-hidden="true" />
                          <span>Đã chép</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-3 h-3" aria-hidden="true" />
                          <span>Sao chép</span>
                        </>
                      )}
                    </button>
                  </div>

                  <p className="text-xs text-[#6E6E73] dark:text-[#A1A1A6] leading-relaxed">
                    Xong bước cuối, mở thư mục <code className="font-mono font-semibold text-[#1D1D1F] dark:text-[#F5F5F7]">release/</code> để lấy bộ cài đặt <strong>Setup .exe</strong> và bản chạy ngay <strong>Portable .exe</strong>. Xem chi tiết thêm trong tệp <code className="font-mono">HUONG_DAN_TAO_EXE.md</code>.
                  </p>
                </div>
              ) : (
                <div className="space-y-4">
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-center">
                    {[
                      { label: 'Bài giảng', value: backupStats.sermonsCount },
                      { label: 'Thánh ca', value: backupStats.hymnsCount },
                      { label: 'Danh sách', value: backupStats.queueCount },
                      { label: 'Ảnh URL', value: backupStats.externalUrlsCount },
                    ].map((stat) => (
                      <div
                        key={stat.label}
                        className="rounded-xl border border-black/[0.06] dark:border-white/[0.08] bg-[#F5F5F7] dark:bg-[#1C1C1E] px-2 py-2.5"
                      >
                        <p className="font-mono text-base font-semibold tabular-nums text-[#1D1D1F] dark:text-[#F5F5F7]">
                          {stat.value}
                        </p>
                        <p className="text-[11px] text-[#6E6E73] dark:text-[#A1A1A6]">
                          {stat.label}
                        </p>
                      </div>
                    ))}
                  </div>

                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="application/json,.json"
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      e.target.value = '';
                      if (file) void handleRestoreFile(file);
                    }}
                    className="hidden"
                  />

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <button
                      type="button"
                      onClick={onExportBackup}
                      className="inline-flex items-center justify-center gap-2 py-2.5 px-3 text-xs font-semibold rounded-[10px] bg-[#007AFF] text-white hover:bg-[#0066D6] dark:bg-[#0A84FF] dark:hover:bg-[#409CFF] transition-colors cursor-pointer"
                    >
                      <Download className="w-4 h-4" aria-hidden="true" />
                      <span>Tải file sao lưu (.json)</span>
                    </button>
                    <button
                      type="button"
                      disabled={restoreBusy}
                      onClick={() => fileInputRef.current?.click()}
                      className="inline-flex items-center justify-center gap-2 py-2.5 px-3 text-xs font-medium rounded-[10px] border border-black/[0.1] dark:border-white/[0.14] bg-white dark:bg-[#3A3A3C] text-[#1D1D1F] dark:text-[#F5F5F7] hover:bg-black/[0.03] dark:hover:bg-[#48484A] disabled:opacity-50 transition-colors cursor-pointer"
                    >
                      <Upload className="w-4 h-4" aria-hidden="true" />
                      <span>{restoreBusy ? 'Đang khôi phục...' : 'Khôi phục từ file (.json)'}</span>
                    </button>
                  </div>

                  {restoreError && (
                    <p role="alert" className="text-xs text-[#FF3B30] dark:text-[#FF453A]">
                      {restoreError}
                    </p>
                  )}

                  <p className="text-xs text-[#6E6E73] dark:text-[#A1A1A6] leading-relaxed border-t border-black/[0.06] dark:border-white/[0.08] pt-3">
                    File sao lưu bao gồm bài giảng, toàn bộ Thánh ca, danh sách chiếu, cài đặt màn chiếu và các hình nền từ đường dẫn <code className="font-mono">https://</code>. Các ảnh tải trực tiếp từ máy tính được lưu riêng trong bộ nhớ cục bộ của trình duyệt (IndexedDB) nên không nằm trong file <code className="font-mono">.json</code>.
                  </p>
                </div>
              )}

              <button
                type="button"
                onClick={() => setShowGuide(false)}
                className="w-full py-2.5 text-sm font-semibold rounded-[10px] bg-[#007AFF] text-white hover:bg-[#0066D6] dark:bg-[#0A84FF] dark:hover:bg-[#409CFF] transition-colors cursor-pointer"
              >
                Đã hiểu
              </button>
            </div>
          </div>,
          document.body
        )}

      {showUpdateBanner && updateStatus && (
        <DesktopUpdateBanner
          status={updateStatus}
          onDownload={() => void handleDownloadUpdate()}
          onInstall={handleInstallUpdate}
          onOpenDetails={() => {
            setTab('electron');
            setShowGuide(true);
          }}
          onDismiss={() => setDismissedBannerKey(bannerKey)}
        />
      )}
    </>
  );
}

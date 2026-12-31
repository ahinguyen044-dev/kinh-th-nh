import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Check,
  Copy,
  DatabaseBackup,
  Download,
  Monitor,
  Package,
  Upload,
  X,
} from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

const ELECTRON_COMMANDS = `npm install
npm install -D electron electron-builder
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
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!showGuide) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setShowGuide(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [showGuide]);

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
    if (isInstallable && !isInstalled) {
      await install();
    } else {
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
        className="inline-flex items-center gap-1.5 px-2.5 md:px-3 py-1.5 md:py-[7px] text-xs font-medium rounded-[9px] border border-black/[0.09] dark:border-white/[0.12] bg-white/80 dark:bg-white/[0.07] text-[#1D1D1F] dark:text-[#F5F5F7] hover:bg-white dark:hover:bg-white/[0.12] shadow-[0_1px_1px_rgba(0,0,0,0.03)] transition-all whitespace-nowrap shrink-0 cursor-pointer"
      >
        <Download className="w-3.5 h-3.5 text-[#007AFF] dark:text-[#0A84FF]" aria-hidden="true" />
        <span className="hidden sm:inline">Cài app / .exe</span>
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
    </>
  );
}

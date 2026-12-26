import { Presentation } from 'lucide-react';
import type { NavTab } from '../types/bible';
import { PWAInstallButton, type BackupStats } from './PWAInstallButton';

interface TopBarProps {
  activeTab: NavTab;
  onSelectTab: (tab: NavTab) => void;
  onProjectNow: () => void;
  backupStats: BackupStats;
  onExportBackup: () => void;
  onImportBackup: (file: File) => Promise<void>;
}

const NAV_ITEMS: Array<{ id: NavTab; label: string; mobileLabel: string }> = [
  { id: 'sermons', label: 'Bài giảng', mobileLabel: 'Bài giảng' },
  { id: 'bible', label: 'Tra Kinh Thánh', mobileLabel: 'Kinh Thánh' },
  { id: 'hymns', label: 'Thánh ca', mobileLabel: 'Thánh ca' },
  { id: 'queue', label: 'Danh sách chiếu', mobileLabel: 'Danh sách' },
  { id: 'theme', label: 'Giao diện chiếu', mobileLabel: 'Giao diện' },
];

export function TopBar({
  activeTab,
  onSelectTab,
  onProjectNow,
  backupStats,
  onExportBackup,
  onImportBackup,
}: TopBarProps) {
  return (
    <header className="sticky top-0 z-30 border-b border-[#E5E2D9] dark:border-[#1E2430] bg-[#F7F6F2]/95 dark:bg-[#0D1016]/95 backdrop-blur-md">
      <div className="max-w-[1440px] mx-auto px-4 md:px-8 h-14 md:h-16 flex items-center justify-between gap-4 md:gap-8">
        {/* Zone 1: Single-line wordmark */}
        <button
          type="button"
          onClick={() => onSelectTab('sermons')}
          className="font-serif text-lg md:text-xl font-semibold tracking-tight text-[#1C1D20] dark:text-[#F4F1EA] whitespace-nowrap shrink-0 cursor-pointer"
        >
          Lời Hằng Sống
        </button>

        {/* Zone 2: Clean single-line text navigation (desktop) */}
        <nav
          aria-label="Điều hướng chính"
          className="hidden md:flex items-center gap-7"
        >
          {NAV_ITEMS.map((item) => {
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectTab(item.id)}
                aria-current={active ? 'page' : undefined}
                className={`relative py-2 text-sm font-medium whitespace-nowrap shrink-0 transition-colors duration-150 cursor-pointer ${
                  active
                    ? 'text-[#1C1D20] dark:text-[#F4F1EA]'
                    : 'text-[#62666D] dark:text-[#98A0AE] hover:text-[#1C1D20] dark:hover:text-[#F4F1EA]'
                }`}
              >
                {item.label}
                {active && (
                  <span
                    aria-hidden="true"
                    className="absolute inset-x-0 -bottom-[17px] h-[2px] bg-[#9A7422] dark:bg-[#D4AE58]"
                  />
                )}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: Install + primary action */}
        <div className="flex items-center gap-2 shrink-0">
          <PWAInstallButton
            backupStats={backupStats}
            onExportBackup={onExportBackup}
            onImportBackup={onImportBackup}
          />
          <button
            type="button"
            onClick={onProjectNow}
            className="inline-flex items-center gap-2 px-3.5 md:px-4 py-1.5 md:py-2 text-xs md:text-sm font-medium rounded-lg bg-[#1C1D20] text-[#F7F6F2] hover:bg-[#31333A] dark:bg-[#D4AE58] dark:text-[#0D1016] dark:hover:bg-[#E0BE70] transition-colors duration-150 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Presentation className="w-4 h-4" aria-hidden="true" />
            <span>Chiếu ngay</span>
          </button>
        </div>
      </div>

      {/* Compact mobile navigation row fitting all 4 tabs cleanly inside 390px */}
      <nav
        aria-label="Điều hướng di động"
        className="md:hidden border-t border-[#E5E2D9] dark:border-[#1E2430]"
      >
        <div className="flex items-center justify-between px-4 h-10">
          {NAV_ITEMS.map((item) => {
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectTab(item.id)}
                aria-current={active ? 'page' : undefined}
                className={`relative h-full px-1 text-xs font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  active
                    ? 'text-[#9A7422] dark:text-[#D4AE58]'
                    : 'text-[#62666D] dark:text-[#98A0AE]'
                }`}
              >
                {item.mobileLabel}
                {active && (
                  <span
                    aria-hidden="true"
                    className="absolute inset-x-0 bottom-0 h-[2px] bg-[#9A7422] dark:bg-[#D4AE58]"
                  />
                )}
              </button>
            );
          })}
        </div>
      </nav>
    </header>
  );
}

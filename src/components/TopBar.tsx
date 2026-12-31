import { useCallback, useEffect, useRef } from 'react';
import {
  BookMarked,
  BookOpen,
  FolderOpen,
  ListVideo,
  Music,
  Presentation,
  SlidersHorizontal,
} from 'lucide-react';
import type { NavTab, WorkspaceTheme } from '../types/bible';
import { computeDockLift, computeDockScale } from '../utils/themes';
import { DualScreenTrigger } from './DualScreenBar';
import { PWAInstallButton, type BackupStats } from './PWAInstallButton';
import { ThemePicker } from './ThemePicker';

interface DualScreenTopBarProps {
  isConnected: boolean;
  isElectron: boolean;
  hasSecondaryDisplay: boolean;
  directExtendReady?: boolean;
  onOpenElectron: () => void;
  onWebLinkClick: (skipWebOpen: boolean) => void;
}

interface TopBarProps {
  activeTab: NavTab;
  brandTitle?: string;
  workspaceTheme: WorkspaceTheme;
  onSelectTheme: (theme: WorkspaceTheme) => void;
  onSelectTab: (tab: NavTab) => void;
  onProjectNow: () => void;
  backupStats: BackupStats;
  onExportBackup: () => void;
  onImportBackup: (file: File) => Promise<void>;
  dualScreen: DualScreenTopBarProps;
}

const NAV_ITEMS: Array<{
  id: NavTab;
  label: string;
  mobileLabel: string;
  Icon: typeof FolderOpen;
}> = [
  { id: 'folders', label: 'Thư mục', mobileLabel: 'Thư mục', Icon: FolderOpen },
  { id: 'sermons', label: 'Bài giảng', mobileLabel: 'Bài giảng', Icon: BookMarked },
  { id: 'bible', label: 'Kinh Thánh', mobileLabel: 'Kinh Thánh', Icon: BookOpen },
  { id: 'hymns', label: 'Thánh ca', mobileLabel: 'Thánh ca', Icon: Music },
  { id: 'queue', label: 'Danh sách', mobileLabel: 'Danh sách', Icon: ListVideo },
  { id: 'theme', label: 'Giao diện chiếu', mobileLabel: 'Giao diện', Icon: SlidersHorizontal },
];

export function TopBar({
  activeTab,
  brandTitle = 'Lời Hằng Sống',
  workspaceTheme,
  onSelectTheme,
  onSelectTab,
  onProjectNow,
  backupStats,
  onExportBackup,
  onImportBackup,
  dualScreen,
}: TopBarProps) {
  const navTabRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const rafRef = useRef<number | null>(null);
  const reducedMotionRef = useRef(false);

  useEffect(() => {
    const mq = window.matchMedia?.('(prefers-reduced-motion: reduce)');
    if (!mq) return;
    reducedMotionRef.current = mq.matches;
    const onChange = (e: MediaQueryListEvent) => {
      reducedMotionRef.current = e.matches;
    };
    mq.addEventListener?.('change', onChange);
    return () => {
      mq.removeEventListener?.('change', onChange);
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
    };
  }, []);

  const resetDock = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    for (const btn of navTabRefs.current) {
      if (!btn) continue;
      btn.style.transform = '';
      btn.style.zIndex = '';
      btn.style.boxShadow = '';
      btn.style.backgroundColor = '';
    }
  }, []);

  const handleDockMouseMove = useCallback((event: React.MouseEvent<HTMLElement>) => {
    if (reducedMotionRef.current) return;
    const pointerX = event.clientX;
    if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
    rafRef.current = requestAnimationFrame(() => {
      const buttons = navTabRefs.current.filter((b): b is HTMLButtonElement => Boolean(b));
      const metrics = buttons.map((btn) => {
        const rect = btn.getBoundingClientRect();
        const centerX = rect.left + rect.width / 2;
        const delta = pointerX - centerX;
        const scale = computeDockScale(delta, {
          maxScale: 1.18,
          radiusPx: 140,
        });
        const lift = computeDockLift(scale, { maxScale: 1.18, maxLiftPx: 3 });
        return { btn, delta, scale, lift, extraHalfW: ((scale - 1) * rect.width) / 2 };
      });

      metrics.forEach((m, idx) => {
        if (m.scale <= 1.005) {
          m.btn.style.transform = '';
          m.btn.style.zIndex = '';
          m.btn.style.boxShadow = '';
          m.btn.style.backgroundColor = '';
          return;
        }
        // Subtle macOS Dock repulsion so zoomed tabs breathe without overlapping neighbors
        let shiftX = 0;
        metrics.forEach((other, j) => {
          if (j === idx || other.scale <= 1.005) return;
          if (j < idx) shiftX += other.extraHalfW * 0.9;
          else shiftX -= other.extraHalfW * 0.9;
        });
        // Keep the hovered center tab anchored beneath the pointer
        shiftX = Math.max(-10, Math.min(10, shiftX));

        m.btn.style.transform = `translate3d(${shiftX.toFixed(2)}px, ${-m.lift.toFixed(2)}px, 0) scale(${m.scale.toFixed(4)})`;
        m.btn.style.zIndex = m.scale > 1.11 ? '20' : m.scale > 1.05 ? '10' : '5';
        const isActive = m.btn.getAttribute('aria-current') === 'page';
        if (!isActive && m.scale > 1.08) {
          m.btn.style.backgroundColor = 'var(--app-seg-thumb)';
        } else {
          m.btn.style.backgroundColor = '';
        }
        if (isActive || m.scale > 1.08) {
          m.btn.style.boxShadow =
            '0 8px 20px rgba(0, 0, 0, 0.16), inset 0 1px 0 rgba(255, 255, 255, 0.40)';
        } else {
          m.btn.style.boxShadow = '';
        }
      });
      rafRef.current = null;
    });
  }, []);

  return (
    <header className="sticky top-0 z-30 border-b app-topbar backdrop-blur-2xl backdrop-saturate-150 overflow-visible">
      <div className="w-full px-3 sm:px-4 lg:px-5 xl:px-6 h-13 md:h-[58px] flex items-center justify-between gap-2.5 md:gap-4">
        {/* Zone 1: Crisp titlebar wordmark */}
        <button
          type="button"
          onClick={() => onSelectTab('folders')}
          className="text-[16px] md:text-[17.5px] font-bold tracking-[-0.025em] text-[var(--app-text)] whitespace-nowrap shrink-0 cursor-pointer hover:opacity-80 transition-opacity"
        >
          {brandTitle}
        </button>

        {/* Zone 2: macOS Dock magnification navigation bar */}
        <nav
          aria-label="Điều hướng chính"
          onMouseMove={handleDockMouseMove}
          onMouseLeave={resetDock}
          className="hidden md:flex items-center gap-1.5 p-1 rounded-[12px] app-seg-track overflow-visible"
        >
          {NAV_ITEMS.map(({ id, label, Icon }, idx) => {
            const active = activeTab === id;
            return (
              <button
                key={id}
                ref={(el) => {
                  navTabRefs.current[idx] = el;
                }}
                type="button"
                onClick={() => onSelectTab(id)}
                aria-current={active ? 'page' : undefined}
                className={`dock-tab relative inline-flex items-center gap-1.5 px-2.5 lg:px-3.5 py-1.5 text-[12.5px] font-medium rounded-[9px] whitespace-nowrap shrink-0 cursor-pointer ${
                  active
                    ? 'app-seg-thumb font-semibold'
                    : 'text-[var(--app-muted)] hover:text-[var(--app-text)] hover:bg-[var(--app-hover)]'
                }`}
              >
                <Icon
                  className={`w-3.5 h-3.5 shrink-0 ${active ? 'app-accent-text' : 'opacity-75'}`}
                  aria-hidden="true"
                />
                <span>{label}</span>
              </button>
            );
          })}
        </nav>

        {/* Zone 3: Utility cluster + Primary CTA */}
        <div className="flex items-center gap-1.5 md:gap-2 shrink-0">
          <ThemePicker value={workspaceTheme} onChange={onSelectTheme} variant="popover" />
          <DualScreenTrigger {...dualScreen} />
          <PWAInstallButton
            backupStats={backupStats}
            onExportBackup={onExportBackup}
            onImportBackup={onImportBackup}
          />
          <button
            type="button"
            onClick={onProjectNow}
            className="inline-flex items-center gap-1.5 px-3.5 md:px-4 py-1.5 md:py-[7px] text-xs md:text-[13px] font-semibold rounded-[10px] app-accent-btn shadow-[0_1px_2px_rgba(0,0,0,0.18)] active:scale-[0.98] transition-all duration-150 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Presentation className="w-4 h-4" aria-hidden="true" />
            <span>Chiếu ngay</span>
          </button>
        </div>
      </div>

      {/* Compact mobile segmented navigation row */}
      <nav
        aria-label="Điều hướng di động"
        className="md:hidden border-t border-[var(--app-border)] px-3 py-1.5"
      >
        <div className="flex items-center justify-between gap-0.5 p-0.5 rounded-[10px] app-seg-track">
          {NAV_ITEMS.map((item) => {
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectTab(item.id)}
                aria-current={active ? 'page' : undefined}
                className={`flex-1 py-1.5 px-1 text-[11px] font-medium rounded-[7px] whitespace-nowrap shrink-0 transition-all cursor-pointer ${
                  active
                    ? 'app-seg-thumb font-semibold'
                    : 'text-[var(--app-muted)]'
                }`}
              >
                {item.mobileLabel}
              </button>
            );
          })}
        </div>
      </nav>
    </header>
  );
}

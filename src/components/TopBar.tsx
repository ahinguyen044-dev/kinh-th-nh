import { useCallback, useEffect, useRef } from 'react';
import {
  BookMarked,
  BookOpen,
  Film,
  FolderOpen,
  ListVideo,
  Music,
  Presentation,
  Puzzle,
  SlidersHorizontal,
} from 'lucide-react';
import type { NavTab, WorkspaceTheme } from '../types/bible';
import { isSundayWorshipText } from '../utils/idleScreen';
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
  { id: 'videos', label: 'Video', mobileLabel: 'Video', Icon: Film },
  { id: 'quiz', label: 'Đố vui', mobileLabel: 'Đố vui', Icon: Puzzle },
  { id: 'queue', label: 'Danh sách', mobileLabel: 'Danh sách', Icon: ListVideo },
  { id: 'theme', label: 'Giao diện', mobileLabel: 'Giao diện', Icon: SlidersHorizontal },
];

const DOCK_MAX_SCALE = 1.28;
const DOCK_RADIUS_PX = 135;
const DOCK_MAX_LIFT_PX = 3;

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
  const navRef = useRef<HTMLElement | null>(null);
  const lensRef = useRef<HTMLDivElement | null>(null);
  const navTabRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const rafRef = useRef<number | null>(null);
  const reducedMotionRef = useRef(false);

  const isWorshipBrand = isSundayWorshipText(brandTitle);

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
    if (lensRef.current) {
      lensRef.current.style.opacity = '0';
      lensRef.current.style.transform = 'translate3d(0, 0, 0) scale(0.92)';
    }
    for (const btn of navTabRefs.current) {
      if (!btn) continue;
      btn.style.transform = '';
      btn.style.zIndex = '';
      btn.style.boxShadow = '';
      btn.style.backgroundColor = '';
      btn.style.borderColor = '';
      btn.removeAttribute('data-dock-hot');
    }
  }, []);

  const handleDockMouseMove = useCallback((event: React.MouseEvent<HTMLElement>) => {
    if (reducedMotionRef.current) return;
    const pointerX = event.clientX;
    if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
    rafRef.current = requestAnimationFrame(() => {
      const navEl = navRef.current;
      const buttons = navTabRefs.current.filter((b): b is HTMLButtonElement => Boolean(b));
      const metrics = buttons.map((btn) => {
        const rect = btn.getBoundingClientRect();
        const centerX = rect.left + rect.width / 2;
        const delta = pointerX - centerX;
        const scale = computeDockScale(delta, {
          maxScale: DOCK_MAX_SCALE,
          radiusPx: DOCK_RADIUS_PX,
        });
        const lift = computeDockLift(scale, {
          maxScale: DOCK_MAX_SCALE,
          maxLiftPx: DOCK_MAX_LIFT_PX,
        });
        return { btn, rect, delta, scale, lift, extraHalfW: ((scale - 1) * rect.width) / 2 };
      });

      // Compute overlap-free cumulative horizontal shifts so enlarging tabs part neighbors smoothly
      const rawShifts = new Array<number>(metrics.length).fill(0);
      for (let i = 1; i < metrics.length; i++) {
        const prev = metrics[i - 1];
        const curr = metrics[i];
        rawShifts[i] = rawShifts[i - 1] + (prev.extraHalfW + curr.extraHalfW) * 0.92;
      }
      const totalExpansion = rawShifts[rawShifts.length - 1] ?? 0;
      const anchorOffset = totalExpansion / 2;

      metrics.forEach((m, idx) => {
        const shiftX = rawShifts[idx] - anchorOffset;
        if (m.scale <= 1.005 && Math.abs(shiftX) < 0.25) {
          m.btn.style.transform = '';
          m.btn.style.zIndex = '';
          m.btn.style.boxShadow = '';
          m.btn.style.backgroundColor = '';
          m.btn.style.borderColor = '';
          m.btn.removeAttribute('data-dock-hot');
          return;
        }

        m.btn.style.transform = `translate3d(${shiftX.toFixed(2)}px, ${-m.lift.toFixed(2)}px, 0) scale(${m.scale.toFixed(4)})`;
        m.btn.style.zIndex = m.scale > 1.2 ? '35' : m.scale > 1.08 ? '20' : '10';
        const isActive = m.btn.getAttribute('aria-current') === 'page';
        const isHot = m.scale > 1.08;

        if (isHot) {
          m.btn.setAttribute('data-dock-hot', 'true');
          if (!isActive) {
            m.btn.style.backgroundColor = 'var(--app-seg-thumb)';
          }
          m.btn.style.boxShadow =
            '0 12px 26px rgba(0, 102, 214, 0.22), 0 4px 10px rgba(0, 0, 0, 0.12), inset 0 1.5px 0 rgba(255, 255, 255, 0.72)';
        } else {
          m.btn.removeAttribute('data-dock-hot');
          if (!isActive) {
            m.btn.style.backgroundColor = '';
          }
          m.btn.style.boxShadow = '';
        }
      });

      // Slide the floating liquid glass lens droplet behind the shifted peak hovered tab
      let peakIdx = 0;
      for (let i = 1; i < metrics.length; i++) {
        if (metrics[i].scale > metrics[peakIdx].scale) peakIdx = i;
      }
      const peak = metrics[peakIdx];
      if (lensRef.current && navEl && peak && peak.scale > 1.04) {
        const navRect = navEl.getBoundingClientRect();
        const peakShift = rawShifts[peakIdx] - anchorOffset;
        const peakCenter = peak.rect.left - navRect.left + peak.rect.width / 2 + peakShift;
        const lensWidth = Math.max(peak.rect.width * peak.scale + 10, 78);
        const lensX = peakCenter - lensWidth / 2;
        lensRef.current.style.opacity = '1';
        lensRef.current.style.width = `${lensWidth.toFixed(1)}px`;
        lensRef.current.style.transform = `translate3d(${lensX.toFixed(1)}px, ${(-peak.lift * 0.6).toFixed(1)}px, 0) scale(1.04)`;
      }
      rafRef.current = null;
    });
  }, []);

  return (
    <header className="sticky top-0 z-30 border-b app-topbar backdrop-blur-2xl backdrop-saturate-150 overflow-visible">
      <div className="w-full px-3 lg:px-4 h-13 md:h-[62px] flex items-center justify-between gap-2 lg:gap-3">
        {/* Zone 1: Crisp titlebar wordmark (special worship calligraphy when Sunday worship title is active) */}
        <button
          type="button"
          onClick={() => onSelectTab('folders')}
          className={`brand-wordmark whitespace-nowrap min-w-0 truncate max-w-[165px] sm:max-w-none shrink sm:shrink-0 cursor-pointer hover:opacity-95 ${
            isWorshipBrand
              ? 'font-worship-script text-[17px] sm:text-[19px] lg:text-[20px] xl:text-[21px] font-bold tracking-[0.005em] text-[#8A5608] dark:text-[#F5DC93] worship-title-glow-light dark:worship-title-glow-dark leading-none'
              : 'text-[15px] sm:text-[16px] md:text-[17px] font-bold tracking-[-0.025em] text-[var(--app-text)]'
          }`}
        >
          {brandTitle}
        </button>

        {/* Zone 2: Elevated Liquid Glass Dock magnification bar */}
        <nav
          ref={navRef}
          aria-label="Điều hướng chính"
          onMouseMove={handleDockMouseMove}
          onMouseLeave={resetDock}
          className="hidden md:flex items-center gap-0.5 lg:gap-1 px-1 py-1 rounded-[14px] app-seg-track liquid-dock-track overflow-visible"
        >
          <div ref={lensRef} aria-hidden="true" className="liquid-dock-lens" />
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
                className={`dock-tab inline-flex items-center gap-1 px-1.5 lg:px-2 xl:px-2.5 py-1.5 text-[11.5px] lg:text-[12px] font-medium rounded-[10px] whitespace-nowrap shrink-0 cursor-pointer ${
                  active
                    ? 'app-seg-thumb font-semibold'
                    : 'text-[var(--app-muted)] hover:text-[var(--app-text)]'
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
        <div className="flex items-center gap-1.5 shrink-0">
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
            aria-label="Chiếu ngay"
            className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 text-xs lg:text-[12.5px] font-semibold rounded-[10px] app-accent-btn shadow-[0_1px_2px_rgba(0,0,0,0.18)] active:scale-[0.98] transition-all duration-150 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Presentation className="w-3.5 h-3.5 lg:w-4 lg:h-4" aria-hidden="true" />
            <span className="hidden sm:inline">Chiếu ngay</span>
          </button>
        </div>
      </div>

      {/* Compact mobile segmented navigation row */}
      <nav
        aria-label="Điều hướng di động"
        className="md:hidden border-t border-[var(--app-border)] px-2 py-1.5"
      >
        <div className="flex items-center gap-0.5 p-0.5 rounded-[10px] app-seg-track overflow-x-auto">
          {NAV_ITEMS.map((item) => {
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectTab(item.id)}
                aria-current={active ? 'page' : undefined}
                className={`flex-1 min-w-fit py-1.5 px-2 text-[10.5px] font-medium rounded-[7px] whitespace-nowrap shrink-0 transition-all cursor-pointer ${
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

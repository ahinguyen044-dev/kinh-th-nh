import { useEffect, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Eye,
  EyeOff,
  MonitorPlay,
  MonitorUp,
  Moon,
  RotateCcw,
  SquarePen,
  Sun,
  X,
} from 'lucide-react';
import type { ProjectionSettings } from '../types/bible';
import type { ProjectorBibleVerse, ProjectorState } from '../types/projector';
import {
  buildProjectorUrl,
  getProjectorSummaryLabel,
  PROJECTOR_WINDOW_NAME,
} from '../utils/projectorSync';
import { LiveBibleEditorPopover } from './LiveBibleEditorPopover';
import { ZoomControl } from './ZoomControl';

interface DualScreenTriggerProps {
  isConnected: boolean;
  isElectron: boolean;
  hasSecondaryDisplay: boolean;
  directExtendReady?: boolean;
  onOpenElectron: () => void;
  onWebLinkClick: (skipWebOpen: boolean) => void;
}

export function DualScreenTrigger({
  isConnected,
  isElectron,
  hasSecondaryDisplay,
  directExtendReady = false,
  onOpenElectron,
  onWebLinkClick,
}: DualScreenTriggerProps) {
  const label = isConnected ? 'Màn 2 đang mở' : 'Mở màn 2';
  const title = isElectron
    ? hasSecondaryDisplay
      ? 'Đã thấy màn hình 2 (Extend) — bấm Chiếu sẽ tự động mở toàn màn hình trên màn 2'
      : 'Mở cửa sổ màn chiếu rời độc lập'
    : directExtendReady
      ? 'Đã nhận màn hình 2 (Extend) — bấm sẽ mở thẳng sang màn 2'
      : hasSecondaryDisplay
        ? 'Đã thấy màn hình phụ — bấm Chiếu sẽ tự động mở sang màn 2'
        : 'Mở màn chiếu 2 (cấp quyền Extend trong Giao diện chiếu để tự đặt sang màn phụ)';

  const baseClass = `inline-flex items-center gap-1.5 px-2.5 md:px-3 py-1.5 md:py-[7px] text-xs font-medium rounded-[9px] border transition-all whitespace-nowrap shrink-0 cursor-pointer ${
    isConnected
      ? 'border-[#007AFF]/40 bg-[#007AFF]/[0.11] text-[#0066D6] dark:border-[#0A84FF]/45 dark:bg-[#0A84FF]/[0.20] dark:text-[#64D2FF]'
      : 'border-black/[0.09] dark:border-white/[0.12] bg-white/80 dark:bg-white/[0.07] text-[#1D1D1F] dark:text-[#F5F5F7] hover:bg-white dark:hover:bg-white/[0.12] shadow-[0_1px_1px_rgba(0,0,0,0.03)]'
  }`;

  if (isElectron) {
    return (
      <button type="button" onClick={onOpenElectron} title={title} className={baseClass}>
        <MonitorPlay className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
        <span className="hidden sm:inline">{label}</span>
      </button>
    );
  }

  return (
    <a
      href={buildProjectorUrl()}
      target={PROJECTOR_WINDOW_NAME}
      rel="opener"
      onClick={(e) => {
        if (directExtendReady) {
          e.preventDefault();
          onWebLinkClick(false);
        } else {
          onWebLinkClick(true);
        }
      }}
      title={title}
      className={baseClass}
    >
      <MonitorPlay className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
      <span className="hidden sm:inline">{label}</span>
    </a>
  );
}

interface DualScreenBarProps {
  state: ProjectorState;
  totalSteps: number;
  canMoveToSecondary?: boolean;
  onMoveToSecondary?: () => void;
  onStep: (direction: -1 | 1) => void;
  onToggleHideText: () => void;
  onToggleBlackout: () => void;
  onToggleWhiteout: () => void;
  onClear: () => void;
  onZoomChange: (nextScale: number) => void;
  onUpdateSettings?: (patch: Partial<ProjectionSettings>) => void;
  onUpdateBiblePayload?: (patch: {
    titleOverride?: string;
    verses?: ProjectorBibleVerse[];
  }) => void;
  onResetBibleText?: () => void;
  onClose: () => void;
}

export function DualScreenBar({
  state,
  totalSteps,
  canMoveToSecondary = false,
  onMoveToSecondary,
  onStep,
  onToggleHideText,
  onToggleBlackout,
  onToggleWhiteout,
  onClear,
  onZoomChange,
  onUpdateSettings,
  onUpdateBiblePayload,
  onResetBibleText,
  onClose,
}: DualScreenBarProps) {
  const [editorOpen, setEditorOpen] = useState(false);

  // Close editor automatically if Screen 2 switches away from a Bible passage
  useEffect(() => {
    if (state.payload.kind !== 'bible') {
      setEditorOpen(false);
    }
  }, [state.payload.kind]);

  const summary = getProjectorSummaryLabel(state);
  const currentStep =
    state.payload.kind === 'idle' ? 0 : state.payload.slideIndex + 1;
  const activeZoom =
    state.payload.kind === 'bible' ? state.settings.fontScale : state.deckZoom;
  const canEditBible =
    state.payload.kind === 'bible' &&
    Boolean(onUpdateSettings && onUpdateBiblePayload);

  return (
    <>
      {editorOpen &&
        state.payload.kind === 'bible' &&
        onUpdateSettings &&
        onUpdateBiblePayload && (
          <LiveBibleEditorPopover
            payload={state.payload}
            settings={state.settings}
            translation={state.translation}
            onUpdateSettings={onUpdateSettings}
            onUpdateBiblePayload={onUpdateBiblePayload}
            onResetBibleText={onResetBibleText}
            onClose={() => setEditorOpen(false)}
          />
        )}
    <aside
      aria-label="Thanh điều khiển màn chiếu thứ 2"
      data-testid="dual-screen-bar"
      className="fixed bottom-4 left-1/2 -translate-x-1/2 z-40 w-max max-w-[calc(100vw-2rem)] flex flex-wrap lg:flex-nowrap items-center justify-center gap-1.5 px-3 py-2 rounded-2xl bg-[#1D1D1F]/88 backdrop-blur-2xl backdrop-saturate-150 border border-white/[0.14] text-[#F5F5F7] shadow-[0_16px_40px_rgba(0,0,0,0.28)]"
    >
      {/* Honest active output label */}
      <div className="flex items-center gap-2 pr-2.5 border-r border-white/[0.14] min-w-0 max-w-[240px]">
        <MonitorPlay
          className="w-4 h-4 text-[#0A84FF] shrink-0"
          aria-hidden="true"
        />
        <span className="text-xs font-medium truncate" title={summary}>
          Màn 2 · {summary}
        </span>
      </div>

      {/* Stepper controls */}
      {state.payload.kind !== 'idle' && (
        <div className="flex items-center gap-0.5 pr-1 border-r border-white/15">
          <button
            type="button"
            disabled={currentStep <= 1}
            onClick={() => onStep(-1)}
            aria-label="Trang trước trên màn 2"
            title="Trang trước trên màn 2"
            className="p-1.5 rounded-lg hover:bg-white/12 disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer"
          >
            <ChevronLeft className="w-4 h-4" aria-hidden="true" />
          </button>
          <span className="px-1 font-mono text-xs tabular-nums text-[#D1D1D6] whitespace-nowrap">
            {currentStep} / {totalSteps}
          </span>
          <button
            type="button"
            disabled={currentStep >= totalSteps}
            onClick={() => onStep(1)}
            aria-label="Trang tiếp theo trên màn 2"
            title="Trang tiếp theo trên màn 2"
            className="p-1.5 rounded-lg hover:bg-white/12 disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer"
          >
            <ChevronRight className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>
      )}

      {/* Zoom control synced to Screen 2 */}
      <ZoomControl scale={activeZoom} onChange={onZoomChange} />

      {canEditBible && (
        <button
          type="button"
          onClick={() => setEditorOpen((v) => !v)}
          aria-pressed={editorOpen}
          title="Sửa câu Kinh Thánh, tiêu đề, màu chữ, cỡ chữ và canh lề trên Màn 2"
          className={`inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
            editorOpen
              ? 'bg-[#0A84FF] text-white'
              : 'hover:bg-white/12 text-[#E5E5EA]'
          }`}
        >
          <SquarePen className="w-3.5 h-3.5" aria-hidden="true" />
          <span className="hidden md:inline">Sửa câu</span>
        </button>
      )}

      <span aria-hidden="true" className="w-px h-5 bg-white/15 mx-0.5" />

      {/* Explicit icon + text live screen toggles (no hue-only signaling) */}
      <button
        type="button"
        onClick={onToggleHideText}
        aria-pressed={state.hideText}
        className={`inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
          state.hideText
            ? 'bg-[#0A84FF] text-white'
            : 'hover:bg-white/12 text-[#E5E5EA]'
        }`}
      >
        {state.hideText ? (
          <Eye className="w-3.5 h-3.5" aria-hidden="true" />
        ) : (
          <EyeOff className="w-3.5 h-3.5" aria-hidden="true" />
        )}
        <span className="hidden md:inline">{state.hideText ? 'Hiện chữ' : 'Ẩn chữ'}</span>
      </button>

      <button
        type="button"
        onClick={onToggleBlackout}
        aria-pressed={state.blackout}
        className={`inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
          state.blackout
            ? 'bg-[#0A84FF] text-white'
            : 'hover:bg-white/12 text-[#E5E5EA]'
        }`}
      >
        <Moon className="w-3.5 h-3.5" aria-hidden="true" />
        <span className="hidden md:inline">Đen</span>
      </button>

      <button
        type="button"
        onClick={onToggleWhiteout}
        aria-pressed={state.whiteout}
        className={`inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
          state.whiteout
            ? 'bg-[#0A84FF] text-white'
            : 'hover:bg-white/12 text-[#E5E5EA]'
        }`}
      >
        <Sun className="w-3.5 h-3.5" aria-hidden="true" />
        <span className="hidden md:inline">Trắng</span>
      </button>

      {canMoveToSecondary && onMoveToSecondary && (
        <button
          type="button"
          onClick={onMoveToSecondary}
          title="Chuyển thẳng cửa sổ chiếu sang màn hình 2 (Extend)"
          className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-lg bg-[#0A84FF]/18 hover:bg-[#0A84FF]/32 text-[#64D2FF] hover:text-white whitespace-nowrap cursor-pointer"
        >
          <MonitorUp className="w-3.5 h-3.5" aria-hidden="true" />
          <span className="hidden lg:inline">Sang màn 2</span>
        </button>
      )}

      {state.payload.kind !== 'idle' && (
        <button
          type="button"
          onClick={onClear}
          title="Đưa màn chiếu 2 về màn chờ"
          className="inline-flex items-center gap-1 px-2 py-1.5 text-xs font-medium rounded-lg hover:bg-white/12 text-[#D1D1D6] whitespace-nowrap cursor-pointer"
        >
          <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
          <span className="hidden lg:inline">Màn chờ</span>
        </button>
      )}

      <button
        type="button"
        onClick={onClose}
        aria-label="Ngắt kết nối màn chiếu 2"
        title="Ngắt kết nối màn chiếu 2"
        className="p-1.5 rounded-lg hover:bg-rose-600/80 text-[#94A3B8] hover:text-white cursor-pointer"
      >
        <X className="w-4 h-4" aria-hidden="true" />
      </button>
    </aside>
    </>
  );
}

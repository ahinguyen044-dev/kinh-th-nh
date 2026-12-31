import { useState } from 'react';
import { Presentation } from 'lucide-react';
import {
  BACKDROP_CATEGORIES,
  BACKDROP_OPTIONS,
} from '../data/backdrops';
import { useCustomBackdrops } from '../context/CustomBackdropContext';
import { SEED_VERSES } from '../data/seedVerses';
import { SEED_VERSES_EDE } from '../data/seedVersesEde';
import type {
  BackdropCategory,
  BibleTranslation,
  ProjectionSettings,
  WorkspaceTheme,
} from '../types/bible';
import type { DualScreenMode } from '../types/projector';
import { getTranslationLabel } from '../utils/bibleParser';
import { CustomBackdropManager } from './CustomBackdropManager';
import { IdleScreenCanvas } from './IdleScreenCanvas';
import { IdleScreenEditor } from './IdleScreenEditor';
import { ThemePicker } from './ThemePicker';
import { WORKSPACE_THEMES } from '../utils/themes';
import { TranslationSwitch } from './TranslationSwitch';

interface ThemeStudioProps {
  settings: ProjectionSettings;
  workspaceTheme: WorkspaceTheme;
  translation: BibleTranslation;
  dualScreenMode: DualScreenMode;
  hasSecondaryDisplay: boolean;
  isElectron?: boolean;
  supportsWebExtend?: boolean;
  extendPermission?: PermissionState | 'unsupported' | 'electron';
  onEnableWebExtend?: () => void;
  onChangeDualScreenMode: (mode: DualScreenMode) => void;
  onChangeTranslation: (translation: BibleTranslation) => void;
  onUpdateSettings: (patch: Partial<ProjectionSettings>) => void;
  onSelectWorkspaceTheme: (theme: WorkspaceTheme) => void;
  onPreviewLive: () => void;
  onShowIdleOnScreen2?: () => void;
  onNotify?: (message: string) => void;
}

const SAMPLE_VERSE_VI = SEED_VERSES['43:3'][16];
const SAMPLE_VERSE_EDE = SEED_VERSES_EDE['43:3'][16];

export function ThemeStudio({
  settings,
  workspaceTheme,
  translation,
  dualScreenMode,
  hasSecondaryDisplay,
  isElectron = false,
  supportsWebExtend = false,
  extendPermission = 'unsupported',
  onEnableWebExtend,
  onChangeDualScreenMode,
  onChangeTranslation,
  onUpdateSettings,
  onSelectWorkspaceTheme,
  onPreviewLive,
  onShowIdleOnScreen2,
  onNotify,
}: ThemeStudioProps) {
  const { resolveBackdrop } = useCustomBackdrops();
  const [stageMode, setStageMode] = useState<'bible' | 'idle'>('bible');
  const [selectedCategory, setSelectedCategory] = useState<
    'all' | BackdropCategory
  >('all');
  const backdrop = resolveBackdrop(settings.backdropId);
  const idleBackdrop = settings.idleScreen?.backdropId
    ? resolveBackdrop(settings.idleScreen.backdropId)
    : backdrop;
  const visibleBackdrops =
    selectedCategory === 'all'
      ? BACKDROP_OPTIONS
      : BACKDROP_OPTIONS.filter((item) => item.category === selectedCategory);
  const isLight = backdrop.isLight;
  const previewPrimary =
    translation === 'ede' ? SAMPLE_VERSE_EDE : SAMPLE_VERSE_VI;
  const previewSecondary =
    translation === 'bilingual' ? SAMPLE_VERSE_EDE : null;
  const previewRefLabel =
    translation === 'ede'
      ? 'Y-Yôhan 3:16'
      : translation === 'bilingual'
        ? 'Giăng 3:16 · Y-Yôhan 3:16'
        : 'Giăng 3:16';
  const previewScale =
    translation === 'bilingual' ? settings.fontScale * 0.8 : settings.fontScale;

  return (
    <div className="w-full px-3 sm:px-4 lg:px-5 xl:px-6 py-4 md:py-6 space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-[30px] font-bold tracking-[-0.025em] text-[#1D1D1F] dark:text-[#F5F5F7]">
            Giao diện màn chiếu
          </h1>
          <p className="mt-1.5 text-sm text-[#6E6E73] dark:text-[#A1A1A6]">
            Tùy chỉnh phông nền theo nhiều đề tài, kiểu chữ, cỡ chữ và cách ngắt câu khi chiếu toàn màn hình.
          </p>
        </div>

        <button
          type="button"
          onClick={onPreviewLive}
          className="inline-flex items-center gap-2 px-4 py-2 text-[13px] font-medium rounded-[10px] border border-black/[0.09] dark:border-white/[0.12] bg-white dark:bg-[#2C2C2E] text-[#1D1D1F] dark:text-[#F5F5F7] hover:bg-black/[0.03] dark:hover:bg-[#3A3A3C] shadow-[0_1px_2px_rgba(0,0,0,0.03)] transition-colors cursor-pointer whitespace-nowrap"
        >
          <Presentation className="w-4 h-4 text-[#007AFF] dark:text-[#0A84FF]" aria-hidden="true" />
          <span>Chiếu thử {translation === 'ede' ? 'Y-Yôhan 3:16' : 'Giăng 3:16'}</span>
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1.25fr)_380px] gap-6 items-start">
        {/* Live 16:9 Stage Preview */}
        <div className="space-y-5">
          {/* Switcher between Bible projection preview and Standby screen designer */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div
              role="tablist"
              aria-label="Chế độ xem trước màn chiếu"
              className="inline-flex items-center gap-0.5 p-1 rounded-[10px] app-seg-track"
            >
              <button
                type="button"
                role="tab"
                aria-selected={stageMode === 'bible'}
                onClick={() => setStageMode('bible')}
                className={`px-3.5 py-1.5 text-xs font-medium rounded-[7px] transition-all cursor-pointer whitespace-nowrap ${
                  stageMode === 'bible'
                    ? 'app-seg-thumb font-semibold'
                    : 'text-[var(--app-muted)] hover:text-[var(--app-text)]'
                }`}
              >
                Câu Kinh Thánh
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={stageMode === 'idle'}
                onClick={() => setStageMode('idle')}
                className={`px-3.5 py-1.5 text-xs font-medium rounded-[7px] transition-all cursor-pointer whitespace-nowrap ${
                  stageMode === 'idle'
                    ? 'app-seg-thumb font-semibold'
                    : 'text-[var(--app-muted)] hover:text-[var(--app-text)]'
                }`}
              >
                Màn chờ
              </button>
            </div>
            <span className="text-xs text-[var(--app-muted)]">
              {stageMode === 'idle'
                ? 'Xem trước màn chờ khi chưa chiếu nội dung'
                : 'Xem trước trang chiếu Kinh Thánh 16:9'}
            </span>
          </div>

          {stageMode === 'idle' ? (
            <>
              <div className="relative aspect-video w-full rounded-[16px] overflow-hidden border border-black/[0.09] dark:border-white/[0.10] shadow-lg">
                <IdleScreenCanvas
                  config={settings.idleScreen}
                  backdrop={idleBackdrop}
                  globalScrimOpacity={settings.scrimOpacity}
                  preview
                />
              </div>

              <IdleScreenEditor
                value={settings.idleScreen}
                globalBackdropId={settings.backdropId}
                globalScrimOpacity={settings.scrimOpacity}
                onChange={(nextIdle) =>
                  onUpdateSettings({ idleScreen: nextIdle })
                }
                onShowOnScreen2={onShowIdleOnScreen2}
              />
            </>
          ) : (
            <div
              style={{
                paddingLeft: `${
                  settings.biblePaddingX ??
                  (settings.bibleContentWidth === 'full'
                    ? 1.5
                    : settings.bibleContentWidth === 'wide'
                      ? 3.5
                      : 6)
                }%`,
                paddingRight: `${
                  settings.biblePaddingX ??
                  (settings.bibleContentWidth === 'full'
                    ? 1.5
                    : settings.bibleContentWidth === 'wide'
                      ? 3.5
                      : 6)
                }%`,
              }}
              className={`relative aspect-video w-full rounded-[16px] overflow-hidden border border-black/[0.09] dark:border-white/[0.10] shadow-lg flex flex-col justify-center ${
                settings.bibleContentWidth === 'full' ? 'py-4' : 'py-8'
              } ${backdrop.bgClass}`}
            >
              {backdrop.imageUrl && (
                <img
                  src={backdrop.imageUrl}
                  alt={`Xem trước phông nền ${backdrop.label}`}
                  referrerPolicy="no-referrer"
                  className="absolute inset-0 w-full h-full object-cover"
                />
              )}
              {backdrop.imageUrl && !isLight && settings.scrimOpacity > 0 && (
                <div
                  aria-hidden="true"
                  className="absolute inset-0"
                  style={{
                    background: `linear-gradient(180deg, rgba(8,10,14,${Math.min(0.92, settings.scrimOpacity / 100 + 0.14)}) 0%, rgba(8,10,14,${Math.min(0.9, settings.scrimOpacity / 100 + 0.06)}) 50%, rgba(8,10,14,${Math.min(0.94, settings.scrimOpacity / 100 + 0.2)}) 100%)`,
                  }}
                />
              )}

              <div
                className={`relative z-10 space-y-4 ${
                  settings.textAlign === 'left'
                    ? 'text-left'
                    : settings.textAlign === 'right'
                      ? 'text-right'
                      : 'text-center'
                }`}
              >
                <div className="space-y-2.5">
                  <p
                    style={{
                      fontSize: `clamp(0.95rem, ${(1.7 * previewScale).toFixed(2)}vw, ${(1.7 * previewScale).toFixed(2)}rem)`,
                      lineHeight: 1.48,
                      color: settings.bibleTextColor,
                    }}
                    className={`${settings.fontFamily === 'serif' ? 'font-serif' : 'font-sans'} ${
                      !settings.bibleTextColor
                        ? isLight
                          ? 'text-[#18191D]'
                          : 'text-[#F6F3EC]'
                        : ''
                    } ${isLight ? '' : 'drop-shadow-[0_2px_12px_rgba(0,0,0,0.45)]'} text-balance`}
                  >
                    {settings.showVerseNumbers && (
                      <sup
                        style={{ color: settings.bibleRefColor }}
                        className={`mr-1.5 text-[0.55em] font-mono tabular-nums align-super ${
                          !settings.bibleRefColor
                            ? isLight
                              ? 'text-[#007AFF]'
                              : 'text-[#64D2FF]'
                            : ''
                        }`}
                      >
                        16
                      </sup>
                    )}
                    {previewPrimary}
                  </p>

                  {previewSecondary && (
                    <p
                      style={{
                        fontSize: `clamp(0.8rem, ${(1.28 * previewScale).toFixed(2)}vw, ${(1.28 * previewScale).toFixed(2)}rem)`,
                        lineHeight: 1.45,
                        color: settings.bibleTextColor,
                      }}
                      className={`${settings.fontFamily === 'serif' ? 'font-serif' : 'font-sans'} italic ${
                        settings.bibleTextColor
                          ? 'opacity-90'
                          : isLight
                            ? 'text-[#334155]'
                            : 'text-[#E4DFD4]/90'
                      } ${isLight ? '' : 'drop-shadow-[0_2px_10px_rgba(0,0,0,0.45)]'} text-balance`}
                    >
                      {previewSecondary}
                    </p>
                  )}
                </div>

                <div
                  className={`flex flex-wrap items-center gap-2 ${
                    settings.textAlign === 'left'
                      ? 'justify-start'
                      : settings.textAlign === 'right'
                        ? 'justify-end'
                        : 'justify-center'
                  }`}
                >
                  <span
                    style={{ color: settings.bibleRefColor }}
                    className={`font-serif text-2xl sm:text-3xl font-bold tracking-tight ${
                      !settings.bibleRefColor
                        ? isLight
                          ? 'text-[#007AFF]'
                          : 'text-[#64D2FF]'
                        : ''
                    }`}
                  >
                    {previewRefLabel}
                  </span>
                  {settings.showTranslationCredit && (
                    <>
                      <span
                        aria-hidden="true"
                        className={isLight ? 'text-[#475569]' : 'text-[#C6C9D0]/80'}
                      >
                        ·
                      </span>
                      <span
                        className={`text-xs sm:text-sm ${
                          isLight ? 'text-[#475569]' : 'text-[#C6C9D0]/85'
                        }`}
                      >
                        {getTranslationLabel(translation)}
                      </span>
                    </>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* Backdrop Grid with Topic Filter */}
          <div className="space-y-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-sm font-semibold text-[#1D1D1F] dark:text-[#F5F5F7]">
                Phông nền theo đề tài ({visibleBackdrops.length})
              </h2>
              <div
                role="tablist"
                aria-label="Lọc phông nền theo đề tài"
                className="flex flex-wrap items-center gap-1"
              >
                {BACKDROP_CATEGORIES.map((cat) => {
                  const active = selectedCategory === cat.id;
                  return (
                    <button
                      key={cat.id}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      onClick={() => setSelectedCategory(cat.id)}
                      className={`px-2.5 py-1 text-xs font-medium rounded-[7px] transition-colors cursor-pointer whitespace-nowrap ${
                        active
                          ? 'bg-[#007AFF] text-white dark:bg-[#0A84FF]'
                          : 'bg-black/[0.05] text-[#6E6E73] hover:text-[#1D1D1F] dark:bg-white/[0.08] dark:text-[#A1A1A6] dark:hover:text-[#F5F5F7]'
                      }`}
                    >
                      {cat.label}
                    </button>
                  );
                })}
              </div>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
              {visibleBackdrops.map((opt) => {
                const active = opt.id === settings.backdropId;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() =>
                      onUpdateSettings({
                        backdropId: opt.id,
                        scrimOpacity: opt.defaultScrim,
                      })
                    }
                    className={`group relative aspect-video rounded-lg overflow-hidden border text-left p-3 flex flex-col justify-end transition-all cursor-pointer ${
                      active
                        ? 'border-[#007AFF] dark:border-[#0A84FF] ring-2 ring-[#007AFF]/30 dark:ring-[#0A84FF]/35'
                        : 'border-black/[0.09] dark:border-white/[0.12] hover:border-[#007AFF]/60'
                    } ${opt.bgClass}`}
                  >
                    {opt.imageUrl && (
                      <img
                        src={opt.imageUrl}
                        alt=""
                        aria-hidden="true"
                        referrerPolicy="no-referrer"
                        className="absolute inset-0 w-full h-full object-cover"
                      />
                    )}
                    <span
                      aria-hidden="true"
                      className={`absolute inset-0 ${
                        opt.isLight
                          ? 'bg-gradient-to-t from-[#F6F1E6]/90 via-[#F6F1E6]/25 to-transparent'
                          : 'bg-gradient-to-t from-black/80 via-black/25 to-transparent'
                      }`}
                    />
                    <span
                      className={`relative text-sm font-semibold leading-tight ${
                        opt.isLight ? 'text-[#1D1D1F]' : 'text-white'
                      }`}
                    >
                      {opt.label}
                    </span>
                    <span
                      className={`relative text-xs leading-snug mt-0.5 line-clamp-1 ${
                        opt.isLight ? 'text-[#475569]' : 'text-white/75'
                      }`}
                    >
                      {opt.subtitle}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Custom External Backdrop Library (Multi-file upload, drag & drop, URL) */}
          <CustomBackdropManager
            selectedId={settings.backdropId}
            onSelect={(opt) =>
              onUpdateSettings({
                backdropId: opt.id,
                scrimOpacity: opt.defaultScrim,
              })
            }
            onNotify={onNotify}
          />
        </div>

        {/* Modern System Settings Controls Column */}
        <aside className="app-card border rounded-[18px] p-6 space-y-5">
          <div className="space-y-2">
            <span className="block text-[12px] font-semibold text-[#6E6E73] dark:text-[#A1A1A6]">
              Ngôn ngữ Kinh Thánh
            </span>
            <TranslationSwitch value={translation} onChange={onChangeTranslation} />
          </div>

          <div className="space-y-2">
            <span className="block text-[12px] font-semibold text-[#6E6E73] dark:text-[#A1A1A6]">
              Kiểu chữ câu Kinh Thánh
            </span>
            <div className="flex items-center gap-0.5 p-[3px] rounded-[9px] bg-black/[0.06] dark:bg-white/[0.09]">
              <button
                type="button"
                onClick={() => onUpdateSettings({ fontFamily: 'serif' })}
                className={`flex-1 py-1.5 text-xs font-medium rounded-[7px] transition-all cursor-pointer ${
                  settings.fontFamily === 'serif'
                    ? 'bg-white dark:bg-[#636366]/75 text-[#1D1D1F] dark:text-white font-semibold shadow-[0_1px_2px_rgba(0,0,0,0.1)]'
                    : 'text-[#6E6E73] dark:text-[#A1A1A6]'
                }`}
              >
                Cổ điển (Lora)
              </button>
              <button
                type="button"
                onClick={() => onUpdateSettings({ fontFamily: 'sans' })}
                className={`flex-1 py-1.5 text-xs font-medium rounded-[7px] transition-all cursor-pointer ${
                  settings.fontFamily === 'sans'
                    ? 'bg-white dark:bg-[#636366]/75 text-[#1D1D1F] dark:text-white font-semibold shadow-[0_1px_2px_rgba(0,0,0,0.1)]'
                    : 'text-[#6E6E73] dark:text-[#A1A1A6]'
                }`}
              >
                Hiện đại (Sans)
              </button>
            </div>
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs">
              <label
                htmlFor="font-scale-range"
                className="font-semibold text-[#6E6E73] dark:text-[#A1A1A6]"
              >
                Cỡ chữ / Phóng to (tới 300%)
              </label>
              <span className="font-mono tabular-nums text-[#1D1D1F] dark:text-[#F5F5F7]">
                {Math.round(settings.fontScale * 100)}%
              </span>
            </div>
            <input
              id="font-scale-range"
              type="range"
              min={0.5}
              max={3}
              step={0.05}
              value={settings.fontScale}
              onChange={(e) =>
                onUpdateSettings({ fontScale: Number.parseFloat(e.target.value) })
              }
              className="w-full accent-[#007AFF] dark:accent-[#0A84FF]"
            />
            <div className="flex flex-wrap gap-1.5 pt-0.5">
              {[75, 100, 150, 200, 250, 300].map((pct) => {
                const active = Math.round(settings.fontScale * 100) === pct;
                return (
                  <button
                    key={pct}
                    type="button"
                    onClick={() => onUpdateSettings({ fontScale: pct / 100 })}
                    className={`px-2 py-1 text-[11px] font-mono tabular-nums rounded-[7px] transition-colors cursor-pointer ${
                      active
                        ? 'bg-[#007AFF] text-white dark:bg-[#0A84FF] font-semibold'
                        : 'bg-black/[0.045] dark:bg-white/[0.08] text-[#1D1D1F] dark:text-[#E5E5EA] hover:bg-black/[0.08] dark:hover:bg-white/[0.14]'
                    }`}
                  >
                    {pct}%
                  </button>
                );
              })}
            </div>
          </div>

          {backdrop.imageUrl && (
            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs">
                <label
                  htmlFor="scrim-opacity-range"
                  className="font-semibold text-[#6E6E73] dark:text-[#A1A1A6]"
                >
                  Độ tối lớp phủ nền
                </label>
                <span className="font-mono tabular-nums text-[#1D1D1F] dark:text-[#F5F5F7]">
                  {settings.scrimOpacity}%
                </span>
              </div>
              <input
                id="scrim-opacity-range"
                type="range"
                min={10}
                max={85}
                step={1}
                value={settings.scrimOpacity}
                onChange={(e) =>
                  onUpdateSettings({
                    scrimOpacity: Number.parseInt(e.target.value, 10),
                  })
                }
                className="w-full accent-[#007AFF] dark:accent-[#0A84FF]"
              />
            </div>
          )}

          <div className="space-y-2">
            <span className="block text-[12px] font-semibold text-[#6E6E73] dark:text-[#A1A1A6]">
              Căn lề văn bản
            </span>
            <div className="flex items-center gap-0.5 p-[3px] rounded-[9px] bg-black/[0.06] dark:bg-white/[0.09]">
              <button
                type="button"
                onClick={() => onUpdateSettings({ textAlign: 'center' })}
                className={`flex-1 py-1.5 text-xs font-medium rounded-[7px] transition-all cursor-pointer ${
                  settings.textAlign === 'center'
                    ? 'bg-white dark:bg-[#636366]/75 text-[#1D1D1F] dark:text-white font-semibold shadow-[0_1px_2px_rgba(0,0,0,0.1)]'
                    : 'text-[#6E6E73] dark:text-[#A1A1A6]'
                }`}
              >
                Căn giữa
              </button>
              <button
                type="button"
                onClick={() => onUpdateSettings({ textAlign: 'left' })}
                className={`flex-1 py-1.5 text-xs font-medium rounded-[7px] transition-all cursor-pointer ${
                  settings.textAlign === 'left'
                    ? 'bg-white dark:bg-[#636366]/75 text-[#1D1D1F] dark:text-white font-semibold shadow-[0_1px_2px_rgba(0,0,0,0.1)]'
                    : 'text-[#6E6E73] dark:text-[#A1A1A6]'
                }`}
              >
                Căn trái
              </button>
              <button
                type="button"
                onClick={() => onUpdateSettings({ textAlign: 'right' })}
                className={`flex-1 py-1.5 text-xs font-medium rounded-[7px] transition-all cursor-pointer ${
                  settings.textAlign === 'right'
                    ? 'bg-white dark:bg-[#636366]/75 text-[#1D1D1F] dark:text-white font-semibold shadow-[0_1px_2px_rgba(0,0,0,0.1)]'
                    : 'text-[#6E6E73] dark:text-[#A1A1A6]'
                }`}
              >
                Căn phải
              </button>
            </div>
          </div>

          {/* Width / Edge-to-edge fill */}
          <div className="space-y-2">
            <span className="text-[12px] font-medium text-[#6E6E73] dark:text-[#A1A1A6]">
              Độ rộng khung chữ
            </span>
            <div className="flex items-center gap-0.5 p-[3px] rounded-[9px] bg-black/[0.06] dark:bg-white/[0.09]">
              {(
                [
                  { id: 'normal', label: 'Vừa' },
                  { id: 'wide', label: 'Rộng' },
                  { id: 'full', label: 'Tràn màn' },
                ] as const
              ).map((opt) => {
                const active = (settings.bibleContentWidth ?? 'normal') === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() =>
                      onUpdateSettings({
                        bibleContentWidth: opt.id,
                        biblePaddingX: undefined,
                      })
                    }
                    className={`flex-1 py-1.5 text-xs font-medium rounded-[7px] transition-all cursor-pointer whitespace-nowrap px-1 ${
                      active
                        ? 'bg-white dark:bg-[#636366]/75 text-[#1D1D1F] dark:text-white font-semibold shadow-[0_1px_2px_rgba(0,0,0,0.1)]'
                        : 'text-[#6E6E73] dark:text-[#A1A1A6]'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="space-y-2">
            <span className="block text-[12px] font-semibold text-[#6E6E73] dark:text-[#A1A1A6]">
              Số câu trên mỗi trang chiếu
            </span>
            <div className="grid grid-cols-4 gap-0.5 p-[3px] rounded-[9px] bg-black/[0.06] dark:bg-white/[0.09]">
              {[
                { value: 1 as const, label: '1' },
                { value: 2 as const, label: '2' },
                { value: 3 as const, label: '3' },
                { value: 0 as const, label: 'Cả đoạn' },
              ].map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => onUpdateSettings({ versesPerSlide: opt.value })}
                  className={`py-1.5 text-xs font-medium rounded-[7px] transition-all cursor-pointer whitespace-nowrap ${
                    settings.versesPerSlide === opt.value
                      ? 'bg-white dark:bg-[#636366]/75 text-[#1D1D1F] dark:text-white font-semibold shadow-[0_1px_2px_rgba(0,0,0,0.1)]'
                      : 'text-[#6E6E73] dark:text-[#A1A1A6]'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-3 pt-3 border-t border-black/[0.07] dark:border-white/[0.08]">
            <label className="flex items-center justify-between text-sm text-[#1D1D1F] dark:text-[#F5F5F7] cursor-pointer">
              <span>Hiển thị số câu</span>
              <input
                type="checkbox"
                checked={settings.showVerseNumbers}
                onChange={(e) =>
                  onUpdateSettings({ showVerseNumbers: e.target.checked })
                }
                className="w-4 h-4 accent-[#007AFF] dark:accent-[#0A84FF]"
              />
            </label>
            <label className="flex items-center justify-between text-sm text-[#1D1D1F] dark:text-[#F5F5F7] cursor-pointer">
              <span>Hiển thị tên bản dịch</span>
              <input
                type="checkbox"
                checked={settings.showTranslationCredit}
                onChange={(e) =>
                  onUpdateSettings({ showTranslationCredit: e.target.checked })
                }
                className="w-4 h-4 accent-[#007AFF] dark:accent-[#0A84FF]"
              />
            </label>
          </div>

          <div className="space-y-2 pt-3 border-t border-black/[0.07] dark:border-white/[0.08]">
            <div className="flex items-center justify-between gap-2">
              <span className="block text-xs font-semibold text-[#6E6E73] dark:text-[#A1A1A6]">
                Chế độ 2 màn hình (như PowerPoint)
              </span>
              {hasSecondaryDisplay && (
                <span className="text-[11px] font-medium text-[#007AFF] dark:text-[#64D2FF] whitespace-nowrap">
                  Đã thấy màn 2
                </span>
              )}
            </div>
            <div className="grid grid-cols-3 gap-0.5 p-[3px] rounded-[9px] bg-black/[0.06] dark:bg-white/[0.09]">
              {[
                { value: 'auto' as const, label: 'Tự động' },
                { value: 'always' as const, label: 'Luôn màn 2' },
                { value: 'single' as const, label: '1 màn hình' },
              ].map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => onChangeDualScreenMode(opt.value)}
                  className={`py-1.5 text-xs font-medium rounded-[7px] transition-all cursor-pointer whitespace-nowrap ${
                    dualScreenMode === opt.value
                      ? 'bg-white dark:bg-[#636366]/75 text-[#1D1D1F] dark:text-white font-semibold shadow-[0_1px_2px_rgba(0,0,0,0.1)]'
                      : 'text-[#6E6E73] dark:text-[#A1A1A6]'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
            <p className="text-[11px] leading-relaxed text-[#6E6E73] dark:text-[#A1A1A6]">
              {dualScreenMode === 'always'
                ? 'Bấm Chiếu sẽ luôn tự động mở và đẩy nội dung sang màn chiếu thứ 2.'
                : dualScreenMode === 'single'
                  ? 'Luôn chiếu toàn màn hình trên màn hiện tại.'
                  : 'Khi cắm màn hình phụ, bấm Chiếu sẽ tự động mở và chiếu thẳng sang màn 2.'}
            </p>
            {isElectron ? (
              <p className="text-[11px] leading-relaxed text-[#007AFF] dark:text-[#64D2FF]">
                Bản .exe tự động chuyển toàn màn hình thẳng sang màn 2 ở chế độ Extend.
              </p>
            ) : supportsWebExtend && onEnableWebExtend ? (
              extendPermission === 'granted' ? (
                <p className="text-[11px] leading-relaxed text-[#007AFF] dark:text-[#64D2FF]">
                  {hasSecondaryDisplay
                    ? 'Đã nhận màn hình 2 (Extend) — bấm Chiếu sẽ tự mở thẳng sang màn phụ.'
                    : 'Đã cấp quyền Extend. Bật Win + P → Extend để ứng dụng tự nhận màn 2.'}
                </p>
              ) : (
                <button
                  type="button"
                  onClick={onEnableWebExtend}
                  className="w-full py-2 px-3 text-xs font-semibold rounded-[9px] bg-[#007AFF]/[0.1] dark:bg-[#0A84FF]/[0.18] text-[#0066D6] dark:text-[#64D2FF] hover:bg-[#007AFF]/[0.16] dark:hover:bg-[#0A84FF]/[0.26] transition-colors cursor-pointer"
                >
                  Bật tự đặt thẳng sang màn 2 (Extend)
                </button>
              )
            ) : null}
          </div>

          <div className="pt-3.5 border-t border-[var(--app-border)] space-y-2.5">
            <span className="block text-[12px] font-semibold text-[var(--app-muted)]">
              Chủ đề giao diện ứng dụng ({WORKSPACE_THEMES.length} mẫu)
            </span>
            <ThemePicker
              value={workspaceTheme}
              onChange={onSelectWorkspaceTheme}
              variant="grid"
            />
          </div>

          <p className="text-xs leading-relaxed text-[#6E6E73] dark:text-[#A1A1A6] pt-2 border-t border-black/[0.06] dark:border-white/[0.08]">
            Phím tắt màn chiếu: <span className="font-mono">← / →</span> đổi trang ·{' '}
            <span className="font-mono">B</span> màn đen ·{' '}
            <span className="font-mono">W</span> màn trắng ·{' '}
            <span className="font-mono">C</span> ẩn chữ ·{' '}
            <span className="font-mono">/</span> nhảy nhanh ·{' '}
            <span className="font-mono">ESC</span> quay lại.
          </p>
        </aside>
      </div>
    </div>
  );
}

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
import { getTranslationLabel } from '../utils/bibleParser';
import { CustomBackdropManager } from './CustomBackdropManager';
import { TranslationSwitch } from './TranslationSwitch';

interface ThemeStudioProps {
  settings: ProjectionSettings;
  workspaceTheme: WorkspaceTheme;
  translation: BibleTranslation;
  onChangeTranslation: (translation: BibleTranslation) => void;
  onUpdateSettings: (patch: Partial<ProjectionSettings>) => void;
  onToggleWorkspaceTheme: () => void;
  onPreviewLive: () => void;
  onNotify?: (message: string) => void;
}

const SAMPLE_VERSE_VI = SEED_VERSES['43:3'][16];
const SAMPLE_VERSE_EDE = SEED_VERSES_EDE['43:3'][16];

export function ThemeStudio({
  settings,
  workspaceTheme,
  translation,
  onChangeTranslation,
  onUpdateSettings,
  onToggleWorkspaceTheme,
  onPreviewLive,
  onNotify,
}: ThemeStudioProps) {
  const { resolveBackdrop } = useCustomBackdrops();
  const [selectedCategory, setSelectedCategory] = useState<
    'all' | BackdropCategory
  >('all');
  const backdrop = resolveBackdrop(settings.backdropId);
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
    <div className="max-w-[1440px] mx-auto px-4 md:px-8 py-6 md:py-10 space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-serif text-2xl sm:text-3xl font-semibold text-[#1C1D20] dark:text-[#F4F1EA]">
            Giao diện màn chiếu
          </h1>
          <p className="mt-1.5 text-sm text-[#62666D] dark:text-[#98A0AE]">
            Tùy chỉnh phông nền theo nhiều đề tài, kiểu chữ, cỡ chữ và cách ngắt câu khi chiếu toàn màn hình.
          </p>
        </div>

        <button
          type="button"
          onClick={onPreviewLive}
          className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-lg border border-[#D4CFC2] dark:border-[#2C3546] bg-[#FDFCF9] dark:bg-[#141922] text-[#1C1D20] dark:text-[#F4F1EA] hover:bg-[#EFECE4] dark:hover:bg-[#1E2532] transition-colors cursor-pointer whitespace-nowrap"
        >
          <Presentation className="w-4 h-4 text-[#8C6719] dark:text-[#DFBE6F]" aria-hidden="true" />
          <span>Chiếu thử {translation === 'ede' ? 'Y-Yôhan 3:16' : 'Giăng 3:16'}</span>
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1.25fr)_380px] gap-8 items-start">
        {/* Live 16:9 Stage Preview */}
        <div className="space-y-6">
          <div
            className={`relative aspect-video w-full rounded-xl overflow-hidden border border-[#DFDBD0] dark:border-[#242C3B] shadow-lg flex flex-col justify-center px-8 sm:px-14 py-8 ${backdrop.bgClass}`}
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
                settings.textAlign === 'center' ? 'text-center' : 'text-left'
              }`}
            >
              <div className="space-y-2.5">
                <p
                  style={{
                    fontSize: `clamp(0.95rem, ${(1.7 * previewScale).toFixed(2)}vw, ${(1.7 * previewScale).toFixed(2)}rem)`,
                    lineHeight: 1.48,
                  }}
                  className={`${settings.fontFamily === 'serif' ? 'font-serif' : 'font-sans'} ${
                    isLight ? 'text-[#18191D]' : 'text-[#F6F3EC]'
                  } ${isLight ? '' : 'drop-shadow-[0_2px_12px_rgba(0,0,0,0.45)]'} text-balance`}
                >
                  {settings.showVerseNumbers && (
                    <sup
                      className={`mr-1.5 text-[0.55em] font-mono tabular-nums align-super ${
                        isLight ? 'text-[#846114]' : 'text-[#E3C170]'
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
                    }}
                    className={`${settings.fontFamily === 'serif' ? 'font-serif' : 'font-sans'} italic ${
                      isLight ? 'text-[#3E424A]' : 'text-[#E4DFD4]/90'
                    } ${isLight ? '' : 'drop-shadow-[0_2px_10px_rgba(0,0,0,0.45)]'} text-balance`}
                  >
                    {previewSecondary}
                  </p>
                )}
              </div>

              <div
                className={`flex flex-wrap items-center gap-2 ${
                  settings.textAlign === 'center' ? 'justify-center' : 'justify-start'
                }`}
              >
                <span
                  className={`font-serif text-base sm:text-lg font-semibold ${
                    isLight ? 'text-[#846114]' : 'text-[#E3C170]'
                  }`}
                >
                  {previewRefLabel}
                </span>
                {settings.showTranslationCredit && (
                  <>
                    <span
                      aria-hidden="true"
                      className={isLight ? 'text-[#5A5E66]' : 'text-[#C6C9D0]/80'}
                    >
                      ·
                    </span>
                    <span
                      className={`text-xs sm:text-sm ${
                        isLight ? 'text-[#5A5E66]' : 'text-[#C6C9D0]/85'
                      }`}
                    >
                      {getTranslationLabel(translation)}
                    </span>
                  </>
                )}
              </div>
            </div>
          </div>

          {/* Backdrop Grid with Topic Filter */}
          <div className="space-y-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-sm font-semibold text-[#1C1D20] dark:text-[#F4F1EA]">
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
                      className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                        active
                          ? 'bg-[#1C1D20] text-[#F7F6F2] dark:bg-[#D4AE58] dark:text-[#0D1016]'
                          : 'bg-[#ECEAE3] text-[#5A5E66] hover:text-[#1C1D20] dark:bg-[#181E29] dark:text-[#98A0AE] dark:hover:text-[#F4F1EA]'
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
                        ? 'border-[#9A7422] dark:border-[#D4AE58] ring-2 ring-[#9A7422]/30 dark:ring-[#D4AE58]/30'
                        : 'border-[#DCD8CD] dark:border-[#242C3B] hover:border-[#9A7422]/60'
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
                        opt.isLight ? 'text-[#1C1D20]' : 'text-white'
                      }`}
                    >
                      {opt.label}
                    </span>
                    <span
                      className={`relative text-xs leading-snug mt-0.5 line-clamp-1 ${
                        opt.isLight ? 'text-[#4A4E57]' : 'text-white/75'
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

        {/* Settings Controls Column */}
        <aside className="bg-[#FDFCF9] dark:bg-[#12161F] border border-[#E5E2D9] dark:border-[#1E2430] rounded-xl p-6 space-y-6">
          <div className="space-y-2">
            <span className="block text-xs font-semibold text-[#5A5E66] dark:text-[#98A0AE]">
              Ngôn ngữ Kinh Thánh
            </span>
            <TranslationSwitch value={translation} onChange={onChangeTranslation} />
          </div>

          <div className="space-y-2">
            <span className="block text-xs font-semibold text-[#5A5E66] dark:text-[#98A0AE]">
              Kiểu chữ câu Kinh Thánh
            </span>
            <div className="flex items-center gap-1 p-1 rounded-lg bg-[#ECEAE3] dark:bg-[#181E29]">
              <button
                type="button"
                onClick={() => onUpdateSettings({ fontFamily: 'serif' })}
                className={`flex-1 py-2 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                  settings.fontFamily === 'serif'
                    ? 'bg-white dark:bg-[#252E3E] text-[#1C1D20] dark:text-[#F4F1EA] shadow-xs'
                    : 'text-[#62666D] dark:text-[#98A0AE]'
                }`}
              >
                Cổ điển (Lora)
              </button>
              <button
                type="button"
                onClick={() => onUpdateSettings({ fontFamily: 'sans' })}
                className={`flex-1 py-2 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                  settings.fontFamily === 'sans'
                    ? 'bg-white dark:bg-[#252E3E] text-[#1C1D20] dark:text-[#F4F1EA] shadow-xs'
                    : 'text-[#62666D] dark:text-[#98A0AE]'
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
                className="font-semibold text-[#5A5E66] dark:text-[#98A0AE]"
              >
                Cỡ chữ / Phóng to (tới 300%)
              </label>
              <span className="font-mono tabular-nums text-[#1C1D20] dark:text-[#F4F1EA]">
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
              className="w-full accent-[#9A7422] dark:accent-[#D4AE58]"
            />
            <div className="flex flex-wrap gap-1.5 pt-0.5">
              {[75, 100, 150, 200, 250, 300].map((pct) => {
                const active = Math.round(settings.fontScale * 100) === pct;
                return (
                  <button
                    key={pct}
                    type="button"
                    onClick={() => onUpdateSettings({ fontScale: pct / 100 })}
                    className={`px-2 py-1 text-[11px] font-mono tabular-nums rounded-md border transition-colors cursor-pointer ${
                      active
                        ? 'bg-[#1C1D20] border-[#1C1D20] text-[#F7F6F2] dark:bg-[#D4AE58] dark:border-[#D4AE58] dark:text-[#0D1016] font-semibold'
                        : 'border-[#D8D4C9] dark:border-[#2B3445] text-[#5A5E66] dark:text-[#98A0AE] hover:bg-[#EFECE4] dark:hover:bg-[#1E2532]'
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
                  className="font-semibold text-[#5A5E66] dark:text-[#98A0AE]"
                >
                  Độ tối lớp phủ nền
                </label>
                <span className="font-mono tabular-nums text-[#1C1D20] dark:text-[#F4F1EA]">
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
                className="w-full accent-[#9A7422] dark:accent-[#D4AE58]"
              />
            </div>
          )}

          <div className="space-y-2">
            <span className="block text-xs font-semibold text-[#5A5E66] dark:text-[#98A0AE]">
              Căn lề văn bản
            </span>
            <div className="flex items-center gap-1 p-1 rounded-lg bg-[#ECEAE3] dark:bg-[#181E29]">
              <button
                type="button"
                onClick={() => onUpdateSettings({ textAlign: 'center' })}
                className={`flex-1 py-2 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                  settings.textAlign === 'center'
                    ? 'bg-white dark:bg-[#252E3E] text-[#1C1D20] dark:text-[#F4F1EA] shadow-xs'
                    : 'text-[#62666D] dark:text-[#98A0AE]'
                }`}
              >
                Căn giữa
              </button>
              <button
                type="button"
                onClick={() => onUpdateSettings({ textAlign: 'left' })}
                className={`flex-1 py-2 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                  settings.textAlign === 'left'
                    ? 'bg-white dark:bg-[#252E3E] text-[#1C1D20] dark:text-[#F4F1EA] shadow-xs'
                    : 'text-[#62666D] dark:text-[#98A0AE]'
                }`}
              >
                Căn trái
              </button>
            </div>
          </div>

          <div className="space-y-2">
            <span className="block text-xs font-semibold text-[#5A5E66] dark:text-[#98A0AE]">
              Số câu trên mỗi trang chiếu
            </span>
            <div className="grid grid-cols-4 gap-1 p-1 rounded-lg bg-[#ECEAE3] dark:bg-[#181E29]">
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
                  className={`py-2 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                    settings.versesPerSlide === opt.value
                      ? 'bg-white dark:bg-[#252E3E] text-[#1C1D20] dark:text-[#F4F1EA] shadow-xs'
                      : 'text-[#62666D] dark:text-[#98A0AE]'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-3 pt-2 border-t border-[#E5E2D9] dark:border-[#1E2430]">
            <label className="flex items-center justify-between text-sm text-[#2F3238] dark:text-[#D7DCE4] cursor-pointer">
              <span>Hiển thị số câu</span>
              <input
                type="checkbox"
                checked={settings.showVerseNumbers}
                onChange={(e) =>
                  onUpdateSettings({ showVerseNumbers: e.target.checked })
                }
                className="w-4 h-4 accent-[#9A7422] dark:accent-[#D4AE58]"
              />
            </label>
            <label className="flex items-center justify-between text-sm text-[#2F3238] dark:text-[#D7DCE4] cursor-pointer">
              <span>Hiển thị tên bản dịch</span>
              <input
                type="checkbox"
                checked={settings.showTranslationCredit}
                onChange={(e) =>
                  onUpdateSettings({ showTranslationCredit: e.target.checked })
                }
                className="w-4 h-4 accent-[#9A7422] dark:accent-[#D4AE58]"
              />
            </label>
          </div>

          <div className="pt-3 border-t border-[#E5E2D9] dark:border-[#1E2430] flex items-center justify-between">
            <span className="text-sm text-[#2F3238] dark:text-[#D7DCE4]">
              Giao diện phòng điều khiển
            </span>
            <button
              type="button"
              onClick={onToggleWorkspaceTheme}
              className="px-3 py-1.5 text-xs font-medium rounded-md border border-[#D8D4C9] dark:border-[#2B3445] text-[#1C1D20] dark:text-[#F4F1EA] hover:bg-[#EFECE4] dark:hover:bg-[#1E2532] cursor-pointer"
            >
              {workspaceTheme === 'dark' ? 'Nền tối' : 'Nền sáng'}
            </button>
          </div>

          <p className="text-xs leading-relaxed text-[#62666D] dark:text-[#8E96A4] pt-2 border-t border-[#E5E2D9] dark:border-[#1E2430]">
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

import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  MonitorUp,
  RotateCcw,
  Sparkles,
} from 'lucide-react';
import { BACKDROP_OPTIONS } from '../data/backdrops';
import type { BackdropId, IdleScreenConfig } from '../types/bible';
import {
  DEFAULT_IDLE_SCREEN,
  IDLE_TITLE_FONT_OPTIONS,
  sanitizeIdleScreenConfig,
  SUNDAY_WORSHIP_PRESET,
} from '../utils/idleScreen';

interface IdleScreenEditorProps {
  value?: IdleScreenConfig;
  globalBackdropId: BackdropId;
  globalScrimOpacity: number;
  onChange: (next: IdleScreenConfig) => void;
  onShowOnScreen2?: () => void;
}

const SOLID_SWATCHES = [
  { color: '#090B0E', label: 'Đen tuyền' },
  { color: '#0F172A', label: 'Xanh đêm' },
  { color: '#1E1B4B', label: 'Tím sâu' },
  { color: '#064E3B', label: 'Ngọc đậm' },
  { color: '#451A03', label: 'Nâu trầm' },
  { color: '#F8F6F0', label: 'Giấy ngà' },
  { color: '#FFFFFF', label: 'Trắng sạch' },
];

const TEXT_COLOR_SWATCHES = [
  '#F6F3EC',
  '#FFFFFF',
  '#E3C170',
  '#7DD3FC',
  '#A7F3D0',
  '#18191D',
];

export function IdleScreenEditor({
  value,
  globalBackdropId,
  globalScrimOpacity,
  onChange,
  onShowOnScreen2,
}: IdleScreenEditorProps) {
  const idle = value ? sanitizeIdleScreenConfig(value) : DEFAULT_IDLE_SCREEN;

  const update = (patch: Partial<IdleScreenConfig>) => {
    onChange(sanitizeIdleScreenConfig({ ...idle, ...patch }));
  };

  const bgMode: 'global' | 'backdrop' | 'solid' = idle.backgroundColor
    ? 'solid'
    : idle.backdropId
      ? 'backdrop'
      : 'global';

  const effectiveScrim =
    idle.scrimOpacity !== undefined ? idle.scrimOpacity : globalScrimOpacity;

  return (
    <section
      aria-label="Thiết kế màn chờ"
      className="app-card border rounded-[16px] p-5 space-y-5"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[var(--app-border)]">
        <div>
          <h2 className="text-[15px] font-semibold tracking-[-0.015em] text-[var(--app-text)]">
            Tùy chỉnh màn chờ
          </h2>
          <p className="text-xs text-[var(--app-muted)] mt-0.5">
            Chỉnh sửa nội dung, chữ “Lời Hằng Sống”, phông nền và màu sắc. Tự động đồng bộ trực tiếp lên màn chiếu 2.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => update(SUNDAY_WORSHIP_PRESET)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-[9px] bg-[#9E6B12]/12 text-[#7C4F08] hover:bg-[#9E6B12]/20 dark:bg-[#E3C170]/18 dark:text-[#F5DC93] dark:hover:bg-[#E3C170]/28 border border-[#9E6B12]/25 dark:border-[#E3C170]/35 transition-colors cursor-pointer whitespace-nowrap"
          >
            <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Thờ Phượng Sáng Chúa Nhật</span>
          </button>
          <button
            type="button"
            onClick={() => onChange({ ...DEFAULT_IDLE_SCREEN })}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-[9px] border border-[var(--app-border)] text-[var(--app-muted)] hover:text-[var(--app-text)] app-hover transition-colors cursor-pointer whitespace-nowrap"
          >
            <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Mặc định</span>
          </button>
          {onShowOnScreen2 && (
            <button
              type="button"
              onClick={onShowOnScreen2}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-[9px] app-accent-btn cursor-pointer whitespace-nowrap"
            >
              <MonitorUp className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Hiện lên màn 2</span>
            </button>
          )}
        </div>
      </div>

      {/* Text Content */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
        <div className="space-y-1.5">
          <label
            htmlFor="idle-title-input"
            className="block text-xs font-semibold text-[var(--app-muted)]"
          >
            Chữ tiêu đề chính
          </label>
          <input
            id="idle-title-input"
            type="text"
            value={idle.title}
            maxLength={120}
            onChange={(e) => update({ title: e.target.value })}
            placeholder="VD: Lời Hằng Sống, Hội Thánh Tin Lành..."
            className="w-full px-3 py-2 text-sm rounded-[9px] app-input border border-[var(--app-border)] focus:border-[var(--app-accent)] outline-none"
          />
          <label className="inline-flex items-center gap-2 pt-0.5 text-[11.5px] text-[var(--app-muted)] cursor-pointer select-none">
            <input
              type="checkbox"
              checked={idle.syncBrandTitle}
              onChange={(e) => update({ syncBrandTitle: e.target.checked })}
              className="w-3.5 h-3.5 accent-[var(--app-accent)]"
            />
            <span>Đổi luôn tên ứng dụng trên thanh tiêu đề</span>
          </label>
        </div>

        <div className="space-y-1.5">
          <div className="flex items-center justify-between">
            <label
              htmlFor="idle-subtitle-input"
              className="block text-xs font-semibold text-[var(--app-muted)]"
            >
              Dòng phụ bên dưới
            </label>
            <label className="inline-flex items-center gap-1.5 text-[11px] text-[var(--app-muted)] cursor-pointer">
              <input
                type="checkbox"
                checked={idle.showSubtitle}
                onChange={(e) => update({ showSubtitle: e.target.checked })}
                className="w-3.5 h-3.5 accent-[var(--app-accent)]"
              />
              <span>Hiển thị</span>
            </label>
          </div>
          <input
            id="idle-subtitle-input"
            type="text"
            value={idle.subtitle}
            maxLength={180}
            onChange={(e) => update({ subtitle: e.target.value })}
            placeholder="VD: Sẵn sàng trình chiếu · Chào mừng Hội Thánh"
            className="w-full px-3 py-2 text-sm rounded-[9px] app-input border border-[var(--app-border)] focus:border-[var(--app-accent)] outline-none"
          />
        </div>
      </div>

      {/* Optional welcome verse */}
      <div className="grid grid-cols-1 sm:grid-cols-[minmax(0,1fr)_180px] gap-3.5">
        <div className="space-y-1.5">
          <label
            htmlFor="idle-verse-input"
            className="block text-xs font-semibold text-[var(--app-muted)]"
          >
            Câu Kinh Thánh hoặc lời chào (tùy chọn)
          </label>
          <input
            id="idle-verse-input"
            type="text"
            value={idle.verse ?? ''}
            maxLength={320}
            onChange={(e) => update({ verse: e.target.value })}
            placeholder="VD: Ngôi Lời đã trở nên xác thịt, ở giữa chúng ta..."
            className="w-full px-3 py-2 text-sm rounded-[9px] app-input border border-[var(--app-border)] focus:border-[var(--app-accent)] outline-none"
          />
        </div>
        <div className="space-y-1.5">
          <label
            htmlFor="idle-ref-input"
            className="block text-xs font-semibold text-[var(--app-muted)]"
          >
            Địa chỉ (tùy chọn)
          </label>
          <input
            id="idle-ref-input"
            type="text"
            value={idle.verseRef ?? ''}
            maxLength={80}
            onChange={(e) => update({ verseRef: e.target.value })}
            placeholder="VD: Giăng 1:14"
            className="w-full px-3 py-2 text-sm rounded-[9px] app-input border border-[var(--app-border)] focus:border-[var(--app-accent)] outline-none"
          />
        </div>
      </div>

      {/* Typography, Alignment & Colors */}
      <div className="space-y-4 pt-3 border-t border-[var(--app-border)]">
        <div className="space-y-2">
          <span className="block text-xs font-semibold text-[var(--app-muted)]">
            Phông chữ tiêu đề (kèm phông đặc biệt cho Thờ Phượng Sáng Chúa Nhật)
          </span>
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-1.5">
            {IDLE_TITLE_FONT_OPTIONS.map((opt) => {
              const selected = idle.titleFont === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => update({ titleFont: opt.id })}
                  className={`flex flex-col items-center justify-center gap-0.5 py-2 px-2 rounded-[10px] border transition-all cursor-pointer ${
                    selected
                      ? 'border-[var(--app-accent)] bg-[var(--app-accent-soft)] text-[var(--app-accent-ink)] ring-1 ring-[var(--app-accent)]/35'
                      : 'border-[var(--app-border)] bg-[var(--app-card-subtle)] text-[var(--app-text)] app-hover'
                  }`}
                >
                  <span
                    className={`${opt.sampleClass} ${
                      opt.id === 'script'
                        ? 'text-[17px] leading-tight font-bold'
                        : opt.id === 'worship'
                          ? 'text-[16px] leading-tight font-semibold'
                          : 'text-[13.5px] leading-tight font-semibold'
                    }`}
                  >
                    Chúa Nhật
                  </span>
                  <span className="text-[10.5px] text-[var(--app-muted)] font-medium whitespace-nowrap">
                    {opt.label}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">

        <div className="space-y-2">
          <div className="flex items-center justify-between text-xs">
            <label
              htmlFor="idle-scale-range"
              className="font-semibold text-[var(--app-muted)]"
            >
              Cỡ chữ tiêu đề
            </label>
            <span className="font-mono tabular-nums text-[var(--app-text)]">
              {Math.round(idle.titleSizeScale * 100)}%
            </span>
          </div>
          <input
            id="idle-scale-range"
            type="range"
            min={0.6}
            max={1.8}
            step={0.05}
            value={idle.titleSizeScale}
            onChange={(e) =>
              update({ titleSizeScale: Number.parseFloat(e.target.value) })
            }
            className="w-full accent-[var(--app-accent)]"
          />
        </div>

        <div className="space-y-2">
          <span className="block text-xs font-semibold text-[var(--app-muted)]">
            Căn lề màn chờ
          </span>
          <div className="grid grid-cols-3 gap-0.5 p-[3px] rounded-[9px] app-seg-track">
            {[
              { id: 'left' as const, label: 'Trái', Icon: AlignLeft },
              { id: 'center' as const, label: 'Giữa', Icon: AlignCenter },
              { id: 'right' as const, label: 'Phải', Icon: AlignRight },
            ].map(({ id, label, Icon }) => (
              <button
                key={id}
                type="button"
                onClick={() => update({ textAlign: id })}
                aria-label={`Căn ${label}`}
                className={`inline-flex items-center justify-center gap-1 py-1.5 text-xs font-medium rounded-[7px] transition-all cursor-pointer ${
                  idle.textAlign === id ? 'app-seg-thumb font-semibold' : 'text-[var(--app-muted)]'
                }`}
              >
                <Icon className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{label}</span>
              </button>
            ))}
          </div>
        </div>
      </div>
      </div>

      {/* Text Colors */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-[var(--app-muted)]">
              Màu tiêu đề
            </span>
            {idle.titleColor && (
              <button
                type="button"
                onClick={() => update({ titleColor: undefined })}
                className="text-[11px] font-medium app-accent-text hover:underline cursor-pointer"
              >
                Tự động
              </button>
            )}
          </div>
          <div className="flex items-center gap-1.5 flex-wrap">
            {TEXT_COLOR_SWATCHES.map((hex) => {
              const selected = idle.titleColor?.toUpperCase() === hex.toUpperCase();
              return (
                <button
                  key={hex}
                  type="button"
                  title={hex}
                  aria-label={`Chọn màu tiêu đề ${hex}`}
                  onClick={() => update({ titleColor: hex })}
                  style={{
                    backgroundColor: hex,
                    boxShadow: selected
                      ? '0 0 0 2px var(--app-card), 0 0 0 3.5px var(--app-accent)'
                      : 'inset 0 0 0 1px rgba(128,128,128,0.45)',
                  }}
                  className="w-5.5 h-5.5 rounded-full cursor-pointer transition-transform hover:scale-110"
                />
              );
            })}
            <input
              type="color"
              aria-label="Tự chọn màu tiêu đề"
              value={idle.titleColor ?? '#F6F3EC'}
              onChange={(e) => update({ titleColor: e.target.value })}
              className="w-7 h-6 rounded cursor-pointer border border-[var(--app-border)] bg-transparent p-0"
            />
          </div>
        </div>

        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-[var(--app-muted)]">
              Màu dòng phụ
            </span>
            {idle.subtitleColor && (
              <button
                type="button"
                onClick={() => update({ subtitleColor: undefined })}
                className="text-[11px] font-medium app-accent-text hover:underline cursor-pointer"
              >
                Tự động
              </button>
            )}
          </div>
          <div className="flex items-center gap-1.5 flex-wrap">
            {TEXT_COLOR_SWATCHES.map((hex) => {
              const selected = idle.subtitleColor?.toUpperCase() === hex.toUpperCase();
              return (
                <button
                  key={hex}
                  type="button"
                  title={hex}
                  aria-label={`Chọn màu dòng phụ ${hex}`}
                  onClick={() => update({ subtitleColor: hex })}
                  style={{
                    backgroundColor: hex,
                    boxShadow: selected
                      ? '0 0 0 2px var(--app-card), 0 0 0 3.5px var(--app-accent)'
                      : 'inset 0 0 0 1px rgba(128,128,128,0.45)',
                  }}
                  className="w-5.5 h-5.5 rounded-full cursor-pointer transition-transform hover:scale-110"
                />
              );
            })}
            <input
              type="color"
              aria-label="Tự chọn màu dòng phụ"
              value={idle.subtitleColor ?? '#DCE0E8'}
              onChange={(e) => update({ subtitleColor: e.target.value })}
              className="w-7 h-6 rounded cursor-pointer border border-[var(--app-border)] bg-transparent p-0"
            />
          </div>
        </div>
      </div>

      {/* Standby Background Source */}
      <div className="space-y-3 pt-3 border-t border-[var(--app-border)]">
        <span className="block text-xs font-semibold text-[var(--app-muted)]">
          Phông nền riêng cho màn chờ
        </span>
        <div className="grid grid-cols-3 gap-0.5 p-[3px] rounded-[9px] app-seg-track max-w-md">
          <button
            type="button"
            onClick={() =>
              update({ backdropId: undefined, backgroundColor: undefined })
            }
            className={`py-1.5 text-xs font-medium rounded-[7px] transition-all cursor-pointer whitespace-nowrap ${
              bgMode === 'global' ? 'app-seg-thumb font-semibold' : 'text-[var(--app-muted)]'
            }`}
          >
            Theo nền chung
          </button>
          <button
            type="button"
            onClick={() =>
              update({
                backdropId: idle.backdropId ?? globalBackdropId,
                backgroundColor: undefined,
              })
            }
            className={`py-1.5 text-xs font-medium rounded-[7px] transition-all cursor-pointer whitespace-nowrap ${
              bgMode === 'backdrop' ? 'app-seg-thumb font-semibold' : 'text-[var(--app-muted)]'
            }`}
          >
            Ảnh nền riêng
          </button>
          <button
            type="button"
            onClick={() =>
              update({
                backgroundColor: idle.backgroundColor ?? '#090B0E',
                backdropId: undefined,
              })
            }
            className={`py-1.5 text-xs font-medium rounded-[7px] transition-all cursor-pointer whitespace-nowrap ${
              bgMode === 'solid' ? 'app-seg-thumb font-semibold' : 'text-[var(--app-muted)]'
            }`}
          >
            Màu đơn sắc
          </button>
        </div>

        {bgMode === 'backdrop' && (
          <div className="space-y-3">
            <div className="grid grid-cols-3 sm:grid-cols-5 gap-2">
              {BACKDROP_OPTIONS.slice(0, 10).map((opt) => {
                const active = opt.id === idle.backdropId;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() =>
                      update({
                        backdropId: opt.id,
                        scrimOpacity: opt.defaultScrim,
                        backgroundColor: undefined,
                      })
                    }
                    className={`relative aspect-video rounded-[8px] overflow-hidden border text-left p-1.5 flex items-end cursor-pointer transition-all ${
                      active
                        ? 'border-[var(--app-accent)] ring-2 ring-[var(--app-accent)]/35'
                        : 'border-[var(--app-border)] hover:border-[var(--app-accent)]/60'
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
                      className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/15 to-transparent"
                    />
                    <span className="relative text-[10px] font-semibold text-white truncate">
                      {opt.label}
                    </span>
                  </button>
                );
              })}
            </div>
            <div className="max-w-xs space-y-1.5">
              <div className="flex items-center justify-between text-xs">
                <label
                  htmlFor="idle-scrim-range"
                  className="font-semibold text-[var(--app-muted)]"
                >
                  Độ tối lớp phủ màn chờ
                </label>
                <span className="font-mono tabular-nums text-[var(--app-text)]">
                  {effectiveScrim}%
                </span>
              </div>
              <input
                id="idle-scrim-range"
                type="range"
                min={0}
                max={85}
                step={1}
                value={effectiveScrim}
                onChange={(e) =>
                  update({ scrimOpacity: Number.parseInt(e.target.value, 10) })
                }
                className="w-full accent-[var(--app-accent)]"
              />
            </div>
          </div>
        )}

        {bgMode === 'solid' && (
          <div className="flex items-center gap-2 flex-wrap">
            {SOLID_SWATCHES.map((s) => {
              const active = idle.backgroundColor?.toUpperCase() === s.color.toUpperCase();
              return (
                <button
                  key={s.color}
                  type="button"
                  title={s.label}
                  aria-label={`Chọn màu nền ${s.label}`}
                  onClick={() => update({ backgroundColor: s.color })}
                  style={{
                    backgroundColor: s.color,
                    boxShadow: active
                      ? '0 0 0 2px var(--app-card), 0 0 0 3.5px var(--app-accent)'
                      : 'inset 0 0 0 1px rgba(128,128,128,0.45)',
                  }}
                  className="w-7 h-7 rounded-[8px] cursor-pointer transition-transform hover:scale-105"
                />
              );
            })}
            <input
              type="color"
              aria-label="Tự chọn màu nền màn chờ"
              value={idle.backgroundColor ?? '#090B0E'}
              onChange={(e) => update({ backgroundColor: e.target.value })}
              className="w-9 h-7 rounded-[7px] cursor-pointer border border-[var(--app-border)] bg-transparent p-0"
            />
          </div>
        )}
      </div>
    </section>
  );
}

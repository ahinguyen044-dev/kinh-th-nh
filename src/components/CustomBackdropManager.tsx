import { useRef, useState, type DragEvent, type FormEvent } from 'react';
import { ImagePlus, Link2, Trash2, Upload } from 'lucide-react';
import { useCustomBackdrops } from '../context/CustomBackdropContext';
import type { BackdropOption } from '../types/bible';

interface CustomBackdropManagerProps {
  selectedId?: string;
  onSelect: (option: BackdropOption) => void;
  variant?: 'default' | 'compact';
  onNotify?: (msg: string) => void;
}

export function CustomBackdropManager({
  selectedId,
  onSelect,
  variant = 'default',
  onNotify,
}: CustomBackdropManagerProps) {
  const { customOptions, addFiles, addUrl, removeBackdrop } = useCustomBackdrops();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [urlOpen, setUrlOpen] = useState(false);
  const [urlInput, setUrlInput] = useState('');
  const [labelInput, setLabelInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [dragOver, setDragOver] = useState(false);
  const [error, setError] = useState('');

  const handleFiles = async (files: FileList | File[]) => {
    setError('');
    setBusy(true);
    try {
      const added = await addFiles(files);
      if (added.length > 0) {
        onNotify?.(`Đã thêm ${added.length} hình nền vào thư viện cá nhân.`);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể tải ảnh lên.');
    } finally {
      setBusy(false);
    }
  };

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setDragOver(false);
    if (e.dataTransfer.files?.length > 0) {
      void handleFiles(e.dataTransfer.files);
    }
  };

  const handleAddUrlSubmit = (e: FormEvent) => {
    e.preventDefault();
    setError('');
    try {
      const item = addUrl(urlInput, labelInput);
      setUrlInput('');
      setLabelInput('');
      setUrlOpen(false);
      onSelect({
        id: item.id as BackdropOption['id'],
        label: item.label,
        subtitle: 'Nguồn ngoài (URL)',
        category: 'classic',
        imageUrl: item.url,
        bgClass: 'bg-[#12161E]',
        isLight: false,
        defaultScrim: item.defaultScrim,
      });
      onNotify?.(`Đã thêm hình nền "${item.label}".`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Đường dẫn ảnh không hợp lệ.');
    }
  };

  const isCompact = variant === 'compact';

  return (
    <div
      onDragOver={(e) => {
        e.preventDefault();
        setDragOver(true);
      }}
      onDragLeave={() => setDragOver(false)}
      onDrop={handleDrop}
      className={`space-y-3 rounded-xl border transition-colors ${
        dragOver
          ? 'border-[#9A7422] bg-[#9A7422]/8 dark:border-[#D4AE58] dark:bg-[#D4AE58]/10'
          : isCompact
            ? 'border-white/12 bg-white/4 p-2.5'
            : 'border-[#E5E2D9] dark:border-[#1E2430] bg-[#FDFCF9] dark:bg-[#12161F] p-4'
      }`}
    >
      <input
        ref={fileInputRef}
        type="file"
        multiple
        accept="image/png,image/jpeg,image/webp,image/gif"
        onChange={(e) => {
          if (e.target.files?.length) void handleFiles(e.target.files);
          e.target.value = '';
        }}
        className="hidden"
      />

      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3
            className={`font-semibold ${
              isCompact
                ? 'text-[11px] uppercase tracking-wider text-stone-300'
                : 'text-sm text-[#1C1D20] dark:text-[#F4F1EA]'
            }`}
          >
            Hình nền của tôi ({customOptions.length})
          </h3>
          {!isCompact && (
            <p className="text-xs text-[#62666D] dark:text-[#98A0AE] mt-0.5">
              Tải nhiều ảnh từ máy, kéo &amp; thả vào khung này, hoặc thêm từ đường dẫn ảnh (https://).
            </p>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            disabled={busy}
            onClick={() => fileInputRef.current?.click()}
            className={`inline-flex items-center gap-1.5 rounded-lg font-medium transition-colors cursor-pointer whitespace-nowrap disabled:opacity-50 ${
              isCompact
                ? 'h-7 px-2 text-[11px] border border-white/15 bg-white/10 text-stone-100 hover:bg-white/20'
                : 'h-8 px-3 text-xs bg-[#1C1D20] text-[#F7F6F2] hover:bg-[#31333A] dark:bg-[#D4AE58] dark:text-[#0D1016] dark:hover:bg-[#E0BE70]'
            }`}
          >
            <Upload className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{busy ? 'Đang tải...' : 'Tải ảnh lên'}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setUrlOpen((v) => !v);
              setError('');
            }}
            className={`inline-flex items-center gap-1.5 rounded-lg border font-medium transition-colors cursor-pointer whitespace-nowrap ${
              isCompact
                ? 'h-7 px-2 text-[11px] border-white/15 bg-white/5 text-stone-200 hover:bg-white/15'
                : 'h-8 px-3 text-xs border-[#D4CFC2] dark:border-[#2C3546] text-[#1C1D20] dark:text-[#F4F1EA] hover:bg-[#EFECE4] dark:hover:bg-[#1E2532]'
            }`}
          >
            <Link2 className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Thêm từ URL</span>
          </button>
        </div>
      </div>

      {urlOpen && (
        <form onSubmit={handleAddUrlSubmit} className="space-y-2 pt-1">
          <div className="grid grid-cols-1 sm:grid-cols-[minmax(0,1fr)_160px_auto] gap-2">
            <input
              type="url"
              required
              value={urlInput}
              onChange={(e) => setUrlInput(e.target.value)}
              placeholder="https://example.com/anh-nen.jpg"
              aria-label="Đường dẫn ảnh nền từ internet"
              className={`h-8 px-2.5 text-xs rounded-lg border outline-none ${
                isCompact
                  ? 'border-white/20 bg-black/40 text-white placeholder:text-stone-400 focus:border-amber-400'
                  : 'border-[#D4CFC2] dark:border-[#2C3546] bg-white dark:bg-[#0D1016] text-[#1C1D20] dark:text-[#F4F1EA] focus:border-[#9A7422] dark:focus:border-[#D4AE58]'
              }`}
            />
            <input
              type="text"
              value={labelInput}
              onChange={(e) => setLabelInput(e.target.value)}
              placeholder="Tên gợi nhớ (tùy chọn)"
              aria-label="Tên gợi nhớ cho ảnh nền"
              className={`h-8 px-2.5 text-xs rounded-lg border outline-none ${
                isCompact
                  ? 'border-white/20 bg-black/40 text-white placeholder:text-stone-400 focus:border-amber-400'
                  : 'border-[#D4CFC2] dark:border-[#2C3546] bg-white dark:bg-[#0D1016] text-[#1C1D20] dark:text-[#F4F1EA] focus:border-[#9A7422] dark:focus:border-[#D4AE58]'
              }`}
            />
            <button
              type="submit"
              className="h-8 px-3 rounded-lg text-xs font-medium bg-amber-500 text-stone-950 hover:bg-amber-400 cursor-pointer whitespace-nowrap"
            >
              Lưu ảnh
            </button>
          </div>
        </form>
      )}

      {error && (
        <p role="alert" className="text-xs text-rose-500 dark:text-rose-400">
          {error}
        </p>
      )}

      {customOptions.length === 0 ? (
        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          className={`w-full flex items-center justify-center gap-2 rounded-lg border border-dashed py-4 text-xs transition-colors cursor-pointer ${
            isCompact
              ? 'border-white/20 text-stone-400 hover:border-amber-400/70 hover:text-stone-200'
              : 'border-[#D4CFC2] dark:border-[#2C3546] text-[#62666D] dark:text-[#98A0AE] hover:border-[#9A7422] dark:hover:border-[#D4AE58] hover:text-[#1C1D20] dark:hover:text-[#F4F1EA]'
          }`}
        >
          <ImagePlus className="w-4 h-4" aria-hidden="true" />
          <span>Kéo thả ảnh PNG / JPG / WebP vào đây hoặc bấm để chọn từ máy</span>
        </button>
      ) : (
        <div
          className={
            isCompact
              ? 'flex gap-2 overflow-x-auto pb-1'
              : 'grid grid-cols-2 sm:grid-cols-4 gap-3'
          }
        >
          {customOptions.map((opt) => {
            const active = selectedId === opt.id;
            return (
              <div
                key={opt.id}
                className={`group relative rounded-lg overflow-hidden border transition-all ${
                  isCompact ? 'h-12 w-24 shrink-0' : 'aspect-video'
                } ${
                  active
                    ? 'border-[#9A7422] dark:border-[#D4AE58] ring-2 ring-[#9A7422]/40 dark:ring-[#D4AE58]/40'
                    : isCompact
                      ? 'border-white/20 hover:border-amber-400'
                      : 'border-[#DCD8CD] dark:border-[#242C3B] hover:border-[#9A7422]/60'
                } bg-[#12161E]`}
              >
                <button
                  type="button"
                  onClick={() => onSelect(opt)}
                  title={`Chọn hình nền ${opt.label}`}
                  className="w-full h-full text-left cursor-pointer relative block"
                >
                  {opt.imageUrl ? (
                    <img
                      src={opt.imageUrl}
                      alt={opt.label}
                      referrerPolicy="no-referrer"
                      className="absolute inset-0 w-full h-full object-cover"
                    />
                  ) : (
                    <span className="absolute inset-0 flex items-center justify-center text-[10px] text-stone-400">
                      Đang tải…
                    </span>
                  )}
                  <span
                    aria-hidden="true"
                    className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/15 to-transparent"
                  />
                  <span
                    className={`absolute inset-x-1.5 bottom-1 truncate font-medium text-white ${
                      isCompact ? 'text-[9px] leading-none' : 'text-xs leading-tight'
                    }`}
                  >
                    {opt.label}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    removeBackdrop(opt.id);
                  }}
                  aria-label={`Xóa hình nền ${opt.label}`}
                  title="Xóa ảnh nền này"
                  className="absolute top-1 right-1 p-1 rounded bg-black/65 text-white/90 hover:bg-rose-600 opacity-0 group-hover:opacity-100 focus:opacity-100 transition-opacity cursor-pointer"
                >
                  <Trash2 className="w-3 h-3" aria-hidden="true" />
                </button>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

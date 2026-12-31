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
      className={`space-y-3 rounded-[14px] border transition-colors ${
        dragOver
          ? 'border-[#007AFF] bg-[#007AFF]/[0.08] dark:border-[#0A84FF] dark:bg-[#0A84FF]/[0.12]'
          : isCompact
            ? 'border-white/[0.12] bg-white/[0.05] p-2.5'
            : 'border-black/[0.07] dark:border-white/[0.08] bg-[#F5F5F7]/70 dark:bg-[#1C1C1E]/65 p-4'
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
                : 'text-sm text-[#1D1D1F] dark:text-[#F5F5F7]'
            }`}
          >
            Hình nền của tôi ({customOptions.length})
          </h3>
          {!isCompact && (
            <p className="text-xs text-[#6E6E73] dark:text-[#A1A1A6] mt-0.5">
              Tải nhiều ảnh từ máy, kéo &amp; thả vào khung này, hoặc thêm từ đường dẫn ảnh (https://).
            </p>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            disabled={busy}
            onClick={() => fileInputRef.current?.click()}
            className={`inline-flex items-center gap-1.5 rounded-[9px] font-medium transition-colors cursor-pointer whitespace-nowrap disabled:opacity-50 ${
              isCompact
                ? 'h-7 px-2 text-[11px] border border-white/15 bg-white/10 text-stone-100 hover:bg-white/20'
                : 'h-8 px-3 text-xs bg-[#007AFF] text-white hover:bg-[#0066D6] dark:bg-[#0A84FF] dark:hover:bg-[#409CFF]'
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
            className={`inline-flex items-center gap-1.5 rounded-[9px] border font-medium transition-colors cursor-pointer whitespace-nowrap ${
              isCompact
                ? 'h-7 px-2 text-[11px] border-white/15 bg-white/5 text-stone-200 hover:bg-white/15'
                : 'h-8 px-3 text-xs border-black/[0.09] dark:border-white/[0.12] bg-white dark:bg-[#3A3A3C]/60 text-[#1D1D1F] dark:text-[#F5F5F7] hover:bg-black/[0.04] dark:hover:bg-white/[0.12]'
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
              className={`h-8 px-2.5 text-xs rounded-[8px] border outline-none ${
                isCompact
                  ? 'border-white/20 bg-black/40 text-white placeholder:text-stone-400 focus:border-[#0A84FF]'
                  : 'border-black/[0.09] dark:border-white/[0.12] bg-white dark:bg-[#1C1C1E] text-[#1D1D1F] dark:text-[#F5F5F7] focus:border-[#007AFF] dark:focus:border-[#0A84FF]'
              }`}
            />
            <input
              type="text"
              value={labelInput}
              onChange={(e) => setLabelInput(e.target.value)}
              placeholder="Tên gợi nhớ (tùy chọn)"
              aria-label="Tên gợi nhớ cho ảnh nền"
              className={`h-8 px-2.5 text-xs rounded-[8px] border outline-none ${
                isCompact
                  ? 'border-white/20 bg-black/40 text-white placeholder:text-stone-400 focus:border-[#0A84FF]'
                  : 'border-black/[0.09] dark:border-white/[0.12] bg-white dark:bg-[#1C1C1E] text-[#1D1D1F] dark:text-[#F5F5F7] focus:border-[#007AFF] dark:focus:border-[#0A84FF]'
              }`}
            />
            <button
              type="submit"
              className="h-8 px-3 rounded-[8px] text-xs font-medium bg-[#007AFF] text-white hover:bg-[#0066D6] dark:bg-[#0A84FF] dark:hover:bg-[#409CFF] cursor-pointer whitespace-nowrap"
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
          className={`w-full flex items-center justify-center gap-2 rounded-[10px] border border-dashed py-4 text-xs transition-colors cursor-pointer ${
            isCompact
              ? 'border-white/20 text-stone-400 hover:border-[#0A84FF]/70 hover:text-stone-200'
              : 'border-black/[0.14] dark:border-white/[0.16] text-[#6E6E73] dark:text-[#A1A1A6] hover:border-[#007AFF] dark:hover:border-[#0A84FF] hover:text-[#1D1D1F] dark:hover:text-[#F5F5F7]'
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
                    ? 'border-[#007AFF] dark:border-[#0A84FF] ring-2 ring-[#007AFF]/35 dark:ring-[#0A84FF]/40'
                    : isCompact
                      ? 'border-white/20 hover:border-[#0A84FF]'
                      : 'border-black/[0.08] dark:border-white/[0.12] hover:border-[#007AFF]/60'
                } bg-[#1C1C1E]`}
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

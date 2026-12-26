import { useEffect, useRef, useState, type ChangeEvent, type DragEvent } from 'react';
import { FileUp, Upload, X } from 'lucide-react';
import type { BibleTranslation, Sermon } from '../types/bible';
import { parseBibleReference } from '../utils/bibleParser';
import {
  buildSermonFromPptx,
  parsePptxBuffer,
  type ParsedPptxDeck,
} from '../utils/pptxParser';
import { compressImageBlob, saveMediaBlob } from '../utils/mediaStore';

interface PptxImportModalProps {
  open: boolean;
  translation: BibleTranslation;
  onClose: () => void;
  onImport: (sermon: Sermon) => void;
}

export function PptxImportModal({
  open,
  translation,
  onClose,
  onImport,
}: PptxImportModalProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);
  const [parsing, setParsing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [deck, setDeck] = useState<ParsedPptxDeck | null>(null);
  const [previewUrls, setPreviewUrls] = useState<Record<string, string>>({});
  const [title, setTitle] = useState('');
  const [speaker, setSpeaker] = useState('');

  useEffect(() => {
    if (!deck || deck.mediaAssets.length === 0) {
      setPreviewUrls((prev) => {
        Object.values(prev).forEach((url) => URL.revokeObjectURL(url));
        return {};
      });
      return;
    }
    const created: Record<string, string> = {};
    for (const asset of deck.mediaAssets) {
      const safeBytes = new Uint8Array(asset.bytes);
      const blob = new Blob([safeBytes], { type: asset.mime });
      created[asset.id] = URL.createObjectURL(blob);
    }
    setPreviewUrls(created);
    return () => {
      Object.values(created).forEach((url) => URL.revokeObjectURL(url));
    };
  }, [deck]);

  useEffect(() => {
    if (!open) return;
    setDragging(false);
    setParsing(false);
    setSaving(false);
    setError('');
    setDeck(null);
    setTitle('');
    setSpeaker('');
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const processFile = async (file: File) => {
    setParsing(true);
    setError('');
    try {
      const buffer = await file.arrayBuffer();
      const parsed = await parsePptxBuffer(buffer, file.name);
      setDeck(parsed);
      setTitle(parsed.title);
      setSpeaker(parsed.speaker);
    } catch (err) {
      setDeck(null);
      setError(
        err instanceof Error
          ? err.message
          : 'Không thể đọc tệp PowerPoint này.'
      );
    } finally {
      setParsing(false);
    }
  };

  const handleFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      void processFile(file);
    }
    e.target.value = '';
  };

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) {
      void processFile(file);
    }
  };

  const handleConfirmImport = async () => {
    if (!deck || saving) return;
    setSaving(true);
    setError('');
    try {
      if (deck.mediaAssets.length > 0) {
        await Promise.all(
          deck.mediaAssets.map(async (asset) => {
            const safeBytes = new Uint8Array(asset.bytes);
            const rawBlob = new Blob([safeBytes], { type: asset.mime });
            const optimized = await compressImageBlob(rawBlob);
            await saveMediaBlob(asset.id, optimized);
          })
        );
      }
      const sermon = buildSermonFromPptx(deck, title, speaker);
      onImport(sermon);
      onClose();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Không thể lưu hình nền từ tệp PowerPoint.'
      );
    } finally {
      setSaving(false);
    }
  };

  const formatRefLabel = (canonicalVi: string) => {
    const parsed = parseBibleReference(canonicalVi);
    if (!parsed) return canonicalVi;
    if (translation === 'ede') return parsed.edeCanonicalLabel;
    if (translation === 'bilingual') {
      return `${parsed.canonicalLabel} · ${parsed.edeBookName}`;
    }
    return parsed.canonicalLabel;
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="pptx-import-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 backdrop-blur-xs p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-2xl max-h-[88vh] flex flex-col rounded-2xl bg-[#FDFCF9] dark:bg-[#12161F] border border-[#E5E2D9] dark:border-[#242C3B] shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-[#ECE8DE] dark:border-[#1E2430] shrink-0">
          <div>
            <h2
              id="pptx-import-title"
              className="font-serif text-xl font-semibold text-[#1C1D20] dark:text-[#F4F1EA]"
            >
              Nhập bài giảng từ PowerPoint
            </h2>
            <p className="mt-0.5 text-xs text-[#62666D] dark:text-[#98A0AE]">
              Tự động tách trang chiếu và liên kết mọi địa chỉ Kinh Thánh tiếng Việt &amp; Ê-đê.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng"
            className="p-2 rounded-lg text-[#62666D] dark:text-[#98A0AE] hover:bg-[#EFECE4] dark:hover:bg-[#1D2432] cursor-pointer"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto px-6 py-6 space-y-5">
          {!deck ? (
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setDragging(true);
              }}
              onDragLeave={() => setDragging(false)}
              onDrop={handleDrop}
              onClick={() => inputRef.current?.click()}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  inputRef.current?.click();
                }
              }}
              className={`rounded-xl border-2 border-dashed px-6 py-14 text-center transition-colors cursor-pointer ${
                dragging
                  ? 'border-[#9A7422] bg-[#9A7422]/8 dark:border-[#D4AE58] dark:bg-[#D4AE58]/10'
                  : 'border-[#D5D1C6] dark:border-[#2B3445] hover:border-[#9A7422]/70 dark:hover:border-[#D4AE58]/70 bg-[#F7F6F2]/70 dark:bg-[#0E1219]'
              }`}
            >
              <input
                ref={inputRef}
                type="file"
                accept=".pptx,application/vnd.openxmlformats-officedocument.presentationml.presentation"
                onChange={handleFileChange}
                className="hidden"
                data-testid="pptx-file-input"
              />
              <div className="mx-auto w-12 h-12 rounded-xl bg-[#EAE6DC] dark:bg-[#1B2331] flex items-center justify-center mb-4">
                {parsing ? (
                  <Upload className="w-5 h-5 text-[#8C6719] dark:text-[#DFBE6F] animate-pulse" aria-hidden="true" />
                ) : (
                  <FileUp className="w-5 h-5 text-[#8C6719] dark:text-[#DFBE6F]" aria-hidden="true" />
                )}
              </div>
              <p className="font-serif text-base font-semibold text-[#1C1D20] dark:text-[#F4F1EA]">
                {parsing
                  ? 'Đang đọc và dò tìm địa chỉ Kinh Thánh...'
                  : 'Kéo thả tệp .pptx vào đây hoặc bấm để chọn tệp'}
              </p>
              <p className="mt-1.5 text-xs text-[#62666D] dark:text-[#98A0AE]">
                Hỗ trợ tệp PowerPoint (.pptx) tối đa 40 MB. Tệp được xử lý trực tiếp trên máy của bạn.
              </p>
            </div>
          ) : (
            <div className="space-y-5">
              {/* Quiet metadata summary */}
              <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[#ECE8DE] dark:border-[#1E2430] text-xs text-[#62666D] dark:text-[#98A0AE]">
                <span>
                  {deck.fileName} ·{' '}
                  <strong className="text-[#1C1D20] dark:text-[#F4F1EA] font-medium">
                    {deck.slides.length} trang
                  </strong>{' '}
                  ·{' '}
                  <strong className="text-[#8C6719] dark:text-[#DFBE6F] font-medium">
                    {deck.uniqueReferences.length} địa chỉ Kinh Thánh
                  </strong>
                  {deck.mediaAssets.length > 0 && (
                    <>
                      {' · '}
                      <strong className="text-[#1C1D20] dark:text-[#F4F1EA] font-medium">
                        {deck.mediaAssets.length} hình ảnh
                      </strong>
                    </>
                  )}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setDeck(null);
                    setError('');
                  }}
                  className="text-xs font-medium text-[#8C6719] dark:text-[#DFBE6F] hover:underline cursor-pointer"
                >
                  Chọn tệp khác
                </button>
              </div>

              {/* Editable title & speaker */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label
                    htmlFor="pptx-deck-title"
                    className="block text-xs font-semibold text-[#5A5E66] dark:text-[#98A0AE]"
                  >
                    Tên bài giảng
                  </label>
                  <input
                    id="pptx-deck-title"
                    type="text"
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    className="w-full px-3.5 py-2 text-sm rounded-lg bg-white dark:bg-[#0D1016] border border-[#D8D4C9] dark:border-[#2B3445] text-[#1C1D20] dark:text-[#F4F1EA] outline-none"
                  />
                </div>
                <div className="space-y-1.5">
                  <label
                    htmlFor="pptx-deck-speaker"
                    className="block text-xs font-semibold text-[#5A5E66] dark:text-[#98A0AE]"
                  >
                    Diễn giả
                  </label>
                  <input
                    id="pptx-deck-speaker"
                    type="text"
                    value={speaker}
                    onChange={(e) => setSpeaker(e.target.value)}
                    className="w-full px-3.5 py-2 text-sm rounded-lg bg-white dark:bg-[#0D1016] border border-[#D8D4C9] dark:border-[#2B3445] text-[#1C1D20] dark:text-[#F4F1EA] outline-none"
                  />
                </div>
              </div>

              {/* Slide list preview */}
              <div className="space-y-2">
                <h3 className="text-xs font-semibold text-[#5A5E66] dark:text-[#98A0AE]">
                  Xem trước các trang đã nhận diện
                </h3>
                <ol className="divide-y divide-[#ECE8DE] dark:divide-[#1E2430] border-t border-b border-[#ECE8DE] dark:border-[#1E2430] max-h-[290px] overflow-y-auto pr-1">
                  {deck.slides.map((slide) => {
                    const bgUrl = slide.style?.backgroundMediaId
                      ? previewUrls[slide.style.backgroundMediaId]
                      : undefined;
                    const hasBg = Boolean(
                      bgUrl ||
                        slide.style?.backgroundGradient ||
                        slide.style?.backgroundColor
                    );
                    return (
                      <li key={slide.index} className="py-3 flex items-start gap-3">
                        <span className="font-mono text-xs tabular-nums text-[#888C96] pt-1 w-6 shrink-0 text-right">
                          {String(slide.index).padStart(2, '0')}
                        </span>
                        {hasBg && (
                          <div
                            className="relative h-9 w-16 shrink-0 overflow-hidden rounded-md border border-[#DCD8CD] dark:border-[#2B3445]"
                            style={{
                              backgroundColor: slide.style?.backgroundColor,
                              backgroundImage: slide.style?.backgroundGradient,
                            }}
                          >
                            {bgUrl && (
                              <img
                                src={bgUrl}
                                alt=""
                                className="h-full w-full object-cover"
                              />
                            )}
                          </div>
                        )}
                        <div className="min-w-0 flex-1 space-y-1">
                          <p className="font-serif text-sm font-semibold text-[#1C1D20] dark:text-[#F4F1EA] leading-snug">
                            {slide.title}
                          </p>
                          {slide.body[0] && (
                            <p className="text-xs text-[#62666D] dark:text-[#98A0AE] line-clamp-1">
                              {slide.body[0]}
                            </p>
                          )}
                          {slide.references.length > 0 && (
                            <p className="text-xs font-medium text-[#8C6719] dark:text-[#DFBE6F]">
                              {slide.references.map(formatRefLabel).join(' · ')}
                            </p>
                          )}
                        </div>
                      </li>
                    );
                  })}
                </ol>
              </div>
            </div>
          )}

          {error && (
            <p role="alert" className="text-xs text-[#B42318] dark:text-[#F97066]">
              {error}
            </p>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-end gap-3 px-6 py-4 border-t border-[#ECE8DE] dark:border-[#1E2430] shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-sm font-medium rounded-lg text-[#4A4E57] dark:text-[#B8C0CC] hover:bg-[#EFECE4] dark:hover:bg-[#1D2432] cursor-pointer"
          >
            Hủy
          </button>
          <button
            type="button"
            disabled={!deck || saving}
            onClick={() => void handleConfirmImport()}
            className="px-5 py-2 text-sm font-medium rounded-lg bg-[#1C1D20] text-[#F7F6F2] hover:bg-[#31333A] dark:bg-[#D4AE58] dark:text-[#0D1016] dark:hover:bg-[#E0BE70] disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed whitespace-nowrap"
          >
            {saving ? 'Đang lưu hình nền...' : 'Nhập & Mở bài giảng'}
          </button>
        </div>
      </div>
    </div>
  );
}

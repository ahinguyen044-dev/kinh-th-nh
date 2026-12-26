import { useState, type FormEvent } from 'react';
import { ArrowDown, ArrowUp, Plus, Presentation, Trash2 } from 'lucide-react';
import type { BibleTranslation, ParsedReference, QueueItem } from '../types/bible';
import { getCachedVersePreview } from '../utils/bibleApi';
import { parseBibleReference } from '../utils/bibleParser';

interface QueuePanelProps {
  queue: QueueItem[];
  translation: BibleTranslation;
  onAddItem: (ref: ParsedReference, note?: string) => void;
  onMoveItem: (index: number, direction: -1 | 1) => void;
  onRemoveItem: (id: string) => void;
  onClearQueue: () => void;
  onProjectReference: (ref: ParsedReference, contextRefs: ParsedReference[]) => void;
}

export function QueuePanel({
  queue,
  translation,
  onAddItem,
  onMoveItem,
  onRemoveItem,
  onClearQueue,
  onProjectReference,
}: QueuePanelProps) {
  const [refInput, setRefInput] = useState('');
  const [noteInput, setNoteInput] = useState('');
  const [error, setError] = useState('');

  const queueParsedRefs = queue
    .map((item) => parseBibleReference(item.reference))
    .filter((r): r is ParsedReference => Boolean(r));

  const handleAdd = (e: FormEvent) => {
    e.preventDefault();
    const parsed = parseBibleReference(refInput);
    if (!parsed) {
      setError(
        'Không nhận ra địa chỉ Kinh Thánh. Ví dụ: Giăng 3:16, Y-Yôhan 3:16, Thi-thiên 23:1-6'
      );
      return;
    }
    setError('');
    onAddItem(parsed, noteInput.trim() || undefined);
    setRefInput('');
    setNoteInput('');
  };

  return (
    <div className="max-w-4xl mx-auto px-4 md:px-8 py-6 md:py-10 space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-serif text-2xl sm:text-3xl font-semibold text-[#1C1D20] dark:text-[#F4F1EA]">
            Danh sách chiếu buổi nhóm
          </h1>
          <p className="mt-1.5 text-sm text-[#62666D] dark:text-[#98A0AE]">
            Sắp xếp thứ tự các câu Kinh Thánh cần chiếu và chuyển tiếp liên tục bằng phím mũi tên.
          </p>
        </div>

        {queue.length > 0 && (
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={onClearQueue}
              className="text-xs font-medium text-[#62666D] hover:text-[#B42318] dark:text-[#98A0AE] dark:hover:text-[#F97066] cursor-pointer"
            >
              Xóa tất cả
            </button>
            <button
              type="button"
              onClick={() => {
                if (queueParsedRefs[0]) {
                  onProjectReference(queueParsedRefs[0], queueParsedRefs);
                }
              }}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-lg bg-[#1C1D20] text-[#F7F6F2] hover:bg-[#31333A] dark:bg-[#D4AE58] dark:text-[#0D1016] dark:hover:bg-[#E0BE70] transition-colors cursor-pointer whitespace-nowrap"
            >
              <Presentation className="w-4 h-4" aria-hidden="true" />
              <span>Bắt đầu chiếu</span>
            </button>
          </div>
        )}
      </div>

      {/* Add to queue form */}
      <form
        onSubmit={handleAdd}
        className="grid grid-cols-1 sm:grid-cols-[1fr_1fr_auto] gap-3 items-start bg-[#FDFCF9] dark:bg-[#12161F] border border-[#E5E2D9] dark:border-[#1E2430] rounded-xl p-4"
      >
        <div>
          <label htmlFor="queue-ref-input" className="sr-only">
            Địa chỉ Kinh Thánh
          </label>
          <input
            id="queue-ref-input"
            type="text"
            value={refInput}
            onChange={(e) => {
              setRefInput(e.target.value);
              if (error) setError('');
            }}
            placeholder="Địa chỉ (VD: Rô-ma 8:28, Y-Yôhan 3:16)"
            className="w-full px-3.5 py-2 text-sm rounded-lg bg-white dark:bg-[#0D1016] border border-[#D8D4C9] dark:border-[#2B3445] text-[#1C1D20] dark:text-[#F4F1EA] placeholder:text-[#8E929B] outline-none"
          />
        </div>
        <div>
          <label htmlFor="queue-note-input" className="sr-only">
            Ghi chú phần nhóm
          </label>
          <input
            id="queue-note-input"
            type="text"
            value={noteInput}
            onChange={(e) => setNoteInput(e.target.value)}
            placeholder="Ghi chú (VD: Đọc khai lễ)"
            className="w-full px-3.5 py-2 text-sm rounded-lg bg-white dark:bg-[#0D1016] border border-[#D8D4C9] dark:border-[#2B3445] text-[#1C1D20] dark:text-[#F4F1EA] placeholder:text-[#8E929B] outline-none"
          />
        </div>
        <button
          type="submit"
          className="inline-flex items-center justify-center gap-1.5 px-4 py-2 text-sm font-medium rounded-lg border border-[#1C1D20] text-[#1C1D20] hover:bg-[#1C1D20] hover:text-white dark:border-[#D4AE58] dark:text-[#DFBE6F] dark:hover:bg-[#D4AE58] dark:hover:text-[#0D1016] transition-colors cursor-pointer whitespace-nowrap"
        >
          <Plus className="w-4 h-4" aria-hidden="true" />
          <span>Thêm</span>
        </button>
        {error && (
          <p role="alert" className="sm:col-span-3 text-xs text-[#B42318] dark:text-[#F97066]">
            {error}
          </p>
        )}
      </form>

      {/* Queue list */}
      {queue.length === 0 ? (
        <div className="py-16 text-center border border-dashed border-[#D5D1C6] dark:border-[#2A3242] rounded-xl px-6 space-y-2">
          <p className="font-serif text-lg font-medium text-[#1C1D20] dark:text-[#F4F1EA]">
            Danh sách chiếu đang trống
          </p>
          <p className="text-sm text-[#62666D] dark:text-[#98A0AE]">
            Thêm các địa chỉ Kinh Thánh phía trên hoặc bấm biểu tượng thêm từ bài giảng.
          </p>
        </div>
      ) : (
        <ol className="divide-y divide-[#E5E2D9] dark:divide-[#1E2430] border-t border-b border-[#E5E2D9] dark:border-[#1E2430]">
          {queue.map((item, idx) => {
            const parsed = parseBibleReference(item.reference);
            const preview = parsed ? getCachedVersePreview(parsed, translation) : null;
            const displayRef = parsed
              ? translation === 'ede'
                ? parsed.edeCanonicalLabel
                : translation === 'bilingual'
                  ? `${item.reference} · ${parsed.edeBookName}`
                  : item.reference
              : item.reference;
            return (
              <li
                key={item.id}
                className="py-4 flex items-start justify-between gap-4"
              >
                <div className="flex items-start gap-4 min-w-0 flex-1">
                  <span className="font-mono text-xs tabular-nums text-[#888C96] pt-1 w-6 shrink-0">
                    {String(idx + 1).padStart(2, '0')}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      if (parsed) {
                        onProjectReference(parsed, queueParsedRefs);
                      }
                    }}
                    className="text-left min-w-0 flex-1 group cursor-pointer"
                  >
                    <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                      <span className="font-serif text-lg font-semibold text-[#1C1D20] dark:text-[#F4F1EA] group-hover:text-[#8C6719] dark:group-hover:text-[#E3C170] transition-colors">
                        {displayRef}
                      </span>
                      {item.note && (
                        <>
                          <span aria-hidden="true" className="text-xs text-[#888C96]">
                            ·
                          </span>
                          <span className="text-xs text-[#62666D] dark:text-[#98A0AE]">
                            {item.note}
                          </span>
                        </>
                      )}
                    </div>
                    {preview && (
                      <p className="mt-1 text-sm text-[#62666D] dark:text-[#929BA9] line-clamp-1">
                        {preview}
                      </p>
                    )}
                  </button>
                </div>

                <div className="flex items-center gap-1 shrink-0 pt-0.5">
                  <button
                    type="button"
                    onClick={() => {
                      if (parsed) {
                        onProjectReference(parsed, queueParsedRefs);
                      }
                    }}
                    aria-label={`Chiếu ${item.reference}`}
                    className="px-2.5 py-1.5 text-xs font-medium rounded-md text-[#8C6719] dark:text-[#DFBE6F] hover:bg-[#9A7422]/12 dark:hover:bg-[#D4AE58]/15 cursor-pointer whitespace-nowrap"
                  >
                    Chiếu
                  </button>
                  <button
                    type="button"
                    disabled={idx === 0}
                    onClick={() => onMoveItem(idx, -1)}
                    aria-label={`Chuyển ${item.reference} lên trên`}
                    className="p-1.5 rounded-md text-[#62666D] dark:text-[#98A0AE] hover:bg-[#EAE6DC] dark:hover:bg-[#1E2532] disabled:opacity-30 cursor-pointer disabled:cursor-not-allowed"
                  >
                    <ArrowUp className="w-4 h-4" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    disabled={idx === queue.length - 1}
                    onClick={() => onMoveItem(idx, 1)}
                    aria-label={`Chuyển ${item.reference} xuống dưới`}
                    className="p-1.5 rounded-md text-[#62666D] dark:text-[#98A0AE] hover:bg-[#EAE6DC] dark:hover:bg-[#1E2532] disabled:opacity-30 cursor-pointer disabled:cursor-not-allowed"
                  >
                    <ArrowDown className="w-4 h-4" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onRemoveItem(item.id)}
                    aria-label={`Xóa ${item.reference} khỏi danh sách`}
                    className="p-1.5 rounded-md text-[#62666D] dark:text-[#98A0AE] hover:text-[#B42318] hover:bg-[#FEE4E2]/50 dark:hover:text-[#F97066] dark:hover:bg-[#4A1C1A]/40 cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" aria-hidden="true" />
                  </button>
                </div>
              </li>
            );
          })}
        </ol>
      )}
    </div>
  );
}

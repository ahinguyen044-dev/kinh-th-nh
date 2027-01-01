import { useState, type FormEvent } from 'react';
import { ArrowDown, ArrowUp, Plus, Presentation, Trash2 } from 'lucide-react';
import { useVietnameseSpeech } from '../hooks/useVietnameseSpeech';
import type { BibleTranslation, ParsedReference, QueueItem } from '../types/bible';
import { getCachedVersePreview } from '../utils/bibleApi';
import { parseBibleReference } from '../utils/bibleParser';
import { parseSpokenBibleReference } from '../utils/voiceBible';
import { VoiceMicButton } from './VoiceMicButton';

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

  const voiceAdd = useVietnameseSpeech({
    continuous: false,
    onFinalTranscript: (spoken) => {
      setRefInput(spoken);
      const parsed = parseSpokenBibleReference(spoken);
      if (!parsed) {
        setError(`Chưa nhận ra địa chỉ từ "${spoken}". Ví dụ: "Rô-ma 8 câu 28"`);
        return;
      }
      setError('');
      onAddItem(parsed, noteInput.trim() || undefined);
      setRefInput('');
    },
    onError: (msg) => setError(msg),
  });

  const handleAdd = (e: FormEvent) => {
    e.preventDefault();
    const parsed = parseBibleReference(refInput) ?? parseSpokenBibleReference(refInput);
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
    <div className="w-full max-w-6xl mx-auto px-3 sm:px-4 lg:px-6 py-5 md:py-8 space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-[30px] font-bold tracking-[-0.025em] text-[#1D1D1F] dark:text-[#F5F5F7]">
            Danh sách chiếu buổi nhóm
          </h1>
          <p className="mt-1.5 text-sm text-[#6E6E73] dark:text-[#A1A1A6]">
            Sắp xếp thứ tự các câu Kinh Thánh cần chiếu và chuyển tiếp liên tục bằng phím mũi tên.
          </p>
        </div>

        {queue.length > 0 && (
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={onClearQueue}
              className="text-xs font-medium text-[#6E6E73] hover:text-[#FF3B30] dark:text-[#A1A1A6] dark:hover:text-[#FF453A] cursor-pointer"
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
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold rounded-[10px] app-accent-btn transition-colors cursor-pointer whitespace-nowrap"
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
        className="grid grid-cols-1 sm:grid-cols-[1fr_1fr_auto] gap-3 items-start app-card border rounded-[16px] p-4"
      >
        <div className="flex items-center gap-1.5">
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
            className="flex-1 min-w-0 px-3.5 py-2 text-sm rounded-[10px] bg-black/[0.045] dark:bg-white/[0.08] border border-transparent focus:border-[#007AFF]/60 focus:bg-white dark:focus:bg-[#1C1C1E] text-[#1D1D1F] dark:text-[#F5F5F7] placeholder:text-[#86868B] outline-none transition-colors"
          />
          <VoiceMicButton
            listening={voiceAdd.listening}
            supported={voiceAdd.supported}
            compact
            size="sm"
            ariaLabel="Thêm địa chỉ Kinh Thánh bằng giọng nói"
            title="Nói địa chỉ câu Kinh Thánh để thêm ngay vào danh sách"
            onClick={voiceAdd.toggle}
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
            className="w-full px-3.5 py-2 text-sm rounded-[10px] bg-black/[0.045] dark:bg-white/[0.08] border border-transparent focus:border-[#007AFF]/60 focus:bg-white dark:focus:bg-[#1C1C1E] text-[#1D1D1F] dark:text-[#F5F5F7] placeholder:text-[#86868B] outline-none transition-colors"
          />
        </div>
        <button
          type="submit"
          className="inline-flex items-center justify-center gap-1.5 px-4 py-2 text-sm font-semibold rounded-[10px] bg-[#007AFF]/[0.1] dark:bg-[#0A84FF]/[0.18] text-[#0066D6] dark:text-[#64D2FF] hover:bg-[#007AFF] hover:text-white dark:hover:bg-[#0A84FF] dark:hover:text-white transition-colors cursor-pointer whitespace-nowrap"
        >
          <Plus className="w-4 h-4" aria-hidden="true" />
          <span>Thêm</span>
        </button>
        {error && (
          <p role="alert" className="sm:col-span-3 text-xs text-[#FF3B30] dark:text-[#FF453A]">
            {error}
          </p>
        )}
      </form>

      {/* Queue list */}
      {queue.length === 0 ? (
        <div className="py-16 text-center bg-white dark:bg-[#2C2C2E] border border-black/[0.07] dark:border-white/[0.08] rounded-[16px] px-6 space-y-2 shadow-[0_1px_3px_rgba(0,0,0,0.03)]">
          <p className="text-lg font-semibold text-[#1D1D1F] dark:text-[#F5F5F7]">
            Danh sách chiếu đang trống
          </p>
          <p className="text-sm text-[#6E6E73] dark:text-[#A1A1A6]">
            Thêm các địa chỉ Kinh Thánh phía trên hoặc bấm biểu tượng thêm từ bài giảng.
          </p>
        </div>
      ) : (
        <ol className="bg-white dark:bg-[#2C2C2E] border border-black/[0.07] dark:border-white/[0.08] rounded-[16px] divide-y divide-black/[0.06] dark:divide-white/[0.08] px-5 shadow-[0_1px_3px_rgba(0,0,0,0.03)]">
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
                  <span className="font-mono text-xs tabular-nums text-[#86868B] pt-1 w-6 shrink-0">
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
                      <span className="font-serif text-lg font-semibold text-[#1D1D1F] dark:text-[#F5F5F7] group-hover:text-[#007AFF] dark:group-hover:text-[#0A84FF] transition-colors">
                        {displayRef}
                      </span>
                      {item.note && (
                        <>
                          <span aria-hidden="true" className="text-xs text-[#86868B]">
                            ·
                          </span>
                          <span className="text-xs text-[#6E6E73] dark:text-[#A1A1A6]">
                            {item.note}
                          </span>
                        </>
                      )}
                    </div>
                    {preview && (
                      <p className="mt-1 text-sm text-[#6E6E73] dark:text-[#A1A1A6] line-clamp-1">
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
                    className="px-2.5 py-1.5 text-xs font-semibold rounded-[8px] text-[#007AFF] dark:text-[#0A84FF] hover:bg-[#007AFF]/[0.1] dark:hover:bg-[#0A84FF]/[0.18] cursor-pointer whitespace-nowrap"
                  >
                    Chiếu
                  </button>
                  <button
                    type="button"
                    disabled={idx === 0}
                    onClick={() => onMoveItem(idx, -1)}
                    aria-label={`Chuyển ${item.reference} lên trên`}
                    className="p-1.5 rounded-[8px] text-[#6E6E73] dark:text-[#A1A1A6] hover:bg-black/[0.05] dark:hover:bg-white/[0.1] disabled:opacity-30 cursor-pointer disabled:cursor-not-allowed"
                  >
                    <ArrowUp className="w-4 h-4" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    disabled={idx === queue.length - 1}
                    onClick={() => onMoveItem(idx, 1)}
                    aria-label={`Chuyển ${item.reference} xuống dưới`}
                    className="p-1.5 rounded-[8px] text-[#6E6E73] dark:text-[#A1A1A6] hover:bg-black/[0.05] dark:hover:bg-white/[0.1] disabled:opacity-30 cursor-pointer disabled:cursor-not-allowed"
                  >
                    <ArrowDown className="w-4 h-4" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onRemoveItem(item.id)}
                    aria-label={`Xóa ${item.reference} khỏi danh sách`}
                    className="p-1.5 rounded-[8px] text-[#6E6E73] dark:text-[#A1A1A6] hover:text-[#FF3B30] hover:bg-[#FF3B30]/[0.08] dark:hover:text-[#FF453A] dark:hover:bg-[#FF453A]/[0.14] cursor-pointer"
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

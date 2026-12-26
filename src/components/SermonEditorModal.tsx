import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { X } from 'lucide-react';
import type { Sermon } from '../types/bible';
import { extractUniqueReferencesFromSermon } from '../utils/bibleParser';

interface SermonEditorModalProps {
  open: boolean;
  initialSermon?: Sermon | null;
  onClose: () => void;
  onSave: (data: {
    id?: string;
    title: string;
    speaker: string;
    date: string;
    mainReference: string;
    summary: string;
    content: string;
  }) => void;
}

export function SermonEditorModal({
  open,
  initialSermon,
  onClose,
  onSave,
}: SermonEditorModalProps) {
  const [title, setTitle] = useState('');
  const [speaker, setSpeaker] = useState('');
  const [date, setDate] = useState('');
  const [mainReference, setMainReference] = useState('');
  const [summary, setSummary] = useState('');
  const [content, setContent] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open) return;
    if (initialSermon) {
      setTitle(initialSermon.title);
      setSpeaker(initialSermon.speaker);
      setDate(initialSermon.date);
      setMainReference(initialSermon.mainReference);
      setSummary(initialSermon.summary);
      setContent(initialSermon.content);
    } else {
      setTitle('');
      setSpeaker('');
      setDate(
        new Intl.DateTimeFormat('vi-VN', {
          weekday: 'long',
          day: '2-digit',
          month: '2-digit',
          year: 'numeric',
        }).format(new Date())
      );
      setMainReference('');
      setSummary('');
      setContent('');
    }
    setError('');
  }, [open, initialSermon]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  const detectedRefs = useMemo(() => {
    return extractUniqueReferencesFromSermon(`${mainReference}\n${content}`);
  }, [mainReference, content]);

  if (!open) return null;

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!title.trim()) {
      setError('Vui lòng nhập tiêu đề bài giảng.');
      return;
    }
    if (!content.trim()) {
      setError('Vui lòng nhập nội dung bài giảng hoặc dàn ý.');
      return;
    }
    setError('');
    onSave({
      id: initialSermon?.id,
      title: title.trim(),
      speaker: speaker.trim() || 'Mục sư Hội Thánh',
      date: date.trim() || 'Chúa Nhật',
      mainReference: mainReference.trim(),
      summary: summary.trim(),
      content: content.trim(),
    });
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center p-4 bg-black/55 backdrop-blur-xs animate-backdrop-fade"
      role="presentation"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="sermon-editor-title"
        className="w-full max-w-2xl max-h-[90vh] flex flex-col bg-[#FDFCF9] dark:bg-[#141922] border border-[#DFDBD0] dark:border-[#242C3B] rounded-xl shadow-2xl overflow-hidden"
      >
        <div className="flex items-center justify-between px-6 py-4 border-b border-[#E5E2D9] dark:border-[#242C3B]">
          <h2
            id="sermon-editor-title"
            className="font-serif text-lg font-semibold text-[#1C1D20] dark:text-[#F4F1EA]"
          >
            {initialSermon ? 'Chỉnh sửa bài giảng' : 'Tạo bài giảng mới'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng hộp thoại"
            className="p-2 rounded-lg text-[#62666D] hover:text-[#1C1D20] hover:bg-[#ECEAE3] dark:text-[#98A0AE] dark:hover:text-[#F4F1EA] dark:hover:bg-[#1F2735] transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto px-6 py-5 space-y-4">
          {error && (
            <p
              role="alert"
              className="text-sm text-[#B42318] dark:text-[#F97066] bg-[#FEE4E2]/70 dark:bg-[#4A1C1A]/60 border border-[#FECDCA] dark:border-[#7A271A] rounded-lg px-3.5 py-2.5"
            >
              {error}
            </p>
          )}

          <div>
            <label
              htmlFor="sermon-title"
              className="block text-sm font-medium text-[#2F3238] dark:text-[#E2E6EC] mb-1.5"
            >
              Tiêu đề bài giảng
            </label>
            <input
              id="sermon-title"
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Ví dụ: Sự Bình An Trong Đấng Christ"
              className="w-full px-3.5 py-2.5 text-sm rounded-lg bg-white dark:bg-[#0D1016] border border-[#D8D4C9] dark:border-[#2B3445] text-[#1C1D20] dark:text-[#F4F1EA] placeholder:text-[#8E929B] focus:border-[#9A7422] dark:focus:border-[#D4AE58] outline-none"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label
                htmlFor="sermon-speaker"
                className="block text-sm font-medium text-[#2F3238] dark:text-[#E2E6EC] mb-1.5"
              >
                Diễn giả
              </label>
              <input
                id="sermon-speaker"
                type="text"
                value={speaker}
                onChange={(e) => setSpeaker(e.target.value)}
                placeholder="Mục sư..."
                className="w-full px-3.5 py-2.5 text-sm rounded-lg bg-white dark:bg-[#0D1016] border border-[#D8D4C9] dark:border-[#2B3445] text-[#1C1D20] dark:text-[#F4F1EA] placeholder:text-[#8E929B] outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="sermon-main-ref"
                className="block text-sm font-medium text-[#2F3238] dark:text-[#E2E6EC] mb-1.5"
              >
                Kinh Thánh nền tảng
              </label>
              <input
                id="sermon-main-ref"
                type="text"
                value={mainReference}
                onChange={(e) => setMainReference(e.target.value)}
                placeholder="Ví dụ: Giăng 3:16"
                className="w-full px-3.5 py-2.5 text-sm rounded-lg bg-white dark:bg-[#0D1016] border border-[#D8D4C9] dark:border-[#2B3445] text-[#1C1D20] dark:text-[#F4F1EA] placeholder:text-[#8E929B] outline-none"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label
                htmlFor="sermon-date"
                className="block text-sm font-medium text-[#2F3238] dark:text-[#E2E6EC] mb-1.5"
              >
                Ngày giảng
              </label>
              <input
                id="sermon-date"
                type="text"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                placeholder="Chúa Nhật, 27/12/2026"
                className="w-full px-3.5 py-2.5 text-sm rounded-lg bg-white dark:bg-[#0D1016] border border-[#D8D4C9] dark:border-[#2B3445] text-[#1C1D20] dark:text-[#F4F1EA] placeholder:text-[#8E929B] outline-none"
              />
            </div>
            <div>
              <label
                htmlFor="sermon-summary"
                className="block text-sm font-medium text-[#2F3238] dark:text-[#E2E6EC] mb-1.5"
              >
                Tóm tắt ngắn
              </label>
              <input
                id="sermon-summary"
                type="text"
                value={summary}
                onChange={(e) => setSummary(e.target.value)}
                placeholder="Mục đích hoặc ý chính..."
                className="w-full px-3.5 py-2.5 text-sm rounded-lg bg-white dark:bg-[#0D1016] border border-[#D8D4C9] dark:border-[#2B3445] text-[#1C1D20] dark:text-[#F4F1EA] placeholder:text-[#8E929B] outline-none"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="sermon-content"
              className="block text-sm font-medium text-[#2F3238] dark:text-[#E2E6EC] mb-1.5"
            >
              Nội dung bài giảng (tự động nhận diện mọi địa chỉ Kinh Thánh)
            </label>
            <textarea
              id="sermon-content"
              rows={9}
              value={content}
              onChange={(e) => setContent(e.target.value)}
              placeholder={`Ví dụ:\nI. Sự tìm kiếm trước hết\nHãy đọc Ma-thi-ơ 6:33 và Thi-thiên 119:105 để thấy sự hướng dẫn của Chúa.`}
              className="w-full px-3.5 py-3 text-sm leading-relaxed rounded-lg bg-white dark:bg-[#0D1016] border border-[#D8D4C9] dark:border-[#2B3445] text-[#1C1D20] dark:text-[#F4F1EA] placeholder:text-[#8E929B] outline-none resize-y"
            />
          </div>

          <div className="text-xs text-[#62666D] dark:text-[#98A0AE] pt-1">
            {detectedRefs.length > 0 ? (
              <p className="leading-relaxed">
                <span className="font-medium text-[#8C6719] dark:text-[#DFBE6F] tabular-nums">
                  Nhận diện {detectedRefs.length} địa chỉ:
                </span>{' '}
                {detectedRefs.map((r) => r.canonicalLabel).join(' · ')}
              </p>
            ) : (
              <p>
                Nhập địa chỉ dạng <span className="font-medium">Giăng 3:16</span>,{' '}
                <span className="font-medium">Thi-thiên 23:1-6</span>,{' '}
                <span className="font-medium">Rô-ma 8:28</span> để ứng dụng tự tạo liên kết chiếu toàn màn hình.
              </p>
            )}
          </div>

          <div className="flex items-center justify-end gap-3 pt-3 border-t border-[#E5E2D9] dark:border-[#242C3B]">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-sm font-medium rounded-lg text-[#4A4E57] hover:bg-[#ECEAE3] dark:text-[#B8C0CC] dark:hover:bg-[#1F2735] transition-colors cursor-pointer"
            >
              Hủy
            </button>
            <button
              type="submit"
              className="px-5 py-2 text-sm font-medium rounded-lg bg-[#1C1D20] text-[#F7F6F2] hover:bg-[#31333A] dark:bg-[#D4AE58] dark:text-[#0D1016] dark:hover:bg-[#E0BE70] transition-colors cursor-pointer"
            >
              Lưu bài giảng
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

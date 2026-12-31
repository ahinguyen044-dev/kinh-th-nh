import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';
import { BACKDROP_OPTIONS } from '../data/backdrops';
import type {
  BackdropId,
  Hymn,
  HymnCategory,
  HymnLanguage,
} from '../types/bible';
import {
  HYMN_CATEGORY_LABELS,
  parseRawLyricsToSections,
  sectionsToRawLyrics,
} from '../utils/hymns';

interface HymnEditorModalProps {
  open: boolean;
  initialHymn: Hymn | null;
  onClose: () => void;
  onSave: (data: {
    id?: string;
    number?: string;
    title: string;
    subtitle?: string;
    language: HymnLanguage;
    category: HymnCategory;
    author?: string;
    scriptureRef?: string;
    sections: Hymn['sections'];
    defaultBackdropId?: BackdropId;
  }) => void;
}

const CATEGORIES: HymnCategory[] = [
  'worship',
  'praise',
  'grace',
  'holiday',
  'thanksgiving',
];

export function HymnEditorModal({
  open,
  initialHymn,
  onClose,
  onSave,
}: HymnEditorModalProps) {
  const [number, setNumber] = useState('');
  const [title, setTitle] = useState('');
  const [subtitle, setSubtitle] = useState('');
  const [language, setLanguage] = useState<HymnLanguage>('vi');
  const [category, setCategory] = useState<HymnCategory>('worship');
  const [author, setAuthor] = useState('');
  const [scriptureRef, setScriptureRef] = useState('');
  const [backdropId, setBackdropId] = useState<BackdropId>('worship-light');
  const [rawLyrics, setRawLyrics] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open) return;
    if (initialHymn) {
      setNumber(initialHymn.number ?? '');
      setTitle(initialHymn.title);
      setSubtitle(initialHymn.subtitle ?? '');
      setLanguage(initialHymn.language);
      setCategory(initialHymn.category);
      setAuthor(initialHymn.author ?? '');
      setScriptureRef(initialHymn.scriptureRef ?? '');
      setBackdropId(initialHymn.defaultBackdropId ?? 'worship-light');
      setRawLyrics(sectionsToRawLyrics(initialHymn.sections));
    } else {
      setNumber('');
      setTitle('');
      setSubtitle('');
      setLanguage('vi');
      setCategory('worship');
      setAuthor('');
      setScriptureRef('');
      setBackdropId('worship-light');
      setRawLyrics(
        'Câu 1:\n\n\nĐiệp khúc:\n\n\nCâu 2:\n'
      );
    }
    setError('');
  }, [open, initialHymn]);

  if (!open) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanTitle = title.trim();
    if (!cleanTitle) {
      setError('Vui lòng nhập tên bài hát.');
      return;
    }
    const sections = parseRawLyricsToSections(rawLyrics);
    if (sections.length === 0) {
      setError('Vui lòng nhập ít nhất một câu lời bài hát.');
      return;
    }
    onSave({
      id: initialHymn?.id,
      number: number.trim() || undefined,
      title: cleanTitle,
      subtitle: subtitle.trim() || undefined,
      language,
      category,
      author: author.trim() || undefined,
      scriptureRef: scriptureRef.trim() || undefined,
      sections,
      defaultBackdropId: backdropId,
    });
    onClose();
  };

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label={initialHymn ? 'Chỉnh sửa bài Thánh ca' : 'Thêm bài Thánh ca mới'}
      className="fixed inset-0 z-[90] flex items-center justify-center bg-black/45 backdrop-blur-sm p-4"
    >
      <div className="w-full max-w-2xl max-h-[90vh] flex flex-col rounded-[18px] bg-white/95 dark:bg-[#2C2C2E]/95 backdrop-blur-2xl border border-black/[0.09] dark:border-white/[0.12] shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-6 py-4 border-b border-black/[0.07] dark:border-white/[0.08]">
          <h2 className="font-serif text-xl font-semibold text-[#1D1D1F] dark:text-[#F5F5F7]">
            {initialHymn ? 'Chỉnh sửa bài Thánh ca' : 'Thêm bài Thánh ca mới'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng"
            className="p-1.5 rounded-full text-[#6E6E73] hover:bg-black/[0.06] dark:text-[#A1A1A6] dark:hover:bg-white/[0.10] cursor-pointer"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto px-6 py-5 space-y-4">
          {error && (
            <div className="px-3.5 py-2.5 text-sm rounded-lg bg-rose-50 dark:bg-rose-950/50 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-800/60">
              {error}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
            <div>
              <label className="block text-xs font-medium text-[#6E6E73] dark:text-[#A1A1A6] mb-1">
                Số bài (VD: TC 43)
              </label>
              <input
                type="text"
                value={number}
                onChange={(e) => setNumber(e.target.value)}
                placeholder="TC / KMK..."
                className="w-full px-3 py-2 text-sm rounded-[10px] bg-black/[0.04] dark:bg-white/[0.07] border border-black/[0.08] dark:border-white/[0.10] text-[#1D1D1F] dark:text-[#F5F5F7] outline-none focus:border-[#007AFF] dark:focus:border-[#0A84FF]"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-[#6E6E73] dark:text-[#A1A1A6] mb-1">
                Tên bài hát *
              </label>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="VD: Thành Tín Chúa Rất Lớn Thay"
                className="w-full px-3 py-2 text-sm rounded-[10px] bg-black/[0.04] dark:bg-white/[0.07] border border-black/[0.08] dark:border-white/[0.10] text-[#1D1D1F] dark:text-[#F5F5F7] outline-none focus:border-[#007AFF] dark:focus:border-[#0A84FF]"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
            <div>
              <label className="block text-xs font-medium text-[#6E6E73] dark:text-[#A1A1A6] mb-1">
                Ngôn ngữ
              </label>
              <select
                value={language}
                onChange={(e) => setLanguage(e.target.value as HymnLanguage)}
                className="w-full px-3 py-2 text-sm rounded-[10px] bg-black/[0.04] dark:bg-white/[0.07] border border-black/[0.08] dark:border-white/[0.10] text-[#1D1D1F] dark:text-[#F5F5F7] outline-none focus:border-[#007AFF] dark:focus:border-[#0A84FF]"
              >
                <option value="vi">Tiếng Việt</option>
                <option value="ede">Tiếng Ê-đê</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#6E6E73] dark:text-[#A1A1A6] mb-1">
                Đề tài
              </label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as HymnCategory)}
                className="w-full px-3 py-2 text-sm rounded-[10px] bg-black/[0.04] dark:bg-white/[0.07] border border-black/[0.08] dark:border-white/[0.10] text-[#1D1D1F] dark:text-[#F5F5F7] outline-none focus:border-[#007AFF] dark:focus:border-[#0A84FF]"
              >
                {CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {HYMN_CATEGORY_LABELS[cat]}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#6E6E73] dark:text-[#A1A1A6] mb-1">
                Hình nền chiếu mặc định
              </label>
              <select
                value={backdropId}
                onChange={(e) => setBackdropId(e.target.value as BackdropId)}
                className="w-full px-3 py-2 text-sm rounded-[10px] bg-black/[0.04] dark:bg-white/[0.07] border border-black/[0.08] dark:border-white/[0.10] text-[#1D1D1F] dark:text-[#F5F5F7] outline-none focus:border-[#007AFF] dark:focus:border-[#0A84FF]"
              >
                {BACKDROP_OPTIONS.map((opt) => (
                  <option key={opt.id} value={opt.id}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label className="block text-xs font-medium text-[#6E6E73] dark:text-[#A1A1A6] mb-1">
                Phụ đề / Nghĩa tiếng Việt
              </label>
              <input
                type="text"
                value={subtitle}
                onChange={(e) => setSubtitle(e.target.value)}
                placeholder="VD: Great Is Thy Faithfulness"
                className="w-full px-3 py-2 text-sm rounded-[10px] bg-black/[0.04] dark:bg-white/[0.07] border border-black/[0.08] dark:border-white/[0.10] text-[#1D1D1F] dark:text-[#F5F5F7] outline-none focus:border-[#007AFF] dark:focus:border-[#0A84FF]"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#6E6E73] dark:text-[#A1A1A6] mb-1">
                Tác giả / Câu Kinh Thánh liên kết
              </label>
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="text"
                  value={author}
                  onChange={(e) => setAuthor(e.target.value)}
                  placeholder="Tác giả"
                  className="w-full px-3 py-2 text-sm rounded-[10px] bg-black/[0.04] dark:bg-white/[0.07] border border-black/[0.08] dark:border-white/[0.10] text-[#1D1D1F] dark:text-[#F5F5F7] outline-none focus:border-[#007AFF] dark:focus:border-[#0A84FF]"
                />
                <input
                  type="text"
                  value={scriptureRef}
                  onChange={(e) => setScriptureRef(e.target.value)}
                  placeholder="VD: Thi-thiên 23:1"
                  className="w-full px-3 py-2 text-sm rounded-[10px] bg-black/[0.04] dark:bg-white/[0.07] border border-black/[0.08] dark:border-white/[0.10] text-[#1D1D1F] dark:text-[#F5F5F7] outline-none focus:border-[#007AFF] dark:focus:border-[#0A84FF]"
                />
              </div>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-[#6E6E73] dark:text-[#A1A1A6] mb-1">
              Lời bài hát * (mỗi đoạn cách nhau 1 dòng trống để tự tách slide; ghi &quot;Câu 1:&quot;, &quot;Điệp khúc:&quot;…)
            </label>
            <textarea
              value={rawLyrics}
              onChange={(e) => setRawLyrics(e.target.value)}
              rows={10}
              className="w-full px-3.5 py-2.5 text-sm leading-relaxed rounded-[10px] bg-black/[0.04] dark:bg-white/[0.07] border border-black/[0.08] dark:border-white/[0.10] text-[#1D1D1F] dark:text-[#F5F5F7] outline-none focus:border-[#007AFF] dark:focus:border-[#0A84FF] font-serif"
            />
          </div>

          <div className="flex items-center justify-end gap-2.5 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-sm font-medium rounded-[9px] text-[#6E6E73] dark:text-[#A1A1A6] hover:bg-black/[0.05] dark:hover:bg-white/[0.08] cursor-pointer"
            >
              Hủy
            </button>
            <button
              type="submit"
              className="px-5 py-2 text-sm font-medium rounded-[9px] bg-[#007AFF] text-white hover:bg-[#0066D6] dark:bg-[#0A84FF] dark:hover:bg-[#409CFF] cursor-pointer"
            >
              {initialHymn ? 'Lưu thay đổi' : 'Thêm bài hát'}
            </button>
          </div>
        </form>
      </div>
    </div>,
    document.body
  );
}

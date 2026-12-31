import { useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Upload, X } from 'lucide-react';
import type { Hymn, HymnCategory, HymnLanguage } from '../types/bible';
import { HYMN_CATEGORY_LABELS, parseBulkHymns } from '../utils/hymns';

interface HymnBulkImportModalProps {
  open: boolean;
  onClose: () => void;
  onImport: (hymns: Hymn[]) => void;
}

const SAMPLE_FORMAT = `KMK 125 | Bi Mni Anăn Yêsu | Cảm tạ danh Chúa Yêsu
Câu 1:
Aê Diê dôk mbĭt hŏng drei, Amen.
Bi mni kơ Aê Diê leh anăn lač jăk.

Điệp khúc:
Bi mni anăn Khua Yang Yêsu!
---
KMK 176 | Tên bài tiếp theo | Phụ đề
Câu 1:
Dòng 1 lời bài hát...
Dòng 2 lời bài hát...`;

export function HymnBulkImportModal({
  open,
  onClose,
  onImport,
}: HymnBulkImportModalProps) {
  const [rawText, setRawText] = useState('');
  const [defaultLanguage, setDefaultLanguage] = useState<HymnLanguage>('ede');
  const [defaultCategory, setDefaultCategory] = useState<HymnCategory>('worship');
  const [error, setError] = useState('');
  const fileRef = useRef<HTMLInputElement>(null);

  const previewHymns = useMemo(
    () => parseBulkHymns(rawText, defaultLanguage, defaultCategory),
    [rawText, defaultLanguage, defaultCategory]
  );

  if (!open) return null;

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const text = await file.text();
      setRawText(text);
      setError('');
    } catch {
      setError('Không đọc được tệp này. Hãy dùng tệp .txt hoặc .json mã hóa UTF-8.');
    }
  };

  const handleConfirm = () => {
    if (previewHymns.length === 0) {
      setError('Chưa nhận diện được bài hát nào. Hãy kiểm tra lại định dạng.');
      return;
    }
    onImport(previewHymns);
    setRawText('');
    setError('');
    onClose();
  };

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Nhập hàng loạt bài hát Thánh ca"
      className="fixed inset-0 z-[95] flex items-center justify-center bg-black/45 backdrop-blur-sm p-4"
    >
      <div className="w-full max-w-2xl max-h-[90vh] flex flex-col rounded-[18px] bg-white/95 dark:bg-[#2C2C2E]/95 backdrop-blur-2xl border border-black/[0.09] dark:border-white/[0.12] shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-6 py-4 border-b border-black/[0.07] dark:border-white/[0.08]">
          <div>
            <h2 className="font-serif text-xl font-semibold text-[#1D1D1F] dark:text-[#F5F5F7]">
              Nhập hàng loạt Thánh ca (.txt / .json)
            </h2>
            <p className="text-xs text-[#6E6E73] dark:text-[#A1A1A6] mt-0.5">
              Dán hoặc tải cả quyển sách hát Ê-đê / Việt để thêm nhanh cùng lúc
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng"
            className="p-1.5 rounded-full text-[#6E6E73] hover:bg-black/[0.06] dark:text-[#A1A1A6] dark:hover:bg-white/[0.10] cursor-pointer"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-6 py-5 space-y-4">
          {error && (
            <div className="px-3.5 py-2.5 text-sm rounded-lg bg-rose-50 dark:bg-rose-950/50 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-800/60">
              {error}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-medium text-[#6E6E73] dark:text-[#A1A1A6] mb-1">
                Ngôn ngữ mặc định
              </label>
              <select
                value={defaultLanguage}
                onChange={(e) => setDefaultLanguage(e.target.value as HymnLanguage)}
                className="w-full px-3 py-2 text-sm rounded-[10px] bg-black/[0.04] dark:bg-white/[0.07] border border-black/[0.08] dark:border-white/[0.10] text-[#1D1D1F] dark:text-[#F5F5F7] outline-none focus:border-[#007AFF] dark:focus:border-[#0A84FF]"
              >
                <option value="ede">Tiếng Ê-đê</option>
                <option value="vi">Tiếng Việt</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-[#6E6E73] dark:text-[#A1A1A6] mb-1">
                Đề tài mặc định
              </label>
              <select
                value={defaultCategory}
                onChange={(e) => setDefaultCategory(e.target.value as HymnCategory)}
                className="w-full px-3 py-2 text-sm rounded-[10px] bg-black/[0.04] dark:bg-white/[0.07] border border-black/[0.08] dark:border-white/[0.10] text-[#1D1D1F] dark:text-[#F5F5F7] outline-none focus:border-[#007AFF] dark:focus:border-[#0A84FF]"
              >
                {(Object.keys(HYMN_CATEGORY_LABELS) as HymnCategory[]).map((cat) => (
                  <option key={cat} value={cat}>
                    {HYMN_CATEGORY_LABELS[cat]}
                  </option>
                ))}
              </select>
            </div>
            <div className="flex items-end">
              <input
                ref={fileRef}
                type="file"
                accept=".txt,.json,text/plain,application/json"
                onChange={(e) => void handleFileChange(e)}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => fileRef.current?.click()}
                className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 text-sm font-medium rounded-[10px] border border-black/[0.09] dark:border-white/[0.12] bg-white dark:bg-[#3A3A3C]/60 text-[#1D1D1F] dark:text-[#F5F5F7] hover:border-[#007AFF] cursor-pointer"
              >
                <Upload className="w-4 h-4" aria-hidden="true" />
                <span>Chọn tệp</span>
              </button>
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between gap-2 mb-1">
              <label className="text-xs font-medium text-[#6E6E73] dark:text-[#A1A1A6]">
                Nội dung (ngăn cách mỗi bài bằng dòng <code className="font-mono">---</code>, hoặc dán JSON)
              </label>
              <button
                type="button"
                onClick={() => setRawText(SAMPLE_FORMAT)}
                className="text-xs font-medium text-[#007AFF] dark:text-[#0A84FF] hover:underline cursor-pointer"
              >
                Chèn mẫu
              </button>
            </div>
            <textarea
              value={rawText}
              onChange={(e) => {
                setRawText(e.target.value);
                setError('');
              }}
              rows={9}
              placeholder={SAMPLE_FORMAT}
              className="w-full px-3.5 py-2.5 text-sm leading-relaxed rounded-[10px] bg-black/[0.04] dark:bg-white/[0.07] border border-black/[0.08] dark:border-white/[0.10] text-[#1D1D1F] dark:text-[#F5F5F7] outline-none focus:border-[#007AFF] dark:focus:border-[#0A84FF] font-mono"
            />
          </div>

          <div className="rounded-[10px] bg-[#007AFF]/[0.08] dark:bg-[#0A84FF]/[0.14] border border-[#007AFF]/[0.18] dark:border-[#0A84FF]/[0.24] px-4 py-2.5 flex items-center justify-between text-xs">
            <span className="text-[#3A3A3C] dark:text-[#D1D1D6]">
              Đã nhận diện:{' '}
              <strong className="text-[#1D1D1F] dark:text-[#F5F5F7]">
                {previewHymns.length} bài hát
              </strong>
            </span>
            {previewHymns.length > 0 && (
              <span className="truncate max-w-[300px] text-[#007AFF] dark:text-[#64D2FF]">
                {previewHymns
                  .slice(0, 3)
                  .map((h) => h.title)
                  .join(', ')}
                {previewHymns.length > 3 ? '…' : ''}
              </span>
            )}
          </div>

          <div className="flex items-center justify-end gap-2.5 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-sm font-medium rounded-[9px] text-[#6E6E73] dark:text-[#A1A1A6] hover:bg-black/[0.05] dark:hover:bg-white/[0.08] cursor-pointer"
            >
              Hủy
            </button>
            <button
              type="button"
              disabled={previewHymns.length === 0}
              onClick={handleConfirm}
              className="px-5 py-2 text-sm font-medium rounded-[9px] bg-[#007AFF] text-white hover:bg-[#0066D6] disabled:opacity-40 dark:bg-[#0A84FF] dark:hover:bg-[#409CFF] cursor-pointer disabled:cursor-not-allowed"
            >
              Nhập {previewHymns.length > 0 ? `${previewHymns.length} bài` : ''}
            </button>
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
}

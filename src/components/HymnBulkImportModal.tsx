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
      className="fixed inset-0 z-[95] flex items-center justify-center bg-black/55 backdrop-blur-sm p-4"
    >
      <div className="w-full max-w-2xl max-h-[90vh] flex flex-col rounded-2xl bg-[#FCFBF8] dark:bg-[#141821] border border-[#E5E2D9] dark:border-[#242B38] shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-6 py-4 border-b border-[#E5E2D9] dark:border-[#242B38]">
          <div>
            <h2 className="font-serif text-xl font-semibold text-[#1C1D20] dark:text-[#F4F1EA]">
              Nhập hàng loạt Thánh ca (.txt / .json)
            </h2>
            <p className="text-xs text-[#62666D] dark:text-[#98A0AE] mt-0.5">
              Dán hoặc tải cả quyển sách hát Ê-đê / Việt để thêm nhanh cùng lúc
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng"
            className="p-1.5 rounded-lg text-[#62666D] hover:bg-[#ECEAE3] dark:hover:bg-[#1F2633] cursor-pointer"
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
              <label className="block text-xs font-medium text-[#62666D] dark:text-[#98A0AE] mb-1">
                Ngôn ngữ mặc định
              </label>
              <select
                value={defaultLanguage}
                onChange={(e) => setDefaultLanguage(e.target.value as HymnLanguage)}
                className="w-full px-3 py-2 text-sm rounded-lg bg-white dark:bg-[#0D1016] border border-[#DDD9CE] dark:border-[#2A3242] outline-none focus:border-[#9A7422]"
              >
                <option value="ede">Tiếng Ê-đê</option>
                <option value="vi">Tiếng Việt</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-[#62666D] dark:text-[#98A0AE] mb-1">
                Đề tài mặc định
              </label>
              <select
                value={defaultCategory}
                onChange={(e) => setDefaultCategory(e.target.value as HymnCategory)}
                className="w-full px-3 py-2 text-sm rounded-lg bg-white dark:bg-[#0D1016] border border-[#DDD9CE] dark:border-[#2A3242] outline-none focus:border-[#9A7422]"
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
                className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 text-sm font-medium rounded-lg border border-[#DDD9CE] dark:border-[#2A3242] bg-white dark:bg-[#0D1016] hover:border-[#9A7422] cursor-pointer"
              >
                <Upload className="w-4 h-4" aria-hidden="true" />
                <span>Chọn tệp</span>
              </button>
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between gap-2 mb-1">
              <label className="text-xs font-medium text-[#62666D] dark:text-[#98A0AE]">
                Nội dung (ngăn cách mỗi bài bằng dòng <code className="font-mono">---</code>, hoặc dán JSON)
              </label>
              <button
                type="button"
                onClick={() => setRawText(SAMPLE_FORMAT)}
                className="text-xs font-medium text-[#9A7422] dark:text-[#D4AE58] hover:underline cursor-pointer"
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
              className="w-full px-3.5 py-2.5 text-sm leading-relaxed rounded-lg bg-white dark:bg-[#0D1016] border border-[#DDD9CE] dark:border-[#2A3242] outline-none focus:border-[#9A7422] font-mono"
            />
          </div>

          <div className="rounded-lg bg-[#F3EEE1]/70 dark:bg-[#1A202D] border border-[#E5DEC9] dark:border-[#2A3242] px-4 py-2.5 flex items-center justify-between text-xs">
            <span className="text-[#4A4E55] dark:text-[#C4CAD4]">
              Đã nhận diện:{' '}
              <strong className="text-[#1C1D20] dark:text-[#F4F1EA]">
                {previewHymns.length} bài hát
              </strong>
            </span>
            {previewHymns.length > 0 && (
              <span className="truncate max-w-[300px] text-[#7D5C16] dark:text-[#E3C170]">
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
              className="px-4 py-2 text-sm font-medium rounded-lg border border-[#DDD9CE] dark:border-[#2A3242] text-[#62666D] dark:text-[#98A0AE] hover:bg-[#ECEAE3] dark:hover:bg-[#1F2633] cursor-pointer"
            >
              Hủy
            </button>
            <button
              type="button"
              disabled={previewHymns.length === 0}
              onClick={handleConfirm}
              className="px-5 py-2 text-sm font-medium rounded-lg bg-[#1C1D20] text-[#F7F6F2] hover:bg-[#31333A] disabled:opacity-40 dark:bg-[#D4AE58] dark:text-[#0D1016] dark:hover:bg-[#E0BE70] cursor-pointer disabled:cursor-not-allowed"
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

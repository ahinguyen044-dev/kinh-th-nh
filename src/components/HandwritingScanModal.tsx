import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ClipboardEvent as ReactClipboardEvent,
  type DragEvent,
} from 'react';
import {
  AlertCircle,
  BookOpen,
  Camera,
  Check,
  Copy,
  Download,
  FilePlus2,
  FileSpreadsheet,
  FileText,
  ImagePlus,
  Loader2,
  RotateCw,
  ScanText,
  Table2,
  Trash2,
  X,
} from 'lucide-react';
import { extractUniqueReferencesFromSermon } from '../utils/bibleParser';
import {
  buildBorderedXlsxBuffer,
  buildSafeExcelFilename,
} from '../utils/excelExporter';
import {
  ALLOWED_OCR_MIME_TYPES,
  countWords,
  isAllowedOcrMimeType,
  MAX_OCR_IMAGE_BYTES,
  parseDataUrlImage,
  suggestSermonTitleFromText,
  tablesToPlainText,
  tableToCsv,
  tableToTsv,
  type HandwritingFormatMode,
  type HandwritingLanguageMode,
  type OcrTable,
} from '../utils/handwritingOcr';
import { OcrTableEditor } from './OcrTableEditor';

export interface HandwritingScanCreatePayload {
  title: string;
  mainReference: string;
  content: string;
}

interface HandwritingScanModalProps {
  open: boolean;
  mode?: 'standalone' | 'insert';
  onClose: () => void;
  onCreateSermon?: (data: HandwritingScanCreatePayload) => void;
  onInsertText?: (text: string, detectedMainRef?: string) => void;
}

const MAX_RESIZE_DIMENSION = 2000;
const RESIZE_THRESHOLD_BYTES = 1.6 * 1024 * 1024;
const ACCEPT_ATTR = ALLOWED_OCR_MIME_TYPES.join(',');

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result);
      } else {
        reject(new Error('Không thể đọc tệp ảnh.'));
      }
    };
    reader.onerror = () => reject(new Error('Không thể đọc tệp ảnh.'));
    reader.readAsDataURL(file);
  });
}

function loadHtmlImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Trình duyệt không giải mã được ảnh này.'));
    img.src = src;
  });
}

async function optimizeImageDataUrl(
  rawDataUrl: string,
  mimeType: string,
  byteSize: number
): Promise<{ dataUrl: string; mimeType: string; byteSize: number }> {
  // Let browser-unfriendly formats (e.g. HEIC) pass straight through to the server
  if (mimeType === 'image/heic' || mimeType === 'image/heif' || mimeType === 'image/gif') {
    return { dataUrl: rawDataUrl, mimeType, byteSize };
  }
  try {
    const img = await loadHtmlImage(rawDataUrl);
    const maxSide = Math.max(img.naturalWidth, img.naturalHeight);
    const needsResize = maxSide > MAX_RESIZE_DIMENSION || byteSize > RESIZE_THRESHOLD_BYTES;
    if (!needsResize) {
      return { dataUrl: rawDataUrl, mimeType, byteSize };
    }
    const scale = maxSide > MAX_RESIZE_DIMENSION ? MAX_RESIZE_DIMENSION / maxSide : 1;
    const width = Math.max(1, Math.round(img.naturalWidth * scale));
    const height = Math.max(1, Math.round(img.naturalHeight * scale));
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return { dataUrl: rawDataUrl, mimeType, byteSize };
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, width, height);
    ctx.drawImage(img, 0, 0, width, height);
    const compressedUrl = canvas.toDataURL('image/jpeg', 0.88);
    const parsed = parseDataUrlImage(compressedUrl);
    if (parsed.ok && parsed.value.byteSize < byteSize) {
      return {
        dataUrl: compressedUrl,
        mimeType: parsed.value.mimeType,
        byteSize: parsed.value.byteSize,
      };
    }
    return { dataUrl: rawDataUrl, mimeType, byteSize };
  } catch {
    return { dataUrl: rawDataUrl, mimeType, byteSize };
  }
}

async function rotateDataUrl90(dataUrl: string): Promise<string | null> {
  try {
    const img = await loadHtmlImage(dataUrl);
    const canvas = document.createElement('canvas');
    canvas.width = img.naturalHeight;
    canvas.height = img.naturalWidth;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.translate(canvas.width / 2, canvas.height / 2);
    ctx.rotate(Math.PI / 2);
    ctx.drawImage(img, -img.naturalWidth / 2, -img.naturalHeight / 2);
    return canvas.toDataURL('image/jpeg', 0.9);
  } catch {
    return null;
  }
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function HandwritingScanModal({
  open,
  mode = 'standalone',
  onClose,
  onCreateSermon,
  onInsertText,
}: HandwritingScanModalProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const cameraInputRef = useRef<HTMLInputElement | null>(null);

  const [imageDataUrl, setImageDataUrl] = useState<string | null>(null);
  const [imageBase64, setImageBase64] = useState<string | null>(null);
  const [imageMimeType, setImageMimeType] = useState<string | null>(null);
  const [imageName, setImageName] = useState<string>('');
  const [imageBytes, setImageBytes] = useState<number>(0);

  const [language, setLanguage] = useState<HandwritingLanguageMode>('auto');
  const [format, setFormat] = useState<HandwritingFormatMode>('sermon');
  const [isDragging, setIsDragging] = useState(false);
  const [isPreparing, setIsPreparing] = useState(false);
  const [isScanning, setIsScanning] = useState(false);
  const [error, setError] = useState('');
  const [resultText, setResultText] = useState('');
  const [tables, setTables] = useState<OcrTable[]>([]);
  const [activeTableIndex, setActiveTableIndex] = useState(0);
  const [resultView, setResultView] = useState<'text' | 'table'>('text');
  const [copied, setCopied] = useState(false);
  const [exportingXlsx, setExportingXlsx] = useState(false);
  const [hasScanned, setHasScanned] = useState(false);

  const clearImage = useCallback(() => {
    setImageDataUrl(null);
    setImageBase64(null);
    setImageMimeType(null);
    setImageName('');
    setImageBytes(0);
    setError('');
    setHasScanned(false);
    if (fileInputRef.current) fileInputRef.current.value = '';
    if (cameraInputRef.current) cameraInputRef.current.value = '';
  }, []);

  const loadImageFile = useCallback(async (file: File) => {
    setError('');
    const detectedMime = (file.type || '').toLowerCase();
    if (!isAllowedOcrMimeType(detectedMime)) {
      setError('Định dạng ảnh chưa hỗ trợ. Vui lòng chọn JPG, PNG, WebP, HEIC hoặc GIF.');
      return;
    }
    if (file.size > 20 * 1024 * 1024) {
      setError('Ảnh gốc quá lớn (trên 20 MB). Vui lòng chọn ảnh nhẹ hơn.');
      return;
    }
    setIsPreparing(true);
    try {
      const rawDataUrl = await readFileAsDataUrl(file);
      const parsedRaw = parseDataUrlImage(rawDataUrl);
      if (!parsedRaw.ok) {
        setError(parsedRaw.error);
        return;
      }
      const optimized = await optimizeImageDataUrl(
        rawDataUrl,
        parsedRaw.value.mimeType,
        parsedRaw.value.byteSize
      );
      const parsedOpt = parseDataUrlImage(optimized.dataUrl);
      if (!parsedOpt.ok) {
        setError(parsedOpt.error);
        return;
      }
      if (parsedOpt.value.byteSize > MAX_OCR_IMAGE_BYTES) {
        setError('Ảnh sau khi xử lý vẫn vượt quá 8 MB. Vui lòng chụp hoặc chọn ảnh nhỏ hơn.');
        return;
      }
      setImageDataUrl(optimized.dataUrl);
      setImageBase64(parsedOpt.value.imageBase64);
      setImageMimeType(parsedOpt.value.mimeType);
      setImageName(file.name || 'anh-viet-tay.jpg');
      setImageBytes(parsedOpt.value.byteSize);
      setHasScanned(false);
    } catch {
      setError('Không thể mở tệp ảnh đã chọn. Vui lòng thử lại.');
    } finally {
      setIsPreparing(false);
    }
  }, []);

  const handleRotateImage = useCallback(async () => {
    if (!imageDataUrl) return;
    setIsPreparing(true);
    setError('');
    try {
      const rotated = await rotateDataUrl90(imageDataUrl);
      if (!rotated) {
        setError('Không thể xoay định dạng ảnh này trên trình duyệt.');
        return;
      }
      const parsed = parseDataUrlImage(rotated);
      if (!parsed.ok) {
        setError(parsed.error);
        return;
      }
      setImageDataUrl(rotated);
      setImageBase64(parsed.value.imageBase64);
      setImageMimeType(parsed.value.mimeType);
      setImageBytes(parsed.value.byteSize);
    } finally {
      setIsPreparing(false);
    }
  }, [imageDataUrl]);

  const handleScan = useCallback(async () => {
    if (!imageBase64 || !imageMimeType) {
      setError('Vui lòng tải lên ảnh chụp chữ viết tay trước khi quét.');
      return;
    }
    setIsScanning(true);
    setError('');
    try {
      const response = await fetch('/api/ocr-handwriting', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          imageBase64,
          mimeType: imageMimeType,
          language,
          format,
        }),
      });
      const payload = (await response.json().catch(() => null)) as {
        text?: string;
        tables?: OcrTable[];
        error?: string;
      } | null;

      if (!response.ok) {
        setError(
          payload?.error || 'Không thể quét ảnh lúc này. Vui lòng thử lại.'
        );
        return;
      }

      const recognizedTables = Array.isArray(payload?.tables)
        ? payload.tables.filter((t) => t && Array.isArray(t.rows) && t.rows.length > 0)
        : [];
      const text = typeof payload?.text === 'string' ? payload.text.trim() : '';

      if (recognizedTables.length === 0 && !text) {
        setError('Không nhận diện được chữ hoặc bảng rõ ràng trên ảnh. Hãy thử chụp gần và đủ sáng hơn.');
        return;
      }

      setTables(recognizedTables);
      setActiveTableIndex(0);
      setResultText(text || (recognizedTables.length > 0 ? tablesToPlainText(recognizedTables) : ''));
      setResultView(recognizedTables.length > 0 ? 'table' : 'text');
      setHasScanned(true);
    } catch {
      setError('Mất kết nối tới máy chủ xử lý. Vui lòng kiểm tra và thử lại.');
    } finally {
      setIsScanning(false);
    }
  }, [imageBase64, imageMimeType, language, format]);

  const handleDrop = useCallback(
    (e: DragEvent<HTMLDivElement>) => {
      e.preventDefault();
      e.stopPropagation();
      setIsDragging(false);
      const file = e.dataTransfer.files?.[0];
      if (file) {
        void loadImageFile(file);
      }
    },
    [loadImageFile]
  );

  const handlePaste = useCallback(
    (e: ReactClipboardEvent<HTMLDivElement>) => {
      const items = e.clipboardData?.items;
      if (!items) return;
      for (const item of Array.from(items)) {
        if (item.type.startsWith('image/')) {
          const file = item.getAsFile();
          if (file) {
            e.preventDefault();
            void loadImageFile(file);
            return;
          }
        }
      }
    },
    [loadImageFile]
  );

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isScanning) {
        onClose();
      }
    };
    const onWindowPaste = (e: ClipboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'TEXTAREA' || target.tagName === 'INPUT')) {
        return;
      }
      const items = e.clipboardData?.items;
      if (!items) return;
      for (const item of Array.from(items)) {
        if (item.type.startsWith('image/')) {
          const file = item.getAsFile();
          if (file) {
            e.preventDefault();
            void loadImageFile(file);
            return;
          }
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('paste', onWindowPaste);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('paste', onWindowPaste);
    };
  }, [open, isScanning, onClose, loadImageFile]);

  const isTableView = resultView === 'table' && tables.length > 0;
  const activeTable = tables[Math.min(activeTableIndex, Math.max(0, tables.length - 1))] ?? null;

  const handleChangeTables = useCallback((nextTables: OcrTable[]) => {
    setTables(nextTables);
    setResultText(tablesToPlainText(nextTables));
  }, []);

  const handleCreateBlankTable = useCallback(() => {
    const starter: OcrTable = {
      title: '',
      hasHeader: true,
      rows: [
        ['Cột 1', 'Cột 2', 'Cột 3'],
        ['', '', ''],
        ['', '', ''],
      ],
    };
    setTables([starter]);
    setActiveTableIndex(0);
    setResultView('table');
    setError('');
  }, []);

  const effectivePlainText = useMemo(() => {
    if (isTableView && tables.length > 0) {
      return tablesToPlainText(tables);
    }
    return resultText;
  }, [isTableView, tables, resultText]);

  const detectedRefs = useMemo(
    () => (effectivePlainText.trim() ? extractUniqueReferencesFromSermon(effectivePlainText) : []),
    [effectivePlainText]
  );
  const wordCount = useMemo(() => countWords(effectivePlainText), [effectivePlainText]);

  const handleCopy = useCallback(async () => {
    if (isTableView && activeTable) {
      try {
        await navigator.clipboard.writeText(tableToTsv(activeTable.rows));
        setCopied(true);
        window.setTimeout(() => setCopied(false), 1800);
      } catch {
        setError('Không thể sao chép bảng tự động. Vui lòng tải tệp .xlsx để mở bằng Excel.');
      }
      return;
    }
    if (!resultText.trim()) return;
    try {
      await navigator.clipboard.writeText(resultText);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setError('Không thể sao chép tự động. Vui lòng chọn văn bản và nhấn Ctrl+C.');
    }
  }, [isTableView, activeTable, resultText]);

  const handleDownloadXlsx = useCallback(async () => {
    if (tables.length === 0) return;
    setExportingXlsx(true);
    setError('');
    try {
      const buffer = await buildBorderedXlsxBuffer(tables);
      const blob = new Blob([buffer as BlobPart], {
        type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = buildSafeExcelFilename(activeTable?.title, 'xlsx');
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    } catch {
      setError('Không thể tạo tệp Excel lúc này. Vui lòng thử lại hoặc tải .csv.');
    } finally {
      setExportingXlsx(false);
    }
  }, [tables, activeTable]);

  const handleDownloadCsv = useCallback(() => {
    if (!activeTable) return;
    const csv = tableToCsv(activeTable.rows);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = buildSafeExcelFilename(activeTable.title, 'csv');
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }, [activeTable]);

  const handleDownloadTxt = useCallback(() => {
    if (!effectivePlainText.trim()) return;
    const title = suggestSermonTitleFromText(effectivePlainText);
    const safeSlug = title
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/đ/g, 'd')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 48);
    const blob = new Blob([effectivePlainText], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${safeSlug || 'van-ban-quet'}.txt`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }, [effectivePlainText]);

  const handleCreateSermon = useCallback(() => {
    if (!effectivePlainText.trim() || !onCreateSermon) return;
    onCreateSermon({
      title: suggestSermonTitleFromText(effectivePlainText),
      mainReference: detectedRefs[0]?.canonicalLabel ?? '',
      content: effectivePlainText.trim(),
    });
    onClose();
  }, [effectivePlainText, onCreateSermon, detectedRefs, onClose]);

  const handleInsert = useCallback(() => {
    if (!effectivePlainText.trim() || !onInsertText) return;
    onInsertText(effectivePlainText.trim(), detectedRefs[0]?.canonicalLabel);
    onClose();
  }, [effectivePlainText, onInsertText, detectedRefs, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 bg-black/50 backdrop-blur-sm animate-backdrop-fade"
      role="presentation"
      onPaste={handlePaste}
      onClick={(e) => {
        if (e.target === e.currentTarget && !isScanning) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="handwriting-scan-title"
        className={`w-full ${isTableView ? 'max-w-6xl' : 'max-w-5xl'} max-h-[92vh] flex flex-col bg-white/95 dark:bg-[#1C1C1E]/95 backdrop-blur-2xl border border-black/[0.09] dark:border-white/[0.12] rounded-[20px] shadow-2xl overflow-hidden transition-[max-width] duration-200`}
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-3 px-5 sm:px-6 py-4 border-b border-black/[0.07] dark:border-white/[0.09]">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-[11px] bg-[#007AFF]/12 dark:bg-[#0A84FF]/20 flex items-center justify-center shrink-0">
              <ScanText className="w-[18px] h-[18px] text-[#007AFF] dark:text-[#409CFF]" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <h2
                id="handwriting-scan-title"
                className="text-[16px] sm:text-[17px] font-semibold text-[#1D1D1F] dark:text-[#F5F5F7] truncate"
              >
                Quét chữ viết tay & bảng biểu Excel
              </h2>
              <p className="text-xs text-[#6E6E73] dark:text-[#A1A1A6] truncate">
                Chuyển ảnh ghi chép tiếng Việt, Ê-đê thành văn bản đánh máy hoặc bảng ô Excel kẻ sẵn.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            disabled={isScanning}
            aria-label="Đóng hộp thoại quét chữ"
            className="p-2 rounded-full text-[#6E6E73] hover:text-[#1D1D1F] hover:bg-black/[0.06] dark:text-[#A1A1A6] dark:hover:text-[#F5F5F7] dark:hover:bg-white/[0.10] disabled:opacity-40 transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6">
          <div
            className={`grid grid-cols-1 gap-5 items-stretch ${
              isTableView ? 'lg:grid-cols-[380px_minmax(0,1fr)]' : 'lg:grid-cols-2'
            }`}
          >
            {/* Left column: Image input & scan options */}
            <section className="flex flex-col gap-3.5 min-w-0">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-[#6E6E73] dark:text-[#A1A1A6]">
                  1. Ảnh chụp chữ viết tay
                </span>
                {imageDataUrl && (
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => void handleRotateImage()}
                      disabled={isPreparing || isScanning}
                      title="Xoay ảnh 90° theo chiều kim đồng hồ"
                      className="inline-flex items-center gap-1 px-2 py-1 text-[11.5px] font-medium rounded-[7px] text-[#1D1D1F] dark:text-[#E5E5EA] hover:bg-black/[0.06] dark:hover:bg-white/[0.10] disabled:opacity-40 cursor-pointer"
                    >
                      <RotateCw className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Xoay</span>
                    </button>
                    <button
                      type="button"
                      onClick={clearImage}
                      disabled={isScanning}
                      className="inline-flex items-center gap-1 px-2 py-1 text-[11.5px] font-medium rounded-[7px] text-[#FF3B30] dark:text-[#FF453A] hover:bg-[#FF3B30]/10 disabled:opacity-40 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Xóa ảnh</span>
                    </button>
                  </div>
                )}
              </div>

              <input
                ref={fileInputRef}
                type="file"
                accept={ACCEPT_ATTR}
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) void loadImageFile(file);
                }}
              />
              <input
                ref={cameraInputRef}
                type="file"
                accept="image/*"
                capture="environment"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) void loadImageFile(file);
                }}
              />

              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  setIsDragging(true);
                }}
                onDragLeave={() => setIsDragging(false)}
                onDrop={handleDrop}
                className={`relative rounded-[14px] border-2 border-dashed transition-colors min-h-[260px] max-h-[340px] flex flex-col items-center justify-center overflow-hidden ${
                  isDragging
                    ? 'border-[#007AFF] bg-[#007AFF]/[0.07]'
                    : imageDataUrl
                      ? 'border-black/[0.08] dark:border-white/[0.10] bg-black/[0.03] dark:bg-black/30'
                      : 'border-black/[0.12] dark:border-white/[0.14] bg-black/[0.02] dark:bg-white/[0.03]'
                }`}
              >
                {imageDataUrl ? (
                  <>
                    <img
                      src={imageDataUrl}
                      alt="Xem trước ảnh chữ viết tay"
                      className="w-full h-full max-h-[336px] object-contain p-2 select-none"
                    />
                    <div className="absolute bottom-2 left-2 right-2 flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-[9px] bg-black/65 backdrop-blur-md text-[11px] text-white/95">
                      <span className="truncate">{imageName}</span>
                      <span className="shrink-0 tabular-nums text-white/80">
                        {formatBytes(imageBytes)}
                      </span>
                    </div>
                  </>
                ) : (
                  <div className="px-6 py-8 text-center space-y-3">
                    <div className="w-12 h-12 mx-auto rounded-2xl bg-[#007AFF]/10 dark:bg-[#0A84FF]/20 flex items-center justify-center">
                      {isPreparing ? (
                        <Loader2 className="w-6 h-6 text-[#007AFF] animate-spin" aria-hidden="true" />
                      ) : (
                        <ImagePlus className="w-6 h-6 text-[#007AFF] dark:text-[#409CFF]" aria-hidden="true" />
                      )}
                    </div>
                    <div className="space-y-1">
                      <p className="text-[13.5px] font-semibold text-[#1D1D1F] dark:text-[#F5F5F7]">
                        Kéo thả ảnh vào đây hoặc dán bằng Ctrl+V
                      </p>
                      <p className="text-xs text-[#6E6E73] dark:text-[#A1A1A6]">
                        Hỗ trợ JPG, PNG, WebP, HEIC (tối đa 8 MB sau xử lý)
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => fileInputRef.current?.click()}
                        disabled={isPreparing}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-[9px] bg-[#007AFF] text-white hover:bg-[#0066D6] dark:bg-[#0A84FF] dark:hover:bg-[#409CFF] transition-colors cursor-pointer"
                      >
                        <ImagePlus className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Chọn ảnh</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => cameraInputRef.current?.click()}
                        disabled={isPreparing}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-[9px] border border-black/[0.10] dark:border-white/[0.14] bg-white dark:bg-white/[0.08] text-[#1D1D1F] dark:text-[#F5F5F7] hover:bg-black/[0.04] dark:hover:bg-white/[0.14] transition-colors cursor-pointer"
                      >
                        <Camera className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Chụp ảnh</span>
                      </button>
                    </div>
                  </div>
                )}
              </div>

              {imageDataUrl && (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    disabled={isPreparing || isScanning}
                    className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium rounded-[9px] border border-black/[0.10] dark:border-white/[0.12] bg-white/80 dark:bg-white/[0.06] text-[#1D1D1F] dark:text-[#E5E5EA] hover:bg-black/[0.04] dark:hover:bg-white/[0.12] disabled:opacity-40 cursor-pointer"
                  >
                    <ImagePlus className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Đổi ảnh khác</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => cameraInputRef.current?.click()}
                    disabled={isPreparing || isScanning}
                    className="inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium rounded-[9px] border border-black/[0.10] dark:border-white/[0.12] bg-white/80 dark:bg-white/[0.06] text-[#1D1D1F] dark:text-[#E5E5EA] hover:bg-black/[0.04] dark:hover:bg-white/[0.12] disabled:opacity-40 cursor-pointer"
                  >
                    <Camera className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Chụp lại</span>
                  </button>
                </div>
              )}

              {/* Options */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                <div>
                  <label
                    htmlFor="ocr-language-select"
                    className="block text-[11.5px] font-semibold text-[#6E6E73] dark:text-[#A1A1A6] mb-1"
                  >
                    Ngôn ngữ trên ảnh
                  </label>
                  <select
                    id="ocr-language-select"
                    value={language}
                    onChange={(e) => setLanguage(e.target.value as HandwritingLanguageMode)}
                    disabled={isScanning}
                    className="w-full px-3 py-2 text-xs font-medium rounded-[9px] bg-black/[0.04] dark:bg-white/[0.08] border border-black/[0.08] dark:border-white/[0.12] text-[#1D1D1F] dark:text-[#F5F5F7] outline-none focus:border-[#007AFF]"
                  >
                    <option value="auto">Tự động nhận diện</option>
                    <option value="vi">Tiếng Việt</option>
                    <option value="ede">Tiếng Ê-đê</option>
                    <option value="bilingual">Song ngữ Việt – Ê-đê</option>
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="ocr-format-select"
                    className="block text-[11.5px] font-semibold text-[#6E6E73] dark:text-[#A1A1A6] mb-1"
                  >
                    Cách trình bày chữ
                  </label>
                  <select
                    id="ocr-format-select"
                    value={format}
                    onChange={(e) => setFormat(e.target.value as HandwritingFormatMode)}
                    disabled={isScanning}
                    className="w-full px-3 py-2 text-xs font-medium rounded-[9px] bg-black/[0.04] dark:bg-white/[0.08] border border-black/[0.08] dark:border-white/[0.12] text-[#1D1D1F] dark:text-[#F5F5F7] outline-none focus:border-[#007AFF]"
                  >
                    <option value="sermon">Dàn ý bài giảng</option>
                    <option value="table">Bảng ô Excel (kẻ ô sẵn)</option>
                    <option value="preserve">Giữ nguyên từng dòng</option>
                    <option value="clean">Nối câu mạch lạc</option>
                  </select>
                </div>
              </div>

              <button
                type="button"
                onClick={() => void handleScan()}
                disabled={!imageBase64 || isPreparing || isScanning}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold rounded-[11px] bg-[#007AFF] text-white hover:bg-[#0066D6] dark:bg-[#0A84FF] dark:hover:bg-[#409CFF] disabled:opacity-45 disabled:cursor-not-allowed shadow-sm transition-colors cursor-pointer"
              >
                {isScanning ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                    <span>Đang đọc chữ viết tay...</span>
                  </>
                ) : (
                  <>
                    <ScanText className="w-4 h-4" aria-hidden="true" />
                    <span>{hasScanned ? 'Quét lại ảnh này' : 'Quét chữ viết tay'}</span>
                  </>
                )}
              </button>
            </section>

            {/* Right column: Recognized editable text or bordered Excel grid */}
            <section className="flex flex-col gap-3 min-w-0">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <label
                    htmlFor={isTableView ? undefined : 'ocr-result-textarea'}
                    className="text-xs font-semibold text-[#6E6E73] dark:text-[#A1A1A6] truncate"
                  >
                    {isTableView
                      ? '2. Bảng ô Excel (kẻ ô sẵn, chỉnh sửa trực tiếp)'
                      : '2. Văn bản đánh máy (có thể chỉnh sửa)'}
                  </label>
                </div>

                <div className="flex items-center gap-2">
                  {tables.length > 0 ? (
                    <div className="inline-flex items-center gap-0.5 p-[2px] rounded-[8px] bg-black/[0.06] dark:bg-white/[0.10]">
                      <button
                        type="button"
                        onClick={() => setResultView('table')}
                        className={`inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium rounded-[6px] transition-colors cursor-pointer whitespace-nowrap ${
                          resultView === 'table'
                            ? 'bg-white dark:bg-[#2C2C2E] text-[#1D1D1F] dark:text-white shadow-sm'
                            : 'text-[#6E6E73] dark:text-[#A1A1A6]'
                        }`}
                      >
                        <Table2 className="w-3 h-3" aria-hidden="true" />
                        <span>Bảng ô</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setResultView('text')}
                        className={`inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium rounded-[6px] transition-colors cursor-pointer whitespace-nowrap ${
                          resultView === 'text'
                            ? 'bg-white dark:bg-[#2C2C2E] text-[#1D1D1F] dark:text-white shadow-sm'
                            : 'text-[#6E6E73] dark:text-[#A1A1A6]'
                        }`}
                      >
                        <FileText className="w-3 h-3" aria-hidden="true" />
                        <span>Văn bản</span>
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={handleCreateBlankTable}
                      className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium rounded-[7px] text-[#0066D6] dark:text-[#64D2FF] hover:bg-[#007AFF]/10 cursor-pointer whitespace-nowrap"
                    >
                      <Table2 className="w-3 h-3" aria-hidden="true" />
                      <span>Kẻ bảng trống</span>
                    </button>
                  )}
                  {!isTableView && (
                    <span className="text-[11.5px] text-[#86868B] dark:text-[#8E8E93] tabular-nums whitespace-nowrap">
                      {wordCount} từ · {resultText.length} ký tự
                    </span>
                  )}
                </div>
              </div>

              {error && (
                <div
                  role="alert"
                  className="flex items-start gap-2.5 px-3.5 py-2.5 rounded-[10px] bg-[#FF3B30]/10 dark:bg-[#FF453A]/15 border border-[#FF3B30]/25 text-xs text-[#C62828] dark:text-[#FF8A80] leading-relaxed"
                >
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                  <span>{error}</span>
                </div>
              )}

              {isTableView ? (
                <div className="flex-1 min-h-[290px]">
                  <OcrTableEditor
                    tables={tables}
                    activeTableIndex={activeTableIndex}
                    onSelectTable={setActiveTableIndex}
                    onChangeTables={handleChangeTables}
                  />
                </div>
              ) : (
                <textarea
                  id="ocr-result-textarea"
                  value={resultText}
                  onChange={(e) => setResultText(e.target.value)}
                  placeholder="Kết quả sau khi quét sẽ hiển thị ở đây. Chọn 'Bảng ô Excel (kẻ ô sẵn)' nếu muốn nhận dạng bảng biểu có kẻ ô giống Excel..."
                  className="flex-1 min-h-[290px] lg:min-h-[340px] w-full px-4 py-3 text-[13.5px] leading-relaxed rounded-[14px] bg-black/[0.03] dark:bg-white/[0.06] border border-black/[0.09] dark:border-white/[0.11] text-[#1D1D1F] dark:text-[#F5F5F7] placeholder:text-[#86868B] dark:placeholder:text-[#8E8E93] focus:border-[#007AFF] dark:focus:border-[#0A84FF] outline-none resize-y"
                />
              )}

              {detectedRefs.length > 0 && (
                <div className="flex items-start gap-2 px-3 py-2 rounded-[10px] bg-[#007AFF]/[0.07] dark:bg-[#0A84FF]/[0.14] text-xs text-[#0055B3] dark:text-[#82C0FF]">
                  <BookOpen className="w-3.5 h-3.5 shrink-0 mt-0.5" aria-hidden="true" />
                  <p className="leading-relaxed">
                    <span className="font-semibold">
                      Nhận diện {detectedRefs.length} địa chỉ Kinh Thánh:
                    </span>{' '}
                    {detectedRefs.map((r) => r.canonicalLabel).join(' · ')}
                  </p>
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => void handleCopy()}
                    disabled={isTableView ? !activeTable : !resultText.trim()}
                    className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-[9px] border border-black/[0.10] dark:border-white/[0.12] bg-white/80 dark:bg-white/[0.06] text-[#1D1D1F] dark:text-[#F5F5F7] hover:bg-black/[0.04] dark:hover:bg-white/[0.12] disabled:opacity-40 cursor-pointer whitespace-nowrap"
                  >
                    {copied ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
                        <span>{isTableView ? 'Đã chép bảng' : 'Đã sao chép'}</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>{isTableView ? 'Sao chép Excel' : 'Sao chép'}</span>
                      </>
                    )}
                  </button>

                  {isTableView ? (
                    <>
                      <button
                        type="button"
                        onClick={() => void handleDownloadXlsx()}
                        disabled={tables.length === 0 || exportingXlsx}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-[9px] bg-[#107C41] text-white hover:bg-[#0B6333] disabled:opacity-40 cursor-pointer whitespace-nowrap"
                      >
                        {exportingXlsx ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                        ) : (
                          <FileSpreadsheet className="w-3.5 h-3.5" aria-hidden="true" />
                        )}
                        <span>Tải Excel (.xlsx)</span>
                      </button>
                      <button
                        type="button"
                        onClick={handleDownloadCsv}
                        disabled={!activeTable}
                        className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-[9px] border border-black/[0.10] dark:border-white/[0.12] bg-white/80 dark:bg-white/[0.06] text-[#1D1D1F] dark:text-[#F5F5F7] hover:bg-black/[0.04] dark:hover:bg-white/[0.12] disabled:opacity-40 cursor-pointer whitespace-nowrap"
                      >
                        <Download className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Tải .csv</span>
                      </button>
                    </>
                  ) : (
                    <button
                      type="button"
                      onClick={handleDownloadTxt}
                      disabled={!effectivePlainText.trim()}
                      className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-[9px] border border-black/[0.10] dark:border-white/[0.12] bg-white/80 dark:bg-white/[0.06] text-[#1D1D1F] dark:text-[#F5F5F7] hover:bg-black/[0.04] dark:hover:bg-white/[0.12] disabled:opacity-40 cursor-pointer whitespace-nowrap"
                    >
                      <Download className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Tải .txt</span>
                    </button>
                  )}
                </div>

                <div className="flex items-center gap-2">
                  {mode === 'insert' && onInsertText && (
                    <button
                      type="button"
                      onClick={handleInsert}
                      disabled={!effectivePlainText.trim()}
                      className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-[9px] bg-emerald-600 text-white hover:bg-emerald-700 disabled:opacity-40 cursor-pointer whitespace-nowrap"
                    >
                      <FilePlus2 className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Chèn vào bài giảng</span>
                    </button>
                  )}

                  {mode === 'standalone' && onCreateSermon && (
                    <button
                      type="button"
                      onClick={handleCreateSermon}
                      disabled={!effectivePlainText.trim()}
                      className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-[9px] bg-emerald-600 text-white hover:bg-emerald-700 disabled:opacity-40 cursor-pointer whitespace-nowrap"
                    >
                      <FilePlus2 className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Tạo bài giảng mới</span>
                    </button>
                  )}
                </div>
              </div>
            </section>
          </div>
        </div>
      </div>
    </div>
  );
}

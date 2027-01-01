export type HandwritingLanguageMode = 'auto' | 'vi' | 'ede' | 'bilingual';
export type HandwritingFormatMode = 'preserve' | 'clean' | 'sermon' | 'table';

export interface OcrTable {
  title?: string;
  hasHeader: boolean;
  rows: string[][];
}

export const MAX_TABLE_ROWS = 200;
export const MAX_TABLE_COLS = 40;

export const ALLOWED_OCR_MIME_TYPES = [
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/heic',
  'image/heif',
  'image/gif',
] as const;

export type AllowedOcrMimeType = (typeof ALLOWED_OCR_MIME_TYPES)[number];

export const MAX_OCR_IMAGE_BYTES = 8 * 1024 * 1024; // 8 MB decoded image limit
export const MAX_OCR_BASE64_LENGTH = Math.ceil((MAX_OCR_IMAGE_BYTES * 4) / 3) + 16;

const ALLOWED_MIME_SET = new Set<string>(ALLOWED_OCR_MIME_TYPES);
const ALLOWED_LANG_SET = new Set<string>(['auto', 'vi', 'ede', 'bilingual']);
const ALLOWED_FORMAT_SET = new Set<string>(['preserve', 'clean', 'sermon', 'table']);
const BASE64_PATTERN = /^[A-Za-z0-9+/]*={0,2}$/;

export interface ValidatedOcrPayload {
  imageBase64: string;
  mimeType: AllowedOcrMimeType;
  language: HandwritingLanguageMode;
  format: HandwritingFormatMode;
}

export type ValidationResult<T> =
  | { ok: true; value: T }
  | { ok: false; error: string };

export function isAllowedOcrMimeType(mime: string): mime is AllowedOcrMimeType {
  return ALLOWED_MIME_SET.has(mime.trim().toLowerCase());
}

export function normalizeLanguageMode(value: unknown): HandwritingLanguageMode {
  if (typeof value === 'string' && ALLOWED_LANG_SET.has(value)) {
    return value as HandwritingLanguageMode;
  }
  return 'auto';
}

export function normalizeFormatMode(value: unknown): HandwritingFormatMode {
  if (typeof value === 'string' && ALLOWED_FORMAT_SET.has(value)) {
    return value as HandwritingFormatMode;
  }
  return 'preserve';
}

export function estimateBase64Bytes(base64: string): number {
  const len = base64.length;
  if (len === 0) return 0;
  let padding = 0;
  if (base64.endsWith('==')) padding = 2;
  else if (base64.endsWith('=')) padding = 1;
  return Math.max(0, Math.floor((len * 3) / 4) - padding);
}

export function parseDataUrlImage(
  dataUrl: string
): ValidationResult<{ imageBase64: string; mimeType: AllowedOcrMimeType; byteSize: number }> {
  if (typeof dataUrl !== 'string' || !dataUrl.startsWith('data:')) {
    return { ok: false, error: 'Định dạng dữ liệu ảnh không hợp lệ.' };
  }
  const commaIdx = dataUrl.indexOf(',');
  if (commaIdx === -1) {
    return { ok: false, error: 'Dữ liệu ảnh bị thiếu nội dung.' };
  }
  const header = dataUrl.slice(5, commaIdx).toLowerCase();
  if (!header.endsWith(';base64')) {
    return { ok: false, error: 'Ảnh phải được mã hóa dạng base64.' };
  }
  const rawMime = header.slice(0, -';base64'.length).trim();
  if (!isAllowedOcrMimeType(rawMime)) {
    return {
      ok: false,
      error: 'Định dạng ảnh chưa hỗ trợ. Vui lòng chọn JPG, PNG, WebP, HEIC hoặc GIF.',
    };
  }
  const base64 = dataUrl.slice(commaIdx + 1).replace(/\s+/g, '');
  if (!base64 || base64.length > MAX_OCR_BASE64_LENGTH || !BASE64_PATTERN.test(base64)) {
    return { ok: false, error: 'Dữ liệu ảnh không hợp lệ hoặc vượt quá giới hạn 8 MB.' };
  }
  const byteSize = estimateBase64Bytes(base64);
  if (byteSize === 0) {
    return { ok: false, error: 'Ảnh trống, vui lòng chọn tệp khác.' };
  }
  if (byteSize > MAX_OCR_IMAGE_BYTES) {
    return { ok: false, error: 'Ảnh quá lớn. Vui lòng chọn ảnh nhỏ hơn 8 MB.' };
  }
  return {
    ok: true,
    value: {
      imageBase64: base64,
      mimeType: rawMime,
      byteSize,
    },
  };
}

export function validateOcrRequestBody(
  body: unknown
): ValidationResult<ValidatedOcrPayload> {
  if (!body || typeof body !== 'object') {
    return { ok: false, error: 'Yêu cầu quét ảnh không hợp lệ.' };
  }
  const record = body as Record<string, unknown>;
  const rawBase64 = typeof record.imageBase64 === 'string' ? record.imageBase64 : '';
  const rawMime = typeof record.mimeType === 'string' ? record.mimeType.trim().toLowerCase() : '';

  if (!rawMime || !isAllowedOcrMimeType(rawMime)) {
    return {
      ok: false,
      error: 'Định dạng ảnh chưa hỗ trợ. Vui lòng chọn JPG, PNG, WebP, HEIC hoặc GIF.',
    };
  }

  const cleanedBase64 = rawBase64.replace(/\s+/g, '');
  if (!cleanedBase64) {
    return { ok: false, error: 'Vui lòng tải lên một ảnh chụp chữ viết tay.' };
  }
  if (cleanedBase64.length > MAX_OCR_BASE64_LENGTH) {
    return { ok: false, error: 'Ảnh quá lớn. Vui lòng chọn ảnh nhỏ hơn 8 MB.' };
  }
  if (!BASE64_PATTERN.test(cleanedBase64)) {
    return { ok: false, error: 'Nội dung ảnh không hợp lệ.' };
  }
  const byteSize = estimateBase64Bytes(cleanedBase64);
  if (byteSize <= 0 || byteSize > MAX_OCR_IMAGE_BYTES) {
    return { ok: false, error: 'Kích thước ảnh vượt quá giới hạn 8 MB.' };
  }

  return {
    ok: true,
    value: {
      imageBase64: cleanedBase64,
      mimeType: rawMime,
      language: normalizeLanguageMode(record.language),
      format: normalizeFormatMode(record.format),
    },
  };
}

export function buildOcrSystemInstruction(format: HandwritingFormatMode = 'preserve'): string {
  if (format === 'table') {
    return [
      'Bạn là công cụ nhận dạng bảng biểu và chữ viết tay sang dạng bảng ô giống Excel cực kỳ chính xác.',
      'Nhiệm vụ: đọc toàn bộ các hàng, cột, tiêu đề bảng và nội dung từng ô trên ảnh (dù kẻ tay, kẻ mờ, hay bảng in).',
      'TUYỆT ĐỐI giữ nguyên dấu tiếng Việt (ă, â, đ, ê, ô, ơ, ư và dấu thanh) và ký tự tiếng Ê-đê (ă, â, ĕ, ê, ĭ, ô, ŏ, ơ, ư, ŭ, ƀ, č, đ, ğ, ñ).',
      'Giữ đúng số cột, ô trống để chuỗi rỗng "". Nếu có ô bị gộp ngang, điền nội dung vào ô đầu tiên và để "" cho các ô bị gộp còn lại.',
      'Nếu ảnh có tiêu đề bảng hoặc ghi chú ngoài bảng, đưa tiêu đề vào trường "title" và ghi chú vào "text".',
      'Nếu có chữ quá mờ không đọc chắc chắn, đánh dấu ngắn bằng [?].',
      'CHỈ trả về một đối tượng JSON hợp lệ theo đúng cấu trúc:',
      '{"tables":[{"title":"Tiêu đề bảng nếu có","hasHeader":true,"rows":[["Cột 1","Cột 2"],["Giá trị 1","Giá trị 2"]]}],"text":"ghi chú ngoài bảng nếu có"}',
      'Không thêm lời chào, không giải thích, không bọc trong markdown code fence.',
    ].join('\n');
  }

  return [
    'Bạn là công cụ chép lại chữ viết tay sang văn bản đánh máy cực kỳ chính xác.',
    'Nhiệm vụ duy nhất: đọc chữ viết tay hoặc chữ in trên ảnh và xuất ra văn bản thuần đã đánh máy.',
    'TUYỆT ĐỐI giữ nguyên dấu tiếng Việt (ă, â, đ, ê, ô, ơ, ư và dấu thanh) và ký tự tiếng Ê-đê (ă, â, ĕ, ê, ĭ, ô, ŏ, ơ, ư, ŭ, ƀ, č, đ, ğ, ñ) nếu có.',
    'Chú ý chính xác các địa chỉ Kinh Thánh viết tay (ví dụ: Giăng 3:16, Ma-thi-ơ 6:33, Thi-thiên 23:1-6, Y-Yôhan 1:14, Rô-ma 8:28).',
    'Nếu có chữ quá mờ không đọc chắc chắn, đánh dấu ngắn bằng [?].',
    'KHÔNG thêm lời chào, KHÔNG giải thích, KHÔNG bình luận, KHÔNG bọc trong markdown code fence.',
  ].join('\n');
}

export function buildOcrPrompt(options: {
  language: HandwritingLanguageMode;
  format: HandwritingFormatMode;
}): string {
  const languageHint =
    options.language === 'vi'
      ? 'Ngôn ngữ ưu tiên: tiếng Việt (có thể có địa chỉ Kinh Thánh).'
      : options.language === 'ede'
        ? 'Ngôn ngữ ưu tiên: tiếng Ê-đê (giữ nguyên các dấu phụ ĕ, ĭ, ŏ, ŭ, ƀ, č, đ, ğ, ñ).'
        : options.language === 'bilingual'
          ? 'Ngôn ngữ: song ngữ Việt - Ê-đê, giữ đúng từng đoạn/cột tương ứng.'
          : 'Ngôn ngữ: tự động nhận diện (thường là tiếng Việt, tiếng Ê-đê hoặc tiếng Anh).';

  if (options.format === 'table') {
    return [
      'Hãy nhận diện toàn bộ bảng biểu trong ảnh này thành các hàng và cột chính xác như Excel.',
      languageHint,
      'Nếu trên ảnh có nhiều bảng riêng biệt, tách thành từng phần tử trong mảng "tables".',
      'Nếu trên ảnh là danh sách có nhiều cột (dù không kẻ đường đậm), hãy xếp thành các cột rõ ràng.',
      'Đảm bảo mọi hàng trong cùng một bảng có cùng số phần tử (điền "" cho ô trống).',
      'Chỉ trả về JSON thuần đúng cấu trúc đã yêu cầu.',
    ].join('\n');
  }

  const formatHint =
    options.format === 'clean'
      ? 'Cách trình bày: nối các dòng bị ngắt giữa câu cho mạch lạc, sửa lỗi ngắt dòng không cần thiết nhưng giữ nguyên ý và dấu câu gốc.'
      : options.format === 'sermon'
        ? 'Cách trình bày: trình bày rõ ràng theo bố cục dàn ý bài giảng (tiêu đề, mục I/II/III, gạch đầu dòng, xuống dòng gọn gàng giữa các ý, chuẩn hóa tên địa chỉ Kinh Thánh dễ nhận diện).'
        : 'Cách trình bày: giữ nguyên thứ tự dòng, tiêu đề, gạch đầu dòng và cấu trúc như bản viết tay trên ảnh.';

  return [
    'Hãy chuyển toàn bộ chữ trong ảnh này thành văn bản đánh máy.',
    languageHint,
    formatHint,
    'Chỉ trả về nội dung văn bản đã nhận diện.',
  ].join('\n');
}

export function normalizeTableRows(rawRows: unknown): string[][] {
  if (!Array.isArray(rawRows)) return [];
  const rows: string[][] = [];
  let maxCols = 0;

  for (const item of rawRows.slice(0, MAX_TABLE_ROWS)) {
    if (!Array.isArray(item)) continue;
    const row = item.slice(0, MAX_TABLE_COLS).map((cell) => {
      if (cell === null || cell === undefined) return '';
      return String(cell).replace(/\r\n/g, '\n').trim();
    });
    if (row.length > maxCols) maxCols = row.length;
    rows.push(row);
  }

  if (rows.length === 0 || maxCols === 0) return [];
  return rows.map((row) => {
    if (row.length === maxCols) return row;
    return [...row, ...Array<string>(maxCols - row.length).fill('')];
  });
}

function normalizeTableObject(raw: unknown): OcrTable | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  const rows = normalizeTableRows(obj.rows);
  if (rows.length === 0) return null;
  const title =
    typeof obj.title === 'string' && obj.title.trim() ? obj.title.trim() : undefined;
  const hasHeader = typeof obj.hasHeader === 'boolean' ? obj.hasHeader : true;
  return {
    title,
    hasHeader,
    rows,
  };
}

function stripJsonCodeFence(input: string): string {
  const trimmed = input.trim();
  const match = trimmed.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i);
  return match ? match[1].trim() : trimmed;
}

export function parseMarkdownPipeTable(text: string): OcrTable | null {
  const lines = text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.includes('|'));
  if (lines.length < 2) return null;

  const isSeparatorLine = (line: string) =>
    /^\|?(?:\s*:?-+:?\s*\|)+\s*:?-+:?\s*\|?$/.test(line);

  const parsedRows: string[][] = [];
  let hasHeader = false;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (isSeparatorLine(line)) {
      if (i === 1) hasHeader = true;
      continue;
    }
    const stripped = line.replace(/^\|/, '').replace(/\|$/, '');
    const cells = stripped.split('|').map((c) => c.trim());
    if (cells.length >= 2) {
      parsedRows.push(cells);
    }
  }

  const rows = normalizeTableRows(parsedRows);
  if (rows.length < 2) return null;
  return { hasHeader, rows };
}

export function tableToPlainText(table: OcrTable): string {
  const lines: string[] = [];
  if (table.title) {
    lines.push(table.title);
  }
  for (const row of table.rows) {
    if (row.every((c) => !c.trim())) continue;
    lines.push(row.map((c) => c.replace(/\n+/g, ' ').trim()).join(' | '));
  }
  return lines.join('\n');
}

export function tablesToPlainText(tables: OcrTable[], extraText?: string): string {
  const parts: string[] = [];
  if (extraText?.trim()) {
    parts.push(extraText.trim());
  }
  for (const table of tables) {
    const rendered = tableToPlainText(table);
    if (rendered) parts.push(rendered);
  }
  return parts.join('\n\n').trim();
}

export function parseOcrTableResponse(rawOutput: string): {
  tables: OcrTable[];
  text: string;
} {
  const trimmed = rawOutput.trim();
  if (!trimmed) return { tables: [], text: '' };

  const unfenced = stripJsonCodeFence(trimmed);
  try {
    const parsed = JSON.parse(unfenced) as unknown;
    if (parsed && typeof parsed === 'object') {
      const obj = parsed as Record<string, unknown>;
      const tables: OcrTable[] = [];
      if (Array.isArray(obj.tables)) {
        for (const t of obj.tables) {
          const normalized = normalizeTableObject(t);
          if (normalized) tables.push(normalized);
        }
      } else if (Array.isArray(obj.rows)) {
        const normalized = normalizeTableObject(obj);
        if (normalized) tables.push(normalized);
      }
      const extraText = typeof obj.text === 'string' ? obj.text.trim() : '';
      if (tables.length > 0) {
        return {
          tables,
          text: tablesToPlainText(tables, extraText),
        };
      }
      if (extraText) {
        return { tables: [], text: extraText };
      }
    }
  } catch {
    // Fallback to checking markdown pipe table or plain text below
  }

  const mdTable = parseMarkdownPipeTable(unfenced);
  if (mdTable) {
    return {
      tables: [mdTable],
      text: tableToPlainText(mdTable),
    };
  }

  return { tables: [], text: trimmed };
}

export function sanitizeCsvCell(value: string): string {
  const normalized = value.replace(/\r\n/g, '\n');
  // Prevent formula injection when opened in Excel/Sheets
  const safe = /^[=+\-@\t\r]/.test(normalized) ? `'${normalized}` : normalized;
  if (/[",\n]/.test(safe)) {
    return `"${safe.replace(/"/g, '""')}"`;
  }
  return safe;
}

export function tableToCsv(rows: string[][]): string {
  const normalized = normalizeTableRows(rows);
  const body = normalized.map((row) => row.map(sanitizeCsvCell).join(',')).join('\r\n');
  return `\uFEFF${body}`;
}

export function tableToTsv(rows: string[][]): string {
  const normalized = normalizeTableRows(rows);
  return normalized
    .map((row) =>
      row
        .map((cell) => {
          const clean = cell.replace(/\r\n/g, '\n');
          const safe = /^[=+\-@\t\r]/.test(clean) ? `'${clean}` : clean;
          return safe.includes('\n') || safe.includes('\t') || safe.includes('"')
            ? `"${safe.replace(/"/g, '""')}"`
            : safe;
        })
        .join('\t')
    )
    .join('\r\n');
}

export function columnIndexToExcelLetter(index: number): string {
  let n = Math.max(0, Math.floor(index));
  let result = '';
  do {
    result = String.fromCharCode(65 + (n % 26)) + result;
    n = Math.floor(n / 26) - 1;
  } while (n >= 0);
  return result;
}

export function suggestSermonTitleFromText(text: string): string {
  const lines = text
    .split(/\r?\n/)
    .map((line) => line.replace(/^[\s#*\-•]+/, '').trim())
    .filter((line) => line.length >= 2);
  if (lines.length === 0) return 'Bài giảng từ ảnh viết tay';
  const first = lines[0]
    .replace(/^(chủ đề|tiêu đề|bài giảng)\s*[:：\-]\s*/i, '')
    .trim();
  const candidate = first || lines[0];
  if (candidate.length <= 72) return candidate;
  const trimmed = candidate.slice(0, 72);
  const lastSpace = trimmed.lastIndexOf(' ');
  return `${(lastSpace > 36 ? trimmed.slice(0, lastSpace) : trimmed).trim()}…`;
}

export function countWords(text: string): number {
  const trimmed = text.trim();
  if (!trimmed) return 0;
  return trimmed.split(/\s+/).length;
}

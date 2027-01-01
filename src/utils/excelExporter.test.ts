import assert from 'node:assert/strict';
import test from 'node:test';
import JSZip from 'jszip';
import {
  buildSafeExcelFilename,
  buildBorderedXlsxBuffer,
  makeUniqueSheetNames,
  sanitizeSheetName,
} from './excelExporter.ts';
import {
  buildOcrPrompt,
  buildOcrSystemInstruction,
  columnIndexToExcelLetter,
  parseOcrTableResponse,
  sanitizeCsvCell,
  tableToCsv,
  tableToTsv,
  validateOcrRequestBody,
} from './handwritingOcr.ts';

const SAMPLE_PNG_BASE64 =
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';

test('validateOcrRequestBody allows table format mode', () => {
  const res = validateOcrRequestBody({
    imageBase64: SAMPLE_PNG_BASE64,
    mimeType: 'image/png',
    language: 'vi',
    format: 'table',
  });
  assert.equal(res.ok, true);
  if (res.ok) {
    assert.equal(res.value.format, 'table');
  }
});

test('table system instruction and prompt instruct JSON grid output', () => {
  const sys = buildOcrSystemInstruction('table');
  const prompt = buildOcrPrompt({ language: 'vi', format: 'table' });
  assert.ok(sys.includes('"tables"'));
  assert.ok(sys.includes('Excel'));
  assert.ok(prompt.includes('bảng'));
});

test('parseOcrTableResponse parses JSON tables and normalizes jagged rows', () => {
  const raw = '```json\n{"tables":[{"title":"Danh sách phân công","hasHeader":true,"rows":[["STT","Tên","Ghi chú"],["1","Nguyễn Văn A"]]}],"text":"Ghi chú cuối"}\n```';
  const parsed = parseOcrTableResponse(raw);
  assert.equal(parsed.tables.length, 1);
  assert.equal(parsed.tables[0].title, 'Danh sách phân công');
  assert.equal(parsed.tables[0].rows[1].length, 3);
  assert.equal(parsed.tables[0].rows[1][2], '');
  assert.ok(parsed.text.includes('Ghi chú cuối'));
  assert.ok(parsed.text.includes('Nguyễn Văn A'));
});

test('parseOcrTableResponse parses markdown pipe table fallback', () => {
  const raw = '| Họ tên | Nhiệm vụ |\n|---|---|\n| Trần Bình | Đàn |\n| Lê An | Dẫn hát |';
  const parsed = parseOcrTableResponse(raw);
  assert.equal(parsed.tables.length, 1);
  assert.equal(parsed.tables[0].hasHeader, true);
  assert.equal(parsed.tables[0].rows.length, 3);
  assert.equal(parsed.tables[0].rows[2][1], 'Dẫn hát');
});

test('sanitizeCsvCell and tableToCsv protect against formula injection and add BOM', () => {
  assert.equal(sanitizeCsvCell('=SUM(A1:A2)'), "'=SUM(A1:A2)");
  assert.equal(sanitizeCsvCell('Xin chào, "bạn"'), '"Xin chào, ""bạn"""');
  const csv = tableToCsv([
    ['Tên', 'Ghi chú'],
    ['=cmd', 'Bình thường'],
  ]);
  assert.ok(csv.startsWith('\uFEFF'));
  assert.ok(csv.includes("'=cmd"));
});

test('tableToTsv formats tab-separated cells for Excel paste', () => {
  const tsv = tableToTsv([
    ['A', 'B'],
    ['1', '2'],
  ]);
  assert.equal(tsv, 'A\tB\r\n1\t2');
});

test('columnIndexToExcelLetter handles single and multi-letter columns', () => {
  assert.equal(columnIndexToExcelLetter(0), 'A');
  assert.equal(columnIndexToExcelLetter(25), 'Z');
  assert.equal(columnIndexToExcelLetter(26), 'AA');
  assert.equal(columnIndexToExcelLetter(27), 'AB');
});

test('sanitizeSheetName and makeUniqueSheetNames remove illegal Excel chars and deduplicate', () => {
  assert.equal(sanitizeSheetName('Bảng: [1] / A*B', 0), 'Bảng 1 A B');
  const names = makeUniqueSheetNames([
    { title: 'Thu chi', hasHeader: true, rows: [['A']] },
    { title: 'Thu chi', hasHeader: true, rows: [['B']] },
  ]);
  assert.deepEqual(names, ['Thu chi', 'Thu chi 2']);
});

test('buildBorderedXlsxBuffer creates valid OOXML workbook with drawn borders and inline strings', async () => {
  const bytes = await buildBorderedXlsxBuffer([
    {
      title: 'Lịch trực Chúa Nhật',
      hasHeader: true,
      rows: [
        ['Ngày', 'Mục sư', 'Kinh Thánh'],
        ['04/01/2027', 'Trần Minh Quang', '=Giăng 3:16'],
      ],
    },
  ]);
  assert.ok(bytes.byteLength > 500);
  const zip = await JSZip.loadAsync(bytes);
  const sheetXml = await zip.file('xl/worksheets/sheet1.xml')?.async('string');
  const stylesXml = await zip.file('xl/styles.xml')?.async('string');
  assert.ok(sheetXml);
  assert.ok(stylesXml);
  assert.ok(sheetXml.includes('showGridLines="1"'));
  assert.ok(sheetXml.includes('t="inlineStr"'));
  assert.ok(sheetXml.includes('=Giăng 3:16'));
  assert.ok(sheetXml.includes('mergeCell ref="A1:C1"'));
  assert.ok(stylesXml.includes('style="thin"'));
  assert.ok(stylesXml.includes('style="medium"'));
});

test('buildSafeExcelFilename generates clean Vietnamese-safe slug', () => {
  assert.equal(buildSafeExcelFilename('Bảng thu chi tháng 12', 'xlsx'), 'bang-thu-chi-thang-12.xlsx');
});

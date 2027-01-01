import JSZip from 'jszip';
import {
  columnIndexToExcelLetter,
  normalizeTableRows,
  type OcrTable,
} from './handwritingOcr.ts';

function escapeXml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;')
    .replace(/[\x00-\x08\x0B\x0C\x0E-\x1F]/g, '');
}

export function sanitizeSheetName(raw: string, fallbackIndex: number): string {
  const cleaned = raw
    .replace(/[\\/*?:[\]]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 31);
  return cleaned || `Bang ${fallbackIndex + 1}`;
}

export function makeUniqueSheetNames(tables: OcrTable[]): string[] {
  const used = new Set<string>();
  return tables.map((table, idx) => {
    const base = sanitizeSheetName(table.title ?? `Bảng ${idx + 1}`, idx);
    let candidate = base;
    let suffix = 2;
    while (used.has(candidate.toLowerCase())) {
      const suffixStr = ` ${suffix}`;
      candidate = `${base.slice(0, Math.max(1, 31 - suffixStr.length))}${suffixStr}`;
      suffix++;
    }
    used.add(candidate.toLowerCase());
    return candidate;
  });
}

function estimateColumnWidths(rows: string[][], colCount: number): number[] {
  const widths = Array<number>(colCount).fill(14);
  for (const row of rows) {
    for (let c = 0; c < colCount; c++) {
      const cell = row[c] ?? '';
      const longestLine = cell
        .split('\n')
        .reduce((max, line) => Math.max(max, line.length), 0);
      const suggested = Math.min(48, Math.max(12, Math.ceil(longestLine * 1.18) + 3));
      if (suggested > widths[c]) widths[c] = suggested;
    }
  }
  return widths;
}

function buildWorksheetXml(table: OcrTable): string {
  const rows = normalizeTableRows(table.rows);
  if (rows.length === 0) {
    return [
      '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>',
      '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">',
      '<sheetViews><sheetView showGridLines="1" workbookViewId="0"/></sheetViews>',
      '<sheetData/>',
      '</worksheet>',
    ].join('');
  }

  const colCount = rows[0].length;
  const colWidths = estimateColumnWidths(rows, colCount);
  const colsXml = `<cols>${colWidths
    .map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`)
    .join('')}</cols>`;

  const xmlRows: string[] = [];
  let rowNumber = 1;
  const hasTitleRow = Boolean(table.title && table.title.trim());

  if (hasTitleRow && table.title) {
    const titleText = escapeXml(table.title.trim());
    const cellRef = `A${rowNumber}`;
    xmlRows.push(
      `<row r="${rowNumber}" ht="28" customHeight="1"><c r="${cellRef}" s="4" t="inlineStr"><is><t xml:space="preserve">${titleText}</t></is></c></row>`
    );
    rowNumber++;
  }

  for (let r = 0; r < rows.length; r++) {
    const isHeader = table.hasHeader && r === 0;
    const styleId = isHeader ? 1 : r % 2 === 0 ? 3 : 2;
    const rowCells = rows[r]
      .map((cellText, c) => {
        const ref = `${columnIndexToExcelLetter(c)}${rowNumber}`;
        // Store all cells as inline strings so Excel never evaluates injected formulas
        const escaped = escapeXml(cellText);
        return `<c r="${ref}" s="${styleId}" t="inlineStr"><is><t xml:space="preserve">${escaped}</t></is></c>`;
      })
      .join('');
    const rowHeight = isHeader ? ' ht="24" customHeight="1"' : '';
    xmlRows.push(`<row r="${rowNumber}"${rowHeight}>${rowCells}</row>`);
    rowNumber++;
  }

  const mergeXml =
    hasTitleRow && colCount > 1
      ? `<mergeCells count="1"><mergeCell ref="A1:${columnIndexToExcelLetter(colCount - 1)}1"/></mergeCells>`
      : '';

  return [
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>',
    '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">',
    '<sheetViews><sheetView showGridLines="1" workbookViewId="0"/></sheetViews>',
    colsXml,
    `<sheetData>${xmlRows.join('')}</sheetData>`,
    mergeXml,
    '<pageMargins left="0.4" right="0.4" top="0.5" bottom="0.5" header="0.25" footer="0.25"/>',
    '<pageSetup orientation="landscape" fitToWidth="1" fitToHeight="0"/>',
    '</worksheet>',
  ].join('');
}

function buildStylesXml(): string {
  // Style IDs:
  // 0: default
  // 1: header cell (bold, soft blue fill, crisp thin borders on all 4 sides, wrap text)
  // 2: body cell (white fill, crisp thin borders on all 4 sides, wrap text)
  // 3: zebra body cell (subtle slate fill, crisp thin borders on all 4 sides, wrap text)
  // 4: title cell (bold 14pt, bottom medium border)
  return [
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>',
    '<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">',
    '<fonts count="3">',
    '<font><sz val="11"/><color rgb="FF1D1D1F"/><name val="Arial"/></font>',
    '<font><b/><sz val="11"/><color rgb="FF0F2B5B"/><name val="Arial"/></font>',
    '<font><b/><sz val="14"/><color rgb="FF0F2B5B"/><name val="Arial"/></font>',
    '</fonts>',
    '<fills count="4">',
    '<fill><patternFill patternType="none"/></fill>',
    '<fill><patternFill patternType="gray125"/></fill>',
    '<fill><patternFill patternType="solid"><fgColor rgb="FFE6F0FC"/><bgColor indexed="64"/></patternFill></fill>',
    '<fill><patternFill patternType="solid"><fgColor rgb="FFF6F8FB"/><bgColor indexed="64"/></patternFill></fill>',
    '</fills>',
    '<borders count="4">',
    '<border><left/><right/><top/><bottom/><diagonal/></border>',
    '<border>',
    '<left style="thin"><color rgb="FF64748B"/></left>',
    '<right style="thin"><color rgb="FF64748B"/></right>',
    '<top style="thin"><color rgb="FF64748B"/></top>',
    '<bottom style="thin"><color rgb="FF64748B"/></bottom>',
    '<diagonal/>',
    '</border>',
    '<border>',
    '<left style="thin"><color rgb="FF334155"/></left>',
    '<right style="thin"><color rgb="FF334155"/></right>',
    '<top style="thin"><color rgb="FF334155"/></top>',
    '<bottom style="medium"><color rgb="FF1E3A8A"/></bottom>',
    '<diagonal/>',
    '</border>',
    '<border>',
    '<left/><right/><top/><bottom style="medium"><color rgb="FF1E3A8A"/></bottom><diagonal/>',
    '</border>',
    '</borders>',
    '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>',
    '<cellXfs count="5">',
    '<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>',
    '<xf numFmtId="0" fontId="1" fillId="2" borderId="2" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center" wrapText="1"/></xf>',
    '<xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0" applyFont="1" applyBorder="1" applyAlignment="1"><alignment horizontal="left" vertical="center" wrapText="1"/></xf>',
    '<xf numFmtId="0" fontId="0" fillId="3" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="left" vertical="center" wrapText="1"/></xf>',
    '<xf numFmtId="0" fontId="2" fillId="0" borderId="3" xfId="0" applyFont="1" applyBorder="1" applyAlignment="1"><alignment horizontal="left" vertical="center" wrapText="1"/></xf>',
    '</cellXfs>',
    '</styleSheet>',
  ].join('');
}

export async function buildBorderedXlsxBuffer(tables: OcrTable[]): Promise<Uint8Array> {
  const safeTables = tables.filter((t) => normalizeTableRows(t.rows).length > 0);
  const effectiveTables: OcrTable[] =
    safeTables.length > 0
      ? safeTables
      : [{ title: 'Bảng dữ liệu', hasHeader: true, rows: [['']] }];

  const sheetNames = makeUniqueSheetNames(effectiveTables);
  const zip = new JSZip();

  const sheetOverrides = sheetNames
    .map(
      (_, i) =>
        `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`
    )
    .join('');

  zip.file(
    '[Content_Types].xml',
    [
      '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>',
      '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">',
      '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>',
      '<Default Extension="xml" ContentType="application/xml"/>',
      '<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>',
      '<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>',
      sheetOverrides,
      '</Types>',
    ].join('')
  );

  zip.file(
    '_rels/.rels',
    [
      '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>',
      '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">',
      '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>',
      '</Relationships>',
    ].join('')
  );

  const sheetsXml = sheetNames
    .map(
      (name, i) =>
        `<sheet name="${escapeXml(name)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`
    )
    .join('');

  zip.file(
    'xl/workbook.xml',
    [
      '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>',
      '<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">',
      `<sheets>${sheetsXml}</sheets>`,
      '</workbook>',
    ].join('')
  );

  const sheetRels = sheetNames
    .map(
      (_, i) =>
        `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`
    )
    .join('');

  zip.file(
    'xl/_rels/workbook.xml.rels',
    [
      '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>',
      '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">',
      sheetRels,
      `<Relationship Id="rId${sheetNames.length + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>`,
      '</Relationships>',
    ].join('')
  );

  zip.file('xl/styles.xml', buildStylesXml());

  effectiveTables.forEach((table, idx) => {
    zip.file(`xl/worksheets/sheet${idx + 1}.xml`, buildWorksheetXml(table));
  });

  return zip.generateAsync({ type: 'uint8array', compression: 'DEFLATE' });
}

export function buildSafeExcelFilename(rawTitle: string | undefined, ext: 'xlsx' | 'csv'): string {
  const base = (rawTitle || 'bang-du-lieu')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
  return `${base || 'bang-du-lieu'}.${ext}`;
}

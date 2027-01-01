import { useState, type ClipboardEvent, type KeyboardEvent } from 'react';
import {
  Columns3,
  Plus,
  Rows3,
  Trash2,
} from 'lucide-react';
import {
  columnIndexToExcelLetter,
  MAX_TABLE_COLS,
  MAX_TABLE_ROWS,
  type OcrTable,
} from '../utils/handwritingOcr';

interface OcrTableEditorProps {
  tables: OcrTable[];
  activeTableIndex: number;
  onSelectTable: (index: number) => void;
  onChangeTables: (nextTables: OcrTable[]) => void;
}

export function OcrTableEditor({
  tables,
  activeTableIndex,
  onSelectTable,
  onChangeTables,
}: OcrTableEditorProps) {
  const [selectedCell, setSelectedCell] = useState<{ row: number; col: number }>({
    row: 0,
    col: 0,
  });

  const safeIndex = Math.min(Math.max(0, activeTableIndex), Math.max(0, tables.length - 1));
  const table = tables[safeIndex];
  if (!table) return null;

  const rowCount = table.rows.length;
  const colCount = table.rows[0]?.length ?? 1;

  const updateCurrentTable = (updater: (current: OcrTable) => OcrTable) => {
    const next = tables.map((t, idx) => (idx === safeIndex ? updater(t) : t));
    onChangeTables(next);
  };

  const handleCellChange = (r: number, c: number, value: string) => {
    updateCurrentTable((current) => ({
      ...current,
      rows: current.rows.map((row, ri) =>
        ri === r ? row.map((cell, ci) => (ci === c ? value : cell)) : row
      ),
    }));
  };

  const handleCellPaste = (
    e: ClipboardEvent<HTMLInputElement>,
    startRow: number,
    startCol: number
  ) => {
    const raw = e.clipboardData?.getData('text/plain') ?? '';
    if (!raw.includes('\t') && !raw.includes('\n')) return;
    e.preventDefault();
    const pastedRows = raw
      .replace(/\r\n/g, '\n')
      .replace(/\r/g, '\n')
      .replace(/\n$/, '')
      .split('\n')
      .map((line) => line.split('\t'));
    if (pastedRows.length === 0) return;

    updateCurrentTable((current) => {
      const targetRows = Math.min(
        MAX_TABLE_ROWS,
        Math.max(current.rows.length, startRow + pastedRows.length)
      );
      const maxPastedCols = pastedRows.reduce((m, r) => Math.max(m, r.length), 0);
      const currentCols = current.rows[0]?.length ?? 1;
      const targetCols = Math.min(
        MAX_TABLE_COLS,
        Math.max(currentCols, startCol + maxPastedCols)
      );
      const nextRows: string[][] = Array.from({ length: targetRows }, (_, ri) =>
        Array.from({ length: targetCols }, (_, ci) => current.rows[ri]?.[ci] ?? '')
      );
      for (let pr = 0; pr < pastedRows.length; pr++) {
        const rr = startRow + pr;
        if (rr >= MAX_TABLE_ROWS) break;
        for (let pc = 0; pc < pastedRows[pr].length; pc++) {
          const cc = startCol + pc;
          if (cc >= MAX_TABLE_COLS) break;
          nextRows[rr][cc] = pastedRows[pr][pc];
        }
      }
      return { ...current, rows: nextRows };
    });
  };

  const focusCell = (row: number, col: number) => {
    const r = Math.min(Math.max(0, row), rowCount - 1);
    const c = Math.min(Math.max(0, col), colCount - 1);
    setSelectedCell({ row: r, col: c });
    const el = document.querySelector<HTMLInputElement>(
      `input[data-ocr-cell="${safeIndex}-${r}-${c}"]`
    );
    if (el) el.focus();
  };

  const handleCellKeyDown = (
    e: KeyboardEvent<HTMLInputElement>,
    r: number,
    c: number
  ) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      if (r < rowCount - 1) {
        focusCell(r + 1, c);
      } else if (rowCount < MAX_TABLE_ROWS) {
        handleAddRow();
        window.setTimeout(() => focusCell(r + 1, c), 20);
      }
    } else if (e.key === 'ArrowDown' && r < rowCount - 1) {
      e.preventDefault();
      focusCell(r + 1, c);
    } else if (e.key === 'ArrowUp' && r > 0) {
      e.preventDefault();
      focusCell(r - 1, c);
    }
  };

  const handleAddRow = () => {
    if (rowCount >= MAX_TABLE_ROWS) return;
    updateCurrentTable((current) => ({
      ...current,
      rows: [...current.rows, Array<string>(current.rows[0]?.length ?? 1).fill('')],
    }));
  };

  const handleAddColumn = () => {
    if (colCount >= MAX_TABLE_COLS) return;
    updateCurrentTable((current) => ({
      ...current,
      rows: current.rows.map((row) => [...row, '']),
    }));
  };

  const handleDeleteRow = () => {
    if (rowCount <= 1) return;
    const targetRow = Math.min(selectedCell.row, rowCount - 1);
    updateCurrentTable((current) => ({
      ...current,
      rows: current.rows.filter((_, idx) => idx !== targetRow),
    }));
    setSelectedCell((prev) => ({
      ...prev,
      row: Math.max(0, Math.min(prev.row, rowCount - 2)),
    }));
  };

  const handleDeleteColumn = () => {
    if (colCount <= 1) return;
    const targetCol = Math.min(selectedCell.col, colCount - 1);
    updateCurrentTable((current) => ({
      ...current,
      rows: current.rows.map((row) => row.filter((_, idx) => idx !== targetCol)),
    }));
    setSelectedCell((prev) => ({
      ...prev,
      col: Math.max(0, Math.min(prev.col, colCount - 2)),
    }));
  };

  return (
    <div className="flex flex-col gap-2.5 min-w-0">
      {/* Multi-table sheet tabs */}
      {tables.length > 1 && (
        <div className="flex items-center gap-1 overflow-x-auto pb-0.5">
          {tables.map((t, idx) => {
            const active = idx === safeIndex;
            return (
              <button
                key={`${idx}-${t.title ?? 'sheet'}`}
                type="button"
                onClick={() => {
                  onSelectTable(idx);
                  setSelectedCell({ row: 0, col: 0 });
                }}
                className={`px-2.5 py-1 text-[11.5px] font-medium rounded-[7px] border transition-colors whitespace-nowrap cursor-pointer ${
                  active
                    ? 'bg-[#007AFF]/12 border-[#007AFF]/40 text-[#0055B3] dark:bg-[#0A84FF]/20 dark:text-[#82C0FF]'
                    : 'border-black/[0.08] dark:border-white/[0.12] bg-white/70 dark:bg-white/[0.05] text-[#6E6E73] dark:text-[#A1A1A6] hover:text-[#1D1D1F] dark:hover:text-white'
                }`}
              >
                {t.title ? `${idx + 1}. ${t.title.slice(0, 20)}` : `Bảng ${idx + 1}`}
              </button>
            );
          })}
        </div>
      )}

      {/* Table title & Excel toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <input
          type="text"
          value={table.title ?? ''}
          onChange={(e) =>
            updateCurrentTable((current) => ({
              ...current,
              title: e.target.value,
            }))
          }
          placeholder="Tiêu đề bảng (tùy chọn)..."
          aria-label="Tiêu đề bảng"
          className="flex-1 min-w-[160px] px-2.5 py-1.5 text-xs font-semibold rounded-[8px] bg-black/[0.035] dark:bg-white/[0.07] border border-black/[0.09] dark:border-white/[0.12] text-[#0F2B5B] dark:text-[#E5E5EA] placeholder:font-normal placeholder:text-[#86868B] outline-none focus:border-[#007AFF]"
        />

        <label className="inline-flex items-center gap-1.5 text-[11.5px] text-[#6E6E73] dark:text-[#A1A1A6] select-none cursor-pointer whitespace-nowrap">
          <input
            type="checkbox"
            checked={table.hasHeader}
            onChange={(e) =>
              updateCurrentTable((current) => ({
                ...current,
                hasHeader: e.target.checked,
              }))
            }
            className="rounded accent-[#007AFF]"
          />
          <span>Dòng đầu là tiêu đề</span>
        </label>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={handleAddRow}
            disabled={rowCount >= MAX_TABLE_ROWS}
            className="inline-flex items-center gap-1 px-2.5 py-1 text-[11.5px] font-medium rounded-[7px] border border-black/[0.10] dark:border-white/[0.12] bg-white dark:bg-white/[0.07] text-[#1D1D1F] dark:text-[#E5E5EA] hover:bg-black/[0.04] dark:hover:bg-white/[0.12] disabled:opacity-40 cursor-pointer whitespace-nowrap"
          >
            <Plus className="w-3 h-3" aria-hidden="true" />
            <Rows3 className="w-3 h-3" aria-hidden="true" />
            <span>Thêm dòng</span>
          </button>
          <button
            type="button"
            onClick={handleAddColumn}
            disabled={colCount >= MAX_TABLE_COLS}
            className="inline-flex items-center gap-1 px-2.5 py-1 text-[11.5px] font-medium rounded-[7px] border border-black/[0.10] dark:border-white/[0.12] bg-white dark:bg-white/[0.07] text-[#1D1D1F] dark:text-[#E5E5EA] hover:bg-black/[0.04] dark:hover:bg-white/[0.12] disabled:opacity-40 cursor-pointer whitespace-nowrap"
          >
            <Plus className="w-3 h-3" aria-hidden="true" />
            <Columns3 className="w-3 h-3" aria-hidden="true" />
            <span>Thêm cột</span>
          </button>
        </div>

        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={handleDeleteRow}
            disabled={rowCount <= 1}
            title={`Xóa dòng ${selectedCell.row + 1}`}
            className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium rounded-[7px] text-[#6E6E73] dark:text-[#A1A1A6] hover:text-[#FF3B30] hover:bg-[#FF3B30]/10 disabled:opacity-35 cursor-pointer whitespace-nowrap"
          >
            <Trash2 className="w-3 h-3" aria-hidden="true" />
            <span>Dòng {selectedCell.row + 1}</span>
          </button>
          <button
            type="button"
            onClick={handleDeleteColumn}
            disabled={colCount <= 1}
            title={`Xóa cột ${columnIndexToExcelLetter(selectedCell.col)}`}
            className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium rounded-[7px] text-[#6E6E73] dark:text-[#A1A1A6] hover:text-[#FF3B30] hover:bg-[#FF3B30]/10 disabled:opacity-35 cursor-pointer whitespace-nowrap"
          >
            <Trash2 className="w-3 h-3" aria-hidden="true" />
            <span>Cột {columnIndexToExcelLetter(selectedCell.col)}</span>
          </button>
        </div>
      </div>

      {/* Bordered Excel-like spreadsheet grid */}
      <div className="overflow-auto rounded-[12px] border border-slate-400/80 dark:border-white/25 bg-white dark:bg-[#16181D] max-h-[340px] shadow-inner">
        <table className="w-full border-collapse text-xs">
          <thead className="sticky top-0 z-10">
            <tr>
              <th className="w-9 min-w-[36px] bg-slate-200/95 dark:bg-[#252830] border-r border-b border-slate-400/75 dark:border-white/25 text-[10.5px] font-semibold text-slate-600 dark:text-slate-300 select-none" />
              {Array.from({ length: colCount }, (_, ci) => {
                const isActiveCol = selectedCell.col === ci;
                return (
                  <th
                    key={ci}
                    className={`min-w-[116px] px-2 py-1.5 border-r border-b border-slate-400/75 dark:border-white/25 text-[11px] font-semibold select-none ${
                      isActiveCol
                        ? 'bg-[#007AFF]/18 text-[#0055B3] dark:bg-[#0A84FF]/30 dark:text-[#9FD0FF]'
                        : 'bg-slate-200/95 text-slate-600 dark:bg-[#252830] dark:text-slate-300'
                    }`}
                  >
                    {columnIndexToExcelLetter(ci)}
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody>
            {table.rows.map((row, ri) => {
              const isHeaderRow = table.hasHeader && ri === 0;
              const isActiveRow = selectedCell.row === ri;
              return (
                <tr key={ri}>
                  <th
                    className={`w-9 min-w-[36px] px-1 border-r border-b border-slate-400/75 dark:border-white/25 text-[11px] font-semibold tabular-nums select-none ${
                      isActiveRow
                        ? 'bg-[#007AFF]/18 text-[#0055B3] dark:bg-[#0A84FF]/30 dark:text-[#9FD0FF]'
                        : 'bg-slate-100 text-slate-500 dark:bg-[#20232A] dark:text-slate-400'
                    }`}
                  >
                    {ri + 1}
                  </th>
                  {row.map((cell, ci) => {
                    const isFocused = selectedCell.row === ri && selectedCell.col === ci;
                    return (
                      <td
                        key={ci}
                        className={`p-0 border-r border-b border-slate-400/75 dark:border-white/25 align-middle ${
                          isHeaderRow
                            ? 'bg-[#E6F0FC] dark:bg-[#1E3354]'
                            : ri % 2 === 0
                              ? 'bg-[#F6F8FB] dark:bg-white/[0.025]'
                              : 'bg-white dark:bg-[#16181D]'
                        } ${isFocused ? 'outline outline-2 -outline-offset-2 outline-[#007AFF]' : ''}`}
                      >
                        <input
                          type="text"
                          data-ocr-cell={`${safeIndex}-${ri}-${ci}`}
                          value={cell}
                          onFocus={() => setSelectedCell({ row: ri, col: ci })}
                          onChange={(e) => handleCellChange(ri, ci, e.target.value)}
                          onPaste={(e) => handleCellPaste(e, ri, ci)}
                          onKeyDown={(e) => handleCellKeyDown(e, ri, ci)}
                          aria-label={`Ô ${columnIndexToExcelLetter(ci)}${ri + 1}`}
                          className={`w-full px-2.5 py-2 bg-transparent outline-none text-[12.5px] leading-snug ${
                            isHeaderRow
                              ? 'font-bold text-[#0F2B5B] dark:text-[#DCEBFF] text-center'
                              : 'font-normal text-[#1D1D1F] dark:text-[#F5F5F7]'
                          }`}
                        />
                      </td>
                    );
                  })}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <p className="text-[11px] text-[#86868B] dark:text-[#8E8E93] tabular-nums">
        {rowCount} hàng × {colCount} cột · Nhấn Enter để xuống dòng, có thể dán trực tiếp nhiều ô từ Excel.
      </p>
    </div>
  );
}

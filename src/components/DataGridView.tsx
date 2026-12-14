import { useMemo, useState } from 'react';
import { ArrowDown, ArrowUp, ArrowUpDown, Plus, Search, Trash2 } from 'lucide-react';
import type { CellValue, SqlTable } from '../types/sql';
import { coerceCellValue } from '../utils/textParser';

interface DataGridViewProps {
  table: SqlTable;
  onUpdateCell: (rowIndex: number, colIndex: number, value: CellValue) => void;
  onAddRow: () => void;
  onDeleteRow: (rowIndex: number) => void;
}

export function DataGridView({
  table,
  onUpdateCell,
  onAddRow,
  onDeleteRow,
}: DataGridViewProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [sortConfig, setSortConfig] = useState<{ colIdx: number; dir: 'asc' | 'desc' } | null>(
    null
  );
  const [editingCell, setEditingCell] = useState<{ rowIdx: number; colIdx: number } | null>(
    null
  );
  const [draftValue, setDraftValue] = useState('');

  const indexedRows = useMemo(() => {
    const withIndex = table.rows.map((row, originalIndex) => ({ row, originalIndex }));
    const q = searchQuery.trim().toLowerCase();

    const filtered = q
      ? withIndex.filter(({ row }) =>
          row.some((cell) => cell !== null && String(cell).toLowerCase().includes(q))
        )
      : withIndex;

    if (!sortConfig) return filtered;

    const { colIdx, dir } = sortConfig;
    const multiplier = dir === 'asc' ? 1 : -1;

    return [...filtered].sort((a, b) => {
      const valA = a.row[colIdx];
      const valB = b.row[colIdx];
      if (valA === null || valA === undefined) return 1;
      if (valB === null || valB === undefined) return -1;
      if (typeof valA === 'number' && typeof valB === 'number') {
        return (valA - valB) * multiplier;
      }
      return String(valA).localeCompare(String(valB), undefined, { numeric: true }) * multiplier;
    });
  }, [table.rows, searchQuery, sortConfig]);

  const toggleSort = (colIdx: number) => {
    setSortConfig((prev) => {
      if (!prev || prev.colIdx !== colIdx) return { colIdx, dir: 'asc' };
      if (prev.dir === 'asc') return { colIdx, dir: 'desc' };
      return null;
    });
  };

  const startEditing = (originalRowIdx: number, colIdx: number, currentVal: CellValue) => {
    setEditingCell({ rowIdx: originalRowIdx, colIdx });
    setDraftValue(currentVal === null || currentVal === undefined ? '' : String(currentVal));
  };

  const commitEdit = () => {
    if (!editingCell) return;
    const col = table.columns[editingCell.colIdx];
    const coerced = col ? coerceCellValue(draftValue, col.sqlType) : draftValue;
    onUpdateCell(editingCell.rowIdx, editingCell.colIdx, coerced);
    setEditingCell(null);
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="relative w-full sm:w-80">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Filter table rows..."
            aria-label="Filter table rows"
            className="w-full h-9 pl-9 pr-3 text-sm bg-white border border-slate-200 rounded-lg text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-600/15"
          />
        </div>

        <div className="flex items-center justify-between sm:justify-end gap-3">
          <span className="text-xs text-slate-500 tabular-nums">
            Showing {indexedRows.length} of {table.rows.length} rows
          </span>
          <button
            type="button"
            onClick={onAddRow}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 hover:text-slate-900 transition-colors duration-150 whitespace-nowrap shrink-0"
          >
            <Plus className="w-3.5 h-3.5" />
            Add Row
          </button>
        </div>
      </div>

      {table.rows.length === 0 ? (
        <div className="border border-slate-200 rounded-xl bg-slate-50/70 py-12 px-6 text-center">
          <p className="text-sm font-medium text-slate-800">This table has no rows yet.</p>
          <p className="mt-1 text-xs text-slate-500">
            Add a row manually or convert new text above to populate records.
          </p>
          <button
            type="button"
            onClick={onAddRow}
            className="mt-4 inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-blue-600 rounded-lg hover:bg-blue-700 transition-colors"
          >
            <Plus className="w-3.5 h-3.5" />
            Add First Row
          </button>
        </div>
      ) : indexedRows.length === 0 ? (
        <div className="border border-slate-200 rounded-xl bg-slate-50/70 py-10 px-6 text-center">
          <p className="text-sm font-medium text-slate-800">No rows match "{searchQuery}"</p>
          <button
            type="button"
            onClick={() => setSearchQuery('')}
            className="mt-3 text-xs font-medium text-blue-600 hover:underline"
          >
            Clear filter
          </button>
        </div>
      ) : (
        <div className="border border-slate-200 rounded-xl overflow-hidden bg-white">
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200">
                  <th className="w-12 px-3 py-2.5 text-xs font-medium text-slate-400 tabular-nums text-right border-r border-slate-200/70">
                    #
                  </th>
                  {table.columns.map((col, colIdx) => {
                    const isNumeric = col.sqlType === 'INTEGER' || col.sqlType === 'DECIMAL';
                    const isSorted = sortConfig?.colIdx === colIdx;
                    return (
                      <th
                        key={col.id}
                        className={`px-3.5 py-2.5 text-xs font-semibold text-slate-700 border-r border-slate-200/70 last:border-r-0 select-none ${
                          isNumeric ? 'text-right' : 'text-left'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => toggleSort(colIdx)}
                          className={`inline-flex items-center gap-1.5 hover:text-slate-900 focus-visible:outline-2 focus-visible:outline-blue-600 ${
                            isNumeric ? 'flex-row-reverse' : ''
                          }`}
                        >
                          <span className="font-mono whitespace-nowrap">{col.name}</span>
                          <span className="text-[11px] font-normal text-slate-400 whitespace-nowrap">
                            {col.sqlType}
                          </span>
                          {isSorted ? (
                            sortConfig.dir === 'asc' ? (
                              <ArrowUp className="w-3 h-3 text-blue-600 shrink-0" />
                            ) : (
                              <ArrowDown className="w-3 h-3 text-blue-600 shrink-0" />
                            )
                          ) : (
                            <ArrowUpDown className="w-3 h-3 text-slate-300 shrink-0" />
                          )}
                        </button>
                      </th>
                    );
                  })}
                  <th className="w-11 px-2 py-2.5 text-center text-xs font-medium text-slate-400">
                    <span className="sr-only">Actions</span>
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200/80">
                {indexedRows.map(({ row, originalIndex }, displayIdx) => (
                  <tr
                    key={originalIndex}
                    className="h-10 hover:bg-slate-50/80 transition-colors duration-100 group"
                  >
                    <td className="px-3 py-2 text-xs text-slate-400 font-mono tabular-nums text-right border-r border-slate-200/60">
                      {displayIdx + 1}
                    </td>
                    {table.columns.map((col, colIdx) => {
                      const cell = row[colIdx] ?? null;
                      const isNumeric = col.sqlType === 'INTEGER' || col.sqlType === 'DECIMAL';
                      const isEditing =
                        editingCell?.rowIdx === originalIndex && editingCell?.colIdx === colIdx;

                      return (
                        <td
                          key={col.id}
                          onClick={() => {
                            if (!isEditing) startEditing(originalIndex, colIdx, cell);
                          }}
                          title="Click to edit cell"
                          className={`px-3.5 py-1.5 text-sm border-r border-slate-200/60 last:border-r-0 cursor-text max-w-[280px] ${
                            isNumeric ? 'text-right font-mono tabular-nums' : 'text-left'
                          }`}
                        >
                          {isEditing ? (
                            <input
                              type="text"
                              autoFocus
                              value={draftValue}
                              onChange={(e) => setDraftValue(e.target.value)}
                              onBlur={commitEdit}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') commitEdit();
                                if (e.key === 'Escape') setEditingCell(null);
                              }}
                              className={`w-full h-7 px-1.5 text-sm bg-white border border-blue-600 rounded focus:outline-none ${
                                isNumeric ? 'text-right font-mono tabular-nums' : 'font-sans'
                              }`}
                            />
                          ) : cell === null ? (
                            <span className="font-mono text-xs text-slate-400 italic">NULL</span>
                          ) : typeof cell === 'boolean' ? (
                            <span className="font-mono text-xs text-slate-700">
                              {cell ? 'true' : 'false'}
                            </span>
                          ) : (
                            <span className="block truncate text-slate-800">{String(cell)}</span>
                          )}
                        </td>
                      );
                    })}
                    <td className="px-2 py-1.5 text-center">
                      <button
                        type="button"
                        onClick={() => onDeleteRow(originalIndex)}
                        aria-label={`Delete row ${originalIndex + 1}`}
                        className="p-1 text-slate-400 hover:text-red-600 opacity-0 group-hover:opacity-100 focus:opacity-100 transition-opacity duration-150 rounded"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}

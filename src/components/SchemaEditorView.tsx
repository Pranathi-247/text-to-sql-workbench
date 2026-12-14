import { useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import type { SqlColumn, SqlColumnType, SqlTable } from '../types/sql';
import { sanitizeIdentifier } from '../utils/textParser';

interface SchemaEditorViewProps {
  table: SqlTable;
  onRenameTable: (newName: string) => void;
  onUpdateColumn: (colId: string, patch: Partial<SqlColumn>) => void;
  onAddColumn: () => void;
  onDeleteColumn: (colId: string) => void;
}

const COLUMN_TYPES: SqlColumnType[] = [
  'INTEGER',
  'DECIMAL',
  'VARCHAR',
  'TEXT',
  'BOOLEAN',
  'DATE',
  'TIMESTAMP',
];

export function SchemaEditorView({
  table,
  onRenameTable,
  onUpdateColumn,
  onAddColumn,
  onDeleteColumn,
}: SchemaEditorViewProps) {
  const [tableNameDraft, setTableNameDraft] = useState(table.name);

  const commitTableName = () => {
    const clean = sanitizeIdentifier(tableNameDraft, table.name);
    setTableNameDraft(clean);
    if (clean !== table.name) {
      onRenameTable(clean);
    }
  };

  return (
    <div className="space-y-5">
      <div className="border border-slate-200 rounded-xl bg-white p-5 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="w-full sm:max-w-sm">
          <label
            htmlFor="schema-table-name"
            className="block text-xs font-medium text-slate-700 mb-1.5"
          >
            SQL Table Name
          </label>
          <input
            id="schema-table-name"
            type="text"
            value={tableNameDraft}
            onChange={(e) => setTableNameDraft(e.target.value)}
            onBlur={commitTableName}
            onKeyDown={(e) => {
              if (e.key === 'Enter') commitTableName();
            }}
            className="w-full h-10 px-3 font-mono text-sm bg-slate-50 border border-slate-200 rounded-lg text-slate-900 focus:bg-white focus:outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-600/15"
          />
        </div>

        <button
          type="button"
          onClick={onAddColumn}
          className="inline-flex items-center gap-1.5 px-4 py-2.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 hover:text-slate-900 whitespace-nowrap shrink-0"
        >
          <Plus className="w-3.5 h-3.5" />
          Add Column
        </button>
      </div>

      <div className="border border-slate-200 rounded-xl bg-white overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200">
                <th className="px-4 py-3 text-xs font-semibold text-slate-700">Column Name</th>
                <th className="px-4 py-3 text-xs font-semibold text-slate-700">SQL Data Type</th>
                <th className="px-4 py-3 text-xs font-semibold text-slate-700 text-center">
                  Primary Key
                </th>
                <th className="px-4 py-3 text-xs font-semibold text-slate-700 text-center">
                  Nullable
                </th>
                <th className="w-16 px-4 py-3 text-right text-xs font-semibold text-slate-700">
                  Remove
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200/80">
              {table.columns.map((col) => (
                <tr key={col.id} className="h-12 hover:bg-slate-50/60">
                  <td className="px-4 py-2">
                    <input
                      type="text"
                      defaultValue={col.name}
                      onBlur={(e) => {
                        const clean = sanitizeIdentifier(e.target.value, col.name);
                        e.target.value = clean;
                        if (clean !== col.name) {
                          onUpdateColumn(col.id, { name: clean });
                        }
                      }}
                      aria-label={`Column name for ${col.name}`}
                      className="w-full min-w-[160px] h-8 px-2.5 font-mono text-xs bg-white border border-slate-200 rounded-md text-slate-900 focus:outline-none focus:border-blue-600"
                    />
                  </td>
                  <td className="px-4 py-2">
                    <select
                      value={col.sqlType}
                      onChange={(e) =>
                        onUpdateColumn(col.id, { sqlType: e.target.value as SqlColumnType })
                      }
                      aria-label={`SQL type for ${col.name}`}
                      className="h-8 px-2.5 font-mono text-xs bg-white border border-slate-200 rounded-md text-slate-900 focus:outline-none focus:border-blue-600"
                    >
                      {COLUMN_TYPES.map((t) => (
                        <option key={t} value={t}>
                          {t}
                        </option>
                      ))}
                    </select>
                  </td>
                  <td className="px-4 py-2 text-center">
                    <input
                      type="checkbox"
                      checked={col.isPrimaryKey}
                      onChange={(e) =>
                        onUpdateColumn(col.id, {
                          isPrimaryKey: e.target.checked,
                          nullable: e.target.checked ? false : col.nullable,
                        })
                      }
                      aria-label={`Primary key for ${col.name}`}
                      className="w-4 h-4 accent-blue-600 rounded cursor-pointer"
                    />
                  </td>
                  <td className="px-4 py-2 text-center">
                    <input
                      type="checkbox"
                      checked={col.nullable}
                      disabled={col.isPrimaryKey}
                      onChange={(e) => onUpdateColumn(col.id, { nullable: e.target.checked })}
                      aria-label={`Nullable for ${col.name}`}
                      className="w-4 h-4 accent-blue-600 rounded cursor-pointer disabled:opacity-40"
                    />
                  </td>
                  <td className="px-4 py-2 text-right">
                    <button
                      type="button"
                      disabled={table.columns.length <= 1}
                      onClick={() => onDeleteColumn(col.id)}
                      aria-label={`Delete column ${col.name}`}
                      className="p-1.5 text-slate-400 hover:text-red-600 disabled:opacity-30 disabled:cursor-not-allowed rounded"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

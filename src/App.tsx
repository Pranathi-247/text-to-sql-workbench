import { useEffect, useMemo, useRef, useState } from 'react';
import { Check, Copy, Download, FileCode2, Table as TableIcon } from 'lucide-react';
import { DataGridView } from './components/DataGridView';
import { SchemaEditorView } from './components/SchemaEditorView';
import { SqlRunnerView } from './components/SqlRunnerView';
import { TextConverterPanel } from './components/TextConverterPanel';
import { TopBar, type WorkspaceTab } from './components/TopBar';
import { WorkspaceSidebar } from './components/WorkspaceSidebar';
import { SAMPLE_PRESETS } from './data/samples';
import type {
  CellValue,
  ParseMode,
  SamplePreset,
  SqlColumn,
  SqlColumnType,
  SqlDialect,
  SqlTable,
} from './types/sql';
import {
  exportTableAsCsv,
  exportTableAsJson,
  exportTableAsMarkdown,
  generateFullSqlScript,
} from './utils/sqlGenerator';
import {
  coerceCellValue,
  deduplicateColumnNames,
  sanitizeIdentifier,
  tryParseStructuredText,
} from './utils/textParser';

const STORAGE_KEY = 'tablesql_workspace_v1';

interface ApiConvertTable {
  name: string;
  description: string;
  columns: Array<{
    name: string;
    sqlType: string;
    nullable: boolean;
    isPrimaryKey: boolean;
  }>;
  rows: Array<{
    cells: Array<{
      value: string;
      isNull: boolean;
    }>;
  }>;
}

const VALID_TYPES = new Set<SqlColumnType>([
  'INTEGER',
  'DECIMAL',
  'BOOLEAN',
  'DATE',
  'TIMESTAMP',
  'VARCHAR',
  'TEXT',
]);

function normalizeSqlType(raw: string): SqlColumnType {
  const upper = raw.trim().toUpperCase();
  if (upper.startsWith('INT') || upper === 'BIGINT' || upper === 'SMALLINT') return 'INTEGER';
  if (upper.startsWith('DEC') || upper.startsWith('NUM') || upper === 'FLOAT' || upper === 'REAL' || upper === 'DOUBLE')
    return 'DECIMAL';
  if (upper.startsWith('BOOL') || upper === 'BIT') return 'BOOLEAN';
  if (upper === 'DATE') return 'DATE';
  if (upper.includes('TIME')) return 'TIMESTAMP';
  if (upper.startsWith('VARCHAR') || upper.startsWith('NVARCHAR') || upper.startsWith('CHAR'))
    return 'VARCHAR';
  if (VALID_TYPES.has(upper as SqlColumnType)) return upper as SqlColumnType;
  return 'TEXT';
}

function getUniqueTableName(desired: string, existingTables: SqlTable[]): string {
  const base = sanitizeIdentifier(desired, 'converted_table');
  const existingNames = new Set(existingTables.map((t) => t.name));
  if (!existingNames.has(base)) return base;
  let counter = 2;
  while (existingNames.has(`${base}_${counter}`)) {
    counter++;
  }
  return `${base}_${counter}`;
}

function createInitialTables(): SqlTable[] {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved) {
      const parsed = JSON.parse(saved) as SqlTable[];
      if (Array.isArray(parsed) && parsed.length > 0) {
        return parsed;
      }
    }
  } catch {
    // ignore storage read error
  }

  const csvPreset = SAMPLE_PRESETS.find((p) => p.id === 'saas-ledger-csv');
  if (csvPreset) {
    const seeded = tryParseStructuredText(csvPreset.text, csvPreset.tableName);
    if (seeded) return [seeded];
  }
  return [];
}

export default function App() {
  const [tables, setTables] = useState<SqlTable[]>(createInitialTables);
  const [activeTableId, setActiveTableId] = useState<string | null>(() => {
    const initial = createInitialTables();
    return initial[0]?.id ?? null;
  });

  const [activeTab, setActiveTab] = useState<WorkspaceTab>('table');
  const [activeNav, setActiveNav] = useState<'converter' | WorkspaceTab>('table');
  const [dialect, setDialect] = useState<SqlDialect>('postgresql');
  const [isMobileSidebarOpen, setIsMobileSidebarOpen] = useState(false);

  // Converter input state
  const defaultProsePreset = SAMPLE_PRESETS[0];
  const [inputText, setInputText] = useState(defaultProsePreset.text);
  const [tableNameInput, setTableNameInput] = useState(defaultProsePreset.tableName);
  const [instructionsInput, setInstructionsInput] = useState('');
  const [parseMode, setParseMode] = useState<ParseMode>('auto');
  const [isConverting, setIsConverting] = useState(false);
  const [convertError, setConvertError] = useState<string | null>(null);
  const [statusNote, setStatusNote] = useState<string | null>(null);

  const [copiedAction, setCopiedAction] = useState<'sql' | 'md' | null>(null);
  const workbenchRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(tables));
    } catch {
      // ignore storage quota errors
    }
  }, [tables]);

  const activeTable = useMemo(
    () => tables.find((t) => t.id === activeTableId) ?? tables[0] ?? null,
    [tables, activeTableId]
  );

  const handleNavigate = (target: 'converter' | WorkspaceTab) => {
    setActiveNav(target);
    if (target === 'converter') {
      window.scrollTo({ top: 0, behavior: 'smooth' });
      document.getElementById('raw-text-input')?.focus();
      return;
    }
    setActiveTab(target);
    workbenchRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const handleNewConversion = () => {
    setInputText('');
    setTableNameInput('');
    setInstructionsInput('');
    setConvertError(null);
    setStatusNote(null);
    setActiveNav('converter');
    window.scrollTo({ top: 0, behavior: 'smooth' });
    setTimeout(() => document.getElementById('raw-text-input')?.focus(), 100);
  };

  const handleLoadPreset = (preset: SamplePreset) => {
    setInputText(preset.text);
    setTableNameInput(preset.tableName);
    setParseMode(preset.recommendedMode);
    setConvertError(null);
    setStatusNote(`Loaded "${preset.title}" sample. Click Convert to SQL Table to generate it.`);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const addExtractedTables = (newTables: SqlTable[], note: string) => {
    setTables((prev) => {
      const updated = [...prev];
      const added: SqlTable[] = [];
      for (const tbl of newTables) {
        const uniqueName = getUniqueTableName(tbl.name, updated);
        const finalized = { ...tbl, name: uniqueName };
        updated.unshift(finalized);
        added.push(finalized);
      }
      if (added[0]) {
        setActiveTableId(added[0].id);
      }
      return updated;
    });
    setStatusNote(note);
    setActiveTab('sql');
    setActiveNav('sql');
  };

  const handleConvert = async () => {
    const trimmed = inputText.trim();
    if (!trimmed) {
      setConvertError('Please paste text or upload a file to convert.');
      return;
    }

    setConvertError(null);
    setStatusNote(null);

    if (parseMode !== 'ai') {
      const structured = tryParseStructuredText(trimmed, tableNameInput);
      if (structured) {
        addExtractedTables(
          [structured],
          `Converted ${structured.rows.length} rows into SQL table "${structured.name}".`
        );
        return;
      }
      if (parseMode === 'delimiter') {
        setConvertError(
          'Could not detect consistent CSV, TSV, Markdown, JSON, or Key-Value structure. Switch to Auto Detect or AI Structuring for freeform text.'
        );
        return;
      }
    }

    // AI extraction via server-side Gemini endpoint
    setIsConverting(true);
    try {
      const res = await fetch('/api/convert', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          text: trimmed,
          tableName: tableNameInput.trim(),
          instructions: instructionsInput.trim(),
        }),
      });

      const data = (await res.json()) as { tables?: ApiConvertTable[]; error?: string };
      if (!res.ok || !data.tables) {
        throw new Error(data.error || 'Failed to convert text into SQL tables.');
      }

      const now = new Date().toISOString();
      const converted: SqlTable[] = data.tables.map((rawTable, tIdx) => {
        const colNames = deduplicateColumnNames(rawTable.columns.map((c) => c.name));
        const columns: SqlColumn[] = rawTable.columns.map((c, cIdx) => ({
          id: `col_${cIdx}_${Math.random().toString(36).slice(2, 7)}`,
          name: colNames[cIdx],
          sqlType: normalizeSqlType(c.sqlType),
          nullable: Boolean(c.nullable),
          isPrimaryKey: Boolean(c.isPrimaryKey),
        }));

        const rows: CellValue[][] = rawTable.rows.map((r) =>
          columns.map((col, cIdx) => {
            const cell = r.cells?.[cIdx];
            if (!cell || cell.isNull) return null;
            return coerceCellValue(cell.value, col.sqlType);
          })
        );

        return {
          id: `tbl_${Date.now()}_${tIdx}_${Math.random().toString(36).slice(2, 7)}`,
          name: sanitizeIdentifier(rawTable.name, 'extracted_table'),
          description: rawTable.description || 'Extracted from text via AI.',
          columns,
          rows,
          sourceType: 'ai',
          createdAt: now,
          updatedAt: now,
        };
      });

      const totalRows = converted.reduce((sum, t) => sum + t.rows.length, 0);
      addExtractedTables(
        converted,
        `Extracted ${converted.length} SQL ${converted.length === 1 ? 'table' : 'tables'} (${totalRows} total rows).`
      );
    } catch (err) {
      setConvertError(err instanceof Error ? err.message : 'Conversion failed.');
    } finally {
      setIsConverting(false);
    }
  };

  const updateActiveTable = (updater: (prev: SqlTable) => SqlTable) => {
    if (!activeTable) return;
    setTables((prev) =>
      prev.map((t) =>
        t.id === activeTable.id
          ? { ...updater(t), updatedAt: new Date().toISOString() }
          : t
      )
    );
  };

  const handleDeleteTable = (id: string) => {
    setTables((prev) => {
      const next = prev.filter((t) => t.id !== id);
      if (activeTableId === id) {
        setActiveTableId(next[0]?.id ?? null);
      }
      return next;
    });
  };

  const handleUpdateCell = (rowIndex: number, colIndex: number, value: CellValue) => {
    updateActiveTable((tbl) => ({
      ...tbl,
      rows: tbl.rows.map((r, rIdx) =>
        rIdx === rowIndex ? r.map((c, cIdx) => (cIdx === colIndex ? value : c)) : r
      ),
    }));
  };

  const handleAddRow = () => {
    updateActiveTable((tbl) => ({
      ...tbl,
      rows: [
        ...tbl.rows,
        tbl.columns.map((c, idx) => {
          if (idx === 0 && c.isPrimaryKey && c.sqlType === 'INTEGER') {
            const numericIds = tbl.rows
              .map((r) => Number(r[0]))
              .filter((n) => !Number.isNaN(n));
            return numericIds.length > 0 ? Math.max(...numericIds) + 1 : 1;
          }
          return null;
        }),
      ],
    }));
  };

  const handleDeleteRow = (rowIndex: number) => {
    updateActiveTable((tbl) => ({
      ...tbl,
      rows: tbl.rows.filter((_, idx) => idx !== rowIndex),
    }));
  };

  const handleRenameTable = (newName: string) => {
    if (!activeTable) return;
    const otherTables = tables.filter((t) => t.id !== activeTable.id);
    const unique = getUniqueTableName(newName, otherTables);
    updateActiveTable((tbl) => ({ ...tbl, name: unique }));
  };

  const handleUpdateColumn = (colId: string, patch: Partial<SqlColumn>) => {
    updateActiveTable((tbl) => {
      const colIndex = tbl.columns.findIndex((c) => c.id === colId);
      if (colIndex === -1) return tbl;

      const updatedCols = tbl.columns.map((c) => (c.id === colId ? { ...c, ...patch } : c));
      const newType = patch.sqlType;

      const updatedRows =
        newType !== undefined
          ? tbl.rows.map((r) =>
              r.map((cell, idx) =>
                idx === colIndex
                  ? coerceCellValue(cell === null ? null : String(cell), newType)
                  : cell
              )
            )
          : tbl.rows;

      return { ...tbl, columns: updatedCols, rows: updatedRows };
    });
  };

  const handleAddColumn = () => {
    updateActiveTable((tbl) => {
      const existingNames = new Set(tbl.columns.map((c) => c.name));
      let idx = tbl.columns.length + 1;
      while (existingNames.has(`column_${idx}`)) idx++;
      const newCol: SqlColumn = {
        id: `col_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        name: `column_${idx}`,
        sqlType: 'TEXT',
        nullable: true,
        isPrimaryKey: false,
      };
      return {
        ...tbl,
        columns: [...tbl.columns, newCol],
        rows: tbl.rows.map((r) => [...r, null]),
      };
    });
  };

  const handleDeleteColumn = (colId: string) => {
    updateActiveTable((tbl) => {
      const colIdx = tbl.columns.findIndex((c) => c.id === colId);
      if (colIdx === -1 || tbl.columns.length <= 1) return tbl;
      return {
        ...tbl,
        columns: tbl.columns.filter((_, i) => i !== colIdx),
        rows: tbl.rows.map((r) => r.filter((_, i) => i !== colIdx)),
      };
    });
  };

  const handleCopyAction = async (kind: 'sql' | 'md') => {
    if (!activeTable) return;
    const text =
      kind === 'sql'
        ? generateFullSqlScript(activeTable, dialect)
        : exportTableAsMarkdown(activeTable);
    try {
      await navigator.clipboard.writeText(text);
      setCopiedAction(kind);
      setTimeout(() => setCopiedAction(null), 1800);
    } catch {
      // ignore clipboard errors
    }
  };

  const handleDownloadExport = (format: 'csv' | 'json') => {
    if (!activeTable) return;
    const content =
      format === 'csv' ? exportTableAsCsv(activeTable) : exportTableAsJson(activeTable);
    const mime = format === 'csv' ? 'text/csv;charset=utf-8' : 'application/json;charset=utf-8';
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${activeTable.name}.${format}`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div id="top" className="min-h-screen flex flex-col bg-slate-50 text-slate-900">
      <TopBar
        activeSection={activeNav}
        onNavigate={handleNavigate}
        onNewTable={handleNewConversion}
        onToggleSidebar={() => setIsMobileSidebarOpen((v) => !v)}
      />

      <div className="flex-1 flex min-h-0">
        <WorkspaceSidebar
          tables={tables}
          activeTableId={activeTable?.id ?? null}
          presets={SAMPLE_PRESETS}
          isOpenMobile={isMobileSidebarOpen}
          onCloseMobile={() => setIsMobileSidebarOpen(false)}
          onSelectTable={(id) => setActiveTableId(id)}
          onDeleteTable={handleDeleteTable}
          onLoadPreset={handleLoadPreset}
        />

        <main className="flex-1 min-w-0 p-4 sm:p-6 lg:p-8 space-y-8">
          <TextConverterPanel
            inputText={inputText}
            tableNameInput={tableNameInput}
            instructionsInput={instructionsInput}
            parseMode={parseMode}
            isConverting={isConverting}
            errorMessage={convertError}
            statusNote={statusNote}
            onChangeText={setInputText}
            onChangeTableName={setTableNameInput}
            onChangeInstructions={setInstructionsInput}
            onChangeParseMode={setParseMode}
            onConvert={handleConvert}
            onClear={() => {
              setInputText('');
              setConvertError(null);
              setStatusNote(null);
            }}
          />

          <div ref={workbenchRef} className="space-y-4">
            {isConverting ? (
              <div
                aria-busy="true"
                className="bg-white border border-slate-200 rounded-xl p-6 space-y-4"
              >
                <div className="flex items-center justify-between">
                  <div className="h-5 w-48 bg-slate-200 rounded animate-pulse" />
                  <div className="h-8 w-56 bg-slate-100 rounded animate-pulse" />
                </div>
                <div className="border border-slate-200 rounded-lg overflow-hidden">
                  {[0, 1, 2, 3].map((row) => (
                    <div
                      key={row}
                      className="h-10 px-4 flex items-center gap-4 border-b border-slate-100 last:border-b-0"
                    >
                      <div className="h-3 w-12 bg-slate-200 rounded animate-pulse" />
                      <div className="h-3 w-40 bg-slate-100 rounded animate-pulse" />
                      <div className="h-3 w-28 bg-slate-100 rounded animate-pulse" />
                      <div className="h-3 w-24 bg-slate-100 rounded animate-pulse ml-auto" />
                    </div>
                  ))}
                </div>
              </div>
            ) : !activeTable ? (
              <div className="bg-white border border-slate-200 rounded-xl py-16 px-6 text-center">
                <TableIcon className="w-8 h-8 text-slate-400 mx-auto mb-3" />
                <h2 className="font-display text-base font-semibold text-slate-900">
                  No SQL Table Selected
                </h2>
                <p className="mt-1 text-sm text-slate-600 max-w-md mx-auto">
                  Convert the text above or select one of the sample inputs from the sidebar to
                  inspect rows, edit columns, and run SQL queries.
                </p>
                <button
                  type="button"
                  onClick={handleConvert}
                  disabled={!inputText.trim()}
                  className="mt-5 px-4 py-2 text-xs font-semibold text-white bg-blue-600 rounded-lg hover:bg-blue-700 disabled:opacity-50"
                >
                  Convert Current Text
                </button>
              </div>
            ) : (
              <section
                aria-labelledby="active-table-heading"
                className="bg-white border border-slate-200 rounded-xl p-5 lg:p-6 space-y-5"
              >
                {/* Table Header & Export Actions */}
                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-4 border-b border-slate-200">
                  <div>
                    <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                      <h2
                        id="active-table-heading"
                        className="font-mono text-lg font-semibold text-slate-900"
                      >
                        {activeTable.name}
                      </h2>
                      <span className="text-xs text-slate-500 tabular-nums">
                        {activeTable.rows.length} rows · {activeTable.columns.length} columns ·
                        Source: {activeTable.sourceType.toUpperCase()}
                      </span>
                    </div>
                    {activeTable.description && (
                      <p className="mt-1 text-xs text-slate-600">{activeTable.description}</p>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => handleCopyAction('sql')}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 whitespace-nowrap shrink-0"
                    >
                      {copiedAction === 'sql' ? (
                        <>
                          <Check className="w-3.5 h-3.5 text-emerald-600" />
                          Copied SQL
                        </>
                      ) : (
                        <>
                          <FileCode2 className="w-3.5 h-3.5" />
                          Copy SQL
                        </>
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => handleCopyAction('md')}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 whitespace-nowrap shrink-0"
                    >
                      {copiedAction === 'md' ? (
                        <>
                          <Check className="w-3.5 h-3.5 text-emerald-600" />
                          Copied Markdown
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5" />
                          Markdown
                        </>
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDownloadExport('csv')}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 whitespace-nowrap shrink-0"
                    >
                      <Download className="w-3.5 h-3.5" />
                      CSV
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDownloadExport('json')}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 whitespace-nowrap shrink-0"
                    >
                      <Download className="w-3.5 h-3.5" />
                      JSON
                    </button>
                  </div>
                </div>

                {/* Workbench View Tabs */}
                <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg w-fit">
                  {(
                    [
                      { id: 'table', label: 'Table View' },
                      { id: 'sql', label: 'SQL Script & Runner' },
                      { id: 'schema', label: 'Schema Editor' },
                    ] as const
                  ).map((tab) => (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => {
                        setActiveTab(tab.id);
                        setActiveNav(tab.id);
                      }}
                      className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors duration-150 whitespace-nowrap shrink-0 ${
                        activeTab === tab.id
                          ? 'bg-white text-slate-900 shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>

                {activeTab === 'table' && (
                  <DataGridView
                    table={activeTable}
                    onUpdateCell={handleUpdateCell}
                    onAddRow={handleAddRow}
                    onDeleteRow={handleDeleteRow}
                  />
                )}

                {activeTab === 'sql' && (
                  <SqlRunnerView
                    activeTable={activeTable}
                    allTables={tables}
                    dialect={dialect}
                    onChangeDialect={setDialect}
                  />
                )}

                {activeTab === 'schema' && (
                  <SchemaEditorView
                    key={activeTable.id}
                    table={activeTable}
                    onRenameTable={handleRenameTable}
                    onUpdateColumn={handleUpdateColumn}
                    onAddColumn={handleAddColumn}
                    onDeleteColumn={handleDeleteColumn}
                  />
                )}
              </section>
            )}
          </div>
        </main>
      </div>
    </div>
  );
}

import { useEffect, useMemo, useState } from 'react';
import { AlertCircle, Check, Copy, Download, Loader2, Play, Sparkles } from 'lucide-react';
import type { QueryResult, SqlDialect, SqlTable } from '../types/sql';
import { executeSqlAgainstTables } from '../utils/sqlEngine';
import { generateFullSqlScript } from '../utils/sqlGenerator';

interface SqlRunnerViewProps {
  activeTable: SqlTable;
  allTables: SqlTable[];
  dialect: SqlDialect;
  onChangeDialect: (dialect: SqlDialect) => void;
}

export function SqlRunnerView({
  activeTable,
  allTables,
  dialect,
  onChangeDialect,
}: SqlRunnerViewProps) {
  const [scriptScope, setScriptScope] = useState<'active' | 'all'>('active');
  const [copiedSql, setCopiedSql] = useState(false);

  const [nlQuestion, setNlQuestion] = useState('');
  const [isTranslatingNl, setIsTranslatingNl] = useState(false);
  const [nlExplanation, setNlExplanation] = useState<string | null>(null);
  const [nlError, setNlError] = useState<string | null>(null);

  const [queryText, setQueryText] = useState(
    `SELECT * FROM ${activeTable.name} LIMIT 25;`
  );
  const [queryResult, setQueryResult] = useState<QueryResult | null>(null);
  const [queryError, setQueryError] = useState<string | null>(null);

  const generatedSql = useMemo(() => {
    if (scriptScope === 'all' && allTables.length > 1) {
      return allTables.map((t) => generateFullSqlScript(t, dialect)).join('\n\n');
    }
    return generateFullSqlScript(activeTable, dialect);
  }, [activeTable, allTables, dialect, scriptScope]);

  const runQuery = (sqlToRun = queryText) => {
    setQueryError(null);
    try {
      const result = executeSqlAgainstTables(sqlToRun, allTables);
      setQueryResult(result);
    } catch (err) {
      setQueryResult(null);
      setQueryError(err instanceof Error ? err.message : 'Failed to execute SQL query.');
    }
  };

  // Re-run default select when active table changes
  useEffect(() => {
    const defaultSql = `SELECT * FROM ${activeTable.name} LIMIT 25;`;
    setQueryText(defaultSql);
    setNlExplanation(null);
    setNlError(null);
    try {
      const result = executeSqlAgainstTables(defaultSql, allTables);
      setQueryResult(result);
      setQueryError(null);
    } catch (err) {
      setQueryResult(null);
      setQueryError(err instanceof Error ? err.message : 'Query error');
    }
  }, [activeTable.id, activeTable.name, activeTable.rows, activeTable.columns, allTables]);

  const handleCopySql = async () => {
    try {
      await navigator.clipboard.writeText(generatedSql);
      setCopiedSql(true);
      setTimeout(() => setCopiedSql(false), 1800);
    } catch {
      // clipboard fallback ignored
    }
  };

  const handleDownloadSql = () => {
    const blob = new Blob([generatedSql], { type: 'text/sql;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${scriptScope === 'all' ? 'workspace_schema' : activeTable.name}.sql`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleNlToSql = async () => {
    const q = nlQuestion.trim();
    if (!q) return;
    setIsTranslatingNl(true);
    setNlError(null);
    setNlExplanation(null);

    try {
      const res = await fetch('/api/nl-to-sql', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          question: q,
          dialect,
          tables: allTables.map((t) => ({
            name: t.name,
            columns: t.columns.map((c) => ({ name: c.name, sqlType: c.sqlType })),
          })),
        }),
      });
      const data = (await res.json()) as { sql?: string; explanation?: string; error?: string };
      if (!res.ok || !data.sql) {
        throw new Error(data.error || 'Could not generate SQL for that question.');
      }
      setQueryText(data.sql);
      setNlExplanation(data.explanation || null);
      runQuery(data.sql);
    } catch (err) {
      setNlError(err instanceof Error ? err.message : 'Failed to translate question to SQL.');
    } finally {
      setIsTranslatingNl(false);
    }
  };

  const dialects: Array<{ id: SqlDialect; label: string }> = [
    { id: 'sqlite', label: 'SQLite' },
    { id: 'postgresql', label: 'PostgreSQL' },
    { id: 'mysql', label: 'MySQL' },
    { id: 'sqlserver', label: 'SQL Server' },
  ];

  const numericCol = activeTable.columns.find(
    (c) => (c.sqlType === 'INTEGER' || c.sqlType === 'DECIMAL') && !c.isPrimaryKey
  );
  const groupCol = activeTable.columns.find(
    (c) => (c.sqlType === 'VARCHAR' || c.sqlType === 'TEXT' || c.sqlType === 'BOOLEAN') && !c.isPrimaryKey
  );

  const quickQueries = [
    {
      label: 'All rows',
      sql: `SELECT * FROM ${activeTable.name};`,
    },
    {
      label: 'Row count',
      sql: `SELECT COUNT(*) AS total_rows FROM ${activeTable.name};`,
    },
    ...(groupCol
      ? [
          {
            label: `Group by ${groupCol.name}`,
            sql: numericCol
              ? `SELECT ${groupCol.name}, COUNT(*) AS row_count, SUM(${numericCol.name}) AS total_${numericCol.name}\nFROM ${activeTable.name}\nGROUP BY ${groupCol.name}\nORDER BY row_count DESC;`
              : `SELECT ${groupCol.name}, COUNT(*) AS row_count\nFROM ${activeTable.name}\nGROUP BY ${groupCol.name}\nORDER BY row_count DESC;`,
          },
        ]
      : []),
    ...(numericCol
      ? [
          {
            label: `Top by ${numericCol.name}`,
            sql: `SELECT * FROM ${activeTable.name}\nORDER BY ${numericCol.name} DESC\nLIMIT 5;`,
          },
        ]
      : []),
  ];

  return (
    <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
      {/* Left: Generated DDL + DML SQL Script */}
      <section className="xl:col-span-5 border border-slate-200 rounded-xl bg-white overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2 bg-slate-50">
          <h3 className="text-xs font-semibold text-slate-800">Generated SQL Script</h3>

          <div className="flex items-center gap-2">
            {allTables.length > 1 && (
              <div className="flex items-center p-0.5 bg-slate-200/70 rounded-md">
                <button
                  type="button"
                  onClick={() => setScriptScope('active')}
                  className={`px-2 py-1 text-[11px] font-medium rounded transition-colors whitespace-nowrap ${
                    scriptScope === 'active'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Active Table
                </button>
                <button
                  type="button"
                  onClick={() => setScriptScope('all')}
                  className={`px-2 py-1 text-[11px] font-medium rounded transition-colors whitespace-nowrap ${
                    scriptScope === 'all'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  All Tables
                </button>
              </div>
            )}

            <button
              type="button"
              onClick={handleCopySql}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-md hover:bg-slate-50 whitespace-nowrap shrink-0"
            >
              {copiedSql ? (
                <>
                  <Check className="w-3.5 h-3.5 text-emerald-600" />
                  Copied
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5" />
                  Copy
                </>
              )}
            </button>
            <button
              type="button"
              onClick={handleDownloadSql}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-md hover:bg-slate-50 whitespace-nowrap shrink-0"
            >
              <Download className="w-3.5 h-3.5" />
              .sql
            </button>
          </div>
        </div>

        <div className="px-4 py-2.5 border-b border-slate-200 bg-white flex items-center gap-1 overflow-x-auto">
          {dialects.map((d) => (
            <button
              key={d.id}
              type="button"
              onClick={() => onChangeDialect(d.id)}
              className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                dialect === d.id
                  ? 'bg-blue-50 text-blue-700'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
              }`}
            >
              {d.label}
            </button>
          ))}
        </div>

        <div className="bg-slate-950 text-slate-100 p-4 max-h-[520px] overflow-auto">
          <pre className="font-mono text-xs leading-relaxed whitespace-pre">
            <code>{generatedSql}</code>
          </pre>
        </div>
      </section>

      {/* Right: Interactive SQL Query Console & Results */}
      <section className="xl:col-span-7 space-y-4">
        <div className="border border-slate-200 rounded-xl bg-white p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-xs font-semibold text-slate-800">Live SQL Query Console</h3>
            <div className="flex flex-wrap items-center gap-1.5">
              {quickQueries.map((qq) => (
                <button
                  key={qq.label}
                  type="button"
                  onClick={() => {
                    setQueryText(qq.sql);
                    runQuery(qq.sql);
                  }}
                  className="px-2.5 py-1 text-xs font-medium text-slate-600 bg-slate-100 hover:bg-slate-200/80 hover:text-slate-900 rounded-md transition-colors whitespace-nowrap shrink-0"
                >
                  {qq.label}
                </button>
              ))}
            </div>
          </div>

          {/* Natural language to SQL bar */}
          <div className="flex flex-col sm:flex-row gap-2">
            <input
              type="text"
              value={nlQuestion}
              onChange={(e) => setNlQuestion(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') handleNlToSql();
              }}
              placeholder="Ask a question in plain English (e.g. total revenue grouped by plan)..."
              aria-label="Ask a SQL question in plain English"
              className="flex-1 h-9 px-3 text-xs bg-slate-50 border border-slate-200 rounded-lg text-slate-900 placeholder:text-slate-400 focus:bg-white focus:outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-600/15"
            />
            <button
              type="button"
              disabled={isTranslatingNl || !nlQuestion.trim()}
              onClick={handleNlToSql}
              className="inline-flex items-center justify-center gap-1.5 px-3.5 h-9 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 disabled:opacity-50 whitespace-nowrap shrink-0"
            >
              {isTranslatingNl ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Sparkles className="w-3.5 h-3.5 text-blue-600" />
              )}
              Translate to SQL
            </button>
          </div>

          {nlError && (
            <div className="flex items-start gap-2 p-2.5 rounded-lg bg-red-50 border border-red-200 text-red-800 text-xs">
              <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
              <span>{nlError}</span>
            </div>
          )}

          {nlExplanation && !nlError && (
            <p className="text-xs text-slate-600">{nlExplanation}</p>
          )}

          <textarea
            rows={4}
            value={queryText}
            onChange={(e) => setQueryText(e.target.value)}
            onKeyDown={(e) => {
              if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
                e.preventDefault();
                runQuery();
              }
            }}
            aria-label="SQL query editor"
            className="w-full p-3 font-mono text-xs leading-relaxed bg-slate-950 text-slate-100 rounded-lg border border-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-600/40 resize-y"
          />

          <div className="flex items-center justify-between gap-3">
            <span className="text-xs text-slate-500">
              Press Cmd/Ctrl + Enter to run against {allTables.length} workspace{' '}
              {allTables.length === 1 ? 'table' : 'tables'}
            </span>
            <button
              type="button"
              onClick={() => runQuery()}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-blue-600 rounded-lg hover:bg-blue-700 transition-colors whitespace-nowrap shrink-0"
            >
              <Play className="w-3.5 h-3.5" />
              Run SQL
            </button>
          </div>
        </div>

        {queryError && (
          <div
            role="alert"
            className="flex items-start gap-2.5 p-3.5 rounded-xl bg-red-50 border border-red-200 text-red-800 text-xs"
          >
            <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
            <div className="font-mono leading-relaxed">{queryError}</div>
          </div>
        )}

        {queryResult && !queryError && (
          <div className="border border-slate-200 rounded-xl bg-white overflow-hidden">
            <div className="px-4 py-2.5 border-b border-slate-200 bg-slate-50 flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-slate-700">Query Output</span>
              <span className="text-xs text-slate-500 tabular-nums">{queryResult.message}</span>
            </div>

            {queryResult.columns.length > 0 && queryResult.rows.length > 0 ? (
              <div className="overflow-x-auto max-h-[340px]">
                <table className="w-full border-collapse text-left">
                  <thead className="sticky top-0 bg-slate-50 border-b border-slate-200">
                    <tr>
                      {queryResult.columns.map((col) => (
                        <th
                          key={col}
                          className="px-3.5 py-2 text-xs font-mono font-semibold text-slate-700 border-r border-slate-200/70 last:border-r-0 whitespace-nowrap"
                        >
                          {col}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200/80">
                    {queryResult.rows.map((row, idx) => (
                      <tr key={idx} className="h-9 hover:bg-slate-50/80">
                        {queryResult.columns.map((col) => {
                          const val = row[col];
                          const isNum = typeof val === 'number';
                          return (
                            <td
                              key={col}
                              className={`px-3.5 py-1.5 text-xs border-r border-slate-200/60 last:border-r-0 whitespace-nowrap ${
                                isNum ? 'text-right font-mono tabular-nums' : 'text-slate-800'
                              }`}
                            >
                              {val === null || val === undefined ? (
                                <span className="font-mono text-slate-400 italic">NULL</span>
                              ) : (
                                String(val)
                              )}
                            </td>
                          );
                        })}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <div className="p-6 text-center text-xs text-slate-500">
                {queryResult.message || 'No tabular rows returned.'}
              </div>
            )}
          </div>
        )}
      </section>
    </div>
  );
}

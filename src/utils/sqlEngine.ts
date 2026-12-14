import alasql from 'alasql';
import type { QueryResult, SqlTable } from '../types/sql';

export function executeSqlAgainstTables(
  sqlInput: string,
  tables: SqlTable[]
): QueryResult {
  const trimmed = sqlInput.trim();
  if (!trimmed) {
    throw new Error('Enter a SQL query to run.');
  }

  const startedAt = performance.now();
  const dbId = `tablesql_ws_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;

  try {
    alasql(`CREATE DATABASE ${dbId}`);
    alasql(`USE ${dbId}`);

    for (const table of tables) {
      const colDefs = table.columns
        .map((c) => {
          const typeStr =
            c.sqlType === 'INTEGER'
              ? 'INT'
              : c.sqlType === 'DECIMAL'
              ? 'FLOAT'
              : c.sqlType === 'BOOLEAN'
              ? 'BOOLEAN'
              : 'STRING';
          return `[${c.name}] ${typeStr}`;
        })
        .join(', ');

      alasql(`CREATE TABLE [${table.name}] (${colDefs})`);

      const records = table.rows.map((row) => {
        const obj: Record<string, unknown> = {};
        table.columns.forEach((col, idx) => {
          obj[col.name] = row[idx] ?? null;
        });
        return obj;
      });

      const db = alasql.databases[dbId];
      if (db && db.tables[table.name]) {
        db.tables[table.name].data = records;
      }
    }

    const rawResult = alasql(trimmed);
    const elapsed = Math.max(0.1, Number((performance.now() - startedAt).toFixed(2)));

    // Handle multi-statement vs single statement output
    const statements = trimmed
      .split(';')
      .map((s) => s.trim())
      .filter(Boolean);

    let resultData: unknown = rawResult;
    if (statements.length > 1 && Array.isArray(rawResult)) {
      // Find the last SELECT array result or last element
      const lastArray = [...rawResult].reverse().find((item) => Array.isArray(item));
      resultData = lastArray ?? rawResult[rawResult.length - 1];
    }

    if (Array.isArray(resultData)) {
      const rows = resultData as Record<string, unknown>[];
      const colSet = new Set<string>();
      rows.forEach((r) => {
        if (r && typeof r === 'object') {
          Object.keys(r).forEach((k) => colSet.add(k));
        }
      });
      const columns = Array.from(colSet);
      return {
        columns,
        rows,
        executionTimeMs: elapsed,
        statementCount: statements.length,
        message:
          rows.length === 0
            ? 'Query executed successfully. 0 rows returned.'
            : `${rows.length} row${rows.length === 1 ? '' : 's'} returned in ${elapsed} ms.`,
      };
    }

    const affected = typeof resultData === 'number' ? resultData : 0;
    return {
      columns: [],
      rows: [],
      executionTimeMs: elapsed,
      statementCount: statements.length,
      message: `Statement executed successfully (${affected} row${affected === 1 ? '' : 's'} affected) in ${elapsed} ms.`,
    };
  } finally {
    try {
      alasql(`DROP DATABASE IF EXISTS ${dbId}`);
    } catch {
      // ignore cleanup error
    }
  }
}

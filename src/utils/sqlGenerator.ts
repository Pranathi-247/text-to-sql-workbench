import type { CellValue, SqlColumnType, SqlDialect, SqlTable } from '../types/sql';

export function quoteIdentifier(name: string, dialect: SqlDialect): string {
  switch (dialect) {
    case 'mysql':
      return `\`${name.replace(/`/g, '``')}\``;
    case 'sqlserver':
      return `[${name.replace(/\]/g, ']]')}]`;
    case 'postgresql':
    case 'sqlite':
    default:
      return `"${name.replace(/"/g, '""')}"`;
  }
}

export function mapSqlType(sqlType: SqlColumnType, dialect: SqlDialect, isPrimaryKey: boolean): string {
  if (dialect === 'sqlite') {
    if (sqlType === 'INTEGER') return 'INTEGER';
    if (sqlType === 'DECIMAL') return 'REAL';
    if (sqlType === 'BOOLEAN') return 'INTEGER';
    return 'TEXT';
  }

  if (dialect === 'postgresql') {
    switch (sqlType) {
      case 'INTEGER':
        return isPrimaryKey ? 'INTEGER' : 'INTEGER';
      case 'DECIMAL':
        return 'NUMERIC(12, 2)';
      case 'BOOLEAN':
        return 'BOOLEAN';
      case 'DATE':
        return 'DATE';
      case 'TIMESTAMP':
        return 'TIMESTAMP';
      case 'VARCHAR':
        return 'VARCHAR(255)';
      case 'TEXT':
      default:
        return 'TEXT';
    }
  }

  if (dialect === 'mysql') {
    switch (sqlType) {
      case 'INTEGER':
        return 'INT';
      case 'DECIMAL':
        return 'DECIMAL(12, 2)';
      case 'BOOLEAN':
        return 'TINYINT(1)';
      case 'DATE':
        return 'DATE';
      case 'TIMESTAMP':
        return 'DATETIME';
      case 'VARCHAR':
        return 'VARCHAR(255)';
      case 'TEXT':
      default:
        return 'TEXT';
    }
  }

  // sqlserver
  switch (sqlType) {
    case 'INTEGER':
      return 'INT';
    case 'DECIMAL':
      return 'DECIMAL(12, 2)';
    case 'BOOLEAN':
      return 'BIT';
    case 'DATE':
      return 'DATE';
    case 'TIMESTAMP':
      return 'DATETIME2';
    case 'VARCHAR':
      return 'NVARCHAR(255)';
    case 'TEXT':
    default:
      return 'NVARCHAR(MAX)';
  }
}

export function formatSqlLiteral(
  value: CellValue,
  sqlType: SqlColumnType,
  dialect: SqlDialect
): string {
  if (value === null || value === undefined) return 'NULL';

  if (sqlType === 'BOOLEAN' || typeof value === 'boolean') {
    const boolVal =
      typeof value === 'boolean'
        ? value
        : String(value).toLowerCase() === 'true' || String(value) === '1';
    if (dialect === 'postgresql') return boolVal ? 'TRUE' : 'FALSE';
    return boolVal ? '1' : '0';
  }

  if (sqlType === 'INTEGER' || sqlType === 'DECIMAL') {
    if (typeof value === 'number' && !Number.isNaN(value)) {
      return String(value);
    }
    const numeric = Number(String(value).replace(/[$,]/g, ''));
    if (!Number.isNaN(numeric) && String(value).trim() !== '') {
      return String(numeric);
    }
  }

  const escaped = String(value).replace(/'/g, "''");
  return `'${escaped}'`;
}

export function generateCreateTableSql(table: SqlTable, dialect: SqlDialect): string {
  const tableName = quoteIdentifier(table.name, dialect);
  const pkColumns = table.columns.filter((c) => c.isPrimaryKey);

  const colDefs = table.columns.map((col) => {
    const colName = quoteIdentifier(col.name, dialect);
    const colType = mapSqlType(col.sqlType, dialect, col.isPrimaryKey);
    const nullClause = col.isPrimaryKey || !col.nullable ? ' NOT NULL' : '';
    const inlinePk = pkColumns.length === 1 && col.isPrimaryKey ? ' PRIMARY KEY' : '';
    return `  ${colName} ${colType}${nullClause}${inlinePk}`;
  });

  if (pkColumns.length > 1) {
    const pkList = pkColumns.map((c) => quoteIdentifier(c.name, dialect)).join(', ');
    colDefs.push(`  PRIMARY KEY (${pkList})`);
  }

  return `CREATE TABLE ${tableName} (\n${colDefs.join(',\n')}\n);`;
}

export function generateInsertSql(table: SqlTable, dialect: SqlDialect): string {
  if (table.rows.length === 0) return '';
  const tableName = quoteIdentifier(table.name, dialect);
  const colList = table.columns.map((c) => quoteIdentifier(c.name, dialect)).join(', ');

  const valueLines = table.rows.map((row) => {
    const literals = table.columns.map((col, idx) =>
      formatSqlLiteral(row[idx] ?? null, col.sqlType, dialect)
    );
    return `  (${literals.join(', ')})`;
  });

  return `INSERT INTO ${tableName} (${colList})\nVALUES\n${valueLines.join(',\n')};`;
}

export function generateFullSqlScript(table: SqlTable, dialect: SqlDialect): string {
  const ddl = generateCreateTableSql(table, dialect);
  const dml = generateInsertSql(table, dialect);
  return dml ? `${ddl}\n\n${dml}` : ddl;
}

export function exportTableAsCsv(table: SqlTable): string {
  const escapeCsv = (val: CellValue) => {
    if (val === null || val === undefined) return '';
    const str = String(val);
    if (/[",\n\r]/.test(str)) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };

  const headerLine = table.columns.map((c) => escapeCsv(c.name)).join(',');
  const rowLines = table.rows.map((row) => row.map((cell) => escapeCsv(cell)).join(','));
  return [headerLine, ...rowLines].join('\n');
}

export function exportTableAsJson(table: SqlTable): string {
  const records = table.rows.map((row) => {
    const obj: Record<string, CellValue> = {};
    table.columns.forEach((col, idx) => {
      obj[col.name] = row[idx] ?? null;
    });
    return obj;
  });
  return JSON.stringify(records, null, 2);
}

export function exportTableAsMarkdown(table: SqlTable): string {
  const header = `| ${table.columns.map((c) => c.name).join(' | ')} |`;
  const sep = `| ${table.columns.map(() => '---').join(' | ')} |`;
  const rows = table.rows.map(
    (row) =>
      `| ${table.columns
        .map((_, idx) => {
          const v = row[idx];
          return v === null || v === undefined ? '' : String(v).replace(/\|/g, '\\|');
        })
        .join(' | ')} |`
  );
  return [header, sep, ...rows].join('\n');
}

export type SqlColumnType =
  | 'INTEGER'
  | 'DECIMAL'
  | 'BOOLEAN'
  | 'DATE'
  | 'TIMESTAMP'
  | 'VARCHAR'
  | 'TEXT';

export type SqlDialect = 'sqlite' | 'postgresql' | 'mysql' | 'sqlserver';

export type ParseMode = 'auto' | 'ai' | 'delimiter';

export interface SqlColumn {
  id: string;
  name: string;
  sqlType: SqlColumnType;
  nullable: boolean;
  isPrimaryKey: boolean;
}

export type CellValue = string | number | boolean | null;

export interface SqlTable {
  id: string;
  name: string;
  description: string;
  columns: SqlColumn[];
  rows: CellValue[][];
  sourceType: 'ai' | 'csv' | 'tsv' | 'markdown' | 'json' | 'keyvalue' | 'manual';
  createdAt: string;
  updatedAt: string;
}

export interface QueryResult {
  columns: string[];
  rows: Record<string, unknown>[];
  executionTimeMs: number;
  statementCount: number;
  message?: string;
}

export interface SamplePreset {
  id: string;
  title: string;
  formatLabel: string;
  tableName: string;
  recommendedMode: ParseMode;
  text: string;
}

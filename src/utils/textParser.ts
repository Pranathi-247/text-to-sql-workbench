import type { CellValue, SqlColumn, SqlColumnType, SqlTable } from '../types/sql';

export function sanitizeIdentifier(raw: string, fallback = 'column'): string {
  const cleaned = raw
    .trim()
    .toLowerCase()
    .replace(/([a-z0-9])([A-Z])/g, '$1_$2')
    .replace(/[^a-z0-9_]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .replace(/_+/g, '_');

  if (!cleaned) return fallback;
  if (/^[0-9]/.test(cleaned)) return `col_${cleaned}`;
  return cleaned;
}

export function deduplicateColumnNames(names: string[]): string[] {
  const seen = new Map<string, number>();
  return names.map((name, idx) => {
    const base = sanitizeIdentifier(name, `col_${idx + 1}`);
    const count = seen.get(base) ?? 0;
    seen.set(base, count + 1);
    return count === 0 ? base : `${base}_${count + 1}`;
  });
}

function isIsoDate(val: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(val) && !Number.isNaN(Date.parse(val));
}

function isTimestamp(val: string): boolean {
  return (
    /^\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}(:\d{2})?/.test(val) &&
    !Number.isNaN(Date.parse(val))
  );
}

export function inferColumnType(values: string[]): SqlColumnType {
  const nonEmpty = values.map((v) => v.trim()).filter((v) => v !== '' && v.toLowerCase() !== 'null');
  if (nonEmpty.length === 0) return 'TEXT';

  const allBool = nonEmpty.every((v) => /^(true|false)$/i.test(v));
  if (allBool) return 'BOOLEAN';

  const allInt = nonEmpty.every((v) => /^-?\d+$/.test(v));
  if (allInt) return 'INTEGER';

  const allDecimal = nonEmpty.every((v) => /^-?\d+(\.\d+)?$/.test(v));
  if (allDecimal) return 'DECIMAL';

  const allDate = nonEmpty.every((v) => isIsoDate(v));
  if (allDate) return 'DATE';

  const allTimestamp = nonEmpty.every((v) => isTimestamp(v));
  if (allTimestamp) return 'TIMESTAMP';

  const maxLen = Math.max(...nonEmpty.map((v) => v.length));
  return maxLen <= 120 ? 'VARCHAR' : 'TEXT';
}

export function coerceCellValue(raw: string | null | undefined, sqlType: SqlColumnType): CellValue {
  if (raw === null || raw === undefined) return null;
  const trimmed = String(raw).trim();
  if (trimmed === '' || trimmed.toLowerCase() === 'null') return null;

  if (sqlType === 'INTEGER') {
    const cleaned = trimmed.replace(/[$,]/g, '');
    const parsed = Number.parseInt(cleaned, 10);
    return Number.isNaN(parsed) ? trimmed : parsed;
  }
  if (sqlType === 'DECIMAL') {
    const cleaned = trimmed.replace(/[$,]/g, '');
    const parsed = Number.parseFloat(cleaned);
    return Number.isNaN(parsed) ? trimmed : parsed;
  }
  if (sqlType === 'BOOLEAN') {
    if (/^(true|1|yes)$/i.test(trimmed)) return true;
    if (/^(false|0|no)$/i.test(trimmed)) return false;
  }
  return trimmed;
}

function buildTable(
  tableName: string,
  headers: string[],
  rawRows: string[][],
  sourceType: SqlTable['sourceType'],
  description: string
): SqlTable {
  const colNames = deduplicateColumnNames(headers);
  const normalizedRows = rawRows.map((row) =>
    colNames.map((_, colIdx) => (row[colIdx] !== undefined ? String(row[colIdx]) : ''))
  );

  const columns: SqlColumn[] = colNames.map((name, colIdx) => {
    const colValues = normalizedRows.map((r) => r[colIdx] ?? '');
    const sqlType = inferColumnType(colValues);
    const hasNull = colValues.some((v) => v.trim() === '' || v.trim().toLowerCase() === 'null');
    const uniqueNonEmpty = new Set(colValues.map((v) => v.trim()).filter(Boolean));
    const looksLikeId =
      (name === 'id' || name.endsWith('_id')) &&
      !hasNull &&
      uniqueNonEmpty.size === normalizedRows.length &&
      normalizedRows.length > 0;

    return {
      id: `col_${colIdx}_${Math.random().toString(36).slice(2, 7)}`,
      name,
      sqlType,
      nullable: hasNull,
      isPrimaryKey: looksLikeId && colIdx === 0,
    };
  });

  const typedRows: CellValue[][] = normalizedRows.map((row) =>
    columns.map((col, idx) => coerceCellValue(row[idx], col.sqlType))
  );

  const now = new Date().toISOString();
  return {
    id: `tbl_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    name: sanitizeIdentifier(tableName, 'converted_table'),
    description,
    columns,
    rows: typedRows,
    sourceType,
    createdAt: now,
    updatedAt: now,
  };
}

function parseCsvLines(text: string, delimiter: string): string[][] {
  const rows: string[][] = [];
  let currentRow: string[] = [];
  let currentField = '';
  let inQuotes = false;

  for (let i = 0; i < text.length; i++) {
    const char = text[i];
    const nextChar = text[i + 1];

    if (inQuotes) {
      if (char === '"' && nextChar === '"') {
        currentField += '"';
        i++;
      } else if (char === '"') {
        inQuotes = false;
      } else {
        currentField += char;
      }
    } else if (char === '"') {
      inQuotes = true;
    } else if (char === delimiter) {
      currentRow.push(currentField);
      currentField = '';
    } else if (char === '\r' && nextChar === '\n') {
      currentRow.push(currentField);
      rows.push(currentRow);
      currentRow = [];
      currentField = '';
      i++;
    } else if (char === '\n' || char === '\r') {
      currentRow.push(currentField);
      rows.push(currentRow);
      currentRow = [];
      currentField = '';
    } else {
      currentField += char;
    }
  }

  if (currentField.length > 0 || currentRow.length > 0) {
    currentRow.push(currentField);
    rows.push(currentRow);
  }

  return rows.filter((r) => r.some((cell) => cell.trim() !== ''));
}

function tryParseJsonTable(text: string, tableName: string): SqlTable | null {
  const trimmed = text.trim();
  if (!trimmed.startsWith('[') && !trimmed.startsWith('{')) return null;

  try {
    const parsed = JSON.parse(trimmed) as unknown;
    let items: Record<string, unknown>[] | null = null;

    if (Array.isArray(parsed) && parsed.length > 0 && typeof parsed[0] === 'object' && parsed[0] !== null) {
      items = parsed as Record<string, unknown>[];
    } else if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      const obj = parsed as Record<string, unknown>;
      const firstArrayProp = Object.values(obj).find(
        (v) => Array.isArray(v) && v.length > 0 && typeof v[0] === 'object' && v[0] !== null
      );
      if (firstArrayProp) {
        items = firstArrayProp as Record<string, unknown>[];
      } else {
        items = [obj];
      }
    }

    if (!items || items.length === 0) return null;

    const headerSet = new Set<string>();
    items.forEach((item) => {
      if (item && typeof item === 'object') {
        Object.keys(item).forEach((k) => headerSet.add(k));
      }
    });
    const headers = Array.from(headerSet);
    if (headers.length === 0) return null;

    const rawRows = items.map((item) =>
      headers.map((h) => {
        const val = item?.[h];
        if (val === null || val === undefined) return '';
        if (typeof val === 'object') return JSON.stringify(val);
        return String(val);
      })
    );

    return buildTable(
      tableName || 'json_records',
      headers,
      rawRows,
      'json',
      `Parsed ${rawRows.length} records from JSON input.`
    );
  } catch {
    return null;
  }
}

function tryParseMarkdownTable(text: string, tableName: string): SqlTable | null {
  const lines = text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  if (lines.length < 3) return null;
  const pipeLines = lines.filter((l) => l.includes('|'));
  if (pipeLines.length < 3) return null;

  const sepIdx = lines.findIndex((l) => /^\|?[\s:-]+\|[\s|:-]*$/.test(l));
  if (sepIdx <= 0) return null;

  const splitPipeRow = (line: string) =>
    line
      .replace(/^\|/, '')
      .replace(/\|$/, '')
      .split('|')
      .map((c) => c.trim());

  const headers = splitPipeRow(lines[sepIdx - 1]);
  if (headers.length < 2) return null;

  const dataRows: string[][] = [];
  for (let i = sepIdx + 1; i < lines.length; i++) {
    if (!lines[i].includes('|')) break;
    dataRows.push(splitPipeRow(lines[i]));
  }

  if (dataRows.length === 0) return null;
  return buildTable(
    tableName || 'markdown_table',
    headers,
    dataRows,
    'markdown',
    `Parsed ${dataRows.length} rows from Markdown table.`
  );
}

function tryParseKeyValueBlocks(text: string, tableName: string): SqlTable | null {
  const blocks = text
    .trim()
    .split(/\r?\n\s*(?:---+|\*\*\*+)\s*\r?\n|\r?\n\s*\r?\n/)
    .map((b) => b.trim())
    .filter(Boolean);

  if (blocks.length < 2) return null;

  const records: Record<string, string>[] = [];
  const headerSet = new Set<string>();

  for (const block of blocks) {
    const lines = block.split(/\r?\n/).filter((l) => l.trim() !== '');
    if (lines.length < 2) return null;
    const record: Record<string, string> = {};
    let kvMatches = 0;

    for (const line of lines) {
      const match = line.match(/^([A-Za-z][A-Za-z0-9 _/-]{1,35}):\s*(.+)$/);
      if (match) {
        kvMatches++;
        const key = match[1].trim();
        headerSet.add(key);
        record[key] = match[2].trim();
      }
    }

    if (kvMatches < Math.ceil(lines.length * 0.7)) {
      return null;
    }
    records.push(record);
  }

  const headers = Array.from(headerSet);
  if (headers.length < 2) return null;

  const rawRows = records.map((rec) => headers.map((h) => rec[h] ?? ''));
  return buildTable(
    tableName || 'key_value_records',
    headers,
    rawRows,
    'keyvalue',
    `Parsed ${rawRows.length} structured key-value records.`
  );
}

function tryParseDelimited(text: string, tableName: string): SqlTable | null {
  const lines = text
    .trim()
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  if (lines.length < 2) return null;

  const candidates = ['\t', ',', ';', '|'];
  let bestDelimiter: string | null = null;
  let bestConsistency = 0;

  for (const delim of candidates) {
    const sampleRows = parseCsvLines(lines.slice(0, 12).join('\n'), delim);
    if (sampleRows.length < 2) continue;
    const colCounts = sampleRows.map((r) => r.length);
    const firstLen = colCounts[0];
    if (firstLen < 2) continue;
    const matching = colCounts.filter((len) => len === firstLen).length;
    const ratio = matching / colCounts.length;
    if (ratio >= 0.85 && firstLen >= 2) {
      const score = ratio * firstLen + (delim === '\t' ? 0.5 : 0);
      if (score > bestConsistency) {
        bestConsistency = score;
        bestDelimiter = delim;
      }
    }
  }

  if (!bestDelimiter) return null;

  const allRows = parseCsvLines(text.trim(), bestDelimiter);
  if (allRows.length < 2) return null;

  const headers = allRows[0].map((h, i) => h.trim() || `column_${i + 1}`);
  const dataRows = allRows.slice(1);
  if (dataRows.length === 0) return null;

  const sourceType = bestDelimiter === '\t' ? 'tsv' : 'csv';
  return buildTable(
    tableName || (sourceType === 'tsv' ? 'tsv_table' : 'csv_table'),
    headers,
    dataRows,
    sourceType,
    `Parsed ${dataRows.length} rows from ${sourceType.toUpperCase()} data.`
  );
}

export function tryParseStructuredText(text: string, tableName = ''): SqlTable | null {
  const trimmed = text.trim();
  if (!trimmed) return null;

  return (
    tryParseJsonTable(trimmed, tableName) ||
    tryParseMarkdownTable(trimmed, tableName) ||
    tryParseKeyValueBlocks(trimmed, tableName) ||
    tryParseDelimited(trimmed, tableName)
  );
}

import { useRef, type ChangeEvent } from 'react';
import { AlertCircle, ArrowRight, FileUp, Loader2 } from 'lucide-react';
import type { ParseMode } from '../types/sql';

interface TextConverterPanelProps {
  inputText: string;
  tableNameInput: string;
  instructionsInput: string;
  parseMode: ParseMode;
  isConverting: boolean;
  errorMessage: string | null;
  statusNote: string | null;
  onChangeText: (val: string) => void;
  onChangeTableName: (val: string) => void;
  onChangeInstructions: (val: string) => void;
  onChangeParseMode: (mode: ParseMode) => void;
  onConvert: () => void;
  onClear: () => void;
}

export function TextConverterPanel({
  inputText,
  tableNameInput,
  instructionsInput,
  parseMode,
  isConverting,
  errorMessage,
  statusNote,
  onChangeText,
  onChangeTableName,
  onChangeInstructions,
  onChangeParseMode,
  onConvert,
  onClear,
}: TextConverterPanelProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const handleFileUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const content = await file.text();
      onChangeText(content);
      if (!tableNameInput.trim()) {
        const baseName = file.name.replace(/\.[^.]+$/, '');
        onChangeTableName(baseName);
      }
    } finally {
      e.target.value = '';
    }
  };

  const modeOptions: Array<{ id: ParseMode; label: string }> = [
    { id: 'auto', label: 'Auto Detect' },
    { id: 'ai', label: 'AI Structuring' },
    { id: 'delimiter', label: 'Delimiter / JSON' },
  ];

  const charCount = inputText.length;
  const lineCount = inputText.trim() ? inputText.trim().split(/\r?\n/).length : 0;

  return (
    <section
      id="converter-section"
      aria-labelledby="converter-heading"
      className="bg-white border border-slate-200 rounded-xl p-5 lg:p-6"
    >
      <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between mb-4">
        <div>
          <h1
            id="converter-heading"
            className="font-display text-xl font-semibold text-slate-900 tracking-tight"
          >
            Convert Text to SQL Tables
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Paste unstructured notes, logs, CSV, JSON, Markdown tables, or key-value blocks to
            build typed SQL tables.
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg self-start md:self-auto shrink-0">
          {modeOptions.map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => onChangeParseMode(opt.id)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors duration-150 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-blue-600 ${
                parseMode === opt.id
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      <div className="space-y-3">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <div>
            <label
              htmlFor="target-table-name"
              className="block text-xs font-medium text-slate-700 mb-1"
            >
              Target Table Name (optional)
            </label>
            <input
              id="target-table-name"
              type="text"
              value={tableNameInput}
              onChange={(e) => onChangeTableName(e.target.value)}
              placeholder="e.g. customer_orders"
              className="w-full h-10 px-3 text-sm font-mono bg-white border border-slate-200 rounded-lg text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-600/15"
            />
          </div>

          <div>
            <label
              htmlFor="extraction-instructions"
              className="block text-xs font-medium text-slate-700 mb-1"
            >
              Schema Instructions (optional, used in AI mode)
            </label>
            <input
              id="extraction-instructions"
              type="text"
              value={instructionsInput}
              onChange={(e) => onChangeInstructions(e.target.value)}
              placeholder="e.g. Separate currency amounts and normalize dates to YYYY-MM-DD"
              className="w-full h-10 px-3 text-sm bg-white border border-slate-200 rounded-lg text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-600/15"
            />
          </div>
        </div>

        <div>
          <div className="flex items-center justify-between mb-1.5">
            <label htmlFor="raw-text-input" className="text-xs font-medium text-slate-700">
              Source Text
            </label>
            <span className="text-xs text-slate-500 tabular-nums">
              {lineCount} {lineCount === 1 ? 'line' : 'lines'} · {charCount.toLocaleString()} chars
            </span>
          </div>
          <textarea
            id="raw-text-input"
            rows={6}
            value={inputText}
            onChange={(e) => onChangeText(e.target.value)}
            placeholder="Paste raw text, meeting notes, CSV, JSON, Markdown table, or log entries here..."
            className="w-full p-3.5 text-sm font-mono leading-relaxed bg-slate-50 border border-slate-200 rounded-lg text-slate-900 placeholder:text-slate-400 focus:bg-white focus:outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-600/15 resize-y"
          />
        </div>

        {errorMessage && (
          <div
            role="alert"
            className="flex items-start gap-2.5 p-3 rounded-lg bg-red-50 border border-red-200 text-red-800 text-xs"
          >
            <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
            <span className="leading-relaxed">{errorMessage}</span>
          </div>
        )}

        {statusNote && !errorMessage && (
          <p className="text-xs text-slate-600">{statusNote}</p>
        )}

        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <div className="flex items-center gap-2">
            <input
              ref={fileInputRef}
              type="file"
              accept=".txt,.csv,.tsv,.md,.json,.log"
              onChange={handleFileUpload}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 hover:text-slate-900 transition-colors duration-150 whitespace-nowrap shrink-0"
            >
              <FileUp className="w-3.5 h-3.5" />
              Upload File
            </button>
            {inputText.length > 0 && (
              <button
                type="button"
                onClick={onClear}
                className="px-3 py-2 text-xs font-medium text-slate-600 hover:text-slate-900 rounded-lg hover:bg-slate-100 transition-colors duration-150 whitespace-nowrap shrink-0"
              >
                Clear Text
              </button>
            )}
          </div>

          <button
            type="button"
            disabled={isConverting || !inputText.trim()}
            onClick={onConvert}
            className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-blue-600 rounded-lg hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors duration-150 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"
          >
            {isConverting ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                Converting to SQL...
              </>
            ) : (
              <>
                Convert to SQL Table
                <ArrowRight className="w-4 h-4" />
              </>
            )}
          </button>
        </div>
      </div>
    </section>
  );
}

import { Trash2, X } from 'lucide-react';
import type { SamplePreset, SqlTable } from '../types/sql';

interface WorkspaceSidebarProps {
  tables: SqlTable[];
  activeTableId: string | null;
  presets: SamplePreset[];
  isOpenMobile: boolean;
  onCloseMobile: () => void;
  onSelectTable: (id: string) => void;
  onDeleteTable: (id: string) => void;
  onLoadPreset: (preset: SamplePreset) => void;
}

export function WorkspaceSidebar({
  tables,
  activeTableId,
  presets,
  isOpenMobile,
  onCloseMobile,
  onSelectTable,
  onDeleteTable,
  onLoadPreset,
}: WorkspaceSidebarProps) {
  const sidebarBody = (
    <div className="flex flex-col h-full bg-slate-50 border-r border-slate-200">
      <div className="flex items-center justify-between px-4 py-3 border-b border-slate-200 lg:hidden">
        <span className="font-display text-sm font-semibold text-slate-900">Workspace</span>
        <button
          type="button"
          onClick={onCloseMobile}
          aria-label="Close sidebar"
          className="p-1.5 text-slate-500 hover:text-slate-900 rounded-md hover:bg-slate-200/70"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto px-4 py-5 space-y-8">
        <section aria-labelledby="sidebar-tables-heading">
          <div className="flex items-center justify-between mb-3">
            <h2
              id="sidebar-tables-heading"
              className="text-xs font-semibold text-slate-500 tracking-wide"
            >
              SQL Tables
            </h2>
            <span className="text-xs text-slate-500 tabular-nums">{tables.length}</span>
          </div>

          {tables.length === 0 ? (
            <p className="text-xs text-slate-500 leading-relaxed">
              No tables converted yet. Paste text or choose a sample below.
            </p>
          ) : (
            <ul className="space-y-1">
              {tables.map((table) => {
                const isActive = table.id === activeTableId;
                return (
                  <li key={table.id} className="group relative flex items-center">
                    <button
                      type="button"
                      onClick={() => {
                        onSelectTable(table.id);
                        onCloseMobile();
                      }}
                      className={`w-full text-left px-3 py-2.5 rounded-lg transition-colors duration-150 pr-9 focus-visible:outline-2 focus-visible:outline-blue-600 ${
                        isActive
                          ? 'bg-white text-slate-900 border border-slate-200'
                          : 'text-slate-700 hover:bg-slate-200/60 border border-transparent'
                      }`}
                    >
                      <div className="font-mono text-xs font-semibold truncate text-slate-900">
                        {table.name}
                      </div>
                      <div className="mt-0.5 text-xs text-slate-500 tabular-nums truncate">
                        {table.rows.length} rows · {table.columns.length} cols
                      </div>
                    </button>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onDeleteTable(table.id);
                      }}
                      aria-label={`Delete table ${table.name}`}
                      className="absolute right-2 p-1.5 text-slate-400 hover:text-red-600 opacity-0 group-hover:opacity-100 focus:opacity-100 transition-opacity duration-150 rounded"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        <section aria-labelledby="sidebar-samples-heading" className="pt-5 border-t border-slate-200">
          <h2
            id="sidebar-samples-heading"
            className="text-xs font-semibold text-slate-500 tracking-wide mb-3"
          >
            Sample Inputs
          </h2>
          <ul className="space-y-1.5">
            {presets.map((preset) => (
              <li key={preset.id}>
                <button
                  type="button"
                  onClick={() => {
                    onLoadPreset(preset);
                    onCloseMobile();
                  }}
                  className="w-full text-left px-3 py-2 rounded-lg border border-transparent hover:bg-white hover:border-slate-200 transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-blue-600"
                >
                  <div className="text-xs font-medium text-slate-800 truncate">
                    {preset.title}
                  </div>
                  <div className="mt-0.5 text-xs text-slate-500 truncate">
                    {preset.formatLabel} · {preset.tableName}
                  </div>
                </button>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop persistent sidebar */}
      <aside className="hidden lg:block w-[264px] shrink-0">{sidebarBody}</aside>

      {/* Mobile drawer */}
      {isOpenMobile && (
        <div className="fixed inset-0 z-40 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-900/30"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <aside className="relative z-50 w-72 max-w-[85vw] h-full shadow-xl">
            {sidebarBody}
          </aside>
        </div>
      )}
    </>
  );
}

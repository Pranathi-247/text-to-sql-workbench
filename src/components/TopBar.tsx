import { Menu } from 'lucide-react';

export type WorkspaceTab = 'table' | 'sql' | 'schema';

interface TopBarProps {
  activeSection: 'converter' | WorkspaceTab;
  onNavigate: (target: 'converter' | WorkspaceTab) => void;
  onNewTable: () => void;
  onToggleSidebar: () => void;
}

export function TopBar({
  activeSection,
  onNavigate,
  onNewTable,
  onToggleSidebar,
}: TopBarProps) {
  const navItems: Array<{ id: 'converter' | WorkspaceTab; label: string }> = [
    { id: 'converter', label: 'Converter' },
    { id: 'table', label: 'Table Grid' },
    { id: 'sql', label: 'SQL Runner' },
    { id: 'schema', label: 'Schema' },
  ];

  return (
    <header className="sticky top-0 z-30 h-14 bg-white border-b border-slate-200 px-4 lg:px-6 flex items-center justify-between gap-8">
      {/* Zone 1: Single text element wordmark */}
      <div className="flex items-center gap-3 shrink-0">
        <button
          type="button"
          onClick={onToggleSidebar}
          aria-label="Toggle workspace sidebar"
          className="lg:hidden p-2 -ml-2 text-slate-600 hover:text-slate-900 rounded-md hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-blue-600"
        >
          <Menu className="w-5 h-5" />
        </button>
        <a
          href="#top"
          onClick={(e) => {
            e.preventDefault();
            onNavigate('converter');
          }}
          className="font-display text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0"
        >
          TableSQL
        </a>
      </div>

      {/* Zone 2: 4 concise single-line navigation links */}
      <nav aria-label="Workspace views" className="hidden md:flex items-center gap-6">
        {navItems.map((item) => {
          const isActive = activeSection === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onNavigate(item.id)}
              className={`py-1.5 text-sm font-medium whitespace-nowrap shrink-0 border-b-2 transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-blue-600 ${
                isActive
                  ? 'border-blue-600 text-slate-900'
                  : 'border-transparent text-slate-600 hover:text-slate-900 hover:border-slate-300'
              }`}
            >
              {item.label}
            </button>
          );
        })}
      </nav>

      {/* Zone 3: 1 primary action */}
      <div className="flex items-center shrink-0">
        <button
          type="button"
          onClick={onNewTable}
          className="px-4 py-2 text-xs font-semibold text-white bg-blue-600 rounded-lg hover:bg-blue-700 transition-colors duration-150 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"
        >
          New Conversion
        </button>
      </div>
    </header>
  );
}

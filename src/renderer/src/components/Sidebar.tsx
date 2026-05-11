import { useEffect, useState } from 'react';
import { useUiStore } from '../state/store.js';
import type { SavedSystem } from '@shared/system.js';

interface ContextMenuState {
  systemId: string;
  x: number;
  y: number;
}

export function Sidebar(): JSX.Element | null {
  const sidebarOpen = useUiStore((s) => s.sidebarOpen);
  const systems = useUiStore((s) => s.systems);
  const setSystems = useUiStore((s) => s.setSystems);
  const openTab = useUiStore((s) => s.openTab);
  const openEditSystem = useUiStore((s) => s.openEditSystem);
  const [menu, setMenu] = useState<ContextMenuState | null>(null);

  useEffect(() => {
    void window.opsdeck.systems.list().then(setSystems);
  }, [setSystems]);

  // Dismiss the context menu on any outside click or Escape.
  useEffect(() => {
    if (!menu) return;
    const onClick = (): void => setMenu(null);
    const onKey = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') setMenu(null);
    };
    window.addEventListener('click', onClick);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('click', onClick);
      window.removeEventListener('keydown', onKey);
    };
  }, [menu]);

  if (!sidebarOpen) return null;

  const grouped = groupByTag(systems);

  const onOpen = (sys: SavedSystem): void => {
    openTab({
      id: crypto.randomUUID(),
      kind: 'terminal',
      systemId: sys.id,
      systemName: sys.displayName,
      sessionId: null,
      state: 'connecting',
      lastError: null,
    });
  };

  const onOpenLocal = (): void => {
    openTab({
      id: crypto.randomUUID(),
      kind: 'local-terminal',
      systemId: null,
      systemName: 'Local terminal',
      sessionId: null,
      state: 'connecting',
      lastError: null,
    });
  };

  const onEdit = (sys: SavedSystem): void => {
    openEditSystem(sys.id);
    setMenu(null);
  };

  const onDelete = async (sys: SavedSystem): Promise<void> => {
    setMenu(null);
    if (!window.confirm(`Delete system "${sys.displayName}"? This cannot be undone.`)) return;
    await window.opsdeck.systems.delete(sys.id);
    const next = await window.opsdeck.systems.list();
    setSystems(next);
  };

  const onOpenExternal = async (sys: SavedSystem): Promise<void> => {
    setMenu(null);
    const res = await window.opsdeck.terminal.openExternal(sys.id);
    if (!res.ok) window.alert(res.error);
  };

  const onOpenLocalExternal = async (): Promise<void> => {
    const res = await window.opsdeck.terminal.openExternalLocal();
    if (!res.ok) window.alert(res.error);
  };

  return (
    <aside
      data-testid="sidebar"
      className="flex w-[250px] shrink-0 flex-col border-r border-bg-border bg-bg-panel"
    >
      <div className="flex items-center justify-between border-b border-bg-border px-3 py-2">
        <span className="text-xs font-semibold uppercase tracking-wider text-fg-muted">
          Systems
        </span>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto px-2 py-2 text-sm">
        <div className="mb-2 flex gap-1">
          <button
            type="button"
            onClick={onOpenLocal}
            data-testid="open-local-terminal"
            className="flex-1 rounded border border-bg-border bg-bg-elevated px-2 py-1 text-left text-xs text-fg-base hover:border-accent hover:text-accent"
          >
            + Local terminal
          </button>
          <button
            type="button"
            onClick={() => void onOpenLocalExternal()}
            title="Open in external terminal app"
            className="rounded border border-bg-border bg-bg-elevated px-2 py-1 text-xs text-fg-muted hover:border-accent hover:text-accent"
          >
            ⤴
          </button>
        </div>
        {systems.length === 0 ? (
          <EmptyState />
        ) : (
          Object.entries(grouped).map(([tag, list]) => (
            <SystemGroup
              key={tag}
              tag={tag}
              systems={list}
              onOpen={onOpen}
              onContextMenu={(sys, e) => {
                e.preventDefault();
                setMenu({ systemId: sys.id, x: e.clientX, y: e.clientY });
              }}
            />
          ))
        )}
      </div>
      {menu && (
        <ContextMenu
          systemId={menu.systemId}
          x={menu.x}
          y={menu.y}
          systems={systems}
          onOpen={onOpen}
          onOpenExternal={onOpenExternal}
          onEdit={onEdit}
          onDelete={onDelete}
        />
      )}
    </aside>
  );
}

function EmptyState(): JSX.Element {
  return (
    <div className="px-2 py-3 text-xs text-fg-subtle">
      No systems yet.
      <br />
      Click <span className="text-fg-muted">+ Add System</span> in the top bar to add one,
      or right-click an existing system to edit it.
    </div>
  );
}

function SystemGroup({
  tag,
  systems,
  onOpen,
  onContextMenu,
}: {
  tag: string;
  systems: SavedSystem[];
  onOpen: (sys: SavedSystem) => void;
  onContextMenu: (sys: SavedSystem, e: React.MouseEvent) => void;
}): JSX.Element {
  return (
    <div className="mb-2">
      <div className="px-2 py-1 text-[10px] font-semibold uppercase tracking-wider text-fg-subtle">
        {tag}
      </div>
      <ul>
        {systems.map((sys) => (
          <li
            key={sys.id}
            data-testid={`system-${sys.id}`}
            className="cursor-pointer rounded px-2 py-1 text-fg-base hover:bg-bg-elevated"
            onClick={() => onOpen(sys)}
            onContextMenu={(e) => onContextMenu(sys, e)}
            title={`${sys.username}@${sys.hostname}:${sys.port}\n(right-click for options)`}
          >
            {sys.displayName}
          </li>
        ))}
      </ul>
    </div>
  );
}

function ContextMenu({
  systemId,
  x,
  y,
  systems,
  onOpen,
  onOpenExternal,
  onEdit,
  onDelete,
}: {
  systemId: string;
  x: number;
  y: number;
  systems: SavedSystem[];
  onOpen: (sys: SavedSystem) => void;
  onOpenExternal: (sys: SavedSystem) => Promise<void>;
  onEdit: (sys: SavedSystem) => void;
  onDelete: (sys: SavedSystem) => Promise<void>;
}): JSX.Element | null {
  const sys = systems.find((s) => s.id === systemId);
  if (!sys) return null;
  return (
    <div
      data-testid="system-context-menu"
      className="fixed z-50 min-w-[200px] rounded border border-bg-border bg-bg-elevated py-1 text-xs shadow-2xl"
      style={{ left: x, top: y }}
      onClick={(e) => e.stopPropagation()}
    >
      <MenuItem onClick={() => onOpen(sys)}>Open in workspace</MenuItem>
      <MenuItem onClick={() => void onOpenExternal(sys)}>Open in external terminal</MenuItem>
      <MenuItem onClick={() => onEdit(sys)}>Edit…</MenuItem>
      <div className="my-1 h-px bg-bg-border" />
      <MenuItem className="text-status-err hover:bg-status-err/10" onClick={() => void onDelete(sys)}>
        Delete
      </MenuItem>
    </div>
  );
}

function MenuItem({
  children,
  onClick,
  className = '',
}: {
  children: React.ReactNode;
  onClick: () => void;
  className?: string;
}): JSX.Element {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`block w-full px-3 py-1.5 text-left hover:bg-bg-base ${className}`}
    >
      {children}
    </button>
  );
}

function groupByTag(systems: SavedSystem[]): Record<string, SavedSystem[]> {
  const out: Record<string, SavedSystem[]> = {};
  for (const sys of systems) {
    const tags = sys.tags.length > 0 ? sys.tags : ['untagged'];
    for (const tag of tags) {
      if (!out[tag]) out[tag] = [];
      out[tag].push(sys);
    }
  }
  return out;
}

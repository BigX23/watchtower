import { useEffect, useState } from 'react';
import { useUiStore } from '../state/store.js';
import type { SavedSystem } from '@shared/system.js';

export function Sidebar(): JSX.Element | null {
  const sidebarOpen = useUiStore((s) => s.sidebarOpen);
  const [systems, setSystems] = useState<SavedSystem[]>([]);

  useEffect(() => {
    void window.opsdeck.listSystems().then(setSystems);
  }, []);

  if (!sidebarOpen) return null;

  const grouped = groupByTag(systems);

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
        {systems.length === 0 ? (
          <EmptyState />
        ) : (
          Object.entries(grouped).map(([tag, list]) => (
            <SystemGroup key={tag} tag={tag} systems={list} />
          ))
        )}
      </div>
      <div className="border-t border-bg-border px-3 py-2">
        <button
          type="button"
          className="text-xs text-fg-muted hover:text-accent"
          onClick={() => {
            // M2: opens the Add System modal in quick-connect mode.
          }}
        >
          + Quick connect
        </button>
      </div>
    </aside>
  );
}

function EmptyState(): JSX.Element {
  return (
    <div className="px-2 py-3 text-xs text-fg-subtle">
      No systems yet.
      <br />
      Click <span className="text-fg-muted">+ Add System</span> in the top bar to add one.
    </div>
  );
}

function SystemGroup({
  tag,
  systems,
}: {
  tag: string;
  systems: SavedSystem[];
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
            className="cursor-pointer rounded px-2 py-1 text-fg-base hover:bg-bg-elevated"
          >
            {sys.displayName}
          </li>
        ))}
      </ul>
    </div>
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

import { useUiStore } from '../state/store.js';

export function TopBar(): JSX.Element {
  const { workspaces, activeWorkspaceId, setActiveWorkspace } = useUiStore();

  return (
    <header
      data-testid="top-bar"
      className="flex h-10 shrink-0 items-center justify-between border-b border-bg-border bg-bg-panel px-3"
    >
      <div className="flex items-center gap-3">
        <span className="font-mono text-sm font-semibold tracking-tight">Ops Deck</span>
        <label className="flex items-center gap-2 text-xs text-fg-muted">
          Workspace
          <select
            data-testid="workspace-switcher"
            className="rounded border border-bg-border bg-bg-elevated px-2 py-1 text-xs text-fg-base focus:border-accent focus:outline-none"
            value={activeWorkspaceId}
            onChange={(e) => setActiveWorkspace(e.target.value)}
          >
            {workspaces.map((ws) => (
              <option key={ws.id} value={ws.id}>
                {ws.name}
              </option>
            ))}
          </select>
        </label>
      </div>
      <button
        type="button"
        data-testid="add-system"
        className="rounded border border-bg-border bg-bg-elevated px-3 py-1 text-xs hover:border-accent hover:text-accent"
        onClick={() => {
          // M2: opens the Add System modal.
        }}
      >
        + Add System
      </button>
    </header>
  );
}

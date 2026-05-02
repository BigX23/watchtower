import { useUiStore } from '../state/store.js';

export function MainArea(): JSX.Element {
  const { workspaces, activeWorkspaceId } = useUiStore();
  const active = workspaces.find((w) => w.id === activeWorkspaceId);

  return (
    <main
      data-testid="main-area"
      className="flex min-w-0 flex-1 flex-col bg-bg-base"
    >
      <div className="flex h-9 shrink-0 items-center border-b border-bg-border bg-bg-panel px-2 text-xs">
        <div className="flex items-center gap-1">
          <span className="rounded-t border border-b-0 border-bg-border bg-bg-elevated px-3 py-1.5 text-fg-base">
            placeholder tab
          </span>
          <button
            type="button"
            className="px-2 py-1 text-fg-muted hover:text-accent"
            title="New tab (M2)"
          >
            +
          </button>
        </div>
      </div>
      <div className="flex min-h-0 flex-1 items-center justify-center text-fg-muted">
        <div className="max-w-md text-center font-mono text-sm leading-relaxed">
          <div className="text-fg-base">
            workspace: <span className="text-accent">{active?.name ?? '—'}</span>
          </div>
          <div className="mt-2 text-xs text-fg-subtle">
            Terminal and browser panes ship in M2 / M3.
            <br />
            Splits and persistence ship in M4.
          </div>
        </div>
      </div>
    </main>
  );
}

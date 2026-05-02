import { useUiStore } from '../state/store.js';

export function Shelf(): JSX.Element {
  const { shelfOpen, toggleShelf } = useUiStore();

  if (!shelfOpen) {
    return (
      <button
        type="button"
        onClick={toggleShelf}
        data-testid="shelf-collapsed"
        className="w-6 shrink-0 border-l border-bg-border bg-bg-panel text-[10px] text-fg-muted hover:text-accent"
        title="Expand shelf"
      >
        ⟨
      </button>
    );
  }

  return (
    <aside
      data-testid="shelf"
      className="flex w-[260px] shrink-0 flex-col border-l border-bg-border bg-bg-panel"
    >
      <div className="flex items-center justify-between border-b border-bg-border px-3 py-2">
        <span className="text-xs font-semibold uppercase tracking-wider text-fg-muted">
          Shelf
        </span>
        <button
          type="button"
          onClick={toggleShelf}
          className="text-xs text-fg-muted hover:text-accent"
          title="Collapse shelf"
        >
          ⟩
        </button>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto px-3 py-2 text-xs text-fg-subtle">
        Empty. Drag files here from a terminal pane, the desktop, or the file manager.
        <br />
        <span className="text-fg-muted">(M3.5)</span>
      </div>
    </aside>
  );
}

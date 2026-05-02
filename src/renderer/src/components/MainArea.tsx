import { useActiveWorkspace, useUiStore } from '../state/store.js';
import { TerminalPane } from '../panes/TerminalPane.js';

export function MainArea(): JSX.Element {
  const workspace = useActiveWorkspace();
  const tabs = useUiStore((s) => s.tabs);
  const setActiveTab = useUiStore((s) => s.setActiveTab);
  const removeTab = useUiStore((s) => s.removeTab);

  const activeTab = workspace.activeTabId ? tabs[workspace.activeTabId] : null;

  return (
    <main data-testid="main-area" className="flex min-w-0 flex-1 flex-col bg-bg-base">
      <div className="flex h-9 shrink-0 items-center border-b border-bg-border bg-bg-panel px-2 text-xs">
        <div className="flex flex-1 items-center gap-1 overflow-x-auto">
          {workspace.tabIds.length === 0 ? (
            <span className="px-2 text-fg-subtle">no tabs</span>
          ) : (
            workspace.tabIds.map((tabId) => {
              const tab = tabs[tabId];
              if (!tab) return null;
              const isActive = tab.id === workspace.activeTabId;
              return (
                <div
                  key={tab.id}
                  data-testid={`tab-${tab.id}`}
                  className={[
                    'group flex items-center gap-2 rounded-t border border-b-0 px-3 py-1.5',
                    isActive
                      ? 'border-bg-border bg-bg-elevated text-fg-base'
                      : 'border-transparent bg-bg-panel text-fg-muted hover:text-fg-base',
                  ].join(' ')}
                >
                  <button
                    type="button"
                    onClick={() => setActiveTab(workspace.id, tab.id)}
                    className="flex items-center gap-2"
                  >
                    <ConnectionDot state={tab.state} />
                    <span className="font-mono">{tab.systemName}</span>
                  </button>
                  <button
                    type="button"
                    aria-label="Close tab"
                    onClick={(e) => {
                      e.stopPropagation();
                      removeTab(workspace.id, tab.id);
                    }}
                    className="opacity-0 transition-opacity group-hover:opacity-100 hover:text-status-err"
                  >
                    ×
                  </button>
                </div>
              );
            })
          )}
        </div>
      </div>

      <div className="flex min-h-0 flex-1">
        {activeTab ? (
          <TerminalPane tab={activeTab} />
        ) : (
          <div className="flex flex-1 items-center justify-center text-xs text-fg-subtle">
            <div className="text-center font-mono">
              <div className="text-fg-base">workspace: {workspace.name}</div>
              <div className="mt-2">
                Pick a system from the sidebar, or click <span className="text-fg-muted">+ Add System</span>.
              </div>
            </div>
          </div>
        )}
      </div>
    </main>
  );
}

function ConnectionDot({ state }: { state: 'connecting' | 'connected' | 'reconnecting' | 'closed' }): JSX.Element {
  const color =
    state === 'connected'
      ? 'text-status-ok'
      : state === 'closed'
      ? 'text-status-err'
      : 'text-status-warn';
  return (
    <span className={`text-[8px] ${color}`} title={state}>
      ●
    </span>
  );
}

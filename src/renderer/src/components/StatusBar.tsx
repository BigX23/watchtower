import type { AppInfo } from '@shared/ipc-contracts.js';

export function StatusBar({ appInfo }: { appInfo: AppInfo | null }): JSX.Element {
  return (
    <footer
      data-testid="status-bar"
      className="flex h-6 shrink-0 items-center justify-between border-t border-bg-border bg-bg-panel px-3 text-[11px] text-fg-muted"
    >
      <div className="flex items-center gap-3">
        <span className="text-status-ok">●</span>
        <span>0 connections</span>
        <span className="text-fg-subtle">|</span>
        <span>0 panes</span>
        <span className="text-fg-subtle">|</span>
        <span>shelf 0 B / 5 GB</span>
      </div>
      <div className="flex items-center gap-3 font-mono">
        {appInfo ? (
          <>
            <span title={appInfo.dbPath}>db: {appInfo.dbPath.split('/').slice(-2).join('/')}</span>
            <span className="text-fg-subtle">v{appInfo.version}</span>
          </>
        ) : (
          <span>loading…</span>
        )}
      </div>
    </footer>
  );
}

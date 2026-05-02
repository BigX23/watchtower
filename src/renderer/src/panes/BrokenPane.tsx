// Placeholder. Real implementation in M4 (per design doc §7.3 — explicit schema state).
export function BrokenPane({ reason }: { reason: string }): JSX.Element {
  return (
    <div className="flex h-full items-center justify-center bg-bg-panel p-4 text-center">
      <div>
        <div className="text-status-err">Broken pane</div>
        <div className="mt-1 font-mono text-xs text-fg-muted">{reason}</div>
      </div>
    </div>
  );
}

import { useEffect, useState } from 'react';
import { useUiStore } from '../state/store.js';
import type { SshConfigCandidate } from '@shared/ipc-contracts.js';

const FIRST_RUN_FLAG = 'opsdeck:ssh-config-import:offered';

// Renders on first launch if ~/.ssh/config exists and we haven't asked before.
// Per design doc §6.2 the import is opt-in. The user picks which aliases to
// import; the rest are ignored permanently.
export function SshConfigImportDialog(): JSX.Element | null {
  const { sshConfigImportOpen, openSshConfigImport, closeSshConfigImport, setSystems } = useUiStore();
  const [candidates, setCandidates] = useState<SshConfigCandidate[]>([]);
  const [path, setPath] = useState<string>('');
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<string | null>(null);

  // First-launch trigger.
  useEffect(() => {
    if (localStorage.getItem(FIRST_RUN_FLAG)) return;
    void window.opsdeck.sshConfig.candidates().then((res) => {
      if (res.exists && res.candidates.some((c) => !c.isWildcard)) {
        openSshConfigImport();
      } else {
        localStorage.setItem(FIRST_RUN_FLAG, '1');
      }
    });
  }, [openSshConfigImport]);

  // Lazy-load candidates when the dialog opens (covers both first launch and
  // a user-triggered re-open from a future settings menu).
  useEffect(() => {
    if (!sshConfigImportOpen) return;
    void window.opsdeck.sshConfig.candidates().then((res) => {
      setPath(res.configPath);
      setCandidates(res.candidates);
      setSelected(new Set(res.candidates.filter((c) => !c.isWildcard).map((c) => c.alias)));
    });
  }, [sshConfigImportOpen]);

  if (!sshConfigImportOpen) return null;

  const importable = candidates.filter((c) => !c.isWildcard);

  const onImport = async (): Promise<void> => {
    setBusy(true);
    try {
      const res = await window.opsdeck.sshConfig.import({ aliases: [...selected] });
      const next = await window.opsdeck.systems.list();
      setSystems(next);
      const skipped = res.skipped.length > 0
        ? ` (${res.skipped.length} skipped)`
        : '';
      setResult(`Imported ${res.imported} system(s)${skipped}.`);
      localStorage.setItem(FIRST_RUN_FLAG, '1');
      // Brief pause so the user sees the success line, then dismiss.
      setTimeout(() => closeSshConfigImport(), 1500);
    } catch (e) {
      setResult(`Failed: ${e instanceof Error ? e.message : String(e)}`);
    } finally {
      setBusy(false);
    }
  };

  const onSkip = (): void => {
    localStorage.setItem(FIRST_RUN_FLAG, '1');
    closeSshConfigImport();
  };

  const toggle = (alias: string): void => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(alias)) next.delete(alias);
      else next.add(alias);
      return next;
    });
  };

  return (
    <div
      data-testid="ssh-config-import"
      className="fixed inset-0 z-40 flex items-center justify-center bg-black/60"
    >
      <div className="w-[560px] rounded-md border border-bg-border bg-bg-panel p-5 shadow-2xl">
        <h2 className="text-base font-semibold">Import from {path}</h2>
        <p className="mt-1 text-xs text-fg-muted">
          We found {importable.length} importable host{importable.length === 1 ? '' : 's'} in
          your SSH config. Wildcard aliases are ignored. Selected entries will be added as
          saved systems with the <code>imported</code> tag.
        </p>

        <div className="mt-3 max-h-[320px] overflow-y-auto rounded border border-bg-border bg-bg-base">
          {importable.length === 0 ? (
            <div className="p-3 text-xs text-fg-subtle">Nothing to import.</div>
          ) : (
            <ul className="divide-y divide-bg-border">
              {importable.map((c) => (
                <li key={c.alias} className="flex items-center gap-3 px-3 py-2 text-sm">
                  <input
                    type="checkbox"
                    checked={selected.has(c.alias)}
                    onChange={() => toggle(c.alias)}
                  />
                  <span className="font-mono">{c.alias}</span>
                  <span className="ml-auto text-xs text-fg-muted">
                    {c.username ?? '?'}@{c.hostname ?? '?'}
                    {c.port ? `:${c.port}` : ''}
                    {c.proxyJump ? ` via ${c.proxyJump}` : ''}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>

        {result && <div className="mt-3 text-xs text-status-ok">{result}</div>}

        <div className="mt-5 flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={onSkip}
            className="rounded border border-bg-border bg-bg-base px-3 py-1.5 text-xs hover:border-accent"
          >
            Skip
          </button>
          <button
            type="button"
            disabled={busy || selected.size === 0}
            onClick={onImport}
            className="rounded border border-accent bg-accent/20 px-3 py-1.5 text-xs text-accent hover:bg-accent/30 disabled:opacity-50"
          >
            {busy ? 'Importing…' : `Import ${selected.size}`}
          </button>
        </div>
      </div>
    </div>
  );
}

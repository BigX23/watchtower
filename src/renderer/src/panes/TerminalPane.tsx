import { useEffect, useRef } from 'react';
import { Terminal } from '@xterm/xterm';
import { FitAddon } from '@xterm/addon-fit';
import { SearchAddon } from '@xterm/addon-search';
import '@xterm/xterm/css/xterm.css';
import { useUiStore, type TerminalTab } from '../state/store.js';

const SCROLLBACK = 10_000;

interface Props {
  tab: TerminalTab;
}

export function TerminalPane({ tab }: Props): JSX.Element {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const termRef = useRef<Terminal | null>(null);
  const fitRef = useRef<FitAddon | null>(null);
  const sessionIdRef = useRef<string | null>(null);
  const updateTabSession = useUiStore((s) => s.updateTabSession);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const term = new Terminal({
      fontFamily: 'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace',
      fontSize: 13,
      theme: {
        background: '#0b0d10',
        foreground: '#e6e8eb',
        cursor: '#4f9eff',
      },
      scrollback: SCROLLBACK,
      cursorBlink: true,
      allowProposedApi: true,
    });
    const fit = new FitAddon();
    const search = new SearchAddon();
    term.loadAddon(fit);
    term.loadAddon(search);
    term.open(el);

    termRef.current = term;
    fitRef.current = fit;
    // searchRef intentionally dropped — addon is loaded but Cmd+F UI lands later.
    void search;

    // Defer the initial fit until after the next paint so the flex container
    // has a measured width. Without this, fit() runs against width=0 and the
    // terminal locks to cols=1 (every char wraps).
    let sessionOpened = false;
    const safeFit = (): void => {
      if (!fitRef.current || !termRef.current) return;
      const w = el.clientWidth;
      const h = el.clientHeight;
      if (w < 20 || h < 20) return;
      try {
        fitRef.current.fit();
      } catch {
        return;
      }
      const sid = sessionIdRef.current;
      if (sid) {
        void window.opsdeck.terminal.resize({
          sessionId: sid,
          cols: termRef.current.cols,
          rows: termRef.current.rows,
        });
      }
    };

    // Subscribe to terminal events BEFORE opening the session.
    const off = window.opsdeck.terminal.onEvent((event) => {
      if (event.sessionId !== sessionIdRef.current) return;
      switch (event.kind) {
        case 'data':
          term.write(event.chunk);
          break;
        case 'connection-state':
          updateTabSession(tab.id, { state: event.state });
          break;
        case 'error':
          term.write(`\r\n\x1b[31m${event.message}\x1b[0m\r\n`);
          updateTabSession(tab.id, { lastError: event.message });
          break;
        case 'exit':
          term.write(
            `\r\n\x1b[33m[connection closed${
              event.code !== null ? ` code=${event.code}` : ''
            }]\x1b[0m\r\n`,
          );
          break;
      }
    });

    const openSession = (cols: number, rows: number): void => {
      if (sessionOpened) return;
      sessionOpened = true;
      const opener =
        tab.kind === 'local-terminal'
          ? window.opsdeck.terminal.openLocal({ cols, rows })
          : window.opsdeck.terminal.open({ systemId: tab.systemId!, cols, rows });
      void opener.then((result) => {
        if (result.ok) {
          sessionIdRef.current = result.sessionId;
          updateTabSession(tab.id, { sessionId: result.sessionId });
        } else {
          term.write(`\r\n\x1b[31mFailed to open session: ${result.error}\x1b[0m\r\n`);
          updateTabSession(tab.id, { state: 'closed', lastError: result.error });
        }
      });
    };

    // First measurement → fit → session open with real cols/rows.
    const observer = new ResizeObserver(() => {
      safeFit();
      const term = termRef.current;
      if (!sessionOpened && term && term.cols > 1 && term.rows > 1) {
        openSession(term.cols, term.rows);
      }
    });
    observer.observe(el);

    // Belt + suspenders: if the observer hasn't fired yet (very small layouts),
    // try once more after the next frame.
    const raf = requestAnimationFrame(() => {
      safeFit();
      const term = termRef.current;
      if (!sessionOpened && term && term.cols > 1 && term.rows > 1) {
        openSession(term.cols, term.rows);
      }
    });

    const onData = term.onData((data) => {
      const sid = sessionIdRef.current;
      if (!sid) return;
      void window.opsdeck.terminal.write({ sessionId: sid, data });
    });

    return () => {
      cancelAnimationFrame(raf);
      observer.disconnect();
      off();
      onData.dispose();
      const sid = sessionIdRef.current;
      if (sid) void window.opsdeck.terminal.close(sid);
      term.dispose();
      termRef.current = null;
      fitRef.current = null;
      sessionIdRef.current = null;
    };
    // tab.id is the stable identity for this pane instance.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab.id]);

  const reconnect = (): void => {
    const term = termRef.current;
    if (!term) return;
    term.write('\r\n\x1b[36m[reconnecting…]\x1b[0m\r\n');
    updateTabSession(tab.id, { state: 'connecting', lastError: null });
    const opener =
      tab.kind === 'local-terminal'
        ? window.opsdeck.terminal.openLocal({ cols: term.cols, rows: term.rows })
        : window.opsdeck.terminal.open({ systemId: tab.systemId!, cols: term.cols, rows: term.rows });
    void opener.then((result) => {
      if (result.ok) {
        sessionIdRef.current = result.sessionId;
        updateTabSession(tab.id, { sessionId: result.sessionId });
      } else {
        updateTabSession(tab.id, { state: 'closed', lastError: result.error });
        term.write(`\r\n\x1b[31m${result.error}\x1b[0m\r\n`);
      }
    });
  };

  return (
    <div className="relative flex h-full min-h-0 flex-col bg-bg-base">
      <div ref={containerRef} className="min-h-0 flex-1" data-testid="terminal-pane" />
      {tab.state === 'closed' && (
        <div className="absolute inset-x-0 bottom-0 flex items-center justify-between bg-status-err/10 px-3 py-2 text-xs">
          <span className="text-status-err">
            Disconnected{tab.lastError ? ` — ${tab.lastError}` : ''}
          </span>
          <button
            type="button"
            onClick={reconnect}
            className="rounded border border-status-err px-2 py-0.5 text-status-err hover:bg-status-err/20"
          >
            Reconnect
          </button>
        </div>
      )}
    </div>
  );
}

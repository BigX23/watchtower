import { useEffect, useRef } from 'react';
import { Terminal } from '@xterm/xterm';
import { FitAddon } from '@xterm/addon-fit';
import { SearchAddon } from '@xterm/addon-search';
import '@xterm/xterm/css/xterm.css';
import { useUiStore, type TerminalTab } from '../state/store.js';

const SCROLLBACK = 10_000;
const MIN_WIDTH = 100;
const MIN_HEIGHT = 50;

interface Props {
  tab: TerminalTab;
}

export function TerminalPane({ tab }: Props): JSX.Element {
  const containerRef = useRef<HTMLDivElement | null>(null);
  // Single mutable ref carries everything the cleanup needs to undo. Keeps the
  // effect resilient against StrictMode's mount→cleanup→mount sequence in dev.
  const stateRef = useRef<{
    term: Terminal | null;
    fit: FitAddon | null;
    sessionId: string | null;
    cleanup: (() => void) | null;
  }>({ term: null, fit: null, sessionId: null, cleanup: null });
  const updateTabSession = useUiStore((s) => s.updateTabSession);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    let disposed = false;

    const initialize = (): void => {
      if (disposed) return;
      if (stateRef.current.term) return;
      if (el.clientWidth < MIN_WIDTH || el.clientHeight < MIN_HEIGHT) return;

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
      try {
        fit.fit();
      } catch {
        /* size still settling — second observer fire will retry */
      }
      term.focus();

      stateRef.current.term = term;
      stateRef.current.fit = fit;

      // Wire IPC events BEFORE opening the session so we don't drop the
      // first chunk (e.g., the shell prompt).
      const off = window.opsdeck.terminal.onEvent((event) => {
        if (disposed) return;
        if (event.sessionId !== stateRef.current.sessionId) return;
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
              `\r\n\x1b[33m[session ended${
                event.code !== null ? ` code=${event.code}` : ''
              }]\x1b[0m\r\n`,
            );
            break;
        }
      });

      const onData = term.onData((data) => {
        const sid = stateRef.current.sessionId;
        if (!sid) return;
        void window.opsdeck.terminal.write({ sessionId: sid, data });
      });

      // Click anywhere in the terminal pane refocuses the xterm textarea so
      // keystrokes always reach the PTY.
      const focusOnPointerDown = (): void => term.focus();
      el.addEventListener('pointerdown', focusOnPointerDown);

      // Subsequent resizes refit + tell the host PTY about the new window.
      const ro = new ResizeObserver(() => {
        if (disposed || !stateRef.current.term || !stateRef.current.fit) return;
        try {
          stateRef.current.fit.fit();
        } catch {
          return;
        }
        const sid = stateRef.current.sessionId;
        if (sid) {
          void window.opsdeck.terminal.resize({
            sessionId: sid,
            cols: stateRef.current.term.cols,
            rows: stateRef.current.term.rows,
          });
        }
      });
      ro.observe(el);

      // Open the session with the actual measured dimensions so the host
      // never sees a 1×1 PTY.
      const opener =
        tab.kind === 'local-terminal'
          ? window.opsdeck.terminal.openLocal({ cols: term.cols, rows: term.rows })
          : window.opsdeck.terminal.open({ systemId: tab.systemId!, cols: term.cols, rows: term.rows });
      void opener.then((result) => {
        if (disposed) return;
        if (result.ok) {
          stateRef.current.sessionId = result.sessionId;
          updateTabSession(tab.id, { sessionId: result.sessionId });
          term.focus();
        } else {
          term.write(`\r\n\x1b[31mFailed to open session: ${result.error}\x1b[0m\r\n`);
          updateTabSession(tab.id, { state: 'closed', lastError: result.error });
        }
      });

      stateRef.current.cleanup = (): void => {
        ro.disconnect();
        el.removeEventListener('pointerdown', focusOnPointerDown);
        off();
        onData.dispose();
      };
    };

    // Three-pronged init: try now (in case container was already sized), on
    // any size change (the usual case in flex layouts), and once after a
    // short tick (belt + suspenders for very fast first paints).
    initialize();
    const initObserver = new ResizeObserver(() => initialize());
    initObserver.observe(el);
    const timer = window.setTimeout(initialize, 50);

    return () => {
      disposed = true;
      initObserver.disconnect();
      window.clearTimeout(timer);
      const s = stateRef.current;
      if (s.cleanup) s.cleanup();
      if (s.sessionId) void window.opsdeck.terminal.close(s.sessionId);
      if (s.term) s.term.dispose();
      stateRef.current = { term: null, fit: null, sessionId: null, cleanup: null };
    };
    // tab.id is the stable identity for this pane instance.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab.id]);

  const reconnect = (): void => {
    const term = stateRef.current.term;
    if (!term) return;
    term.write('\r\n\x1b[36m[reconnecting…]\x1b[0m\r\n');
    updateTabSession(tab.id, { state: 'connecting', lastError: null });
    const opener =
      tab.kind === 'local-terminal'
        ? window.opsdeck.terminal.openLocal({ cols: term.cols, rows: term.rows })
        : window.opsdeck.terminal.open({ systemId: tab.systemId!, cols: term.cols, rows: term.rows });
    void opener.then((result) => {
      if (result.ok) {
        stateRef.current.sessionId = result.sessionId;
        updateTabSession(tab.id, { sessionId: result.sessionId });
        term.focus();
      } else {
        updateTabSession(tab.id, { state: 'closed', lastError: result.error });
        term.write(`\r\n\x1b[31m${result.error}\x1b[0m\r\n`);
      }
    });
  };

  return (
    <div className="relative flex h-full min-h-0 flex-col bg-bg-base">
      <div
        ref={containerRef}
        className="min-h-0 flex-1 overflow-hidden p-1"
        data-testid="terminal-pane"
      />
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

import { useEffect, useLayoutEffect, useRef } from 'react';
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
  const searchRef = useRef<SearchAddon | null>(null);
  const sessionIdRef = useRef<string | null>(null);
  const updateTabSession = useUiStore((s) => s.updateTabSession);

  // Mount xterm + open the SSH session for this tab.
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
    fit.fit();

    termRef.current = term;
    fitRef.current = fit;
    searchRef.current = search;

    const cols = term.cols;
    const rows = term.rows;

    // Subscribe to terminal events from main BEFORE opening the session, so
    // we don't drop the early 'data' chunk for short-lived prompts.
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

    void window.opsdeck.terminal
      .open({ systemId: tab.systemId, cols, rows })
      .then((result) => {
        if (result.ok) {
          sessionIdRef.current = result.sessionId;
          updateTabSession(tab.id, { sessionId: result.sessionId });
        } else {
          term.write(`\r\n\x1b[31mFailed to open session: ${result.error}\x1b[0m\r\n`);
          updateTabSession(tab.id, { state: 'closed', lastError: result.error });
        }
      });

    const onData = term.onData((data) => {
      const sid = sessionIdRef.current;
      if (!sid) return;
      void window.opsdeck.terminal.write({ sessionId: sid, data });
    });

    return () => {
      off();
      onData.dispose();
      const sid = sessionIdRef.current;
      if (sid) void window.opsdeck.terminal.close(sid);
      term.dispose();
      termRef.current = null;
      fitRef.current = null;
      searchRef.current = null;
      sessionIdRef.current = null;
    };
    // tab.id is the stable identity for this pane instance.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab.id, tab.systemId]);

  // Fit on resize.
  useLayoutEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const observer = new ResizeObserver(() => {
      const fit = fitRef.current;
      const term = termRef.current;
      if (!fit || !term) return;
      try {
        fit.fit();
      } catch {
        return;
      }
      const sid = sessionIdRef.current;
      if (sid) void window.opsdeck.terminal.resize({ sessionId: sid, cols: term.cols, rows: term.rows });
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const reconnect = (): void => {
    const term = termRef.current;
    if (!term) return;
    term.write('\r\n\x1b[36m[reconnecting…]\x1b[0m\r\n');
    updateTabSession(tab.id, { state: 'connecting', lastError: null });
    void window.opsdeck.terminal
      .open({ systemId: tab.systemId, cols: term.cols, rows: term.rows })
      .then((result) => {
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

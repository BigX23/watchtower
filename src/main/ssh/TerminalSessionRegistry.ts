import { randomUUID } from 'node:crypto';
import type { ClientChannel } from 'ssh2';
import type { WebContents } from 'electron';
import { IpcChannel, type TerminalEvent } from '@shared/ipc-contracts.js';
import { acquire, release, type PooledConnection } from './ConnectionPool.js';

interface Session {
  id: string;
  systemId: string;
  conn: PooledConnection;
  channel: ClientChannel;
  cols: number;
  rows: number;
}

const sessions = new Map<string, Session>();

let dispatcher: ((event: TerminalEvent) => void) | null = null;

// The main process holds a single mainWindow; we register its WebContents once
// so the registry can fire events without needing a window reference each time.
export function bindEventDispatcher(webContents: WebContents): void {
  dispatcher = (event) => {
    if (webContents.isDestroyed()) return;
    webContents.send(IpcChannel.TerminalEvent, event);
  };
}

function emit(event: TerminalEvent): void {
  dispatcher?.(event);
}

export async function open(input: {
  systemId: string;
  cols: number;
  rows: number;
}): Promise<{ ok: true; sessionId: string } | { ok: false; error: string }> {
  const sessionId = randomUUID();
  emit({ kind: 'connection-state', sessionId, state: 'connecting' });

  let conn: PooledConnection;
  try {
    conn = await acquire(input.systemId);
    await conn.ready;
  } catch (e) {
    const message = e instanceof Error ? e.message : String(e);
    emit({ kind: 'error', sessionId, message });
    emit({ kind: 'connection-state', sessionId, state: 'closed' });
    return { ok: false, error: message };
  }

  return new Promise((resolve) => {
    conn.client.shell({ cols: input.cols, rows: input.rows, term: 'xterm-256color' }, (err, channel) => {
      if (err) {
        release(conn);
        const message = err.message;
        emit({ kind: 'error', sessionId, message });
        emit({ kind: 'connection-state', sessionId, state: 'closed' });
        resolve({ ok: false, error: message });
        return;
      }

      const session: Session = {
        id: sessionId,
        systemId: input.systemId,
        conn,
        channel,
        cols: input.cols,
        rows: input.rows,
      };
      sessions.set(sessionId, session);

      channel.on('data', (data: Buffer) => {
        emit({ kind: 'data', sessionId, chunk: data.toString('utf8') });
      });
      channel.stderr.on('data', (data: Buffer) => {
        emit({ kind: 'data', sessionId, chunk: data.toString('utf8') });
      });
      channel.on('close', () => {
        if (sessions.delete(sessionId)) release(conn);
        emit({ kind: 'connection-state', sessionId, state: 'closed' });
      });
      channel.on('exit', (code: number | null, signal?: string | null) => {
        emit({ kind: 'exit', sessionId, code, signal: signal ?? null });
      });

      emit({ kind: 'connection-state', sessionId, state: 'connected' });
      resolve({ ok: true, sessionId });
    });
  });
}

export function write(sessionId: string, data: string): void {
  const session = sessions.get(sessionId);
  if (!session) return;
  session.channel.write(data);
}

export function resize(sessionId: string, cols: number, rows: number): void {
  const session = sessions.get(sessionId);
  if (!session) return;
  session.cols = cols;
  session.rows = rows;
  session.channel.setWindow(rows, cols, 0, 0);
}

export function close(sessionId: string): void {
  const session = sessions.get(sessionId);
  if (!session) return;
  sessions.delete(sessionId);
  try {
    session.channel.end();
  } catch {
    /* already gone */
  }
  release(session.conn);
}

export function closeAll(): void {
  for (const id of [...sessions.keys()]) close(id);
}

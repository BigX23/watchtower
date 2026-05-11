import { randomUUID } from 'node:crypto';
import { homedir, platform } from 'node:os';
import type { ClientChannel } from 'ssh2';
import type { WebContents } from 'electron';
import type * as NodePtyModule from 'node-pty';
import { IpcChannel, type TerminalEvent } from '@shared/ipc-contracts.js';
import { acquire, release, type PooledConnection } from './ConnectionPool.js';

// Lazy-imported so a node-pty load failure (rare on macOS dev, possible on
// minimal Debian) doesn't prevent the rest of the app from starting.
type NodePty = typeof NodePtyModule;
let nodePty: NodePty | null = null;
async function loadNodePty(): Promise<NodePty> {
  if (nodePty) return nodePty;
  const mod = (await import('node-pty')) as NodePty & { default?: NodePty };
  nodePty = mod.default ?? mod;
  return nodePty;
}

interface SshSession {
  kind: 'ssh';
  id: string;
  systemId: string;
  conn: PooledConnection;
  channel: ClientChannel;
  cols: number;
  rows: number;
}

interface LocalSession {
  kind: 'local';
  id: string;
  pty: NodePtyModule.IPty;
  cols: number;
  rows: number;
}

type Session = SshSession | LocalSession;

const sessions = new Map<string, Session>();
let dispatcher: ((event: TerminalEvent) => void) | null = null;

export function bindEventDispatcher(webContents: WebContents): void {
  dispatcher = (event) => {
    if (webContents.isDestroyed()) return;
    webContents.send(IpcChannel.TerminalEvent, event);
  };
}

function emit(event: TerminalEvent): void {
  dispatcher?.(event);
}

// --- SSH sessions ---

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

      const session: SshSession = {
        kind: 'ssh',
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

// --- Local PTY sessions ---

export async function openLocal(input: {
  cols: number;
  rows: number;
  shell?: string;
  cwd?: string;
}): Promise<{ ok: true; sessionId: string } | { ok: false; error: string }> {
  const sessionId = randomUUID();
  emit({ kind: 'connection-state', sessionId, state: 'connecting' });

  let pty: NodePty;
  try {
    pty = await loadNodePty();
  } catch (e) {
    const message = `node-pty failed to load: ${e instanceof Error ? e.message : String(e)}`;
    emit({ kind: 'error', sessionId, message });
    emit({ kind: 'connection-state', sessionId, state: 'closed' });
    return { ok: false, error: message };
  }

  const shell =
    input.shell ??
    process.env.SHELL ??
    (platform() === 'win32' ? 'powershell.exe' : '/bin/bash');
  const cwd = input.cwd ?? process.env.HOME ?? homedir();

  try {
    const proc = pty.spawn(shell, [], {
      name: 'xterm-256color',
      cols: input.cols,
      rows: input.rows,
      cwd,
      env: { ...process.env } as Record<string, string>,
    });

    const session: LocalSession = {
      kind: 'local',
      id: sessionId,
      pty: proc,
      cols: input.cols,
      rows: input.rows,
    };
    sessions.set(sessionId, session);

    proc.onData((data: string) => {
      emit({ kind: 'data', sessionId, chunk: data });
    });
    proc.onExit(({ exitCode, signal }) => {
      sessions.delete(sessionId);
      emit({ kind: 'exit', sessionId, code: exitCode ?? null, signal: signal ? String(signal) : null });
      emit({ kind: 'connection-state', sessionId, state: 'closed' });
    });

    emit({ kind: 'connection-state', sessionId, state: 'connected' });
    return { ok: true, sessionId };
  } catch (e) {
    const message = e instanceof Error ? e.message : String(e);
    emit({ kind: 'error', sessionId, message });
    emit({ kind: 'connection-state', sessionId, state: 'closed' });
    return { ok: false, error: message };
  }
}

// --- Common session control ---

export function write(sessionId: string, data: string): void {
  const session = sessions.get(sessionId);
  if (!session) return;
  if (session.kind === 'ssh') session.channel.write(data);
  else session.pty.write(data);
}

export function resize(sessionId: string, cols: number, rows: number): void {
  const session = sessions.get(sessionId);
  if (!session) return;
  session.cols = cols;
  session.rows = rows;
  if (session.kind === 'ssh') session.channel.setWindow(rows, cols, 0, 0);
  else session.pty.resize(cols, rows);
}

export function close(sessionId: string): void {
  const session = sessions.get(sessionId);
  if (!session) return;
  sessions.delete(sessionId);
  if (session.kind === 'ssh') {
    try {
      session.channel.end();
    } catch {
      /* already gone */
    }
    release(session.conn);
  } else {
    try {
      session.pty.kill();
    } catch {
      /* already gone */
    }
  }
}

export function closeAll(): void {
  for (const id of [...sessions.keys()]) close(id);
}

import { Client, type ConnectConfig, type ClientChannel } from 'ssh2';
import { readFileSync } from 'node:fs';
import type { SavedSystem } from '@shared/system.js';
import { getSystem } from '../systems/SystemsService.js';
import * as credentials from '../credentials/CredentialsService.js';

// Per-host connection multiplexing (design doc §6.3): two terminals to the
// same host share one ssh2 Client. The pool key includes the chained jump-host
// identity so two systems that differ only in their jump host get separate
// connections.

export interface PooledConnection {
  client: Client;
  ready: Promise<void>;
  refCount: number;
  key: string;
}

const pool = new Map<string, PooledConnection>();

export function connectionKey(system: SavedSystem, jumpKey: string | null): string {
  const base = `${system.username}@${system.hostname}:${system.port}`;
  return jumpKey ? `${base}->${jumpKey}` : base;
}

export async function acquire(systemId: string): Promise<PooledConnection> {
  const system = getSystem(systemId);
  if (!system) throw new Error(`System not found: ${systemId}`);

  let jumpKey: string | null = null;
  let jumpClient: Client | null = null;
  if (system.jumpHostId) {
    const jump = await acquire(system.jumpHostId);
    jumpClient = jump.client;
    jumpKey = jump.key;
  }

  const key = connectionKey(system, jumpKey);
  const existing = pool.get(key);
  if (existing) {
    existing.refCount += 1;
    return existing;
  }

  const config = await buildConnectConfig(system);
  if (jumpClient) {
    config.sock = await openJumpChannel(jumpClient, system.hostname, system.port);
  }

  const client = new Client();
  const ready = new Promise<void>((resolve, reject) => {
    client.once('ready', () => resolve());
    client.once('error', (err) => reject(err));
  });

  const conn: PooledConnection = { client, ready, refCount: 1, key };
  pool.set(key, conn);

  client.on('close', () => {
    pool.delete(key);
  });

  client.connect(config);
  return conn;
}

export function release(conn: PooledConnection): void {
  conn.refCount -= 1;
  if (conn.refCount <= 0) {
    pool.delete(conn.key);
    try {
      conn.client.end();
    } catch {
      /* already ended */
    }
  }
}

export function closeAll(): void {
  for (const conn of pool.values()) {
    try {
      conn.client.end();
    } catch {
      /* ignore */
    }
  }
  pool.clear();
}

async function buildConnectConfig(system: SavedSystem): Promise<ConnectConfig> {
  const config: ConnectConfig = {
    host: system.hostname,
    port: system.port,
    username: system.username,
    readyTimeout: 15_000,
    keepaliveInterval: 30_000,
  };

  switch (system.auth.kind) {
    case 'agent':
      if (!process.env.SSH_AUTH_SOCK) {
        throw new Error('SSH agent auth requested but SSH_AUTH_SOCK is not set');
      }
      config.agent = process.env.SSH_AUTH_SOCK;
      break;
    case 'keyfile':
      config.privateKey = readFileSync(system.auth.path);
      break;
    case 'password': {
      const password = await credentials.getPassword(system.id);
      if (!password) throw new Error('No password stored for this system');
      config.password = password;
      break;
    }
  }

  return config;
}

function openJumpChannel(
  jumpClient: Client,
  targetHost: string,
  targetPort: number,
): Promise<ClientChannel> {
  return new Promise((resolve, reject) => {
    jumpClient.forwardOut('127.0.0.1', 0, targetHost, targetPort, (err, stream) => {
      if (err) reject(err);
      else resolve(stream);
    });
  });
}

// One-shot connection test for the Add System modal — does NOT enter the pool.
export async function testConnection(input: {
  hostname: string;
  port: number;
  username: string;
  authKind: 'agent' | 'keyfile' | 'password';
  keyfilePath?: string;
  password?: string;
}): Promise<{ ok: true; banner: string | null } | { ok: false; error: string }> {
  const config: ConnectConfig = {
    host: input.hostname,
    port: input.port,
    username: input.username,
    readyTimeout: 10_000,
  };

  try {
    switch (input.authKind) {
      case 'agent':
        if (!process.env.SSH_AUTH_SOCK) return { ok: false, error: 'SSH_AUTH_SOCK not set' };
        config.agent = process.env.SSH_AUTH_SOCK;
        break;
      case 'keyfile':
        if (!input.keyfilePath) return { ok: false, error: 'Key file path missing' };
        config.privateKey = readFileSync(input.keyfilePath);
        break;
      case 'password':
        if (!input.password) return { ok: false, error: 'Password missing' };
        config.password = input.password;
        break;
    }
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : String(e) };
  }

  return new Promise((resolve) => {
    const client = new Client();
    let banner: string | null = null;

    const finish = (result: { ok: true; banner: string | null } | { ok: false; error: string }) => {
      try {
        client.end();
      } catch {
        /* ignore */
      }
      resolve(result);
    };

    client.on('banner', (msg) => {
      banner = msg;
    });
    client.on('ready', () => finish({ ok: true, banner }));
    client.on('error', (err) => finish({ ok: false, error: err.message }));

    try {
      client.connect(config);
    } catch (e) {
      finish({ ok: false, error: e instanceof Error ? e.message : String(e) });
    }
  });
}

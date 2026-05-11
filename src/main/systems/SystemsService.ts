import { randomUUID } from 'node:crypto';
import { getDatabase } from '../persistence/db.js';
import { SavedSystemSchema, type SavedSystem } from '@shared/system.js';
import type { CreateSystemInput, UpdateSystemInput } from '@shared/ipc-contracts.js';
import * as credentials from '../credentials/CredentialsService.js';

interface SystemRow {
  id: string;
  display_name: string;
  hostname: string;
  port: number;
  username: string;
  auth_kind: 'agent' | 'keyfile' | 'password';
  auth_keyfile_path: string | null;
  jump_host_id: string | null;
  tags_json: string;
  created_at: string;
}

function rowToSystem(row: SystemRow): SavedSystem {
  return SavedSystemSchema.parse({
    id: row.id,
    displayName: row.display_name,
    hostname: row.hostname,
    port: row.port,
    username: row.username,
    auth:
      row.auth_kind === 'keyfile'
        ? { kind: 'keyfile', path: row.auth_keyfile_path ?? '' }
        : { kind: row.auth_kind },
    jumpHostId: row.jump_host_id,
    tags: JSON.parse(row.tags_json) as string[],
    createdAt: row.created_at,
  });
}

export function listSystems(): SavedSystem[] {
  const db = getDatabase();
  const rows = db
    .prepare<[], SystemRow>('SELECT * FROM systems ORDER BY display_name')
    .all();
  return rows.map(rowToSystem);
}

export function getSystem(id: string): SavedSystem | null {
  const db = getDatabase();
  const row = db.prepare<[string], SystemRow>('SELECT * FROM systems WHERE id = ?').get(id);
  return row ? rowToSystem(row) : null;
}

export async function createSystem(input: CreateSystemInput): Promise<SavedSystem> {
  const db = getDatabase();
  const id = randomUUID();
  const createdAt = new Date().toISOString();
  const keyfilePath = input.auth.kind === 'keyfile' ? input.auth.path : null;

  db.prepare(
    `INSERT INTO systems
       (id, display_name, hostname, port, username, auth_kind, auth_keyfile_path, jump_host_id, tags_json, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  ).run(
    id,
    input.displayName,
    input.hostname,
    input.port,
    input.username,
    input.auth.kind,
    keyfilePath,
    input.jumpHostId,
    JSON.stringify(input.tags),
    createdAt,
  );

  if (input.auth.kind === 'password' && input.password) {
    try {
      await credentials.setPassword(id, input.password);
    } catch (e) {
      // Roll back the row insert so we don't leave a system whose password
      // never made it to the secret store.
      db.prepare('DELETE FROM systems WHERE id = ?').run(id);
      throw e;
    }
  }

  const created = getSystem(id);
  if (!created) throw new Error('System row vanished after insert');
  return created;
}

export async function updateSystem(input: UpdateSystemInput): Promise<SavedSystem> {
  const db = getDatabase();
  const keyfilePath = input.auth.kind === 'keyfile' ? input.auth.path : null;

  const result = db
    .prepare(
      `UPDATE systems SET
         display_name = ?, hostname = ?, port = ?, username = ?,
         auth_kind = ?, auth_keyfile_path = ?, jump_host_id = ?, tags_json = ?
       WHERE id = ?`,
    )
    .run(
      input.displayName,
      input.hostname,
      input.port,
      input.username,
      input.auth.kind,
      keyfilePath,
      input.jumpHostId,
      JSON.stringify(input.tags),
      input.id,
    );

  if (result.changes === 0) throw new Error(`No system with id ${input.id}`);

  if (input.auth.kind === 'password' && input.password) {
    await credentials.setPassword(input.id, input.password);
  } else if (input.auth.kind !== 'password') {
    // Keep the secret store clean when switching off password auth.
    await credentials.deletePassword(input.id);
  }

  const updated = getSystem(input.id);
  if (!updated) throw new Error('System vanished after update');
  return updated;
}

export async function deleteSystem(id: string): Promise<void> {
  const db = getDatabase();
  db.prepare('DELETE FROM systems WHERE id = ?').run(id);
  await credentials.deletePassword(id);
}

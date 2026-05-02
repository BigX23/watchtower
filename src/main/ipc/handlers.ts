import { app, ipcMain } from 'electron';
import { IpcChannel, type AppInfo, type ListSystemsResult } from '@shared/ipc-contracts.js';
import { SavedSystemSchema } from '@shared/system.js';
import { getDatabase } from '../persistence/db.js';
import { configDir, dbPath, shelfDir } from '../persistence/paths.js';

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

function rowToSystem(row: SystemRow): unknown {
  return {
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
  };
}

export function registerIpcHandlers(): void {
  ipcMain.handle(IpcChannel.ListSystems, (): ListSystemsResult => {
    const db = getDatabase();
    const rows = db.prepare<[], SystemRow>('SELECT * FROM systems ORDER BY display_name').all();
    return rows.map(rowToSystem).map((r) => SavedSystemSchema.parse(r));
  });

  ipcMain.handle(IpcChannel.AppInfo, (): AppInfo => {
    return {
      version: app.getVersion(),
      electron: process.versions.electron,
      node: process.versions.node,
      platform: process.platform,
      configDir: configDir(),
      shelfDir: shelfDir(),
      dbPath: dbPath(),
    };
  });
}

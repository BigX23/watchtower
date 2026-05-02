import Database from 'better-sqlite3';
import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';

interface MigrationFile {
  version: number;
  name: string;
  sql: string;
}

// Statically embed migration SQL into the bundle (electron-vite/Rollup understands this).
// Runtime file access for migrations would require copying SQL files into out/, which
// is fragile across packaging modes. Inlining is the boring choice.
const migrationModules = import.meta.glob('./migrations/*.sql', {
  query: '?raw',
  import: 'default',
  eager: true,
}) as Record<string, string>;

const MIGRATIONS: MigrationFile[] = Object.entries(migrationModules)
  .map(([path, sql]): MigrationFile | null => {
    const file = path.split('/').pop() ?? '';
    const match = /^(\d+)_(.+)\.sql$/.exec(file);
    if (!match) return null;
    return { version: Number.parseInt(match[1], 10), name: match[2], sql };
  })
  .filter((m): m is MigrationFile => m !== null)
  .sort((a, b) => a.version - b.version);

let dbInstance: Database.Database | null = null;

export function openDatabase(dbPath: string): Database.Database {
  mkdirSync(dirname(dbPath), { recursive: true });
  const db = new Database(dbPath);
  db.pragma('journal_mode = WAL');
  db.pragma('foreign_keys = ON');
  ensureMigrationsTable(db);
  runPendingMigrations(db);
  dbInstance = db;
  return db;
}

export function getDatabase(): Database.Database {
  if (!dbInstance) {
    throw new Error('Database not opened. Call openDatabase() first.');
  }
  return dbInstance;
}

export function closeDatabase(): void {
  if (dbInstance) {
    dbInstance.close();
    dbInstance = null;
  }
}

function ensureMigrationsTable(db: Database.Database): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS migrations (
      version INTEGER PRIMARY KEY,
      name TEXT NOT NULL,
      applied_at TEXT NOT NULL
    );
  `);
}

function runPendingMigrations(db: Database.Database): void {
  const applied = new Set(
    db
      .prepare<[], { version: number }>('SELECT version FROM migrations')
      .all()
      .map((r) => r.version),
  );

  const insertMigration = db.prepare(
    'INSERT INTO migrations (version, name, applied_at) VALUES (?, ?, ?)',
  );

  for (const migration of MIGRATIONS) {
    if (applied.has(migration.version)) continue;
    const tx = db.transaction(() => {
      db.exec(migration.sql);
      insertMigration.run(migration.version, migration.name, new Date().toISOString());
    });
    tx();
  }
}

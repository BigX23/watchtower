import { readFileSync, existsSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { parseSshConfig } from './sshConfig.js';
import { createSystem, listSystems } from '../systems/SystemsService.js';
import type {
  SshConfigCandidatesResult,
  SshConfigImportInput,
  SshConfigImportResult,
} from '@shared/ipc-contracts.js';

function configPath(): string {
  return join(homedir(), '.ssh', 'config');
}

export function listCandidates(): SshConfigCandidatesResult {
  const path = configPath();
  if (!existsSync(path)) {
    return { candidates: [], configPath: path, exists: false };
  }
  let text: string;
  try {
    text = readFileSync(path, 'utf8');
  } catch {
    return { candidates: [], configPath: path, exists: true };
  }
  const entries = parseSshConfig(text);
  return {
    candidates: entries.map((e) => ({
      alias: e.alias,
      hostname: e.hostname,
      port: e.port,
      username: e.username,
      identityFile: e.identityFile,
      proxyJump: e.proxyJump,
      isWildcard: e.isWildcard,
    })),
    configPath: path,
    exists: true,
  };
}

export async function importSelected(input: SshConfigImportInput): Promise<SshConfigImportResult> {
  const { candidates } = listCandidates();
  const selected = new Set(input.aliases);
  const skipped: SshConfigImportResult['skipped'] = [];
  const existingNames = new Set(listSystems().map((s) => s.displayName));
  let imported = 0;

  // First pass: import non-jump hosts so we can resolve ProxyJump references.
  // We treat ProxyJump aliases as the *display name* of an already-imported
  // system; M2's saved-system jumpHostId is set later in pass 2 if found.
  const aliasToId = new Map<string, string>();

  for (const cand of candidates) {
    if (!selected.has(cand.alias)) continue;
    if (cand.isWildcard) {
      skipped.push({ alias: cand.alias, reason: 'wildcard host alias' });
      continue;
    }
    if (existingNames.has(cand.alias)) {
      skipped.push({ alias: cand.alias, reason: 'name already exists' });
      continue;
    }
    if (!cand.hostname) {
      skipped.push({ alias: cand.alias, reason: 'no HostName directive' });
      continue;
    }

    const hasKey = !!cand.identityFile;
    const created = await createSystem({
      displayName: cand.alias,
      hostname: cand.hostname,
      port: cand.port ?? 22,
      username: cand.username ?? process.env.USER ?? 'root',
      auth: hasKey ? { kind: 'keyfile', path: cand.identityFile! } : { kind: 'agent' },
      jumpHostId: null,
      tags: ['imported'],
    });
    aliasToId.set(cand.alias, created.id);
    imported += 1;
  }

  // Pass 2: resolve ProxyJump → jumpHostId for systems we just imported.
  // Editing the row directly avoids an Update API call when the only change is
  // jumpHostId. Future pane-aware refactor can lift this into SystemsService.
  for (const cand of candidates) {
    if (!cand.proxyJump) continue;
    const selfId = aliasToId.get(cand.alias);
    if (!selfId) continue;
    const jumpId = aliasToId.get(cand.proxyJump);
    if (!jumpId) {
      skipped.push({
        alias: cand.alias,
        reason: `ProxyJump target '${cand.proxyJump}' was not imported in this batch`,
      });
      continue;
    }
    const { getDatabase } = await import('../persistence/db.js');
    getDatabase()
      .prepare('UPDATE systems SET jump_host_id = ? WHERE id = ?')
      .run(jumpId, selfId);
  }

  return { imported, skipped };
}

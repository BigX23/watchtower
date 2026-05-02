// Minimal ~/.ssh/config parser. Implements the subset of OpenSSH directives
// that maps cleanly to a SavedSystem: HostName, Port, User, IdentityFile,
// ProxyJump. Other directives are tolerated but ignored.
//
// Per design doc §6.2 the import is opt-in and one-shot; we parse just enough
// to populate the Add System form for the user to review.

export interface SshConfigEntry {
  alias: string;
  hostname: string | null;
  port: number | null;
  username: string | null;
  identityFile: string | null;
  proxyJump: string | null;
  isWildcard: boolean;
}

const KEY_HOST = 'host';
const RECOGNIZED_KEYS = new Set(['hostname', 'port', 'user', 'identityfile', 'proxyjump']);

export function parseSshConfig(text: string): SshConfigEntry[] {
  const entries: SshConfigEntry[] = [];
  let current: SshConfigEntry | null = null;

  for (const rawLine of text.split('\n')) {
    const line = stripComment(rawLine).trim();
    if (line.length === 0) continue;

    const [keyRaw, ...valueParts] = splitKeyValue(line);
    if (!keyRaw) continue;
    const key = keyRaw.toLowerCase();
    const value = valueParts.join(' ').trim();
    if (value.length === 0) continue;

    if (key === KEY_HOST) {
      // A single Host line may declare multiple aliases.
      // We emit one entry per alias so each can be imported independently.
      if (current) entries.push(current);
      const aliases = value.split(/\s+/).filter((a) => a.length > 0);
      for (let i = 0; i < aliases.length; i++) {
        const alias = aliases[i];
        const entry: SshConfigEntry = {
          alias,
          hostname: null,
          port: null,
          username: null,
          identityFile: null,
          proxyJump: null,
          isWildcard: alias.includes('*') || alias.includes('?'),
        };
        if (i < aliases.length - 1) {
          // All but the last are committed immediately; subsequent body
          // directives apply to the *last* alias of the line, matching
          // OpenSSH's "first match wins" but our use case (importing
          // discrete systems) is simpler — we just associate the body with
          // the final alias.
          entries.push(entry);
        } else {
          current = entry;
        }
      }
      continue;
    }

    if (!current) continue;
    if (!RECOGNIZED_KEYS.has(key)) continue;

    switch (key) {
      case 'hostname':
        current.hostname = value;
        break;
      case 'port': {
        const n = Number.parseInt(value, 10);
        if (Number.isFinite(n) && n > 0 && n < 65536) current.port = n;
        break;
      }
      case 'user':
        current.username = value;
        break;
      case 'identityfile':
        current.identityFile = expandTilde(value);
        break;
      case 'proxyjump':
        current.proxyJump = value;
        break;
    }
  }

  if (current) entries.push(current);
  return entries;
}

function stripComment(line: string): string {
  const idx = line.indexOf('#');
  return idx === -1 ? line : line.slice(0, idx);
}

// Splits "Key value with spaces" or "Key=value" into [key, value...].
function splitKeyValue(line: string): string[] {
  const eq = line.indexOf('=');
  // Use '=' iff it appears before any whitespace (OpenSSH supports both forms).
  const ws = line.search(/\s/);
  if (eq !== -1 && (ws === -1 || eq < ws)) {
    return [line.slice(0, eq), line.slice(eq + 1)];
  }
  return line.split(/\s+/);
}

function expandTilde(p: string): string {
  if (p.startsWith('~/') || p === '~') {
    return (process.env.HOME ?? '') + p.slice(1);
  }
  return p;
}

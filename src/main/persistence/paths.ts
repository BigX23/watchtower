import { app } from 'electron';
import { homedir } from 'node:os';
import { join } from 'node:path';

// On Linux, design doc §7.1 mandates ~/.config/opsdeck/ and ~/.local/share/opsdeck/.
// On macOS dev, fall back to the equivalent XDG paths under $HOME so dev iteration
// matches the production layout 1:1.

function xdgConfigHome(): string {
  return process.env.XDG_CONFIG_HOME ?? join(homedir(), '.config');
}

function xdgDataHome(): string {
  return process.env.XDG_DATA_HOME ?? join(homedir(), '.local', 'share');
}

export function configDir(): string {
  return join(xdgConfigHome(), 'opsdeck');
}

export function workspacesDir(): string {
  return join(configDir(), 'workspaces');
}

export function dbPath(): string {
  return join(configDir(), 'opsdeck.db');
}

export function shelfDir(): string {
  return join(xdgDataHome(), 'opsdeck', 'shelf');
}

export function appVersion(): string {
  return app.getVersion();
}

import { spawn } from 'node:child_process';
import { writeFileSync, chmodSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';
import type { SavedSystem } from '@shared/system.js';
import { getSystem } from '../systems/SystemsService.js';

// Spawns the user's external terminal application with an SSH command.
//
// Strategy: write a one-shot shell script with the .command extension and
// `open` it, which lets macOS hand the script to whatever app the user has
// registered as the default handler for .command files (Terminal.app by
// default, Ghostty / iTerm if they set it). No app-specific glue here keeps
// the surface small and respects the user's own macOS preferences.
//
// Linux support (when we ship to the target platform) will use
// `x-terminal-emulator -e <cmd>` per Debian alternatives. Tracked in FUTURE.md.

const isMacOS = process.platform === 'darwin';

export function openSystemInExternalTerminal(systemId: string): { ok: true } | { ok: false; error: string } {
  if (!isMacOS) {
    return { ok: false, error: 'External terminal launch is currently macOS-only (Linux support pending).' };
  }
  const system = getSystem(systemId);
  if (!system) return { ok: false, error: 'System not found' };
  const command = buildSshCommand(system);
  return launchCommandFile(command);
}

export function openLocalInExternalTerminal(): { ok: true } | { ok: false; error: string } {
  if (!isMacOS) {
    return { ok: false, error: 'External terminal launch is currently macOS-only (Linux support pending).' };
  }
  // No script needed — just open the user's home dir in the default terminal.
  // .command files always open in Terminal.app even if the user prefers Ghostty,
  // so we use `open` on a plain path instead.
  const home = process.env.HOME ?? '/';
  try {
    spawn('open', ['-b', 'com.apple.Terminal', home], { detached: true, stdio: 'ignore' }).unref();
    return { ok: true };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : String(e) };
  }
}

function buildSshCommand(system: SavedSystem): string {
  const target = `${shellEscape(system.username)}@${shellEscape(system.hostname)}`;
  const parts: string[] = ['ssh', '-p', String(system.port)];

  if (system.auth.kind === 'keyfile') {
    parts.push('-i', shellEscape(system.auth.path));
  }

  // Jump host (if any) is rendered using ssh's -J flag, which expects
  // user@host[:port]. Resolve the saved system to those fields.
  if (system.jumpHostId) {
    const jump = getSystem(system.jumpHostId);
    if (jump) {
      parts.push('-J', shellEscape(`${jump.username}@${jump.hostname}:${jump.port}`));
    }
  }

  parts.push(target);
  return parts.join(' ');
}

function launchCommandFile(command: string): { ok: true } | { ok: false; error: string } {
  const scriptPath = join(tmpdir(), `opsdeck-ssh-${randomUUID()}.command`);
  try {
    // The trailing exit means the terminal window closes when the SSH session
    // ends, matching the Terminal.app convention for .command files.
    writeFileSync(scriptPath, `#!/bin/sh\n${command}\nexit\n`);
    chmodSync(scriptPath, 0o755);
    spawn('open', [scriptPath], { detached: true, stdio: 'ignore' }).unref();
    return { ok: true };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : String(e) };
  }
}

function shellEscape(s: string): string {
  // POSIX-safe single-quote wrap. Replaces internal "'" with "'\''" so the
  // overall string remains a single argument when the shell parses it.
  return `'${s.replace(/'/g, `'\\''`)}'`;
}

// Wraps keytar so the rest of the app can use credentials without crashing
// when the underlying secret store is unavailable (minimal Debian without
// gnome-keyring/kwalletmanager, or a broken macOS login keychain).
//
// Per design doc §10 risks: do not roll a custom credential store. Surface
// the failure with actionable text instead.

const SERVICE = 'dev.opsdeck.app';

import type * as KeytarModule from 'keytar';
type Keytar = typeof KeytarModule;

let keytar: Keytar | null = null;

async function loadKeytar(): Promise<Keytar | null> {
  if (keytar) return keytar;
  try {
    // keytar is CJS. In an ESM main process the named exports land under
    // `.default` and the namespace itself has no `setPassword`. Unwrap.
    const mod = (await import('keytar')) as Keytar & { default?: Keytar };
    keytar = mod.default ?? mod;
    return keytar;
  } catch {
    return null;
  }
}

// Translates the gnarly OS-specific keytar error into something the user can
// act on in the modal.
function explain(e: unknown): Error {
  const message = e instanceof Error ? e.message : String(e);
  if (message.includes('keychain cannot be found')) {
    return new Error(
      'macOS Keychain is unavailable. Open Keychain Access.app and confirm the "login" keychain exists and is unlocked, or pick "SSH agent" / "Key file" auth instead of password.',
    );
  }
  if (message.includes('No such interface')) {
    return new Error(
      'libsecret backend is not running on this Linux box. Install gnome-keyring or kwalletmanager, or pick "SSH agent" / "Key file" auth instead of password.',
    );
  }
  return new Error(`Credential store error: ${message}`);
}

export async function setPassword(account: string, password: string): Promise<void> {
  const k = await loadKeytar();
  if (!k) throw new Error('credential store unavailable (keytar failed to load)');
  try {
    await k.setPassword(SERVICE, account, password);
  } catch (e) {
    throw explain(e);
  }
}

export async function getPassword(account: string): Promise<string | null> {
  const k = await loadKeytar();
  if (!k) return null;
  try {
    return await k.getPassword(SERVICE, account);
  } catch {
    // Read failures are non-fatal — the caller treats null as "no credential".
    return null;
  }
}

export async function deletePassword(account: string): Promise<void> {
  const k = await loadKeytar();
  if (!k) return;
  try {
    await k.deletePassword(SERVICE, account);
  } catch {
    // Best-effort; don't block deletes on a broken keychain.
  }
}

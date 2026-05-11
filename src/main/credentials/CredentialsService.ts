// Wraps keytar so the rest of the app can use credentials without crashing
// when the underlying secret store is unavailable (minimal Debian without
// gnome-keyring/kwalletmanager, or some macOS dev contexts).
//
// Per design doc §10 risks: do not roll a custom credential store. Detect
// the missing backend, expose `available`, and let the renderer render an
// install hint.

const SERVICE = 'dev.opsdeck.app';

import type * as KeytarModule from 'keytar';
type Keytar = typeof KeytarModule;

let keytar: Keytar | null = null;
let available: boolean | null = null;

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

export async function probeAvailable(): Promise<boolean> {
  if (available !== null) return available;
  const k = await loadKeytar();
  if (!k) {
    available = false;
    return available;
  }
  try {
    // A round-trip set/delete confirms the secret store is actually reachable.
    // On Linux without libsecret this throws; on macOS it succeeds against
    // the user's Keychain.
    const probeKey = '__opsdeck_probe__';
    await k.setPassword(SERVICE, probeKey, 'probe');
    await k.deletePassword(SERVICE, probeKey);
    available = true;
  } catch {
    available = false;
  }
  return available;
}

export async function setPassword(account: string, password: string): Promise<void> {
  const k = await loadKeytar();
  if (!k) throw new Error('credential store unavailable');
  await k.setPassword(SERVICE, account, password);
}

export async function getPassword(account: string): Promise<string | null> {
  const k = await loadKeytar();
  if (!k) return null;
  return k.getPassword(SERVICE, account);
}

export async function deletePassword(account: string): Promise<void> {
  const k = await loadKeytar();
  if (!k) return;
  await k.deletePassword(SERVICE, account);
}

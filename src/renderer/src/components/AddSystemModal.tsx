import { useEffect, useState } from 'react';
import { useUiStore } from '../state/store.js';
import type { CreateSystemInput } from '@shared/ipc-contracts.js';
import type { SshAuth, SavedSystem } from '@shared/system.js';

type AuthKind = SshAuth['kind'];
type TestState =
  | { state: 'idle' }
  | { state: 'running' }
  | { state: 'ok'; banner: string | null }
  | { state: 'error'; message: string };

interface FormState {
  displayName: string;
  hostname: string;
  port: string;
  username: string;
  authKind: AuthKind;
  keyfilePath: string;
  password: string;
  jumpHostId: string;
  tags: string;
}

const blank: FormState = {
  displayName: '',
  hostname: '',
  port: '22',
  username: '',
  authKind: 'agent',
  keyfilePath: '',
  password: '',
  jumpHostId: '',
  tags: '',
};

function fromSystem(sys: SavedSystem): FormState {
  return {
    displayName: sys.displayName,
    hostname: sys.hostname,
    port: String(sys.port),
    username: sys.username,
    authKind: sys.auth.kind,
    keyfilePath: sys.auth.kind === 'keyfile' ? sys.auth.path : '',
    password: '',
    jumpHostId: sys.jumpHostId ?? '',
    tags: sys.tags.join(', '),
  };
}

export function AddSystemModal(): JSX.Element | null {
  const { addSystemModalOpen, editSystemId, closeAddSystem, systems, setSystems } = useUiStore();
  const editingSystem = editSystemId ? systems.find((s) => s.id === editSystemId) ?? null : null;
  const isEdit = !!editingSystem;

  const [form, setForm] = useState<FormState>(blank);
  const [test, setTest] = useState<TestState>({ state: 'idle' });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!addSystemModalOpen) return;
    setForm(editingSystem ? fromSystem(editingSystem) : blank);
    setTest({ state: 'idle' });
    setError(null);
    setSaving(false);
    // editingSystem dependency intentional — refresh form when switching modes.
  }, [addSystemModalOpen, editingSystem]);

  if (!addSystemModalOpen) return null;

  const buildInput = (): CreateSystemInput | { error: string } => {
    if (!form.displayName.trim()) return { error: 'Display name is required' };
    if (!form.hostname.trim()) return { error: 'Hostname is required' };
    if (!form.username.trim()) return { error: 'Username is required' };
    const port = Number.parseInt(form.port, 10);
    if (!Number.isFinite(port) || port < 1 || port > 65535) {
      return { error: 'Port must be between 1 and 65535' };
    }
    let auth: SshAuth;
    switch (form.authKind) {
      case 'agent':
        auth = { kind: 'agent' };
        break;
      case 'keyfile':
        if (!form.keyfilePath.trim()) return { error: 'Key file path is required' };
        auth = { kind: 'keyfile', path: form.keyfilePath };
        break;
      case 'password':
        // On edit, an empty password means "keep the existing one" — we omit
        // it from the input and the main process leaves the secret store alone.
        if (!isEdit && !form.password) return { error: 'Password is required' };
        auth = { kind: 'password' };
        break;
    }
    return {
      displayName: form.displayName.trim(),
      hostname: form.hostname.trim(),
      port,
      username: form.username.trim(),
      auth,
      password: form.authKind === 'password' && form.password ? form.password : undefined,
      jumpHostId: form.jumpHostId.trim() || null,
      tags: form.tags
        .split(',')
        .map((t) => t.trim())
        .filter((t) => t.length > 0),
    };
  };

  const onTest = async (): Promise<void> => {
    const input = buildInput();
    if ('error' in input) {
      setTest({ state: 'error', message: input.error });
      return;
    }
    setTest({ state: 'running' });
    const result = await window.opsdeck.systems.testConnection(input);
    if (result.ok) setTest({ state: 'ok', banner: result.banner });
    else setTest({ state: 'error', message: result.error });
  };

  const onSave = async (): Promise<void> => {
    const input = buildInput();
    if ('error' in input) {
      setError(input.error);
      return;
    }
    setSaving(true);
    setError(null);
    try {
      if (isEdit && editingSystem) {
        await window.opsdeck.systems.update({ ...input, id: editingSystem.id });
      } else {
        await window.opsdeck.systems.create(input);
      }
      const next = await window.opsdeck.systems.list();
      setSystems(next);
      closeAddSystem();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      data-testid="add-system-modal"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60"
      onClick={(e) => {
        if (e.target === e.currentTarget) closeAddSystem();
      }}
    >
      <div className="w-[480px] rounded-md border border-bg-border bg-bg-panel p-5 shadow-2xl">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-base font-semibold">{isEdit ? 'Edit System' : 'Add System'}</h2>
          <button
            type="button"
            onClick={closeAddSystem}
            className="text-fg-muted hover:text-accent"
          >
            ×
          </button>
        </div>

        <div className="space-y-3 text-sm">
          <Field label="Display name">
            <input
              data-testid="field-displayName"
              className={inputCls}
              value={form.displayName}
              onChange={(e) => setForm({ ...form, displayName: e.target.value })}
              placeholder="db-1"
              autoFocus
            />
          </Field>
          <div className="grid grid-cols-3 gap-2">
            <div className="col-span-2">
              <Field label="Hostname">
                <input
                  data-testid="field-hostname"
                  className={inputCls}
                  value={form.hostname}
                  onChange={(e) => setForm({ ...form, hostname: e.target.value })}
                  placeholder="10.0.1.5 or db-1.example.com"
                />
              </Field>
            </div>
            <Field label="Port">
              <input
                data-testid="field-port"
                className={inputCls}
                value={form.port}
                onChange={(e) => setForm({ ...form, port: e.target.value })}
              />
            </Field>
          </div>
          <Field label="Username">
            <input
              data-testid="field-username"
              className={inputCls}
              value={form.username}
              onChange={(e) => setForm({ ...form, username: e.target.value })}
              placeholder="ops"
            />
          </Field>
          <Field label="Auth method">
            <select
              data-testid="field-auth"
              className={inputCls}
              value={form.authKind}
              onChange={(e) => setForm({ ...form, authKind: e.target.value as AuthKind })}
            >
              <option value="agent">SSH agent</option>
              <option value="keyfile">Key file</option>
              <option value="password">Password (stored in libsecret/Keychain)</option>
            </select>
          </Field>
          {form.authKind === 'keyfile' && (
            <Field label="Key file path">
              <input
                className={inputCls}
                value={form.keyfilePath}
                onChange={(e) => setForm({ ...form, keyfilePath: e.target.value })}
                placeholder="~/.ssh/id_ed25519"
              />
            </Field>
          )}
          {form.authKind === 'password' && (
            <Field label={isEdit ? 'Password (leave blank to keep existing)' : 'Password'}>
              <input
                type="password"
                className={inputCls}
                value={form.password}
                onChange={(e) => setForm({ ...form, password: e.target.value })}
              />
            </Field>
          )}
          <Field label="Jump host (optional)">
            <select
              className={inputCls}
              value={form.jumpHostId}
              onChange={(e) => setForm({ ...form, jumpHostId: e.target.value })}
            >
              <option value="">— none —</option>
              {systems
                .filter((s) => !editingSystem || s.id !== editingSystem.id)
                .map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.displayName}
                  </option>
                ))}
            </select>
          </Field>
          <Field label="Tags (comma-separated)">
            <input
              className={inputCls}
              value={form.tags}
              onChange={(e) => setForm({ ...form, tags: e.target.value })}
              placeholder="prod, db"
            />
          </Field>
        </div>

        <TestStateView state={test} />
        {error && <div className="mt-3 text-xs text-status-err">{error}</div>}

        <div className="mt-5 flex items-center justify-between">
          <button
            type="button"
            onClick={onTest}
            disabled={test.state === 'running' || saving}
            className="rounded border border-bg-border bg-bg-elevated px-3 py-1.5 text-xs hover:border-accent hover:text-accent disabled:opacity-50"
          >
            {test.state === 'running' ? 'Testing…' : 'Test connection'}
          </button>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={closeAddSystem}
              className="rounded border border-bg-border bg-bg-base px-3 py-1.5 text-xs hover:border-accent"
            >
              Cancel
            </button>
            <button
              type="button"
              data-testid="add-system-save"
              onClick={onSave}
              disabled={saving}
              className="rounded border border-accent bg-accent/20 px-3 py-1.5 text-xs text-accent hover:bg-accent/30 disabled:opacity-50"
            >
              {saving ? 'Saving…' : isEdit ? 'Save changes' : 'Save'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

const inputCls =
  'w-full rounded border border-bg-border bg-bg-elevated px-2 py-1.5 text-sm text-fg-base focus:border-accent focus:outline-none';

function Field({ label, children }: { label: string; children: React.ReactNode }): JSX.Element {
  return (
    <label className="block">
      <div className="mb-1 text-[11px] font-semibold uppercase tracking-wider text-fg-muted">
        {label}
      </div>
      {children}
    </label>
  );
}

function TestStateView({ state }: { state: TestState }): JSX.Element | null {
  if (state.state === 'idle') return null;
  if (state.state === 'running') {
    return <div className="mt-3 text-xs text-fg-muted">Testing connection…</div>;
  }
  if (state.state === 'ok') {
    return (
      <div className="mt-3 text-xs text-status-ok">
        ✓ Connected{state.banner ? ` — ${state.banner.trim().slice(0, 80)}` : ''}
      </div>
    );
  }
  return <div className="mt-3 text-xs text-status-err">✗ {state.message}</div>;
}

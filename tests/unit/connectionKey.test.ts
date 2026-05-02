import { describe, expect, it } from 'vitest';
import { connectionKey } from '../../src/main/ssh/ConnectionPool.js';
import type { SavedSystem } from '../../src/shared/system.js';

function sys(overrides: Partial<SavedSystem> = {}): SavedSystem {
  return {
    id: '11111111-1111-4111-8111-111111111111',
    displayName: 'db-1',
    hostname: '10.0.1.5',
    port: 22,
    username: 'ops',
    auth: { kind: 'agent' },
    jumpHostId: null,
    tags: [],
    createdAt: new Date().toISOString(),
    ...overrides,
  };
}

describe('connectionKey', () => {
  it('two terminals to the same user@host:port share a key', () => {
    expect(connectionKey(sys(), null)).toBe(connectionKey(sys(), null));
  });

  it('different ports get different keys', () => {
    expect(connectionKey(sys({ port: 22 }), null)).not.toBe(
      connectionKey(sys({ port: 2222 }), null),
    );
  });

  it('different usernames get different keys', () => {
    expect(connectionKey(sys({ username: 'ops' }), null)).not.toBe(
      connectionKey(sys({ username: 'admin' }), null),
    );
  });

  it('a chained jump host is part of the key', () => {
    const direct = connectionKey(sys(), null);
    const viaJump = connectionKey(sys(), 'jumper@bastion:22');
    expect(direct).not.toBe(viaJump);
  });

  it('the same target via different jumps gets different keys', () => {
    const a = connectionKey(sys(), 'user@bastion-a:22');
    const b = connectionKey(sys(), 'user@bastion-b:22');
    expect(a).not.toBe(b);
  });
});

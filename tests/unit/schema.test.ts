import { describe, expect, it } from 'vitest';
import { WorkspaceSchema, WORKSPACE_SCHEMA_VERSION } from '../../src/shared/schema.js';
import { SavedSystemSchema } from '../../src/shared/system.js';

describe('WorkspaceSchema', () => {
  it('parses a minimal workspace with a single tabs node', () => {
    const ws = WorkspaceSchema.parse({
      schemaVersion: WORKSPACE_SCHEMA_VERSION,
      id: '11111111-1111-4111-8111-111111111111',
      name: 'Scratch',
      color: null,
      createdAt: new Date().toISOString(),
      layout: {
        kind: 'tabs',
        id: '22222222-2222-4222-8222-222222222222',
        tabs: [],
        activeTabId: null,
      },
    });
    expect(ws.name).toBe('Scratch');
    expect(ws.layout.kind).toBe('tabs');
  });

  it('rejects mismatched schema versions', () => {
    expect(() =>
      WorkspaceSchema.parse({
        schemaVersion: 999,
        id: '11111111-1111-4111-8111-111111111111',
        name: 'x',
        color: null,
        createdAt: new Date().toISOString(),
        layout: {
          kind: 'tabs',
          id: '22222222-2222-4222-8222-222222222222',
          tabs: [],
          activeTabId: null,
        },
      }),
    ).toThrow();
  });

  it('parses recursively nested splits', () => {
    const id = (n: number) => `${'0'.repeat(7)}${n}-0000-4000-8000-000000000000`;
    const ws = WorkspaceSchema.parse({
      schemaVersion: WORKSPACE_SCHEMA_VERSION,
      id: id(1),
      name: 'Nested',
      color: null,
      createdAt: new Date().toISOString(),
      layout: {
        kind: 'split',
        id: id(2),
        direction: 'horizontal',
        ratio: 0.6,
        a: { kind: 'tabs', id: id(3), tabs: [], activeTabId: null },
        b: {
          kind: 'split',
          id: id(4),
          direction: 'vertical',
          ratio: 0.5,
          a: { kind: 'tabs', id: id(5), tabs: [], activeTabId: null },
          b: { kind: 'tabs', id: id(6), tabs: [], activeTabId: null },
        },
      },
    });
    expect(ws.layout.kind).toBe('split');
  });
});

describe('SavedSystemSchema', () => {
  it('accepts a system using ssh agent auth', () => {
    const sys = SavedSystemSchema.parse({
      id: '11111111-1111-4111-8111-111111111111',
      displayName: 'db-1',
      hostname: '10.0.1.5',
      port: 22,
      username: 'ops',
      auth: { kind: 'agent' },
      jumpHostId: null,
      tags: ['prod'],
      createdAt: new Date().toISOString(),
    });
    expect(sys.auth.kind).toBe('agent');
  });

  it('rejects an out-of-range port', () => {
    expect(() =>
      SavedSystemSchema.parse({
        id: '11111111-1111-4111-8111-111111111111',
        displayName: 'x',
        hostname: 'h',
        port: 70_000,
        username: 'u',
        auth: { kind: 'agent' },
        jumpHostId: null,
        tags: [],
        createdAt: new Date().toISOString(),
      }),
    ).toThrow();
  });
});

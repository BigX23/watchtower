import { describe, expect, it } from 'vitest';
import { parseSshConfig } from '../../src/main/ssh/sshConfig.js';

describe('parseSshConfig', () => {
  it('parses a basic single-host entry', () => {
    const text = `
Host db-1
  HostName 10.0.1.5
  Port 2222
  User ops
  IdentityFile ~/.ssh/db_key
`;
    const entries = parseSshConfig(text);
    expect(entries).toHaveLength(1);
    expect(entries[0]).toMatchObject({
      alias: 'db-1',
      hostname: '10.0.1.5',
      port: 2222,
      username: 'ops',
      isWildcard: false,
    });
    expect(entries[0].identityFile).toMatch(/db_key$/);
  });

  it('handles multiple Host blocks', () => {
    const text = `
Host web-1
  HostName web-1.example.com
  User admin

Host web-2
  HostName web-2.example.com
  User admin
`;
    const entries = parseSshConfig(text);
    expect(entries.map((e) => e.alias)).toEqual(['web-1', 'web-2']);
  });

  it('marks wildcard hosts so the importer can skip them', () => {
    const text = `
Host *
  ServerAliveInterval 30

Host *.example.com
  User ops

Host bastion
  HostName bastion.example.com
`;
    const entries = parseSshConfig(text);
    expect(entries.map((e) => ({ alias: e.alias, isWildcard: e.isWildcard }))).toEqual([
      { alias: '*', isWildcard: true },
      { alias: '*.example.com', isWildcard: true },
      { alias: 'bastion', isWildcard: false },
    ]);
  });

  it('parses ProxyJump as a string for later resolution', () => {
    const text = `
Host bastion
  HostName bastion.example.com

Host inner
  HostName 10.0.0.5
  ProxyJump bastion
`;
    const entries = parseSshConfig(text);
    const inner = entries.find((e) => e.alias === 'inner');
    expect(inner?.proxyJump).toBe('bastion');
  });

  it('strips comments and tolerates blank lines / mixed indentation', () => {
    const text = `
# global comment
Host commented
\tHostName host.example.com  # inline comment
\tPort  2222
`;
    const entries = parseSshConfig(text);
    expect(entries).toHaveLength(1);
    expect(entries[0].hostname).toBe('host.example.com');
    expect(entries[0].port).toBe(2222);
  });

  it('supports both "Key value" and "Key=value" forms', () => {
    const text = `
Host eqstyle
HostName=10.0.0.1
User=root
Port=2200
`;
    const entries = parseSshConfig(text);
    expect(entries[0]).toMatchObject({
      alias: 'eqstyle',
      hostname: '10.0.0.1',
      username: 'root',
      port: 2200,
    });
  });

  it('expands one Host line declaring multiple aliases into separate entries', () => {
    const text = `
Host alpha beta gamma
  HostName 10.0.0.1
  User ops
`;
    const entries = parseSshConfig(text);
    expect(entries.map((e) => e.alias)).toEqual(['alpha', 'beta', 'gamma']);
    // Per the parser contract, body directives apply to the last alias only.
    expect(entries.find((e) => e.alias === 'gamma')?.hostname).toBe('10.0.0.1');
    expect(entries.find((e) => e.alias === 'alpha')?.hostname).toBeNull();
  });

  it('rejects out-of-range ports silently rather than crashing', () => {
    const text = `
Host bad-port
  HostName 10.0.0.1
  Port 70000
`;
    const entries = parseSshConfig(text);
    expect(entries[0].port).toBeNull();
  });

  it('returns an empty array for empty input', () => {
    expect(parseSshConfig('')).toEqual([]);
    expect(parseSshConfig('\n\n# only a comment\n')).toEqual([]);
  });
});

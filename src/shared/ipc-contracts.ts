import { z } from 'zod';
import { SavedSystemSchema, SshAuthSchema } from './system.js';

export const IpcChannel = {
  // App
  AppInfo: 'app:info',

  // Systems CRUD
  SystemsList: 'systems:list',
  SystemsCreate: 'systems:create',
  SystemsUpdate: 'systems:update',
  SystemsDelete: 'systems:delete',

  // Connection lifecycle
  SystemsTestConnection: 'systems:testConnection',

  // Terminal sessions (request/response)
  TerminalOpen: 'terminal:open',
  TerminalOpenLocal: 'terminal:openLocal',
  TerminalOpenExternal: 'terminal:openExternal',
  TerminalOpenExternalLocal: 'terminal:openExternalLocal',
  TerminalWrite: 'terminal:write',
  TerminalResize: 'terminal:resize',
  TerminalClose: 'terminal:close',

  // Terminal events (main → renderer, broadcast on a single 'terminal:event' channel
  // with a discriminated `kind` so the preload only needs one subscription).
  TerminalEvent: 'terminal:event',

  // SSH config import
  SshConfigCandidates: 'sshConfig:candidates',
  SshConfigImport: 'sshConfig:import',
} as const;

// --- Systems ---

export const ListSystemsResultSchema = z.array(SavedSystemSchema);
export type ListSystemsResult = z.infer<typeof ListSystemsResultSchema>;

export const CreateSystemInputSchema = z.object({
  displayName: z.string().min(1),
  hostname: z.string().min(1),
  port: z.number().int().min(1).max(65535).default(22),
  username: z.string().min(1),
  auth: SshAuthSchema,
  // For password auth, provide the password here; it's written to libsecret and
  // never persisted in the row. For agent/keyfile, omit.
  password: z.string().optional(),
  jumpHostId: z.string().uuid().nullable().default(null),
  tags: z.array(z.string()).default([]),
});
export type CreateSystemInput = z.infer<typeof CreateSystemInputSchema>;

export const UpdateSystemInputSchema = CreateSystemInputSchema.extend({
  id: z.string().uuid(),
});
export type UpdateSystemInput = z.infer<typeof UpdateSystemInputSchema>;

export const TestConnectionResultSchema = z.union([
  z.object({ ok: z.literal(true), banner: z.string().nullable() }),
  z.object({ ok: z.literal(false), error: z.string() }),
]);
export type TestConnectionResult = z.infer<typeof TestConnectionResultSchema>;

// --- Terminal sessions ---

export const OpenTerminalInputSchema = z.object({
  systemId: z.string().uuid(),
  cols: z.number().int().min(1).max(1000).default(80),
  rows: z.number().int().min(1).max(1000).default(24),
});
export type OpenTerminalInput = z.infer<typeof OpenTerminalInputSchema>;

export const OpenLocalTerminalInputSchema = z.object({
  cols: z.number().int().min(1).max(1000).default(80),
  rows: z.number().int().min(1).max(1000).default(24),
  shell: z.string().optional(),
  cwd: z.string().optional(),
});
export type OpenLocalTerminalInput = z.infer<typeof OpenLocalTerminalInputSchema>;

export const OpenTerminalResultSchema = z.union([
  z.object({ ok: z.literal(true), sessionId: z.string().uuid() }),
  z.object({ ok: z.literal(false), error: z.string() }),
]);
export type OpenTerminalResult = z.infer<typeof OpenTerminalResultSchema>;

export const TerminalWriteInputSchema = z.object({
  sessionId: z.string().uuid(),
  data: z.string(),
});
export type TerminalWriteInput = z.infer<typeof TerminalWriteInputSchema>;

export const TerminalResizeInputSchema = z.object({
  sessionId: z.string().uuid(),
  cols: z.number().int().min(1).max(1000),
  rows: z.number().int().min(1).max(1000),
});
export type TerminalResizeInput = z.infer<typeof TerminalResizeInputSchema>;

// Discriminated event from main → renderer.
export const TerminalEventSchema = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('data'), sessionId: z.string().uuid(), chunk: z.string() }),
  z.object({
    kind: z.literal('exit'),
    sessionId: z.string().uuid(),
    code: z.number().nullable(),
    signal: z.string().nullable(),
  }),
  z.object({ kind: z.literal('error'), sessionId: z.string().uuid(), message: z.string() }),
  z.object({
    kind: z.literal('connection-state'),
    sessionId: z.string().uuid(),
    state: z.enum(['connecting', 'connected', 'reconnecting', 'closed']),
  }),
]);
export type TerminalEvent = z.infer<typeof TerminalEventSchema>;

// --- SSH config import ---

export const SshConfigCandidateSchema = z.object({
  // The Host alias from ~/.ssh/config (e.g., "prod-db", "*.example.com").
  alias: z.string(),
  hostname: z.string().nullable(),
  port: z.number().int().min(1).max(65535).nullable(),
  username: z.string().nullable(),
  identityFile: z.string().nullable(),
  proxyJump: z.string().nullable(),
  // True if the alias contains wildcards (Host * or *.foo) — those can't be
  // sensibly imported as concrete saved systems and should be filtered out
  // by the renderer (or marked as ignored).
  isWildcard: z.boolean(),
});
export type SshConfigCandidate = z.infer<typeof SshConfigCandidateSchema>;

export const SshConfigCandidatesResultSchema = z.object({
  candidates: z.array(SshConfigCandidateSchema),
  configPath: z.string(),
  exists: z.boolean(),
});
export type SshConfigCandidatesResult = z.infer<typeof SshConfigCandidatesResultSchema>;

export const SshConfigImportInputSchema = z.object({
  aliases: z.array(z.string()).min(1),
});
export type SshConfigImportInput = z.infer<typeof SshConfigImportInputSchema>;

export const SshConfigImportResultSchema = z.object({
  imported: z.number().int(),
  skipped: z.array(z.object({ alias: z.string(), reason: z.string() })),
});
export type SshConfigImportResult = z.infer<typeof SshConfigImportResultSchema>;

// --- App info (M1) ---

export const AppInfoSchema = z.object({
  version: z.string(),
  electron: z.string(),
  node: z.string(),
  platform: z.string(),
  configDir: z.string(),
  shelfDir: z.string(),
  dbPath: z.string(),
  // True if libsecret/Keychain is available; renderer uses this to decide
  // whether to allow password auth or to warn the user up front.
  credentialsAvailable: z.boolean(),
});
export type AppInfo = z.infer<typeof AppInfoSchema>;

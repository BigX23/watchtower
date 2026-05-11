import { app, ipcMain, type WebContents } from 'electron';
import {
  IpcChannel,
  CreateSystemInputSchema,
  UpdateSystemInputSchema,
  OpenTerminalInputSchema,
  OpenLocalTerminalInputSchema,
  TerminalWriteInputSchema,
  TerminalResizeInputSchema,
  SshConfigImportInputSchema,
  type AppInfo,
  type ListSystemsResult,
  type TestConnectionResult,
  type OpenTerminalResult,
  type SshConfigCandidatesResult,
  type SshConfigImportResult,
} from '@shared/ipc-contracts.js';
import * as Systems from '../systems/SystemsService.js';
import * as Sessions from '../ssh/TerminalSessionRegistry.js';
import * as Pool from '../ssh/ConnectionPool.js';
import * as SshConfigImport from '../ssh/sshConfigImport.js';
import * as External from '../external/ExternalTerminal.js';
import { configDir, dbPath, shelfDir } from '../persistence/paths.js';

export function registerIpcHandlers(webContents: WebContents): void {
  Sessions.bindEventDispatcher(webContents);

  ipcMain.handle(IpcChannel.AppInfo, (): AppInfo => {
    // We previously probed the secret store here. That triggered a macOS
    // Keychain permission dialog on first launch which blocks Playwright tests
    // and surprises the user before they've ever asked to save a password.
    // Assume available; the first real setPassword call will reveal a real
    // failure with a clear inline error.
    return {
      version: app.getVersion(),
      electron: process.versions.electron,
      node: process.versions.node,
      platform: process.platform,
      configDir: configDir(),
      shelfDir: shelfDir(),
      dbPath: dbPath(),
      credentialsAvailable: true,
    };
  });

  // Systems CRUD ---------------------------------------------------------

  ipcMain.handle(IpcChannel.SystemsList, (): ListSystemsResult => Systems.listSystems());

  ipcMain.handle(IpcChannel.SystemsCreate, async (_e, raw: unknown) => {
    const input = CreateSystemInputSchema.parse(raw);
    return Systems.createSystem(input);
  });

  ipcMain.handle(IpcChannel.SystemsUpdate, async (_e, raw: unknown) => {
    const input = UpdateSystemInputSchema.parse(raw);
    return Systems.updateSystem(input);
  });

  ipcMain.handle(IpcChannel.SystemsDelete, async (_e, id: string): Promise<{ ok: true }> => {
    await Systems.deleteSystem(id);
    return { ok: true };
  });

  ipcMain.handle(
    IpcChannel.SystemsTestConnection,
    async (_e, raw: unknown): Promise<TestConnectionResult> => {
      const input = CreateSystemInputSchema.parse(raw);
      return Pool.testConnection({
        hostname: input.hostname,
        port: input.port,
        username: input.username,
        authKind: input.auth.kind,
        keyfilePath: input.auth.kind === 'keyfile' ? input.auth.path : undefined,
        password: input.password,
      });
    },
  );

  // Terminal sessions ----------------------------------------------------

  ipcMain.handle(
    IpcChannel.TerminalOpen,
    async (_e, raw: unknown): Promise<OpenTerminalResult> => {
      const input = OpenTerminalInputSchema.parse(raw);
      return Sessions.open(input);
    },
  );

  ipcMain.handle(
    IpcChannel.TerminalOpenLocal,
    async (_e, raw: unknown): Promise<OpenTerminalResult> => {
      const input = OpenLocalTerminalInputSchema.parse(raw);
      return Sessions.openLocal(input);
    },
  );

  ipcMain.handle(IpcChannel.TerminalWrite, (_e, raw: unknown) => {
    const input = TerminalWriteInputSchema.parse(raw);
    Sessions.write(input.sessionId, input.data);
    return { ok: true };
  });

  ipcMain.handle(IpcChannel.TerminalResize, (_e, raw: unknown) => {
    const input = TerminalResizeInputSchema.parse(raw);
    Sessions.resize(input.sessionId, input.cols, input.rows);
    return { ok: true };
  });

  ipcMain.handle(IpcChannel.TerminalClose, (_e, sessionId: string) => {
    Sessions.close(sessionId);
    return { ok: true };
  });

  ipcMain.handle(IpcChannel.TerminalOpenExternal, (_e, systemId: string) => {
    return External.openSystemInExternalTerminal(systemId);
  });

  ipcMain.handle(IpcChannel.TerminalOpenExternalLocal, () => {
    return External.openLocalInExternalTerminal();
  });

  // SSH config import ----------------------------------------------------

  ipcMain.handle(
    IpcChannel.SshConfigCandidates,
    (): SshConfigCandidatesResult => SshConfigImport.listCandidates(),
  );

  ipcMain.handle(
    IpcChannel.SshConfigImport,
    async (_e, raw: unknown): Promise<SshConfigImportResult> => {
      const input = SshConfigImportInputSchema.parse(raw);
      return SshConfigImport.importSelected(input);
    },
  );
}

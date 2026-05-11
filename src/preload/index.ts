import { contextBridge, ipcRenderer } from 'electron';
import {
  IpcChannel,
  type AppInfo,
  type ListSystemsResult,
  type CreateSystemInput,
  type UpdateSystemInput,
  type TestConnectionResult,
  type OpenTerminalInput,
  type OpenLocalTerminalInput,
  type OpenTerminalResult,
  type TerminalWriteInput,
  type TerminalResizeInput,
  type TerminalEvent,
  type SshConfigCandidatesResult,
  type SshConfigImportInput,
  type SshConfigImportResult,
} from '@shared/ipc-contracts.js';
import type { SavedSystem } from '@shared/system.js';

const opsdeck = {
  appInfo: (): Promise<AppInfo> => ipcRenderer.invoke(IpcChannel.AppInfo),

  systems: {
    list: (): Promise<ListSystemsResult> => ipcRenderer.invoke(IpcChannel.SystemsList),
    create: (input: CreateSystemInput): Promise<SavedSystem> =>
      ipcRenderer.invoke(IpcChannel.SystemsCreate, input),
    update: (input: UpdateSystemInput): Promise<SavedSystem> =>
      ipcRenderer.invoke(IpcChannel.SystemsUpdate, input),
    delete: (id: string): Promise<{ ok: true }> =>
      ipcRenderer.invoke(IpcChannel.SystemsDelete, id),
    testConnection: (input: CreateSystemInput): Promise<TestConnectionResult> =>
      ipcRenderer.invoke(IpcChannel.SystemsTestConnection, input),
  },

  terminal: {
    open: (input: OpenTerminalInput): Promise<OpenTerminalResult> =>
      ipcRenderer.invoke(IpcChannel.TerminalOpen, input),
    openLocal: (input: OpenLocalTerminalInput): Promise<OpenTerminalResult> =>
      ipcRenderer.invoke(IpcChannel.TerminalOpenLocal, input),
    write: (input: TerminalWriteInput): Promise<{ ok: true }> =>
      ipcRenderer.invoke(IpcChannel.TerminalWrite, input),
    resize: (input: TerminalResizeInput): Promise<{ ok: true }> =>
      ipcRenderer.invoke(IpcChannel.TerminalResize, input),
    close: (sessionId: string): Promise<{ ok: true }> =>
      ipcRenderer.invoke(IpcChannel.TerminalClose, sessionId),
    openExternal: (systemId: string): Promise<{ ok: true } | { ok: false; error: string }> =>
      ipcRenderer.invoke(IpcChannel.TerminalOpenExternal, systemId),
    openExternalLocal: (): Promise<{ ok: true } | { ok: false; error: string }> =>
      ipcRenderer.invoke(IpcChannel.TerminalOpenExternalLocal),
    onEvent: (handler: (event: TerminalEvent) => void): (() => void) => {
      const wrapped = (_e: Electron.IpcRendererEvent, event: TerminalEvent): void => handler(event);
      ipcRenderer.on(IpcChannel.TerminalEvent, wrapped);
      return () => ipcRenderer.removeListener(IpcChannel.TerminalEvent, wrapped);
    },
  },

  sshConfig: {
    candidates: (): Promise<SshConfigCandidatesResult> =>
      ipcRenderer.invoke(IpcChannel.SshConfigCandidates),
    import: (input: SshConfigImportInput): Promise<SshConfigImportResult> =>
      ipcRenderer.invoke(IpcChannel.SshConfigImport, input),
  },
};

contextBridge.exposeInMainWorld('opsdeck', opsdeck);

export type OpsDeckApi = typeof opsdeck;

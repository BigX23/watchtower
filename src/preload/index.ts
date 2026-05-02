import { contextBridge, ipcRenderer } from 'electron';
import { IpcChannel, type AppInfo, type ListSystemsResult } from '@shared/ipc-contracts.js';

const opsdeck = {
  listSystems: (): Promise<ListSystemsResult> => ipcRenderer.invoke(IpcChannel.ListSystems),
  appInfo: (): Promise<AppInfo> => ipcRenderer.invoke(IpcChannel.AppInfo),
};

contextBridge.exposeInMainWorld('opsdeck', opsdeck);

export type OpsDeckApi = typeof opsdeck;

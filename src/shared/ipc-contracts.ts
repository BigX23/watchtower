import { z } from 'zod';
import { SavedSystemSchema } from './system.js';

export const IpcChannel = {
  ListSystems: 'systems:list',
  AppInfo: 'app:info',
} as const;

export const ListSystemsResultSchema = z.array(SavedSystemSchema);
export type ListSystemsResult = z.infer<typeof ListSystemsResultSchema>;

export const AppInfoSchema = z.object({
  version: z.string(),
  electron: z.string(),
  node: z.string(),
  platform: z.string(),
  configDir: z.string(),
  shelfDir: z.string(),
  dbPath: z.string(),
});
export type AppInfo = z.infer<typeof AppInfoSchema>;

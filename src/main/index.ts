import { app, BrowserWindow, shell } from 'electron';
import { mkdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { openDatabase, closeDatabase } from './persistence/db.js';
import { configDir, dbPath, shelfDir, workspacesDir } from './persistence/paths.js';
import { registerIpcHandlers } from './ipc/handlers.js';
import { closeAll as closeAllSessions } from './ssh/TerminalSessionRegistry.js';
import { closeAll as closeAllConnections } from './ssh/ConnectionPool.js';

const __dirname = dirname(fileURLToPath(import.meta.url));

let mainWindow: BrowserWindow | null = null;

function createMainWindow(): void {
  mainWindow = new BrowserWindow({
    width: 1400,
    height: 900,
    minWidth: 1024,
    minHeight: 640,
    show: false,
    autoHideMenuBar: true,
    backgroundColor: '#0b0d10',
    title: 'Ops Deck',
    webPreferences: {
      preload: join(__dirname, '../preload/index.mjs'),
      sandbox: false,
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  mainWindow.on('ready-to-show', () => {
    mainWindow?.show();
  });

  mainWindow.webContents.setWindowOpenHandler((details) => {
    void shell.openExternal(details.url);
    return { action: 'deny' };
  });

  registerIpcHandlers(mainWindow.webContents);

  const rendererUrl = process.env['ELECTRON_RENDERER_URL'];
  if (rendererUrl) {
    void mainWindow.loadURL(rendererUrl);
  } else {
    void mainWindow.loadFile(join(__dirname, '../renderer/index.html'));
  }
}

function bootstrapDirectories(): void {
  mkdirSync(configDir(), { recursive: true });
  mkdirSync(workspacesDir(), { recursive: true });
  mkdirSync(shelfDir(), { recursive: true });
}

app.whenReady().then(() => {
  bootstrapDirectories();
  openDatabase(dbPath());
  createMainWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createMainWindow();
  });
});

app.on('window-all-closed', () => {
  closeAllSessions();
  closeAllConnections();
  closeDatabase();
  if (process.platform !== 'darwin') app.quit();
});

app.on('before-quit', () => {
  closeAllSessions();
  closeAllConnections();
  closeDatabase();
});

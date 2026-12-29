import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const page = new URL('./configuration.html', import.meta.url);
const preload = fileURLToPath(new URL('./preload.cjs', import.meta.url));
const statusChannel = 'layouts:storage-status';

export async function start({ app, BrowserWindow, Menu, ipcMain, dialog }, Store) {
  if (!app.requestSingleInstanceLock()) {
    app.quit();
    return;
  }

  // Closing the configuration window leaves the local controller available.
  app.on('window-all-closed', () => {});
  await app.whenReady();
  let store;
  try {
    store = new Store(join(app.getPath('userData'), 'layouts.sqlite'));
  } catch (error) {
    dialog.showErrorBox('Layouts could not open local storage',
      'Check folder access and database compatibility. ' + error.message);
    app.quit();
    return;
  }

  let editor = null;
  function openConfiguration() {
    if (editor) {
      if (editor.isMinimized()) editor.restore();
      editor.focus();
      return;
    }
    const window = new BrowserWindow({
      title: 'Layouts', width: 460, height: 278, resizable: false, show: false,
      webPreferences: { preload, sandbox: true, contextIsolation: true, nodeIntegration: false },
    });
    editor = window;
    window.once('closed', () => { editor = null; });
    window.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
    window.webContents.on('will-navigate', event => event.preventDefault());
    window.loadURL(page.href).then(() => {
      if (editor === window) window.show();
    }).catch(() => {
      if (editor !== window) return;
      window.destroy();
      dialog.showErrorBox('Layouts', 'Could not open configuration. Try opening it again.');
    });
  }

  // The isolated preload can request one bit of information, never paths or rows.
  ipcMain.handle(statusChannel, (event, ...args) => {
    if (!editor || event.sender !== editor.webContents || !event.senderFrame ||
        event.senderFrame !== editor.webContents.mainFrame || event.senderFrame.url !== page.href ||
        args.length !== 0) {
      throw new Error('Invalid storage status request');
    }
    return store.available();
  });

  const open = { id: 'configure', label: 'Open Configuration…', click: openConfiguration };
  Menu.setApplicationMenu(Menu.buildFromTemplate([{
    label: 'Layouts', submenu: [{ ...open, accelerator: 'CommandOrControl+,' },
      { type: 'separator' }, { role: 'quit' }],
  }]));
  app.dock.setMenu(Menu.buildFromTemplate([open]));
  app.on('activate', openConfiguration);
  app.once('will-quit', () => {
    ipcMain.removeHandler(statusChannel);
    store.close();
  });
}

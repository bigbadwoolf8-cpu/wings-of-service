const { app, BrowserWindow, ipcMain } = require('electron');
const path = require('path');
const fs = require('fs');
const zlib = require('zlib');

let win;
const saveDir = () => { const d = path.join(app.getPath('userData'), 'saves'); fs.mkdirSync(d, { recursive: true }); return d; };
const keyPath = key => path.join(saveDir(), String(key).replace(/[^a-z0-9_-]/gi, '') + '.json');

ipcMain.handle('wos-save', (e, key, text) => { const p = keyPath(key); fs.writeFileSync(p + '.tmp', text, 'utf8'); fs.renameSync(p + '.tmp', p); return true; });
ipcMain.handle('wos-load', (e, key) => { const p = keyPath(key); return fs.existsSync(p) ? fs.readFileSync(p, 'utf8') : null; });
ipcMain.handle('wos-remove', (e, key) => { const p = keyPath(key); if (fs.existsSync(p)) fs.unlinkSync(p); return true; });
ipcMain.handle('wos-asset', (e, name) => { const p = path.join(__dirname, 'data', String(name).replace(/[^a-z0-9_.-]/gi, '')); const b = fs.readFileSync(p); return /\.gz$/.test(p) ? zlib.gunzipSync(b) : b; });
ipcMain.handle('wos-model', (e, name) => { const p = path.join(__dirname, 'models', String(name).replace(/[^a-z0-9_.-]/gi, '')); return fs.existsSync(p) ? fs.readFileSync(p) : null; });
ipcMain.handle('wos-sound', (e, name) => { const p = path.join(__dirname, 'sounds', String(name).replace(/[^a-z0-9_.-]/gi, '')); return fs.existsSync(p) ? fs.readFileSync(p) : null; });
ipcMain.handle('wos-quit', () => app.quit());
ipcMain.handle('wos-fullscreen', () => { if (win) win.setFullScreen(!win.isFullScreen()); });

function createWindow() {
  win = new BrowserWindow({
    width: 1600, height: 900, minWidth: 1024, minHeight: 640,
    backgroundColor: '#0b1220', title: 'Wings of Service', autoHideMenuBar: true,
    icon: path.join(__dirname, 'icon.png'),
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, nodeIntegration: false, backgroundThrottling: false }
  });
  win.setMenuBarVisibility(false);
  win.maximize();
  win.loadFile(path.join(__dirname, 'index.html'));
  win.webContents.on('before-input-event', (e, input) => {
    if (input.type === 'keyDown' && input.key === 'F11') { win.setFullScreen(!win.isFullScreen()); e.preventDefault(); }
  });
}
app.whenReady().then(createWindow);
app.on('window-all-closed', () => app.quit());

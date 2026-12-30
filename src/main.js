const { app, BrowserWindow, ipcMain, net: enet, shell } = require('electron');
const dgram = require('dgram');
const netm = require('net');
const os = require('os');
const { spawn } = require('child_process');
const path = require('path');
const fs = require('fs');
const zlib = require('zlib');

let win;
app.commandLine.appendSwitch('enable-features', 'WebXR,OpenXR');
const saveDir = () => { const d = path.join(app.getPath('userData'), 'saves'); fs.mkdirSync(d, { recursive: true }); return d; };
const keyPath = key => path.join(saveDir(), String(key).replace(/[^a-z0-9_-]/gi, '') + '.json');

ipcMain.handle('wos-save', (e, key, text) => { const p = keyPath(key); fs.writeFileSync(p + '.tmp', text, 'utf8'); fs.renameSync(p + '.tmp', p); return true; });
ipcMain.handle('wos-load', (e, key) => { const p = keyPath(key); return fs.existsSync(p) ? fs.readFileSync(p, 'utf8') : null; });
ipcMain.handle('wos-remove', (e, key) => { const p = keyPath(key); if (fs.existsSync(p)) fs.unlinkSync(p); return true; });
ipcMain.handle('wos-asset', (e, name) => { const p = path.join(__dirname, 'data', String(name).replace(/[^a-z0-9_.-]/gi, '')); const b = fs.readFileSync(p); return /\.gz$/.test(p) ? zlib.gunzipSync(b) : b; });
ipcMain.handle('wos-model', (e, name) => { const p = path.join(__dirname, 'models', String(name).replace(/[^a-z0-9_.-]/gi, '')); return fs.existsSync(p) ? fs.readFileSync(p) : null; });
ipcMain.handle('wos-sound', (e, name) => { const p = path.join(__dirname, 'sounds', String(name).replace(/[^a-z0-9_.-]/gi, '')); return fs.existsSync(p) ? fs.readFileSync(p) : null; });
ipcMain.handle('wos-quit', () => app.quit());
ipcMain.handle('wos-shot', (e, dataUrl) => {
  const dir = path.join(app.getPath('pictures'), 'Wings of Service'); fs.mkdirSync(dir, { recursive: true });
  const d = new Date(), pad = n => String(n).padStart(2, '0');
  const p = path.join(dir, 'WOS-' + d.getFullYear() + pad(d.getMonth() + 1) + pad(d.getDate()) + '-' + pad(d.getHours()) + pad(d.getMinutes()) + pad(d.getSeconds()) + '.png');
  fs.writeFileSync(p, Buffer.from(String(dataUrl).split(',')[1] || '', 'base64')); return p;
});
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
app.whenReady().then(() => { createWindow(); steamInit(); });

// ---------------- head tracking: opentrack "UDP over network" output (6 doubles, x y z yaw pitch roll) ----------------
let headSock = null;
ipcMain.handle('wos-head', (e, on, port) => {
  if (headSock) { try { headSock.close(); } catch (x) { } headSock = null; }
  if (!on) return true;
  headSock = dgram.createSocket({ type: 'udp4', reuseAddr: true });
  headSock.on('message', b => { if (b.length >= 48 && win) win.webContents.send('wos-head', [0, 1, 2, 3, 4, 5].map(i => b.readDoubleLE(i * 8))); });
  headSock.on('error', () => { });
  headSock.bind(port || 4242);
  return true;
});

require('./netmain.js')(ipcMain, () => win);

// ---------------- Steam: achievements and overlay when the game is started through Steam ----------------
let steam = null;
function steamInit() {
  try {
    const idf = path.join(path.dirname(process.execPath), 'steam_appid.txt');
    const appId = fs.existsSync(idf) ? parseInt(fs.readFileSync(idf, 'utf8'), 10) : 0;
    if (!appId) return;
    const sw = require('steamworks.js');
    steam = sw.init(appId); try { sw.electronEnableSteamOverlay(); } catch (x) { }
  } catch (x) { steam = null; }
}
ipcMain.handle('wos-ach', (e, id) => { try { if (steam && steam.achievement) { steam.achievement.activate(id); return true; } } catch (x) { } return false; });
ipcMain.handle('wos-steam', () => !!steam);

// ---------------- updates: the newest GitHub release of the game ----------------
const REPO = 'bigbadwoolf8-cpu/wings-of-service';
const vnum = v => String(v || '').replace(/^v/, '').split('.').map(n => parseInt(n, 10) || 0);
const newer = (a, b) => { const A = vnum(a), B = vnum(b); for (let i = 0; i < 3; i++) { if ((A[i] || 0) > (B[i] || 0)) return true; if ((A[i] || 0) < (B[i] || 0)) return false; } return false; };
function getJSON(url) { return new Promise((res, rej) => { const r = enet.request({ url, headers: { 'User-Agent': 'WingsOfService', Accept: 'application/vnd.github+json' } }); let d = ''; r.on('response', s => { s.on('data', c => { d += c; }); s.on('end', () => { try { res(JSON.parse(d)); } catch (x) { rej(x); } }); }); r.on('error', rej); r.end(); }); }
ipcMain.handle('wos-update-check', async () => {
  try {
    const rel = await getJSON('https://api.github.com/repos/' + REPO + '/releases/latest');
    const v = rel.tag_name, asset = (rel.assets || []).find(a => /setup.*\.exe$/i.test(a.name));
    return { current: app.getVersion(), latest: v, newer: !!(v && newer(v, app.getVersion()) && asset), url: asset && asset.browser_download_url, size: asset && asset.size, notes: (rel.body || '').slice(0, 1200), page: rel.html_url };
  } catch (x) { return { current: app.getVersion(), error: String(x.message || x) }; }
});
ipcMain.handle('wos-update-get', (e, url) => new Promise(res => {
  const dest = path.join(app.getPath('temp'), 'WingsOfService-update.exe');
  const out = fs.createWriteStream(dest); let got = 0, total = 0;
  const r = enet.request({ url, redirect: 'follow', headers: { 'User-Agent': 'WingsOfService' } });
  r.on('response', s => { total = +s.headers['content-length'] || 0; s.on('data', c => { got += c.length; out.write(c); send('wos-update-progress', total ? got / total : 0); }); s.on('end', () => { out.end(() => res(dest)); }); });
  r.on('error', () => res(null)); r.end();
}));
ipcMain.handle('wos-update-run', (e, file) => { try { spawn(file, [], { detached: true, stdio: 'ignore' }).unref(); setTimeout(() => app.quit(), 500); return true; } catch (x) { return false; } });
ipcMain.handle('wos-open', (e, url) => { if (/^https:\/\//.test(url)) shell.openExternal(url); return true; });
ipcMain.handle('wos-savedir', () => saveDir());
ipcMain.handle('wos-version', () => app.getVersion());
app.on('window-all-closed', () => app.quit());

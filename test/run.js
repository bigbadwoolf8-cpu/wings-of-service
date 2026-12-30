const { app, BrowserWindow, ipcMain } = require('electron');
const path = require('path'); const fs = require('fs');
const steps = require(process.env.STEPS || './steps.js');
app.commandLine.appendSwitch('use-gl', 'angle');
app.commandLine.appendSwitch('use-angle', 'swiftshader');
app.commandLine.appendSwitch('enable-unsafe-swiftshader');
const mem = {};
ipcMain.handle('wos-save', (e, k, t) => { mem[k] = t; return true; }); ipcMain.handle('wos-load', (e, k) => mem[k] || null); ipcMain.handle('wos-remove', (e, k) => { delete mem[k]; return true; }); ipcMain.handle('wos-quit', () => {}); ipcMain.handle('wos-model', (e, n) => { const p = path.join(__dirname, '../src/models', n); return fs.existsSync(p) ? fs.readFileSync(p) : null; }); ipcMain.handle('wos-asset', (e, n) => require('zlib').gunzipSync(fs.readFileSync(path.join(__dirname, '../src/data', n)))); ipcMain.handle('wos-fullscreen', () => {}); ipcMain.handle('wos-sound', (e, n) => { const p = path.join(__dirname, '../src/sounds', n); return fs.existsSync(p) ? fs.readFileSync(p) : null; });
let WIN = null; require('../src/netmain.js')(ipcMain, () => WIN);
if (process.env.UD) app.setPath('userData', process.env.UD);
app.whenReady().then(async () => {
  const win = new BrowserWindow({ width: +process.env.WW || 1400, height: +process.env.WH || 820, show: false, webPreferences: { preload: path.join(__dirname, '../src/preload.js'), contextIsolation: true, backgroundThrottling: false } });
  WIN = win;
  win.webContents.on('console-message', (e, level, msg, line, src) => { if (level >= 2 || /error|Error/.test(msg)) console.log('[console]', level, msg, src ? src.split('/').pop() + ':' + line : ''); });
  win.webContents.on('render-process-gone', (e, d) => console.log('RENDER GONE', d));
  await win.loadFile(path.join(__dirname, '../src/index.html'));
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const outDir = path.join(__dirname, 'shots'); fs.mkdirSync(outDir, { recursive: true });
  const ctx = { win, sleep,
    js: async code => { try { return await win.webContents.executeJavaScript(code); } catch (e) { console.log('JS ERR', e.message); return null; } },
    shot: async name => { const img = await win.webContents.capturePage(); fs.writeFileSync(path.join(outDir, name + '.png'), img.toPNG()); console.log('shot', name); } };
  for (let i = 0; i < 400; i++) { if (await ctx.js('!!(window.WOS && WOS.modelsDone)')) break; await sleep(1000); }
  try { await steps(ctx); } catch (e) { console.log('STEP ERR', e); }
  app.quit();
});

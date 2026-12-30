// LAN multiplayer transport for the main process: UDP beacons to find games, TCP (JSON lines) for the game.
const dgram = require('dgram');
const netm = require('net');
const os = require('os');
module.exports = function (ipcMain, getWin) {
// ---------------- LAN multiplayer: UDP beacons to find games, TCP for the game itself ----------------
  const LAN_PORT = 47811, GAME_PORT = 47812;
  let server = null, peers = new Map(), client = null, beacon = null, finder = null, nextId = 1;
  const send = (ch, d) => { const win = getWin(); if (win && !win.isDestroyed()) win.webContents.send(ch, d); };
  function lines(sock, fn) { let buf = ''; sock.setEncoding('utf8'); sock.on('data', d => { buf += d; let i; while ((i = buf.indexOf('\n')) >= 0) { const l = buf.slice(0, i); buf = buf.slice(i + 1); if (l) { try { fn(JSON.parse(l)); } catch (x) { } } } }); }
  function stopNet() {
    if (beacon) { clearInterval(beacon.t); try { beacon.s.close(); } catch (x) { } beacon = null; }
    if (server) { peers.forEach(p => p.destroy()); peers.clear(); try { server.close(); } catch (x) { } server = null; }
    if (client) { try { client.destroy(); } catch (x) { } client = null; }
  }
  function localIPs() { const out = []; Object.values(os.networkInterfaces()).forEach(l => (l || []).forEach(a => { if (a.family === 'IPv4' && !a.internal) out.push(a.address); })); return out; }
  ipcMain.handle('wos-net-host', (e, info) => {
    stopNet();
    server = netm.createServer(sock => {
      const id = nextId++; peers.set(id, sock); sock.setNoDelay(true);
      lines(sock, m => { m.from = id; send('wos-net', m); });
      sock.on('close', () => { peers.delete(id); send('wos-net', { t: 'leave', from: id }); });
      sock.on('error', () => { });
      send('wos-net', { t: 'join', from: id, addr: sock.remoteAddress });
    });
    server.on('error', err => send('wos-net', { t: 'error', msg: String(err.message || err) }));
    server.listen(GAME_PORT);
    const s = dgram.createSocket({ type: 'udp4', reuseAddr: true });
    s.bind(() => { try { s.setBroadcast(true); } catch (x) { } });
    beacon = { s, info, t: setInterval(() => { const b = Buffer.from(JSON.stringify(Object.assign({ wos: 1, port: GAME_PORT, players: peers.size + 1 }, beacon.info))); try { s.send(b, LAN_PORT, '255.255.255.255'); s.send(b, LAN_PORT, '127.0.0.1'); } catch (x) { } }, 1000) };
    return localIPs();
  });
  ipcMain.handle('wos-net-info', (e, info) => { if (beacon) beacon.info = info; return true; });
  ipcMain.handle('wos-net-find', (e, on) => {
    if (finder) { try { finder.close(); } catch (x) { } finder = null; }
    if (!on) return true;
    finder = dgram.createSocket({ type: 'udp4', reuseAddr: true });
    finder.on('message', (b, r) => { try { const m = JSON.parse(b.toString()); if (m.wos) send('wos-net', { t: 'found', addr: r.address, info: m }); } catch (x) { } });
    finder.on('error', () => { });
    finder.bind(LAN_PORT);
    return true;
  });
  ipcMain.handle('wos-net-join', (e, addr) => new Promise(res => {
    stopNet();
    client = netm.connect(GAME_PORT, addr, () => { client.setNoDelay(true); res(true); });
    lines(client, m => send('wos-net', m));
    client.on('close', () => { send('wos-net', { t: 'closed' }); client = null; });
    client.on('error', err => { send('wos-net', { t: 'error', msg: String(err.message || err) }); res(false); });
  }));
  // to: undefined = everyone (host) / the host (client); a number = one peer; 'others' with skip = everyone but one
  ipcMain.on('wos-net-send', (e, m, to, skip) => {
    const l = JSON.stringify(m) + '\n';
    if (client) { client.write(l); return; }
    if (!server) return;
    if (typeof to === 'number') { const p = peers.get(to); if (p) p.write(l); }
    else peers.forEach((p, id) => { if (id !== skip) p.write(l); });
  });
  ipcMain.handle('wos-net-stop', () => { stopNet(); return true; });
  
  
};

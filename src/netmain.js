// LAN multiplayer transport for the main process: UDP beacons to find games, TCP (JSON lines) for the game.
const dgram = require('dgram');
const netm = require('net');
const os = require('os');
const http = require('http');
const { URL } = require('url');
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
    if (relay) { try { relay.destroy(); } catch (x) { } relay = null; }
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
    if (relay) { const o = Object.assign({}, m); if (to !== undefined) o.to_ = to; if (skip !== undefined) o.skip_ = skip; relay.write(JSON.stringify(o) + '\n'); return; }
    if (client) { client.write(l); return; }
    if (!server) return;
    if (typeof to === 'number') { const p = peers.get(to); if (p) p.write(l); }
    else peers.forEach((p, id) => { if (id !== skip) p.write(l); });
  });

  // ---------------- internet play 1: ask the home router to forward the game port (UPnP) ----------------
  let upnp = null;
  function ssdp() {
    return new Promise(res => {
      const s = dgram.createSocket('udp4'); let done = false;
      const fin = v => { if (done) return; done = true; try { s.close(); } catch (x) { } res(v); };
      s.on('message', b => { const m = /LOCATION:\s*(\S+)/i.exec(b.toString()); if (m) fin(m[1]); });
      s.on('error', () => fin(null));
      s.bind(() => {
        const q = 'M-SEARCH * HTTP/1.1\r\nHOST: 239.255.255.250:1900\r\nMAN: "ssdp:discover"\r\nMX: 2\r\nST: urn:schemas-upnp-org:device:InternetGatewayDevice:1\r\n\r\n';
        s.send(Buffer.from(q), 1900, '239.255.255.250');
      });
      setTimeout(() => fin(null), 3000);
    });
  }
  function get(url) { return new Promise((res, rej) => { http.get(url, r => { let d = ''; r.on('data', c => { d += c; }); r.on('end', () => res(d)); }).on('error', rej); }); }
  function soap(ctrl, type, action, args) {
    const body = '<?xml version="1.0"?><s:Envelope xmlns:s="http://schemas.xmlsoap.org/soap/envelope/" s:encodingStyle="http://schemas.xmlsoap.org/soap/encoding/"><s:Body><u:' + action + ' xmlns:u="' + type + '">' + Object.keys(args).map(k => '<' + k + '>' + args[k] + '</' + k + '>').join('') + '</u:' + action + '></s:Body></s:Envelope>';
    const u = new URL(ctrl);
    return new Promise((res, rej) => {
      const r = http.request({ host: u.hostname, port: u.port || 80, path: u.pathname + u.search, method: 'POST', headers: { 'Content-Type': 'text/xml; charset="utf-8"', SOAPAction: '"' + type + '#' + action + '"', 'Content-Length': Buffer.byteLength(body) } }, rr => { let d = ''; rr.on('data', c => { d += c; }); rr.on('end', () => res({ code: rr.statusCode, d })); });
      r.on('error', rej); r.setTimeout(4000, () => r.destroy(new Error('timeout'))); r.end(body);
    });
  }
  async function upnpOpen() {
    const loc = await ssdp(); if (!loc) return { ok: false, why: 'No router answered (UPnP may be off).' };
    const xml = await get(loc);
    const svc = /<serviceType>(urn:schemas-upnp-org:service:WAN(?:IP|PPP)Connection:\d)<\/serviceType>[\s\S]*?<controlURL>([^<]+)<\/controlURL>/.exec(xml);
    if (!svc) return { ok: false, why: 'The router does not offer port forwarding.' };
    const ctrl = new URL(svc[2], loc).toString(), type = svc[1];
    const ip = localIPs()[0];
    const r = await soap(ctrl, type, 'AddPortMapping', { NewRemoteHost: '', NewExternalPort: GAME_PORT, NewProtocol: 'TCP', NewInternalPort: GAME_PORT, NewInternalClient: ip, NewEnabled: 1, NewPortMappingDescription: 'Wings of Service', NewLeaseDuration: 7200 });
    if (r.code !== 200) return { ok: false, why: 'The router refused to forward the port.' };
    const e = await soap(ctrl, type, 'GetExternalIPAddress', {});
    const ext = (/<NewExternalIPAddress>([^<]*)</.exec(e.d) || [])[1];
    upnp = { ctrl, type };
    return { ok: true, ext, port: GAME_PORT };
  }
  ipcMain.handle('wos-net-upnp', async () => { try { return await upnpOpen(); } catch (x) { return { ok: false, why: String(x.message || x) }; } });
  function upnpClose() { if (!upnp) return; const u = upnp; upnp = null; soap(u.ctrl, u.type, 'DeletePortMapping', { NewRemoteHost: '', NewExternalPort: GAME_PORT, NewProtocol: 'TCP' }).catch(() => { }); }

  // ---------------- internet play 2: a relay server both sides connect out to (server/relay.js) ----------------
  // the relay speaks the same lines as a direct game; the host's side adds "to" and gets "from"
  let relay = null;
  ipcMain.handle('wos-net-relay', (e, addr, role, room) => new Promise(res => {
    stopNet();
    const [h, p] = String(addr).split(':');
    const sock = relay = netm.connect(+p || 47813, h, () => { sock.setNoDelay(true); sock.write(JSON.stringify(role === 'host' ? { t: 'r-host', room } : { t: 'r-join', room }) + '\n'); });
    let answered = false;
    lines(sock, m => {
      if (m.t === 'r-ok') { answered = true; res({ ok: true, room: m.room }); return; }
      if (m.t === 'r-err') { answered = true; res({ ok: false, why: m.why }); return; }
      send('wos-net', m);
    });
    sock.on('close', () => { if (relay === sock) relay = null; send('wos-net', { t: 'closed' }); if (!answered) res({ ok: false, why: 'The relay closed the connection.' }); });
    sock.on('error', err => { if (!answered) { answered = true; res({ ok: false, why: String(err.message || err) }); } });
  }));
  ipcMain.handle('wos-net-stop', () => { stopNet(); upnpClose(); return true; });
  
  
};

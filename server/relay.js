// Wings of Service internet relay. Run it on any machine with a public address:
//   node relay.js            (listens on TCP 47813)
//   PORT=5000 node relay.js
// The host opens a room and gets a four-letter code; friends join with the code. The relay only passes
// the game's messages between them, it runs no game logic and keeps nothing on disk.
'use strict';
const net = require('net');
const PORT = +process.env.PORT || 47813;
const rooms = new Map();
const code = () => { const A = 'ABCDEFGHJKLMNPQRSTUVWXYZ'; let c; do { c = Array.from({ length: 4 }, () => A[Math.floor(Math.random() * A.length)]).join(''); } while (rooms.has(c)); return c; };
const line = (s, o) => { try { s.write(JSON.stringify(o) + '\n'); } catch (e) { /* gone */ } };
net.createServer(sock => {
  sock.setNoDelay(true); sock.setEncoding('utf8');
  let buf = '', room = null, id = null;
  sock.on('data', d => {
    buf += d; if (buf.length > 4e6) { sock.destroy(); return; }
    let i;
    while ((i = buf.indexOf('\n')) >= 0) {
      const l = buf.slice(0, i); buf = buf.slice(i + 1); if (!l) continue;
      let m; try { m = JSON.parse(l); } catch (e) { continue; }
      if (!room) {
        if (m.t === 'r-host') { const c = (m.room && !rooms.has(m.room) ? String(m.room).toUpperCase().slice(0, 8) : code()); room = { code: c, host: sock, members: new Map(), next: 1 }; rooms.set(c, room); id = 0; line(sock, { t: 'r-ok', room: c }); console.log('room', c, 'opened'); }
        else if (m.t === 'r-join') { const r = rooms.get(String(m.room || '').toUpperCase()); if (!r) { line(sock, { t: 'r-err', why: 'No game with that code.' }); continue; } room = r; id = r.next++; r.members.set(id, sock); line(sock, { t: 'r-ok', room: r.code }); line(r.host, { t: 'join', from: id }); }
        continue;
      }
      if (id === 0) { const to = m.to_, skip = m.skip_; delete m.to_; delete m.skip_; if (typeof to === 'number') { const s = room.members.get(to); if (s) line(s, m); } else room.members.forEach((s, k) => { if (k !== skip) line(s, m); }); }
      else { m.from = id; line(room.host, m); }
    }
  });
  const bye = () => {
    if (!room) return;
    if (id === 0) { room.members.forEach(s => s.destroy()); rooms.delete(room.code); console.log('room', room.code, 'closed'); }
    else { room.members.delete(id); line(room.host, { t: 'leave', from: id }); }
    room = null;
  };
  sock.on('close', bye); sock.on('error', () => { });
}).listen(PORT, () => console.log('Wings of Service relay on TCP ' + PORT));

// LAN multiplayer. One player hosts; the others find the game on the local network (or type the host's
// address) and join. Two modes:
//  - Co-op: the host runs the mission (enemy aircraft, targets, objectives). Joined players fly as the
//    host's wingmen; they see the host's enemies and targets, and their hits are sent to the host, who
//    applies them. The mission ends for everyone when it ends on the host.
//  - Dogfight: everyone against everyone, one life per round; the last pilot flying wins the round.
// Every player flies their own aircraft on their own machine and sends its position 10 times a second.
'use strict';
(function () {
  const W = window.WOS;
  const T = THREE;
  const api = () => window.wosAPI || {};
  const esc = s => String(s === undefined || s === null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const r3 = v => Math.round(v * 10) / 10;
  const q4 = q => [+q.x.toFixed(4), +q.y.toFixed(4), +q.z.toFixed(4), +q.w.toFixed(4)];
  const COOP = [['cap', 'Combat air patrol'], ['strike', 'Strike'], ['interdict', 'Convoy interdiction'], ['antiship', 'Maritime strike']];

  const N = W.Net = {
    role: null, id: 0, me: null, players: {}, found: {}, mode: 'coop', kind: 'cap', inFlight: false,
    puppets: new Map(), remoteT: new Map(), stT: 0, wT: 0, nid: 1, missiles: new Map(),
    send(m, to, skip) { if (api().netSend) api().netSend(m, to, skip); },
    // ---------------- lobby ----------------
    lobby(ui) {
      this.ui = ui;
      const S = ui.app.settings;
      const st = ui.app.state;
      this.me = this.me || { name: (st && st.callsign) || (S.mpName) || 'Pilot', ac: S.mpAc || 'F16', nation: S.mpNation || 'US' };
      if (!this._listen && api().onNet) { this._listen = true; api().onNet(m => this.onMsg(m)); }
      if (api().netFind) api().netFind(true);
      this.found = {};
      ui.bg = 'brief';
      const acOpt = ui.acOptions(this.me.ac);
      ui.show(`
        <div class="topbar"><h2>Multiplayer <span class="muted small">· local network</span></h2><div class="row"><button class="btn ghost sm" id="mp-back">Back</button></div></div>
        <div class="cols"><div class="col-l"><div class="card form">
          <h3>Your pilot</h3>
          <label>Call sign <input type="text" id="mp-name" maxlength="16" value="${esc(this.me.name)}"></label>
          <label>Aircraft <select id="mp-ac">${acOpt}</select></label>
          <label>Nation <select id="mp-nat">${ui.nationOptions(this.me.nation)}</select></label>
          <h3>Host a game</h3>
          <label>Mode <select id="mp-mode"><option value="coop">Co-op mission (friends as wingmen)</option><option value="dogfight">Dogfight (everyone against everyone)</option></select></label>
          <label id="mp-kindl">Mission <select id="mp-kind">${COOP.map(k => '<option value="' + k[0] + '">' + k[1] + '</option>').join('')}</select></label>
          <label class="chk">Open to friends on the internet (asks your router to forward the port) <input type="checkbox" id="mp-upnp"></label>
          <div class="row"><button class="btn primary" id="mp-host">Host</button></div>
          <h3>Through a relay server</h3>
          <p class="small muted">If your router will not forward the port, one of you can run the small relay in the game's server folder (node relay.js) on any machine with a public address.</p>
          <label>Relay address <input type="text" id="mp-relay" placeholder="relay.example.com:47813" value="${esc(S.mpRelay || '')}"></label>
          <div class="row"><button class="btn" id="mp-rhost">Host on the relay</button></div>
          <div class="row"><input type="text" id="mp-room" placeholder="Room code" maxlength="8" style="width:120px;text-transform:uppercase"> <button class="btn" id="mp-rjoin">Join on the relay</button></div>
          <p class="small muted">The host's firewall must allow Wings of Service on private networks (TCP 47812, UDP 47811). Windows asks the first time you host.</p>
        </div></div>
        <div class="col-r"><div class="card"><h3>Games on your network</h3><div id="mp-found"><p class="small muted">Looking…</p></div>
          <h3>Join by address</h3><div class="row"><input type="text" id="mp-addr" placeholder="192.168.1.20" style="flex:1"> <button class="btn" id="mp-join">Join</button></div></div>
          <div class="card" id="mp-room" style="display:none"></div></div></div>`);
      const r = ui.root;
      const readMe = () => { this.me = { name: r.querySelector('#mp-name').value.trim() || 'Pilot', ac: r.querySelector('#mp-ac').value, nation: r.querySelector('#mp-nat').value }; S.mpName = this.me.name; S.mpAc = this.me.ac; S.mpNation = this.me.nation; };
      r.querySelector('#mp-mode').onchange = e => { r.querySelector('#mp-kindl').style.display = e.target.value === 'coop' ? '' : 'none'; };
      ui.on('#mp-back', () => { this.leave(); ui.title(); });
      ui.on('#mp-host', async () => { readMe(); await this.host(r.querySelector('#mp-mode').value, r.querySelector('#mp-kind').value); if (r.querySelector('#mp-upnp').checked) this.openInternet(); });
      const relayAddr = () => { const a = r.querySelector('#mp-relay').value.trim(); S.mpRelay = a; return a; };
      ui.on('#mp-rhost', () => { readMe(); const a = relayAddr(); if (a) this.hostRelay(a, r.querySelector('#mp-mode').value, r.querySelector('#mp-kind').value); });
      ui.on('#mp-rjoin', () => { readMe(); const a = relayAddr(), c = r.querySelector('#mp-room').value.trim().toUpperCase(); if (a && c) this.joinRelay(a, c); });
      ui.on('#mp-join', () => { readMe(); const a = r.querySelector('#mp-addr').value.trim(); if (a) this.join(a); });
      ['#mp-name', '#mp-ac', '#mp-nat'].forEach(sel => r.querySelector(sel).addEventListener('change', () => { readMe(); if (this.role === 'client') this.send({ t: 'hello', p: this.me }); if (this.role === 'host') { this.players[0] = Object.assign({ id: 0 }, this.me); this.pushLobby(); } }));
      this.drawFound(); this.drawRoom();
    },
    drawFound() {
      const el = this.ui && this.ui.root.querySelector('#mp-found'); if (!el) return;
      const g = Object.values(this.found).filter(x => performance.now() - x.seen < 4000);
      el.innerHTML = g.length ? g.map(x => '<div class="mission"><div class="grow"><b>' + esc(x.info.name) + '</b><p class="small">' + esc(x.info.mode === 'dogfight' ? 'Dogfight' : 'Co-op: ' + (COOP.find(k => k[0] === x.info.kind) || ['', ''])[1]) + ' · ' + x.info.players + ' player' + (x.info.players > 1 ? 's' : '') + ' · ' + esc(x.addr) + '</p></div><button class="btn primary sm" data-addr="' + esc(x.addr) + '">Join</button></div>').join('') : '<p class="small muted">No games found yet. Ask a friend to host, or type their address below.</p>';
      el.querySelectorAll('[data-addr]').forEach(b => { b.onclick = () => { const r = this.ui.root; this.me = { name: r.querySelector('#mp-name').value.trim() || 'Pilot', ac: r.querySelector('#mp-ac').value, nation: r.querySelector('#mp-nat').value }; this.join(b.dataset.addr); }; });
    },
    drawRoom() {
      const el = this.ui && this.ui.root.querySelector('#mp-room'); if (!el) return;
      if (!this.role) { el.style.display = 'none'; return; }
      el.style.display = '';
      const pl = Object.values(this.players);
      el.innerHTML = '<h3>' + (this.role === 'host' ? 'Your game' : 'Joined game') + ' <span class="muted small">' + (this.mode === 'dogfight' ? 'Dogfight' : 'Co-op: ' + (COOP.find(k => k[0] === this.kind) || ['', ''])[1]) + '</span></h3>' +
        (this.ips ? '<p class="small muted">Others on your network can join at ' + esc(this.ips.join(' or ')) + '</p>' : '') + (this.inet ? '<p class="small">' + esc(this.inet.msg) + '</p>' : '') +
        pl.map(p => '<p>' + (p.id === 0 ? '★ ' : '') + '<b>' + esc(p.name) + '</b> <span class="muted small">' + esc((W.AC[p.ac] || {}).name || p.ac) + ' · ' + esc((W.NATIONS[p.nation] || {}).name || '') + '</span></p>').join('') +
        (this.role === 'host' ? '<div class="row"><button class="btn primary" id="mp-start">Start</button> <button class="btn ghost" id="mp-stop">Close the game</button></div>' : '<p class="small muted">Waiting for the host to start…</p><div class="row"><button class="btn ghost" id="mp-stop">Leave</button></div>');
      const b = el.querySelector('#mp-start'); if (b) b.onclick = () => this.startAll();
      el.querySelector('#mp-stop').onclick = () => { this.leave(); this.lobby(this.ui); };
    },
    async host(mode, kind) {
      this.mode = mode; this.kind = kind; this.role = 'host'; this.id = 0;
      this.players = { 0: Object.assign({ id: 0 }, this.me) };
      this.ips = api().netHost ? await api().netHost(this.info()) : [];
      this.drawRoom();
    },
    info() { return { name: this.me.name + '\'s game', mode: this.mode, kind: this.kind }; },
    async openInternet() {
      if (!api().netUpnp) return;
      this.inet = { msg: 'Asking the router to forward port 47812…' }; this.drawRoom();
      const r = await api().netUpnp();
      this.inet = r.ok ? { msg: 'Friends on the internet join at ' + (r.ext || 'your public address') + (r.ext ? '' : ' (look it up)') + '. The router forwards TCP port ' + r.port + '.' } : { msg: 'Could not open the router: ' + r.why + ' Forward TCP port 47812 to this PC by hand, or use a relay.' };
      this.drawRoom();
    },
    async hostRelay(addr, mode, kind) {
      this.leave();
      this.mode = mode; this.kind = kind; this.id = 0;
      const r = api().netRelay ? await api().netRelay(addr, 'host') : { ok: false, why: 'not available' };
      if (!r.ok) { W.toast('Relay: ' + r.why); return; }
      this.role = 'host'; this.players = { 0: Object.assign({ id: 0 }, this.me) }; this.ips = null;
      this.inet = { msg: 'Room code ' + r.room + ' on ' + addr + '. Friends enter the relay address and this code.' };
      this.drawRoom();
    },
    async joinRelay(addr, code) {
      this.leave();
      const r = api().netRelay ? await api().netRelay(addr, 'join', code) : { ok: false, why: 'not available' };
      if (!r.ok) { W.toast('Relay: ' + r.why); return; }
      this.role = 'client'; this.players = {};
      this.send({ t: 'hello', p: this.me });
      this.drawRoom();
    },
    async join(addr) {
      this.role = 'client'; this.players = {};
      const ok = api().netJoin ? await api().netJoin(addr) : false;
      if (!ok) { this.role = null; W.toast('Could not reach a game at ' + addr); return; }
      this.send({ t: 'hello', p: this.me });
      this.drawRoom();
    },
    leave() {
      if (api().netStop) api().netStop(); if (api().netFind) api().netFind(false);
      this.role = null; this.players = {}; this.inFlight = false; this.ips = null; this.inet = null;
    },
    pushLobby() { this.send({ t: 'lobby', players: this.players, mode: this.mode, kind: this.kind }); if (api().netInfo) api().netInfo(this.info()); this.drawRoom(); },

    // ---------------- messages ----------------
    onMsg(m) {
      const t = m.t;
      if (t === 'found') { this.found[m.addr + ':' + m.info.name] = { addr: m.addr, info: m.info, seen: performance.now() }; this.drawFound(); return; }
      if (t === 'error') { W.toast('Network: ' + m.msg); return; }
      if (this.role === 'host') {
        if (t === 'join') return;
        if (t === 'hello') { this.players[m.from] = Object.assign({ id: m.from }, m.p); this.send({ t: 'you', id: m.from }, m.from); this.pushLobby(); return; }
        if (t === 'leave') { delete this.players[m.from]; this.dropPuppet(m.from); this.pushLobby(); if (this.inFlight) this.say(((this.players[m.from] || {}).name || 'A player') + ' has left the game.'); return; }
        // relay players' own state to everyone else
        if (t === 'st' || t === 'down' || t === 'fx' || t === 'chat' || t === 'vo') { m.id = m.from; this.send(m, undefined, m.from); }
        if (t === 'dmg') { if (m.to === 0) this.takeDamage(m); else this.send(m, m.to); return; }
        if (t === 'hit') { this.hostHit(m); return; }
        if (t === 'cm') { const f = W.app.flight, p = this.puppets.get(m.from); if (f && p && this.inFlight) W.EW.dropDecoys(f, p, m.kind, true); return; }
      } else if (this.role === 'client') {
        if (t === 'you') { this.id = m.id; return; }
        if (t === 'lobby') { this.players = m.players; this.mode = m.mode; this.kind = m.kind; this.drawRoom(); return; }
        if (t === 'closed') { this.role = null; W.toast('The host closed the game.'); if (this.inFlight && W.app.flight.running && !W.app.flight.ended) W.app.flight.finish(false, 'The host left the game'); this.inFlight = false; return; }
        if (t === 'start') { this.begin(m); return; }
        if (t === 'w') { this.applyWorld(m); return; }
        if (t === 'end') { const f = W.app.flight; if (f && f.running && !f.ended) f.finish(!!m.passed, m.why); return; }
        if (t === 'dmg') { if (m.to === this.id) this.takeDamage(m); return; }
      }
      if (!this.inFlight) return;
      if (t === 'st') this.remoteState(m);
      else if (t === 'down') { this.say((this.players[m.id] || {}).name + ' is down' + (m.by !== undefined && this.players[m.by] ? ', shot down by ' + this.players[m.by].name : '') + '.'); const p = this.puppets.get(m.id); if (p) p.downed = true; if (this.role === 'host') this.checkRound(); }
      else if (t === 'fx') { const f = W.app.flight; if (f && f.world) { this._fx = true; f.world.explosion(new T.Vector3(m.p[0], m.p[1], m.p[2]), m.s); this._fx = false; } }
      else if (t === 'chat') { this.say(m.id === -1 ? m.text : (this.players[m.id] || {}).name + ': ' + m.text); if (m.voice && m.id !== -1) W.audio.say(m.text, false, 'wing', 2); }
      else if (t === 'vo') this.voiceIn(m);
    },
    // quick radio calls: the comms menu (Tab) swaps to these during a multiplayer sortie
    CALLS: [
      { k: 'say', t: 'Engaging', text: 'Engaging.' }, { k: 'say', t: 'Need help!', text: 'I need help, bandit on my six!' },
      { k: 'say', t: 'Tally bandit', text: 'Tally one bandit.' }, { k: 'say', t: 'Good kill', text: 'Good kill, good kill.' },
      { k: 'say', t: 'Winchester (out of weapons)', text: 'Winchester, out of weapons.' }, { k: 'say', t: 'Bingo fuel, RTB', text: 'Bingo fuel, returning to base.' },
      { k: 'say', t: 'Rejoin on me', text: 'Rejoin on me.' }, { k: 'say', t: 'Missile, defending!', text: 'Missile inbound, defending!' },
      { k: 'picture', t: 'Request picture (AWACS)' }, { k: 'radar', t: 'Radar on / silent' }
    ],
    call(f, it) {
      const me = (this.players[this.id] || this.me).name;
      f.hud.message(me + ': ' + it.text, W.HUDCOL.CYAN, 3); W.audio.blip(900, 0.04, 0.06);
      this.send({ t: 'chat', id: this.id, text: it.text, voice: true });
    },
    // push to talk: hold the key below Esc (`). Opus audio goes out in short pieces as you speak.
    async pttDown() {
      if (this.rec || !this.inFlight) return;
      try {
        if (!this.mic) this.mic = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
        const r = this.rec = new MediaRecorder(this.mic, { mimeType: 'audio/webm;codecs=opus', audioBitsPerSecond: 24000 });
        const tx = this.tx = (this.tx || 0) + 1; let seq = 0;
        r.ondataavailable = async e => { if (!e.data || !e.data.size) return; const b = new Uint8Array(await e.data.arrayBuffer()); let str = ''; for (let i = 0; i < b.length; i += 8192) str += String.fromCharCode.apply(null, b.subarray(i, i + 8192)); this.send({ t: 'vo', id: this.id, tx, s: seq++, d: btoa(str) }); };
        r.onstop = () => { this.send({ t: 'vo', id: this.id, tx, end: 1 }); };
        r.start(200);
        const f = W.app.flight; if (f && f.hud) f.hud.message('TRANSMITTING', W.HUDCOL.CYAN, 1);
        W.audio.blip(1200, 0.03, 0.05);
      } catch (e) { this.rec = null; W.toast('Microphone not available: ' + (e.message || e)); }
    },
    pttUp() { if (this.rec) { try { this.rec.stop(); } catch (e) { /* stopped */ } this.rec = null; W.audio.blip(800, 0.03, 0.05); } },
    voiceIn(m) {
      const V = this.vin = this.vin || {};
      let v = V[m.id];
      if (!v || v.tx !== m.tx) {
        if (v && v.audio) { try { v.audio.pause(); } catch (e) { /* gone */ } }
        if (m.end) return;
        const ms = new MediaSource(), audio = new Audio(); audio.src = URL.createObjectURL(ms); audio.volume = Math.min(1, (W.app.settings.volume || 0.8) * 1.4);
        v = V[m.id] = { tx: m.tx, ms, audio, q: [], sb: null, end: false };
        ms.addEventListener('sourceopen', () => { v.sb = ms.addSourceBuffer('audio/webm;codecs=opus'); v.sb.addEventListener('updateend', () => this.voicePump(v)); this.voicePump(v); });
        audio.play().catch(() => { });
        const f = W.app.flight; if (f && f.hud) f.hud.message(((this.players[m.id] || {}).name || 'Radio') + ' is talking', W.HUDCOL.CYAN, 1.5);
      }
      if (m.end) { v.end = true; this.voicePump(v); return; }
      const bin = atob(m.d), u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i);
      v.q.push(u); this.voicePump(v);
    },
    voicePump(v) {
      if (!v.sb || v.sb.updating) return;
      if (v.q.length) { try { v.sb.appendBuffer(v.q.shift()); } catch (e) { /* dropped piece */ } return; }
      if (v.end && v.ms.readyState === 'open') { try { v.ms.endOfStream(); } catch (e) { /* ended */ } }
    },
    say(text) { const f = W.app.flight; if (f && f.hud && f.running) f.hud.message(text, W.HUDCOL.CYAN, 4); else W.toast(text); },

    // ---------------- starting a sortie ----------------
    startAll() {
      const ids = Object.keys(this.players).map(Number);
      const env = { tod: ['morning', 'noon', 'afternoon'][Math.floor(Math.random() * 3)], weather: ['clear', 'clear', 'hazy', 'cloudy'][Math.floor(Math.random() * 4)] };
      const m = { t: 'start', mode: this.mode, kind: this.kind, env, slots: {}, lvl: 3 };
      ids.forEach((id, i) => { m.slots[id] = i; });
      this.send(m); this.begin(m);
    },
    begin(m) {
      const f = W.app.flight, ui = this.ui || W.app.ui;
      if (f.ctx && f.opts && (f.running || f.net)) { f.opts.onEnd = () => { }; try { f.stop(null); } catch (e) { console.error(e); } }
      this.mode = m.mode; this.kind = m.kind; this.inFlight = true; this.puppets.clear(); this.remoteT.clear(); this.missiles.clear();
      const me = this.players[this.id] || this.me, slot = m.slots[this.id] || 0;
      const ac = W.AC[me.ac] || W.AC.F16, nat = W.NATIONS[me.nation] || W.NATIONS.US;
      const br = nat.branches[ac.carrier && nat.branches.navy ? 'navy' : 'airforce'] || Object.values(nat.branches)[0];
      let mission;
      if (m.mode === 'dogfight') mission = this.duelMission(slot, Object.keys(m.slots).length);
      else if (this.role === 'host') {
        mission = W.makeMission(m.kind, ac, m.lvl);
        mission.start = 'air'; mission.startOpts = { x: 0, z: 0, alt: 3000, hdg: 0 };
      } else mission = this.clientMission(slot);
      if (api().netFind) api().netFind(false);
      ui.hide();
      f.start({ ac, insignia: nat.insignia, mission, nation: nat, branch: br, env: m.env, free: true,
        onEnd: () => { this.inFlight = false; this.lobby(ui); } });
      f.net = this;
    },
    // joined co-op players start on the host's wing; the host's mission does the rest
    clientMission(slot) {
      const off = [[-60, 40], [60, 40], [-120, 80], [120, 80], [-180, 120], [180, 120]][slot % 6];
      return W.missionBase({ kind: 'net', name: 'Co-op sortie', brief: '', start: 'air', startOpts: { x: off[0], z: off[1], alt: 3000, hdg: 0 },
        setup(ctx) { ctx.title = 'Co-op'; ctx.mapRange = 50000; ctx.o1 = ctx.obj('Follow the host\'s mission', 0); },
        update(ctx) { },
        onTouchdown(ctx, td) { const g = ctx.gradeLanding(td); ctx.note('Landing: ' + g.text); } });
    },
    duelMission(slot, n) {
      const a = slot / Math.max(2, n) * Math.PI * 2, R = 9000;
      const x = Math.sin(a) * R, z = -Math.cos(a) * R, hdg = ((a * 180 / Math.PI) + 180) % 360;
      return W.missionBase({ kind: 'duel', name: 'Dogfight', brief: '', start: 'air', startOpts: { x, z, alt: 4000 + slot * 150, hdg },
        setup(ctx) { ctx.title = 'Dogfight'; ctx.mapRange = 30000; ctx.o1 = ctx.obj('Be the last pilot flying', 100); ctx.state.kills = 0; },
        update(ctx) { if (ctx.time > 900 && !ctx.f.ended) ctx.fail('Time is up'); },
        onTouchdown() { } });
    },

    // ---------------- in flight ----------------
    update(f, dt) {
      if (!this.inFlight || !f.net) return;
      const P = f.plane;
      this.stT -= dt;
      if (this.stT <= 0) {
        this.stT = 0.1;
        const ms = (f.weapons.missiles || []).filter(x => x.owner === P && x.mesh).slice(0, 6).map(x => [r3(x.pos.x), r3(x.pos.y), r3(x.pos.z)].concat(q4(x.mesh.quaternion)));
        this.send({ t: 'st', id: this.id, ac: (this.players[this.id] || this.me).ac, n: (this.players[this.id] || this.me).nation, p: [r3(P.pos.x), r3(P.pos.y), r3(P.pos.z)], q: q4(P.model.quaternion), v: [r3(P.vel.x), r3(P.vel.y), r3(P.vel.z)], hp: Math.round(P.health), g: P.gear ? 1 : 0, ms });
      }
      if (P.crashed && !this._downSent) { this._downSent = true; this.send({ t: 'down', id: this.id, by: this.lastHitBy }); if (this.role === 'host') this.checkRound(); }
      if (!P.crashed) this._downSent = false;
      // host: the world for co-op clients, 5 times a second
      if (this.role === 'host' && this.mode === 'coop') {
        this.wT -= dt;
        if (this.wT <= 0) {
          this.wT = 0.2;
          const ais = f.ais.filter(a => !a.netPuppet).map(a => { a._nid = a._nid || this.nid++; return [a._nid, a.isHelo ? 'HELO_AI' : a.ac.id, a.hostile ? 1 : 0, r3(a.pos.x), r3(a.pos.y), r3(a.pos.z)].concat(q4(a.model.quaternion), [a.alive ? 1 : 0]); });
          const tg = f.targets.map(t => { t._nid = t._nid || this.nid++; return [t._nid, t.kind, r3(t.pos.x), r3(t.pos.z), +(t.mesh ? t.mesh.rotation.y : 0).toFixed(3), t.alive ? 1 : 0, t.hostile === false ? 0 : 1, t.marker ? (t.marker.label || 'TGT') : '']; });
          const obj = f.ctx.objectives.map(o => [o.text, o.done ? 1 : 0]);
          const hm = (f.weapons.missiles || []).filter(x => x.hostile && x.mesh && x.target && x.target.netRef && x.target.netRef.player !== undefined).slice(0, 12).map(x => [x.target.netRef.player, r3(x.pos.x), r3(x.pos.y), r3(x.pos.z)].concat(q4(x.mesh.quaternion)));
          this.send({ t: 'w', ais, tg, obj, hm, title: f.ctx.title });
        }
      }
      if (this.role === 'host' && this.mode === 'coop') this.hostThreats(f, dt);
      // puppets glide between updates
      this.puppets.forEach(p => {
        if (!p.net) return;
        const age = (performance.now() - p.net.at) / 1000;
        const k = Math.min(0.3, age);
        p.pos.set(p.net.p[0] + p.net.v[0] * k, p.net.p[1] + p.net.v[1] * k, p.net.p[2] + p.net.v[2] * k);
        p.attQ = p.attQ || new T.Quaternion(); p.attQ.slerp(new T.Quaternion(p.net.q[0], p.net.q[1], p.net.q[2], p.net.q[3]), Math.min(1, dt * 12));
        p.speed = Math.hypot(p.net.v[0], p.net.v[1], p.net.v[2]);
        p.sync();
        p.model.visible = !p.downed;
        p.alive = !p.downed;
        if (p.model.userData.gear && p.model.userData.gear.snap && p._g !== p.net.g) { p._g = p.net.g; p.model.userData.gear.snap(!!p.net.g); }
      });
      if (this.role === 'client') this.remoteT.forEach(t => { if (t.netAI && t.net) { t.pos.set(t.net[3], t.net[4], t.net[5]); } });
    },
    puppetFor(id, acId, nation, hostile) {
      let p = this.puppets.get(id);
      if (p) return p;
      const f = W.app.flight, ac = W.AC[acId] || W.AC.F16, nat = W.NATIONS[nation] || W.NATIONS.US;
      const model = W.buildAircraft(ac, nat.insignia);
      p = new W.AIPlane(ac, model, f.world.scene);
      p.netPuppet = true; p.netId = id; p.speed = 0; p.hostile = hostile; p.hostileOwner = hostile; p.health = 100;
      p.step = function () { };
      p.netRef = { player: id };
      if (!hostile) { p.friendly = true; p.isWingman = true; p.callsign = (this.players[id] || {}).name; }
      f.ais.push(p);
      p.marker = f.ctx.marker(() => p.alive ? p.pos : null, (this.players[id] || {}).name || 'PLAYER', hostile ? 'bandit' : 'friend', hostile ? W.HUDCOL.RED : W.HUDCOL.CYAN);
      this.puppets.set(id, p);
      return p;
    },
    dropPuppet(id) { const p = this.puppets.get(id); if (!p) return; const f = W.app.flight; p.alive = false; p.model.visible = false; if (p.marker) p.marker.hidden = true; this.puppets.delete(id); if (f && f.ais) { const i = f.ais.indexOf(p); if (i >= 0) f.ais.splice(i, 1); f.world.scene.remove(p.model); } },
    remoteState(m) {
      if (m.id === this.id) return;
      const p = this.puppetFor(m.id, m.ac, m.n, this.mode === 'dogfight');
      p.net = { p: m.p, q: m.q, v: m.v, g: m.g, at: performance.now() };
      p.health = m.hp;
      // their missiles, drawn as simple shapes
      const f = W.app.flight, list = this.missiles.get(m.id) || [];
      while (list.length < m.ms.length) { const mm = W.makeAAM ? W.makeAAM('srm') : new T.Mesh(new T.CylinderGeometry(0.1, 0.1, 3), new T.MeshStandardMaterial({ color: 0xdddddd })); f.world.scene.add(mm); list.push(mm); }
      list.forEach((mm, i) => { const x = m.ms[i]; mm.visible = !!x; if (x) { mm.position.set(x[0], x[1], x[2]); mm.quaternion.set(x[3], x[4], x[5], x[6]); if (Math.random() < 0.7) f.world.puff(mm.position.clone(), 0xdedede, 1.2, 1.6); } });
      this.missiles.set(m.id, list);
    },
    // co-op client: the host's enemies and targets
    applyWorld(m) {
      const f = W.app.flight; if (!f || !f.ctx || !this.inFlight) return;
      if (m.title) f.ctx.title = m.title;
      f.ctx.objectives = m.obj.map(o => ({ text: o[0], done: !!o[1], pts: 0 }));
      m.ais.forEach(a => {
        let p = this.remoteT.get('a' + a[0]);
        if (!p) {
          const ac = W.AC[a[1]] || W.AC.BANDIT;
          const model = a[1] === 'HELO_AI' && W.Forces ? W.Forces.heloModel(!!a[2]) : W.buildAircraft(ac, a[2] ? null : f.opts.insignia);
          p = new W.AIPlane(ac, model, f.world.scene); p.netPuppet = true; p.speed = 0; p.step = function () { }; p.hostile = !!a[2]; p.hostileOwner = p.hostile; p.health = 9999;
          p.netRef = { ai: a[0] }; if (!p.hostile) p.friendly = true;
          f.ais.push(p); this.remoteT.set('a' + a[0], p);
          p.marker = f.ctx.marker(() => p.alive ? p.pos : null, a[1] === 'HELO_AI' ? 'HELO' : p.hostile ? 'BANDIT' : ac.name, p.hostile ? 'bandit' : 'friend', p.hostile ? W.HUDCOL.RED : W.HUDCOL.CYAN);
        }
        const q = new T.Quaternion(a[6], a[7], a[8], a[9]);
        if (p.net) { const nv = new T.Vector3(a[3] - p.net[3], a[4] - p.net[4], a[5] - p.net[5]).multiplyScalar(5); p.vNet = nv; }
        p.net = a; p.pos.set(a[3], a[4], a[5]); p.attQ = q; p.sync();
        if (!a[10] && p.alive) { p.alive = false; p.model.visible = false; if (p.marker) p.marker.hidden = true; }
      });
      // enemy missiles the host's world has fired at joined players
      const hm = m.hm || [], list = this.hmMesh = this.hmMesh || [];
      while (list.length < hm.length) { const mm = W.makeAAM ? W.makeAAM('mrm') : new T.Mesh(new T.CylinderGeometry(0.12, 0.12, 3.6), new T.MeshStandardMaterial({ color: 0xcccccc })); f.world.scene.add(mm); list.push(mm); }
      let warn = false;
      list.forEach((mm, i) => { const x = hm[i]; mm.visible = !!x; if (!x) return; mm.position.set(x[1], x[2], x[3]); mm.quaternion.set(x[4], x[5], x[6], x[7]); if (Math.random() < 0.8) f.world.puff(mm.position.clone(), 0xdedede, 1.4, 1.8); if (x[0] === this.id) warn = true; });
      if (warn && !this.mslWarn) f.hud.message('MISSILE INBOUND: flares and chaff, break!', W.HUDCOL.RED, 2.5);
      this.mslWarn = warn;
      m.tg.forEach(t => {
        let g = this.remoteT.get('t' + t[0]);
        if (!g) {
          g = f.ctx.target(t[1], t[2], t[3], { label: t[7] || t[1].toUpperCase(), health: 99999, marker: !!t[7] && !!t[6], rot: t[4], hostile: !!t[6] });
          g.netRef = { tg: t[0] }; this.remoteT.set('t' + t[0], g);
        }
        const y = t[1] === 'ship' || t[1] === 'sub' ? 0 : f.world.groundHeight(t[2], t[3]);
        g.mesh.position.set(t[2], y, t[3]); g.mesh.rotation.y = t[4]; g.pos.set(t[2], y + 2, t[3]);
        if (!t[5] && g.alive) { g.alive = false; g.mesh.visible = false; if (g.marker) g.marker.hidden = true; }
      });
    },
    // a hit on something that lives on another machine
    remoteHit(f, t, kind, at) {
      const ref = t.netRef;
      if (Math.random() < 0.5) f.world.puff(at || t.pos, 0x555555, 2, 1);
      if (ref.player !== undefined) {
        if (this.mode !== 'dogfight') return; // no friendly fire in co-op
        this.send({ t: 'dmg', to: ref.player, kind, by: this.id });
        f.metrics.hits++;
        return;
      }
      if (this.role === 'client') this.send({ t: 'hit', ref, kind });
    },
    hostHit(m) {
      const f = W.app.flight; if (!f || !this.inFlight) { if (W.NETDBG) console.warn('NETDBG hit ignored', this.inFlight); return; }
      let t = null;
      if (m.ref.ai !== undefined) t = f.ais.find(a => a._nid === m.ref.ai);
      else if (m.ref.tg !== undefined) t = f.targets.find(x => x._nid === m.ref.tg);
      if (W.NETDBG) console.warn('NETDBG hit', JSON.stringify(m.ref), !!t, t && t.alive, t && t.health);
      if (!t || !t.alive) return;
      const owner = this.puppets.get(m.from) || null;
      f.onHit(t, m.kind, owner, t.pos.clone());
      if (!t.alive && owner) this.say((this.players[m.from] || {}).name + ' scores a kill.');
    },
    takeDamage(m) {
      const f = W.app.flight; if (!f || !f.ctx || f.ended || f.plane.crashed) return;
      this.lastHitBy = m.by;
      if (m.kind === 'gun') { f.plane.health -= 9; W.Damage.hit(f, 'gun'); }
      else { f.plane.health -= 70; W.Damage.hit(f, 'missile'); }
      if (W.DamageFX) W.DamageFX.hit(f, f.playerTarget(), m.kind, f.plane.pos.clone());
      const who = m.by === -1 ? (m.who || 'the enemy') : ((this.players[m.by] || {}).name || 'a player');
      f.hud.message('Hit by ' + who + '!', W.HUDCOL.RED, 2);
      if (f.plane.health <= 0) f.plane.crash('Shot down by ' + who);
    },
    // dogfight: the round ends when one pilot is left
    checkRound() {
      if (this.mode !== 'dogfight' || this.role !== 'host') return;
      const f = W.app.flight;
      const alive = Object.keys(this.players).map(Number).filter(id => id === 0 ? !f.plane.crashed : !(this.puppets.get(id) || {}).downed);
      if (alive.length <= 1 && Object.keys(this.players).length > 1) {
        const win = this.players[alive[0]];
        const why = win ? win.name + ' wins the round' : 'Nobody survived the round';
        setTimeout(() => { this.send({ t: 'end', passed: false, why }); if (!f.ended) f.finish(alive[0] === 0, why); }, 2500);
      }
    },
    // co-op host: the threats the mission placed also track and engage joined players
    targets(f) { return this.role === 'host' && this.mode === 'coop' && this.inFlight ? [...this.puppets.values()].filter(p => p.alive && !p.downed && p.net) : []; },
    hostThreats(f, dt) {
      const ctx = f.ctx; if (!ctx || !ctx.threats || f.ended) return;
      this.targets(f).forEach(p => {
        const agl = p.pos.y - f.world.groundHeight(p.pos.x, p.pos.z);
        ctx.threats.forEach(th => {
          if (!th.site.alive || !th.radius) return;
          const ex = th.netExp = th.netExp || {}, cd = th.netCd = th.netCd || {};
          const d = Math.hypot(p.pos.x - th.pos.x, p.pos.z - th.pos.z), vis = d < th.radius * (ctx.stealthFactor || 1) && agl > 110;
          ex[p.netId] = vis ? (ex[p.netId] || 0) + dt : Math.max(0, (ex[p.netId] || 0) - dt * 2);
          cd[p.netId] = (cd[p.netId] || 0) - dt;
          if (vis && ex[p.netId] > 4 && cd[p.netId] <= 0) {
            cd[p.netId] = 16;
            const launcher = { pos: th.pos.clone().add(new T.Vector3(0, 10, 0)), vel: new T.Vector3(0, 60, 0), fwd: new T.Vector3(0, 1, 0), up: new T.Vector3(1, 0, 0), hostileOwner: true, hostile: true };
            W.EW.launch(f, launcher, p, 'rad', { agility: 2.4, hostile: true, launcher: th.site });
            this.send({ t: 'chat', id: -1, text: 'SAM launch at ' + ((this.players[p.netId] || {}).name || 'you') + '!' }, p.netId);
          }
        });
      });
    },
    // the host's mission has ended: end it for everyone
    hostEnded(f) { if (this.role === 'host' && this.mode === 'coop' && f.result) this.send({ t: 'end', passed: f.result.passed, why: f.result.reason || (f.result.passed ? 'Mission complete' : 'Mission failed') }); }
  };

  // hits on remote objects are passed on instead of applied here
  {
    const F = W.Flight || (W.app && W.app.flight && W.app.flight.constructor);
    const hook = () => {
      const C = W.app && W.app.flight && W.app.flight.constructor; if (!C || C.prototype._netHooked) return !!C;
      C.prototype._netHooked = true;
      const oh = C.prototype.onHit;
      C.prototype.onHit = function (t, kind, owner, at) {
        if (this.net && t && t.netRef && N.inFlight) {
          if (owner === this.plane) N.remoteHit(this, t, kind, at);
          else if (t.netRef.player !== undefined && N.role === 'host' && N.mode === 'coop' && owner && (owner.hostile || owner.hostileOwner) && !this.ctx.simulatedWeapons) N.send({ t: 'dmg', to: t.netRef.player, kind: kind === 'gun' ? 'gun' : 'missile', by: -1, who: owner.isHelo ? 'a helicopter' : owner.ac ? 'a bandit' : 'a SAM' });
          return;
        }
        return oh.call(this, t, kind, owner, at);
      };
      const fin = C.prototype.finish;
      C.prototype.finish = function (p, why) { const was = this.ended; fin.call(this, p, why); if (!was && this.net) N.hostEnded(this); };
      const ex = C.prototype.stop;
      C.prototype.stop = function (r) { if (this.net) { N.puppets.forEach((p, id) => N.dropPuppet(id)); N.missiles.forEach(l => l.forEach(m => this.world.scene.remove(m))); N.missiles.clear(); N.remoteT.clear(); } this.net = null; return ex.call(this, r); };
      return true;
    };
    const tryHook = () => { if (!hook()) setTimeout(tryHook, 300); };
    tryHook();
    void F;
  }
  // radio calls replace the wingman list in the comms menu during a multiplayer sortie
  {
    const ch = W.Comms.choose.bind(W.Comms), up = W.Comms.update.bind(W.Comms);
    let saved = null;
    const swap = f => { const want = !!(f.net && N.inFlight); if (want && !saved) { saved = W.COMMS; W.COMMS = N.CALLS; } else if (!want && saved) { W.COMMS = saved; saved = null; } };
    W.Comms.update = function (f, dt) { swap(f); return up(f, dt); };
    W.Comms.choose = function (f, i) { swap(f); const it = W.COMMS[i]; if (it && it.k === 'say') { this.close(f); N.call(f, it); return; } return ch(f, i); };
    window.addEventListener('keydown', e => { if (e.code === 'Backquote' && !e.repeat && N.inFlight) { N.pttDown(); e.preventDefault(); } }, true);
    window.addEventListener('keyup', e => { if (e.code === 'Backquote' && N.inFlight) N.pttUp(); }, true);
  }
  // enemy fighters see the joined players as targets too
  {
    const fr = W.friendlies;
    W.friendlies = function (ctx) { const l = fr(ctx); return N.inFlight && ctx.f && ctx.f.net ? l.concat(N.targets(ctx.f)) : l; };
    const up = W.EW.update.bind(W.EW);
    W.EW.update = function (f, dt) { const r = up(f, dt); if (f.net && N.role === 'client' && N.mslWarn) f.rwrLaunch = true; return r; };
    const dd = W.EW.dropDecoys.bind(W.EW);
    W.EW.dropDecoys = function (f, owner, kind, quiet) { const r = dd(f, owner, kind, quiet); if (f.net && N.role === 'client' && N.inFlight && owner === f.plane && r && r.length) N.send({ t: 'cm', kind }); return r; };
  }
  // explosions this player causes are shown on the others' screens too
  {
    const tryWrap = () => {
      const f = W.app && W.app.flight; if (!f) { setTimeout(tryWrap, 300); return; }
      const C = f.constructor; if (C.prototype._netFx) return; C.prototype._netFx = true;
      const st = C.prototype.start;
      C.prototype.start = function (opts) {
        const r = st.call(this, opts);
        const w = this.world, ex = w.explosion, self = this;
        w.explosion = function (pos, size) { if (self.net && N.inFlight && !N._fx && !self.replay) N.send({ t: 'fx', p: [r3(pos.x), r3(pos.y), r3(pos.z)], s: size }); return ex.apply(this, arguments); };
        return r;
      };
    };
    tryWrap();
  }
})();

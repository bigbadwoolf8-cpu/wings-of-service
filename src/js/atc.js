// Air traffic control: ground, tower, departure, control and approach on the radio, with handoffs,
// take-off and landing clearances, circuit traffic flown by AI trainers, and a hold at the initial
// point when the circuit is busy.
'use strict';
(function () {
  const W = window.WOS, T = THREE;
  const pick = a => a[Math.floor(Math.random() * a.length)];
  const DIG = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'niner'];
  const say3 = n => String(n).padStart(3, '0').split('').map(d => DIG[+d]).join('-');
  const FREQ = { tower: '251.4', dep: '274.5', ctl: '312.0', app: '269.1', gnd: '275.8' };
  const freqWords = f => f.split('').map(c => c === '.' ? 'point' : DIG[+c]).join(' ');

  class ATC {
    constructor(f) {
      this.f = f; this.t = 0; this.phase = null; this.said = {}; this.traffic = []; this.hold = null;
      const st = W.app && W.app.state;
      this.cs = (st && st.callsign) || (f.opts.free || f.opts.dev ? 'Viper one-one' : (f.opts.training ? 'Student ' + (st && st.name ? st.name.split(' ').pop() : 'one') : 'Hawk one-one'));
    }
    get P() { return this.f.plane; }
    // the airfield the pilot is nearest to (home base or an outlying field)
    nearestField() {
      const P = this.P, R = W.RUNWAY;
      let best = { name: W.app && W.app.state && W.app.state.assignment ? 'Base' : 'Home', x: R.x, z: R.z, elev: R.elev, south: R.south, home: true }, bd = Math.hypot(P.pos.x - R.x, P.pos.z - R.z);
      (W.AIRFIELDS || []).forEach(A => { const d = Math.hypot(P.pos.x - A.x, P.pos.z - A.z); if (d < bd) { bd = d; best = Object.assign({ home: false }, A); } });
      best.dist = bd; return best;
    }
    wind() { const w = this.f.world.wind, kt = Math.round(w.length() * 1.944); if (kt < 3) return 'wind calm'; const from = (Math.atan2(-w.x, w.z) * 180 / Math.PI + 360) % 360; return 'wind ' + say3(Math.round(from / 10) * 10 || 360) + ' at ' + kt; }
    tx(unit, text, field) {
      const name = (field && field.name && !field.home ? field.name.replace(' Field', '') + ' ' : '') + unit;
      this.f.hud.message(name.toUpperCase() + ': ' + this.cs + ', ' + text, W.HUDCOL.CYAN, 6);
      W.audio.say(this.cs + ', ' + text, false, 'tower', 1);
    }
    pilot(text) { this.f.hud.message('YOU: ' + text, W.HUDCOL.WHITE, 4); }
    once(key, fn) { if (this.said[key]) return false; this.said[key] = this.t; fn(); return true; }
    since(key) { return this.said[key] ? this.t - this.said[key] : -1; }

    start() {
      const P = this.P, f = this.f;
      if (f.world.carrier && f.opts.mission.carrier) { this.phase = 'off'; return; }
      this.phase = P.onGround ? 'ground' : 'enroute';
      this.home = this.nearestField();
      if (f.settings.atcTraffic !== false && this.home.home && this.home.dist < 15000 && !/CIRC|FAM1|PCHK/.test(f.opts.mission.id || '')) this.spawnTraffic(Math.random() < 0.5 ? 1 : 2);
    }

    // ---- AI trainers flying the left-hand circuit with touch-and-goes
    circuit(e) {
      const a = e + 300;
      return [new T.Vector3(0, e + 120, -1500), new T.Vector3(0, a, -3000), new T.Vector3(-1800, a, -3200), new T.Vector3(-2000, a, 0), new T.Vector3(-2000, a, 3600),
        new T.Vector3(-1200, e + 200, 5200), new T.Vector3(0, e + 110, 4300), new T.Vector3(0, e + 30, 2400), new T.Vector3(0, e + 4, 1400), new T.Vector3(0, e + 4, 300)];
    }
    spawnTraffic(n) {
      const ids = ['T6A', 'PC7', 'PREFECT', 'T6B'].filter(id => W.AC[id]);
      const pts = this.circuit(W.RUNWAY.elev);
      for (let i = 0; i < n; i++) {
        const ac = W.AC[pick(ids)]; if (!ac) continue;
        const model = W.buildAircraft(ac, this.f.opts.insignia);
        const a = new W.AIPlane(ac, model, this.f.world.scene);
        const k = 3 + i * 3; a.pos.copy(pts[k]); a.wp = (k + 1) % pts.length; a.speed = 70; a.circuit = pts; a.isTraffic = true;
        if (model.userData.gear && model.userData.gear.snap) model.userData.gear.snap(true);
        this.traffic.push(a);
      }
    }
    updateTraffic(dt) {
      this.traffic.forEach(a => {
        const p = a.circuit[a.wp];
        const low = a.wp >= 7 || a.wp <= 0;
        a.flyToward(p, low ? 62 : 72, dt, 9);
        a.step(dt);
        if (a.pos.y < W.RUNWAY.elev + 2.2) a.pos.y = W.RUNWAY.elev + 2.2;
        if (a.pos.distanceTo(p) < (a.wp >= 8 ? 120 : 260)) a.wp = (a.wp + 1) % a.circuit.length;
      });
    }
    // circuit traffic ahead of the player on base or final
    trafficOnApproach() { return this.traffic.filter(a => a.wp >= 5 && a.wp <= 9); }

    update(dt) {
      const f = this.f, P = this.P;
      if (!this.phase) this.start();
      if (this.phase === 'off' || !P || f.ended) return;
      this.t += dt;
      this.updateTraffic(dt);
      const fld = this.nearestField();
      const agl = P.pos.y - f.world.groundHeight(P.pos.x, P.pos.z);
      const onFinal = Math.abs(P.pos.x - fld.x) < 500 && P.pos.z > fld.south && P.pos.z < fld.south + 8000 && agl < 600 && P.vel.z < -5;
      const id = f.opts.mission.id || '';
      switch (this.phase) {
        case 'ground':
          if (this.t > 1.5) this.once('ready', () => { this.pilot((fld.home ? 'Tower' : fld.name.replace(' Field', '') + ' Tower') + ', ' + this.cs + ', holding short runway three-six, ready for departure.'); });
          if (this.t > 4) this.once('clr', () => this.tx('Tower', this.wind() + ', runway three-six, cleared for take-off.', fld));
          if (!P.onGround && agl > 20) this.phase = 'climb';
          break;
        case 'climb':
          if (agl > 450 || fld.dist > 6000) this.once('dep', () => { this.tx('Tower', 'contact Departure ' + freqWords(FREQ.dep) + '. Good day.', fld); this.phase = 'dep'; });
          break;
        case 'dep':
          if (this.since('dep') > 5) this.once('depC', () => { this.pilot('Departure, ' + this.cs + ', passing ' + Math.round(P.pos.y * 3.281 / 100) * 100 + ' feet.'); this.tx('Departure', 'radar contact. Proceed as briefed, climb at your discretion.'); this.phase = 'enroute'; });
          break;
        case 'enroute':
          if (fld.dist > 30000) this.once('ctl', () => { this.tx('Departure', 'contact Control ' + freqWords(FREQ.ctl) + '.'); setTimeout(() => this.tx && this.tx('Control', 'radar contact. Traffic is light, report recovery.'), 5000); });
          // coming home: within 25 km, heading for the field and descending, or the mission's landing phase began
          {
            const toF = new T.Vector2(fld.x - P.pos.x, fld.z - P.pos.z), v = new T.Vector2(P.vel.x, P.vel.z);
            const inbound = fld.dist < 25000 && fld.dist > 9000 && toF.dot(v) > 0.7 * toF.length() * v.length() && P.vel.y < 2;
            const landing = f.ctx.state && f.ctx.state.landInit;
            if ((inbound && this.t > 60) || (landing && fld.dist > 9000)) { this.recover = fld; this.phase = 'app'; this.said.app = 0; }
            if (landing && fld.dist <= 9000) { this.recover = fld; this.phase = 'twr'; }
          }
          break;
        case 'app':
          this.once('appC', () => this.tx('Approach', 'radar contact, ' + Math.round(this.recover.dist / 1852) + ' miles. Descend to three thousand, expect runway three-six, report initial.', this.recover));
          if (fld.dist < 11000) { this.phase = 'twr'; this.once('toTwr', () => this.tx('Approach', 'contact Tower ' + freqWords(FREQ.tower) + '.', this.recover)); }
          break;
        case 'twr': {
          const tr = this.trafficOnApproach();
          if (this.since('toTwr') > 4 || !this.said.toTwr) this.once('twrC', () => {
            this.pilot('Tower, ' + this.cs + ', initial runway three-six.');
            if (tr.length >= 2) { this.holding = true; this.tx('Tower', 'circuit is busy. Hold at the initial point, left-hand orbits, expect one minute.', this.recover); this.holdStart = this.t; this.hold = this.f.ctx.marker(new T.Vector3(this.recover.x, this.recover.elev + 450, this.recover.south + 8000), 'HOLD', 'wp', W.HUDCOL.AMBER); }
            else if (tr.length === 1) this.tx('Tower', 'number two, follow the traffic on base. ' + this.wind().replace(/^w/, 'W') + '.', this.recover);
            else this.tx('Tower', 'number one, ' + this.wind() + ', report final.', this.recover);
          });
          if (this.holding && (this.t - this.holdStart > 50 || this.trafficOnApproach().length < 2)) {
            this.holding = false; if (this.hold) { this.f.ctx.unmark(this.hold); this.hold = null; }
            this.tx('Tower', 'leave the hold, you are number one. Report final.', this.recover);
          }
          if (onFinal && !this.holding) this.once('final', () => {
            this.pilot(this.cs + ', final, gear down.');
            const ahead = this.trafficOnApproach().filter(a => a.pos.z < P.pos.z && a.pos.z > fld.south - 1500 && Math.abs(a.pos.x - fld.x) < 400);
            if (!P.gear) this.tx('Tower', 'check gear down. Continue.', this.recover);
            else if (/CIRC/.test(id)) this.tx('Tower', 'runway three-six, cleared touch and go, ' + this.wind() + '.', this.recover);
            else if (ahead.length) { this.late = true; this.tx('Tower', 'traffic on the runway, continue, expect late landing clearance.', this.recover); }
            else this.tx('Tower', 'runway three-six, cleared to land, ' + this.wind() + '.', this.recover);
          });
          if (this.late && this.said.final && !P.onGround) {
            const busy = this.trafficOnApproach().some(a => a.pos.z < P.pos.z && a.pos.z > fld.south - 1500 && Math.abs(a.pos.x - fld.x) < 400 && a.pos.y < fld.elev + 30);
            if (!busy) { this.late = false; this.tx('Tower', 'runway three-six, cleared to land.', this.recover); }
          }
          if (P.onGround && P.V < 25 && this.said.final) this.once('vacate', () => { this.tx('Tower', 'vacate left at the next taxiway, contact Ground ' + freqWords(FREQ.gnd) + '. Welcome back.', this.recover); this.phase = 'done'; });
          // a touch-and-go puts the pilot back in the circuit
          if (this.said.final && !P.onGround && agl > 150 && P.vel.y > 0 && this.since('final') > 20) { delete this.said.final; delete this.said.vacate; }
          if (fld.dist > 20000) { this.phase = 'enroute'; delete this.said.twrC; delete this.said.appC; delete this.said.toTwr; delete this.said.final; }
          break;
        }
      }
    }
    dispose() { this.traffic.forEach(a => a.remove(this.f.world.scene)); this.traffic = []; this.tx = null; }
  }
  W.ATC = ATC;
})();

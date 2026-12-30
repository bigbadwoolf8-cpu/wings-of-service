// Ground and sea forces that move and fight back: convoys on the road, SAMs that shoot and relocate,
// warships that manoeuvre and defend themselves, and attack helicopters over the battlefield.
'use strict';
(function () {
  const W = window.WOS;
  const T = THREE;
  const rnd = (a, b) => a + Math.random() * (b - a);
  const pick = a => a[Math.floor(Math.random() * a.length)];
  const clamp = W.clamp;
  const SX = v => v * (W.SEA || 1);
  const COL = () => W.HUDCOL;

  // ---------------- tracers shared by convoys, ships and helicopters ----------------
  function tracer(f, a, b, col) {
    const F = W.Forces; if (!F.tmat) F.tmat = new T.LineBasicMaterial({ color: 0xffd27a, transparent: true, opacity: 0.9 });
    const l = new T.Line(new T.BufferGeometry().setFromPoints([a, b]), col ? new T.LineBasicMaterial({ color: col }) : F.tmat);
    f.world.scene.add(l); F.lines.push({ l, t: 0.22 });
  }
  // a gun firing at the player: tracers toward the lead point, a hit chance inside the kill radius
  function gunAt(f, from, range, rate, dt, kill) {
    // joined co-op players in reach take fire too (their damage is sent to their machine)
    if (W.Net && f.net) W.Net.targets(f).forEach(p => {
      const d = from.distanceTo(p.pos); if (d > range || Math.random() > dt * rate) return;
      const aim = p.pos.clone().add(new T.Vector3(rnd(-60, 60), rnd(-40, 40), rnd(-60, 60)).multiplyScalar(d / range));
      tracer(f, from.clone(), from.clone().lerp(aim, 0.7));
      if (aim.distanceTo(p.pos) < (kill || 45)) W.Net.send({ t: 'dmg', to: p.netId, kind: 'gun', by: -1, who: 'ground fire' });
    });
    const P = f.plane; if (P.crashed) return;
    const d = from.distanceTo(P.pos); if (d > range || Math.random() > dt * rate) return;
    const aim = P.pos.clone().addScaledVector(P.vel, d / 1000).add(new T.Vector3(rnd(-60, 60), rnd(-40, 40), rnd(-60, 60)).multiplyScalar(d / range));
    tracer(f, from.clone(), from.clone().lerp(aim, 0.7));
    if (aim.distanceTo(P.pos) < (kill || 45) && !f.ctx.simulatedWeapons) { W.Damage.hit(f, 'flak'); if (W.DamageFX) W.DamageFX.hit(f, f.playerTarget(), 'gun', P.pos.clone()); f.hud.message('Taking ground fire!', COL().RED, 1.5); }
  }

  // ---------------- convoy: trucks with an AAA escort driving along a road ----------------
  class Convoy {
    constructor(ctx, path, o) {
      o = o || {};
      this.ctx = ctx; this.path = path; this.seg = 0; this.u = 0; this.speed = o.speed || 11; this.scatter = false; this.arrived = false;
      this.units = [];
      const n = o.n || 7;
      for (let i = 0; i < n; i++) {
        const kind = i === 2 || i === n - 2 ? 'vehicle' : 'truck';
        const t = ctx.target(kind, path[0].x, path[0].z, { label: 'CONVOY', health: kind === 'truck' ? 30 : 45, marker: i === 0 || o.markAll });
        t.convoy = this; t.lag = i * 38; t.side = (i % 2 ? 1 : -1) * rnd(8, 30);
        if (i === 2 || i === n - 2) t.isAAA = true;
        this.units.push(t);
      }
      this.dist = 0; this.len = 0; this.segL = [];
      for (let i = 1; i < path.length; i++) { const l = path[i].distanceTo(path[i - 1]); this.segL.push(l); this.len += l; }
      this.place();
    }
    at(s) {
      s = clamp(s, 0, this.len);
      let i = 0; while (i < this.segL.length - 1 && s > this.segL[i]) { s -= this.segL[i]; i++; }
      const a = this.path[i], b = this.path[i + 1] || a, k = this.segL[i] ? s / this.segL[i] : 0;
      return { p: a.clone().lerp(b, k), dir: b.clone().sub(a).setY(0).normalize() };
    }
    place() {
      const w = this.ctx.world;
      this.units.forEach(t => {
        if (!t.alive) return;
        const q = this.at(this.dist - t.lag); const side = new T.Vector3(-q.dir.z, 0, q.dir.x);
        const off = this.scatter ? t.side * 3 : 0;
        const p = q.p.addScaledVector(side, off);
        const y = w.groundHeight(p.x, p.z);
        t.mesh.position.set(p.x, y, p.z); t.mesh.rotation.y = Math.atan2(-q.dir.x, -q.dir.z);
        t.pos.set(p.x, y + 2, p.z);
      });
    }
    alive() { return this.units.filter(t => t.alive).length; }
    update(f, dt) {
      if (this.arrived) return;
      const lost = this.units.length - this.alive();
      if (lost && !this.scatter) { this.scatter = true; this.speed *= 1.6; if (this.ctx.say) this.ctx.say('The convoy is scattering. Hit them before they reach cover.', false, 'awacs'); }
      const close = f.plane.pos.distanceTo(this.units[0].pos) < 40000;
      this.dist += this.speed * dt * (close ? 1 : 0.6);
      if (this.dist - this.units[this.units.length - 1].lag >= this.len) this.arrived = true;
      this.place();
      this.units.forEach(t => { if (t.alive && t.isAAA) gunAt(f, t.pos.clone().add(new T.Vector3(0, 3, 0)), 3000, 3.5, dt, 50); });
    }
  }

  // ---------------- warship: zig-zags at speed, SAM and close-in gun ----------------
  function shipAI(f, t, dt) {
    const P = f.plane, d = t.pos.distanceTo(P.pos);
    if (!t.sea) t.sea = { spd: 4, hdg: t.mesh.rotation.y, base: t.mesh.rotation.y, cd: rnd(4, 10), t: rnd(0, 40) };
    const s = t.sea; s.t += dt;
    const alert = d < 26000;
    s.spd += clamp((alert ? 15 : 5) - s.spd, -dt * 0.4, dt * 0.4);
    // zig-zag: swing the course 35 degrees each way every 40 s when the attack is close
    const want = s.base + (alert ? Math.sin(s.t / 40 * Math.PI * 2) * 0.6 : 0);
    s.hdg += clamp(want - s.hdg, -dt * 0.03, dt * 0.03);
    const dir = new T.Vector3(-Math.sin(s.hdg), 0, -Math.cos(s.hdg));
    t.mesh.position.addScaledVector(dir, s.spd * dt); t.mesh.rotation.y = s.hdg;
    t.mesh.rotation.z = Math.sin(s.t * 0.7) * 0.02 + (s.hdg - want) * 0.5; // heel in the turn
    t.pos.set(t.mesh.position.x, 2, t.mesh.position.z);
    const agl = P.pos.y - Math.max(0, f.world.groundHeight(P.pos.x, P.pos.z));
    if (t.samShip) {
      s.cd -= dt;
      // the nearest player in the ship's SAM envelope
      let tgt = f.playerTarget(), td = d, tagl = agl;
      if (W.Net && f.net) W.Net.targets(f).forEach(p => { const dd = t.pos.distanceTo(p.pos), pa = p.pos.y - Math.max(0, f.world.groundHeight(p.pos.x, p.pos.z)); if (pa > 25 && (dd < td || P.crashed || tagl <= 25)) { tgt = p; td = dd; tagl = pa; } });
      if (tgt !== f.playerTarget() && alert && td < 16000 && s.cd <= 0) {
        s.cd = rnd(16, 24);
        const launcher = { pos: t.pos.clone().add(new T.Vector3(0, 14, 0)), vel: new T.Vector3(0, 50, 0), fwd: new T.Vector3(0, 1, 0), up: new T.Vector3(1, 0, 0), hostileOwner: true, hostile: true };
        W.EW.launch(f, launcher, tgt, 'rad', { agility: 2.4, hostile: true, launcher: t });
      }
      if (alert && d < 16000 && agl > 25 && s.cd <= 0 && !P.crashed) {
        s.cd = rnd(16, 24);
        const launcher = { pos: t.pos.clone().add(new T.Vector3(0, 14, 0)), vel: new T.Vector3(0, 50, 0), fwd: new T.Vector3(0, 1, 0), up: new T.Vector3(1, 0, 0), hostileOwner: true };
        W.EW.launch(f, launcher, f.playerTarget(), 'rad', { agility: 2.4, hostile: true, launcher: t });
        f.ctx.say('Ship launching SAMs! Chaff, chaff!', true);
        f.ctx.extra.samLaunches = (f.ctx.extra.samLaunches || 0) + 1;
      }
    }
    gunAt(f, t.pos.clone().add(new T.Vector3(0, 12, 0)), 2600, 9, dt, 40);
    if (t.wake === undefined && f.world.puff) t.wake = 0;
    if (alert && f.world.puff && Math.random() < dt * 2) { const p = t.pos.clone().addScaledVector(dir, -40); p.y = 0.5; f.world.puff(p, 0xeef3f5, 6, 3); }
  }

  // ---------------- attack helicopter ----------------
  function heloModel(hostile) {
    const g = new T.Group();
    const body = new T.MeshStandardMaterial({ color: hostile ? 0x4d5442 : 0x5a6470, roughness: 0.7, metalness: 0.2 });
    const dark = new T.MeshStandardMaterial({ color: 0x1b1e21, roughness: 0.5 });
    const glass = new T.MeshStandardMaterial({ color: 0x223040, roughness: 0.1, metalness: 0.6 });
    const fus = new T.Mesh(new T.CapsuleGeometry(0.9, 6.5, 4, 10), body); fus.rotation.x = Math.PI / 2; g.add(fus);
    const can = new T.Mesh(new T.SphereGeometry(0.85, 10, 8, 0, Math.PI * 2, 0, Math.PI / 2), glass); can.position.set(0, 0.55, -2.4); can.scale.set(0.9, 0.9, 1.9); g.add(can);
    const boom = new T.Mesh(new T.CylinderGeometry(0.22, 0.45, 7.5, 8), body); boom.rotation.x = Math.PI / 2; boom.position.set(0, 0.3, 6.4); g.add(boom);
    const fin = new T.Mesh(new T.BoxGeometry(0.12, 2.1, 1.1), body); fin.position.set(0, 1.2, 9.8); fin.rotation.x = -0.35; g.add(fin);
    const tp = new T.Mesh(new T.BoxGeometry(2.4, 0.08, 0.6), body); tp.position.set(0, 0.35, 8.8); g.add(tp);
    const stub = new T.Mesh(new T.BoxGeometry(4.4, 0.16, 0.9), body); stub.position.set(0, -0.2, -0.2); g.add(stub);
    [-1.9, 1.9].forEach(x => { const pod = new T.Mesh(new T.CylinderGeometry(0.28, 0.28, 1.8, 8), dark); pod.rotation.x = Math.PI / 2; pod.position.set(x, -0.5, -0.3); g.add(pod); });
    const mast = new T.Mesh(new T.CylinderGeometry(0.18, 0.25, 0.9, 8), dark); mast.position.set(0, 1.3, -0.3); g.add(mast);
    const rotor = new T.Group(); rotor.position.set(0, 1.8, -0.3);
    for (let i = 0; i < 4; i++) { const b = new T.Mesh(new T.BoxGeometry(0.4, 0.05, 7.2), dark); b.position.z = 3.6; const arm = new T.Group(); arm.rotation.y = i * Math.PI / 2; arm.add(b); rotor.add(arm); }
    const disc = new T.Mesh(new T.CircleGeometry(7.2, 32), new T.MeshBasicMaterial({ color: 0x222222, transparent: true, opacity: 0.12, depthWrite: false, side: T.DoubleSide }));
    disc.rotation.x = -Math.PI / 2; rotor.add(disc); g.add(rotor);
    const tr = new T.Group(); tr.position.set(0.25, 1.6, 10.2);
    [0, 1].forEach(i => { const b = new T.Mesh(new T.BoxGeometry(0.05, 1.6, 0.18), dark); b.rotation.x = i * Math.PI / 2; tr.add(b); });
    g.add(tr);
    g.traverse(m => { if (m.isMesh) m.castShadow = true; });
    g.userData.length = 15; g.userData.span = 4.4; g.userData.rotors = [rotor, tr];
    return g;
  }
  W.AC.HELO_AI = { id: 'HELO_AI', name: 'Attack helicopter', role: 'attack', shape: 'helo', vmax: 80, vs: 0, roll: 60, g: 3, aam: 2, guns: true };
  function helo(ctx, centre, o) {
    o = o || {};
    const f = ctx.f, hostile = o.hostile !== false;
    const model = heloModel(hostile);
    const a = new W.AIPlane(W.AC.HELO_AI, model, ctx.world.scene);
    a.isHelo = true; a.hostile = hostile; a.hostileOwner = hostile; a.health = 60; a.radius = 6;
    a.speed = 45; a.turnRate = 16; a.hdg = rnd(0, 360);
    a.pos.copy(centre).add(new T.Vector3(rnd(-1500, 1500), 0, rnd(-1500, 1500)));
    a.pos.y = ctx.world.groundHeight(a.pos.x, a.pos.z) + 70;
    a.home = centre.clone(); a.wp = null; a.fireCd = rnd(5, 12); a.mslCd = rnd(20, 40); a.srm = 2;
    const sync = a.sync.bind(a);
    a.sync = function () { sync(); const r = this.model.userData.rotors; if (r) { r[0].rotation.y += 0.9; r[1].rotation.x += 1.3; } };
    a.update = function (dt) {
      const w = ctx.world, P = f.plane;
      if (!this.wp || this.pos.distanceTo(this.wp) < 250) { this.wp = this.home.clone().add(new T.Vector3(rnd(-2500, 2500), 0, rnd(-2500, 2500))); }
      const gh = w.groundHeight(this.pos.x, this.pos.z);
      this.wp.y = Math.max(gh, w.groundHeight(this.wp.x, this.wp.z)) + 60;
      const dP = this.pos.distanceTo(P.pos);
      // a helicopter that sees a fast jet close by drops to the trees and turns away
      const threat = dP < 3500 && !P.crashed;
      const goal = threat ? this.pos.clone().add(this.pos.clone().sub(P.pos).setY(0).normalize().multiplyScalar(800)) : this.wp;
      this.flyToward(goal, threat ? 70 : 45, dt, 20);
      this.pitch = clamp(-(this.speed - 30) * 0.15, -10, 0); // nose down to fly forward
      this.pos.y += clamp(gh + (threat ? 35 : 60) - this.pos.y, -8 * dt, 8 * dt);
      if (!this.hostile) return;
      // rockets and gun on the friendly line
      this.fireCd -= dt;
      if (this.fireCd <= 0) {
        this.fireCd = rnd(6, 14);
        const tg = f.targets.filter(t => t.alive && t.friendlyGround && t.pos.distanceTo(this.pos) < 4000);
        if (tg.length) { const t = pick(tg); tracer(f, this.pos.clone(), t.pos.clone(), 0xffa040); w.explosion(t.pos.clone().add(new T.Vector3(rnd(-25, 25), 0, rnd(-25, 25))), 0.45); }
      }
      // a short-range IR missile at a slow, close player
      this.mslCd -= dt;
      if (this.srm > 0 && this.mslCd <= 0 && dP < 4000 && P.V < 160 && !P.crashed) {
        const to = P.pos.clone().sub(this.pos).normalize();
        if (to.dot(this.fwd) > 0.5) { this.srm--; this.mslCd = 25; W.EW.launch(f, this, f.playerTarget(), 'ir', { agility: 1.6, hostile: true }); ctx.say('Missile launch from a helicopter!', true, 'awacs'); }
      }
      if (dP < 1500 && to2(this, P) > 0.85) gunAt(f, this.pos.clone(), 1500, 3, dt, 30);
    };
    function to2(h, P) { return P.pos.clone().sub(h.pos).normalize().dot(h.fwd); }
    a.sync();
    f.ais.push(a);
    a.marker = ctx.marker(() => a.alive ? a.pos : null, hostile ? 'HELO' : 'FRIENDLY HELO', hostile ? 'bandit' : 'friend', hostile ? COL().RED : COL().CYAN);
    wrapKill(ctx);
    return a;
  }
  // helicopters, convoys and escorts do not count toward the mission's own target tally
  // (the mission's own callbacks are copied onto the context after setup, so the wrap waits for the first frame)
  function wrapKill(ctx) { ctx._needKillWrap = true; }
  function doWrap(ctx) {
    if (ctx._forcesWrap) return; ctx._forcesWrap = true;
    const dflt = ctx.onKill;
    ctx.onKill = function (t, kind, owner) {
      if (t.isHelo) { ctx.extra.heloKills = (ctx.extra.heloKills || 0) + 1; ctx.extra.airKills = (ctx.extra.airKills || 0) + 1; ctx.say('Helicopter down!'); ctx.prec(85, 0.4); ctx.objScore += 3; return; }
      if (t.escortOnly) { ctx.extra.escortKills = (ctx.extra.escortKills || 0) + 1; return; }
      return dflt ? dflt.call(ctx, t, kind, owner) : undefined;
    };
  }

  // ---------------- SAM sites that shoot and scoot ----------------
  function mobileSams(f, dt) {
    const ctx = f.ctx; if (!ctx || !ctx.threats) return;
    ctx.threats.forEach(th => {
      if (!th.site.alive || th.mobile === false) return;
      if (th.mobile === undefined) th.mobile = !!(ctx.f.opts.mission && ctx.f.opts.mission.mobileSams) || Math.random() < 0.5;
      if (!th.mobile) return;
      th._shots = th._shots || 0;
      if (th._lcd !== undefined && th.cooldown > th._lcd + 5) th._shots++;
      th._lcd = th.cooldown;
      if (!th.move && (th._shots >= 2 || (th._clock = (th._clock || rnd(0, 120)) + dt) > 260)) {
        th._shots = 0; th._clock = 0;
        const a = rnd(0, Math.PI * 2), r = rnd(1800, 3500);
        const to = th.pos.clone().add(new T.Vector3(Math.cos(a) * r, 0, Math.sin(a) * r));
        th.move = { to, r0: th.radius }; th.radius = 0; th.exposure = 0; th.site.relocating = true;
        if (f.plane.pos.distanceTo(th.pos) < 45000) ctx.say('That SAM has shut down its radar and is moving.', false, 'awacs');
      }
      if (th.move) {
        const d = th.move.to.clone().sub(th.pos).setY(0); const L = d.length();
        const step = Math.min(L, 9 * dt);
        if (L > 1) d.multiplyScalar(step / L); th.pos.x += d.x; th.pos.z += d.z;
        const y = f.world.groundHeight(th.pos.x, th.pos.z); th.pos.y = y + 2;
        if (th.site.mesh) { th.site.mesh.position.set(th.pos.x, y, th.pos.z); th.site.mesh.rotation.y = Math.atan2(-d.x, -d.z); }
        if (L < 2) { th.radius = th.move.r0; th.move = null; th.site.relocating = false; th.cooldown = 10; if (f.plane.pos.distanceTo(th.pos) < 45000) ctx.say('SAM radar is back up at a new position.', false, 'awacs'); }
      }
    });
  }

  W.Forces = {
    lines: [], convoys: [],
    Convoy, helo, heloModel,
    convoy(ctx, path, o) { const c = new Convoy(ctx, path, o); this.convoys.push(c); return c; },
    helos(ctx, centre, n, o) { const l = []; for (let i = 0; i < n; i++) l.push(helo(ctx, centre, o)); return l; },
    // a road for a convoy: from far behind the enemy line toward the front, following valleys loosely
    road(world, from, to, n) {
      const pts = [], dir = to.clone().sub(from), side = new T.Vector3(-dir.z, 0, dir.x).normalize();
      for (let i = 0; i <= n; i++) {
        const k = i / n, p = from.clone().lerp(to, k).addScaledVector(side, Math.sin(k * 7.3) * 900 + rnd(-200, 200));
        // nudge to lower ground nearby so the road keeps to the valley floor
        let best = p, bh = world.groundHeight(p.x, p.z);
        for (let j = 0; j < 6; j++) { const q = p.clone().addScaledVector(side, (j - 2.5) * 350); const h = world.groundHeight(q.x, q.z); if (h < bh && h > 0.5) { bh = h; best = q; } }
        pts.push(best);
      }
      return pts;
    },
    reset() { this.convoys = []; this.lines.forEach(L => L.l.parent && L.l.parent.remove(L.l)); this.lines = []; },
    update(f, dt) {
      for (let i = this.lines.length - 1; i >= 0; i--) { const L = this.lines[i]; L.t -= dt; if (L.t <= 0) { if (L.l.parent) L.l.parent.remove(L.l); L.l.geometry.dispose(); this.lines.splice(i, 1); } }
      if (!f.ctx) return;
      if (f.ctx._needKillWrap) doWrap(f.ctx);
      this.convoys.forEach(c => c.update(f, dt));
      (f.targets || []).forEach(t => { if (t.alive && t.kind === 'ship' && t.hostile && t.warship) shipAI(f, t, dt); });
      mobileSams(f, dt);
    }
  };

  // ---------------- attack helicopters join every ground battle ----------------
  {
    const GB = W.GroundBattle;
    W.GroundBattle = class extends GB {
      constructor(ctx, cx, cz, o) {
        super(ctx, cx, cz, o);
        if (!o || o.helos !== false) {
          const lvl = (ctx.f.opts.mission && ctx.f.opts.mission.lvl) || 0;
          const C = W.Campaign ? W.Campaign.scale() : { air: 1 };
          const n = clamp(Math.round((1 + (lvl >= 4 ? 1 : 0)) * C.air), 1, 3);
          const behind = this.c.clone().addScaledVector(this.f, 1800);
          this.helos = W.Forces.helos(ctx, behind, n);
          // a friendly helicopter pair works the friendly side
          W.Forces.helos(ctx, this.c.clone().addScaledVector(this.f, -2200), 1, { hostile: false });
        }
      }
    };
  }

  // =====================================================================
  //  NEW MISSIONS: convoy interdiction and maritime strike on a manoeuvring surface group
  // =====================================================================
  const GEN = W.MISSION_GEN;
  function baseOf(ctx) { return ctx.carrier ? ctx.carrier.pos.clone() : new T.Vector3(0, 0, 0); }
  function recover(ctx, dt) { return W.recovery ? W.recovery(ctx, null, dt) : false; }
  GEN.interdict = function (ac, lvl) {
    const CS = W.Campaign ? W.Campaign.scale() : { sam: 1, ground: 1 };
    const n = clamp(Math.round(7 * CS.ground), 5, 9);
    const dist = 42000;
    const dir = new T.Vector3(-SX(0.45), 0, -0.9).normalize(), side = new T.Vector3(-dir.z, 0, dir.x);
    const plan = { from: dir.clone().multiplyScalar(dist * 1.25).addScaledVector(side, 9000), to: dir.clone().multiplyScalar(dist * 0.7).addScaledVector(side, -6000), sams: [] };
    plan.target = plan.from.clone().lerp(plan.to, 0.35);
    const nS = clamp(Math.round((1 + Math.floor(lvl / 3)) * CS.sam), 1, 3);
    for (let i = 0; i < nS; i++) plan.sams.push({ p: plan.from.clone().lerp(plan.to, 0.2 + i * 0.3).addScaledVector(side, (i % 2 ? 1 : -1) * rnd(3000, 6000)), r: 8000 + lvl * 400 });
    const need = n - 2;
    return W.missionBase({
      kind: 'interdict', name: 'Convoy interdiction', plan, lvl, mobileSams: true,
      brief: 'A supply convoy of ' + n + ' vehicles is moving toward the front. Stop at least ' + need + ' of them before they reach the front line. Mobile SAMs cover the road and the convoy has its own anti-aircraft guns.',
      tips: ['The convoy speeds up and scatters once it is hit: strike the lead and the tail first.', 'Keep above 1,000 m until you roll in; the AAA reaches about 3 km.', 'SAMs that relocate go quiet for a minute. That is your window.'],
      carrier: ac.carrier, start: ac.carrier ? 'carrier' : 'runway',
      setup(ctx) {
        ctx.title = 'Interdiction'; ctx.mapRange = 60000; W.Radio.start(ctx, { awacs: true });
        const base = baseOf(ctx);
        const road = W.Forces.road(ctx.world, base.clone().add(plan.from), base.clone().add(plan.to), 14);
        ctx.state.cv = W.Forces.convoy(ctx, road, { n });
        ctx.state.k = 0; ctx.state.n = n;
        plan.sams.forEach(sm => ctx.threat(base.x + sm.p.x, base.z + sm.p.z, sm.r));
        if (ctx.f.ammo.bombs < 4 && ac.bombs) ctx.f.ammo.bombs = Math.max(ctx.f.ammo.bombs, 4);
        ctx.f.weaponSel = ctx.f.ammo.bombs > 0 ? 'bomb' : 'gun';
        ctx.o1 = ctx.obj('Stop the convoy (0/' + need + ')', 80);
        if (W.wingmenFor && W.wingmenFor(ac, lvl) && W.Wingmen) new W.Wingmen(ctx, W.wingmenFor(ac, lvl));
        ctx.o2 = ctx.obj(ac.carrier ? 'Recover aboard the ship' : 'Return to base and land', 20);
      },
      update(ctx, dt) {
        ctx.updateThreats(dt); if (ctx.wingmen) ctx.wingmen.update(dt);
        const S = ctx.state, cv = S.cv;
        if (cv.arrived && S.k < need && !S.lost) { S.lost = true; ctx.say('The convoy has reached the front. Supplies are through.', true); ctx.canEndEarly = true; }
        if (S.k >= need && recover(ctx, dt)) { ctx.done(ctx.o2); ctx.complete('Convoy stopped'); }
        if (S.lost && recover(ctx, dt)) ctx.fail('The convoy got through');
        if (ctx.time > 3000) ctx.fail('Mission time expired');
      },
      onKill(ctx, t) {
        if (t.kind === 'sam') { ctx.extra.samKills = (ctx.extra.samKills || 0) + 1; ctx.say('SAM destroyed.'); return; }
        if (!t.convoy) return;
        const S = ctx.state; S.k++; ctx.objScore += 80 / need * (S.k <= need ? 1 : 0); ctx.o1.text = 'Stop the convoy (' + Math.min(S.k, need) + '/' + need + ')';
        if (S.k === need) { ctx.o1.done = true; ctx.canEndEarly = true; ctx.say('Convoy stopped. Good work, RTB.'); }
      },
      onTouchdown(ctx, td) { if (ctx.state.k >= need) { const g = ctx.gradeLanding(td); ctx.prec(g.v, 2); ctx.note('Landing: ' + g.text); } }
    });
  };
  GEN.antiship = function (ac, lvl) {
    const n = 3;
    const plan = { target: new T.Vector3(SX(52000), 0, 18000), sams: [] };
    plan.sams.push({ p: plan.target.clone(), r: 16000 });
    return W.missionBase({
      kind: 'antiship', name: 'Maritime strike', plan, lvl,
      brief: 'A surface group of ' + n + ' warships is heading for the coast. Sink at least two. The ships manoeuvre hard, the destroyer carries SAMs out to 16 km and every ship has a close-in gun.',
      tips: ['Stay below 25 m to slip under the destroyer\'s SAM radar, then pop up to release.', 'The close-in guns reach about 2.5 km: release and turn away before then.', 'Ships zig-zag once they see you; lead the target with unguided bombs.'],
      carrier: ac.carrier, start: ac.carrier ? 'carrier' : 'runway',
      setup(ctx) {
        ctx.title = 'Maritime strike'; ctx.mapRange = 70000; W.Radio.start(ctx, { awacs: true });
        const base = baseOf(ctx), c = base.clone().add(plan.target);
        ctx.state.k = 0; ctx.state.n = 2;
        for (let i = 0; i < n; i++) {
          const t = ctx.target('ship', c.x + (i - 1) * 900, c.z + (i % 2) * 700, { label: i === 1 ? 'DESTROYER' : 'FRIGATE', health: i === 1 ? 420 : 300, rot: Math.atan2(-(base.x - c.x), -(base.z - c.z)) });
          t.warship = true; t.samShip = i === 1;
        }
        if (ctx.f.ammo.bombs < 4 && ac.bombs) ctx.f.ammo.bombs = Math.max(ctx.f.ammo.bombs, 4);
        ctx.f.weaponSel = ctx.f.ammo.bombs > 0 ? 'bomb' : (ctx.f.ammo.aam ? 'aam' : 'gun');
        ctx.o1 = ctx.obj('Sink two warships (0/2)', 80);
        ctx.o2 = ctx.obj(ac.carrier ? 'Recover aboard the ship' : 'Return to base and land', 20);
      },
      update(ctx, dt) {
        if (ctx.state.k >= 2 && recover(ctx, dt)) { ctx.done(ctx.o2); ctx.complete('Surface group defeated'); }
        if (ctx.time > 3000) ctx.fail('Mission time expired');
      },
      onKill(ctx, t) {
        if (t.kind !== 'ship') return;
        const S = ctx.state; S.k++; ctx.extra.shipKills = S.k; ctx.objScore += S.k <= 2 ? 40 : 5; ctx.o1.text = 'Sink two warships (' + Math.min(2, S.k) + '/2)';
        ctx.say(t.samShip ? 'The destroyer is going down!' : 'Frigate hit and sinking!');
        if (S.k === 2) { ctx.o1.done = true; ctx.canEndEarly = true; ctx.say('Surface group broken up. RTB.'); }
      },
      onTouchdown(ctx, td) { if (ctx.state.k >= 2) { const g = ctx.gradeLanding(td); ctx.prec(g.v, 2); ctx.note('Landing: ' + g.text); } }
    });
  };
  {
    const orig = W.missionsForAircraft;
    W.missionsForAircraft = function (ac) {
      const l = orig(ac).slice();
      if (ac.bombs && (ac.role === 'strike' || ac.role === 'attack' || ac.role === 'fighter')) l.push('interdict');
      if (ac.bombs && (ac.carrier || ac.role === 'maritime' || ac.role === 'strike' || ac.role === 'bomber')) l.push('antiship');
      return l;
    };
    const origMake = W.makeMission;
    W.makeMission = function (kind, ac, lvl) {
      if (kind === 'interdict') return GEN.interdict(ac, lvl);
      if (kind === 'antiship') return GEN.antiship(ac, lvl);
      return origMake(kind, ac, lvl);
    };
  }
})();

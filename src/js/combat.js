// Combat systems: flight-model mode and pilot physiology (G-LOC, blackout, redout), damage to
// individual aircraft systems, countermeasures and missile seekers (flares, chaff, notching, cloud
// and sun for IR), radar warning receiver, own radar and datalink, AWACS calls, radio chatter,
// warning voice, wingman orders and the communications menu, hostile fighter behaviour, rain,
// lightning and canopy effects.
'use strict';
(function () {
  const W = window.WOS;
  const T = THREE;
  const D2R = Math.PI / 180, R2D = 180 / Math.PI, G = 9.81;
  const clamp = W.clamp;
  const rnd = (a, b) => a + Math.random() * (b - a);
  const pick = a => a[Math.floor(Math.random() * a.length)];
  const COL = () => W.HUDCOL;
  const sim = f => (f.settings && f.settings.flightModel) === 'sim';

  // =====================================================================
  //  AIRCRAFT SYSTEMS AND DAMAGE
  // =====================================================================
  W.newSystems = function (ac) {
    return { hyd: 1, hydLeak: 0, elev: 1, ail: 1, rud: 1, rollBias: 0, engines: Math.max(1, ac.engines || 1), engOut: 0, engDead: 0, fire: 0, fireT: 0, bottles: 2, extT: 0, relightT: 0, radar: true, leak: 0, gearBlown: false, hits: 0, canopy: 0 };
  };
  // control effectiveness and thrust used by the flight model
  W.sysFactors = function (P) {
    const S = P.sys; if (!S) return { elev: 1, ail: 1, rud: 1, thrust: 1, bias: 0 };
    const arc = P.fm !== 'sim';
    let hk = S.hyd > 0.35 ? 1 : (P.fbw ? 0.3 : 0.45) + S.hyd; // manual reversion / backup
    const soft = v => arc ? 0.6 + 0.4 * v : v;
    const thrust = Math.max(0, 1 - S.engOut / S.engines);
    return { elev: soft(S.elev * hk), ail: soft(S.ail * hk), rud: soft(S.rud * hk), thrust: arc && S.engines === 1 && S.engDead && !S.fire ? 0.45 : thrust, bias: S.rollBias * (arc ? 0.35 : 1) };
  };
  const CAUTIONS = {
    hyd(S) { S.hydLeak = Math.max(S.hydLeak, rnd(0.015, 0.04)); S.hyd = Math.max(0, S.hyd - 0.2); return 'HYDRAULIC LEAK'; },
    elev(S) { S.elev = Math.max(0.25, S.elev - 0.3); return 'ELEVATOR DAMAGE'; },
    ail(S) { S.ail = Math.max(0.25, S.ail - 0.3); S.rollBias += (Math.random() < 0.5 ? -1 : 1) * rnd(0.04, 0.09); return 'AILERON DAMAGE'; },
    rud(S) { S.rud = Math.max(0.1, S.rud - 0.45); return 'RUDDER DAMAGE'; },
    radar(S) { S.radar = false; return 'RADAR FAILURE'; },
    leak(S) { S.leak = Math.max(S.leak, rnd(0.0012, 0.003)); return 'FUEL LEAK'; },
    fire(S) { if (S.engOut >= S.engines) return null; S.fire = 1; S.fireT = 0; return 'ENGINE FIRE'; },
    canopy(S) { S.canopy = Math.min(3, S.canopy + 1); return null; }
  };
  W.Damage = {
    hit(f, kind) {
      const P = f.plane, S = P.sys;
      const arc = !sim(f);
      const dmg = kind === 'gun' ? (arc ? 2.5 : 3.5) : kind === 'flak' ? (arc ? 3 : 5) : (arc ? 38 : 48);
      P.health -= dmg; S.hits++;
      const n = kind === 'missile' ? 2 + (Math.random() < 0.4 ? 1 : 0) : (Math.random() < (kind === 'flak' ? 0.16 : 0.07) ? 1 : 0);
      const keys = ['hyd', 'elev', 'ail', 'rud', 'radar', 'leak', 'canopy'];
      const out = [];
      if (kind === 'missile' && Math.random() < 0.45) { const c = CAUTIONS.fire(S); if (c) out.push(c); }
      else if (kind !== 'missile' && Math.random() < 0.03) { const c = CAUTIONS.fire(S); if (c) out.push(c); }
      for (let i = 0; i < n; i++) { const c = CAUTIONS[pick(keys)](S); if (c) out.push(c); }
      out.forEach(c => { f.hud.message(c, COL().RED, 4); if (W.Betty) W.Betty.say(f, c === 'ENGINE FIRE' ? 'Engine fire' : c === 'HYDRAULIC LEAK' ? 'Hydraulics' : 'Warning, warning', c === 'ENGINE FIRE' ? 'fire' : 'dmg'); });
      if (S.fire && out.indexOf('ENGINE FIRE') >= 0) f.ctx.say('Engine fire! Pull the fire handle (' + W.keyName('fireHandle') + ').', true);
    },
    // fire handle: shuts down the burning engine and fires a bottle; with no fire it tries a relight
    fireHandle(f) {
      const P = f.plane, S = P.sys; if (!S || P.crashed) return;
      if (S.fire) {
        if (S.bottles <= 0) { f.hud.message('No extinguisher bottles left', COL().RED, 3); return; }
        if (!S.fireShut) { S.engOut = Math.min(S.engines, S.engOut + 1); S.fireShut = true; }
        S.bottles--; S.extT = 2.2; W.audio.burst(0.6, 0.4, 900);
        f.hud.message('Fire handle pulled: engine shut down, bottle ' + (2 - S.bottles) + ' discharged', COL().AMBER, 4);
        return;
      }
      if (S.engOut > S.engDead && S.relightT <= 0) {
        if (P.V < P.ac.vs * 1.3) { f.hud.message('Too slow to relight: get above ' + Math.round(P.ac.vs * 1.3 * 1.94) + ' kt', COL().AMBER, 3); return; }
        S.relightT = 8; f.hud.message('Relight attempt…', COL().CYAN, 3);
        return;
      }
      f.hud.message(S.engOut ? 'Engine damaged beyond relight' : 'No fire: engines normal', COL().CYAN, 2);
    },
    update(f, dt) {
      const P = f.plane, S = P.sys; if (!S || P.crashed || f.ended) return;
      if (S.hydLeak > 0 && S.hyd > 0) { S.hyd = Math.max(0, S.hyd - S.hydLeak * dt); if (S.hyd < 0.35 && !S.hydWarn) { S.hydWarn = true; f.hud.message('HYDRAULICS FAILED: manual reversion, controls heavy', COL().RED, 5); W.Betty && W.Betty.say(f, 'Hydraulics', 'hyd'); } }
      if (S.leak) P.fuel = Math.max(0, P.fuel - S.leak * dt);
      if (S.extT > 0) { S.extT -= dt; if (S.extT <= 0 && S.fire) { if (Math.random() < 0.8) { S.fire = 0; S.engDead++; f.hud.message('Fire out. Engine is unusable', COL().GREEN, 4); f.ctx.say('Fire is out. Bring it home on what you have.', true); } else f.hud.message('Fire still burning: pull the handle again', COL().RED, 4); } }
      if (S.fire) {
        S.fireT += dt; P.health -= (sim(f) ? 1.0 : 0.6) * dt;
        f._smokeT = (f._smokeT || 0) - dt;
        if (f._smokeT <= 0) { f._smokeT = 0.12; const p = P.pos.clone().addScaledVector(P.fwd, -(P.model.userData.length || 15) * 0.5); f.world.puff(p, Math.random() < 0.4 ? 0xff7a20 : 0x262626, 3, 2.2); }
        if (S.fireT > (sim(f) ? 45 : 75)) { P.crash('Engine fire spread to the airframe'); }
      } else if (P.health < 55) {
        f._smokeT = (f._smokeT || 0) - dt;
        if (f._smokeT <= 0) { f._smokeT = 0.25; f.world.puff(P.pos.clone().addScaledVector(P.fwd, -(P.model.userData.length || 15) * 0.5), 0x555555, 2.2, 2); }
      }
      if (S.relightT > 0) { S.relightT -= dt; if (S.relightT <= 0) { if (Math.random() < 0.75 && P.V > P.ac.vs * 1.1) { S.engOut = Math.max(S.engDead, S.engOut - 1); S.fireShut = false; f.hud.message('Relight successful', COL().GREEN, 3); } else f.hud.message('Relight failed. Try again', COL().AMBER, 3); } }
      if (P.health <= 0) P.crash('Shot down');
    },
    cautions(P) {
      const S = P.sys, l = []; if (!S) return l;
      if (S.fire) l.push(['ENG FIRE', 'red']);
      if (S.engOut) l.push([S.engines > 1 ? 'ENG OUT ' + S.engOut + '/' + S.engines : 'ENG OUT', 'red']);
      if (S.relightT > 0) l.push(['RELIGHT', 'amber']);
      if (S.hyd < 0.98) l.push(['HYD ' + Math.round(S.hyd * 100) + '%', S.hyd < 0.35 ? 'red' : 'amber']);
      if (S.elev < 1 || S.ail < 1 || S.rud < 1) l.push(['FLT CTRL', 'amber']);
      if (!S.radar) l.push(['RADAR FAIL', 'amber']);
      if (S.leak) l.push(['FUEL LEAK', 'amber']);
      return l;
    }
  };

  // =====================================================================
  //  PILOT PHYSIOLOGY (full simulation only)
  // =====================================================================
  // A tolerance store: positive g above the limit fills it, staying below drains it. Grey-out starts
  // at a third, tunnel vision follows and at full the pilot loses consciousness for several seconds.
  W.Physio = {
    update(f, dt) {
      const P = f.plane, H = f.phys = f.phys || { s: 0, red: 0, loc: 0, said: 0 };
      if (!sim(f) || f.settings.gloc === false || P.onGround || P.crashed) { H.s = Math.max(0, H.s - dt * 0.5); H.red = Math.max(0, H.red - dt); H.loc = 0; return; }
      const g = P.gLoad, suit = /fighter|strike|interceptor|attack|stealth/.test(P.ac.role) ? 7.2 : P.ac.role === 'trainer' ? 6.0 : 5.0;
      const onset = Math.max(0, (g - (H.lastG || 1)) / Math.max(dt, 1e-3)); H.lastG = g;
      if (H.loc > 0) { H.loc -= dt; H.s = Math.max(0.45, H.s - dt * 0.08); if (H.loc <= 0) { H.s = 0.55; f.hud.message('You regain consciousness', COL().AMBER, 3); } return; }
      if (g > suit) H.s += (g - suit) * 0.17 * dt * (onset > 3 ? 1.6 : 1);
      else H.s -= (suit - Math.max(g, 1)) * 0.06 * dt + 0.03 * dt;
      H.s = clamp(H.s, 0, 1.05);
      if (g < -1.8) H.red = Math.min(1, H.red + (-1.8 - g) * 0.35 * dt); else H.red = Math.max(0, H.red - dt * 0.4);
      if (H.s >= 1) { H.loc = rnd(5, 8); f.metrics.quirks.overG++; f.ctx.note('G-LOC: lost consciousness under ' + g.toFixed(1) + ' G'); }
      if (H.s > 0.5 && f.missionTime - H.said > 40) { H.said = f.missionTime; f.hud.message('Greying out: ease the pull', COL().AMBER, 2); }
    },
    blocksInput(f) { return f.phys && f.phys.loc > 0; }
  };

  // =====================================================================
  //  WARNING VOICE
  // =====================================================================
  W.Betty = {
    t: {},
    say(f, text, key) {
      if (!f || f.settings.warnVoice === false) return;
      const now = f.missionTime || 0, k = key || text;
      if (this.t[k] !== undefined && now - this.t[k] < 7 && now >= this.t[k]) return;
      this.t[k] = now;
      W.audio.say(text, true, 'betty', 3);
    },
    reset() { this.t = {}; },
    update(f, dt) {
      const P = f.plane; if (P.onGround || P.crashed || f.ended) { this.prevFuel = P.fuel; return; }
      const agl = P.pos.y - f.world.groundHeight(P.pos.x, P.pos.z);
      if (agl < 150 && P.vel.y < -12 && agl / -P.vel.y < 4) this.say(f, 'Pull up, pull up', 'pullup');
      else if (agl < 45 && !P.gear && P.vel.y < -2) this.say(f, 'Altitude, altitude', 'alt');
      if (P.stalled && P.V > 10 && !P.psm) this.say(f, 'Stall', 'stall');
      if (P.gLoad > P.ac.g + 0.3) this.say(f, 'Over G', 'og');
      if (this.prevFuel !== undefined && this.prevFuel >= 0.12 && P.fuel < 0.12) this.say(f, 'Bingo, bingo', 'bingo');
      this.prevFuel = P.fuel;
    }
  };

  // =====================================================================
  //  COUNTERMEASURES, SEEKERS, RADAR WARNING, RADAR
  // =====================================================================
  let flareMat = null;
  function flareMesh(kind) {
    if (!flareMat) {
      const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d');
      const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, 'rgba(255,255,240,1)'); gr.addColorStop(0.25, 'rgba(255,220,140,0.9)'); gr.addColorStop(1, 'rgba(255,140,40,0)');
      g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
      flareMat = new T.SpriteMaterial({ map: new T.CanvasTexture(c), blending: T.AdditiveBlending, depthWrite: false, transparent: true });
    }
    if (kind === 'chaff') return null;
    const s = new T.Sprite(flareMat); s.scale.setScalar(9); return s;
  }
  W.EW = {
    // per sortie set-up: counts, radar state, emitters
    init(f) {
      const ac = f.opts.ac, lo = f.loadout || {};
      f.cm = { flares: lo.flares !== undefined ? lo.flares : (ac.role === 'trainer' ? 0 : 30), chaff: lo.chaff !== undefined ? lo.chaff : (ac.role === 'trainer' ? 0 : 30) };
      f.radarOn = !!(ac.aam || /fighter|interceptor|strike|attack|awacs|maritime/.test(ac.role));
      f.hasRadar = f.radarOn;
      f.rwr = []; f.rwrLaunch = false; f.decoys = []; this.prevStates = new Map();
      f.weapons.decoys = f.decoys;
      f.weapons.seek = (m, dt) => this.seek(f, m, dt);
    },
    toggleRadar(f) {
      if (!f.hasRadar) return f.hud.message('This aircraft has no search radar', COL().AMBER, 2);
      if (!f.plane.sys.radar) return f.hud.message('Radar has failed', COL().RED, 2);
      f.radarOn = !f.radarOn; W.audio.blip(f.radarOn ? 900 : 500, 0.08, 0.1);
      f.hud.message(f.radarOn ? 'Radar ON: you can see further, and enemies can detect your emissions' : 'Radar OFF (silent): no radar-missile lock; IR missiles and datalink still work', COL().CYAN, 4);
    },
    // release decoys: kind 'flare', 'chaff' or 'both'
    dropDecoys(f, owner, kind, quiet) {
      const isP = owner === f.plane;
      const out = [];
      ['flare', 'chaff'].forEach(k => {
        if (kind !== 'both' && kind !== k) return;
        if (isP) { const key = k === 'flare' ? 'flares' : 'chaff'; if (f.cm[key] <= 0) { if (!quiet) f.hud.message('No ' + (k === 'flare' ? 'flares' : 'chaff') + ' left', COL().AMBER, 2); return; } f.cm[key] -= 2; }
        for (let i = 0; i < 2; i++) {
          const vel = owner.vel.clone().multiplyScalar(0.55).add(new T.Vector3(rnd(-12, 12), -12 + rnd(-4, 4), rnd(-12, 12)));
          const d = { kind: k, pos: owner.pos.clone().add(new T.Vector3(rnd(-3, 3), -3, rnd(-3, 3))), vel, life: k === 'flare' ? 4.5 : 6, owner, alive: true, isDecoy: true, radius: 2, tried: [] };
          d.mesh = flareMesh(k); if (d.mesh) { d.mesh.position.copy(d.pos); f.world.scene.add(d.mesh); }
          else for (let j = 0; j < 2; j++) f.world.puff(d.pos.clone(), 0xc8ccd0, 2.5, 2.5);
          f.decoys.push(d); out.push(d);
        }
      });
      if (out.length && isP) W.audio.blip(kind === 'chaff' ? 1000 : 1400, 0.06, 0.08);
      return out;
    },
    // guidance checks run by the weapons system for each missile with a target
    seek(f, m, dt) {
      const tgt = m.target; if (!tgt) return;
      if (tgt.isDecoy) { if (tgt.life <= 0) m.target = null; return; }
      const self = tgt.self || tgt;
      const d = m.pos.distanceTo(tgt.pos);
      // decoys released near the target
      for (const dc of f.decoys) {
        if (dc.owner !== self || dc.tried.indexOf(m) >= 0) continue;
        dc.tried.push(m);
        if (m.kind === 'ir' && dc.kind === 'flare' && d < 4500) {
          // a seeker looking at the hot tailpipe is harder to decoy than one looking at the nose
          const tv = (tgt.vel || new T.Vector3()).clone().normalize(), los = tgt.pos.clone().sub(m.pos).normalize();
          const tail = tv.dot(los) > 0.5; const p = (tail ? 0.28 : 0.45) * (m.ccm || 1);
          if (Math.random() < p) { m.target = dc; m.lost = 'flare'; return; }
        }
        if (m.kind === 'rad' && dc.kind === 'chaff' && d < 7000) {
          const p = (0.22 + (m.notch > 0.3 ? 0.45 : 0)) * (m.ccm || 1);
          if (Math.random() < p) { m.target = dc; m.lost = 'chaff'; return; }
        }
      }
      m.chk = (m.chk || 0) - dt;
      if (m.kind === 'rad') {
        const v = tgt.vel || new T.Vector3(), sp = v.length();
        const los = tgt.pos.clone().sub(m.pos).normalize();
        const vr = Math.abs(v.dot(los));
        const agl = tgt.pos.y - f.world.groundHeight(tgt.pos.x, tgt.pos.z);
        // Doppler notch: a target moving across the radar beam (beaming) close to the ground clutter
        if (sp > 60 && vr < sp * 0.28 && agl < 4500) m.notch = (m.notch || 0) + dt; else m.notch = Math.max(0, (m.notch || 0) - dt * 0.7);
        if (m.notch > 1.4 && Math.random() < dt * 1.2) { m.target = null; m.lost = 'notch'; return; }
        if (m.launcher && m.launcher.alive === false && m.age < 25) { m.target = null; m.lost = 'launcher'; return; }
        // the player's radar missiles need the radar until their own seeker goes active at 10 km
        if (m.owner === f.plane && d > 10000) {
          const P = f.plane, ang = Math.acos(clamp(tgt.pos.clone().sub(P.pos).normalize().dot(P.fwd), -1, 1));
          if (!f.radarOn || ang > 1.05 || P.crashed) { m.target = null; m.lost = 'trashed'; f.hud.message('Missile trashed: radar lost the target before the seeker went active', COL().AMBER, 3); return; }
        }
        if (m.owner === f.plane && d <= 10000 && !m.pitbull) { m.pitbull = true; f.hud.message('Pitbull: missile seeker active', COL().CYAN, 2); }
      } else if (m.kind === 'ir' && m.chk <= 0) {
        m.chk = 0.25;
        const C = f.world.clouds;
        if (C && C.densityAt) {
          let s = 0; for (let i = 1; i <= 3; i++) s += C.densityAt(m.pos.clone().lerp(tgt.pos, i / 4)) || 0;
          if (s > 0.6 && Math.random() < 0.35) { m.target = null; m.lost = 'cloud'; return; }
        }
        const sun = W.ATM && W.ATM.U.uSunDir.value;
        if (sun && sun.y > 0) { const los = tgt.pos.clone().sub(m.pos).normalize(); if (los.angleTo(sun) < 0.12 && Math.random() < 0.4) { m.target = null; m.lost = 'sun'; return; } }
      }
    },
    // fire a missile with a seeker type: kind 'ir' (short range) or 'rad' (radar, long range)
    launch(f, owner, target, kind, o) {
      o = o || {};
      const m = f.weapons.fireMissile(owner, target, o.agility || (kind === 'ir' ? 4 : 2.8), o.from);
      m.kind = kind; m.burn = kind === 'rad' ? 9 : 5.5; m.vmax = kind === 'rad' ? 1250 : 950; m.life = kind === 'rad' ? 45 : 18; m.decel = kind === 'rad' ? 22 : 45;
      // long radar shots climb first (lofting) and dive onto the target from above, through thinner air
      if (kind === 'rad' && target && owner.pos.distanceTo(target.pos) > 20000) m.loft = true;
      if (o.launcher) m.launcher = o.launcher;
      if (o.hostile) m.hostile = true;
      if (o.ccm) m.ccm = o.ccm;
      return m;
    },
    // can the player's selected missile lock this target?
    canLock(f, t, dist, ang) {
      // radar missiles home on a SAM radar while it emits (anti-radiation)
      if (t.ground && t.kind === 'sam' && f.aamKind === 'mrm') {
        const th = (f.ctx.threats || []).find(x => x.site === t);
        return !!th && dist < 25000 && ang < 0.6 && Math.hypot(f.plane.pos.x - th.pos.x, f.plane.pos.z - th.pos.z) < th.radius * 1.6;
      }
      if (t.ground) return false;
      if (f.aamKind === 'mrm') {
        if (!f.radarOn) return false;
        if (dist > 36000 || dist < 900 || ang > 0.6) return false;
        return true;
      }
      const wet = f.world.atm && W.WEATHER[f.world.atm.weatherKey] && W.WEATHER[f.world.atm.weatherKey].rain ? 0.65 : 1;
      if (dist > 5500 * wet || dist < 300 || ang > 0.35) return false;
      const C = f.world.clouds; if (C && C.densityAt) { const P = f.plane.pos; let s = 0; for (let i = 1; i <= 3; i++) s += C.densityAt(P.clone().lerp(t.pos, i / 4)) || 0; if (s > 0.6) return false; }
      return true;
    },
    // detection of a friendly by a hostile fighter: radar range against the target's signature,
    // much longer when the target is emitting with its own radar
    detects(f, ai, tgt) {
      const d = ai.pos.distanceTo(tgt.pos);
      if (d < 7000) return true;
      const isP = tgt.isPlayer || tgt === f.plane;
      const rcs = isP ? (f.rcs || 1) : 1;
      const emit = isP ? f.radarOn : true;
      const R = (emit ? 70000 : 26000) * rcs;
      if (d > R) return false;
      const agl = tgt.pos.y - f.world.groundHeight(tgt.pos.x, tgt.pos.z);
      if (agl < 120 && ai.pos.y > tgt.pos.y + 500 && d > 12000 && !emit) return false; // lost in the clutter
      return true;
    },
    update(f, dt) {
      const P = f.plane, ctx = f.ctx;
      // decoys
      for (let i = f.decoys.length - 1; i >= 0; i--) {
        const d = f.decoys[i]; d.life -= dt; d.vel.y -= 9.8 * dt * 0.4; d.vel.multiplyScalar(1 - 0.6 * dt); d.pos.addScaledVector(d.vel, dt);
        if (d.mesh) { d.mesh.position.copy(d.pos); d.mesh.material.opacity = Math.min(1, d.life); }
        if (d.life <= 0) { d.alive = false; if (d.mesh) f.world.scene.remove(d.mesh); f.decoys.splice(i, 1); }
      }
      if (!P.sys.radar) f.radarOn = false;
      // radar warning receiver contacts
      const list = [], ms = f.weapons.missiles, pt = f.playerTarget && f.playerTarget();
      const brg = p => { const dx = p.x - P.pos.x, dz = p.z - P.pos.z; return ((Math.atan2(dx, -dz) * R2D - P.heading()) + 720) % 360; };
      const myMissiles = ms.filter(m => m.hostile && m.target && (m.target.isPlayer || m.target.self === P));
      (ctx.threats || []).forEach(th => {
        if (!th.site.alive) return;
        const d = Math.hypot(P.pos.x - th.pos.x, P.pos.z - th.pos.z), r = th.radius * (ctx.stealthFactor || 1) * (f.rcs || 1);
        if (d > r * 1.8) return;
        const launch = myMissiles.some(m => m.launcher === th.site);
        list.push({ id: th, sym: 'S', b: brg(th.pos), d, st: launch ? 'launch' : th.exposure > 0.6 ? 'lock' : 'search' });
      });
      f.ais.forEach(a => {
        if (!a.alive || !a.hostile || !a.radar) return;
        const d = a.pos.distanceTo(P.pos); if (d > 75000) return;
        const launch = myMissiles.some(m => m.owner === a && m.kind === 'rad');
        const lock = a.tgt && (a.tgt.isPlayer || a.tgt.self === P) && d < 22000 && a.tracking;
        list.push({ id: a, sym: a.rwrSym || 'F', b: brg(a.pos), d, st: launch ? 'launch' : lock ? 'lock' : 'search' });
      });
      // missile approach warning (any seeker) inside 6 km
      myMissiles.forEach(m => { const d = m.pos.distanceTo(P.pos); if (d < 6000) list.push({ id: m, sym: 'M', b: brg(m.pos), d, st: 'launch', maws: true }); });
      // tones on new states
      const prev = this.prevStates, next = new Map();
      let worst = 0;
      list.forEach(c => {
        next.set(c.id, c.st); const was = prev.get(c.id);
        const rank = { search: 1, lock: 2, launch: 3 }[c.st];
        worst = Math.max(worst, rank);
        if (was !== c.st && !P.crashed) {
          if (c.st === 'search' && !was) W.audio.blip(950, 0.05, 0.06);
          if (c.st === 'lock') { W.audio.blip(1200, 0.06, 0.1); setTimeout(() => W.audio.blip(1200, 0.06, 0.1), 120); }
          if (c.st === 'launch' && !c.maws) { W.Betty.say(f, 'Missile, missile', 'msl'); }
          if (c.st === 'launch' && c.maws && was !== 'launch') W.Betty.say(f, 'Missile, missile', 'msl');
        }
      });
      this.prevStates = next;
      f.rwr = list; f.rwrLaunch = worst >= 3; f.rwrLock = worst >= 2;
      // contacts on the HUD: own radar, eyes or datalink
      if (ctx.ewGate) {
        f.ais.forEach(a => {
          if (!a.marker || !a.hostile) return;
          if (!a.alive) return;
          const d = a.pos.distanceTo(P.pos), ang = Math.acos(clamp(a.pos.clone().sub(P.pos).normalize().dot(P.fwd), -1, 1));
          const own = (f.radarOn && d < 65000 && ang < 1.05) || d < 9000;
          const dl = !!ctx.datalink;
          a.marker.hidden = !(own || dl);
          a.marker.label = (a.baseLabel || (a.baseLabel = a.marker.label)) + (own ? '' : ' DL');
          a.marker.color = own ? COL().RED : 'rgba(255,120,120,0.65)';
        });
      }
    }
  };

  // =====================================================================
  //  HOSTILE FIGHTER BEHAVIOUR
  // =====================================================================
  // patrol until a friendly is detected; intercept with radar missiles at range, IR missiles and
  // guns close in; defend against missiles by beaming and dropping chaff and flares
  W.banditBrain = function (ctx, b, o) {
    o = o || {};
    b.radar = true; b.cm = o.cm !== undefined ? o.cm : 6; b.mrm = o.mrm !== undefined ? o.mrm : 2; b.srm = o.srm !== undefined ? o.srm : 2; b.mslT = o.delay !== undefined ? o.delay : 18; b.rwrSym = o.sym || 'F';
    const patrol = (o.patrol || b.pos).clone(), spd = o.speed || 230;
    b.retarget = 0; b.tracking = false;
    const f = ctx.f;
    b.update = function (dt) {
      // fly on the full flight model (enabled on the first update, after the mission has placed it)
      if (!this.phys && f.settings.aiPhysics !== false && W.AIPhys && !this.noPhys) W.AIPhys.enable(this, f);
      // missile inbound?
      const inbound = f.weapons.missiles.find(m => m.target === this && !m.hostile && m.pos.distanceTo(this.pos) < 5500);
      if (inbound) {
        if (!inbound.cmTried) { inbound.cmTried = true; if (this.cm > 0) { this.cm--; W.EW.dropDecoys(f, this, inbound.kind === 'rad' ? 'chaff' : 'flare'); } }
        const los = inbound.pos.clone().sub(this.pos).setY(0).normalize();
        const beam = new T.Vector3(-los.z, 0, los.x); if (beam.dot(this.fwd) < 0) beam.negate();
        const tgtAlt = Math.max(f.world.groundHeight(this.pos.x, this.pos.z) + 400, this.pos.y - 800);
        this.flyToward(this.pos.clone().addScaledVector(beam, 3000).setY(tgtAlt), 260, dt, (this.turnRate || 10) * 1.4);
        this.defending = true; this.tracking = false; return;
      }
      this.defending = false;
      this.retarget -= dt;
      if (this.retarget <= 0 || !this.tgt || !this.tgt.alive) {
        this.retarget = 4;
        const fl = W.friendlies(ctx).filter(t => t.alive && W.EW.detects(f, this, t));
        this.tgt = fl.length ? fl.reduce((a, c) => c.pos.distanceTo(this.pos) < a.pos.distanceTo(this.pos) ? c : a, fl[0]) : null;
        if (this.tgt && !this.called && ctx.awacs) { this.called = true; }
      }
      const P = this.tgt;
      if (!P) {
        this.tracking = false;
        const a = (ctx.time * 0.02 + (this.idx || 0)) % (Math.PI * 2);
        this.flyToward(patrol.clone().add(new T.Vector3(Math.cos(a) * 6000, 0, Math.sin(a) * 6000)), spd * 0.85, dt);
        return;
      }
      const d = P.pos.distanceTo(this.pos);
      this.tracking = d < 30000;
      if (this.phys && d < 15000) {
        // dogfight: basic fighter manoeuvres on the real flight model
        const m = W.AIPhys.bfm(this, P, f); this.bfmMode = m.mode;
        this.flyToward(m.aim, m.speed, dt);
        // guns defence: a nose-on attacker close behind gets flares and a jink
        if (m.mode === 'break' && d < 1500 && this.cm > 0 && Math.random() < dt * 0.3) { this.cm--; W.EW.dropDecoys(f, this, 'flare'); }
      } else this.flyToward(P.pos.clone().addScaledVector(P.vel || new T.Vector3(), Math.min(2, d / 800)), spd, dt);
      const ang = Math.acos(clamp(P.pos.clone().sub(this.pos).normalize().dot(this.fwd), -1, 1));
      this.mslT -= dt;
      const isP = P.isPlayer;
      if (this.mslT < 0 && ang < 0.35) {
        let kind = null;
        if (this.mrm > 0 && d > 6000 && d < 17000) { kind = 'rad'; this.mrm--; }
        else if (this.srm > 0 && d < 5000 && d > 700) { kind = 'ir'; this.srm--; }
        if (kind) {
          this.mslT = kind === 'rad' ? 22 : 14;
          W.EW.launch(f, this, P, kind, { hostile: true, agility: kind === 'ir' ? (isP ? 2.6 : 2) : (isP ? 2.2 : 1.8), launcher: this });
          if (isP) ctx.say(kind === 'rad' ? 'Launch warning: radar missile inbound!' : 'Missile launch, close aboard!', true);
          else ctx.say(P.callsign + ', missile inbound, defending!', true, 'wing');
        }
      }
      if (d < 700 && ang < 0.07) f.weapons.fireGun(this, dt);
    };
    return b;
  };

  // =====================================================================
  //  AWACS AND RADIO CHATTER
  // =====================================================================
  const CHATTER = ['Hammer two-one, fence in.', 'Viking flight, checking in as fragged.', 'Ranger three, tally two trucks on the road.', 'Lancer one-one, winchester, returning to base.', 'Saber two, mud spike, defending.', 'Raven one, picture clean on my side.', 'Hammer two-two, bingo fuel, heading home.', 'Lancer, push to tactical two.', 'Viking two, contact, single group, low.', 'Saber one, splash one.'];
  W.Radio = {
    start(ctx, o) {
      o = o || {};
      ctx.ewGate = true;
      if (o.awacs !== false) { ctx.awacs = { cs: 'Overlord', t: 18, seen: 0 }; ctx.datalink = true; }
      ctx.chatter = { t: rnd(30, 55) };
    },
    picture(ctx, ask) {
      const f = ctx.f, P = ctx.plane;
      const hs = f.ais.filter(a => a.alive && a.hostile);
      if (!hs.length) { ctx.say((ctx.awacs ? 'Overlord' : 'Control') + ': picture clean.', true, 'awacs'); return; }
      // group contacts within 8 km of each other
      const groups = [];
      hs.forEach(a => { const g = groups.find(g => g[0].pos.distanceTo(a.pos) < 8000); if (g) g.push(a); else groups.push([a]); });
      groups.sort((a, b) => a[0].pos.distanceTo(P.pos) - b[0].pos.distanceTo(P.pos));
      const g = groups[0], c = g[0];
      const dx = c.pos.x - P.pos.x, dz = c.pos.z - P.pos.z;
      const b = Math.round(((Math.atan2(dx, -dz) * R2D + 360) % 360) / 5) * 5;
      const nm = Math.round(Math.hypot(dx, dz) / 1852), ang = Math.round(c.pos.y * 3.28 / 1000);
      const hot = c.fwd.dot(P.pos.clone().sub(c.pos).normalize()) > 0.5 ? 'hot' : 'cold';
      ctx.say('Overlord: ' + (groups.length > 1 ? groups.length + ' groups. Lead group ' : 'single group, ') + (g.length > 1 ? g.length + ' contacts, ' : '') + 'bearing ' + String(b % 360).padStart(3, '0') + ', ' + nm + ' miles, angels ' + ang + ', ' + hot + '.', true, 'awacs');
    },
    update(ctx, dt) {
      const f = ctx.f, A = ctx.awacs;
      if (A) {
        A.t -= dt;
        const n = f.ais.filter(a => a.alive && a.hostile).length;
        if (n > A.seen) { A.seen = n; if (ctx.time > 5) { A.t = Math.min(A.t, 1); } }
        if (n < A.seen) A.seen = n;
        if (A.t <= 0) { A.t = 55; this.picture(ctx); }
        // threat call when a bandit closes inside 15 km
        f.ais.forEach(a => { if (a.alive && a.hostile && !a.threatCalled && a.pos.distanceTo(ctx.plane.pos) < 15000) { a.threatCalled = true; if (ctx.time - (A.thT || -99) < 25) return; A.thT = ctx.time; a.threatCalled = true; ctx.say('Overlord: threat, bandit ' + Math.round(a.pos.distanceTo(ctx.plane.pos) / 1852) + ' miles, ' + (a.pos.y > ctx.plane.pos.y ? 'high' : 'low') + '.', true, 'awacs'); } });
      }
      const C = ctx.chatter;
      if (C && f.settings.chatter !== false) {
        C.t -= dt;
        if (C.t <= 0) { C.t = rnd(45, 95); const line = pick(CHATTER); f.hud.message('RADIO: ' + line, 'rgba(200,210,220,0.75)', 5); W.audio.say(line, false, 'chat', 1); }
      }
    }
  };

  // =====================================================================
  //  WINGMAN ORDERS AND THE COMMUNICATIONS MENU
  // =====================================================================
  W.COMMS = [
    { k: 'attack', t: 'Wingmen: attack my target' },
    { k: 'engage', t: 'Wingmen: engage at will' },
    { k: 'cover', t: 'Wingmen: cover me' },
    { k: 'sead', t: 'Wingmen: attack air defences (SEAD)' },
    { k: 'lase', t: 'Wingmen: lase my target' },
    { k: 'hold', t: 'Wingmen: hold here' },
    { k: 'form', t: 'Wingmen: rejoin' },
    { k: 'picture', t: 'Request picture (AWACS)' },
    { k: 'radar', t: 'Radar on / silent' },
    { k: 'fire', t: 'Fire handle / engine relight' }
  ];
  W.Comms = {
    open(f) { f.comms = { open: true, sel: 0, t: 8 }; W.audio.blip(700, 0.05, 0.06); },
    close(f) { if (f.comms) f.comms.open = false; },
    choose(f, i) {
      const it = W.COMMS[i]; this.close(f); if (!it) return;
      const ctx = f.ctx;
      if (it.k === 'radar') return W.EW.toggleRadar(f);
      if (it.k === 'fire') return W.Damage.fireHandle(f);
      if (it.k === 'picture') { if (ctx.awacs) W.Radio.picture(ctx, true); else ctx.say('Control: no AWACS on station.', true, 'awacs'); return; }
      if (!ctx.wingmen) { f.hud.message('No wingmen on this sortie', COL().AMBER, 2); return; }
      ctx.wingmen.command(it.k);
    },
    update(f, dt) {
      const I = f.app.input, c = f.comms;
      I.digitsCaptured = !!(c && c.open);
      if (I.action('comms') || (I.action('wingCycle') && !(c && c.open))) { if (c && c.open) this.close(f); else this.open(f); I.actions.delete('wingCycle'); return true; }
      if (!c || !c.open) return false;
      c.t -= dt; if (c.t <= 0) { this.close(f); return false; }
      for (let i = 1; i <= W.COMMS.length; i++) if (I.action('d' + i)) { this.choose(f, i - 1); return true; }
      if (I.action('launch')) { c.sel = (c.sel + W.COMMS.length - 1) % W.COMMS.length; c.t = 8; }
      if (I.action('nozzle')) { c.sel = (c.sel + 1) % W.COMMS.length; c.t = 8; }
      if (I.action('wingCycle')) { this.choose(f, c.sel); ['launch', 'nozzle', 'target', 'wingCycle'].forEach(a => I.actions.delete(a)); return true; }
      if (I.action('target')) { this.close(f); }
      ['launch', 'nozzle', 'target', 'wingCycle'].forEach(a => I.actions.delete(a)); // the D-pad belongs to the menu
      return true;
    }
  };

  // extend the wingmen of missions.js with cover, SEAD, lase and hold
  function extendWingmen() {
    const Wg = W.Wingmen; if (!Wg || Wg.prototype._ext) return;
    Wg.prototype._ext = true;
    const baseTargetFor = Wg.prototype.targetFor, baseFly = Wg.prototype.fly;
    Wg.prototype.command = function (c) {
      if (!this.spawned || !this.alive().length) { this.ctx.f.hud.message('Wingmen not joined yet', COL().AMBER, 2); return; }
      const ctx = this.ctx, cs = this.alive()[0].callsign, f = ctx.f;
      this.focus = null; this.holdAt = null;
      if (c === 'attack') {
        const t = f.lockTarget;
        if (!t) { ctx.say('Negative, no target. Designate one with ' + W.keyName('target') + '.', true, 'wing'); return; }
        this.mode = 'attack'; this.focus = t; ctx.say(cs + ', engaging your target.', true, 'wing');
      } else if (c === 'engage') { this.mode = 'engage'; ctx.say(cs + ', cleared to engage. Weapons free.', true, 'wing'); }
      else if (c === 'cover') { this.mode = 'cover'; ctx.say(cs + ', covering your six.', true, 'wing'); }
      else if (c === 'sead') {
        const sams = f.targets.filter(t => t.alive && t.kind === 'sam');
        if (!sams.length) { ctx.say(cs + ', negative, no emitters.', true, 'wing'); return; }
        this.mode = 'sead'; ctx.say(cs + ', magnum. Going after the SAMs.', true, 'wing');
      } else if (c === 'lase') {
        let t = f.lockTarget && f.lockTarget.ground ? f.lockTarget : null;
        if (!t) { const g = f.targets.filter(x => x.alive && x.hostile !== false && x.kind !== 'sam'); t = g.sort((a, b) => a.pos.distanceTo(ctx.plane.pos) - b.pos.distanceTo(ctx.plane.pos))[0]; }
        if (!t) { ctx.say(cs + ', negative, nothing to lase.', true, 'wing'); return; }
        this.mode = 'lase'; this.focus = t; this.laseOn = false; ctx.say(cs + ', moving to lase. Call when you are in.', true, 'wing');
      } else if (c === 'hold') { this.mode = 'hold'; this.holdAt = ctx.plane.pos.clone(); ctx.say(cs + ', holding here.', true, 'wing'); }
      else { this.mode = 'form'; ctx.say(cs + ', rejoining.', true, 'wing'); }
      W.audio.blip(1200, 0.06, 0.1);
    };
    Wg.prototype.targetFor = function (w) {
      const ctx = this.ctx, f = ctx.f, P = ctx.plane;
      if (this.mode === 'cover') {
        let best = null, bd = 14000; f.ais.forEach(a => { if (a.alive && a.hostile) { const d = a.pos.distanceTo(P.pos); if (d < bd) { bd = d; best = a; } } });
        return best;
      }
      if (this.mode === 'sead') {
        const sams = f.targets.filter(t => t.alive && t.kind === 'sam');
        if (!sams.length) { this.mode = 'form'; ctx.say(w.callsign + ', SAMs suppressed. Rejoining.', true, 'wing'); return null; }
        return sams.sort((a, b) => a.pos.distanceTo(w.pos) - b.pos.distanceTo(w.pos))[0];
      }
      if (this.mode === 'lase' || this.mode === 'hold') return null;
      return baseTargetFor.call(this, w);
    };
    Wg.prototype.fly = function (w, dt) {
      const ctx = this.ctx, f = ctx.f;
      if (this.mode === 'hold' && this.holdAt) {
        f.weapons.missiles.forEach(ms => { if (ms.target === w && !ms.decoyed && ms.pos.distanceTo(w.pos) < 3000) { ms.decoyed = true; W.EW.dropDecoys(f, w, 'both'); } });
        const a = ctx.time * 0.06 + w.idx * 2;
        w.flyToward(this.holdAt.clone().add(new T.Vector3(Math.cos(a) * 3500, 0, Math.sin(a) * 3500)), Math.max(w.ac.vs * 1.7, 170), dt);
        return;
      }
      if (this.mode === 'lase' && this.focus) {
        const t = this.focus;
        if (!t.alive) { this.mode = 'form'; this.focus = null; f.laseTarget = null; ctx.say(w.callsign + ', target destroyed. Laser off.', true, 'wing'); return; }
        if (w.idx === 0) {
          const a = ctx.time * 0.05, gh = f.world.groundHeight(t.pos.x, t.pos.z);
          const orbit = t.pos.clone().add(new T.Vector3(Math.cos(a) * 4500, 0, Math.sin(a) * 4500)).setY(gh + 3500);
          w.flyToward(orbit, Math.max(w.ac.vs * 1.8, 180), dt);
          const on = w.pos.distanceTo(t.pos) < 7000;
          if (on && !this.laseOn) { this.laseOn = true; f.laseTarget = t; ctx.say(w.callsign + ', spot on. Laser code set, cleared hot.', true, 'wing'); }
          if (!on && this.laseOn) { this.laseOn = false; f.laseTarget = null; }
          return;
        }
      }
      if (this.mode === 'sead') {
        const t = this.targetFor(w);
        if (t) {
          f.weapons.missiles.forEach(ms => { if (ms.target === w && !ms.decoyed && ms.pos.distanceTo(w.pos) < 3500) { ms.decoyed = true; W.EW.dropDecoys(f, w, 'both'); } });
          w.arm = w.arm === undefined ? 2 : w.arm;
          const d = w.pos.distanceTo(t.pos);
          w.flyToward(t.pos.clone().setY(Math.max(t.pos.y + 900, w.pos.y - 50)), Math.min(w.ac.vmax * 0.8, 300), dt);
          w.armT = (w.armT || 0) - dt;
          if (w.arm > 0 && d < 16000 && w.armT <= 0) { w.arm--; w.armT = 10; W.EW.launch(f, w, t, 'rad', { agility: 3 }); ctx.say(w.callsign + ', magnum, magnum!', true, 'wing'); }
          else if (w.arm <= 0 && w.bombs > 0) return baseFly.call(this, w, dt);
          return;
        }
      }
      return baseFly.call(this, w, dt);
    };
    Wg.prototype.update = function () {
      const ctx = this.ctx, P = ctx.plane;
      if (!this.spawned && !P.onGround && ctx.agl() > 150) this.spawn();
      const I = ctx.f.app.input;
      if (I.action('wingAttack')) this.command('attack');
      if (I.action('wingEngage')) this.command('engage');
      if (I.action('wingForm')) this.command('form');
      if (I.action('wingCover')) this.command('cover');
      if (this.mode === 'attack' && (!this.focus || !this.focus.alive) && this.spawned) { this.mode = 'engage'; }
    };
  }

  // =====================================================================
  //  GROUND BATTLE: two lines of vehicles exchanging fire, artillery, AAA
  // =====================================================================
  W.GroundBattle = class {
    constructor(ctx, cx, cz, o) {
      o = o || {};
      this.ctx = ctx; this.c = new T.Vector3(cx, 0, cz); this.t = 0; this.aaa = []; this.enemy = []; this.friend = [];
      const dir = o.dir || 0, f = new T.Vector3(Math.sin(dir), 0, -Math.cos(dir)), r = new T.Vector3(Math.cos(dir), 0, Math.sin(dir));
      this.f = f;
      const sep = o.sep || 1400, n = o.n || 6;
      for (let i = 0; i < n; i++) {
        const off = (i - (n - 1) / 2) * 160;
        const ep = this.c.clone().addScaledVector(f, sep / 2).addScaledVector(r, off + rnd(-30, 30));
        const e = ctx.target(i % 3 === 2 ? 'truck' : 'vehicle', ep.x, ep.z, { label: o.enemyLabel || 'ARMOR', health: 40, rot: dir + Math.PI, marker: o.markEnemy !== false });
        e.side = 'enemy'; this.enemy.push(e);
        const fp = this.c.clone().addScaledVector(f, -sep / 2).addScaledVector(r, off + rnd(-30, 30));
        const fr = ctx.target('vehicle', fp.x, fp.z, { label: 'FRIENDLY', health: 999, rot: dir, marker: false, hostile: false });
        fr.side = 'friend'; fr.friendlyGround = true; this.friend.push(fr);
      }
      // anti-aircraft guns behind the enemy line
      for (let i = 0; i < (o.aaa || 2); i++) {
        const p = this.c.clone().addScaledVector(f, sep / 2 + 600).addScaledVector(r, rnd(-700, 700));
        const g = ctx.target('vehicle', p.x, p.z, { label: 'AAA', health: 30, marker: false }); g.isAAA = true; this.aaa.push(g);
      }
      this.tracerMat = new T.LineBasicMaterial({ color: 0xffd27a, transparent: true, opacity: 0.9 });
      this.lines = [];
    }
    tracer(a, b) {
      const geo = new T.BufferGeometry().setFromPoints([a, b]);
      const l = new T.Line(geo, this.tracerMat); this.ctx.world.scene.add(l); this.lines.push({ l, t: 0.25 });
    }
    update(dt) {
      const ctx = this.ctx, w = ctx.world, P = ctx.plane;
      this.t += dt;
      for (let i = this.lines.length - 1; i >= 0; i--) { const L = this.lines[i]; L.t -= dt; if (L.t <= 0) { w.scene.remove(L.l); L.l.geometry.dispose(); this.lines.splice(i, 1); } }
      const close = P.pos.distanceTo(this.c) < 25000;
      if (!close) return;
      // direct fire between the lines
      if (Math.random() < dt * 3) {
        const e = pick(this.enemy.filter(x => x.alive)), fr = pick(this.friend);
        if (e && fr) { const a = (Math.random() < 0.5 ? e : fr).pos.clone().add(new T.Vector3(0, 2.5, 0)), b = (a.distanceTo(e.pos) < 5 ? fr : e).pos.clone().add(new T.Vector3(rnd(-15, 15), 1, rnd(-15, 15))); this.tracer(a, b); if (Math.random() < 0.35) w.puff(b, 0x9a8a70, 4, 1.6); }
      }
      // artillery landing on the enemy line
      if (Math.random() < dt * 0.5) { const e = pick(this.enemy); if (e) { const p = e.pos.clone().add(new T.Vector3(rnd(-200, 200), 0, rnd(-200, 200))); p.y = w.groundHeight(p.x, p.z) + 2; w.explosion(p, 0.6); } }
      // AAA fires at the player inside 3.5 km
      this.aaa.forEach(g => {
        if (!g.alive) return;
        const d = g.pos.distanceTo(P.pos);
        if (d < 3500 && !P.crashed && Math.random() < dt * 4) {
          const aim = P.pos.clone().addScaledVector(P.vel, d / 900).add(new T.Vector3(rnd(-120, 120), rnd(-80, 80), rnd(-120, 120)));
          this.tracer(g.pos.clone().add(new T.Vector3(0, 3, 0)), g.pos.clone().lerp(aim, 0.55));
          if (Math.random() < 0.35) { w.puff(aim, 0x333333, 6, 2.5); if (aim.distanceTo(P.pos) < 55 && !ctx.simulatedWeapons) { W.Damage.hit(ctx.f, 'flak'); ctx.f.hud.message('Flak hit!', COL().RED, 2); } }
        }
      });
    }
    alive() { return this.enemy.filter(e => e.alive).length; }
    dispose() { this.lines.forEach(L => this.ctx.world.scene.remove(L.l)); this.lines = []; }
  };

  // =====================================================================
  //  SCREEN EFFECTS: G-LOC, redout, rain on the canopy, ice, lightning, cracks
  // =====================================================================
  const FX2 = {
    drops: [],
    canvas() {
      let c = document.getElementById('fxo');
      if (!c) { c = document.createElement('canvas'); c.id = 'fxo'; c.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;pointer-events:none;z-index:2'; const fl = document.getElementById('flight'); (fl || document.body).insertBefore(c, document.getElementById('hud')); }
      if (c.width !== window.innerWidth || c.height !== window.innerHeight) { c.width = window.innerWidth; c.height = window.innerHeight; }
      return c;
    },
    clear() { const c = document.getElementById('fxo'); if (c) c.getContext('2d').clearRect(0, 0, c.width, c.height); this.drops = []; this.dirty = false; this.vision(0, 0, false); },
    // grey-out, tunnel vision, G-LOC and redout cover the HUD too
    vision(k, red, loc) {
      let d = document.getElementById('gfx');
      if (!d) { if (!k && !red && !loc) return; d = document.createElement('div'); d.id = 'gfx'; d.style.cssText = 'position:fixed;inset:0;pointer-events:none;z-index:4;display:flex;align-items:center;justify-content:center;color:#777;font:18px Bahnschrift,Arial'; document.body.appendChild(d); }
      if (!k && !red && !loc) { if (d.style.display !== 'none') d.style.display = 'none'; return; }
      d.style.display = 'flex';
      const inner = Math.max(0, 62 * (1 - k)), a = Math.min(1, 0.25 + k);
      let bg = 'radial-gradient(ellipse at center, rgba(0,0,0,0) ' + inner.toFixed(1) + '%, rgba(0,0,0,' + a.toFixed(3) + ') ' + Math.min(100, inner + 30).toFixed(1) + '%)';
      if (k > 0.6) bg += ', rgba(40,40,40,' + ((k - 0.6) * 1.2).toFixed(3) + ')';
      if (red > 0) bg = 'linear-gradient(rgba(150,0,0,' + (red * 0.6).toFixed(3) + '), rgba(150,0,0,' + (red * 0.6).toFixed(3) + ')), ' + bg;
      if (loc) bg = 'rgba(0,0,0,0.97)';
      d.style.background = bg; d.textContent = loc ? 'G-LOC' : '';
    },
    update(f, dt) {
      const P = f.plane, H = f.phys || { s: 0, red: 0, loc: 0 };
      const wk = f.world.atm.weatherKey, wx = W.WEATHER[wk] || {};
      const inPit = f.camMode === 1;
      const cloudTop = 4200;
      const raining = wx.rain && P.pos.y < cloudTop && !P.crashed;
      const grey = clamp((H.s - 0.3) / 0.7, 0, 1), red = H.red, loc = H.loc > 0;
      const ice = inPit && (P.pos.y > 5200 && ((f.cdPlane || 0) > 0.05 || wx.rain)) ? 1 : 0;
      f.iceK = clamp((f.iceK || 0) + (ice ? dt * 0.05 : -dt * 0.08), 0, 0.8);
      const crack = inPit ? (P.sys ? P.sys.canopy : 0) : 0;
      // lightning flashes in a thunderstorm
      if (wx.lightning && !f.ended) { f.ltT = (f.ltT === undefined ? rnd(6, 14) : f.ltT) - dt; if (f.ltT <= 0) { f.ltT = rnd(7, 22); f.flash = 1; const dist = rnd(1, 9); setTimeout(() => W.audio.burst(2.6, 0.9 / Math.sqrt(dist), 140), dist * 290); } }
      f.flash = Math.max(0, (f.flash || 0) - dt * 3.2);
      this.vision(grey, red, loc);
      const need = raining || f.iceK > 0.01 || crack || f.flash > 0;
      if (!need) { if (this.dirty) { const c0 = document.getElementById('fxo'); if (c0) c0.getContext('2d').clearRect(0, 0, c0.width, c0.height); this.drops = []; this.dirty = false; } return; }
      const c = this.canvas(), x = c.getContext('2d'), w = c.width, h = c.height;
      x.clearRect(0, 0, w, h); this.dirty = true;
      if (raining) this.rain(x, w, h, P, inPit, dt, wx.rain);
      if (f.iceK > 0.01) { const g = x.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.3, w / 2, h / 2, Math.max(w, h) * 0.75); g.addColorStop(0, 'rgba(220,235,245,0)'); g.addColorStop(1, 'rgba(220,235,245,' + f.iceK + ')'); x.fillStyle = g; x.fillRect(0, 0, w, h); }
      if (crack) this.cracks(x, w, h, crack);
      if (f.flash > 0) { x.fillStyle = 'rgba(235,240,255,' + (f.flash * 0.55).toFixed(3) + ')'; x.fillRect(0, 0, w, h); }
    },
    rain(x, w, h, P, inPit, dt, k) {
      const V = P.V;
      if (inPit) {
        // drops bead on the windscreen and stream upwards and outwards with airspeed
        const spawn = (V < 40 ? 70 : 140) * k * dt;
        for (let i = 0; i < spawn; i++) if (this.drops.length < 260) this.drops.push({ x: rnd(0, w), y: rnd(0, h * 0.85), r: rnd(1.2, 3.2), t: 0, life: rnd(0.6, 2.2) });
        x.strokeStyle = 'rgba(210,225,240,0.45)'; x.fillStyle = 'rgba(220,232,245,0.35)'; x.lineWidth = 1.4;
        const cx = w / 2, cy = h * 0.45, sp = Math.min(1, V / 120);
        for (let i = this.drops.length - 1; i >= 0; i--) {
          const d = this.drops[i]; d.t += dt;
          if (d.t > d.life) { this.drops.splice(i, 1); continue; }
          if (sp > 0.15) {
            const dx = (d.x - cx) / w, dy = (d.y - cy) / h, vx = dx * 900 * sp, vy = (dy - 0.5) * 900 * sp;
            const nx = d.x + vx * dt, ny = d.y + vy * dt;
            x.beginPath(); x.moveTo(d.x, d.y); x.lineTo(nx, ny); x.stroke(); d.x = nx; d.y = ny;
          } else { x.beginPath(); x.arc(d.x, d.y, d.r, 0, Math.PI * 2); x.fill(); d.y += 10 * dt; }
        }
      } else {
        x.strokeStyle = 'rgba(200,210,225,0.28)'; x.lineWidth = 1;
        const n = Math.round(160 * k), sk = Math.min(60, 8 + V * 0.25);
        x.beginPath();
        for (let i = 0; i < n; i++) { const px = Math.random() * w, py = Math.random() * h; x.moveTo(px, py); x.lineTo(px - sk * 0.25, py + sk); }
        x.stroke();
      }
    },
    cracks(x, w, h, n) {
      if (!this.crackSeed || this.crackSeed.length !== n) { this.crackSeed = []; for (let i = 0; i < n; i++) this.crackSeed.push({ x: rnd(0.15, 0.85) * w, y: rnd(0.1, 0.5) * h, s: Math.random() * 1000 }); }
      x.strokeStyle = 'rgba(230,240,250,0.5)'; x.lineWidth = 1;
      this.crackSeed.forEach(c => {
        let s = c.s; const r = () => { s = (s * 9301 + 49297) % 233280; return s / 233280; };
        for (let k = 0; k < 9; k++) { const a = r() * Math.PI * 2, L = 30 + r() * 120; x.beginPath(); x.moveTo(c.x, c.y); let px = c.x, py = c.y; for (let j = 0; j < 4; j++) { px += Math.cos(a + (r() - 0.5) * 0.6) * L / 4; py += Math.sin(a + (r() - 0.5) * 0.6) * L / 4; x.lineTo(px, py); } x.stroke(); }
      });
    }
  };
  W.ScreenFX = FX2;

  // =====================================================================
  //  HUD ADDITIONS: radar warning scope, cautions, countermeasures, radar state, comms menu
  // =====================================================================
  W.CombatHUD = {
    draw(x, g, w, h) {
      const P = g.plane, C = COL();
      x.save(); x.shadowColor = 'rgba(0,0,0,0.8)'; x.shadowBlur = 3;
      // RWR scope, bottom left of centre
      if (g.rwr && (g.rwr.length || g.opts.mission.kind)) {
        const rx = 120, ry = h - 330, R = 58;
        x.fillStyle = 'rgba(5,12,20,0.55)'; x.beginPath(); x.arc(rx, ry, R + 8, 0, Math.PI * 2); x.fill();
        x.strokeStyle = 'rgba(' + (W.HUDRGB || '125,255,154') + ',0.55)'; x.lineWidth = 1.5;
        x.beginPath(); x.arc(rx, ry, R, 0, Math.PI * 2); x.stroke(); x.beginPath(); x.arc(rx, ry, R * 0.5, 0, Math.PI * 2); x.stroke();
        x.beginPath(); x.moveTo(rx, ry - 5); x.lineTo(rx, ry + 5); x.moveTo(rx - 5, ry); x.lineTo(rx + 5, ry); x.stroke();
        const blink = Math.floor(performance.now() / 180) % 2 === 0;
        x.font = '700 13px ' + (W.HUDFONT || 'Bahnschrift, Arial'); x.textAlign = 'center';
        g.rwr.forEach(c => {
          const rr = c.st === 'launch' ? R * 0.35 : c.st === 'lock' ? R * 0.62 : R * 0.88;
          const a = c.b * D2R, px = rx + Math.sin(a) * rr, py = ry - Math.cos(a) * rr;
          const col = c.st === 'search' ? 'rgba(' + (W.HUDRGB || '125,255,154') + ',0.8)' : c.st === 'lock' ? C.AMBER : C.RED;
          if (c.st === 'launch' && !blink) return;
          x.fillStyle = col; x.strokeStyle = col; x.fillText(c.sym, px, py);
          if (c.st !== 'search') { x.beginPath(); x.arc(px, py, 9, 0, Math.PI * 2); x.stroke(); }
        });
        x.fillStyle = 'rgba(' + (W.HUDRGB || '125,255,154') + ',0.8)'; x.font = '11px ' + (W.HUDFONT || 'Bahnschrift, Arial'); x.fillText('RWR', rx, ry + R + 20);
        if (g.rwrLaunch && blink) { x.fillStyle = C.RED; x.font = '700 22px ' + (W.HUDFONT || 'Bahnschrift, Arial'); x.fillText('MISSILE', w / 2, h * 0.64); }
      }
      // radar, countermeasures and cautions (right of the weapons list)
      x.textAlign = 'right'; x.font = '14px ' + (W.HUDFONT || 'Bahnschrift, Arial');
      let yy = h - 372;
      if (g.hasRadar) { x.fillStyle = g.radarOn ? C.GREEN : C.AMBER; x.fillText(g.radarOn ? 'RADAR ON' : 'RADAR SILENT', w - 24, yy); yy -= 20; }
      if (g.cm && (g.cm.flares || g.cm.chaff || g.opts.ac.role !== 'trainer')) { x.fillStyle = C.GREEN; x.fillText('FLR ' + Math.max(0, g.cm.flares) + '  CHF ' + Math.max(0, g.cm.chaff), w - 24, yy); yy -= 20; }
      if (g.laseTarget && g.laseTarget.alive) { x.fillStyle = C.CYAN; x.fillText('LASER SPOT', w - 24, yy); yy -= 20; }
      const cs = W.Damage.cautions(P);
      if (cs.length) {
        const blink = Math.floor(performance.now() / 300) % 2 === 0;
        x.textAlign = 'center'; x.font = '700 15px ' + (W.HUDFONT || 'Bahnschrift, Arial');
        cs.forEach((c, i) => { if (c[1] === 'red' && !blink && c[0] === 'ENG FIRE') return; x.fillStyle = c[1] === 'red' ? C.RED : C.AMBER; x.fillText(c[0], w / 2 - 250 + (i % 4) * 166, h - 28 - Math.floor(i / 4) * 20); });
      }
      { const I = g.app.input; if (I.wantLock && !I.locked && !g.paused) { x.textAlign = 'center'; x.font = '600 14px ' + (W.HUDFONT || 'Bahnschrift, Arial'); x.fillStyle = 'rgba(233,241,247,0.8)'; x.fillText('Click to capture the mouse for free look', w / 2, h - 60); } }
      // communications menu
      if (g.comms && g.comms.open) {
        const bx = Math.round(w / 2 - 170), by = Math.round(h * 0.2), pad = g.app.input.device === 'gamepad';
        x.shadowBlur = 0; x.fillStyle = 'rgba(5,12,20,0.78)'; x.fillRect(bx - 10, by - 26, 360, 30 + W.COMMS.length * 22);
        x.textAlign = 'left'; x.font = '600 14px ' + (W.HUDFONT || 'Bahnschrift, Arial'); x.fillStyle = C.AMBER; x.fillText(pad ? 'COMMS  D-pad select · R-stick confirm' : 'COMMS  press 1–9, 0', bx, by - 10);
        x.font = '14px ' + (W.HUDFONT || 'Bahnschrift, Arial');
        W.COMMS.forEach((it, i) => { x.fillStyle = (pad && g.comms.sel === i) ? C.GREEN : C.WHITE; x.fillText(((i + 1) % 10) + '  ' + it.t, bx, by + 14 + i * 22); });
      }
      x.restore();
    }
  };

  // =====================================================================
  //  PER-FRAME DRIVER (called by the flight loop)
  // =====================================================================
  W.Combat = {
    start(f) {
      extendWingmen();
      W.Betty.reset(); FX2.clear(); f.phys = { s: 0, red: 0, loc: 0, said: 0 }; f.comms = null; f.laseTarget = null; f.flash = 0; f.iceK = 0;
      W.EW.init(f);
    },
    update(f, dt) {
      if (!f.plane || f.paused) return;
      W.Damage.update(f, dt);
      W.Physio.update(f, dt);
      W.EW.update(f, dt);
      W.Betty.update(f, dt);
      if (f.ctx.awacs || f.ctx.chatter) W.Radio.update(f.ctx, dt);
      if (f.ctx.battle) f.ctx.battle.update(dt);
      FX2.update(f, dt);
      if (W.Pit) W.Pit.update(f, dt);
    },
    // actions handled before the rest of the flight controls; returns true when an action was used
    actions(f, dt) {
      const I = f.app.input;
      const menu = W.Comms.update(f, dt);
      if (I.action('chaff')) W.EW.dropDecoys(f, f.plane, 'chaff');
      if (I.action('radar')) W.EW.toggleRadar(f);
      if (I.action('fireHandle')) W.Damage.fireHandle(f);
      return menu;
    },
    stop() { FX2.clear(); const I = W.app && W.app.input; if (I) I.digitsCaptured = false; }
  };
})();

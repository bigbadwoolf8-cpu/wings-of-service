// Loadouts, the dynamic campaign, the multi-phase deep strike and SEAD missions, and the briefing map.
'use strict';
(function () {
  const W = window.WOS;
  const T = THREE;
  const clamp = W.clamp;
  const rnd = (a, b) => a + Math.random() * (b - a);
  const pick = a => a[Math.floor(Math.random() * a.length)];
  const SX = v => v * (W.SEA || 1);
  const STEALTH = ['F117', 'B2', 'F22', 'F35A', 'F35B', 'F35C', 'F35BRN', 'SU57'];

  // =====================================================================
  //  LOADOUTS
  // =====================================================================
  W.makeAmmo = function (gun, srm, mrm, bombs) {
    return {
      gun, srm, mrm, bombs,
      get aam() { return this.srm + this.mrm; },
      set aam(v) { this.mrm = Math.floor(v / 2); this.srm = v - this.mrm; }
    };
  };
  function cmFor(ac) {
    if (ac.role === 'trainer' && !ac.aam) return [0, 0];
    if (/bomber|transport|tanker|awacs|ew|maritime|stealth/.test(ac.role)) return [60, 60];
    return [30, 30];
  }
  // weight, drag and radar signature of a set of stores
  function finish(ac, o) {
    const big = Math.max(4, ac.bombs || 0), kb = 4 / big;
    const stealth = STEALTH.includes(ac.id);
    const n = o.srm + o.mrm, internal = stealth && o.internal;
    o.massK = 1 + 0.008 * o.srm + 0.014 * o.mrm + 0.045 * kb * o.bombs + 0.06 * (o.tanks || 0);
    o.dragK = internal ? 0 : 0.012 * o.srm + 0.018 * o.mrm + 0.035 * kb * o.bombs + 0.05 * (o.tanks || 0);
    o.rcs = stealth ? (internal ? 1 : 2.6) : clamp(1 + 0.025 * n + 0.05 * kb * o.bombs + 0.1 * (o.tanks || 0), 1, 1.5);
    o.fuel = o.tanks ? 1.35 : 1;
    const cm = cmFor(ac); o.flares = cm[0]; o.chaff = cm[1];
    return o;
  }
  // the loadouts an aircraft can carry for a mission kind
  W.loadoutsFor = function (ac, kind) {
    const A = ac.aam || 0, B = ac.bombs || 0, L = [];
    const stealth = STEALTH.includes(ac.id);
    if (!A && !B) return [];
    const s2 = Math.min(2, A);
    if (ac.role === 'bomber' || ac.role === 'stealth') {
      L.push({ id: 'full', name: 'Full bomb load', srm: 0, mrm: 0, bombs: B, desc: 'Every station loaded. Heavy and slow to accelerate.' });
      L.push({ id: 'half', name: 'Reduced load', srm: 0, mrm: 0, bombs: Math.max(2, Math.ceil(B / 2)), desc: 'Half the bombs: lighter, faster, more fuel margin.' });
    } else {
      if (A) L.push({ id: 'a2a', name: 'Air superiority', srm: Math.max(s2, Math.round(A / 2)), mrm: A - Math.max(s2, Math.round(A / 2)) + Math.floor(B / 2), bombs: 0, desc: 'IR and radar missiles only. Light and agile.', internal: true });
      if (B) L.push({ id: 'strike', name: 'Strike', srm: s2, mrm: 0, bombs: B, desc: 'Full bomb load with two IR missiles for self defence.' });
      if (A && B) L.push({ id: 'swing', name: 'Swing role', srm: s2, mrm: Math.max(0, A - s2), bombs: Math.max(1, Math.ceil(B / 2)), desc: 'Half the bombs, plus radar missiles.' });
      if (A && B && (kind === 'sead' || ac.role === 'strike' || ac.role === 'attack' || ac.role === 'fighter')) L.push({ id: 'sead', name: 'SEAD', srm: s2, mrm: Math.max(2, A - s2), bombs: Math.max(0, Math.floor(B / 2)), desc: 'Radar missiles double as anti-radiation missiles against SAM radars.' });
      if (stealth) L.push({ id: 'beast', name: 'External stores', srm: s2, mrm: A, bombs: B + 2, desc: 'Weapons on the wing pylons: much bigger radar signature.' });
    }
    L.forEach(l => { if (stealth && l.id !== 'beast') l.internal = true; });
    return L;
  };
  W.defaultLoadoutId = function (ac, kind) {
    const L = W.loadoutsFor(ac, kind); if (!L.length) return null;
    const want = kind === 'cap' ? 'a2a' : kind === 'sead' ? 'sead' : (kind === 'strike' || kind === 'strikeNight' || kind === 'deep' || kind === 'interdict' || kind === 'antiship') ? (L.find(l => l.id === 'strike') ? 'strike' : 'full') : L[0].id;
    return (L.find(l => l.id === want) || L[0]).id;
  };
  W.buildLoadout = function (ac, kind, id, tanks) {
    const L = W.loadoutsFor(ac, kind), l = L.find(x => x.id === id) || L[0];
    if (!l) return null;
    return finish(ac, Object.assign({}, l, { tanks: tanks && canTank(ac) ? 2 : 0 }));
  };
  function canTank(ac) { return !/bomber|stealth|transport|tanker|awacs|maritime|drone/.test(ac.role) && !STEALTH.includes(ac.id); }
  W.canCarryTanks = canTank;
  // stores for a sortie: the briefing's choice, or the aircraft's standard fit (training, support)
  W.resolveLoadout = function (ac, mission) {
    if (mission && mission.loadout) return mission.loadout;
    const A = ac.aam || 0, mrm = Math.floor(A / 2);
    const cm = cmFor(ac);
    return { srm: A - mrm, mrm, bombs: ac.bombs || 0, tanks: 0, massK: 1, dragK: 0, rcs: 1, fuel: 1, flares: cm[0], chaff: cm[1] };
  };

  // =====================================================================
  //  DYNAMIC CAMPAIGN
  // =====================================================================
  const OPS = ['Iron Monsoon', 'Silent Crest', 'Granite Shield', 'Black Tide', 'Western Gate', 'Long Ember', 'Distant Thunder', 'Cobalt Reach'];
  W.Campaign = {
    fresh(phase) {
      const p = phase || 1, k = Math.min(100, 65 + p * 10);
      return { op: pick(OPS), phase: p, day: 1, air: k, sam: k, ground: k + 5, front: 0, intel: 0, results: [] };
    },
    ensure(s) { const q = s.squadron; if (!q) return null; if (!q.campaign) q.campaign = this.fresh(1); return q.campaign; },
    scale(c) { c = c || W.CAMPAIGN; if (!c) return { air: 1, sam: 1, ground: 1 }; return { air: clamp(c.air / 80, 0.35, 1.4), sam: clamp(c.sam / 80, 0.35, 1.4), ground: clamp(c.ground / 80, 0.4, 1.4) }; },
    frontText(c) {
      const f = c.front;
      if (f >= 60) return 'Enemy forces are falling back across the whole front.';
      if (f >= 20) return 'Friendly forces are advancing.';
      if (f > -20) return 'The front line is holding.';
      if (f > -60) return 'Enemy forces are pushing forward.';
      return 'The front is close to collapse.';
    },
    // mission kinds ordered by what the theatre needs most
    priorities(c, kinds) {
      const need = k => {
        if (k === 'cap') return c.air;
        if (k === 'sead') return c.sam + 5;
        if (k === 'strike' || k === 'strikeNight' || k === 'deep') return c.ground + (c.sam < 40 ? 10 : 0);
        if (k === 'recon') return 55 - c.intel * 10;
        return 45;
      };
      return kinds.map(k => ({ k, v: need(k) + Math.random() * 30 })).sort((a, b) => b.v - a.v).map(x => x.k);
    },
    // apply a mission result; returns a one-line summary for the debrief
    apply(s, kind, r) {
      const c = this.ensure(s); if (!c || r.aborted) return '';
      const before = { air: c.air, sam: c.sam, ground: c.ground, front: c.front };
      const ok = r.passed, ex = r.extra || {};
      c.day++;
      if (kind === 'cap') { if (ok) { c.air -= 7 + (r.kills || 0) * 3; c.front += 4; } else { c.air += 4; c.front -= 5; } }
      else if (kind === 'sead') { c.sam -= ok ? 16 : (ex.samKills || 0) * 4; if (!ok) c.front -= 3; else c.front += 3; }
      else if (kind === 'strike' || kind === 'strikeNight' || kind === 'deep') {
        if (ok) { c.ground -= kind === 'deep' ? 16 : 11; c.front += kind === 'deep' ? 12 : 8; } else { c.ground += 3; c.front -= 6; }
        c.sam -= (ex.samKills || 0) * 4; c.air -= (ex.airKills || 0) * 3;
      }
      else if (kind === 'recon') { if (ok) { c.intel = Math.min(3, c.intel + 1); c.front += 2; } }
      else { if (ok) c.front += 3; else c.front -= 2; }
      if (kind !== 'recon' && c.intel > 0 && (kind === 'strike' || kind === 'deep' || kind === 'sead')) c.intel--;
      // the enemy rebuilds between missions
      c.air = clamp(c.air + 2, 0, 120); c.sam = clamp(c.sam + 2, 0, 120); c.ground = clamp(c.ground + 2, 0, 120); c.front = clamp(c.front, -100, 100);
      const d = k => Math.round(c[k] - before[k]);
      const parts = [];
      if (d('air')) parts.push('enemy air ' + (d('air') > 0 ? '+' : '') + d('air'));
      if (d('sam')) parts.push('air defences ' + (d('sam') > 0 ? '+' : '') + d('sam'));
      if (d('ground')) parts.push('ground forces ' + (d('ground') > 0 ? '+' : '') + d('ground'));
      let msg = 'Operation ' + c.op + ', day ' + c.day + ': ' + (parts.length ? parts.join(', ') + '. ' : '') + this.frontText(c);
      c.results.unshift({ kind, ok, day: c.day }); if (c.results.length > 20) c.results.length = 20;
      if (c.front >= 100 || (c.air < 15 && c.sam < 15 && c.ground < 25)) {
        msg += ' The enemy has agreed to a ceasefire: Operation ' + c.op + ' is over. A new operation begins.';
        W.Career.addLog(s, 'Operation ' + c.op + ' ended in a ceasefire after ' + c.day + ' days.');
        s.squadron.campaign = this.fresh(c.phase + 1); s.squadron.opsWon = (s.squadron.opsWon || 0) + 1;
      } else if (c.front <= -100) {
        msg += ' The front has collapsed and the squadron is pulled back. A new operation begins.';
        W.Career.addLog(s, 'Operation ' + c.op + ' ended with the front collapsing after ' + c.day + ' days.');
        s.squadron.campaign = this.fresh(Math.max(1, c.phase));
      }
      return msg;
    }
  };
  // results feed the campaign
  {
    const orig = W.Career.squadronResult;
    W.Career.squadronResult = function (s, r, kind) {
      const out = orig.call(this, s, r, kind);
      const m = W.Campaign.apply(s, kind, r);
      if (m) out.msg = (out.msg ? out.msg + ' ' : '') + m;
      return out;
    };
    const origBoard = W.Career.missionBoard;
    W.Career.missionBoard = function (s) {
      const c = W.Campaign.ensure(s); W.CAMPAIGN = c;
      const a = W.AC[s.assignment.acId];
      const kinds = Array.from(new Set(W.missionsForAircraft(a)));
      if (kinds.length < 2) return origBoard.call(this, s);
      const order = W.Campaign.priorities(c, kinds);
      const lvl = s.squadron.missions;
      return order.slice(0, 3).map(k => { const m = W.makeMission(k, a, lvl); return { kind: k, name: m.name, brief: m.brief, lvl }; });
    };
  }
  // strike-capable aircraft also get deep strike and SEAD tasking
  {
    const orig = W.missionsForAircraft;
    W.missionsForAircraft = function (ac) {
      const l = orig(ac).slice();
      if ((ac.role === 'fighter' && ac.bombs) || ac.role === 'strike' || ac.role === 'attack') { l.push('deep'); if (ac.aam || ac.guns) l.push('sead'); }
      if (ac.role === 'bomber' || ac.role === 'stealth') l.push('deep');
      return l;
    };
    const origMake = W.makeMission;
    W.makeMission = function (kind, ac, lvl) {
      if (kind === 'deep') return W.MISSION_GEN.deep(ac, lvl);
      if (kind === 'sead') return W.MISSION_GEN.sead(ac, lvl);
      return origMake(kind, ac, lvl);
    };
  }

  // =====================================================================
  //  DEEP STRIKE: refuel, low-level ingress, strike in a ground battle, egress past interceptors
  // =====================================================================
  function baseFor(ac) { return ac.carrier ? new T.Vector3((W.CARRIER_POS || { x: 32000 }).x, 0, (W.CARRIER_POS || { z: 4000 }).z) : new T.Vector3(0, 0, 0); }
  const ftm = ft => ft / 3.28084;
  W.MISSION_GEN.deep = function (ac, lvl) {
    const C = W.Campaign.scale();
    const bomber = ac.role === 'bomber' || ac.role === 'stealth';
    const dist = (bomber ? 75000 : 58000) * (W.Campaign.depth ? W.Campaign.depth() : 1);
    // route laid out relative to the home base: targets inland to the north and away from the sea
    const dir = new T.Vector3(-SX(0.55), 0, -0.83).normalize(), side = new T.Vector3(-dir.z, 0, dir.x);
    const at = (k, s) => dir.clone().multiplyScalar(dist * k).addScaledVector(side, s || 0);
    const plan = {
      tanker: at(0.3, 4000), push: at(0.45, 0), low1: at(0.6, 6000), low2: at(0.76, -5000), ip: at(0.9, 0), tgt: at(1, 0), egress: at(0.8, 14000),
      sams: [], intercept: at(1.35, -8000)
    };
    const nS = clamp(Math.round((2 + Math.floor(lvl / 3)) * C.sam), 1, 5);
    for (let i = 0; i < nS; i++) plan.sams.push({ p: at(0.55 + i * 0.12, (i % 2 ? 1 : -1) * rnd(2000, 7000)), r: 10000 + lvl * 400 });
    plan.nArmor = clamp(Math.round(5 * C.ground), 3, 7);
    plan.nInt = clamp(Math.round((1 + Math.floor(lvl / 4)) * C.air), 1, 3);
    return W.missionBase({
      kind: 'deep', name: bomber ? 'Deep interdiction' : 'Deep strike', plan,
      brief: 'A multi-phase strike ' + Math.round(dist / 1852) + ' NM behind the lines. Take on fuel from the tanker, then push low (below 500 ft) past the SAM belt to the IP. Destroy the enemy armour attacking our forces, egress through the EGRESS point past any interceptors, and recover.',
      tips: ['Refuel first: you start with ' + (bomber ? '70' : '60') + '% fuel. Match the tanker\'s speed and close slowly from behind and below.', 'Below 360 ft the SAM radars cannot see you. The red rings show their reach.', 'Wingmen can lase your target (Tab, 5) so guided bombs need no lock of your own.', 'Countermeasures: N flares against IR missiles, O chaff against radar missiles. Beam a radar missile to notch it.'],
      carrier: ac.carrier, start: ac.carrier ? 'carrier' : 'runway',
      setup(ctx) {
        const P = ctx.plane, B = ctx.carrier ? ctx.carrier.pos.clone().setY(0) : new T.Vector3(0, 0, 0);
        const abs = v => B.clone().add(v);
        const S = ctx.state; S.phase = 0; S.highT = 0; S.k = 0;
        ctx.title = this.name; ctx.mapRange = 60000;
        if (STEALTH.includes(ac.id)) ctx.stealthFactor = 0.3;
        P.fuel = bomber ? 0.7 : 0.6;
        W.Radio.start(ctx);
        // tanker on its orbit
        S.r = W.refuelSetup(ctx, { alt: 5500, speed: P.ac.prop ? 100 : 150 });
        S.anchor = abs(plan.tanker).setY(5500); S.r.tanker.pos.copy(S.anchor).add(new T.Vector3(7000, 0, 0)); S.r.tanker.hdg = 0;
        S.mk = { tk: ctx.marker(() => S.r && S.r.tanker.alive ? S.r.tanker.pos : null, 'TANKER', 'friend', W.HUDCOL.CYAN) };
        S.wp = { push: abs(plan.push), low1: abs(plan.low1), low2: abs(plan.low2), ip: abs(plan.ip), egress: abs(plan.egress) };
        Object.values(S.wp).forEach(v => { v.y = W.terrainHeight(v.x, v.z) + 150; });
        S.mk.push = ctx.marker(S.wp.push, 'PUSH', 'wp');
        plan.sams.forEach(sm => { const p = abs(sm.p); ctx.threat(p.x, p.z, sm.r); });
        const T0 = abs(plan.tgt);
        ctx.battle = new W.GroundBattle(ctx, T0.x, T0.z, { n: plan.nArmor, dir: Math.atan2(-dir.x, dir.z), aaa: 2 });
        S.n = Math.min(4, plan.nArmor);
        ctx.o1 = ctx.obj('Refuel from the tanker (fuel 90%)', 15);
        ctx.o2 = ctx.obj('Push low from PUSH to the IP', 15);
        ctx.o3 = ctx.obj('Destroy the enemy armour (0/' + S.n + ')', 45);
        ctx.o4 = ctx.obj('Egress through the EGRESS point', 10);
        ctx.o5 = ctx.obj(ac.carrier ? 'Recover aboard the ship' : 'Return to base and land', 15);
        if (W.wingmenFor(ac, lvl) && ac.role !== 'stealth') new W.Wingmen(ctx, W.wingmenFor(ac, lvl));
        if (!ctx.f.opts.mission.loadout) ctx.f.ammo.bombs = Math.max(ctx.f.ammo.bombs, S.n + 2);
        ctx.f.weaponSel = ctx.f.ammo.bombs > 0 ? 'bomb' : ctx.f.weaponSel;
        ctx.lowFloor = 25; ctx.earlyPenalty = 10;
        S.intAt = abs(plan.intercept);
      },
      update(ctx, dt) {
        const S = ctx.state, P = ctx.plane;
        ctx.updateThreats(dt);
        if (ctx.wingmen) ctx.wingmen.update(dt);
        // tanker orbit and refuelling
        if (S.r) {
          const t = S.r.tanker, rel = t.pos.clone().sub(S.anchor), a = Math.atan2(rel.z, rel.x) + 0.35;
          t.flyToward(S.anchor.clone().add(new T.Vector3(Math.cos(a) * 7000, 0, Math.sin(a) * 7000)), S.r.spd, dt, 1.4);
          if (!ctx.o1.done && !ctx.o1.failed && P.pos.distanceTo(t.pos) < 3000) W.refuelUpdate(ctx, S.r, dt); else if (!S.r.connected) ctx.station = null;
          if (P.pos.distanceTo(t.pos) < (t.model.userData.length || 40) * 0.45) P.crash('Collided with the tanker');
          if (!ctx.o1.done && P.fuel >= 0.9) { ctx.done(ctx.o1); ctx.prec(100 - S.r.disc * 10, 1); ctx.station = null; S.r.connected = false; ctx.say('Tanker: you are topped off. Cleared to push. Good hunting.'); }
        }
        // push and the low-level leg
        if (S.phase === 0 && Math.hypot(P.pos.x - S.wp.push.x, P.pos.z - S.wp.push.z) < 3500) {
          S.phase = 1; ctx.unmark(S.mk.push);
          if (!ctx.o1.done) { ctx.failObj(ctx.o1); ctx.note('Pushed without refuelling'); }
          S.mk.l1 = ctx.marker(S.wp.low1, 'LOW 1', 'wp'); ctx.say('Pushing. Get down below 500 feet and stay there.', true);
        }
        if (S.phase >= 1 && S.phase <= 3) { if (ctx.agl() > ftm(500)) S.highT += dt; }
        if (S.phase === 1 && Math.hypot(P.pos.x - S.wp.low1.x, P.pos.z - S.wp.low1.z) < 2500) { S.phase = 2; ctx.unmark(S.mk.l1); S.mk.l2 = ctx.marker(S.wp.low2, 'LOW 2', 'wp'); }
        if (S.phase === 2 && Math.hypot(P.pos.x - S.wp.low2.x, P.pos.z - S.wp.low2.z) < 2500) { S.phase = 3; ctx.unmark(S.mk.l2); S.mk.ip = ctx.marker(S.wp.ip, 'IP', 'wp'); }
        if (S.phase === 3 && Math.hypot(P.pos.x - S.wp.ip.x, P.pos.z - S.wp.ip.z) < 3000) {
          S.phase = 4; ctx.unmark(S.mk.ip); ctx.done(ctx.o2); ctx.prec(100 - S.highT * 3, 2); if (S.highT > 5) ctx.note('Time above 500 ft on the low-level leg: ' + Math.round(S.highT) + ' s');
          ctx.say('IP. Friendly forces are under attack, armour is in the open. Cleared hot.', true); S.ipT = ctx.time;
        }
        if (S.phase < 4 && Math.hypot(P.pos.x - S.wp.ip.x, P.pos.z - S.wp.ip.z) < 3000 && S.phase > 0) S.phase = 3;
        // interceptors once the strike is under way
        if (!S.intSpawned && (S.phase >= 4 && (ctx.time - S.ipT > 60 || ctx.o3.done))) {
          S.intSpawned = true;
          for (let i = 0; i < plan.nInt; i++) {
            const b = ctx.ai('BANDIT', { pos: S.intAt.clone().add(new T.Vector3(i * 900, 3500 + i * 300, i * 600)), hdg: 180, speed: 240, hostile: true, label: 'BANDIT', turn: 10 + lvl * 0.3 });
            b.idx = i; W.banditBrain(ctx, b, { patrol: P.pos.clone(), delay: 10 + i * 6, mrm: 2, srm: 2 });
          }
          ctx.say('Overlord: interceptors scrambled from the north, heading your way.', true, 'awacs');
        }
        ctx.o3.text = 'Destroy the enemy armour (' + Math.min(S.k, S.n) + '/' + S.n + ')';
        if (S.k >= S.n && !ctx.o3.done) { ctx.done(ctx.o3); S.mk.eg = ctx.marker(S.wp.egress, 'EGRESS', 'wp', W.HUDCOL.GREEN); ctx.say('Shack! Armour destroyed. Egress through the EGRESS point.', true); }
        if (ctx.o3.done && !ctx.o4.done && Math.hypot(P.pos.x - S.wp.egress.x, P.pos.z - S.wp.egress.z) < 4000) { ctx.done(ctx.o4); ctx.unmark(S.mk.eg); ctx.canEndEarly = true; ctx.say('Fenced out. RTB.', true); }
        if (ctx.o4.done && W.recovery(ctx, null, dt)) { ctx.done(ctx.o5); ctx.complete('Deep strike complete'); }
        if (ctx.time > 4200) ctx.fail('Mission time expired');
      },
      onKill(ctx, t) {
        const S = ctx.state;
        if (t.kind === 'sam') { ctx.extra.samKills = (ctx.extra.samKills || 0) + 1; ctx.say('SAM site destroyed.'); return; }
        if (!t.ground) { ctx.extra.airKills = (ctx.extra.airKills || 0) + 1; ctx.say('Splash one!'); return; }
        if (t.isAAA) { ctx.say('AAA destroyed.'); return; }
        if (t.side === 'enemy') S.k++;
      },
      onBomb(ctx, guided, tgt) { if (tgt) ctx.prec(guided ? 90 : 70, 0.4); },
      onTouchdown(ctx, td) { if (ctx.o4.done) { const g = ctx.gradeLanding(td); ctx.prec(g.v, 2); ctx.note('Landing: ' + g.text); } }
    });
  };

  // =====================================================================
  //  SEAD: destroy the SAM sites protecting a corridor
  // =====================================================================
  W.MISSION_GEN.sead = function (ac, lvl) {
    const C = W.Campaign.scale();
    const dir = new T.Vector3(-SX(0.7), 0, -0.71).normalize(), side = new T.Vector3(-dir.z, 0, dir.x);
    const n = clamp(Math.round((3 + Math.floor(lvl / 4)) * C.sam), 2, 5);
    const plan = { sams: [], corridor: dir.clone().multiplyScalar(40000) };
    for (let i = 0; i < n; i++) plan.sams.push({ p: dir.clone().multiplyScalar(30000 + i * 6000).addScaledVector(side, (i % 2 ? 1 : -1) * rnd(2500, 6500)), r: 11000 + lvl * 300 });
    return W.missionBase({
      kind: 'sead', name: 'Suppression of air defences', plan,
      brief: n + ' SAM sites guard the corridor the strike packages will use tomorrow. Destroy all of them, then recover. Radar missiles home on a SAM\'s radar while it is emitting.',
      tips: ['Select radar missiles (R) and designate a SAM (T): inside its ring the missile locks on its radar emissions.', 'Fly low to approach unseen, then pop up to attack. Beam incoming missiles and drop chaff (O).', 'Wingmen: Tab, 4 sends them after the SAMs.'],
      carrier: ac.carrier, start: ac.carrier ? 'carrier' : 'runway',
      setup(ctx) {
        const B = ctx.carrier ? ctx.carrier.pos.clone().setY(0) : new T.Vector3(0, 0, 0);
        ctx.title = 'SEAD'; ctx.mapRange = 50000;
        if (STEALTH.includes(ac.id)) ctx.stealthFactor = 0.3;
        W.Radio.start(ctx);
        ctx.state.k = 0; ctx.state.n = n;
        plan.sams.forEach(sm => { const p = B.clone().add(sm.p); const th = ctx.threat(p.x, p.z, sm.r, { marker: true }); th.site.label = 'SAM'; });
        ctx.o1 = ctx.obj('Destroy the SAM sites (0/' + n + ')', 80);
        ctx.o2 = ctx.obj(ac.carrier ? 'Recover aboard the ship' : 'Return to base and land', 20);
        if (W.wingmenFor(ac, lvl)) new W.Wingmen(ctx, W.wingmenFor(ac, lvl));
        ctx.earlyPenalty = 10;
      },
      update(ctx, dt) {
        ctx.updateThreats(dt);
        if (ctx.wingmen) ctx.wingmen.update(dt);
        const S = ctx.state;
        ctx.o1.text = 'Destroy the SAM sites (' + S.k + '/' + S.n + ')';
        if (S.k >= S.n && !ctx.o1.done) { ctx.done(ctx.o1); ctx.canEndEarly = true; ctx.say('All SAM sites down. The corridor is open. RTB.', true); }
        if (ctx.o1.done && W.recovery(ctx, null, dt)) { ctx.done(ctx.o2); ctx.complete('SEAD complete'); }
        if (ctx.time > 3200) ctx.fail('Mission time expired');
      },
      onKill(ctx, t) { if (t.kind === 'sam') { ctx.state.k++; ctx.extra.samKills = (ctx.extra.samKills || 0) + 1; ctx.say('Emitter down.'); } else if (!t.ground) ctx.extra.airKills = (ctx.extra.airKills || 0) + 1; },
      onTouchdown(ctx, td) { if (ctx.o1.done) { const g = ctx.gradeLanding(td); ctx.prec(g.v, 2); ctx.note('Landing: ' + g.text); } }
    });
  };

  // =====================================================================
  //  BRIEFING MAP: terrain, route, targets and threat rings
  // =====================================================================
  W.drawPlanMap = function (cv, m, start) {
    const plan = m.plan; if (!plan || !cv) return;
    const g = cv.getContext('2d'), w = cv.width, h = cv.height;
    const carrier = start === 'cat' || start === 'deckRun';
    const B = carrier ? new T.Vector3((W.CARRIER_POS || { x: 32000 }).x, 0, (W.CARRIER_POS || { z: 4000 }).z) : new T.Vector3(0, 0, 0);
    const pts = [];
    const add = (v, label, kind, r) => { if (!v) return; const p = B.clone().add(v); pts.push({ x: p.x, z: p.z, label, kind, r }); };
    ['tanker', 'push', 'low1', 'low2', 'ip', 'tgt', 'egress'].forEach(k => add(plan[k], { tanker: 'TANKER', push: 'PUSH', low1: 'LOW 1', low2: 'LOW 2', ip: 'IP', tgt: 'TARGET', egress: 'EGRESS' }[k], k === 'tgt' ? 'tgt' : 'wp'));
    (plan.sams || []).forEach(s => add(s.p, 'SAM', 'sam', s.r));
    if (plan.bandits) plan.bandits.forEach(b => add(b, 'BANDITS', 'air'));
    if (plan.target) add(plan.target, 'TARGET', 'tgt');
    pts.push({ x: B.x, z: B.z, label: carrier ? 'SHIP' : 'BASE', kind: 'base' });
    let x0 = Math.min(...pts.map(p => p.x - (p.r || 0))), x1 = Math.max(...pts.map(p => p.x + (p.r || 0)));
    let z0 = Math.min(...pts.map(p => p.z - (p.r || 0))), z1 = Math.max(...pts.map(p => p.z + (p.r || 0)));
    const pad = 6000; x0 -= pad; x1 += pad; z0 -= pad; z1 += pad;
    const sc = Math.min(w / (x1 - x0), h / (z1 - z0)); const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
    const X = x => w / 2 + (x - cx) * sc, Y = z => h / 2 + (z - cz) * sc;
    // terrain
    const img = g.createImageData(w, h), N = 3;
    for (let j = 0; j < h; j += N) for (let i = 0; i < w; i += N) {
      const wx = cx + (i - w / 2) / sc, wz = cz + (j - h / 2) / sc;
      const e = W.terrainHeight ? W.terrainHeight(wx, wz) : 0;
      let r, gg, b;
      if (e <= 0.5) { r = 28; gg = 52; b = 78; } else { const k = Math.min(1, e / 1200); r = 58 + k * 110; gg = 74 + k * 80; b = 52 + k * 60; }
      for (let dj = 0; dj < N && j + dj < h; dj++) for (let di = 0; di < N && i + di < w; di++) { const o = ((j + dj) * w + i + di) * 4; img.data[o] = r; img.data[o + 1] = gg; img.data[o + 2] = b; img.data[o + 3] = 255; }
    }
    g.putImageData(img, 0, 0);
    // threat rings
    pts.filter(p => p.r).forEach(p => { g.fillStyle = 'rgba(255,70,70,0.14)'; g.strokeStyle = 'rgba(255,90,90,0.9)'; g.lineWidth = 1.5; g.beginPath(); g.arc(X(p.x), Y(p.z), p.r * sc, 0, Math.PI * 2); g.fill(); g.stroke(); });
    // route
    const route = ['tanker', 'push', 'low1', 'low2', 'ip', 'tgt', 'egress'].filter(k => plan[k]).map(k => B.clone().add(plan[k]));
    if (route.length) {
      g.strokeStyle = 'rgba(111,214,255,0.95)'; g.setLineDash([7, 5]); g.lineWidth = 2; g.beginPath(); g.moveTo(X(B.x), Y(B.z));
      route.forEach(p => g.lineTo(X(p.x), Y(p.z))); g.lineTo(X(B.x), Y(B.z)); g.stroke(); g.setLineDash([]);
    } else if (plan.target || plan.bandits) { const tp = B.clone().add(plan.target || plan.bandits[0]); g.strokeStyle = 'rgba(111,214,255,0.95)'; g.setLineDash([7, 5]); g.beginPath(); g.moveTo(X(B.x), Y(B.z)); g.lineTo(X(tp.x), Y(tp.z)); g.stroke(); g.setLineDash([]); }
    if (plan.tanker) { const t = B.clone().add(plan.tanker); g.strokeStyle = 'rgba(111,214,255,0.7)'; g.beginPath(); g.arc(X(t.x), Y(t.z), 7000 * sc, 0, Math.PI * 2); g.stroke(); }
    // symbols
    g.font = '600 12px Bahnschrift, Segoe UI, Arial'; g.textAlign = 'center';
    pts.forEach(p => {
      const px = X(p.x), py = Y(p.z);
      g.fillStyle = p.kind === 'sam' ? '#ff6060' : p.kind === 'tgt' ? '#ffb14d' : p.kind === 'air' ? '#ff6060' : p.kind === 'base' ? '#7dff9a' : '#6fd6ff';
      g.strokeStyle = '#08121c'; g.lineWidth = 3;
      if (p.kind === 'sam') { g.beginPath(); g.moveTo(px, py - 7); g.lineTo(px + 6, py + 5); g.lineTo(px - 6, py + 5); g.closePath(); g.stroke(); g.fill(); }
      else if (p.kind === 'tgt') { g.strokeRect(px - 6, py - 6, 12, 12); g.fillRect(px - 6, py - 6, 12, 12); }
      else if (p.kind === 'base') { g.beginPath(); g.arc(px, py, 6, 0, Math.PI * 2); g.stroke(); g.fill(); }
      else { g.beginPath(); g.moveTo(px, py - 6); g.lineTo(px + 6, py); g.lineTo(px, py + 6); g.lineTo(px - 6, py); g.closePath(); g.stroke(); g.fill(); }
      g.lineWidth = 3; g.strokeText(p.label, px, py - 11); g.fillText(p.label, px, py - 11);
    });
    // scale bar and north arrow
    const nm = 10 * 1852 * sc; g.strokeStyle = '#e9f1f7'; g.lineWidth = 2; g.beginPath(); g.moveTo(14, h - 16); g.lineTo(14 + nm, h - 16); g.stroke();
    g.fillStyle = '#e9f1f7'; g.textAlign = 'left'; g.fillText('10 NM', 14, h - 24); g.textAlign = 'center'; g.fillText('N', w - 18, 20); g.beginPath(); g.moveTo(w - 18, 26); g.lineTo(w - 23, 38); g.lineTo(w - 13, 38); g.closePath(); g.fill();
  };
})();

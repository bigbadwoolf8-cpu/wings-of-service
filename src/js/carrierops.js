// Carrier operations: the catapult sequence (hook-up, tension, salute, launch) with the jet blast
// deflector, deck crew in their coloured jerseys, the LSO talking the pilot down the glideslope,
// wave-offs with the lens lights, and a grade for every pass.
'use strict';
(function () {
  const W = window.WOS;
  const T = THREE;
  const D2R = Math.PI / 180;

  // ---- a deck crewman: body, legs, head with cranial helmet, two arms that can be posed ----
  const JERSEY = { yellow: 0xe8c21e, green: 0x2e9a3e, red: 0xc62a22, purple: 0x6d3aa6, blue: 0x2d5fc4, white: 0xeeeeee, brown: 0x7a5232 };
  const matCache = {};
  const M = (c) => matCache[c] || (matCache[c] = new T.MeshStandardMaterial({ color: c, roughness: 0.85, metalness: 0 }));
  function crewman(col) {
    const g = new T.Group();
    const legs = new T.Mesh(new T.BoxGeometry(0.34, 0.85, 0.22), M(0x33363b)); legs.position.y = 0.43; g.add(legs);
    const body = new T.Mesh(new T.BoxGeometry(0.44, 0.62, 0.26), M(JERSEY[col])); body.position.y = 1.15; g.add(body);
    const head = new T.Mesh(new T.SphereGeometry(0.13, 10, 8), M(0xc99a76)); head.position.y = 1.6; g.add(head);
    const helmet = new T.Mesh(new T.SphereGeometry(0.15, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.55), M(JERSEY[col])); helmet.position.y = 1.62; g.add(helmet);
    const arm = (s) => { const pv = new T.Group(); pv.position.set(s * 0.28, 1.42, 0); const a = new T.Mesh(new T.BoxGeometry(0.11, 0.62, 0.11), M(JERSEY[col])); a.position.y = -0.31; pv.add(a); g.add(pv); return pv; };
    g.userData.armL = arm(-1); g.userData.armR = arm(1);
    g.traverse(o => { if (o.isMesh) o.castShadow = true; });
    return g;
  }
  function pose(m, kind, t) {
    if (!m || !m.userData || !m.userData.armL) return;
    const L = m.userData.armL, R = m.userData.armR;
    if (kind === 'idle') { L.rotation.set(0, 0, 0.15); R.rotation.set(0, 0, -0.15); }
    else if (kind === 'wave') { L.rotation.set(0, 0, 2.6 + Math.sin(t * 5) * 0.35); R.rotation.set(0, 0, -2.6 - Math.sin(t * 5) * 0.35); }
    else if (kind === 'tension') { L.rotation.set(0, 0, 2.9); R.rotation.set(-Math.PI / 2 + Math.sin(t * 9) * 0.5, 0, -0.2); } // fingers up, the other hand turning: run it up
    else if (kind === 'launch') { L.rotation.set(0, 0, 0.2); R.rotation.set(-1.7, 0, -0.1); m.rotation.x = 0.5; } // crouch and point down the deck
    else if (kind === 'point') { L.rotation.set(0, 0, 0.15); R.rotation.set(-Math.PI / 2, 0, 0); }
  }

  // ---- set up the ship: crew, jet blast deflector, lens wave-off lights ----
  function equip(C) {
    if (C.ops) return C.ops;
    const g = C.mesh, cfg = C.cfg, dk = 18.02, ops = { crew: [], t: 0 };
    C.ops = ops;
    const cats = C.cats || [];
    const cat = cats[0];
    if (cat) {
      // shooter beside catapult one, a yellow director ahead, green hook-up crew behind the wheels
      ops.shooter = crewman('green'); ops.shooter.position.set(cat.x - 9, dk, cat.z - 6); ops.shooter.rotation.y = -Math.PI / 2; g.add(ops.shooter);
      ops.director = crewman('yellow'); ops.director.position.set(cat.x + 1, dk, cat.z - 28); g.add(ops.director);
      const hook = crewman('green'); hook.position.set(cat.x + 4, dk, cat.z + 3); hook.rotation.y = Math.PI; g.add(hook); ops.crew.push([hook, 'idle']);
      const safe = crewman('white'); safe.position.set(cat.x + 11, dk, cat.z + 10); g.add(safe); ops.crew.push([safe, 'idle']);
      // jet blast deflector: hinged panel behind the shuttle start
      const jbd = new T.Group(); jbd.position.set(cat.x, dk, cat.z + 16);
      const pnl = new T.Mesh(new T.BoxGeometry(14, 4.2, 0.35), M(0x6c7075)); pnl.position.y = 2.1; jbd.add(pnl); g.add(jbd); ops.jbd = jbd;
    }
    // a scatter of crew along the island side and the bow
    const kinds = ['yellow', 'purple', 'red', 'blue', 'brown', 'white', 'purple', 'red', 'yellow', 'blue'];
    kinds.forEach((k, i) => {
      const m = crewman(k); const side = cfg.beam * 0.33;
      m.position.set(side + Math.sin(i * 2.3) * 5, dk, -cfg.length * 0.35 + i * cfg.length * 0.07); m.rotation.y = i * 1.7; g.add(m); ops.crew.push([m, i % 4 === 0 ? 'point' : 'idle']);
    });
    // LSO platform: two figures in white at the port stern, beside the lens
    const L = C.landing;
    if (L) {
      const lx = -cfg.beam * 0.46, lz = cfg.length * 0.36;
      for (let i = 0; i < 2; i++) { const m = crewman('white'); m.position.set(lx + i * 1.2, dk, lz); m.rotation.y = Math.PI * 0.95; g.add(m); ops.crew.push([m, 'idle']); if (!i) ops.lso = m; }
      // the lens with its wave-off lights (red, flashing on a wave-off)
      const lens = new T.Group(); lens.position.set(-cfg.beam * 0.47, dk + 2.4, cfg.length * 0.08);
      lens.add(new T.Mesh(new T.BoxGeometry(0.6, 1.8, 2.2), M(0x2a2c2f)));
      ops.woMat = new T.MeshBasicMaterial({ color: 0x220000 });
      [-1.4, 1.4].forEach(z => { const b = new T.Mesh(new T.BoxGeometry(0.5, 0.5, 0.5), ops.woMat); b.position.set(0, 0, z); lens.add(b); });
      g.add(lens); ops.lens = lens;
    }
    return ops;
  }

  const say = (f, text) => { if (f.ctx && f.ctx.say) f.ctx.say(text, true); };

  W.CarrierOps = {
    // the launch key on the catapult: the salute, then the shot a moment later
    salute(f) {
      const C = f.world.carrier, P = f.plane, cs = f.catSeq;
      if (!C || !cs) return false;
      if (cs.phase !== 'tension') { f.hud.message(cs.phase === 'hookup' ? 'Wait: hooking up to the catapult' : 'Shooter is not ready', W.HUDCOL.AMBER, 2); return true; }
      if (P.throttle < 0.95) { f.hud.message('Run the engines up to full power before the salute', W.HUDCOL.AMBER, 3); return true; }
      cs.phase = 'salute'; cs.t = 0; say(f, 'Shooter: ready, ready… ');
      return true;
    },
    begin(f) { f.catSeq = { phase: 'hookup', t: 0 }; say(f, 'Yellow shirt: easy, easy… stop. Launch bar down, holdback on.'); },
    update(f, dt) {
      const C = f.world && f.world.carrier; if (!C) return;
      const ops = equip(C), P = f.plane; ops.t += dt;
      ops.crew.forEach(([m, k]) => m && pose(m, k === 'idle' && Math.sin(ops.t * 0.7 + m.position.z) > 0.92 ? 'wave' : k, ops.t));
      // catapult sequence
      const cs = f.catSeq;
      if (cs && P.onGround) {
        cs.t += dt;
        if (cs.phase === 'hookup') { pose(ops.director, 'wave', ops.t); pose(ops.shooter, 'idle', ops.t); if (cs.t > 3) { cs.phase = 'tension'; cs.t = 0; say(f, 'Shooter: take tension. Full power, then ' + W.keyName('launch') + ' to salute.'); } }
        else if (cs.phase === 'tension') { pose(ops.director, 'point', ops.t); pose(ops.shooter, 'tension', ops.t); }
        else if (cs.phase === 'salute') {
          pose(ops.shooter, 'launch', ops.t);
          if (cs.t > 1.6) { cs.phase = 'shot'; f.catReady = false; P.launchCat(P.ac.vs * 1.25 + 8); W.audio.thump(); f.app.input.rumble && f.app.input.rumble(1, 1800); say(f, 'Shooter: launch!'); }
        }
      }
      if (ops.shooter && (!cs || cs.phase === 'shot') && ops.shooter.rotation.x > 0) { ops.shooter.rotation.x = Math.max(0, ops.shooter.rotation.x - dt * 0.5); }
      if (cs && cs.phase === 'shot' && !P.cat && !P.onGround) f.catSeq = null;
      // jet blast deflector up while an aircraft sits on the catapult
      if (ops.jbd) { const want = cs && cs.phase !== 'shot' ? -1.05 : (cs ? -1.05 : 0); ops.jbd.rotation.x += (want - ops.jbd.rotation.x) * Math.min(1, dt * 0.8); if (!cs && ops.jbd.rotation.x < -0.01) ops.jbd.rotation.x *= 1 - Math.min(1, dt * 0.4); }
      this.lso(f, C, ops, dt);
    },
    // landing signal officer: ball call, corrections, wave-off, grade
    lso(f, C, ops, dt) {
      const P = f.plane, L = C.landing, S = ops.lsoS || (ops.lsoS = { cd: 0, called: false, devs: [], woT: 0 });
      S.woT = Math.max(0, S.woT - dt);
      if (ops.woMat) ops.woMat.color.setHex(S.woT > 0 && Math.floor(S.woT * 6) % 2 === 0 ? 0xff2020 : 0x220000);
      if (S.woT > 0 && ops.woMat) ops.woMat.color.multiplyScalar(6);
      if (!L || C.cfg.type === 'stovl' || P.onGround || P.crashed) { if (P.onGround) { S.called = false; S.devs = []; } return; }
      const fr = C.landingFrame(P.pos.x, P.pos.z), td = L.wires[Math.min(1, L.wires.length - 1)], dist = td - fr.along;
      if (dist < 0 || dist > 3000 || Math.abs(fr.lat) > 500) { if (dist > 3200) { S.called = false; S.devs = []; } return; }
      const ang = Math.atan2(P.pos.y - C.deckH, dist) / D2R - L.glide, dev = ang / 0.35;
      const lineup = -fr.lat / Math.max(30, dist) / D2R * 4;
      const vApp = P.ac.vs * 1.22, fast = P.V > vApp * 1.12, slow = P.V < vApp * 0.92;
      S.cd -= dt;
      if (!S.called && dist < 1500) {
        S.called = true; S.cd = 2.5;
        const ser = (P.model.userData.serial || '').split('-')[1] || '201';
        say(f, ser + ', ' + (P.ac.name.split(' ')[1] || P.ac.name.split(' ')[0]) + ' ball, ' + (P.fuel * (P.ac.fuelKg || 6000) / 1000 * 2.2).toFixed(1) + '.');
        setTimeout(() => say(f, 'Paddles: roger ball.'), 1100);
      }
      if (S.called) S.devs.push(Math.abs(dev) + Math.abs(lineup) * 0.3);
      // wave-off: dangerously low or high in close, badly lined up, or not configured to land
      const notReady = !P.gear || (P.ac.hook && !P.hook);
      if (dist < 750 && dist > 60 && S.woT <= 0 && (dev < -2.4 || dev > 3 || Math.abs(lineup) > 3.5 || notReady)) {
        S.woT = 3.5; S.waveoffs = (S.waveoffs || 0) + 1;
        say(f, notReady ? 'Wave off, wave off! ' + (!P.gear ? 'Check your gear!' : 'Hook up!') : 'Wave off, wave off! Power!');
        f.hud.message('WAVE OFF', W.HUDCOL.RED, 3); if (f.metrics) f.metrics.quirks.bolter++;
        return;
      }
      if (S.cd > 0 || !S.called || S.woT > 0) return;
      let call = null;
      if (dev < -1.8) call = 'Power! Power!'; else if (dev < -1.0) call = "You're low. Power."; else if (dev > 1.4) call = "You're high."; else if (dev > 0.9 && dist < 900) call = 'Easy with it.';
      else if (lineup > 1.6) call = 'Come left for lineup.'; else if (lineup < -1.6) call = 'Right for lineup.';
      else if (fast) call = "You're fast."; else if (slow) call = "You're slow. Power.";
      if (call) { say(f, 'Paddles: ' + call); S.cd = 2.6; }
    },
    // after a trap: the LSO's grade for the pass
    trapped(f, wire) {
      const C = f.world.carrier; if (!C || !C.ops) return;
      const S = C.ops.lsoS || { devs: [] }, a = S.devs.length ? S.devs.reduce((x, y) => x + y, 0) / S.devs.length : 1.5;
      const grade = a < 0.55 && wire === 3 ? 'OK, underline' : a < 0.8 ? 'OK pass' : a < 1.4 ? 'Fair pass' : 'No grade';
      setTimeout(() => say(f, 'Paddles: ' + grade + ', ' + wire + '-wire.'), 1500);
      S.devs = []; S.called = false;
    }
  };
})();

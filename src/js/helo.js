// Flyable helicopters: attack (AH-64E, Ka-52) and utility (UH-60M, Mi-17). Their own flight model:
// the throttle is the collective (about 65% holds a hover), the stick tilts the rotor disc, the rudder
// pedals turn the tail. Ground effect near the ground, translational lift above about 20 kt, and gentle
// landings anywhere on level ground. They get their own cockpit (big glass, chin window, two screens).
'use strict';
(function () {
  const W = window.WOS;
  const T = THREE;
  const D2R = Math.PI / 180, R2D = 180 / Math.PI, G = 9.81;
  const clamp = W.clamp;

  // ---------------- aircraft ----------------
  const base = { vs: 1, tw: 1, lapse: 0.9, ab: false, prop: false, carrier: false, hook: false, stovl: false, guided: false, crew: 2, minScore: 55, slots: [1, 2], pop: 3, status: 'active', subsonic: true, engines: 2, size: 1, note: '', heli: true, fixedGear: true, shape: 'helo' };
  const H = [
    { id: 'AH64E', name: 'AH-64E Apache Guardian', role: 'attack', vmax: 293 / 3.6, roll: 90, g: 3.5, guns: true, aam: 2, bombs: 8, guided: true, fuel: 140, color: 0x4f5544, rotor: 4, kind: 'attack', bases: ['Fort Novosel, Alabama'], note: 'Hellfire missiles are carried as the guided ground-attack weapon.' },
    { id: 'KA52', name: 'Ka-52 Alligator', role: 'attack', vmax: 300 / 3.6, roll: 90, g: 3.5, guns: true, aam: 2, bombs: 8, guided: true, fuel: 140, color: 0x5d6149, rotor: 3, coax: true, kind: 'attack', bases: ['Torzhok army aviation centre'] },
    { id: 'UH60M', name: 'UH-60M Black Hawk', role: 'transport', vmax: 294 / 3.6, roll: 70, g: 3, guns: false, aam: 0, bombs: 0, fuel: 160, color: 0x3d4238, rotor: 4, kind: 'utility', crew: 4, bases: ['Fort Campbell, Kentucky'] },
    { id: 'MI17', name: 'Mi-17V-5', role: 'transport', vmax: 250 / 3.6, roll: 60, g: 2.8, guns: false, aam: 0, bombs: 0, fuel: 180, color: 0x6b6a52, rotor: 5, kind: 'utility', crew: 3, bases: ['Hindon Air Force Station'] }
  ];
  H.forEach(h => { W.AC[h.id] = Object.assign({}, base, h); });
  // into the services' aircraft lists
  const add = (nat, br, ids) => { const b = W.NATIONS[nat] && W.NATIONS[nat].branches[br]; if (b) ids.forEach(id => { if (!b.aircraft.includes(id)) b.aircraft.push(id); }); };
  add('US', 'airforce', ['AH64E', 'UH60M']); add('UK', 'airforce', ['AH64E']); add('IN', 'airforce', ['AH64E', 'MI17']); add('RU', 'airforce', ['KA52', 'MI17']);
  W.isHeli = ac => !!(ac && ac.heli);

  // ---------------- models ----------------
  function mat(c, o) { return new T.MeshStandardMaterial(Object.assign({ color: c, roughness: 0.75, metalness: 0.15 }, o || {})); }
  function rotorHub(n, R, chord, darkM) {
    const g = new T.Group();
    for (let i = 0; i < n; i++) { const arm = new T.Group(); arm.rotation.y = i * Math.PI * 2 / n; const b = new T.Mesh(new T.BoxGeometry(chord, 0.06, R), darkM); b.position.z = R / 2; arm.add(b); g.add(arm); }
    const hub = new T.Mesh(new T.CylinderGeometry(0.32, 0.38, 0.35, 12), darkM); g.add(hub);
    const disc = new T.Mesh(new T.CircleGeometry(R, 40), new T.MeshBasicMaterial({ color: 0x1a1a1a, transparent: true, opacity: 0.1, depthWrite: false, side: T.DoubleSide }));
    disc.rotation.x = -Math.PI / 2; disc.userData.disc = true; g.add(disc);
    return g;
  }
  W.buildHelo = function (ac, ins) {
    const g = new T.Group(), body = mat(ac.color), dark = mat(0x1b1e21, { roughness: 0.5 }), glass = new T.MeshStandardMaterial({ color: 0x2a3a48, roughness: 0.08, metalness: 0.5, transparent: true, opacity: 0.55, depthWrite: false });
    const attack = ac.kind === 'attack';
    const L = attack ? 17.7 : ac.id === 'MI17' ? 18.4 : 19.8, R = ac.id === 'MI17' ? 10.6 : attack ? 7.3 : 8.2;
    const rotors = [];
    if (attack) {
      // narrow tandem fuselage, stepped canopy, stub wings with pods, chin sensor and gun
      const fus = new T.Mesh(new T.CapsuleGeometry(0.85, 5.6, 6, 14), body); fus.rotation.x = Math.PI / 2; fus.scale.set(0.9, 1, 1.2); fus.position.set(0, 0, -0.8); g.add(fus);
      const can = new T.Mesh(new T.SphereGeometry(0.8, 14, 10), glass); can.scale.set(0.85, 0.9, 2.6); can.position.set(0, 0.75, -2.6); g.add(can);
      const nose = new T.Mesh(new T.SphereGeometry(0.42, 12, 10), dark); nose.position.set(0, -0.2, -4.9); g.add(nose);
      const gun = new T.Mesh(new T.CylinderGeometry(0.06, 0.06, 1.6, 8), dark); gun.rotation.x = Math.PI / 2; gun.position.set(0, -0.85, -3.1); g.add(gun);
      const boom = new T.Mesh(new T.CylinderGeometry(0.3, 0.6, 7.6, 10), body); boom.rotation.x = Math.PI / 2; boom.position.set(0, 0.25, 5.4); g.add(boom);
      const stub = new T.Mesh(new T.BoxGeometry(5.0, 0.18, 1.1), body); stub.position.set(0, -0.15, -0.4); g.add(stub);
      [-2.1, -1.4, 1.4, 2.1].forEach((x, i) => { const p = new T.Mesh(new T.CylinderGeometry(i % 3 === 0 ? 0.26 : 0.2, 0.26, 1.7, 10), i % 3 === 0 ? dark : mat(0x8a8f80)); p.rotation.x = Math.PI / 2; p.position.set(x, -0.5, -0.4); g.add(p); });
      [-1, 1].forEach(s => { const eng = new T.Mesh(new T.CylinderGeometry(0.42, 0.42, 2.6, 12), body); eng.rotation.x = Math.PI / 2; eng.position.set(s * 0.85, 0.55, 0.2); g.add(eng); });
      const fin = new T.Mesh(new T.BoxGeometry(0.12, 2.2, 1.2), body); fin.position.set(0, 1.4, 9.0); fin.rotation.x = -0.25; g.add(fin);
      const tp = new T.Mesh(new T.BoxGeometry(3.2, 0.08, 0.75), body); tp.position.set(0, 0.35, 8.6); g.add(tp);
      // fixed landing gear
      [-1, 1].forEach(s => { const leg = new T.Mesh(new T.CylinderGeometry(0.06, 0.06, 1.0, 6), dark); leg.position.set(s * 1.0, -1.2, -1.9); leg.rotation.z = s * 0.3; g.add(leg); const wh = new T.Mesh(new T.CylinderGeometry(0.33, 0.33, 0.22, 14), dark); wh.rotation.z = Math.PI / 2; wh.position.set(s * 1.2, -1.65, -1.9); g.add(wh); });
      const tw = new T.Mesh(new T.CylinderGeometry(0.17, 0.17, 0.14, 10), dark); tw.rotation.z = Math.PI / 2; tw.position.set(0, -0.9, 8.6); g.add(tw);
    } else {
      // utility: a wide cabin with doors, twin engines on top, tail boom
      const cab = new T.Mesh(new T.CapsuleGeometry(1.15, 5.2, 6, 14), body); cab.rotation.x = Math.PI / 2; cab.scale.set(1.15, 1, 1); cab.position.set(0, 0, -0.6); g.add(cab);
      const ws = new T.Mesh(new T.SphereGeometry(1.0, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.55), glass); ws.rotation.x = -Math.PI / 2 + 0.5; ws.scale.set(1.15, 1, 0.9); ws.position.set(0, 0.25, -3.7); g.add(ws);
      [-1, 1].forEach(s => { const door = new T.Mesh(new T.BoxGeometry(0.04, 1.2, 1.6), dark); door.position.set(s * 1.33, -0.05, -0.6); g.add(door); });
      const hump = new T.Mesh(new T.BoxGeometry(1.4, 0.7, 3.2), body); hump.position.set(0, 1.25, -0.4); g.add(hump);
      const boom = new T.Mesh(new T.CylinderGeometry(0.32, 0.75, 8.8, 10), body); boom.rotation.x = Math.PI / 2; boom.position.set(0, 0.55, 6.6); g.add(boom);
      const fin = new T.Mesh(new T.BoxGeometry(0.14, 2.4, 1.3), body); fin.position.set(0, 1.7, 10.9); fin.rotation.x = -0.3; g.add(fin);
      const tp = new T.Mesh(new T.BoxGeometry(3.6, 0.08, 0.8), body); tp.position.set(0, 0.6, 10.4); g.add(tp);
      [-1, 1].forEach(s => { const wh = new T.Mesh(new T.CylinderGeometry(0.36, 0.36, 0.24, 14), dark); wh.rotation.z = Math.PI / 2; wh.position.set(s * 1.4, -1.55, -2.0); g.add(wh); const leg = new T.Mesh(new T.CylinderGeometry(0.07, 0.07, 0.9, 6), dark); leg.position.set(s * 1.25, -1.15, -2.0); g.add(leg); });
      const tw = new T.Mesh(new T.CylinderGeometry(0.2, 0.2, 0.16, 10), dark); tw.rotation.z = Math.PI / 2; tw.position.set(0, -0.6, 7.8); g.add(tw);
    }
    const mastY = attack ? 1.95 : 2.35, mz = attack ? -0.3 : -0.4;
    const mast = new T.Mesh(new T.CylinderGeometry(0.16, 0.22, 0.9, 8), dark); mast.position.set(0, mastY - 0.4, mz); g.add(mast);
    if (ac.coax) {
      const r1 = rotorHub(ac.rotor, R, 0.45, dark); r1.position.set(0, mastY, mz); g.add(r1); rotors.push({ m: r1, axis: 'y', s: 1 });
      const r2 = rotorHub(ac.rotor, R, 0.45, dark); r2.position.set(0, mastY + 0.9, mz); g.add(r2); rotors.push({ m: r2, axis: 'y', s: -1 });
    } else {
      const r1 = rotorHub(ac.rotor, R, ac.id === 'MI17' ? 0.55 : 0.5, dark); r1.position.set(0, mastY, mz); g.add(r1); rotors.push({ m: r1, axis: 'y', s: 1 });
      const tr = new T.Group(); tr.position.set(0.3, attack ? 1.6 : 1.95, attack ? 9.4 : 11.3);
      for (let i = 0; i < 4; i++) { const b = new T.Mesh(new T.BoxGeometry(0.05, 1.5, 0.2), dark); b.rotation.x = i * Math.PI / 4; tr.add(b); }
      g.add(tr); rotors.push({ m: tr, axis: 'x', s: 1 });
    }
    // national markings on the tail boom
    if (ins && W.liveryRoundelCanvas) {
      try {
        const c = W.liveryRoundelCanvas(ins, 128);
        const tx = new T.CanvasTexture(c); tx.colorSpace = T.SRGBColorSpace;
        const mm = new T.MeshBasicMaterial({ map: tx, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 });
        [-1, 1].forEach(s => { const p = new T.Mesh(new T.PlaneGeometry(0.85, 0.85), mm); p.position.set(s * (attack ? 0.5 : 0.62), attack ? 0.3 : 0.55, attack ? 4.4 : 5.2); p.rotation.y = s * Math.PI / 2; g.add(p); });
      } catch (e) { /* plain */ }
    }
    g.traverse(o => { if (o.isMesh && !o.material.transparent) { o.castShadow = true; o.receiveShadow = true; } });
    g.userData.length = L; g.userData.span = R * 2; g.userData.gearH = attack ? 1.98 : 1.9; g.userData.rotors = rotors;
    g.userData.genEyeCfg = new T.Vector3(0, attack ? 0.95 : 0.45, attack ? -2.1 : -3.2);
    g.userData.heli = true;
    return g;
  };
  {
    const bA = W.buildAircraft;
    W.buildAircraft = function (ac, ins) { return ac && ac.heli ? W.buildHelo(ac, ins) : bA(ac, ins); };
  }

  // ---------------- flight ----------------
  const P = W.Plane.prototype;
  const step0 = P.step;
  P.step = function (dt, inp, env) { if (this.ac.heli && !this.crashed) return this.heliStep(dt, inp, env); return step0.call(this, dt, inp, env); };
  P.heliStep = function (dt, inp, env) {
    const ac = this.ac;
    this.ctl = inp; this.gear = true; this.flaps = 0;
    if (!this._hInit) { this._hInit = true; if (!this.onGround) this.throttle = this.fm === 'sim' ? clamp(1 / (1.55 * Math.exp(-Math.max(0, this.pos.y) / 8500) * (Math.hypot(this.vel.x, this.vel.z) > 20 ? 1.12 : 1)), 0.4, 1) : 0.5; this.rotorRpm = this.onGround && this.throttle < 0.1 ? 0.95 : 1; }
    const s = env.surface(this.pos.x, this.pos.z); this.surface = s;
    const alt = this.pos.y, sigma = Math.exp(-Math.max(0, alt) / 8500);
    const wind = env.wind || new T.Vector3();
    const va = this.vel.clone().sub(wind); if (env.gust) va.sub(env.gust);
    this.V = Math.max(0.01, va.length()); this.mach = this.V / 340;
    // fuel (two turboshafts)
    const burn = this.engRun === false ? 0 : this.fuelBurn * (0.45 + this.throttle * 0.7);
    this.fuel = Math.max(0, this.fuel - burn * dt * (env.fuelScale || 1)); this._fuelRate = burn * (env.fuelScale || 1);
    const power = this.fuel > 0 && this.engRun !== false ? 1 : 0;
    // rotor speed: governed while the engines run, decays (autorotation) without them
    this.rotorRpm += ((power ? 1 : Math.min(1, 0.6 + this.V / 120 + Math.max(0, -this.vel.y) / 30)) - this.rotorRpm) * dt * (power ? 1.5 : 0.25);
    const SF = this._sf = W.sysFactors ? W.sysFactors(this) : { thrust: 1, elev: 1, ail: 1, rud: 1, bias: 0 };
    const sim = this.fm === 'sim';
    // attitude
    // attitude is kept as heading, pitch and bank here (not re-read from the quaternion every step)
    if (!this._hAtt || this._hAtt.q.angleTo(this.quat) > 0.02) this._hAtt = { h: this.heading(), p: this.pitchDeg(), r: this.rollDeg(), q: new T.Quaternion() };
    let hdg = this._hAtt.h, pitch = this._hAtt.p, roll = this._hAtt.r;
    const hv = Math.hypot(va.x, va.z);
    if (sim) {
      pitch += clamp(inp.pitch, -1, 1) * 32 * dt * SF.elev; roll += clamp(inp.roll, -1, 1) * 55 * dt * SF.ail;
      pitch += (Math.random() - 0.5) * 0.3 * dt * 10; // the rotor never sits perfectly still
    } else {
      // attitude command with self-levelling: the stick sets the disc tilt
      const pT = clamp(inp.pitch, -1, 1) * 24, rT = clamp(inp.roll, -1, 1) * 40;
      pitch += (pT - pitch) * Math.min(1, dt * 2.6) * SF.elev; roll += (rT - roll) * Math.min(1, dt * 3.2) * SF.ail;
    }
    pitch = clamp(pitch, -60, 60); roll = clamp(roll, -80, 80);
    // pedals turn the tail; at speed the fuselage streamlines and banking turns it
    let yawRate = clamp(inp.yaw, -1, 1) * 48 * SF.rud * (1 - 0.6 * clamp(hv / 60, 0, 1));
    if (hv > 15) yawRate += R2D * G * Math.tan(roll * D2R) / hv * clamp((hv - 15) / 20, 0, 1);
    if (!this.onGround) hdg += yawRate * dt;
    else hdg += clamp(inp.yaw, -1, 1) * 20 * dt * (this.throttle > 0.35 ? 1 : 0);
    if (this.onGround) { pitch += ((s.slope || 0) * 0 - pitch) * Math.min(1, dt * 4); roll += (0 - roll) * Math.min(1, dt * 4); }
    hdg = (hdg % 360 + 360) % 360;
    this.setAttitude(hdg, pitch, roll); this._hAtt.h = hdg; this._hAtt.p = pitch; this._hAtt.r = roll;
    this.w.set(0, 0, 0);
    // rotor thrust along the disc axis: collective, air density, rotor speed, ground effect, translational lift
    const h = Math.max(0.2, this.pos.y - this.gearH - (s.type === 'water' ? 0 : s.h));
    const D = (this.model.userData.span || 16);
    const ge = 1 + 0.18 * clamp(1 - h / D, 0, 1);
    const etl = 1 + 0.12 * clamp((hv - 8) / 12, 0, 1);
    const Tmax = 1.55 * G / Math.max(0.6, this.mK || 1);
    const avail = Tmax * sigma * ge * etl * this.rotorRpm * this.rotorRpm * (SF.thrust || 1) * (power ? 1 : 0.25 + 0.75 * clamp(this.rotorRpm - 0.6, 0, 1));
    const up = this.up;
    let thrust;
    if (sim) thrust = this.throttle * avail;
    else {
      // arcade: the collective asks for a climb or sink rate (50% holds the height, full up climbs at 8 m/s)
      const vyT = (this.throttle - 0.5) * 16;
      this.vyCmd = vyT;
      const need = (G + clamp((vyT - this.vel.y) * 1.8, -7, 7)) / Math.max(0.35, up.y);
      thrust = clamp(this.onGround && vyT < 0.5 ? Math.min(need, G * 0.6) : need, 0, avail);
    }
    const acc = up.clone().multiplyScalar(thrust);
    acc.y -= G;
    // drag: the fuselage in forward flight, the rotor disc against climbing and sinking
    const k = 0.00055 * (1 + (this.dragK || 0) * 3) * (81 / Math.max(50, ac.vmax)) * (81 / Math.max(50, ac.vmax));
    acc.x -= va.x * hv * k + va.x * 0.012; acc.z -= va.z * hv * k + va.z * 0.012;
    acc.y -= va.y * 0.28;
    // retreating blade stall: past the never-exceed speed the nose pitches up and the aircraft rolls
    const vne = ac.vmax * 1.05;
    if (hv > vne) { const e = (hv - vne) / 10; this._hAtt.p += e * 20 * dt; this._hAtt.r -= e * 25 * dt; this.setAttitude(hdg, this._hAtt.p, this._hAtt.r); this.buffet = Math.min(1, e); } else this.buffet = 0;
    this._hAtt.q.copy(this.quat);
    this.vel.addScaledVector(acc, dt);
    this.gLoad = thrust / G * Math.max(0.2, up.y) + 0.0;
    this.alpha = 0; this.beta = 0; this.stalled = false; this.lift = thrust;
    this.pos.addScaledVector(this.vel, dt);
    // spin the rotors
    const ud = this.model.userData;
    if (ud.rotors) ud.rotors.forEach(r => { r.m.rotation[r.axis] += r.s * dt * (r.axis === 'x' ? 70 : 28) * this.rotorRpm; });
    // ground and water
    const s2 = env.surface(this.pos.x, this.pos.z);
    const baseH = s2.type === 'water' ? 0 : s2.h, bottom = this.pos.y - this.gearH;
    if (bottom <= baseH) {
      const sink = -(this.vel.y - (s2.vel ? s2.vel.y : 0));
      if (!this.onGround) {
        const slope = s2.type === 'terrain' ? terrainSlope(this.pos.x, this.pos.z) : 0;
        if (s2.type === 'water') { this.crash('Ditched in the sea'); return; }
        if (sink > 4.5) { this.crash('Hard landing: the gear collapsed'); return; }
        if (Math.abs(roll) > 22 || pitch < -15 || pitch > 22) { this.crash('Rotor strike: rolled over on landing'); return; }
        if (hv > 22) { this.crash('Touched down too fast'); return; }
        if (slope > 14) { this.crash('Rolled over on a slope'); return; }
        this.onGround = true;
        const td = { x: this.pos.x, z: this.pos.z, sink, roll: Math.abs(roll), pitch, speed: this.V, surface: s2.type, t: performance.now(), heli: true };
        if (s2.type === 'deck' && env.carrier) { const fr = env.carrier.landingFrame(this.pos.x, this.pos.z); td.along = fr ? fr.along : 0; td.lat = fr ? fr.lat : 0; }
        this.lastTouchdown = td; this.event('touchdown', td);
      }
      this.pos.y = baseH + this.gearH;
      const sv = s2.vel || new T.Vector3();
      this.vel.y = Math.max(this.vel.y, sv.y || 0);
      // wheels and skids hold it on the ground
      this.vel.x += (sv.x - this.vel.x) * Math.min(1, dt * (this.brake ? 6 : 2.5)); this.vel.z += (sv.z - this.vel.z) * Math.min(1, dt * (this.brake ? 6 : 2.5));
    } else if (this.onGround && bottom > baseH + 0.15) { this.onGround = false; this.event('liftoff'); }
    if (this.onGround && thrust * up.y > G * 1.01 && bottom >= baseH - 0.01) { this.onGround = false; this.vel.y = Math.max(this.vel.y, 0.4); this.pos.y += 0.05; this.event('liftoff'); }
    // trees and buildings are not modelled as obstacles; hard ground under the rotor tips is
    if (!this.onGround && h < 0.5 && Math.abs(roll) > 35) this.crash('Rotor struck the ground');
  };
  function terrainSlope(x, z) {
    const h = W.terrainHeight, d = 12;
    const gx = (h(x + d, z) - h(x - d, z)) / (2 * d), gz = (h(x, z + d) - h(x, z - d)) / (2 * d);
    return Math.atan(Math.hypot(gx, gz)) * R2D;
  }

  // ---------------- missions ----------------
  {
    const orig = W.missionsForAircraft;
    W.missionsForAircraft = function (ac) {
      if (!ac || !ac.heli) return orig(ac);
      return ac.kind === 'attack' ? ['strike', 'interdict', 'strike'] : ['airdrop', 'logistics'];
    };
  }

  // ---------------- cockpit: helicopter style ----------------
  {
    const ck = W.cockpitKind;
    W.cockpitKind = ac => ac && ac.heli ? 'helo' : ck(ac);
    const bc = W.buildGenericCockpit;
    W.buildGenericCockpit = function (ac) {
      if (!ac || !ac.heli) return bc(ac);
      // start from the fast-jet panel, then open it up: lower panel, big windscreen frame, chin windows,
      // cyclic between the knees, collective by the left hand, overhead console
      const g = bc(Object.assign({}, ac, { heli: false, role: 'attack', prop: false }));
      const keep = new Set();
      const dark = new T.MeshStandardMaterial({ color: 0x3b4046, roughness: 0.8, emissive: new T.Color(0x3b4046) });
      const black = new T.MeshStandardMaterial({ color: 0x222528, roughness: 0.6, emissive: new T.Color(0x222528) });
      // drop the jet's canopy rails, bow and HUD combiner; keep the panel and consoles
      g.children.slice().forEach(o => {
        const gm = o.geometry; if (!gm) return; const p = gm.parameters || {};
        const drop = gm.type === 'PlaneGeometry' || gm.type === 'TubeGeometry' ||
          (gm.type === 'BoxGeometry' && ((p.width === 0.16 && p.depth === 0.01) || (p.width === 0.2 && p.height === 0.08))) ||
          (gm.type === 'CylinderGeometry' && p.height > 1.2);
        if (drop) g.remove(o);
      });
      const bar = (a, b, r, m) => { const d = b.clone().sub(a), L = d.length(); const c = new T.Mesh(new T.CylinderGeometry(r, r, L, 6), m); c.position.copy(a).add(b).multiplyScalar(0.5); c.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), d.normalize()); return c; };
      // windscreen posts and the centre post of the split screen
      [[-0.78, -0.6], [0.78, -0.6]].forEach(([x, z]) => g.add(bar(new T.Vector3(x, -0.25, z), new T.Vector3(x * 0.85, 0.5, z + 0.3), 0.014, black)));
      g.add(bar(new T.Vector3(0, -0.12, -0.85), new T.Vector3(0, 0.12, -0.78), 0.008, black));
      g.add(bar(new T.Vector3(-0.7, 0.5, -0.3), new T.Vector3(0.7, 0.5, -0.3), 0.018, black));
      const ov = new T.Mesh(new T.BoxGeometry(0.7, 0.05, 0.6), dark); ov.position.set(0, 0.5, -0.05); ov.rotation.x = 0.3; g.add(ov);
      // chin window frame below the panel
      g.add(bar(new T.Vector3(-0.35, -0.75, -0.95), new T.Vector3(0.35, -0.75, -0.95), 0.015, black));
      // cyclic and collective
      g.add(bar(new T.Vector3(0, -0.98, -0.32), new T.Vector3(0, -0.62, -0.36), 0.018, black));
      const coll = bar(new T.Vector3(-0.32, -0.75, 0.05), new T.Vector3(-0.32, -0.6, -0.4), 0.02, black); g.add(coll);
      // side door frames
      [-1, 1].forEach(sx => { g.add(bar(new T.Vector3(sx * 0.72, -0.6, 0.15), new T.Vector3(sx * 0.66, 0.5, 0.0), 0.016, black)); });
      g.traverse(o => { if (o.isMesh && !keep.has(o)) { o.renderOrder = Math.max(o.renderOrder, 900); o.frustumCulled = false; [].concat(o.material).forEach(m => { m.depthTest = false; }); } });
      g.userData.kind = 'helo';
      return g;
    };
  }

  // the instructor's fixed-wing advice (flaps, stall speed, glide path) does not apply to a helicopter
  {
    const SKIP = new Set(['flap', 'high', 'low', 'stall', 'spd', 'fast', 'rot', 'appgear', 'gear', 'lu', 'brk', 'tip', 'thr', 'sink', 'og', 'os', 'ongp', 'bank', 'td']);
    const say = W.Commander.prototype.say;
    W.Commander.prototype.say = function (key, text, cd, prio) { const f = this.f || (W.app && W.app.flight); if (f && f.plane && f.plane.ac.heli && SKIP.has(key)) return; return say.call(this, key, text, cd, prio); };
  }
  // ---------------- HUD and controls ----------------
  {
    const tryHook = () => {
      const C = W.Flight; if (!C) { setTimeout(tryHook, 200); return; }
      const ha = C.prototype.handleActions;
      C.prototype.handleActions = function (inp, dt) {
        const P = this.plane;
        if (P && P.ac.heli) {
          const I = this.app.input;
          if (I.action('gear')) { I.actions.delete('gear'); this.hud.message('Fixed landing gear', W.HUDCOL.AMBER, 1.5); }
          if (I.action('flaps')) { I.actions.delete('flaps'); }
        }
        return ha.call(this, inp, dt);
      };
      const ws = C.prototype.weaponStatus;
      if (ws) C.prototype.weaponStatus = function () { const t = ws.call(this); if (!this.plane || !this.plane.ac.heli) return t; return Array.isArray(t) ? t.map(x => String(x).replace(/GBU |BOMB /, 'AGM ')) : t; };
    };
    tryHook();
    // a hover readout on the HUD: collective, radar altitude, ground speed and drift
    const tryHud = () => {
      const Hd = W.HUD || (W.app && W.app.flight && W.app.flight.hud && W.app.flight.hud.constructor);
      if (!Hd || !Hd.prototype || !Hd.prototype.draw) { setTimeout(tryHud, 300); return; }
      if (Hd.prototype._heliHud) return; Hd.prototype._heliHud = true;
      const dr = Hd.prototype.draw;
      Hd.prototype.draw = function (g, dt) {
        const r = dr.call(this, g, dt);
        const P = g.plane; if (!P || !P.ac.heli || g.hudHidden) return r;
        const x = this.x, w = this.c.width, h = this.c.height;
        const ra = P.pos.y - P.gearH - Math.max(0, g.world.groundHeight(P.pos.x, P.pos.z));
        const fwd = new T.Vector3(Math.sin(P.heading() * D2R), 0, -Math.cos(P.heading() * D2R)), rt = new T.Vector3(-fwd.z, 0, fwd.x);
        const gs = Math.hypot(P.vel.x, P.vel.z), u = P.vel.dot(fwd), v = P.vel.dot(rt);
        x.save();
        x.font = '600 15px ' + (W.HUDFONT || 'Arial'); x.fillStyle = 'rgb(' + (W.HUDRGB || '243,247,248') + ')'; x.textAlign = 'left';
        const X0 = w * 0.62, Y0 = h * 0.42;
        x.fillText(P.fm === 'sim' ? 'COLL ' + Math.round(P.throttle * 100) + '%' : 'VS CMD ' + (P.vyCmd >= 0 ? '+' : '') + Math.round((P.vyCmd || 0) * 196.85) + ' FPM', X0, Y0);
        x.fillText('RALT ' + Math.max(0, Math.round(ra * 3.28084)) + ' FT', X0, Y0 + 20);
        x.fillText('GS ' + Math.round(gs * 1.944) + ' KT', X0, Y0 + 40);
        if (P.rotorRpm < 0.97) { x.fillStyle = '#ff6a5a'; x.fillText('ROTOR ' + Math.round(P.rotorRpm * 100) + '%', X0, Y0 + 60); }
        // drift cue: where the aircraft is sliding, for the hover
        if (gs < 15) {
          const cx = w / 2, cy = h * 0.62, s = 6;
          x.strokeStyle = 'rgba(' + (W.HUDRGB || '243,247,248') + ',0.9)'; x.lineWidth = 2;
          x.beginPath(); x.arc(cx, cy, 30, 0, Math.PI * 2); x.stroke();
          x.beginPath(); x.moveTo(cx, cy); x.lineTo(cx + clamp(v, -5, 5) * s, cy - clamp(u, -5, 5) * s); x.stroke();
          x.beginPath(); x.arc(cx + clamp(v, -5, 5) * s, cy - clamp(u, -5, 5) * s, 4, 0, Math.PI * 2); x.fill();
          x.textAlign = 'center'; x.fillText('HOVER', cx, cy + 50);
        }
        x.restore();
        return r;
      };
    };
    tryHud();
  }
})();

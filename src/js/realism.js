// Realism systems that sit around the flight model:
//  - moving air: turbulence (weather, sun-heated thermals, low-level mechanical), wind shear near
//    the ground, microbursts in thunderstorms and the wake vortices of heavy aircraft
//  - airframe icing in cloud below freezing, cleared with anti-ice
//  - ILS (localiser and glideslope needles, DME) and a radar approach controller on the radio
//  - cold start: battery, APU, engine start sequence
//  - night-vision goggles, targeting pod picture, CCRP bomb release, missile launch zone (DLZ)
//  - contrails at altitude and vapour over the wings in hard pulls in humid air
'use strict';
(function () {
  const W = window.WOS;
  const T = THREE;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
  const gauss = () => { let u = 0, v = 0; while (!u) u = Math.random(); while (!v) v = Math.random(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); };
  const D2R = Math.PI / 180, R2D = 180 / Math.PI;
  const COL = () => W.HUDCOL;

  // standard-atmosphere temperature (deg C) at a height, a little colder at night and in rain
  function tempAt(f, alt) {
    const atm = f.world.atm, hr = atm ? atm.hours : 12;
    const night = hr < 6 || hr > 20 ? -4 : 0, wx = atm && atm.weather && atm.weather.rain ? -3 : 0;
    return 15 + night + wx - 6.5 * Math.max(0, alt) / 1000;
  }
  W.tempAt = tempAt;

  // ---------------------------------------------------------------- moving air
  class Air {
    constructor() { this.g = new T.Vector3(); this.r = new T.Vector3(); this.gust = new T.Vector3(); this.rate = new T.Vector3(); this.burst = null; this.burstT = 30; }
    sigma(f, agl) {
      const atm = f.world.atm, key = atm ? atm.weatherKey : 'clear', hr = atm ? atm.hours : 12;
      let s = { clear: 0.35, hazy: 0.4, humid: 0.6, cloudy: 0.9, rain: 1.4, storm: 3.2 }[key] || 0.4;
      // thermals: sun-heated ground, strongest early afternoon, below about 1.5 km
      const sun = Math.max(0, Math.sin((hr - 6) / 12 * Math.PI));
      s += 1.1 * sun * (1 - smooth(600, 1800, agl)) * (key === 'storm' || key === 'rain' ? 0.4 : 1);
      // mechanical turbulence from wind over the terrain
      const wk = f.world.wind ? f.world.wind.length() : 0;
      s += wk * 0.12 * (1 - smooth(100, 600, agl));
      // inside cloud
      s += (f.cdPlane || 0) * 1.6;
      return s * (f.settings.turbulence === false ? 0 : f.settings.turbulence === 'strong' ? 1.8 : 1);
    }
    step(f, dt) {
      const P = f.plane;
      const gh = f.world.groundHeight(P.pos.x, P.pos.z), agl = Math.max(1, P.pos.y - gh);
      const V = Math.max(30, P.V || 30);
      const sg = this.sigma(f, agl);
      // Dryden-like filtered noise: length scale grows with height (gusts get longer and smoother)
      const Lw = clamp(agl, 30, 500), Lu = clamp(agl * 2, 60, 600);
      const au = Math.exp(-dt * V / Lu), aw = Math.exp(-dt * V / Lw);
      this.g.x = au * this.g.x + sg * Math.sqrt(1 - au * au) * gauss();
      this.g.z = au * this.g.z + sg * Math.sqrt(1 - au * au) * gauss();
      this.g.y = aw * this.g.y + sg * 0.8 * Math.sqrt(1 - aw * aw) * gauss();
      // rotational gusts: a bump under one wing rolls the aircraft
      const ar = Math.exp(-dt * 6);
      this.r.x = ar * this.r.x + sg * 0.025 * Math.sqrt(1 - ar * ar) * gauss();
      this.r.z = ar * this.r.z + sg * 0.06 * Math.sqrt(1 - ar * ar) * gauss();
      this.r.y = ar * this.r.y + sg * 0.015 * Math.sqrt(1 - ar * ar) * gauss();
      this.gust.copy(this.g); this.rate.copy(this.r);
      // wind shear: the wind slows near the ground (logarithmic profile). The world wind is the wind
      // at 300 m; below that the air moves more slowly.
      const w = f.world.wind;
      if (w && w.lengthSq() > 0.01) {
        const z0 = 0.1, prof = clamp(Math.log(Math.max(agl, 0.5) / z0) / Math.log(300 / z0), 0, 1);
        this.gust.addScaledVector(w, prof - 1);
      }
      // microburst in a thunderstorm: a downdraft core and an outflow along the ground
      if (f.world.atm && f.world.atm.weatherKey === 'storm' && f.settings.turbulence !== false) {
        this.burstT -= dt;
        if (!this.burst && this.burstT <= 0) {
          this.burstT = 90 + Math.random() * 120;
          const a = Math.random() * Math.PI * 2, d = 1500 + Math.random() * 3500;
          this.burst = { x: P.pos.x + Math.cos(a) * d, z: P.pos.z + Math.sin(a) * d, R: 1200 + Math.random() * 800, t: 0, life: 70, v: 9 + Math.random() * 7 };
        }
        const B = this.burst;
        if (B) {
          B.t += dt; if (B.t > B.life) this.burst = null;
          else {
            const dx = P.pos.x - B.x, dz = P.pos.z - B.z, r = Math.hypot(dx, dz), env = Math.sin(Math.PI * B.t / B.life);
            if (r < B.R * 2.2) {
              const core = Math.exp(-(r * r) / (B.R * B.R * 0.5)) * (1 - smooth(1500, 3000, agl));
              this.gust.y -= B.v * core * env;
              const out = (r / B.R) * Math.exp(-(r * r) / (B.R * B.R)) * B.v * 1.4 * (1 - smooth(80, 700, agl)) * env;
              if (r > 1) { this.gust.x += dx / r * out; this.gust.z += dz / r * out; }
              this.inBurst = core > 0.2;
            } else this.inBurst = false;
          }
        }
      } else this.burst = null;
      // wake vortices behind heavy aircraft: two counter-rotating tubes that sink about 2 m/s
      this.wake = 0;
      for (const a of f.ais) {
        if (!a.alive || !a.model) continue;
        const heavy = /tanker|transport|bomber|awacs/.test(a.ac.role || '') || (a.model.userData.length || 0) > 35;
        if (!heavy) continue;
        const af = a.fwd, rel = P.pos.clone().sub(a.pos), s = -rel.dot(af);
        const spd = Math.max(60, a.speed || 100);
        if (s < 150 || s > spd * 75) continue; // the refuelling position close behind a tanker is clear of it
        const age = s / spd, sinkW = age * 2.0;
        const c = a.pos.clone().addScaledVector(af, -s); c.y -= sinkW;
        const right = new T.Vector3(-af.z, 0, af.x).normalize();
        const lat = P.pos.clone().sub(c).dot(right), vert = P.pos.y - c.y;
        const b = (a.model.userData.span || 40) * 0.4; // vortex spacing ~ 0.8 span
        const strength = Math.exp(-age / 55) * clamp(spd / 120, 0.6, 1.4);
        for (const side of [-1, 1]) {
          const d = Math.hypot(lat - side * b, vert), rc = b * 0.9;
          if (d < rc * 2.5) {
            const k = strength * Math.exp(-(d * d) / (rc * rc));
            // the vortex rolls the wing toward its own rotation and pushes air down between the pair
            this.rate.z += side * 1.6 * k;
            this.gust.y -= 4 * k * (Math.abs(lat) < b ? 1 : -0.4);
            this.wake = Math.max(this.wake, k);
          }
        }
      }
      return { gust: this.gust, rate: this.rate };
    }
  }

  // ---------------------------------------------------------------- ILS
  function ilsFor(f) {
    const P = f.plane, R = W.RUNWAY;
    const fields = [{ x: R.x, z: R.z, elev: R.elev, south: R.south, north: R.north, name: 'Home' }].concat(W.AIRFIELDS || []);
    let best = null, bd = 1e9;
    for (const A of fields) { const d = Math.hypot(P.pos.x - A.x, P.pos.z - A.z); if (d < bd) { bd = d; best = A; } }
    if (!best || bd > 30000) return null;
    const A = best, fromSouth = P.pos.z > A.z;
    const dir = fromSouth ? -1 : 1; // landing direction along z
    const thr = fromSouth ? A.south : A.north, td = thr + dir * 300; // aim point 300 m past the threshold
    const along = (td - P.pos.z) * dir; // distance to touchdown along the approach
    if (along < -200 || along > 28000) return null;
    const lat = (P.pos.x - A.x) * (fromSouth ? 1 : -1); // + right of the centreline (looking along the landing direction)
    const course = fromSouth ? 0 : 180;
    const brg = (Math.atan2(A.x - P.pos.x, -(td - P.pos.z)) * R2D + 360) % 360;
    const off = Math.abs(((P.heading() - course + 540) % 360) - 180);
    const h = P.pos.y - P.gearH - A.elev;
    const dist = Math.max(30, Math.hypot(along, lat));
    const loc = Math.atan2(lat, Math.max(30, along)) * R2D;       // degrees, + = right of course
    const gs = Math.atan2(h, Math.max(30, along)) * R2D - 3;      // degrees, + = above the glidepath
    return { field: A, rwy: fromSouth ? '36' : '18', loc, gs, dist, along, h, off, course, brg, lat };
  }

  // ---------------------------------------------------------------- missile launch zone
  // A straight-line fly-out of the missile's speed (thrust, drag, burn time) gives the furthest
  // range at which it still reaches the target with enough speed to manoeuvre: against the target
  // as it flies now (Rmax) and against a target that turns away at full speed (no-escape, Rne).
  const MSL = {
    ir: { thrust: 210, burn: 5.5, cd: 1.6e-4, vmin: 300, life: 18, rmin: 300 },
    rad: { thrust: 170, burn: 9, cd: 1.15e-4, vmin: 320, life: 45, rmin: 1000 },
  };
  W.MSL = MSL;
  function flyout(kind, v0, alt, vToward, vAway) {
    const M = MSL[kind]; let v = v0, s = 0, t = 0, rmax = 0, rne = 0; const dt = 0.25;
    const rho = Math.exp(-Math.max(0, alt) / 8500);
    while (t < M.life) {
      const thr = t < M.burn ? M.thrust : 0;
      v += (thr - M.cd * rho * v * v) * dt; s += v * dt; t += dt;
      if (v < M.vmin && t > M.burn) break;
      rmax = Math.max(rmax, s + vToward * t); rne = Math.max(rne, s - vAway * t);
    }
    return { rmax, rne, rmin: M.rmin };
  }
  W.missileZone = flyout;

  // ---------------------------------------------------------------- NVG / TGP shaders
  const TGP_F = `
uniform sampler2D tSrc; uniform float uT; uniform float uWhiteHot; varying vec2 vUv;
float h21(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
void main() {
  vec3 c = texture2D(tSrc, vUv).rgb;
  c = c * 1.4; c = (c * (2.51 * c + 0.03)) / (c * (2.43 * c + 0.59) + 0.14);
  float l = dot(c, vec3(0.299, 0.587, 0.114));
  // night: the sensor's automatic gain lifts the dark scene (uWhiteHot is the gain boost at night)
  l = l * (1.0 + uWhiteHot * 14.0); l = l / (1.0 + l * uWhiteHot * 0.6);
  l = clamp((l - 0.05) * 1.3, 0.0, 1.0);
  l += (h21(vUv * 400.0 + uT) - 0.5) * 0.05;
  vec2 q = vUv - 0.5;
  float cross = step(abs(q.x), 0.0016) * step(0.03, abs(q.y)) * step(abs(q.y), 0.12) + step(abs(q.y), 0.0022) * step(0.03, abs(q.x)) * step(abs(q.x), 0.12);
  l = mix(l, 1.0 - step(0.5, l), cross);
  gl_FragColor = vec4(vec3(l), 1.0);
}`;

  W.Realism = {
    start(f) {
      this.air = new Air(); f.nvg = false; f.tgp = false; f.ccrpArmed = false; this.apT = 0; this.apSaid = {}; this.iceSaid = false;
      this.trailT = 0; this.dlz = null; this.dlzT = 0;
      const P = f.plane;
      P.engRun = true; P.antiIce = false; P.ice = 0;
      // cold start: on the ground (not on a catapult, which needs the engines turning) with engines off
      const m = f.opts.mission || {};
      const startOnGround = P.onGround && !f.catReady && !(m.start === 'cat') && !f.world.carrier;
      f.startup = null;
      if (f.settings.coldStart && startOnGround && !f.opts.training) {
        P.engRun = false; P.throttle = 0; P.spool = 0;
        f.startup = { step: 0, t: 0, eng: 0, engines: Math.max(1, Math.min(2, P.ac.engines || 1)), apu: 0, busy: false, done: false };
        f.hud.message('Cold start: press ' + (W.keyName ? W.keyName('startup') : 'Home') + ' for each step of the start-up checklist', COL().CYAN, 7);
      }
    },
    stop(f) { if (this.tgpRT) { this.tgpRT.dispose(); this.tgpRT = null; } },

    // called once per frame before the physics steps: the air the plane flies through
    env(f, dt) {
      if (!this.air) return {};
      const a = this.air.step(f, dt);
      this.icing(f, dt);
      this.startupStep(f, dt);
      return a;
    },

    icing(f, dt) {
      const P = f.plane; if (P.onGround) { P.ice = Math.max(0, P.ice - dt / 60); return; }
      const tC = tempAt(f, P.pos.y), cloud = f.cdPlane || 0;
      const rain = f.world.atm && f.world.atm.weather && f.world.atm.weather.rain;
      // supercooled water: cloud or rain between 0 and about -20 C
      const wet = Math.max(cloud > 0.12 ? cloud : 0, rain && f.world.atm.weatherKey !== 'clear' && P.pos.y < 4000 ? 0.4 : 0);
      const cold = tC < 1 && tC > -22 ? 1 - Math.abs(tC + 8) / 18 : 0;
      const rate = wet * Math.max(0, cold) / 45; // fills in about 45 s of thick cloud at -8 C
      if (P.antiIce) P.ice = Math.max(0, P.ice - dt / 18);
      else P.ice = Math.min(1, P.ice + rate * dt);
      if (P.ice > 0.15 && !this.iceSaid && !P.antiIce) { this.iceSaid = true; W.Betty && W.Betty.say(f, 'Ice, ice', 'ice'); f.hud.message('Ice building on the airframe: anti-ice on with ' + (W.keyName ? W.keyName('antiIce') : "'"), COL().AMBER, 5); }
      if (P.ice < 0.05) this.iceSaid = false;
      const fr = document.getElementById('frost');
      if (fr) fr.style.opacity = f.camMode === 1 ? (P.ice * 0.75).toFixed(2) : 0;
    },

    // ---- cold start checklist
    STEPS: ['Battery ON', 'APU START', 'ENGINE START', 'CANOPY CLOSE, SYSTEMS CHECK'],
    startupNext(f) {
      const S = f.startup; if (!S || S.done || S.busy) return;
      const P = f.plane;
      if (S.step === 0) { S.step = 1; W.audio.clunk(); f.hud.message('Battery on: displays alive', COL().GREEN, 3); }
      else if (S.step === 1) { S.busy = true; S.t = 0; S.phase = 'apu'; W.audio.blip(300, 0.3, 0.1); f.hud.message('APU starting', COL().GREEN, 3); }
      else if (S.step === 2) { if (S.apu < 1) return f.hud.message('Wait for the APU to come up to speed', COL().AMBER, 2); S.busy = true; S.t = 0; S.phase = 'eng'; f.hud.message('Engine ' + (S.eng + 1) + ' start: cranking', COL().GREEN, 3); }
      else if (S.step === 3) { S.step = 4; S.done = true; W.audio.clunk(); f.hud.message('Canopy closed, systems checked. Ready to taxi: call ground or take the runway.', COL().GREEN, 5); if (f.atc) f.atc.tx('Ground', 'start-up complete noted, taxi to the runway when ready, ' + (f.atc.wind ? f.atc.wind() : ''), null); }
    },
    startupStep(f, dt) {
      const S = f.startup; if (!S || !S.busy) return;
      const P = f.plane; S.t += dt;
      if (S.phase === 'apu') { S.apu = Math.min(1, S.t / 9); if (S.apu >= 1) { S.busy = false; S.step = 2; f.hud.message('APU on speed, bleed air available', COL().GREEN, 3); } }
      if (S.phase === 'eng') {
        // crank on bleed air to about 20%, light-off, then the engine accelerates to idle
        S.rpm = S.t < 5 ? S.t / 5 * 0.22 : Math.min(0.6, 0.22 + (S.t - 5) / 10 * 0.38);
        if (S.t > 5 && !S.lit) { S.lit = true; W.audio.burst(0.6, 0.35, 220); f.hud.message('Light-off, engine ' + (S.eng + 1) + ' accelerating', COL().GREEN, 3); }
        if (S.t > 15) {
          S.eng++; S.lit = false; S.t = 0;
          if (S.eng >= S.engines) { S.busy = false; S.step = 3; S.rpm = 0; P.engRun = true; P.spool = 0; f.hud.message('Engines stable at idle. Shut the APU.', COL().GREEN, 3); S.apu = 0; }
          else f.hud.message('Engine ' + (S.eng + 1) + ' start: cranking', COL().GREEN, 3);
        }
      }
    },

    // ---- per-frame visuals and radio, after the physics
    update(f, dt) {
      const P = f.plane; if (!P || P.crashed) return;
      this.trails(f, dt);
      this.approach(f, dt);
      this.sounds(f, dt);
      // DLZ every 0.3 s for the locked air target
      this.dlzT -= dt;
      if (this.dlzT <= 0) {
        this.dlzT = 0.3; this.dlz = null;
        const t = f.lockTarget;
        if (t && !t.ground && f.weaponSel === 'aam') {
          const kind = f.aamKind === 'mrm' ? 'rad' : 'ir';
          const los = t.pos.clone().sub(P.pos), d = los.length(); los.divideScalar(d || 1);
          const tv = t.vel || new T.Vector3();
          const z = flyout(kind, Math.max(P.V, 120) + Math.max(0, P.vel.dot(los)) * 0, (P.pos.y + t.pos.y) / 2, -tv.dot(los), tv.length());
          // shooting from a climb throws the missile further, from a dive less
          const loft = 1 + clamp(P.fwd.y, -0.4, 0.5) * 0.25;
          z.rmax *= loft; z.rne *= loft;
          this.dlz = Object.assign(z, { d, kind });
        }
      }
      // CCRP automatic release when the predicted impact passes the designated target
      if (f.ccrpArmed) {
        const c = this.ccrp(f);
        if (!c) f.ccrpArmed = false;
        else if (c.along <= 0) { f.ccrpArmed = false; f.fireSelected(true); }
      }
    },

    // Doppler fly-bys and sonic booms from other aircraft, heard at the camera
    sounds(f, dt) {
      const cam = f.camera.position, lv = f.plane.vel, c = 340;
      const near = [];
      f.ais.forEach(a => {
        if (!a.alive || !a.model) return;
        const rel = cam.clone().sub(a.pos), d = rel.length(); if (d > 3000) { a._boomD = null; return; }
        rel.divideScalar(d || 1);
        const vs = (a.vel || new T.Vector3()).dot(rel), vl = lv.dot(rel);
        const camR = new T.Vector3(1, 0, 0).applyQuaternion(f.camera.quaternion);
        near.push({ d, doppler: (c - vl) / Math.max(40, c - vs), pan: -rel.dot(camR), prop: a.ac.prop, inside: f.camMode === 1 });
        // the shock cone of a supersonic aircraft sweeps over the listener after it passes
        const mach = (a.speed || 0) / W.speedOfSound(a.pos.y);
        if (mach > 1.02) {
          if (a._boomD !== null && a._boomD !== undefined && d > a._boomD && !a._boomed && a._boomD < 2500) { a._boomed = true; W.audio.sonicBoom(a._boomD / c * 0.5); }
          if (d < a._boomD || a._boomD === null || a._boomD === undefined) a._boomD = d;
        } else a._boomed = false;
      });
      near.sort((p, q) => p.d - q.d);
      W.audio.flyby(near.slice(0, 3));
    },

    // CCRP: where the bombs fall if released now, measured along and across the track to the target
    ccrp(f) {
      const P = f.plane, t = f.lockTarget;
      if (!t || !t.ground || f.weaponSel !== 'bomb' || P.onGround) return null;
      const imp = f.weapons.predictImpact(P.pos, P.vel); if (!imp) return null;
      const trk = P.vel.clone().setY(0); if (trk.lengthSq() < 1) return null; trk.normalize();
      const toT = t.pos.clone().sub(imp).setY(0);
      const along = toT.dot(trk), cross = toT.dot(new T.Vector3(-trk.z, 0, trk.x));
      return { along, cross, tRel: along / Math.max(1, P.vel.clone().setY(0).length()), imp };
    },

    trails(f, dt) {
      const W_ = f.world; if (!W_.puff) return;
      const hum = W.ATM.U.uHumidity.value;
      const list = [{ p: f.plane, model: f.plane.model, spool: f.plane.spool === undefined ? f.plane.throttle : f.plane.spool, G: f.plane.gLoad, V: f.plane.V, alpha: f.plane.alpha, vel: f.plane.vel }];
      f.ais.forEach(a => { if (a.alive && a.model && a.model.visible !== false) list.push({ p: a, model: a.model, spool: 0.8, G: a.gLoad || 1, V: a.speed, alpha: a.alpha || 0.05, vel: a.vel }); });
      const camP = f.camera.position;
      for (const e of list) {
        const pos = e.p.pos, ud = e.model.userData;
        if (pos.distanceTo(camP) > 60000) continue;
        const tC = tempAt(f, pos.y);
        // contrails form in air colder than about -40 C (higher threshold in dry air)
        const need = -38 - (1 - hum) * 8;
        const k = smooth(need + 4, need - 4, tC) * smooth(0.25, 0.5, e.spool);
        e.model.updateMatrixWorld();
        if (k > 0.02) {
          const noz = ud.nozzles || ud.flames || [];
          const pts = noz.length ? noz.map(n => n.getWorldPosition ? n.getWorldPosition(new T.Vector3()) : n.clone().applyMatrix4(e.model.matrixWorld)) : [pos.clone().addScaledVector(e.p.fwd, -(ud.length || 15) * 0.5)];
          const last = e.p._trailLast || (e.p._trailLast = pts.map(p => p.clone()));
          const life = 12 + 28 * hum;
          pts.forEach((p, i) => {
            const a = last[i] || p, d = a.distanceTo(p), n = Math.min(10, Math.ceil(d / 7));
            for (let j = 1; j <= n; j++) {
              const q = a.clone().lerp(p, j / n).addScaledVector(e.p.fwd, -8);
              W_.gpuParts && W_.gpuParts.emit(0, q, new T.Vector3((Math.random() - 0.5) * 0.6, 0, (Math.random() - 0.5) * 0.6), 2.2, 18, life, 0xffffff, 0.42 * k);
            }
            last[i] = p.clone();
          });
        } else e.p._trailLast = null;
        // vapour over the wings: low pressure above the wing in a hard pull in humid air
        const vk = smooth(3.5, 7, e.G) * smooth(0.55, 0.9, hum) * (1 - smooth(3000, 8000, pos.y)) * smooth(80, 140, e.V);
        if (vk > 0.05 && ud.tips && W_.gpuParts && Math.random() < vk * 1.5) {
          const c = pos, up = new T.Vector3(0, 1, 0).applyQuaternion(e.model.quaternion);
          ud.tips.forEach(tp => {
            const tw = tp.clone().applyMatrix4(e.model.matrixWorld);
            for (let i = 0; i < 4; i++) {
              const q = c.clone().lerp(tw, 0.25 + i * 0.18).addScaledVector(up, (ud.height || 4) * 0.12).addScaledVector(e.p.fwd, -(ud.length || 15) * 0.06);
              W_.gpuParts.emit(0, q, e.vel.clone().multiplyScalar(0.96), (ud.span || 10) * 0.07, (ud.span || 10) * 0.16, 0.22, 0xffffff, 0.4 * vk);
            }
          });
        }
      }
    },

    // radar approach controller: talks the pilot down the ILS in bad weather (or always, if asked)
    approach(f, dt) {
      const P = f.plane; this.ils = null;
      if (P.onGround || f.world.carrier && f.opts.mission && f.opts.mission.carrier) return;
      const I = ilsFor(f); if (!I) return;
      const active = I.off < 40 && I.along < 22000 && I.h < 1600 && Math.abs(I.loc) < 12;
      if (!active) return;
      this.ils = I;
      const wx = f.world.atm ? f.world.atm.weatherKey : 'clear';
      const talk = f.settings.approachControl === 'always' || (f.settings.approachControl !== 'off' && (wx === 'rain' || wx === 'storm' || wx === 'cloudy' || (f.world.atm && (f.world.atm.hours < 6 || f.world.atm.hours > 20)))) ;
      if (!talk || !P.gear) return;
      this.apT -= dt; if (this.apT > 0) return;
      this.apT = I.along > 6000 ? 9 : 5.5;
      const say = t => { if (f.atc) f.atc.tx('Approach', t, null); else { f.hud.message('APPROACH: ' + t, COL().CYAN, 5); W.audio.say(t, false, 'tower', 1); } };
      const nm = I.along / 1852, parts = [];
      if (!this.apSaid.start) { this.apSaid.start = true; say('this is final controller, radar contact, ' + nm.toFixed(0) + ' miles from touchdown, runway ' + I.rwy + ', wheels should be down, do not acknowledge further transmissions'); return; }
      if (Math.abs(I.loc) < 0.5) parts.push('on course');
      else {
        const hdg = Math.round(((I.course - clamp(I.loc * 6, -25, 25)) + 360) % 360);
        parts.push((Math.abs(I.loc) > 2 ? 'well ' : 'slightly ') + (I.loc > 0 ? 'right' : 'left') + ' of course, turn ' + (I.loc > 0 ? 'left' : 'right') + ' heading ' + String(hdg || 360).padStart(3, '0'));
      }
      if (I.along < 2500 && !this.apSaid.min) { if (I.h < 75) { this.apSaid.min = true; say('at decision height, runway ' + I.rwy + ', report the runway in sight, cleared to land'); return; } }
      if (Math.abs(I.gs) < 0.18) parts.push('on glidepath');
      else parts.push((Math.abs(I.gs) > 0.6 ? 'well ' : 'slightly ') + (I.gs > 0 ? 'above glidepath' : 'below glidepath') + (I.gs < -0.6 ? ', check altitude' : ''));
      const mi = Math.round(nm);
      if (mi >= 1 && mi <= 6 && !this.apSaid['m' + mi]) { this.apSaid['m' + mi] = true; parts.push(mi + ' mile' + (mi > 1 ? 's' : '') + ' from touchdown'); }
      say(parts.join(', '));
    },

    // ---- HUD: ILS needles, DLZ, CCRP steering, cold start checklist, flags
    hud(x, g, w, h) {
      const P = g.plane, C = COL(), cx = w / 2, cy = h * 0.48;
      x.save(); x.lineWidth = 2;
      const I = this.ils;
      if (I && !P.onGround) {
        const fs = Math.min(w, h) * 0.16;
        x.strokeStyle = 'rgba(' + (W.HUDRGB || '125,255,154') + ',0.55)'; x.setLineDash([4, 6]);
        x.strokeRect(cx - fs, cy - fs, fs * 2, fs * 2); x.setLineDash([]);
        const lx = clamp(I.loc / 2.5, -1, 1) * fs, gy = clamp(I.gs / 0.7, -1, 1) * fs;
        x.strokeStyle = '#ff60ff'; x.beginPath(); x.moveTo(cx + lx, cy - fs); x.lineTo(cx + lx, cy + fs); x.moveTo(cx - fs, cy + gy); x.lineTo(cx + fs, cy + gy); x.stroke();
        x.fillStyle = C.GREEN; x.font = '600 14px ' + (W.HUDFONT || 'Bahnschrift, Arial'); x.textAlign = 'center';
        x.fillText('ILS ' + I.rwy + '   DME ' + (I.along / 1852).toFixed(1), cx, cy + fs + 18);
      }
      // DLZ scale beside the altitude box
      const z = this.dlz;
      if (z) {
        const X = w * 0.82 - 30, Y0 = h * 0.3, H = h * 0.3, top = Math.max(z.rmax * 1.25, Math.min(z.d, z.rmax * 2.5));
        const yOf = r => Y0 + H - clamp(r / top, 0, 1) * H;
        x.strokeStyle = C.GREEN; x.beginPath(); x.moveTo(X, Y0); x.lineTo(X, Y0 + H); x.stroke();
        const tick = (r, len, lab) => { const y = yOf(r); x.beginPath(); x.moveTo(X - len, y); x.lineTo(X, y); x.stroke(); x.font = '12px ' + (W.HUDFONT || 'Bahnschrift, Arial'); x.textAlign = 'right'; x.fillStyle = C.GREEN; x.fillText(lab, X - len - 3, y); };
        tick(z.rmax, 14, 'MAX'); tick(z.rne, 10, 'NE'); tick(z.rmin, 14, 'MIN');
        x.fillStyle = 'rgba(' + (W.HUDRGB || '125,255,154') + ',0.25)'; x.fillRect(X - 6, yOf(z.rne), 6, yOf(z.rmin) - yOf(z.rne));
        const y = yOf(z.d); x.fillStyle = C.GREEN; x.beginPath(); x.moveTo(X + 2, y); x.lineTo(X + 12, y - 6); x.lineTo(X + 12, y + 6); x.closePath(); x.fill();
        const st = z.d < z.rmin ? ['TOO CLOSE', C.AMBER] : z.d <= z.rne ? ['SHOOT · NO ESCAPE', C.GREEN] : z.d <= z.rmax ? ['IN RANGE', C.GREEN] : ['OUT OF RANGE', 'rgba(' + (W.HUDRGB || '125,255,154') + ',0.6)'];
        x.textAlign = 'left'; x.font = '600 13px ' + (W.HUDFONT || 'Bahnschrift, Arial'); x.fillStyle = st[1]; x.fillText(st[0], X + 16, y);
        x.fillText((z.d / 1852).toFixed(1) + ' NM', X + 16, y + 16);
      }
      // CCRP: azimuth steering line and release cue
      const c = this.ccrp(g);
      if (c && g.lockTarget) {
        const pr = g.hud.project(g.camera, g.lockTarget.pos);
        const sx = clamp(cx + c.cross * 0.08, cx - w * 0.15, cx + w * 0.15);
        x.strokeStyle = C.AMBER; x.beginPath(); x.moveTo(sx, cy - h * 0.25); x.lineTo(sx, cy + h * 0.2); x.stroke();
        const ry = cy - clamp(c.tRel, 0, 30) / 30 * h * 0.22; x.beginPath(); x.moveTo(sx - 14, ry); x.lineTo(sx + 14, ry); x.stroke();
        x.font = '600 13px ' + (W.HUDFONT || 'Bahnschrift, Arial'); x.textAlign = 'center'; x.fillStyle = C.AMBER;
        x.fillText(g.ccrpArmed ? 'CCRP  RELEASE IN ' + Math.max(0, c.tRel).toFixed(1) + ' s' : 'CCRP  ' + W.keyName('weapon') + ' TO ARM', sx, cy + h * 0.2 + 16);
        if (pr.on) { x.beginPath(); x.rect(pr.x - 7, pr.y - 7, 14, 14); x.stroke(); }
      }
      // flags
      x.font = '600 14px ' + (W.HUDFONT || 'Bahnschrift, Arial'); x.textAlign = 'left';
      let fy = h * 0.68;
      const flag = (txt, col) => { x.fillStyle = col; x.fillText(txt, 22, fy); fy += 18; };
      if (P.ice > 0.1) flag('ICE ' + Math.round(P.ice * 100) + '%' + (P.antiIce ? '  ANTI-ICE ON' : ''), P.antiIce ? C.CYAN : C.AMBER);
      else if (P.antiIce) flag('ANTI-ICE ON', C.CYAN);
      if (this.air && this.air.inBurst) flag('WINDSHEAR', C.RED);
      if (this.air && this.air.wake > 0.25) flag('WAKE TURBULENCE', C.AMBER);
      if (g.nvg) flag('NVG', '#8dff6a');
      if (g.tgp) flag('TGP', C.CYAN);
      // engine readout (spool vs lever) when they differ
      const sp = P.spool === undefined ? P.throttle : P.spool;
      if (Math.abs(sp - P.throttle) > 0.04 && P.engRun) { x.fillStyle = C.GREEN; x.fillText('RPM ' + Math.round(60 + sp * 40) + '%', 22, fy); fy += 18; }
      // cold start checklist
      const S = g.startup;
      if (S && !S.done) {
        const bx = 22, by = h * 0.32;
        x.fillStyle = 'rgba(5,12,20,0.7)'; x.fillRect(bx - 8, by - 24, 300, 30 + this.STEPS.length * 22 + 30);
        x.fillStyle = C.WHITE; x.font = '700 14px ' + (W.HUDFONT || 'Bahnschrift, Arial'); x.fillText('START-UP  (' + W.keyName('startup') + ': next step)', bx, by - 8);
        this.STEPS.forEach((st, i) => {
          const done = i < S.step, cur = i === S.step;
          x.fillStyle = done ? '#2bd34a' : cur ? C.AMBER : 'rgba(233,241,247,0.5)'; x.font = (cur ? '700 ' : '500 ') + '14px ' + (W.HUDFONT || 'Bahnschrift, Arial');
          x.fillText((done ? '✓ ' : cur ? '▶ ' : '  ') + st, bx, by + 16 + i * 22);
        });
        x.fillStyle = C.GREEN; x.font = '500 13px ' + (W.HUDFONT || 'Bahnschrift, Arial');
        const rpm = S.phase === 'eng' && S.busy ? S.rpm : 0;
        x.fillText('APU ' + Math.round((S.apu || 0) * 100) + '%   ENG ' + (S.busy && S.phase === 'eng' ? (S.eng + 1) + ' N2 ' + Math.round(rpm * 100) + '%' : '-'), bx, by + 16 + this.STEPS.length * 22 + 6);
      }
      x.restore();
    },

    // ---- targeting pod: a narrow camera on the designated target (or boresight), shown as a
    // grey-scale inset in the lower right
    renderTGP(f) {
      // the pod also runs when a cockpit display shows its page (picture copied to that display)
      const forMfd = !f.tgp && (f.tgpMfdUntil || 0) > performance.now();
      if (!f.tgp && !forMfd) return;
      const R = f.renderer, P = f.plane;
      if (!this.tgpRT) {
        this.tgpRT = new T.WebGLRenderTarget(384, 288, { type: T.HalfFloatType });
        this.tgpCam = new T.PerspectiveCamera(3, 384 / 288, 1, 2e5);
        this.tgpQuad = new T.Mesh(new T.PlaneGeometry(2, 2), new T.ShaderMaterial({ uniforms: { tSrc: { value: this.tgpRT.texture }, uT: { value: 0 }, uWhiteHot: { value: 0 } }, vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }', fragmentShader: TGP_F, depthTest: false, depthWrite: false }));
        this.tgpScene = new T.Scene(); this.tgpScene.add(this.tgpQuad); this.tgpOrtho = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1);
        this.tgpN = 0;
      }
      if ((this.tgpN++ & 1) === 0) {
        const cam = this.tgpCam, t = f.lockTarget;
        const eye = P.pos.clone().addScaledVector(P.up, -1.5);
        let look = t ? t.pos.clone() : P.pos.clone().addScaledVector(P.fwd, 5000).add(new T.Vector3(0, -800, 0));
        const d = look.distanceTo(eye);
        cam.fov = clamp(2.2 * (d / 6000), 0.6, 8); cam.updateProjectionMatrix();
        cam.position.copy(eye); cam.up.set(0, 1, 0); cam.lookAt(look); cam.updateMatrixWorld();
        // the pod cannot look through the airframe: limits to the lower hemisphere ahead and to the sides
        const dir = look.clone().sub(eye).normalize();
        this.tgpMasked = dir.dot(P.up) > 0.35;
        const old = R.getRenderTarget();
        const hidden = P.model.visible; P.model.visible = false;
        R.setRenderTarget(this.tgpRT); R.clear(); R.render(f.world.scene, cam);
        P.model.visible = hidden;
        R.setRenderTarget(old);
        this.tgpQuad.material.uniforms.uWhiteHot.value = f.world.atm && (f.world.atm.hours < 6.5 || f.world.atm.hours > 19) ? 1 : 0;
      }
      this.tgpQuad.material.uniforms.uT.value = performance.now() % 1000;
      if (forMfd || (f.tgpMfdUntil || 0) > performance.now()) {
        if (!this.tgpLDR) { this.tgpLDR = new T.WebGLRenderTarget(192, 144); this.tgpPix = new Uint8Array(192 * 144 * 4); }
        if ((this.tgpN & 3) === 0) { const old = R.getRenderTarget(); R.setRenderTarget(this.tgpLDR); R.render(this.tgpScene, this.tgpOrtho); R.readRenderTargetPixels(this.tgpLDR, 0, 0, 192, 144, this.tgpPix); R.setRenderTarget(old); this.tgpPixT = performance.now(); }
        if (forMfd) return;
      }
      const sz = R.getSize(new T.Vector2()), wv = Math.round(sz.x * 0.24), hv = Math.round(wv * 0.75);
      const x0 = sz.x - wv - 24, y0 = 300;
      R.setScissorTest(true); R.setScissor(x0, y0, wv, hv); R.setViewport(x0, y0, wv, hv);
      const ac = R.autoClear; R.autoClear = false;
      R.render(this.tgpScene, this.tgpOrtho);
      R.autoClear = ac; R.setScissorTest(false); R.setViewport(0, 0, sz.x, sz.y);
      this.tgpRect = { x: x0, y: sz.y - y0 - hv, w: wv, h: hv };
    },
    tgpLabels(x, g) {
      const r = this.tgpRect; if (!g.tgp || !r) return;
      const C = COL();
      x.save(); x.strokeStyle = C.CYAN; x.lineWidth = 2; x.strokeRect(r.x, r.y, r.w, r.h);
      x.font = '600 12px ' + (W.HUDFONT || 'Bahnschrift, Arial'); x.fillStyle = C.CYAN; x.textAlign = 'left';
      const t = g.lockTarget, d = t ? t.pos.distanceTo(g.plane.pos) : 0;
      x.fillText('TGP  ' + (this.tgpQuad && this.tgpQuad.material.uniforms.uWhiteHot.value ? 'IR' : 'TV') + (t ? '  TRK  ' + (d / 1852).toFixed(1) + ' NM' : '  BORESIGHT'), r.x + 6, r.y + 14);
      if (this.tgpMasked) { x.fillStyle = C.AMBER; x.textAlign = 'center'; x.fillText('MASKED BY AIRFRAME', r.x + r.w / 2, r.y + r.h / 2); }
      x.restore();
    },
  };
})();

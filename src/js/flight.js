// Flight model, AI aircraft and weapons.
'use strict';
(function () {
  const W = window.WOS;
  const T = THREE;
  const G = 9.81, D2R = Math.PI / 180, R2D = 180 / Math.PI;
  const FBW = new Set(['F16', 'F22', 'F35A', 'F35B', 'F35C', 'F35BRN', 'FA18E', 'EA18G', 'RAFALE', 'RAFALEM', 'TYPHOON', 'SU35S', 'SU57', 'SU30MKI', 'SU30SM', 'SU30SMN', 'TEJAS', 'M2000', 'B2', 'F15EX', 'C17', 'C17IN', 'C17UK', 'VOYAGER', 'KC46', 'P8A', 'P8I', 'P8UK', 'E7', 'A400M', 'SU34', 'MIG29K', 'MIG29KR', 'YAK130', 'YAK130I', 'YAK130N', 'F117', 'MQ9', 'PROTECTOR', 'SEAGUARD', 'HERON', 'ORION']);
  W.FBW = FBW;
  // thrust vectoring: '3d' nozzles turn in pitch and yaw (and roll by differential), '2d' in pitch only
  const TVC = { SU57: '3d', SU35S: '3d', SU30MKI: '3d', SU30SM: '3d', SU30SMN: '3d', F22: '2d' };
  W.TVC = TVC;
  const tmpV = new T.Vector3(), tmpV2 = new T.Vector3(), tmpQ = new T.Quaternion();
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  W.clamp = clamp;
  W.speedOfSound = alt => 340.3 - 0.0041 * Math.min(Math.max(alt, 0), 11000);

  // Swing wings: angle (deg) for the flight condition, as the F-14's computer schedules it: forward
  // at low speed, back as the Mach number climbs; mode 'fwd' / 'aft' hold the wings there
  W.sweepTarget = function (cfg, mach, gear, mode) {
    if (mode === 'fwd') return cfg.min;
    if (mode === 'aft') return cfg.max;
    if (gear) return cfg.min;
    const k = Math.min(1, Math.max(0, (mach - 0.45) / 0.5));
    return cfg.min + (cfg.max - cfg.min) * k * k * (3 - 2 * k);
  };
  W.applySweep = function (model, deg) {
    const ud = model.userData, cfg = ud.sweepCfg; if (!ud.wings || !cfg) return;
    const d = (deg - cfg.at) * D2R;
    ud.wings.forEach(w => { w.rotation.y = -w.userData.side * d; w.children.forEach(o => { if (o.userData.swivel !== undefined) o.rotation.y = o.userData.swivel + w.userData.side * d; }); });
  };
  // slope of the terrain in degrees over a wheelbase or so (25 m either side)
  function terrainSlope(x, z) {
    const h = W.terrainHeight, d = 25;
    const gx = (h(x + d, z) - h(x - d, z)) / (2 * d), gz = (h(x, z + d) - h(x, z - d)) / (2 * d);
    return Math.atan(Math.hypot(gx, gz)) * 180 / Math.PI;
  }
  class Plane {
    constructor(ac, model) {
      this.ac = ac; this.model = model;
      this.pos = new T.Vector3(); this.vel = new T.Vector3(); this.quat = new T.Quaternion(); this.w = new T.Vector3();
      this.throttle = 0; this.gear = true; this.flaps = 0; this.brake = false; this.hook = false; this.nozzle = 0; this.nozzleTarget = 0;
      this.fuel = 1; this.health = 100; this.onGround = false; this.crashed = false; this.crashReason = '';
      this.fbw = FBW.has(ac.id) || FBW.has(ac.id.replace(/I$|IN$|UK$|RU$|N$/, ''));
      this.gearH = model.userData.gearH || 2;
      this.alphaStall = (ac.role === 'fighter' || ac.role === 'strike' || ac.role === 'interceptor' || ac.role === 'trainer') ? 0.32 : 0.24;
      if (ac.shape === 'flyingWing' || ac.shape === 'delta' || ac.shape === 'deltaCanard' || ac.shape === 'sr71') this.alphaStall = 0.38;
      this.thrustFull = ac.tw * G;
      const heavy = /bomber|jet|airlifter|turboprop|glider|drone|flyingWing|sr71|trainerProp/.test(ac.shape) || ac.role === 'tanker' || ac.role === 'transport';
      this.Ki = (heavy ? 0.07 : 0.12) * ac.vs * ac.vs / G;
      this.calibrate(model);
      this.pitchMax = clamp(ac.roll * 0.12, 6, 30) * D2R;
      this.tau = ac.roll > 150 ? 0.12 : 0.35;
      this.gLoad = 1; this.alpha = 0; this.beta = 0; this.V = 0; this.mach = 0; this.stalled = false;
      this.cat = null; this.trap = null; this.wire = 0; this.lastTouchdown = null; this.events = [];
      this.fuelBurn = 1 / (60 * ac.fuel); // fraction per second at cruise throttle
      this.surface = null;
      this.lift = 0;
      // flight-model mode, aircraft systems (damage) and loadout effects
      this.fm = 'arcade'; this.sys = W.newSystems ? W.newSystems(ac) : null; this.massK = 1; this.dragK = 0; this._sf = null; this.wingDrop = 0;
      // speed brake (0 stowed .. 1 fully open) and thrust vectoring / post-stall manoeuvring (PSM)
      this.speedBrake = 0; this.sbTarget = 0;
      this.tvc = TVC[ac.id] || null; this.psm = false; this.tvcDefl = new T.Vector2();
      // engines: spool is the engine's actual power (0 idle .. 1 full), lagging the throttle lever.
      // engRun false = engines shut down (cold start); ice builds up in cloud below freezing.
      this.spool = undefined; this.engRun = true; this.antiIce = false; this.ice = 0;
      // weight and balance: asym > 0 means the right wing is heavier (stores fired from the left)
      this.asym = 0; this.relSide = 1;
      // landing-gear oleo: compression (m) and its rate, for the visual bounce
      this.oleo = 0; this.oleoV = 0;
      this.span = ac.span || (model && model.userData.span) || ((model && model.userData.length) || 15) * 0.7;
    }
    // a store leaves a pylon: they are fired alternately left and right, so an odd number leaves the
    // aircraft one store heavier on one side
    storeReleased(kind) {
      const w = kind === 'bomb' ? 0.05 : kind === 'mrm' ? 0.02 : 0.012;
      this.asym += this.relSide * w; this.relSide = -this.relSide;
    }
    // mass factor including fuel: a full jet is about a fifth heavier than one near empty
    get mK() { return (this.massK || 1) * (0.88 + 0.22 * this.fuel); }
    baseWave(M) {
      const s = W.smooth;
      if (this.ac.subsonic) { const mc = this.mcrit || 0.8; return 1 + 9 * s(mc, mc + 0.2, M); }
      return 1 + 0.9 * s(0.88, 1.08, M) - 0.45 * s(1.2, 2.2, M);
    }
    wave(M) {
      const b = this.baseWave(M), c = this.waveC;
      return c ? b * Math.exp(c * W.smooth(this.waveM1, this.waveM2, M)) : b;
    }
    // Fit the drag curve (and if need be the thrust lapse with height) so that level flight at full
    // power tops out at the real sea-level speed and the real speed at altitude (WOS.SPEEDS)
    calibrate(model) {
      const ac = this.ac, sp = W.SPEEDS && W.SPEEDS[ac.id], T0 = this.thrustFull;
      const kiK = model && model.userData && model.userData.sweepCfg ? 1.35 : 1;
      const sig = h => Math.exp(-Math.max(0, h) / 8500);
      const pf = V => ac.prop ? clamp(1.6 - 0.6 * V / ac.vmax, 0.3, 1.6) : 1;
      const ind = (sg, V) => this.Ki * kiK * G * G / (sg * V * V + 1);
      this.lapse = ac.lapse; this.waveC = 0;
      const V1 = ac.vmax, M1 = V1 / W.speedOfSound(0);
      if (!sp) { this.k0 = (T0 - ind(1, V1)) / (V1 * V1 * this.baseWave(M1)); this.vTop = [V1, V1, 1]; return; }
      const h2 = sp[2], a2 = W.speedOfSound(h2), V2 = sp[1] < 4 ? sp[1] * a2 : sp[1] / 3.6, M2 = V2 / a2, s2 = sig(h2);
      this.vTop = [V1, V2, h2];
      // a subsonic airframe's drag rise starts just past its own top Mach
      if (ac.subsonic) this.mcrit = clamp(Math.max(M1, M2) - 0.01, 0.6, 0.92);
      this.k0 = (T0 - ind(1, V1)) / (V1 * V1 * this.baseWave(M1));
      // drag needed at altitude for the thrust there to balance it at V2
      const need = (lap) => (T0 * Math.pow(s2, lap) * pf(V2) - ind(s2, V2)) / (this.k0 * s2 * V2 * V2);
      const solveLapse = (w2) => { // thrust lapse giving balance at V2 with wave factor w2
        const t = (this.k0 * s2 * V2 * V2 * w2 + ind(s2, V2)) / (T0 * pf(V2));
        return clamp(Math.log(Math.max(1e-4, t)) / Math.log(s2), 0.15, 1.6);
      };
      let ok = false;
      if (M2 > M1 + 0.04) {
        this.waveM1 = M1; this.waveM2 = M2;
        // the correction may not make drag fall with speed (that would leave no top speed at all)
        const cmin = -1.1 * (M2 - M1) / M2;
        let c = Math.log(Math.max(1e-4, need(this.lapse)) / this.baseWave(M2));
        if (c > 2.5) { c = 2.5; this.lapse = solveLapse(this.baseWave(M2) * Math.exp(c)); ok = true; }
        else if (c >= cmin) ok = true;
                this.waveC = ok ? c : 0;
      } else { this.lapse = solveLapse(this.baseWave(M2)); ok = true; }
      if (!ok) {
        // fast at height but held back low down (intake and structural limits, as on the MiG-25,
        // Tu-160, Mirage 2000): drag set by the speed at height, and near sea level the engines are
        // throttled back once the dynamic pressure passes that of the low-level top speed
        this.lapse = ac.lapse;
        this.k0 = (T0 * Math.pow(s2, this.lapse) * pf(V2) - ind(s2, V2)) / (s2 * V2 * V2 * this.baseWave(M2));
        this.qLim = 0.5 * V1 * V1; this.qLimM = M1 + 0.25;
      }
    }
    // the most the aircraft does in level flight at this height (true airspeed, m/s)
    topSpeedAt(alt) { const [a, b, h] = this.vTop; return a + (b - a) * clamp(alt / h, 0, 1); }
    get fwd() { return new T.Vector3(0, 0, -1).applyQuaternion(this.quat); }
    get up() { return new T.Vector3(0, 1, 0).applyQuaternion(this.quat); }
    get right() { return new T.Vector3(1, 0, 0).applyQuaternion(this.quat); }
    get alt() { return this.pos.y; }
    // Attitude read-outs computed from the quaternion. Near the vertical the nose direction has no
    // horizontal component, so the heading is taken from the nose blended with the belly/back
    // direction (fwd - fwd.y * up). That stays defined through loops and vertical climbs.
    headingVec() {
      const f = this.fwd, u = this.up;
      const h = new T.Vector3(f.x - f.y * u.x, 0, f.z - f.y * u.z);
      if (h.lengthSq() < 1e-10) h.set(-u.x * Math.sign(f.y || 1), 0, -u.z * Math.sign(f.y || 1));
      return h.normalize();
    }
    heading() { const h = this.headingVec(); return (Math.atan2(h.x, -h.z) * R2D + 360) % 360; }
    pitchDeg() { return Math.asin(clamp(this.fwd.y, -1, 1)) * R2D; }
    rollDeg() {
      const f = this.fwd, u = this.up, hv = this.headingVec();
      const rightH = new T.Vector3(-hv.z, 0, hv.x);
      const upRef = new T.Vector3().crossVectors(rightH, f).normalize();
      return Math.atan2(u.dot(rightH), u.dot(upRef)) * R2D;
    }
    integrateRates(dt) {
      const w = this.w, ang = w.length() * dt;
      if (ang > 1e-9) { const s = Math.sin(ang / 2) / (w.length()); tmpQ.set(w.x * s, w.y * s, w.z * s, Math.cos(ang / 2)); this.quat.multiply(tmpQ); }
      this.quat.normalize();
    }
    setAttitude(hdgDeg, pitchDeg, rollDeg) {
      const e = new T.Euler(pitchDeg * D2R, -hdgDeg * D2R, -(rollDeg || 0) * D2R, 'YXZ');
      this.quat.setFromEuler(e);
    }
    thrustAccel(sigma, V) {
      if (this.fuel <= 0 || this.engineOut) return 0;
      if (!this.engRun) return 0;
      let full = this.thrustFull * Math.pow(sigma, this.lapse) * (this._sf ? this._sf.thrust : 1) / this.mK;
      // ice in the engine intakes costs thrust until anti-ice clears it
      full *= 1 - 0.25 * (this.ice || 0);
      if (this.ac.prop) full *= clamp(1.6 - 0.6 * V / this.ac.vmax, 0.3, 1.6);
      if (this.qLim) { const q = 0.5 * sigma * V * V, M = V / W.speedOfSound(this.pos.y); if (q > this.qLim * 0.98 && M < this.qLimM) full *= clamp(1 - (q / (this.qLim * 0.98) - 1) * 30, 0.03, 1); }
      const t = this.spool === undefined ? this.throttle : this.spool;
      if (this.ac.ab) return t <= 0.85 ? full * 0.62 * (t / 0.85) : full * (0.62 + 0.38 * (t - 0.85) / 0.15);
      return full * t;
    }
    // Engine spool: a jet accelerates slowly from idle and quickly near the top (about 3 s idle to
    // military power), slows down in about 2 s; the afterburner lights within half a second once the
    // core is at full power. Propellers respond in about a second.
    spoolStep(dt) {
      if (this.spool === undefined) this.spool = this.throttle;
      const out = this.fuel <= 0 || this.engineOut || !this.engRun;
      const tgt = out ? 0 : this.throttle, d = tgt - this.spool;
      let rate;
      if (d > 0) rate = this.ac.prop ? 0.9 : (this.spool >= 0.84 && tgt > 0.85 ? 1.6 : 0.12 + 0.55 * this.spool);
      else rate = this.ac.prop ? 1.0 : 0.5;
      this.spool += clamp(d, -rate * dt, rate * dt);
    }
    event(type, info) { this.events.push({ type, info, t: performance.now() }); }

    step(dt, inp, env) {
      if (this.crashed) return;
      this.ctl = inp;
      const ac = this.ac;
      this.nozzle += clamp(this.nozzleTarget - this.nozzle, -dt * 0.6, dt * 0.6);
      // speed brake opens in about a second; with no hydraulic pressure it blows closed
      if (this.sys && this.sys.hyd !== undefined && this.sys.hyd < 0.35) this.sbTarget = 0;
      this.speedBrake += clamp(this.sbTarget - this.speedBrake, -dt / 0.9, dt / 0.9);
      this.spoolStep(dt);
      const alt = this.pos.y;
      const sigma = Math.exp(-Math.max(0, alt) / 8500);
      const wind = env.wind || tmpV2.set(0, 0, 0);
      const va = tmpV.copy(this.vel).sub(wind);
      if (env.gust) va.sub(env.gust); // turbulence, wind shear and wake are moving air too
      const V = Math.max(0.01, va.length());
      this.V = V; this.mach = V / W.speedOfSound(alt);
      const qi = this.quat.clone().invert();
      const vb = va.clone().applyQuaternion(qi);
      const alpha = Math.atan2(-vb.y, -vb.z), beta = Math.atan2(vb.x, Math.max(1, -vb.z));
      this.alpha = alpha; this.beta = beta;
      const fwd = this.fwd, up = this.up, right = this.right;
      const sim = this.fm === 'sim';
      const SF = this._sf = W.sysFactors ? W.sysFactors(this) : { elev: 1, ail: 1, rud: 1, thrust: 1, bias: 0 };
      // swing wings: sw is 0 spread .. 1 fully back. Spread: the most lift and a long, efficient span
      // (low stall speed, little induced drag, tight slow turns) but the drag climbs steeply near
      // Mach 1. Swept: the wing loses lift (higher stall speed, earlier stall) and turns worse, but
      // its drag rise comes late, so it is the shape for going fast.
      const sw = this.swF === undefined || this.swF === null ? null : this.swF;
      const swLift = sw === null ? 1 : 1 - 0.3 * sw;
      const vsEff = ac.vs * (1 - 0.22 * this.flaps) * Math.sqrt(this.mK) * (1 + 0.12 * (this.ice || 0)) / Math.sqrt(swLift);
      this.vsEff = vsEff;
      // fuel burn
      const sp = this.spool === undefined ? this.throttle : this.spool;
      const burn = this.engRun ? this.fuelBurn * (0.25 + sp * 0.9 + (ac.ab && sp > 0.85 ? 2.5 : 0)) : 0;
      this.fuel = Math.max(0, this.fuel - burn * dt * (env.fuelScale || 1)); this._fuelRate = burn * (env.fuelScale || 1);

      if (this.onGround) { this.groundStep(dt, inp, env, sigma, V, vsEff); return; }
      if (ac.stovl && this.nozzle > 0.9) { this.hoverStep(dt, inp, env); return; }

      // lift coefficient (normalised)
      const as = this.alphaStall * (1 + 0.1 * this.flaps) * (sw === null ? 1 : 1 - 0.15 * sw);
      let clN, aA = Math.abs(alpha);
      if (aA <= as) clN = alpha / as;
      else clN = Math.sign(alpha) * Math.max(0.3, 1 - (aA - as) / (as * 1.2));
      this.stalled = aA > as && V > 5;
      let aLift = G * sigma * (V / vsEff) * (V / vsEff) * clN;
      // arcade: a g limiter on every aircraft; full simulation: only fly-by-wire jets have one
      const gCap = ac.g * G * (this.fbw || !sim ? 1.0 : 1.35);
      // ground effect: within about one wingspan of the ground the downwash is cut, so induced drag
      // falls and the wing gives a little more lift (the float before touchdown)
      let ge = 1;
      {
        const sh = this.surface && this.surface.h !== undefined ? this.surface.h : 0;
        const h = Math.max(0.1, this.pos.y - this.gearH - Math.max(sh, this.surface && this.surface.type === 'water' ? 0 : sh));
        if (h < this.span * 1.2) { const r = 16 * h / this.span; ge = (r * r) / (1 + r * r); aLift *= 1 + 0.1 * (1 - ge) * Math.max(0, clN); }
      }
      this.groundEffect = 1 - ge;
      aLift = clamp(aLift, -gCap * 0.5, gCap);
      const vdir = va.clone().divideScalar(V);
      const liftDir = up.clone().addScaledVector(vdir, -up.dot(vdir)).normalize();
      const acc = new T.Vector3();
      acc.addScaledVector(liftDir, aLift);
      // drag
      let extra = (this.dragK || 0) + (this.gear ? 0.35 : 0) + 0.5 * this.flaps + 6.0 * this.speedBrake + Math.max(0, aA - as) * 3 + Math.abs(beta) * 1.5;
      // past the stall the whole airframe meets the air nearly flat on: drag climbs steeply with the angle
      // (this is what bleeds the speed in a cobra)
      { const sa = Math.sin(Math.min(aA, Math.PI / 2)), s0 = Math.sin(as); if (sa > s0) extra += 150 * (sa * sa - s0 * s0); }
      extra += 0.35 * (this.ice || 0); // rough ice on the leading edges
      let waveK = this.wave(this.mach), kiK = 1;
      if (sw !== null) {
        // a spread wing meets the transonic drag rise early and hard; a long span halves induced drag
        waveK *= 1 + (1 - sw) * (0.08 + 2.2 * W.smooth(0.7, 1.0, this.mach));
        kiK = 0.65 + 0.7 * sw;
      }
      this.swDrag = waveK; // for the HUD / tests
      const aD = this.k0 * sigma * V * V * waveK * (1 + extra) + ge * this.Ki * kiK * aLift * aLift / (sigma * V * V + 1);
      acc.addScaledVector(vdir, -aD);
      // thrust (vectored for STOVL)
      let thr = this.thrustAccel(sigma, V);
      if (ac.stovl && this.nozzle > 0) {
        const th = this.nozzle * Math.PI / 2;
        const tdir = fwd.clone().multiplyScalar(Math.cos(th)).addScaledVector(up, Math.sin(th));
        thr *= 1 + 0.35 * this.nozzle; // lift fan / hover rating
        acc.addScaledVector(tdir, thr);
      } else acc.addScaledVector(fwd, thr);
      // side force
      acc.addScaledVector(right, -beta * sigma * V * V * 0.9 * G / (ac.vs * ac.vs));
      acc.y -= G;
      // record load factor (lift / g, as felt by the pilot along body up)
      this.lift = aLift;
      this.gLoad = (aLift + G * up.y * 0) / G;
      const feltG = acc.clone().setY(acc.y + G).dot(up) / G;
      this.gLoad = feltG;

      // rotation
      let eff = clamp(sigma * Math.pow(V / (vsEff * 1.1), 2), 0.06, 1);
      const hover = ac.stovl && this.nozzle > 0.5;
      if (hover) eff = Math.max(eff, 0.7);
      // thrust vectoring: the nozzles give a turning moment that does not depend on airspeed,
      // only on how much thrust there is (so it works at the stall and beyond)
      const tvcEff = this.tvc && !hover ? clamp(thr / Math.max(1, this.thrustFull * 0.55), 0, 1) * (this._sf ? this._sf.thrust : 1) : 0;
      const psm = this.psm && this.tvc && !hover;
      let pMax = Math.min(this.pitchMax, ac.g * G * 1.15 / Math.max(V, 25));
      // balance: as fuel burns the centre of gravity moves aft and the jet gets twitchier in pitch
      const cgAft = 0.25 * (1 - this.fuel);
      let qc = inp.pitch * pMax * (hover ? 0.4 : eff) * SF.elev * (1 + 0.6 * cgAft);
      if (tvcEff > 0) {
        // at low speed the nozzles keep the nose pointing; in PSM they can drive it far past the stall
        const qT = inp.pitch * (psm ? 1.35 : 0.55) * tvcEff;
        if (Math.abs(qT) > Math.abs(qc)) qc = qT;
      }
      if (this.fbw && !hover && !psm && alpha > as * 0.92 && qc > 0) qc *= clamp(1 - (alpha - as * 0.92) / (as * 0.1), 0, 1);
      const rollEff = clamp(Math.pow(V / (ac.vs * 2.2), 2) * sigma, 0.22, 1);
      let pc = inp.roll * ac.roll * D2R * (hover ? 0.3 : Math.min(eff, rollEff)) * SF.ail + SF.bias * Math.min(1, V / 80);
      // a heavy wing drags its side down (the pilot holds a little opposite stick)
      pc -= clamp(this.asym, -0.2, 0.2) * 1.6 * Math.min(1, V / 100);
      let rc = inp.yaw * 14 * D2R * eff * SF.rud;
      if (tvcEff > 0 && this.tvc === '3d') {
        // yaw nozzles (and differential nozzles for roll) keep authority when the controls are dead
        const rT = inp.yaw * (psm ? 1.6 : 0.35) * tvcEff;
        if (Math.abs(rT) > Math.abs(rc)) rc = rT;
        if (psm) { const pT = inp.roll * 1.6 * tvcEff; if (Math.abs(pT) > Math.abs(pc)) pc = pT; }
      }
      if (this.stalled) {
        if (psm) {
          // post-stall: the nose falls back toward the airflow only when the stick is let go, so a
          // quick pull and release is a cobra, a held pull goes over the top (kulbit)
          // with full rudder held the yawing jet settles flat (about 85 degrees nose-to-airflow): a flat spin
          const spinning = Math.abs(inp.yaw) > 0.6 && Math.abs(this.w.y) > 0.6;
          const aRest = spinning ? 1.48 * Math.sign(alpha || 1) : as * Math.sign(alpha);
          qc -= (alpha - aRest) * (spinning ? 2.2 : 3.0) * (1 - Math.min(1, Math.abs(inp.pitch) * 1.4));
          if (spinning) pc *= 0.3; // the wings stay nearly level while it turns
          this.wingDrop = 0;
        } else if (!sim) qc -= (aA - as) * 4.5; // arcade: the nose drops by itself and the wings stay level
        else {
          qc -= (aA - as) * 2.0;
          // full simulation: a wing drops in the stall (fly-by-wire limits it unless far past the limit)
          if (!this.wingDrop) this.wingDrop = (Math.random() < 0.5 ? -1 : 1);
          const deep = this.fbw ? Math.max(0, aA - as * 1.15) : (aA - as);
          pc += this.wingDrop * deep * 3.5; rc += (Math.random() - 0.5) * (this.fbw ? 0.1 : 0.45);
        }
      } else this.wingDrop = 0;
      // weathervane: yaw toward airflow (weak once the jet is far past the stall in PSM, so a flat spin keeps going)
      rc += beta * 2.5 * Math.max(eff, 0.3) * (psm && this.stalled ? 0.15 : 1);
      // nozzle deflection for the exhaust plumes (radians, pitch and yaw)
      this.tvcDefl.set(tvcEff > 0 ? clamp(inp.pitch, -1, 1) * 0.3 : 0, tvcEff > 0 && this.tvc === '3d' ? clamp(inp.yaw, -1, 1) * 0.3 : 0);
      const target = new T.Vector3(qc, -rc, -pc);
      // rotational inertia per axis: stores on the wings make the roll response slow, weight in the
      // fuselage slows pitch and yaw less; an aft centre of gravity quickens pitch
      const tb = hover ? 0.3 : this.tau, mk = this.mK, wing = Math.max(0, (this.massK || 1) - 1);
      const kP = Math.min(1, dt / (tb * Math.sqrt(mk) * (1 - 0.5 * cgAft)));
      const kY = Math.min(1, dt / (tb * 1.3 * mk));
      const kR = Math.min(1, dt / (tb * (1 + 2.5 * wing) * mk));
      this.w.x += (target.x - this.w.x) * kP; this.w.y += (target.y - this.w.y) * kY; this.w.z += (target.z - this.w.z) * kR;
      // turbulence and wake vortices roll and pitch the jet
      if (env.turbRate) { this.w.x += env.turbRate.x * dt; this.w.z += env.turbRate.z * dt; this.w.y += env.turbRate.y * dt; }
      // Body-axis angular velocity w = (pitch, yaw, roll rates in the aircraft frame) applied as
      // q <- q * exp(w dt / 2): rotation about the body axes, never through Euler angles, so loops
      // and vertical flight have no gimbal lock. The quaternion is renormalised every step.
      this.integrateRates(dt);
      // hover auto-level helper when no input
      if (hover && Math.abs(inp.roll) < 0.05) { const r = this.rollDeg(); tmpQ.setFromAxisAngle(new T.Vector3(0, 0, 1), r * D2R * dt * 1.2); this.quat.multiply(tmpQ); }

      this.vel.addScaledVector(acc, dt);
      if (hover) { this.vel.x *= (1 - 0.25 * dt); this.vel.z *= (1 - 0.25 * dt); }
      this.pos.addScaledVector(this.vel, dt);
      this.checkContact(env);
    }

    // STOVL hover: translational rate command. Stick moves the jet relative to the ship (or the ground),
    // throttle sets vertical speed (50% holds height), rudder turns.
    hoverStep(dt, inp, env) {
      const C = env.carrier;
      const ref = (C && C.pos.distanceTo(this.pos) < 6000) ? C.vel() : new T.Vector3();
      let hdg = this.heading() + inp.yaw * 20 * dt;
      const fH = new T.Vector3(Math.sin(hdg * D2R), 0, -Math.cos(hdg * D2R)), rH = new T.Vector3(Math.cos(hdg * D2R), 0, Math.sin(hdg * D2R));
      const want = ref.clone().addScaledVector(fH, -inp.pitch * 25).addScaledVector(rH, inp.roll * 14);
      const dv = want.sub(this.vel); dv.y = 0;
      const maxA = 3.5 * dt; if (dv.length() > maxA) dv.setLength(maxA);
      this.vel.add(dv);
      const vyT = this.fuel > 0 ? (this.throttle - 0.5) * 14 : -8;
      this.vel.y += clamp(vyT - this.vel.y, -3 * dt, 3 * dt);
      this.setAttitude(hdg, 4 - inp.pitch * 6, inp.roll * 8);
      this.w.set(0, 0, 0);
      this.V = this.vel.clone().sub(env.wind || new T.Vector3()).length();
      this.alpha = 0; this.beta = 0; this.stalled = false; this.gLoad = 1;
      this.pos.addScaledVector(this.vel, dt);
      this.checkContact(env);
    }

    groundStep(dt, inp, env, sigma, V, vsEff) {
      const ac = this.ac, s = env.surface(this.pos.x, this.pos.z);
      this.surface = s;
      const sv = s.vel || tmpV2.set(0, 0, 0);
      let hdg = this.heading(), pitch = this.pitchDeg();
      const fH = new T.Vector3(Math.sin(hdg * D2R), 0, -Math.cos(hdg * D2R));
      const rel = this.vel.clone().sub(sv);
      let u = rel.dot(fH);
      const wind = env.wind || new T.Vector3();
      const air = this.vel.clone().sub(wind).dot(fH);
      const Vair = Math.max(0, air);
      // thrust, drag, rolling resistance, brakes
      let a = this.thrustAccel(sigma, Vair) * Math.cos(pitch * D2R);
      if (ac.stovl && this.nozzle > 0) a *= Math.cos(this.nozzle * Math.PI / 2);
      a -= this.k0 * Vair * Vair * (1 + (this.gear ? 0.35 : 0) + 0.5 * this.flaps + 6.0 * this.speedBrake);
      const rough = s.type === 'terrain'; // grass and dirt drag at the wheels and brake less well
      const roll = (rough ? 0.07 : 0.02) * G + (this.brake ? (rough ? 0.3 : 0.42) * G : 0);
      if (Math.abs(u) > 0.2) a -= Math.sign(u) * roll; else if (a < roll && a > -roll) { a = 0; u *= 0.9; }
      // catapult stroke
      if (this.cat) {
        this.cat.t += dt;
        const k = Math.min(1, this.cat.t / this.cat.dur);
        u = this.cat.v0 + (this.cat.vEnd - this.cat.v0) * k;
        if (k >= 1) { this.cat = null; this.event('catEnd'); }
        a = 0;
      }
      if (this.trap) {
        const decel = Math.max(8, (u * u) / (2 * Math.max(5, this.trap.left)));
        u = Math.max(0, u - decel * dt); this.trap.left -= u * dt;
        a = 0;
        if (u <= 0.5) { u = 0; this.trap.stopped = true; }
      }
      if (this.holdBrake) { u = 0; a = 0; }
      u += a * dt;
      // nosewheel steering
      const steer = clamp(inp.yaw + inp.roll * 0.5, -1, 1);
      const turnRate = (Math.abs(u) < 25 ? 25 : 25 * 25 / Math.abs(u)) * D2R;
      if (!this.cat && !this.trap) hdg += steer * turnRate * R2D * dt * Math.min(1, Math.abs(u) / 3);
      // rotation for take-off
      const rotSpeed = vsEff * 0.85;
      let tp = pitch;
      if (Vair > rotSpeed && inp.pitch > 0.05) tp = Math.min(15, pitch + inp.pitch * 6 * dt);
      else if (inp.pitch < 0.3) tp = Math.max(0, pitch - 4 * dt);
      if (s.slope) tp = Math.max(tp, s.slope);
      this.setAttitude(hdg, tp, 0);
      this.w.set(0, 0, 0);
      // lift check
      const lift = G * sigma * Math.pow(Vair / vsEff, 2) * clamp((tp * D2R + 0.03) / this.alphaStall, 0, 1);
      let vy = 0;
      let liftoff = lift > G * 1.02;
      if (ac.stovl && this.nozzle > 0.3) { const vt = this.thrustAccel(sigma, Vair) * Math.sin(this.nozzle * Math.PI / 2) * (1 + 0.35 * this.nozzle); if (vt > G * 1.02) { liftoff = true; vy = 1.5; } }
      this.vel.copy(fH).multiplyScalar(u).add(sv); this.vel.y = 0;
      this.pos.addScaledVector(this.vel, dt);
      const s2 = env.surface(this.pos.x, this.pos.z);
      // ski jump launch / off the deck edge
      if (s.type === 'deck' && s2.type !== 'deck') {
        this.onGround = false;
        const ramp = env.carrier && env.carrier.cfg.type !== 'catobar';
        this.vel.y = ramp ? Math.max(4, u * 0.2) : 2;
        this.setAttitude(hdg, Math.max(tp, ramp ? 10 : 9), 0); // trimmed for a hands-off fly-away
        this.event('leftDeck');
        return;
      }
      if (s2.type === 'water') { this.crash('Rolled into the water'); return; }
      if (s2.type === 'terrain') {
        // rolling on open ground: steep ground or a fast run over it tears the gear off
        const slope = terrainSlope(this.pos.x, this.pos.z);
        if (slope > 16 && Math.abs(u) > 4) { this.crash('Ran onto a steep slope'); return; }
        if (Math.abs(u) > (ac.vs || 60) * 1.9) { this.crash('Gear torn off on rough ground'); return; }
      }
      this.pos.y = s2.h + this.gearH + (s2.ramp || 0);
      if (liftoff && !this.cat && !this.trap) {
        this.onGround = false; this.vel.y = Math.max(vy, 0.8); this.pos.y += 0.2; this.event('liftoff');
      }
    }

    checkContact(env) {
      const s = env.surface(this.pos.x, this.pos.z);
      this.surface = s;
      const bottom = this.pos.y - this.gearH;
      if (s.type === 'deck' && env.carrier) {
        // hull strike when below the deck edge
        if (this.pos.y < s.h - 1.5) { this.crash('Struck the ship'); return; }
      }
      const base = s.type === 'deck' ? s.h : (s.type === 'water' ? 0 : s.h);
      if (this.pos.y - 0.6 < base && (!this.gear || s.type === 'water' || s.type === 'terrain')) {
        if (s.type === 'water') this.crash(this.gear ? 'Ditched in the sea' : 'Ditched in the sea');
        else if (s.type === 'terrain') this.crash('Controlled flight into terrain');
        else this.crash('Belly landing (gear up)');
        return;
      }
      if (bottom <= base && this.gear) {
        if (s.type === 'water') {
          if (bottom < base - 0.2 || this.V > 35) { this.crash('Ditched in the sea'); return; }
        }
        if (s.type === 'terrain') {
          // open ground takes a gentle arrival: low sink, not much faster than the approach speed,
          // and ground that is close to level
          const slope = terrainSlope(this.pos.x, this.pos.z);
          const sinkT = -this.vel.y, fast = (this.ac.vs || 60) * 1.75;
          if (slope > 12) { this.crash('Touched down on a slope'); return; }
          if (sinkT > 3.2 || this.V > fast) { this.crash(sinkT > 3.2 ? 'Gear collapsed on rough ground' : 'Landed too fast on rough ground'); return; }
          this.event && this.event('offField');
        }
        const sv = s.vel ? s.vel.y : 0;
        const sink = -(this.vel.y - sv);
        const roll = Math.abs(this.rollDeg()), pitch = this.pitchDeg();
        const navy = this.ac.hook || this.ac.carrier;
        const limit = navy ? 8.5 : 5.5;
        if (sink > limit || roll > 16 || pitch < -5 || pitch > 17) { this.crash(sink > limit ? 'Gear collapsed on a hard landing' : 'Wingtip/nose strike on touchdown'); return; }
        this.pos.y = base + this.gearH;
        this.vel.y = 0;
        this.onGround = true;
        // the oleos take the sink: a firm arrival compresses them and the jet bounces on its gear
        this.oleoV = Math.min(sink, 6); this.oleo = Math.max(this.oleo, 0);
        const td = { x: this.pos.x, z: this.pos.z, sink, roll, pitch, speed: this.V, surface: s.type, t: performance.now() };
        if (s.type === 'deck' && env.carrier) {
          const f = env.carrier.landingFrame(this.pos.x, this.pos.z);
          td.along = f ? f.along : 0; td.lat = f ? f.lat : 0;
          if (f && this.hook && this.ac.hook) {
            const wires = env.carrier.landing.wires;
            let best = -1, bd = 1e9;
            wires.forEach((d, i) => { const dd = Math.abs(f.along + 3 - d); if (f.along + 3 > d - 10 && dd < bd) { bd = dd; best = i; } });
            if (best >= 0 && f.along < wires[wires.length - 1] + 6 && Math.abs(f.lat) < 14) { this.trap = { left: 95, stopped: false }; this.wire = best + 1; td.wire = best + 1; this.event('trap', best + 1); }
            else { td.bolter = true; this.event('bolter'); }
          } else if (!this.ac.stovl || sink > 3.5) { td.bolter = true; this.event('bolter'); }
        }
        this.lastTouchdown = td;
        this.event('touchdown', td);
      }
    }

    crash(reason) {
      if (this.crashed) return;
      this.crashed = true; this.crashReason = reason; this.vel.set(0, 0, 0); this.health = 0;
      this.event('crash', reason);
    }
    launchCat(vEnd) { this.cat = { t: 0, dur: 2.3, v0: 0, vEnd }; this.holdBrake = false; this.event('catStart'); }

    syncModel(dt, time) {
      const m = this.model;
      // oleo spring-damper (about 2.5 Hz, well damped); travel limited to about a third of a metre
      if (dt) {
        const k = 240, c = 22;
        if (this.onGround || this.oleo > 0 || this.oleoV) {
          const acc = -k * this.oleo - c * this.oleoV;
          this.oleoV += acc * dt; this.oleo += this.oleoV * dt;
          if (this.oleo > 0.35) { this.oleo = 0.35; this.oleoV = Math.min(0, this.oleoV); }
          if (!this.onGround && this.oleo < 0) { this.oleo = 0; this.oleoV = 0; }
          if (Math.abs(this.oleo) < 1e-4 && Math.abs(this.oleoV) < 1e-3) { this.oleo = 0; this.oleoV = 0; }
        }
      }
      m.position.copy(this.pos); m.quaternion.copy(this.quat);
      // only models with modelled oleo legs drop on their gear (others would push the wheels into the ground)
      if (m.userData.gearLegs) {
        const o = clamp(this.oleo, -0.1, 0.35);
        m.position.y -= o;
        m.userData.gearLegs.forEach(g => { if (g.wheel) g.obj.position.y = g.y0 + o; else { g.obj.scale.y = Math.max(0.5, 1 - o / g.len); g.obj.position.y = g.y0 + o * 0.5; } });
      }
      if (m.userData.gear) m.userData.gear.visible = this.gear;
      if (m.userData.wings) {
        // wings move at about 7 degrees a second, like the real ones
        const c = m.userData.sweepCfg, want = W.sweepTarget(c, this.mach || 0, this.gear && this.V < 120, this.sweepMode);
        if (this.sweep === undefined) this.sweep = want;
        this.sweep += Math.max(-7 * (dt || 0.016), Math.min(7 * (dt || 0.016), want - this.sweep));
        W.applySweep(m, this.sweep);
        this.swF = (this.sweep - c.min) / Math.max(1, c.max - c.min);
      }
      if (m.userData.hook) m.userData.hook.visible = this.hook;
      // afterburner plume: stage 0..1 above 85% throttle, only on aircraft that have reheat
      const sp = this.spool === undefined ? this.throttle : this.spool;
      const ab = this.ac.ab && this.fuel > 0 && !this.crashed && this.engRun ? W.clamp((sp - 0.85) / 0.15, 0, 1) : 0;
      this.abStage = (this.abStage || 0) + (ab - (this.abStage || 0)) * Math.min(1, (dt || 0.016) * (ab > (this.abStage || 0) ? 6 : 10));
      if (m.userData.flames) m.userData.flames.forEach(f => { f.visible = this.abStage > 0.02; if (W.setPlume) W.setPlume(f, this.abStage, this.mach, this.pos.y); });
      const run = this.engRun ? 1 : 0;
      if (m.userData.props) m.userData.props.forEach(p => { p.rotation.z += dt * Math.min(21, 8 + sp * 50) * (run || (this.propWind || 0)); }); // shown slower than real so the frame rate does not freeze or reverse it
      if (m.userData.propDisc) m.userData.propDisc.material.opacity = run ? 0.1 + sp * 0.22 : 0;
    }
  }
  W.Plane = Plane;

  // ---------------- AI aircraft (kinematic) ----------------
  class AIPlane {
    constructor(ac, model, scene) {
      this.ac = ac; this.model = model; scene.add(model);
      this.pos = new T.Vector3(); this.hdg = 0; this.pitch = 0; this.bank = 0; this.speed = 150;
      this.turnRate = ac.role === 'tanker' || ac.role === 'transport' || ac.role === 'bomber' ? 3 : 14; // deg/s
      this.alive = true; this.health = 100; this.hits = 0; this.radius = (model.userData.length || 15) * 0.45;
      this.model.userData.gear && (this.model.userData.gear.snap ? this.model.userData.gear.snap(false) : (this.model.userData.gear.visible = false));
      this.state = 'cruise'; this.timer = 0; this.fireCooldown = 0; this.isAI = true;
    }
    get fwd() { if (this.attQ) return new T.Vector3(0, 0, -1).applyQuaternion(this.attQ); const h = this.hdg * D2R, p = this.pitch * D2R; return new T.Vector3(Math.sin(h) * Math.cos(p), Math.sin(p), -Math.cos(h) * Math.cos(p)); }
    get vel() { return this.fwd.multiplyScalar(this.speed); }
    flyToward(target, speed, dt, maxTurn) {
      this.attQ = null;
      const d = target.clone().sub(this.pos);
      const wantH = (Math.atan2(d.x, -d.z) * R2D + 360) % 360;
      let dh = ((wantH - this.hdg + 540) % 360) - 180;
      const tr = maxTurn || this.turnRate;
      const turn = clamp(dh, -tr * dt, tr * dt);
      this.hdg = (this.hdg + turn + 360) % 360;
      const horiz = Math.hypot(d.x, d.z);
      const wantP = clamp(Math.atan2(d.y, Math.max(horiz, 1)) * R2D, -30, 30);
      this.pitch += clamp(wantP - this.pitch, -10 * dt, 10 * dt);
      const wantBank = clamp(dh * 2.2, -70, 70) * (tr > 6 ? 1 : 0.45);
      this.bank += clamp(wantBank - this.bank, -60 * dt, 60 * dt);
      if (speed !== undefined) this.speed += clamp(speed - this.speed, -15 * dt, 15 * dt);
    }
    step(dt) { this.pos.addScaledVector(this.fwd, this.speed * dt); this.sync(); }
    sync() {
      this.model.position.copy(this.pos);
      if (this.attQ) this.model.quaternion.copy(this.attQ);
      else this.model.quaternion.setFromEuler(new T.Euler(this.pitch * D2R, -this.hdg * D2R, -this.bank * D2R, 'YXZ'));
      if (this.model.userData.props) this.model.userData.props.forEach(p => { p.rotation.z += 0.34; });
      if (this.model.userData.wings) { const want = W.sweepTarget(this.model.userData.sweepCfg, this.speed / 320, false); this.sweep = this.sweep === undefined ? want : this.sweep + Math.max(-0.12, Math.min(0.12, want - this.sweep)); W.applySweep(this.model, this.sweep); }
    }
    remove(scene) { scene.remove(this.model); }
  }
  W.AIPlane = AIPlane;

  // ---------------- Weapons ----------------
  class Weapons {
    constructor(scene, world) {
      this.scene = scene; this.world = world;
      this.bullets = []; this.missiles = []; this.bombs = [];
      const bg = new T.BoxGeometry(0.25, 0.25, 9);
      this.bulletMesh = new T.InstancedMesh(bg, new T.MeshBasicMaterial({ color: 0xffe08a }), 300);
      this.bulletMesh.count = 0; this.bulletMesh.frustumCulled = false;
      scene.add(this.bulletMesh);
      this.gunCool = 0; this.dummy = new T.Object3D();
    }
    fireGun(owner, dt, targets) {
      owner._gunCool = (owner._gunCool || 0) - dt;
      if (owner._gunCool > 0) return false;
      owner._gunCool = owner.isAI ? 0.07 : 0.04;
      const f = owner.fwd, p = owner.pos.clone().addScaledVector(f, 8);
      const spread = new T.Vector3((Math.random() - 0.5) * 0.004, (Math.random() - 0.5) * 0.004, 0);
      const v = owner.vel.clone().add(f.clone().add(spread).multiplyScalar(1000));
      this.bullets.push({ pos: p, vel: v, life: 1.6, owner });
      return true;
    }
    fireMissile(owner, target, agility, from) {
      const f = owner.fwd;
      // the missile drops clear of the rail for a moment, then the motor lights
      const m = { pos: from ? from.clone() : owner.pos.clone().addScaledVector(owner.up || new T.Vector3(0, 1, 0), -2), vel: owner.vel.clone().addScaledVector(f, 4).addScaledVector(owner.up || new T.Vector3(0, 1, 0), -4), target, life: 16, age: 0, owner, speed: Math.max(80, owner.vel.length()), agility: agility || 4, hostile: !!owner.hostileOwner };
      m.mesh = W.makeAAM ? W.makeAAM(owner.isAI ? 'mrm' : (target && owner.pos.distanceTo(target.pos) > 6000 ? 'mrm' : 'srm')) : new T.Group();
      if (W.makeMotorGlow) { m.glow = W.makeMotorGlow(0.08); m.glow.position.z = m.mesh.userData.length / 2 || 1.5; m.glow.visible = false; m.mesh.add(m.glow); }
      this.scene.add(m.mesh);
      this.missiles.push(m);
      return m;
    }
    dropBomb(owner, target, guided, from) {
      const b = { pos: from ? from.clone() : owner.pos.clone().add(new T.Vector3(0, -2, 0)), vel: owner.vel.clone().add(new T.Vector3(0, -2, 0)), target, guided, life: 120 };
      b.mesh = W.makeBomb ? W.makeBomb(guided) : new T.Group(); this.scene.add(b.mesh);
      this.bombs.push(b);
      return b;
    }
    // Predict unguided impact point (for CCIP / bomb sight)
    predictImpact(pos, vel) {
      const p = pos.clone(), v = vel.clone();
      for (let i = 0; i < 600; i++) {
        v.y -= G * 0.1; v.multiplyScalar(0.999);
        p.addScaledVector(v, 0.1);
        if (p.y <= this.world.groundHeight(p.x, p.z)) return p;
      }
      return null;
    }
    update(dt, targets, onHit) {
      // bullets
      const dummy = this.dummy;
      let n = 0;
      for (let i = this.bullets.length - 1; i >= 0; i--) {
        const b = this.bullets[i];
        const start = b.pos.clone();
        b.vel.y -= G * dt; b.pos.addScaledVector(b.vel, dt); b.life -= dt;
        let hit = false;
        for (const t of targets) {
          if (!t.alive || t === b.owner || t.self === b.owner) continue;
          // segment-sphere test
          const seg = b.pos.clone().sub(start), L = seg.length(); seg.divideScalar(L || 1);
          const toT = t.pos.clone().sub(start); const proj = clamp(toT.dot(seg), 0, L);
          const closest = start.clone().addScaledVector(seg, proj);
          if (closest.distanceTo(t.pos) < t.radius) { onHit(t, 'gun', b.owner, closest); hit = true; break; }
        }
        const gh = this.world.groundHeight(b.pos.x, b.pos.z);
        if (!hit && b.pos.y < gh) { if (Math.random() < 0.3) this.world.puff(b.pos.clone().setY(gh + 1), 0x8a7a60, 2, 0.8); hit = true; }
        if (hit || b.life <= 0) { this.bullets.splice(i, 1); continue; }
        if (n < 300) {
          dummy.position.copy(b.pos); dummy.lookAt(b.pos.clone().add(b.vel)); dummy.updateMatrix();
          this.bulletMesh.setMatrixAt(n++, dummy.matrix);
        }
      }
      this.bulletMesh.count = n; this.bulletMesh.instanceMatrix.needsUpdate = true;
      // missiles
      for (let i = this.missiles.length - 1; i >= 0; i--) {
        const m = this.missiles[i];
        m.life -= dt; m.age += dt;
        const burning = m.age > 0.35 && m.age < (m.burn || 6);
        if (m.age < 0.35) { m.vel.y -= 9.8 * dt; m.pos.addScaledVector(m.vel, dt); m.mesh.position.copy(m.pos); m.mesh.lookAt(m.pos.clone().sub(m.owner.fwd || m.vel)); continue; }
        if (m.glow) m.glow.visible = burning;
        // Missile flight: rocket thrust during the burn, then a coast on the speed it has. Drag grows
        // with air density and speed squared, and every turn costs extra (induced) drag. How hard it can
        // turn is limited by its structure and by the dynamic pressure on its fins, so a slow missile
        // at height cannot follow a hard-turning target.
        const MS = (W.MSL && W.MSL[m.kind]) || { thrust: 260, cd: 1.4e-4, vmin: 280 };
        const rho = Math.exp(-Math.max(0, m.pos.y) / 8500);
        let V = m.vel.length() || m.speed; const vh = m.vel.clone().divideScalar(V || 1);
        const ag = (m.agility || 4) / 4;
        const aMax = Math.min((m.kind === 'rad' ? 30 : 40) * 9.81 * ag, 1.1e-3 * rho * V * V * ag);
        let aLat = new T.Vector3();
        if (m.target && this.seek) this.seek(m, dt);
        const tg = m.target && (m.target.isDecoy || m.target.alive) ? m.target : null;
        if (tg) {
          // proportional navigation: turn at N times the rotation rate of the line of sight
          let tp = tg.pos;
          if (m.loft && !tg.isDecoy) { const dd = m.pos.distanceTo(tp); if (dd > 12000) tp = tp.clone().add(new T.Vector3(0, Math.min(9000, dd * 0.22), 0)); }
          const r = tp.clone().sub(m.pos), vr = (tg.vel || new T.Vector3()).clone().sub(m.vel);
          const om = new T.Vector3().crossVectors(r, vr).divideScalar(Math.max(1, r.lengthSq()));
          aLat.crossVectors(om, m.vel).multiplyScalar(4);
          aLat.y += 9.81; // hold up against gravity
          aLat.addScaledVector(vh, -aLat.dot(vh));
          if (aLat.length() > aMax) aLat.setLength(aMax);
          // proximity fuze: closest approach during this step (a missile closing at Mach 4 covers over
          // 20 m per frame, so checking only the end points would let it fly through the target)
          const p0 = m.pos.clone().sub(tg.pos), vrel = m.vel.clone().sub(tg.vel || new T.Vector3());
          const tmin = clamp(-p0.dot(vrel) / Math.max(1e-6, vrel.lengthSq()), 0, dt);
          const dist = p0.addScaledVector(vrel, tmin).length();
          if (tg.isDecoy) { if (dist < 25) { this.world.explosion(m.pos.clone(), 0.35); m.life = 0; } }
          else if (dist < 22) { onHit(tg, 'missile', m.owner, m.pos.clone().addScaledVector(m.vel, tmin)); m.life = 0; }
        }
        const thrust = burning ? MS.thrust : 0;
        const drag = MS.cd * rho * V * V + 300 * aLat.lengthSq() / (rho * V * V + 1);
        m.vel.addScaledVector(vh, (thrust - drag) * dt).addScaledVector(aLat, dt);
        m.vel.y -= 9.81 * dt;
        m.speed = m.vel.length();
        // out of energy: the fins no longer bite and the seeker gives up
        if (m.age > (m.burn || 6) && m.speed < MS.vmin && m.target) { m.target = null; m.lost = m.lost || 'energy'; }
        m.pos.addScaledVector(m.vel, dt);
        m.mesh.position.copy(m.pos); m.mesh.lookAt(m.pos.clone().sub(m.vel));
        if (burning && Math.random() < 0.9) this.world.puff(m.pos.clone().addScaledVector(m.vel, -dt * 0.5), 0xeeeeee, 1.3, 3.2);
        if (m.pos.y < this.world.groundHeight(m.pos.x, m.pos.z)) { this.world.explosion(m.pos, 0.4); m.life = 0; }
        if (m.life <= 0) { this.scene.remove(m.mesh); this.missiles.splice(i, 1); }
      }
      // bombs
      for (let i = this.bombs.length - 1; i >= 0; i--) {
        const b = this.bombs[i];
        b.vel.y -= G * dt; b.vel.multiplyScalar(1 - 0.01 * dt);
        if (b.guided && b.target && b.target.alive) {
          const tgt = b.target.pos.clone().sub(b.pos);
          const h = Math.max(0, b.pos.y - b.target.pos.y), vd = -b.vel.y;
          const tFall = Math.max(0.5, (-vd + Math.sqrt(vd * vd + 2 * G * h)) / G);
          const need = new T.Vector3(tgt.x / tFall - b.vel.x, 0, tgt.z / tFall - b.vel.z);
          const maxA = 18 * dt; if (need.length() > maxA) need.setLength(maxA);
          b.vel.add(need);
        }
        b.pos.addScaledVector(b.vel, dt);
        b.mesh.position.copy(b.pos); b.mesh.lookAt(b.pos.clone().sub(b.vel));
        const gh = this.world.groundHeight(b.pos.x, b.pos.z);
        if (b.pos.y <= gh + 0.5) {
          this.world.explosion(b.pos.clone().setY(gh + 2), 1.5);
          for (const t of targets) { if (t.alive && t.ground && t.pos.distanceTo(b.pos) < 35) onHit(t, 'bomb', null, b.pos.clone()); }
          if (this.onImpact) this.onImpact(b.pos.clone());
          this.lastImpact = b.pos.clone();
          this.scene.remove(b.mesh); this.bombs.splice(i, 1);
        }
      }
    }
    clear() {
      this.missiles.forEach(m => this.scene.remove(m.mesh)); this.bombs.forEach(b => this.scene.remove(b.mesh));
      this.bullets = []; this.missiles = []; this.bombs = [];
    }
  }
  W.Weapons = Weapons;
})();

// Enemy fighters on the same flight model as the player.
// An AIPlane given a "phys" Plane flies by stick, rudder and throttle like the player: it can stall,
// bleed energy in a hard turn and run out of speed. A small pilot model turns a desired direction
// into control inputs (roll the lift vector onto the target, then pull), keeps the jet off the ground
// and clear of the stall, and manages the throttle toward corner speed.
// Basic fighter manoeuvres (BFM) choose that direction: lead, pure or lag pursuit, the high yo-yo
// against an overshoot, a defensive break, one-circle or two-circle turning depending on which jet
// turns better, and an extension to rebuild energy.
'use strict';
(function () {
  const W = window.WOS;
  const T = THREE;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const D2R = Math.PI / 180;

  function enable(ai, f) {
    if (ai.phys || !W.Plane) return ai;
    const P = new W.Plane(ai.ac, ai.model);
    P.fm = 'arcade'; P.gear = false; P.flaps = 0; P.onGround = false; P.engRun = true;
    P.pos.copy(ai.pos);
    // start on the heading, pitch and speed the mission gave it
    P.setAttitude(ai.hdg || 0, ai.pitch || 0, ai.bank || 0);
    P.vel.copy(P.fwd).multiplyScalar(Math.max(ai.speed || 200, ai.ac.vs * 1.6));
    P.throttle = 0.8; P.spool = 0.8; P.massK = 1.05;
    ai.phys = P; ai.aim = null; ai.aimSpeed = 220; ai.ctl = { pitch: 0, roll: 0, yaw: 0 };
    const env = { wind: f.world.wind, surface: (x, z) => f.world.surfaceAt(x, z), fuelScale: 0 };
    ai._env = env;
    Object.defineProperty(ai, 'fwd', { get() { return this.phys.fwd; }, configurable: true });
    Object.defineProperty(ai, 'up', { get() { return this.phys.up; }, configurable: true });
    Object.defineProperty(ai, 'vel', { get() { return this.phys.vel.clone(); }, configurable: true });
    ai.flyToward = function (target, speed, dt) { this.aim = target.clone(); if (speed !== undefined) this.aimSpeed = speed; };
    ai.step = function (dt) {
      const P = this.phys;
      if (!this.alive) return;
      const inp = pilot(this, f, dt);
      this.ctl = inp;
      const n = dt > 0.03 ? 2 : 1;
      for (let i = 0; i < n; i++) P.step(dt / n, inp, this._env);
      if (P.crashed) {
        this.alive = false; this.health = 0; f.world.explosion(this.pos.clone(), 1.4);
        if (this.model) this.model.visible = false;
        if (f.ctx && f.ctx.say && this.hostile) f.ctx.say('Bandit went into the ground!', false, 'wing');
        if (f.ctx && f.ctx.onAICrash) f.ctx.onAICrash(this);
        return;
      }
      this.pos.copy(P.pos); this.attQ = P.quat; this.speed = P.V;
      this.hdg = P.heading(); this.pitch = P.pitchDeg(); this.bank = P.rollDeg();
      this.gLoad = P.gLoad; this.alpha = P.alpha;
      this.sync();
    };
    return ai;
  }

  // Pilot model: desired direction -> stick and throttle
  function pilot(ai, f, dt) {
    const P = ai.phys, pos = P.pos, ac = ai.ac;
    const inp = { pitch: 0, roll: 0, yaw: 0, fire: false, throttle: null, throttleDelta: 0 };
    let D = ai.aim ? ai.aim.clone().sub(pos) : P.fwd.clone().setY(0);
    if (D.lengthSq() < 1) D = P.fwd.clone();
    D.normalize();
    // terrain: look ahead along the flight path and pull up if it is coming at us
    const gh = f.world.groundHeight(pos.x, pos.z);
    const ahead = pos.clone().addScaledVector(P.vel, 6), gA = f.world.groundHeight(ahead.x, ahead.z);
    const floor = Math.max(gh, gA, 0) + 450;
    let recover = false;
    if (pos.y + Math.min(0, P.vel.y) * 5 < floor) { D.y = Math.max(D.y, 0.6); D.normalize(); recover = true; }
    const qi = P.quat.clone().invert();
    const dB = D.clone().applyQuaternion(qi); // body frame: -z nose, +y canopy, +x right wing
    const off = Math.acos(clamp(-dB.z, -1, 1));
    // roll: bring the target into the plane of the lift vector (canopy toward it)
    let rollErr = Math.atan2(dB.x, dB.y);
    if (off < 0.06) {
      // nearly on the nose: roll toward wings level (upright) instead of chasing tiny offsets
      const r = P.rollDeg() * D2R; rollErr = clamp(-r, -0.6, 0.6) * 0.5 + rollErr * 0.2;
    }
    if (recover) { const r = P.rollDeg() * D2R; rollErr = -r; }
    inp.roll = clamp(rollErr * 2.4, -1, 1);
    // pull once the lift vector is roughly on the target
    const align = Math.max(0, Math.cos(rollErr));
    let pull = clamp(off * 3.2, 0, 1) * align * align;
    if (off < 0.25 && Math.abs(rollErr) < 0.5) pull = clamp(Math.atan2(dB.y, -dB.z) * 4, -0.4, 1);
    // stall margin: ease off when slow or near the critical angle
    const vs = ac.vs * Math.sqrt(P.mK || 1);
    if (P.V < vs * 1.25 || P.stalled) pull = Math.min(pull, 0.25);
    if (Math.abs(P.alpha) > (P.alphaStall || 0.3) * 0.85) pull = Math.min(pull, 0.4);
    if (recover) pull = Math.max(pull, Math.abs(rollErr) < 0.6 ? 0.9 : 0.2);
    inp.pitch = pull;
    // throttle: hold the commanded speed; full power (and reheat) in a hard turn or when slow
    const want = ai.aimSpeed || 220;
    let thr = clamp(0.75 + (want - P.V) * 0.012, 0.25, 1);
    if (pull > 0.6 || P.V < vs * 1.5 || recover) thr = 1;
    P.throttle = thr;
    return inp;
  }

  // BFM: where to point, given an opponent
  function bfm(ai, tgt, f) {
    const P = ai.phys, ac = ai.ac;
    const r = tgt.pos.clone().sub(P.pos), d = r.length(), rh = r.clone().divideScalar(d || 1);
    const tv = tgt.vel || new T.Vector3(), tf = tv.lengthSq() > 1 ? tv.clone().normalize() : rh.clone();
    const ata = Math.acos(clamp(P.fwd.dot(rh), -1, 1));                 // my nose to the target
    const aspect = Math.acos(clamp(tf.dot(rh), -1, 1));                 // target's tail to me (0 = I am at its six)
    const closure = -tv.clone().sub(P.vel).dot(rh);
    const corner = Math.max(ac.vs * 1.9, 140);
    // energy state with hysteresis: extend to rebuild speed, then come back
    if (ai.mode !== 'extend' && P.V < corner * 0.62 && ata > 0.6 && d > 1500) ai.mode = 'extend';
    if (ai.mode === 'extend' && (P.V > corner * 1.05 || d < 1200)) ai.mode = null;
    if (ai.mode === 'extend') {
      const away = P.fwd.clone().setY(0).normalize(); away.y = -0.08;
      return { aim: P.pos.clone().addScaledVector(away, 4000), speed: corner * 1.3, mode: 'extend' };
    }
    // defensive: the opponent is behind me and close, nose on
    const theirAta = Math.acos(clamp((tgt.fwd || tf).dot(rh.clone().negate()), -1, 1));
    if (ata > 2.0 && d < 3500 && theirAta < 0.6) {
      // break turn into the attacker at corner speed
      return { aim: tgt.pos.clone(), speed: corner, mode: 'break' };
    }
    if (ata < 1.05) {
      // offensive
      if (d > 2500) return { aim: tgt.pos.clone().addScaledVector(tv, Math.min(4, d / 450)), speed: corner * 1.25, mode: 'lead' };
      if (closure > 70 && ata > 0.35 && d < 2500) {
        // high yo-yo: too fast and too much angle, climb out of the target's plane to avoid overshooting
        return { aim: tgt.pos.clone().add(new T.Vector3(0, d * 0.45, 0)).addScaledVector(tv, 0.8), speed: corner, mode: 'yoyo' };
      }
      if (d < 500 && ata > 0.4) return { aim: tgt.pos.clone().addScaledVector(tv, -1.6), speed: corner * 0.9, mode: 'lag' };
      // inside gun range: lead for the bullets' flight time
      return { aim: tgt.pos.clone().addScaledVector(tv, d / 1000), speed: Math.min(corner, tv.length() + 20), mode: 'guns' };
    }
    // neutral: turn to the side that wins. A jet that out-turns the opponent fights two-circle
    // (keeps speed and aims behind it); one that does not fights one-circle (slower, tighter radius)
    const myRate = ac.g * 9.81 / Math.max(P.V, 80);
    const theirAc = tgt.self && tgt.self.ac ? tgt.self.ac : (tgt.ac || ac);
    const theirRate = theirAc.g * 9.81 / Math.max(tv.length(), 80);
    if (myRate >= theirRate * 0.95) return { aim: tgt.pos.clone().addScaledVector(tv, -2), speed: corner, mode: 'two-circle' };
    return { aim: tgt.pos.clone(), speed: corner * 0.8, mode: 'one-circle' };
  }

  W.AIPhys = { enable, bfm };
})();

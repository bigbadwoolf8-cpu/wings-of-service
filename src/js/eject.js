// Ejection: press End twice (or hold Back + Start on a gamepad for a second). The canopy blows off,
// the rocket seat fires the pilot clear, the seat falls away and the parachute opens. The abandoned
// aircraft flies on without a pilot until it crashes. A seat fired toward the ground (inverted and
// low) may not leave time for the parachute.
'use strict';
(function () {
  const W = window.WOS;
  const T = THREE;
  const G = 9.81;
  const rnd = (a, b) => a + Math.random() * (b - a);

  function mat(c, o) { return new T.MeshStandardMaterial(Object.assign({ color: c, roughness: 0.8, metalness: 0.05 }, o || {})); }
  function seatModel() {
    const g = new T.Group();
    const grey = mat(0x575d63), olive = mat(0x7d845c), white = mat(0xe8e8e2, { roughness: 0.4 }), black = mat(0x1a1b1d);
    const seat = new T.Group(); g.add(seat);
    const back = new T.Mesh(new T.BoxGeometry(0.62, 1.05, 0.22), grey); back.position.set(0, 0.55, 0.28); seat.add(back);
    const pan = new T.Mesh(new T.BoxGeometry(0.62, 0.16, 0.62), grey); pan.position.set(0, 0.05, 0); seat.add(pan);
    const head = new T.Mesh(new T.BoxGeometry(0.46, 0.3, 0.3), black); head.position.set(0, 1.18, 0.3); seat.add(head);
    const pilot = new T.Group(); g.add(pilot);
    const torso = new T.Mesh(new T.BoxGeometry(0.46, 0.62, 0.3), olive); torso.position.set(0, 0.5, 0.05); pilot.add(torso);
    const helm = new T.Mesh(new T.SphereGeometry(0.15, 14, 10), white); helm.position.set(0, 0.98, 0.02); pilot.add(helm);
    const visor = new T.Mesh(new T.SphereGeometry(0.152, 14, 10, -1.1, 2.2, 1.0, 0.9), black); visor.position.copy(helm.position); visor.rotation.y = Math.PI; pilot.add(visor);
    [-1, 1].forEach(s => {
      const thigh = new T.Mesh(new T.BoxGeometry(0.16, 0.16, 0.48), olive); thigh.position.set(s * 0.12, 0.17, -0.22); pilot.add(thigh);
      const shin = new T.Mesh(new T.BoxGeometry(0.14, 0.5, 0.14), olive); shin.position.set(s * 0.12, -0.08, -0.46); pilot.add(shin);
      const arm = new T.Mesh(new T.BoxGeometry(0.11, 0.5, 0.11), olive); arm.position.set(s * 0.29, 0.52, 0.0); arm.rotation.x = 0.3; pilot.add(arm);
    });
    g.traverse(o => { if (o.isMesh) o.castShadow = true; });
    g.userData = { seat, pilot };
    return g;
  }
  function chuteModel() {
    const g = new T.Group();
    // a round canopy in orange and white gores
    const geo = new T.SphereGeometry(4.6, 24, 8, 0, Math.PI * 2, 0, Math.PI / 2.3);
    const col = [], pos = geo.attributes.position, c1 = new T.Color(0xf07020), c2 = new T.Color(0xf4f1ea);
    for (let i = 0; i < pos.count; i++) { const a = Math.atan2(pos.getZ(i), pos.getX(i)); const gore = Math.floor(((a + Math.PI) / (Math.PI * 2)) * 24); const c = gore % 2 ? c1 : c2; col.push(c.r, c.g, c.b); }
    geo.setAttribute('color', new T.Float32BufferAttribute(col, 3));
    const can = new T.Mesh(geo, new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, side: T.DoubleSide })); can.position.y = 7.2; can.scale.y = 0.75; g.add(can);
    const lm = new T.LineBasicMaterial({ color: 0x555555 }), pts = [];
    for (let i = 0; i < 16; i++) { const a = i / 16 * Math.PI * 2; pts.push(new T.Vector3(0, 1.2, 0), new T.Vector3(Math.cos(a) * 3.9, 7.2 + 0.9, Math.sin(a) * 3.9)); }
    g.add(new T.LineSegments(new T.BufferGeometry().setFromPoints(pts), lm));
    g.traverse(o => { if (o.isMesh) o.castShadow = true; });
    g.userData.can = can;
    return g;
  }

  const E = W.Eject = {
    armT: 0,
    // the eye point in the aircraft's frame (modelled cockpit, built-in cockpit, or a guess)
    eyeLocal(P) {
      const ud = P.model.userData;
      if (ud.eye) return ud.eye.clone();
      if (ud.genEyeCfg) return ud.genEyeCfg.clone();
      const L = ud.length || 15; return new T.Vector3(0, L * 0.05, -L * 0.28);
    },
    request(f) {
      if (!f || !f.running || f.ended || f.eject || f.replay || f.photo) return;
      if (f.plane.ac.crew === 0 || /MQ9|HERON|TDRONE|AVENGER|PROTECTOR/.test(f.plane.ac.id)) { f.hud.message('No pilot on board: this is a drone', W.HUDCOL.AMBER, 2); return; }
      const now = performance.now();
      if (now - this.armT < 2000) { this.armT = 0; this.go(f); return; }
      this.armT = now;
      f.hud.message('EJECT: press End again', W.HUDCOL.RED, 2);
      W.audio.blip(500, 0.06, 0.1);
    },
    go(f) {
      const P = f.plane, sc = f.world.scene;
      P.model.updateMatrixWorld(true);
      const eyeW = this.eyeLocal(P).applyMatrix4(P.model.matrixWorld);
      const up = P.up.clone(), fwd = P.fwd.clone();
      const e = f.eject = { t: 0, phase: 'rocket', pos: eyeW.clone().addScaledVector(up, -0.6), vel: P.vel.clone().addScaledVector(up, 16), up, cam: true, parts: [], done: false };
      // the canopy goes first
      const glass = [];
      P.model.traverse(o => { if (o.isMesh && o.visible && o.material && !Array.isArray(o.material) && (o.material.transparent || /glass|canop|wind/i.test((o.material.name || '') + (o.name || '')))) glass.push(o); });
      glass.forEach(o => {
        const w = new T.Mesh(o.geometry, o.material);
        o.getWorldPosition(w.position); o.getWorldQuaternion(w.quaternion); o.getWorldScale(w.scale);
        sc.add(w); o.visible = false;
        e.parts.push({ m: w, vel: P.vel.clone().addScaledVector(up, 22).addScaledVector(fwd, -8), spin: new T.Vector3(rnd(-3, 3), rnd(-2, 2), rnd(-3, 3)), life: 25 });
      });
      if (P.model.userData.genPit && W.setGenericCockpit) W.setGenericCockpit(P.model, P.ac, false);
      // the seat with the pilot in it, upright with the aircraft
      const s = e.seat = seatModel(); s.position.copy(e.pos); s.quaternion.copy(P.model.quaternion); sc.add(s);
      const fl = e.flame = new T.Sprite(new T.SpriteMaterial({ map: W.softSprite ? W.softSprite() : null, color: new T.Color(1, 0.62, 0.25).multiplyScalar(6 * (W.ATM && W.ATM.U.uInvExp ? W.ATM.U.uInvExp.value : 1)), blending: T.AdditiveBlending, transparent: true, depthWrite: false, toneMapped: false }));
      fl.scale.set(2.2, 2.2, 1); s.add(fl); fl.position.set(0, -0.5, 0.2);
      P.ejected = true; P.ejectT = 0;
      e.agl0 = P.pos.y - Math.max(0, f.world.groundHeight(P.pos.x, P.pos.z));
      // the state of the aircraft when the seat fired, for the debrief
      e.info = { agl: e.agl0, kt: P.vel.length() * 1.944, vs: P.vel.y, health: P.health, engineOut: !!P.engineOut, fuel: P.fuel, onGround: !!P.onGround, at: P.pos.clone() };
      f.hud.message('EJECT, EJECT, EJECT', W.HUDCOL.RED, 3);
      if (f.ctx && f.ctx.say) f.ctx.say((P.callsign || 'Pilot') + ' is ejecting! Chute spotted, marking the position.', true, 'awacs');
      W.audio.boom && W.audio.boom(); f.app.input.rumble && f.app.input.rumble(1, 500);
      if (f.camMode === 1) f.camMode = 0;
      f.ctx.extra = f.ctx.extra || {}; f.ctx.extra.ejected = true;
    },
    update(f, dt) {
      // gamepad: Back and Start held together for a second
      try {
        const pads = navigator.getGamepads ? navigator.getGamepads() : [];
        const pd = [...pads].find(p => p && p.connected);
        if (pd && pd.buttons[8] && pd.buttons[9] && pd.buttons[8].pressed && pd.buttons[9].pressed && f.running && !f.ended && !f.eject) { this.padT = (this.padT || 0) + dt; if (this.padT > 1) { this.padT = 0; this.go(f); } } else this.padT = 0;
      } catch (x) { /* no pads */ }
      const e = f.eject; if (!e) return;
      if (f.cut) { if (W.Rescue) W.Rescue.update(f, dt); }
      const sc = f.world.scene, w = f.world;
      e.t += dt;
      // canopy pieces tumble away
      e.parts.forEach(p => { if (!p.m.parent) return; p.life -= dt; p.vel.y -= G * dt; p.vel.multiplyScalar(1 - 0.08 * dt); p.m.position.addScaledVector(p.vel, dt); p.m.rotation.x += p.spin.x * dt; p.m.rotation.y += p.spin.y * dt; p.m.rotation.z += p.spin.z * dt; if (p.life <= 0 || p.m.position.y < w.groundHeight(p.m.position.x, p.m.position.z)) sc.remove(p.m); });
      const gh = Math.max(0, w.groundHeight(e.pos.x, e.pos.z)), sea = w.groundHeight(e.pos.x, e.pos.z) <= 0.5;
      const wind = f.env && f.env.wind ? f.env.wind : new T.Vector3();
      if (e.phase === 'rocket' || e.phase === 'seat') {
        // the rocket burns for a quarter of a second (about 15 g up the seat rails)
        if (e.t < 0.25) { e.vel.addScaledVector(e.up, 150 * dt); if (w.puff) w.puff(e.pos.clone(), 0xcfcfcf, 2.5, 2.5); }
        else { if (e.flame.parent) e.seat.remove(e.flame); e.phase = 'seat'; }
        e.vel.y -= G * dt;
        const v = e.vel.clone().sub(wind), sp = v.length(); e.vel.addScaledVector(v, -0.0035 * sp * dt);
        e.pos.addScaledVector(e.vel, dt);
        e.seat.position.copy(e.pos); e.seat.rotateX(-0.6 * dt);
        // the seat falls away and the parachute opens
        if (e.t > 1.6 && e.pos.y - gh > 2 && e.pos.y - gh < 4500) {
          e.phase = 'chute'; e.open = 0;
          const seatOnly = e.seat.userData.seat; e.seat.remove(seatOnly);
          seatOnly.position.copy(e.pos); seatOnly.quaternion.copy(e.seat.quaternion); sc.add(seatOnly);
          e.parts.push({ m: seatOnly, vel: e.vel.clone(), spin: new T.Vector3(rnd(-2, 2), rnd(-1, 1), rnd(-2, 2)), life: 30 });
          e.seat.quaternion.identity();
          e.chute = chuteModel(); e.chute.scale.setScalar(0.1); e.seat.add(e.chute);
          W.audio.blip(300, 0.05, 0.1);
        }
      } else if (e.phase === 'chute') {
        e.open = Math.min(1, e.open + dt / 1.4);
        e.chute.scale.set(0.2 + 0.8 * e.open, 0.25 + 0.75 * e.open, 0.2 + 0.8 * e.open);
        // drag grows as the canopy fills: the descent settles at about 6 m/s, drifting with the wind
        const k = 0.003 + 0.25 * e.open;
        const v = e.vel.clone().sub(wind);
        e.vel.y -= G * dt; e.vel.addScaledVector(v, -Math.min(1, k * v.length() * dt));
        e.pos.addScaledVector(e.vel, dt);
        e.seat.position.copy(e.pos);
        e.seat.rotation.set(Math.sin(e.t * 1.3) * 0.08, e.t * 0.1, Math.cos(e.t * 1.1) * 0.08);
        // a long ride down under a good canopy: the sortie ends after half a minute of it
        e.chuteT = (e.chuteT || 0) + dt;
        if (e.chuteT > 30 && !e.done) {
          e.done = true; e.sea = w.groundHeight(e.pos.x, e.pos.z) <= 0.5;
          f.hud.message('Good canopy. Rescue is tracking your beacon.', W.HUDCOL.CYAN, 4);
          if (!f.ended) f.ctx.fail('Ejected: the aircraft was lost', true);
        }
      }
      // the ground
      if (e.phase !== 'down' && e.pos.y <= gh + 0.9) {
        const sink = -e.vel.y;
        e.phase = 'down'; e.pos.y = gh + 0.9; e.seat.position.copy(e.pos); e.vel.set(0, 0, 0);
        e.fatal = !e.chute || (e.open < 0.5 && sink > 25);
        e.hurt = !e.fatal && sink > 9;
        e.sea = sea;
        e.landT = e.t;
        if (e.chute) { e.chute.userData.can.rotation.z = 1.2; e.chute.position.x = 4; e.chute.position.y = -5.5; }
        const msg = e.fatal ? 'The seat hit the ground before the parachute opened.' : sea ? 'In the water. Rescue helicopter is on the way.' : e.hurt ? 'Hard landing under the parachute: the pilot is hurt.' : 'Pilot down safely. Rescue is on the way.';
        f.hud.message(msg, e.fatal ? W.HUDCOL.RED : W.HUDCOL.CYAN, 5);
        if (f.ctx && f.ctx.say && !e.fatal) f.ctx.say(msg, false, 'awacs');
      }
      if (e.phase === 'down' && !e.done && e.t - e.landT > 4) {
        e.done = true;
        if (!f.ended) f.ctx.fail(e.fatal ? 'Ejected too late: the pilot did not survive' : 'Ejected: the aircraft was lost', true);
      }
    },
    camera(f, dt) {
      if (f.cut && W.Rescue) return W.Rescue.camera(f, dt);
      const e = f.eject; if (!e || !e.cam) return false;
      const cam = f.camera;
      const tgt = e.pos.clone().add(new T.Vector3(0, e.phase === 'chute' ? 3 : 0.5, 0));
      // behind the pilot along the line of flight, so the seat stays in view while it slows down
      const hv = new T.Vector3(e.vel.x, 0, e.vel.z); if (hv.lengthSq() < 1) hv.set(0, 0, -1); hv.normalize();
      const side = new T.Vector3(-hv.z, 0, hv.x);
      // under the canopy the camera sits on the sunny side, so the pilot and the canopy are lit
      const sd = W.ATM && W.ATM.U && W.ATM.U.uRealSunDir ? W.ATM.U.uRealSunDir.value : null, sh = sd ? new T.Vector3(sd.x, 0, sd.z) : null;
      const lit = sh && sh.lengthSq() > 0.01 ? sh.normalize() : hv.clone().negate();
      const back = e.phase === 'chute' || e.phase === 'down' ? lit.clone().multiplyScalar(9).addScaledVector(new T.Vector3(-lit.z, 0, lit.x), 4).add(new T.Vector3(0, 0.5, 0)) : hv.clone().multiplyScalar(-7).addScaledVector(side, 2.5).add(new T.Vector3(0, 1.5, 0));
      const want = tgt.clone().add(back);
      const g = f.world.groundHeight(want.x, want.z) + 1.5; if (want.y < g) want.y = g;
      if (!e.camPos) e.camPos = want.clone();
      // the camera keeps up with the seat: it stays close and only smooths the swing to the new side
      e.camPos.add(e.vel.clone().multiplyScalar(dt));
      e.camPos.lerp(want, Math.min(1, dt * 3));
      if (e.camPos.distanceTo(want) > 30) e.camPos.copy(want);
      cam.position.copy(e.camPos); cam.up.set(0, 1, 0); cam.lookAt(tgt);
      return true;
    },
    clear(f) { const e = f.eject; if (!e) return; const sc = f.world.scene; e.parts.forEach(p => sc.remove(p.m)); if (e.seat) sc.remove(e.seat); f.eject = null; }
  };

  // keyboard: End twice
  window.addEventListener('keydown', e => { if (e.code === 'End' && !e.repeat) { const f = W.app && W.app.flight; if (f && f.running && !f.ended) { E.request(f); e.preventDefault(); } } }, true);

  // an abandoned aircraft: controls go slack (a slow roll and the nose dropping), the throttle stays
  {
    const st = W.Plane.prototype.step;
    W.Plane.prototype.step = function (dt, inp, env) {
      if (this.ejected) {
        this.ejectT = (this.ejectT || 0) + dt;
        inp = Object.assign({}, inp, { pitch: -0.12, roll: 0.25, yaw: 0, fire: false });
        if (!this.onGround) this.brake = false;
      }
      return st.call(this, dt, inp, env);
    };
  }
  // the flight: camera on the pilot, end screen after the landing, cleaned up at the end
  {
    const tryHook = () => {
      const C = W.Flight; if (!C) { setTimeout(tryHook, 200); return; }
      const uc = C.prototype.updateCamera;
      C.prototype.updateCamera = function (dt) { if (this.eject && W.Eject.camera(this, dt)) return; return uc.call(this, dt); };
      const ha = C.prototype.handleActions;
      C.prototype.handleActions = function (inp, dt) {
        // V switches the camera between the pilot and the aircraft after an ejection
        if (this.eject && this.app.input.action('camera')) { this.app.input.actions.delete('camera'); this.eject.cam = !this.eject.cam; return; }
        return ha.call(this, inp, dt);
      };
      const se = C.prototype.showEnd;
      C.prototype.showEnd = function () {
        const e = this.eject;
        if (e && !e.done && e.t < 45 && this.running) { setTimeout(() => { if (this.running) this.showEnd(); }, 500); return; }
        // a pilot who survived is picked up and debriefed before the results
        if (e && !e.fatal && !e.cutDone && this.running && W.Rescue && !this.replay) {
          if (!e.cutStarted) { e.cutStarted = true; const a = arguments; W.Rescue.play(this, () => { e.cutDone = true; if (this.running) this.showEnd.apply(this, a); }); }
          return;
        }
        // the result was written when the sortie ended, which can be before the pilot reached the ground
        if (this.eject && this.result) { this.result.ejected = true; this.result.crashed = true; this.result.pilotFatal = !!this.eject.fatal; this.result.pilotHurt = !!this.eject.hurt; }
        return se.apply(this, arguments);
      };
      const cr = C.prototype.computeResult;
      C.prototype.computeResult = function (p, why) {
        const r = cr.call(this, p, why);
        if (this.eject) { r.ejected = true; r.crashed = true; r.pilotFatal = !!this.eject.fatal; r.pilotHurt = !!this.eject.hurt; }
        return r;
      };
      const sp = C.prototype.stop;
      C.prototype.stop = function (r) { if (this.cut && W.Rescue) W.Rescue.finish(this, true); if (this.eject) W.Eject.clear(this); if (this.plane) this.plane.ejected = false; return sp.call(this, r); };
    };
    tryHook();
  }
})();

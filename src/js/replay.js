// Replays and photo mode. Every sortie is recorded (player, other aircraft, missiles, explosions) at
// 20 frames a second; after the flight it can be watched again from chase, free, cinematic or tower
// cameras at any speed. Photo mode (F9) freezes the moment, frees the camera and hides the HUD;
// F10 (or Enter) saves a screenshot to Pictures\Wings of Service.
'use strict';
(function () {
  const W = window.WOS;
  const T = THREE;
  const DT = 0.05;

  // ---------------- recording ----------------
  function rec(f) { return f.rec || (f.rec = { frames: [], ev: [], t: 0, acc: 0, mid: 1 }); }
  function snap(o) { const p = o.pos || o.position, q = o.quat || o.quaternion; return [p.x, p.y, p.z, q.x, q.y, q.z, q.w]; }
  W.Replay = {
    record(f, dt) {
      if (f.replay) return;
      const R = rec(f); R.t = f.missionTime; R.acc += dt; if (R.acc < DT) return; R.acc = 0;
      const P = f.plane, m = P.model;
      const fr = { t: f.missionTime, p: snap({ pos: m.position, quat: m.quaternion }).concat([P.gear ? 1 : 0, P.sweep || 0, P.crashed ? 1 : 0, m.visible ? 1 : 0]), a: [], m: [] };
      f.ais.forEach((a, i) => { if (!a.model) return; a._rid = a._rid || i + 1; fr.a.push([a._rid].concat(snap({ pos: a.model.position, quat: a.model.quaternion }), [a.alive && a.model.visible ? 1 : 0])); });
      (f.weapons.missiles || []).forEach(ms => { if (!ms._rid) ms._rid = R.mid++; if (ms.mesh) fr.m.push([ms._rid, ms.pos.x, ms.pos.y, ms.pos.z].concat(ms.mesh.quaternion.toArray())); });
      R.frames.push(fr);
      if (R.frames.length > 40000) R.frames.splice(0, 4000); // about half an hour is kept
    },
    hookWorld(f) {
      const w = f.world, ex = w.explosion;
      w.explosion = function (pos, size) { if (!f.replay) rec(f).ev.push({ t: f.missionTime, k: 'x', p: pos.clone(), s: size }); return ex.apply(this, arguments); };
    },
    has(f) { return f.rec && f.rec.frames.length > 40; },

    // ---------------- playback ----------------
    start(f) {
      const R = f.rec; if (!R || R.frames.length < 2) return false;
      const ui = document.getElementById('replaybar');
      f.replay = { t: R.frames[0].t, speed: 1, paused: false, cam: 'chase', camT: 0, shot: null, ei: 0, mis: new Map(), orbit: { yaw: 0.6, pitch: 0.15, dist: 0 }, free: null };
      f.paused = false; f.hudHidden = true;
      if (ui) ui.classList.remove('hidden');
      f.plane.model.visible = true;
      this.keys(f, true);
      this.seek(f, R.frames[0].t);
      if (W.Achv) W.Achv.unlock('replay');
      return true;
    },
    stop(f) {
      const r = f.replay; if (!r) return;
      r.mis.forEach(m => f.world.scene.remove(m));
      f.replay = null; f.hudHidden = false; this.keys(f, false);
      const ui = document.getElementById('replaybar'); if (ui) ui.classList.add('hidden');
    },
    seek(f, t) {
      const r = f.replay, R = f.rec; r.t = Math.max(R.frames[0].t, Math.min(R.frames[R.frames.length - 1].t, t));
      r.ei = R.ev.findIndex(e => e.t >= r.t); if (r.ei < 0) r.ei = R.ev.length;
    },
    // interpolated state at time t
    at(R, t) {
      const F = R.frames; let lo = 0, hi = F.length - 1;
      while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (F[mid].t <= t) lo = mid; else hi = mid; }
      const a = F[lo], b = F[hi], k = b.t > a.t ? Math.max(0, Math.min(1, (t - a.t) / (b.t - a.t))) : 0;
      return { a, b, k };
    },
    apply(o, A, B, k, base) {
      o.position.set(A[base] + (B[base] - A[base]) * k, A[base + 1] + (B[base + 1] - A[base + 1]) * k, A[base + 2] + (B[base + 2] - A[base + 2]) * k);
      const qa = new T.Quaternion(A[base + 3], A[base + 4], A[base + 5], A[base + 6]), qb = new T.Quaternion(B[base + 3], B[base + 4], B[base + 5], B[base + 6]);
      o.quaternion.copy(qa.slerp(qb, k));
    },
    frame(f, dt) {
      const r = f.replay, R = f.rec, I = f.app.input;
      this.input(f, dt);
      if (!r.paused) r.t += dt * r.speed;
      const end = R.frames[R.frames.length - 1].t;
      if (r.t >= end) { r.t = end; r.paused = true; }
      const { a, b, k } = this.at(R, r.t);
      // player
      const m = f.plane.model; this.apply(m, a.p, b.p, k, 0); m.visible = !!a.p[10];
      if (W.applySweep && m.userData.sweepCfg) W.applySweep(m, a.p[8]);
      if (m.userData.gear && m.userData.gear.snap) m.userData.gear.snap(!!a.p[7]);
      // other aircraft
      const ids = new Map(); a.a.forEach(x => ids.set(x[0], x)); const idsB = new Map(); b.a.forEach(x => idsB.set(x[0], x));
      f.ais.forEach(ai => { const A = ids.get(ai._rid); if (!A || !ai.model) { if (ai.model) ai.model.visible = false; return; } this.apply(ai.model, A, idsB.get(ai._rid) || A, k, 1); ai.model.visible = !!A[8]; });
      // missiles: fresh meshes driven by the recording
      const live = new Set();
      a.m.forEach(x => { live.add(x[0]); let mm = r.mis.get(x[0]); if (!mm) { mm = W.makeAAM ? W.makeAAM('srm') : new T.Mesh(new T.CylinderGeometry(0.1, 0.1, 3), new T.MeshStandardMaterial({ color: 0xdddddd })); f.world.scene.add(mm); r.mis.set(x[0], mm); }
        const B = b.m.find(y => y[0] === x[0]) || x; mm.position.set(x[1] + (B[1] - x[1]) * k, x[2] + (B[2] - x[2]) * k, x[3] + (B[3] - x[3]) * k); mm.quaternion.fromArray(x.slice(4, 8)); mm.visible = true;
        if (!r.paused && Math.random() < 0.6) f.world.puff(mm.position.clone(), 0xdedede, 1.2, 1.6); });
      r.mis.forEach((mm, id) => { if (!live.has(id)) mm.visible = false; });
      // explosions as they happened
      if (!r.paused) while (r.ei < R.ev.length && R.ev[r.ei].t <= r.t) { const e = R.ev[r.ei++]; if (e.k === 'x') { const ex = f.world.explosion; f.replayFx = true; ex.call(f.world, e.p.clone(), e.s); f.replayFx = false; } }
      this.camera(f, dt);
      if (W.Perf) W.Perf.update(f, dt);
      f.world.update(r.paused ? 0 : dt * r.speed, f.camera.position, f.plane);
      if (W.FX) W.FX.update(f, r.paused ? 0 : dt * r.speed);
      f.draw(); f.hud.draw(f, dt);
      this.bar(f);
    },
    camera(f, dt) {
      const r = f.replay, cam = f.camera, P = f.plane, m = P.model, L = m.userData.length || 15;
      const fwd = new T.Vector3(0, 0, -1).applyQuaternion(m.quaternion), up = new T.Vector3(0, 1, 0).applyQuaternion(m.quaternion);
      if (r.cam === 'chase') {
        cam.position.copy(m.position).addScaledVector(fwd, -L * 2.4).addScaledVector(up, L * 0.45);
        cam.up.copy(up); cam.lookAt(m.position.clone().addScaledVector(fwd, L * 2));
      } else if (r.cam === 'free') {
        const o = r.orbit, d = o.dist || L * 3;
        cam.position.set(m.position.x + Math.sin(o.yaw) * Math.cos(o.pitch) * d, m.position.y + Math.sin(o.pitch) * d, m.position.z + Math.cos(o.yaw) * Math.cos(o.pitch) * d);
        cam.up.set(0, 1, 0); cam.lookAt(m.position);
      } else if (r.cam === 'tower') {
        if (!r.tower) { const R = W.RUNWAY || { x: 0, z: 0, elev: 0 }; r.tower = new T.Vector3(R.x + 260, (R.elev || 0) + 30, R.z - 120); }
        if (m.position.distanceTo(r.tower) > 12000) r.tower = m.position.clone().addScaledVector(fwd, 1500).add(new T.Vector3(300, 0, 0)).setY(Math.max(W.terrainHeight(m.position.x, m.position.z) + 20, m.position.y - 150));
        cam.position.copy(r.tower); cam.up.set(0, 1, 0); cam.lookAt(m.position);
        const d = cam.position.distanceTo(m.position); cam.fov = Math.max(4, Math.min(60, 2 * Math.atan(L * 2.5 / d) * 180 / Math.PI)); cam.updateProjectionMatrix();
        return;
      } else { // cinematic: a new shot every few seconds - flyby, low pass, tracking from the side, nose-on
        r.camT -= dt * (r.paused ? 0 : 1);
        if (!r.shot || r.camT <= 0) {
          const kinds = ['flyby', 'side', 'nose', 'high'], kd = kinds[Math.floor(Math.random() * kinds.length)];
          const vel = new T.Vector3(); { const R = f.rec, s = this.at(R, r.t + 0.5), A = s.a.p, B = this.at(R, r.t).a.p; vel.set(A[0] - B[0], A[1] - B[1], A[2] - B[2]).multiplyScalar(2); }
          const side = new T.Vector3(0, 1, 0).cross(fwd).normalize();
          let pos;
          if (kd === 'flyby') pos = m.position.clone().addScaledVector(vel, 3).addScaledVector(side, L * (Math.random() < 0.5 ? -2 : 2)).add(new T.Vector3(0, -L * 0.3, 0));
          else if (kd === 'nose') pos = m.position.clone().addScaledVector(fwd, L * 1.6).add(new T.Vector3(0, L * 0.15, 0));
          else if (kd === 'high') pos = m.position.clone().add(new T.Vector3(L * 3, L * 4, L * 3));
          else pos = m.position.clone().addScaledVector(side, L * 3);
          const g = W.terrainHeight(pos.x, pos.z); if (pos.y < g + 5) pos.y = g + 5;
          r.shot = { kd, pos, off: pos.clone().sub(m.position) }; r.camT = 4 + Math.random() * 3;
        }
        if (r.shot.kd === 'flyby') cam.position.copy(r.shot.pos); else cam.position.copy(m.position).add(r.shot.off.clone().applyQuaternion(new T.Quaternion()));
        if (r.shot.kd === 'nose') cam.position.copy(m.position).addScaledVector(fwd, L * 1.6).addScaledVector(up, L * 0.15);
        cam.up.set(0, 1, 0); cam.lookAt(m.position);
      }
      if (cam.fov !== (f.settings.fov || 65)) { cam.fov = f.settings.fov || 65; cam.updateProjectionMatrix(); }
    },
    bar(f) {
      const el = document.getElementById('replaybar'); if (!el) return;
      const r = f.replay, R = f.rec, t0 = R.frames[0].t, t1 = R.frames[R.frames.length - 1].t, tt = r.t - t0;
      const fmt = s => Math.floor(s / 60) + ':' + String(Math.floor(s % 60)).padStart(2, '0');
      el.innerHTML = '<b>REPLAY</b> ' + fmt(tt) + ' / ' + fmt(t1 - t0) + ' &nbsp; ' + (r.paused ? 'PAUSED' : r.speed + '×') + ' &nbsp; camera: ' + r.cam.toUpperCase() +
        '<span class="muted"> &nbsp; Space pause · ←/→ 10 s · −/+ speed · 1 chase 2 free 3 cinematic 4 tower · drag to orbit · F9 photo · Esc exit</span>' +
        '<div class="track"><div class="fill" style="width:' + (100 * tt / Math.max(1, t1 - t0)).toFixed(1) + '%"></div></div>';
    },
    // keys and mouse while a replay or photo mode is open
    keys(f, on) {
      if (on && !this._kd) {
        this._k = new Set();
        this._kd = e => { const fl = W.app.flight; if (!fl || (!fl.replay && !fl.photo)) return; this._k.add(e.code); this.key(fl, e); e.stopImmediatePropagation(); e.preventDefault(); };
        this._ku = e => { if (this._k) this._k.delete(e.code); };
        this._md = e => { this._drag = [e.clientX, e.clientY]; };
        this._mm = e => { const fl = W.app.flight; if (!this._drag || !fl) return; const dx = e.clientX - this._drag[0], dy = e.clientY - this._drag[1]; this._drag = [e.clientX, e.clientY];
          if (fl.replay) { fl.replay.cam = fl.replay.cam === 'chase' ? 'free' : fl.replay.cam; fl.replay.orbit.yaw -= dx * 0.006; fl.replay.orbit.pitch = Math.max(-1.3, Math.min(1.4, fl.replay.orbit.pitch + dy * 0.005)); }
          else if (fl.photo) { const p = fl.photo; p.yaw -= dx * 0.004; p.pitch = Math.max(-1.5, Math.min(1.5, p.pitch - dy * 0.004)); } };
        this._mu = () => { this._drag = null; };
        this._wh = e => { const fl = W.app.flight; if (!fl) return; if (fl.replay) { const o = fl.replay.orbit; o.dist = Math.max(4, (o.dist || (fl.plane.model.userData.length || 15) * 3) * (e.deltaY > 0 ? 1.12 : 0.89)); } else if (fl.photo) { fl.photo.fov = Math.max(5, Math.min(100, fl.photo.fov * (e.deltaY > 0 ? 1.08 : 0.93))); } };
        window.addEventListener('keydown', this._kd, true); window.addEventListener('keyup', this._ku, true);
        window.addEventListener('mousedown', this._md); window.addEventListener('mousemove', this._mm); window.addEventListener('mouseup', this._mu); window.addEventListener('wheel', this._wh);
      } else if (!on && this._kd && !(W.app.flight && (W.app.flight.replay || W.app.flight.photo))) {
        window.removeEventListener('keydown', this._kd, true); window.removeEventListener('keyup', this._ku, true);
        window.removeEventListener('mousedown', this._md); window.removeEventListener('mousemove', this._mm); window.removeEventListener('mouseup', this._mu); window.removeEventListener('wheel', this._wh);
        this._kd = null;
      }
    },
    key(f, e) {
      const c = e.code;
      if (c === 'F9') { if (f.photo) this.photoOff(f); else this.photoOn(f); return; }
      if ((c === 'F10' || c === 'Enter') && f.photo) { this.shoot(f); return; }
      if (f.photo) { if (c === 'Escape') this.photoOff(f); return; }
      const r = f.replay; if (!r) return;
      if (c === 'Space') r.paused = !r.paused;
      else if (c === 'ArrowRight') this.seek(f, r.t + 10); else if (c === 'ArrowLeft') this.seek(f, r.t - 10);
      else if (c === 'Minus' || c === 'NumpadSubtract') r.speed = Math.max(0.125, r.speed / 2); else if (c === 'Equal' || c === 'NumpadAdd') r.speed = Math.min(8, r.speed * 2);
      else if (c === 'Digit1') r.cam = 'chase'; else if (c === 'Digit2') r.cam = 'free'; else if (c === 'Digit3') { r.cam = 'cinematic'; r.shot = null; } else if (c === 'Digit4') { r.cam = 'tower'; r.tower = null; }
      else if (c === 'Escape') { this.stop(f); if (f.ended) f.showEnd(); }
    },
    input(f, dt) { },
    install() {
      window.addEventListener('keydown', e => {
        const fl = W.app && W.app.flight; if (!fl || !fl.running || fl.replay || fl.photo) return;
        if (e.code === 'F9') { this.photoOn(fl); e.preventDefault(); e.stopImmediatePropagation(); }
      }, true);
    },

    // ---------------- photo mode ----------------
    photoOn(f) {
      const cam = f.camera, e = new T.Euler().setFromQuaternion(cam.quaternion, 'YXZ');
      f.photo = { pos: cam.position.clone(), yaw: e.y, pitch: e.x, fov: cam.fov, wasPaused: f.paused, wasRe: f.replay ? f.replay.paused : null };
      f.paused = true; if (f.replay) f.replay.paused = true;
      f.hudHidden = true; this.keys(f, true); if (f.app.input.release) f.app.input.release();
      const el = document.getElementById('photobar'); if (el) { el.classList.remove('hidden'); el.innerHTML = '<b>PHOTO MODE</b><span class="muted"> &nbsp; drag to look · W A S D Q E move (Shift fast) · wheel zoom · F10 or Enter save picture · F9 or Esc back</span>'; }
    },
    photoOff(f) {
      const p = f.photo; if (!p) return;
      f.photo = null; f.paused = p.wasPaused; if (f.replay && p.wasRe !== null) f.replay.paused = p.wasRe;
      f.hudHidden = !!f.replay; f.camera.fov = f.settings.fov || 65; f.camera.updateProjectionMatrix(); this.keys(f, false);
      const el = document.getElementById('photobar'); if (el) el.classList.add('hidden');
      if (!f.replay && f.snapCamera) f.snapCamera();
    },
    photoFrame(f, dt) {
      const p = f.photo, cam = f.camera, K = this._k || new Set(), sp = (K.has('ShiftLeft') ? 120 : 18) * dt;
      const q = new T.Quaternion().setFromEuler(new T.Euler(p.pitch, p.yaw, 0, 'YXZ'));
      const fw = new T.Vector3(0, 0, -1).applyQuaternion(q), rt = new T.Vector3(1, 0, 0).applyQuaternion(q);
      if (K.has('KeyW')) p.pos.addScaledVector(fw, sp); if (K.has('KeyS')) p.pos.addScaledVector(fw, -sp);
      if (K.has('KeyD')) p.pos.addScaledVector(rt, sp); if (K.has('KeyA')) p.pos.addScaledVector(rt, -sp);
      if (K.has('KeyE')) p.pos.y += sp; if (K.has('KeyQ')) p.pos.y -= sp;
      const g = W.terrainHeight(p.pos.x, p.pos.z); if (p.pos.y < g + 1) p.pos.y = g + 1;
      cam.position.copy(p.pos); cam.quaternion.copy(q); cam.fov = p.fov; cam.updateProjectionMatrix(); cam.updateMatrixWorld();
      f.world.update(0, cam.position, f.plane);
      f.draw(); f.hud.draw(f, dt);
    },
    shoot(f) {
      const c = f.renderer.domElement; f.draw();
      const url = c.toDataURL('image/png');
      if (W.Achv) W.Achv.unlock('photographer');
      if (window.wosAPI && window.wosAPI.screenshot) window.wosAPI.screenshot(url).then(p => f.hud.message('Saved ' + p, W.HUDCOL.CYAN, 3)).catch(() => { });
      else { const a = document.createElement('a'); a.href = url; a.download = 'wings-of-service.png'; a.click(); }
      const fl = document.getElementById('photobar'); if (fl) { fl.style.background = 'rgba(255,255,255,0.6)'; setTimeout(() => { fl.style.background = ''; }, 120); }
    }
  };
  W.Replay.install();
})();

// Visible damage: scorch marks and holes painted onto the airframe where hits land, smoke, fuel and
// hydraulic trails from damaged systems, panels torn off by big hits, and wrecks that burn on the ground.
'use strict';
(function () {
  const W = window.WOS;
  const T = THREE;
  const rnd = (a, b) => a + Math.random() * (b - a);

  // ---- marks on the paint (through the livery shader's hit slots) ----
  function addMark(model, worldPt, r) {
    const lv = model && model.userData.livery; if (!lv) return;
    const U = lv.uniforms, L = model.userData.length || 15;
    const lp = model.worldToLocal(worldPt.clone());
    // a proximity burst lands somewhere on the airframe facing it, not in the air beside it
    if (lp.length() > L * 0.45) lp.setLength(rnd(0.1, 0.35) * L);
    const k = (lv.hitN = ((lv.hitN || 0) + 1)) % U.uLvHit.value.length;
    U.uLvHit.value[k].set(lp.x, lp.y, lp.z, r);
  }

  // ---- panels torn off: a small part of the model leaves and tumbles away ----
  const loose = [];
  function shed(world, model, vel, n) {
    if (!model) return;
    model.updateMatrixWorld(true);
    const L = model.userData.length || 15, cand = [];
    model.traverse(o => {
      if (!o.isMesh || !o.visible || !o.geometry || o.userData.noShed) return;
      if (!o.geometry.boundingSphere) o.geometry.computeBoundingSphere();
      const s = o.geometry.boundingSphere.radius * o.getWorldScale(new T.Vector3()).x;
      if (s > L * 0.02 && s < L * 0.16 && !/glass|canop|pilot|seat|cockpit/i.test(o.name + ' ' + (o.material && o.material.name))) cand.push(o);
    });
    for (let i = 0; i < (n || 1) && cand.length; i++) {
      const o = cand.splice(Math.floor(Math.random() * cand.length), 1)[0];
      const wp = o.getWorldPosition(new T.Vector3()), wq = o.getWorldQuaternion(new T.Quaternion()), ws = o.getWorldScale(new T.Vector3());
      const m = new T.Mesh(o.geometry, o.material); m.position.copy(wp); m.quaternion.copy(wq); m.scale.copy(ws); world.scene.add(m);
      o.visible = false;
      loose.push({ m, world, v: vel.clone().multiplyScalar(0.92).add(new T.Vector3(rnd(-8, 8), rnd(2, 10), rnd(-8, 8))), w: new T.Vector3(rnd(-9, 9), rnd(-9, 9), rnd(-9, 9)), t: 0 });
    }
  }

  // ---- burning wrecks ----
  const wrecks = [];
  function wreck(world, pos, size) {
    const g = Math.max(0, W.terrainHeight(pos.x, pos.z));
    if (pos.y - g > 40) return; // only where it lies on the ground (or the sea)
    const p = new T.Vector3(pos.x, g + 0.5, pos.z);
    // scorched ground
    if (g > 0.5) {
      const tex = scorchTex();
      const m = new T.Mesh(new T.CircleGeometry(1, 24), new T.MeshStandardMaterial({ map: tex, transparent: true, depthWrite: false, roughness: 1, color: 0xffffff, polygonOffset: true, polygonOffsetFactor: -4 }));
      m.rotation.x = -Math.PI / 2; m.position.set(p.x, g + 0.3, p.z); m.scale.setScalar(14 * size); m.renderOrder = 2; world.scene.add(m);
      wrecks.push({ world, p, size, t: 0, life: rnd(120, 200), scar: m, emit: 0, water: false });
    } else wrecks.push({ world, p, size, t: 0, life: 40, scar: null, emit: 0, water: true });
    if (wrecks.length > 10) end(wrecks.shift());
  }
  function end(w) { if (w.scar) { w.world.scene.remove(w.scar); w.scar.geometry.dispose(); w.scar.material.dispose(); } }
  let _scorch = null;
  function scorchTex() {
    if (_scorch) return _scorch;
    const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d');
    for (let i = 0; i < 40; i++) { const r = rnd(10, 40), px = 64 + rnd(-30, 30), py = 64 + rnd(-30, 30); const g = x.createRadialGradient(px, py, 0, px, py, r); g.addColorStop(0, 'rgba(14,11,9,0.5)'); g.addColorStop(1, 'rgba(14,11,9,0)'); x.fillStyle = g; x.fillRect(0, 0, 128, 128); }
    _scorch = new T.CanvasTexture(c); _scorch.colorSpace = T.SRGBColorSpace; return _scorch;
  }
  // a wreck for an aircraft killed in the air: it lands where it falls
  function fallingWreck(world, pos, vel, size) {
    const h = pos.y - Math.max(0, W.terrainHeight(pos.x, pos.z));
    const tFall = Math.sqrt(Math.max(0, 2 * h / 9.81)) + 0.5;
    const land = pos.clone().addScaledVector(vel.clone().setY(0), Math.min(tFall, 12) * 0.5);
    land.y = Math.max(0, W.terrainHeight(land.x, land.z));
    pending.push({ world, at: land, wait: Math.min(tFall, 20), size });
  }
  const pending = [];

  function updateAll(world, dt) {
    const P = world.gpuParts;
    for (let i = pending.length - 1; i >= 0; i--) { const q = pending[i]; if (q.world !== world) continue; q.wait -= dt; if (q.wait <= 0) { pending.splice(i, 1); world.explosion(q.at.clone(), q.size * 0.8); wreck(world, q.at, q.size); } }
    for (let i = loose.length - 1; i >= 0; i--) {
      const d = loose[i]; if (d.world !== world) continue; d.t += dt;
      d.v.y -= 9.81 * dt; d.v.multiplyScalar(1 - 0.25 * dt); d.m.position.addScaledVector(d.v, dt);
      d.m.rotation.x += d.w.x * dt; d.m.rotation.y += d.w.y * dt;
      const g = Math.max(0, W.terrainHeight(d.m.position.x, d.m.position.z));
      if (d.m.position.y < g + 0.3 || d.t > 25) { world.scene.remove(d.m); loose.splice(i, 1); }
    }
    if (!P) return;
    for (let i = wrecks.length - 1; i >= 0; i--) {
      const w = wrecks[i]; if (w.world !== world) continue; w.t += dt;
      if (w.t > w.life) { end(w); wrecks.splice(i, 1); continue; }
      const k = 1 - w.t / w.life; w.emit -= dt;
      if (w.emit <= 0) {
        w.emit = 0.09;
        const s = w.size;
        if (!w.water || w.t < 8) {
          for (let j = 0; j < 2; j++) P.emit(1, w.p.clone().add(new T.Vector3(rnd(-3, 3) * s, rnd(0, 1.5), rnd(-3, 3) * s)), new T.Vector3(rnd(-1, 1), rnd(3, 7), rnd(-1, 1)), 3 * s, 7 * s * (0.5 + k), rnd(0.6, 1.2), 0xffffff, 0.35 * (0.3 + k));
        }
        P.emit(0, w.p.clone().add(new T.Vector3(rnd(-2, 2) * s, rnd(2, 5), rnd(-2, 2) * s)), new T.Vector3(rnd(-1.5, 1.5), rnd(5, 9), rnd(-1.5, 1.5)), 6 * s, 30 * s, rnd(7, 12), w.water ? 0x9a9a98 : (Math.random() < 0.5 ? 0x24201c : 0x36312b), 0.55 * (0.35 + 0.65 * k));
      }
    }
  }

  // ---- trails from damaged systems ----
  function trails(f, dt) {
    const P = f.plane; if (!P || P.crashed) return;
    const S = P.sys, L = P.model.userData.length || 15;
    f._trT = (f._trT || 0) - dt; if (f._trT > 0) return; f._trT = 0.06;
    const span = (P.model.userData.span || 10) * 0.25;
    if (S && S.leak > 0 && P.fuel > 0.01) { // fuel streaming from a wing
      const p = P.pos.clone().addScaledVector(P.right, span).addScaledVector(P.fwd, -L * 0.15);
      f.world.puff(p, 0xe8ecef, 1.1, 1.4);
    }
    if (S && S.hydLeak > 0 && S.hyd > 0) f.world.puff(P.pos.clone().addScaledVector(P.up, -1).addScaledVector(P.fwd, -L * 0.1), 0xd8dde2, 0.6, 0.8);
  }
  function aiTrails(f, dt) {
    (f.ais || []).forEach(a => {
      if (!a.alive || a.health === undefined || a.health >= 70 || !a.model) return;
      a._trT = (a._trT || 0) - dt; if (a._trT > 0) return; a._trT = a.health < 35 ? 0.07 : 0.16;
      const L = a.model.userData.length || 15, fw = new T.Vector3(0, 0, -1).applyQuaternion(a.model.quaternion);
      const p = a.model.position.clone().addScaledVector(fw, -L * 0.45);
      f.world.puff(p, a.health < 35 ? 0x262321 : 0x5a5a5a, a.health < 35 ? 3 : 2, 2.4);
    });
  }

  W.DamageFX = {
    addMark, shed, wreck, fallingWreck,
    // a hit: mark the paint, sometimes tear off a panel
    hit(f, t, kind, at) {
      const model = t.isPlayer ? f.plane.model : (t.model || t.mesh); if (!model || !at) return;
      const big = kind === 'missile' || kind === 'flak';
      addMark(model, at, big ? rnd(0.9, 1.6) : rnd(0.25, 0.5));
      if (big && Math.random() < 0.7) shed(f.world, model, t.isPlayer ? f.plane.vel : (t.vel || new T.Vector3()), 1 + (Math.random() < 0.4 ? 1 : 0));
    },
    kill(f, t) {
      if (t.ground) { wreck(f.world, t.pos, 0.7); return; }
      fallingWreck(f.world, t.pos.clone(), t.vel || new T.Vector3(), 1);
    },
    update(f, dt) { trails(f, dt); aiTrails(f, dt); updateAll(f.world, dt); },
    clear(world) {
      for (let i = wrecks.length - 1; i >= 0; i--) if (wrecks[i].world === world) { end(wrecks[i]); wrecks.splice(i, 1); }
      for (let i = loose.length - 1; i >= 0; i--) if (loose[i].world === world) loose.splice(i, 1);
      for (let i = pending.length - 1; i >= 0; i--) if (pending[i].world === world) pending.splice(i, 1);
    }
  };
})();

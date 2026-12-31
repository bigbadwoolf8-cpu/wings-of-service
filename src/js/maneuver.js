// Speed brake panels and thrust-vectoring nozzle animation.
// The flight model (flight.js) does the physics; this file only moves parts of the 3D model:
// a modelled speed brake (the F-15's dorsal panel) or, on other combat jets, a dorsal panel built
// to fit the spine; and the exhaust plumes of thrust-vectoring jets follow the nozzle deflection.
'use strict';
(function () {
  const W = window.WOS;
  const T = THREE;
  const AX = new T.Vector3(1, 0, 0), q = new T.Quaternion(), v = new T.Vector3();

  // a hinged dorsal panel: pivot at the front edge, opens rear edge up
  function addPanel(grp, ac) {
    if (!/fighter|strike|trainer|interceptor/.test(ac.role || '') || ac.prop) return;
    grp.updateMatrixWorld(true);
    const L = grp.userData.length || 15;
    const z = L * 0.15, len = L * 0.085, wid = L * 0.06;
    const rc = new T.Raycaster(new T.Vector3(0, 50, z), new T.Vector3(0, -1, 0), 0, 100);
    const hit = rc.intersectObject(grp, true).find(h => h.object.isMesh && h.object.visible && !(h.object.material && h.object.material.transparent) && h.point.y < (grp.userData.height || 99));
    if (!hit) return;
    const mat = Array.isArray(hit.object.material) ? hit.object.material[0] : hit.object.material;
    const piv = new T.Group(); piv.position.set(0, hit.point.y + 0.02, z - len / 2);
    const plate = new T.Mesh(new T.BoxGeometry(wid, Math.max(0.03, L * 0.002), len), mat);
    plate.position.set(0, 0, len / 2); plate.castShadow = true; piv.add(plate);
    // the actuator strut under the panel
    const strut = new T.Mesh(new T.CylinderGeometry(0.03, 0.03, len * 0.5, 6), new T.MeshStandardMaterial({ color: 0x9aa0a6, metalness: 0.7, roughness: 0.4 }));
    strut.position.set(0, -len * 0.12, len * 0.42); strut.rotation.x = 0.9; piv.add(strut);
    piv.visible = false; grp.add(piv);
    grp.userData.sbPanels = [{ piv, open: 0.95 }];
  }
  {
    const orig = W.buildAircraft;
    W.buildAircraft = function (ac, ins) {
      const g = orig(ac, ins);
      try { if (!g.userData.sbParts || !g.userData.sbParts.length) addPanel(g, ac); } catch (e) { console.warn('speed brake panel', e); }
      return g;
    };
  }

  // control surface deflection (radians) from stick, rudder and flap lever. Hinge axes point right
  // (+x) for wing and tail surfaces, so a positive angle is trailing edge down; fins hinge upward, so
  // positive is trailing edge to the right.
  function deflect(list, c, flaps, dt) {
    const k = Math.min(1, dt * 12);
    list.forEach(s => {
      let a = 0;
      if (s.t === 'ail') a = -s.side * c.roll * 0.3;
      else if (s.t === 'flp') a = flaps * 0.52;
      else if (s.t === 'evn') a = Math.max(-1, Math.min(1, -c.pitch * 0.65 - s.side * c.roll * 0.55)) * 0.35;
      else if (s.t === 'stab') a = -c.pitch * 0.26 - s.side * c.roll * 0.06;
      else if (s.t === 'elv') a = -c.pitch * 0.42;
      else if (s.t === 'rud') a = c.yaw * 0.38;
      s.cur = (s.cur || 0) + (a - (s.cur || 0)) * k;
      s.obj.quaternion.setFromAxisAngle(s.ax, s.cur);
    });
  }

  W.Maneuver = {
    update(f, dt) {
      const P = f.plane; if (!P || !P.model) return;
      if (P.model.userData.surfaces) deflect(P.model.userData.surfaces, P.crashed ? { pitch: 0, roll: 0, yaw: 0 } : (P.ctl || { pitch: 0, roll: 0, yaw: 0 }), P.flaps || 0, dt);
      f.ais.forEach(a => { if (a.alive && a.model && a.model.userData.surfaces && a.model.visible !== false) deflect(a.model.userData.surfaces, a.ctl || { pitch: 0, roll: 0, yaw: 0 }, a.ctl ? 0 : 0, dt); });
      const ud = P.model.userData, s = P.speedBrake || 0;
      // modelled speed brakes turn back open about their hinge
      (ud.sbParts || []).forEach(b => {
        q.setFromAxisAngle(AX, -b.angle * s);
        v.copy(b.pos0).sub(b.hinge).applyQuaternion(q).add(b.hinge);
        b.obj.position.copy(v); b.obj.quaternion.copy(q).multiply(b.quat0);
      });
      (ud.sbPanels || []).forEach(p => { p.piv.visible = s > 0.01; p.piv.rotation.x = -p.open * s; });
      // vectored nozzles: the plume follows the nozzle (nose-up command deflects the jet upward)
      if (P.tvc && ud.flames) {
        const d = P.tvcDefl || { x: 0, y: 0 };
        ud.flames.forEach(fl => {
          fl.rotation.x += (-d.x - fl.rotation.x) * Math.min(1, dt * 8);
          fl.rotation.y += (d.y - fl.rotation.y) * Math.min(1, dt * 8);
        });
      }
    }
  };
})();

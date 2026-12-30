// Performance: aircraft far from the camera are drawn as a single low-detail shape instead of the full
// model (dozens of draw calls each), and the full models come back as they get close. The detailed
// meshes are moved to a layer the cameras do not render, so nothing else about the aircraft changes.
'use strict';
(function () {
  const W = window.WOS;
  const T = THREE;
  const FAR_LAYER = 5;
  let geo = null, mat = null;
  function impostor(m) {
    if (!geo) {
      const fus = new T.BoxGeometry(0.16, 0.14, 1), wing = new T.BoxGeometry(1, 0.02, 0.28), fin = new T.BoxGeometry(0.02, 0.22, 0.18);
      wing.translate(0, 0, 0.05); fin.translate(0, 0.14, 0.38);
      geo = mergeAll([fus, wing, fin]);
      mat = new T.MeshLambertMaterial({ color: 0x6b7178 });
    }
    const L = m.userData.length || 15, S = m.userData.span || L * 0.7;
    const im = new T.Mesh(geo, mat);
    im.scale.set(S, L * 0.9, L); im.visible = false; im.castShadow = false; im.userData.impostor = true; im.matrixAutoUpdate = true;
    m.add(im);
    return im;
  }
  function mergeAll(list) {
    const pos = [], nrm = [], idx = []; let off = 0;
    list.forEach(g => { const n = g.toNonIndexed ? g : g; const p = n.attributes.position, q = n.attributes.normal, ix = n.index; for (let i = 0; i < p.count; i++) { pos.push(p.getX(i), p.getY(i), p.getZ(i)); nrm.push(q.getX(i), q.getY(i), q.getZ(i)); } if (ix) for (let i = 0; i < ix.count; i++) idx.push(ix.getX(i) + off); off += p.count; });
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(nrm, 3)); g.setIndex(idx); return g;
  }
  function setFar(m, far) {
    const ud = m.userData; if (!!ud.lodFar === far) return;
    ud.lodFar = far;
    if (!ud.lodImp) ud.lodImp = impostor(m);
    m.traverse(o => { if (o === ud.lodImp || !(o.isMesh || o.isPoints || o.isLine || o.isSprite)) return; if (far) { o.layers.set(FAR_LAYER); } else o.layers.set(0); });
    ud.lodImp.visible = far;
  }
  W.Perf = {
    t: 0,
    update(f, dt) {
      this.t -= dt; if (this.t > 0) return; this.t = 0.25;
      const S = f.settings || {}, cam = f.camera.position;
      const R = S.laptop ? 5000 : S.quality === 'low' ? 7000 : S.quality === 'high' ? 14000 : 10000;
      const check = m => { if (!m || !m.userData) return; const d = m.position.distanceTo(cam); const far = m.userData.lodFar ? d > R * 0.9 : d > R; setFar(m, far); };
      (f.ais || []).forEach(a => { if (a.model && !a.isHelo) check(a.model); });
      if (f.world && f.world.parked) f.world.parked.forEach(check);
    },
    // a replay or a reset puts every model back to full detail
    restore(f) { (f.ais || []).forEach(a => a.model && setFar(a.model, false)); if (f.world && f.world.parked) f.world.parked.forEach(m => setFar(m, false)); }
  };
  // a sortie started while aircraft are still loading in the background waits for them
  {
    const tryWrap = () => {
      const C = W.Flight; if (!C) { setTimeout(tryWrap, 200); return; }
      if (C.prototype._waitWrap) return; C.prototype._waitWrap = true;
      const st = C.prototype.start;
      C.prototype.start = function (opts) {
        if (W.modelsDone !== false) return st.call(this, opts);
        let el = document.getElementById('modelwait');
        if (!el) { el = document.createElement('div'); el.id = 'modelwait'; el.style.cssText = 'position:fixed;inset:0;z-index:60;display:flex;align-items:center;justify-content:center;background:rgba(8,14,22,0.85);color:#f3f7f8;font:16px "Barlow Semi Condensed",Arial'; document.body.appendChild(el); }
        const tick = () => {
          if (W.modelsDone !== false) { el.remove(); st.call(this, opts); return; }
          const p = W.modelsProgress; el.textContent = 'Finishing loading aircraft' + (p ? ' (' + p[0] + ' of ' + p[1] + ')' : '') + '…';
          setTimeout(tick, 250);
        };
        tick();
      };
    };
    tryWrap();
  }
})();

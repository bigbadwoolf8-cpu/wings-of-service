// Cities from the four user-supplied city models, placed on the levelled sites terrain.js picked
// (W.CITY_SITES). Each kind is loaded once and shared by every city that uses it.
'use strict';
(function () {
  const W = window.WOS, T = THREE;
  // file, turn the model over (it was exported upside down), credit key
  const KINDS = [
    { file: 'city_future.glb', flip: true, lift: true },
    { file: 'city_imaginary.glb' },
    { file: 'city_futuristic.glb' },
    { file: 'city_voxel.glb' },
  ];
  const L = W.CityLib = { ready: false, tpl: [] };

  L.load = async function () {
    if (L.ready || !window.wosAPI || !window.wosAPI.model || !T.GLTFLoader) return;
    const loader = new T.GLTFLoader();
    for (const K of KINDS) {
      try {
        const u8 = await window.wosAPI.model(K.file); if (!u8) { L.tpl.push(null); continue; }
        const buf = u8.buffer.slice(u8.byteOffset, u8.byteOffset + u8.byteLength);
        const g = await new Promise((res, rej) => loader.parse(buf, '', res, rej));
        // unit (scaled per city) > mid (to a footprint of 1) > wrap (centred, on y = 0) > the model
        const inner = g.scene;
        if (K.flip) inner.rotation.x = Math.PI;
        const wrap = new T.Group(); wrap.add(inner); wrap.updateMatrixWorld(true);
        const bb = new T.Box3().setFromObject(wrap), s = bb.getSize(new T.Vector3());
        wrap.position.set(-(bb.min.x + bb.max.x) / 2, -bb.min.y, -(bb.min.z + bb.max.z) / 2);
        const k = 1 / Math.max(s.x, s.z);
        const mid = new T.Group(); mid.scale.setScalar(k); mid.add(wrap);
        const unit = new T.Group(); unit.add(mid);
        unit.traverse(o => {
          if (!o.isMesh) return;
          o.castShadow = false; o.receiveShadow = true;
          [].concat(o.material).forEach(m => {
            if (m.map) m.map.anisotropy = 4; if ('metalness' in m) { m.metalness = 0; m.roughness = Math.max(m.roughness, 0.75); }
            // the untextured layout is drawn almost black and dark grey: roads to asphalt, blocks to concrete
            if (K.lift && m.color) { const l = Math.max(m.color.r, m.color.g, m.color.b); if (l < 0.05) m.color.setRGB(0.07, 0.07, 0.075); else if (l < 0.4) m.color.setRGB(0.42, 0.43, 0.45); else m.color.setRGB(0.62, 0.63, 0.6); }
          });
        });
        L.tpl.push({ root: unit, height: s.y * k });
        const ex = (g.asset && g.asset.extras) || {};
        if (W.MODEL_CREDITS && ex.source && !W.MODEL_CREDITS.some(c => c.source === ex.source)) W.MODEL_CREDITS.push({ key: K.file, title: ex.title || K.file, author: ex.author || '', license: ex.license || '', source: ex.source });
      } catch (e) { console.warn('city ' + K.file, e); L.tpl.push(null); }
    }
    L.ready = L.tpl.some(Boolean);
  };

  // all the cities of a flight; shown within a few tens of kilometres
  class Cities {
    constructor(scene, quality) {
      this.scene = scene; this.list = [];
      this.range = quality === 'high' ? 40000 : quality === 'low' ? (W.app && W.app.settings && W.app.settings.laptop ? 12000 : 20000) : 30000;
      if (!L.ready) return;
      (W.CITY_SITES || []).forEach(c => {
        const t = L.tpl[c.kind] || L.tpl.find(Boolean); if (!t) return;
        const m = t.root.clone(true);
        m.scale.setScalar(c.size); m.rotation.y = c.rot; m.position.set(c.x, c.elev - 0.6, c.z);
        m.visible = false; scene.add(m);
        this.list.push({ m, c });
      });
    }
    update(cam) {
      for (const q of this.list) q.m.visible = Math.hypot(cam.x - q.c.x, cam.z - q.c.z) < this.range + q.c.size;
    }
    dispose() { this.list.forEach(q => this.scene.remove(q.m)); this.list = []; }
  }
  W.Cities = Cities;
})();

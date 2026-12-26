// Night lights: every town within 70 km shows as a cluster of street and window lights laid out on
// its street grid, with lamps along the roads and headlights on the cars. Only drawn at dusk and night.
'use strict';
(function () {
  const W = window.WOS, T = THREE;
  function rng(seed) { let s = seed >>> 0 || 1; return () => { s = Math.imul(s ^ (s >>> 15), 2246822519) >>> 0; s ^= s >>> 13; return (s >>> 0) / 4294967296; }; }
  const COLS = [[1.0, 0.62, 0.25], [1.0, 0.62, 0.25], [1.0, 0.85, 0.62], [1.0, 0.92, 0.8], [0.8, 0.9, 1.0]];

  class CityLights {
    constructor(scene, world) {
      this.scene = scene; this.world = world; this.center = null; this.t = 0;
      this.mat = new T.PointsMaterial({ size: 1.8, sizeAttenuation: false, vertexColors: true, transparent: true, opacity: 0, depthWrite: false });
      this.near = new T.PointsMaterial({ size: 2.4, sizeAttenuation: false, vertexColors: true, transparent: true, opacity: 0, depthWrite: false });
      this.points = new T.Points(new T.BufferGeometry(), this.mat); this.points.frustumCulled = false; this.points.renderOrder = 4;
      this.roadPts = new T.Points(new T.BufferGeometry(), this.near); this.roadPts.frustumCulled = false; this.roadPts.renderOrder = 4;
      scene.add(this.points); scene.add(this.roadPts);
      this.builtRoads = false;
    }
    build(cx, cz) {
      const pos = [], col = [];
      W.townsNear(cx, cz, 70000).forEach(t => {
        const r = rng(t.seed || 7), n = Math.max(25, Math.min(900, Math.round(t.r * t.r / 520)));
        const ang = r() * Math.PI, ca = Math.cos(ang), sa = Math.sin(ang), blk = 28 + r() * 16;
        for (let i = 0; i < n; i++) {
          // lights along the streets of a rotated grid, denser in the centre
          const rr = Math.pow(r(), 0.7) * t.r * 1.1, a = r() * Math.PI * 2;
          let u = Math.cos(a) * rr, v = Math.sin(a) * rr;
          const q = r(); if (q < 0.2) u = Math.round(u / blk) * blk; else if (q < 0.4) v = Math.round(v / blk) * blk;
          const x = t.x + u * ca - v * sa, z = t.z + u * sa + v * ca;
          const h = W.terrainHeight(x, z); if (h < 1) continue;
          pos.push(x, h + 5 + r() * 4, z);
          const c = COLS[Math.floor(r() * COLS.length)], k = 0.22 + r() * 0.55 * (1 - rr / (t.r * 1.2));
          col.push(c[0] * k, c[1] * k, c[2] * k);
        }
      });
      const g = this.points.geometry; g.dispose();
      const ng = new T.BufferGeometry(); ng.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); ng.setAttribute('color', new T.Float32BufferAttribute(col, 3));
      this.points.geometry = ng;
    }
    buildRoads() {
      // sodium lamps every 45 m along the roads near the base
      const pos = [], col = [];
      (this.world.roads || []).forEach(pts => {
        let acc = 0;
        for (let i = 1; i < pts.length; i++) {
          acc += pts[i].distanceTo(pts[i - 1]);
          if (acc > 45) { acc = 0; const a = pts[i - 1], b = pts[i], dx = b.x - a.x, dz = b.z - a.z, l = Math.hypot(dx, dz) || 1; pos.push(b.x - dz / l * 6, b.y + 8, b.z + dx / l * 6); col.push(0.9, 0.55, 0.22); }
        }
      });
      const ng = new T.BufferGeometry(); ng.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); ng.setAttribute('color', new T.Float32BufferAttribute(col, 3));
      this.roadPts.geometry.dispose(); this.roadPts.geometry = ng; this.builtRoads = true;
    }
    update(cam, dt) {
      const night = W.ATM.U.uNight.value;
      const k = Math.max(0, Math.min(1, (night - 0.15) / 0.5));
      this.mat.opacity = k; this.near.opacity = k;
      this.points.visible = this.roadPts.visible = k > 0.01;
      (this.world.cars || []).forEach(c => { const l = c.mesh.children[0]; if (l) l.visible = k > 0.2; });
      if (k <= 0.01) return;
      if (!this.builtRoads) this.buildRoads();
      this.t -= dt || 0;
      if (!this.center || (this.t <= 0 && Math.hypot(cam.x - this.center.x, cam.z - this.center.z) > 9000)) {
        this.center = { x: cam.x, z: cam.z }; this.t = 2; this.build(cam.x, cam.z);
      }
    }
    dispose() { this.scene.remove(this.points); this.scene.remove(this.roadPts); this.points.geometry.dispose(); this.roadPts.geometry.dispose(); this.mat.dispose(); this.near.dispose(); }
  }
  W.CityLights = CityLights;
})();

// World: terrain (clipmaps), atmosphere, clouds, trees, home airfield, carrier, effects.
'use strict';
(function () {
  const W = window.WOS;
  const T = THREE;
  const smooth = W.smooth;
  function hash(ix, iz) {
    let h = (ix * 374761393 + iz * 668265263) | 0;
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
  }
  W.hash2 = hash;

  // ---------- Towns (deterministic, from a 6 km grid) ----------
  const townCache = new Map();
  W.townAt = function (i, j) {
    const k = i + ',' + j;
    if (townCache.has(k)) return townCache.get(k);
    let t = null;
    if (hash(i * 31 + 7, j * 17 + 3) < 0.62) {
      let best = null;
      // try a few spots in the cell and keep the flattest low one
      for (let a = 0; a < 6; a++) {
        const x = (i + 0.2 + hash(i + a * 13, j * 5) * 0.6) * 6000, z = (j + 0.2 + hash(i * 3, j + a * 7) * 0.6) * 6000;
        const h = W.terrainHeight(x, z);
        if (h < 6 || h > 650) continue;
        let sl = 0; for (let q = 0; q < 8; q++) { const an = q * Math.PI / 4; sl = Math.max(sl, Math.abs(W.terrainHeight(x + Math.cos(an) * 250, z + Math.sin(an) * 250) - h)); }
        if (!best || sl < best.sl) best = { x, z, h, sl };
      }
      if (best && best.sl < 40) {
        const nearBase = (W.CITY_SITES || []).some(c => Math.hypot(best.x - c.x, best.z - c.z) < c.half + 2500) || Math.hypot(best.x, best.z) < 3800 || Math.hypot(best.x - W.RANGE.x, best.z - W.RANGE.z) < 3200 || (W.AIRFIELDS || []).some(a => Math.hypot(best.x - a.x, best.z - a.z) < 3800);
        if (!nearBase) t = { i, j, x: best.x, z: best.z, h: best.h, r: 220 + hash(i, j) * 420 * (1 - best.sl / 60), seed: (Math.imul(i, 73856093) ^ Math.imul(j, 19349663)) >>> 0 };
      }
    }
    townCache.set(k, t);
    return t;
  };
  W.townsNear = function (x, z, radius) {
    const out = [], c0 = Math.floor((x - radius) / 6000), c1 = Math.floor((x + radius) / 6000), r0 = Math.floor((z - radius) / 6000), r1 = Math.floor((z + radius) / 6000);
    for (let i = c0; i <= c1; i++) for (let j = r0; j <= r1; j++) { const t = W.townAt(i, j); if (t && Math.hypot(t.x - x, t.z - z) < radius) out.push(t); }
    return out;
  };
  W.inTown = function (x, z, pad) { return W.townsNear(x, z, 1500).some(t => Math.hypot(t.x - x, t.z - z) < t.r + (pad || 0)); };
  function onRunwayArea(x, z) { return x > -480 && x < 1460 && Math.abs(z) < 2450 || Math.hypot(x - W.RANGE.x, z - W.RANGE.z) < 1400; }

  // ---------- Tree billboards: two crossed quads with a painted canopy (broadleaf | conifer atlas) ----------
  let treeAssets = null;
  W.treeAssets = function () {
    if (treeAssets) return treeAssets;
    const c = document.createElement('canvas'); c.width = 512; c.height = 512; const g = c.getContext('2d');
    let s = 7; const r = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
    // broadleaf (left half)
    g.fillStyle = '#4a3423'; g.fillRect(122, 330, 12, 182);
    for (let i = 0; i < 70; i++) {
      const a = r() * Math.PI * 2, d = Math.sqrt(r()), x = 128 + Math.cos(a) * d * 100, y = 210 + Math.sin(a) * d * 150 * 0.8 - 10, rad = 26 + r() * 30;
      const sh = 0.55 + 0.45 * (1 - (y - 60) / 320) + (x - 128) / 600;
      const grd = g.createRadialGradient(x - rad * 0.3, y - rad * 0.4, rad * 0.1, x, y, rad);
      const k = Math.max(0.3, Math.min(1.2, sh));
      grd.addColorStop(0, `rgb(${Math.round(110 * k)},${Math.round(150 * k)},${Math.round(70 * k)})`); grd.addColorStop(1, `rgb(${Math.round(45 * k)},${Math.round(75 * k)},${Math.round(30 * k)})`);
      g.fillStyle = grd; g.beginPath(); g.arc(x, y, rad, 0, Math.PI * 2); g.fill();
    }
    // conifer (right half)
    g.fillStyle = '#3d2b1c'; g.fillRect(377, 420, 14, 92);
    for (let i = 0; i < 11; i++) {
      const y0 = 40 + i * 36, wdt = 20 + i * 10.5;
      const grd = g.createLinearGradient(384 - wdt, 0, 384 + wdt, 0);
      grd.addColorStop(0, '#1b3320'); grd.addColorStop(0.55, '#2f5534'); grd.addColorStop(1, '#16291a');
      g.fillStyle = grd; g.beginPath(); g.moveTo(384, y0); g.lineTo(384 + wdt + r() * 8, y0 + 70); g.lineTo(384 - wdt - r() * 8, y0 + 70); g.closePath(); g.fill();
    }
    const tex = new T.CanvasTexture(c); tex.colorSpace = T.SRGBColorSpace; tex.anisotropy = 4;
    const mkGeo = (u0, u1) => {
      const pos = [], uv = [], nor = [], idx = [];
      for (let q = 0; q < 2; q++) {
        const ang = q * Math.PI / 2, cx = Math.cos(ang) * 0.5, cz = Math.sin(ang) * 0.5, b = pos.length / 3;
        pos.push(-cx, 0, -cz, cx, 0, cz, cx, 1, cz, -cx, 1, -cz); uv.push(u0, 0, u1, 0, u1, 1, u0, 1);
        for (let k = 0; k < 4; k++) nor.push(0, 1, 0);
        idx.push(b, b + 1, b + 2, b, b + 2, b + 3, b, b + 2, b + 1, b, b + 3, b + 2); // both windings, normals kept upward
      }
      const geo = new T.BufferGeometry(); geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); geo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); geo.setAttribute('normal', new T.Float32BufferAttribute(nor, 3)); geo.setIndex(idx);
      return geo;
    };
    const mat = new T.MeshStandardMaterial({ map: tex, alphaTest: 0.5, side: T.FrontSide, roughness: 1, metalness: 0, color: 0xffffff });
    treeAssets = { leaf: mkGeo(0, 0.5), con: mkGeo(0.5, 1), mat };
    return treeAssets;
  };

  // ---------- Trees near the camera (instanced, chunked) ----------
  class Decor {
    constructor(scene, quality, renderer) {
      this.scene = scene; this.quality = quality; this.size = 1500;
      this.radius = quality === 'low' ? 1 : quality === 'high' ? 3 : 2;
      this.chunks = new Map();
      this.geo = { con: new T.ConeGeometry(1, 1, 6), leaf: new T.IcosahedronGeometry(1, 0), trunk: new T.CylinderGeometry(0.12, 0.18, 1, 4) };
      this.geo.con.translate(0, 0.5, 0); this.geo.leaf.translate(0, 0.5, 0); this.geo.trunk.translate(0, 0.5, 0);
      // lumpy canopy
      const p = this.geo.leaf.attributes.position; for (let i = 0; i < p.count; i++) { const k = 0.85 + 0.3 * hash(i * 7, 3); p.setXYZ(i, p.getX(i) * k, p.getY(i) * (0.9 + 0.2 * hash(i, 9)), p.getZ(i) * k); } this.geo.leaf.computeVertexNormals();
      this.treeMat = new T.MeshStandardMaterial({ color: 0xffffff, roughness: 0.95, metalness: 0 });
      // modelled trees: bake the far-card pictures once, then manage the near meshes
      this.near = null;
      if (renderer && W.TreeLib && W.TreeLib.ready) { W.TreeLib.bake(renderer); this.near = new W.Trees.Near(scene, quality); W._treeNear = this.near; }
      this.trunkMat = new T.MeshStandardMaterial({ color: 0x4a3522, roughness: 1, metalness: 0 });
    }
    build(cx, cz) {
      const S = this.size, grp = new T.Group(), ox = cx * S, oz = cz * S, dummy = new T.Object3D(), col = new T.Color();
      const con = [], leaf = [];
      const rng = k => hash(cx * 9173 + k * 31, cz * 7919 + k * 17);
      const tries = this.quality === 'high' ? 3000 : this.quality === 'low' ? 1000 : 2000;
      const towns = W.townsNear(ox, oz, S + 1500);
      for (let k = 0; k < tries; k++) {
        const x = ox + (rng(k) - 0.5) * S, z = oz + (rng(k + 5000) - 0.5) * S;
        const h = W.terrainHeight(x, z);
        if (h < 3 || h > 1750 || onRunwayArea(x, z) || W.flatMask(x, z) < 0.6) continue;
        const forest = W.forestAt(x, z);
        if (forest < 0.6 && !(rng(k + 9) < 0.06) && !(forest > 0.52 && rng(k + 11) < 0.35)) continue;
        if (towns.some(t => Math.hypot(t.x - x, t.z - z) < t.r + 30)) continue;
        if (W.terrainSlope(x, z) > 0.75) continue;
        (h > 700 || rng(k + 3) < 0.3 ? con : leaf).push([x, h, z, 8 + rng(k + 7) * 14, rng(k + 2)]);
      }
      if (this.near && W.Trees.ready()) {
        // species by place: conifers on high ground and in a share of every forest, bushes along the
        // forest edges, broadleaf trees elsewhere
        const L = W.TreeLib, list = [];
        con.forEach(t => { const p = L.pick('con', hash(t[0] * 0.13, t[2] * 0.17)); list.push([t[0], t[1], t[2], p.h0 + t[4] * (p.h1 - p.h0), t[4], p.cell]); });
        leaf.forEach(t => {
          const edge = W.forestAt(t[0], t[2]) < 0.62 && hash(t[0] * 0.7, t[2] * 0.3) < 0.35;
          const p = L.pick(edge ? 'bush' : 'leaf', hash(t[0] * 0.21, t[2] * 0.19));
          list.push([t[0], t[1], t[2], p.h0 + t[4] * (p.h1 - p.h0), t[4], p.cell]);
        });
        if (list.length) grp.add(W.Trees.plant(list, this.near));
        grp.children.forEach(m => { m.frustumCulled = false; m.receiveShadow = true; });
        this.scene.add(grp);
        return grp;
      }
      const TA = W.treeAssets();
      const mk = (list, geo) => {
        if (!list.length) return;
        const im = new T.InstancedMesh(geo, TA.mat, list.length);
        list.forEach((t, i) => {
          const ht = t[3] * (geo === TA.con ? 1.1 : 0.9), w = ht * (geo === TA.con ? 0.55 : 0.75);
          dummy.position.set(t[0], t[1] - 0.4, t[2]); dummy.scale.set(w, ht, w); dummy.rotation.set(0, t[4] * 6, 0); dummy.updateMatrix(); im.setMatrixAt(i, dummy.matrix);
          const v = 0.8 + t[4] * 0.4; col.setRGB(v, v * (0.95 + t[4] * 0.1), v * 0.9); im.setColorAt(i, col);
        });
        grp.add(im);
      };
      mk(con, TA.con);
      mk(leaf, TA.leaf);
      grp.children.forEach(m => { m.frustumCulled = false; m.receiveShadow = true; });
      this.scene.add(grp);
      return grp;
    }
    update(px, pz, force, py, dt) {
      if (this.near) {
        // near meshes only matter close to the ground
        const agl = py === undefined ? 0 : py - Math.max(0, W.terrainHeight(px, pz));
        if (agl < this.near.rMax * 1.5) this.near.update(new T.Vector3(px, 0, pz), dt || 0.016);
        else if (!this._nearOff) { this.near.meshes.forEach(ms => ms.forEach(im => { im.count = 0; })); this.near.last.set(1e9, 0, 0); }
        this._nearOff = agl >= this.near.rMax * 1.5;
      }
      const S = this.size, ccx = Math.round(px / S), ccz = Math.round(pz / S), want = new Set();
      let built = 0;
      for (let dz = -this.radius; dz <= this.radius; dz++) for (let dx = -this.radius; dx <= this.radius; dx++) {
        const k = (ccx + dx) + ',' + (ccz + dz); want.add(k);
        if (!this.chunks.has(k) && (force || built < 1)) { this.chunks.set(k, this.build(ccx + dx, ccz + dz)); built++; }
      }
      for (const [k, g] of this.chunks) if (!want.has(k)) { this.scene.remove(g); g.children.forEach(m => { if (m.userData.treeList && this.near) this.near.remove(m.userData.treeList); m.dispose && m.dispose(); }); this.chunks.delete(k); }
    }
    dispose() { for (const [, g] of this.chunks) { this.scene.remove(g); g.children.forEach(m => m.dispose && m.dispose()); } this.chunks.clear(); if (this.near) { this.near.dispose(); if (W._treeNear === this.near) W._treeNear = null; this.near = null; } }
  }

  // ---------- Clouds: lit, camera-facing puffs grouped into cumulus ----------
  const CLOUD_V = `
#include <common>
#include <logdepthbuf_pars_vertex>
${W.ATM.GLSL}
attribute vec4 iPuff; // xyz centre, w size
attribute vec2 iShade; // vertical position in cloud 0..1, seed
varying vec2 vUv; varying vec3 vT; varying vec3 vS; varying float vTop; varying float vSeed; varying vec3 vC;
void main() {
  vUv = position.xy + 0.5; vTop = iShade.x; vSeed = iShade.y;
  vec3 c = iPuff.xyz; vC = c;
  atmAP(cameraPosition, c, vT, vS);
  vec2 dd = c.xz - cameraPosition.xz; c.y -= dot(dd, dd) * uCurv;
  vec4 mv = viewMatrix * vec4(c, 1.0);
  mv.xy += position.xy * iPuff.w;
  gl_Position = projectionMatrix * mv;
  #include <logdepthbuf_vertex>
}`;
  const CLOUD_F = `
#include <common>
#include <logdepthbuf_pars_fragment>
${W.ATM.GLSL}
uniform sampler2D tNoise; uniform vec3 uSkyIrr; uniform vec3 uGroundIrr; uniform float uOpacity;
varying vec2 vUv; varying vec3 vT; varying vec3 vS; varying float vTop; varying float vSeed; varying vec3 vC;
void main() {
  #include <logdepthbuf_fragment>
  vec2 q = vUv * 2.0 - 1.0; float r = dot(q, q);
  if (r > 1.0) discard;
  float n = texture2D(tNoise, vUv * 0.35 + vSeed * 7.3).a * 0.6 + texture2D(tNoise, vUv * 1.1 + vSeed * 3.1).a * 0.4;
  float d = smoothstep(1.0, 0.25, r + (n - 0.5) * 0.9);
  if (d < 0.01) discard;
  vec3 V = normalize(cameraPosition - vC);
  float c = dot(-V, uSunDir);
  float phase = 0.55 + 0.9 * pow(max(c, 0.0), 6.0);
  float lit = mix(0.35, 1.0, vTop) * (0.75 + 0.25 * q.y);
  vec3 sunL = uSunE * atmSunT(vC.y, uSunDir.y);
  vec3 col = 0.9 / 3.14159 * (sunL * max(uSunDir.y + 0.15, 0.0) * lit * phase + mix(uGroundIrr, uSkyIrr, 0.4 + 0.6 * vTop) * 1.1);
  col = col * vT + vS;
  gl_FragColor = vec4(col, d * uOpacity);
}`;
  class Clouds {
    constructor(scene, cover) {
      this.scene = scene; this.cover = cover;
      const n = Math.round(10 + cover * 70), puffs = [];
      const rnd = (() => { let s = 12345; return () => { s = (s * 16807) % 2147483647; return s / 2147483647; }; })();
      for (let i = 0; i < n; i++) {
        const cx = (rnd() - 0.5) * 70000, cz = (rnd() - 0.5) * 70000, base = 1700 + rnd() * 1400 + cover * 400, w = 500 + rnd() * 1400, hgt = 300 + rnd() * 700 * (0.6 + cover);
        const k = Math.round((14 + rnd() * 22) * (0.75 + cover * 0.5));
        for (let j = 0; j < k; j++) {
          const a = rnd() * Math.PI * 2, rr = Math.sqrt(rnd()) * w, up = rnd();
          const y = base + up * hgt * (1 - rr / w * 0.6);
          puffs.push({ cl: i, x: cx + Math.cos(a) * rr, y, z: cz + Math.sin(a) * rr * 0.7, s: (280 + rnd() * 420) * (1.2 - up * 0.5) * (0.6 + w / 2000), top: up, seed: rnd() });
        }
      }
      this.puffs = puffs;
      const g = new T.InstancedBufferGeometry();
      g.setAttribute('position', new T.Float32BufferAttribute([-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0], 3));
      g.setIndex([0, 1, 2, 0, 2, 3]);
      this.aP = new T.InstancedBufferAttribute(new Float32Array(puffs.length * 4), 4); this.aS = new T.InstancedBufferAttribute(new Float32Array(puffs.length * 2), 2);
      this.aP.setUsage(T.DynamicDrawUsage); this.aS.setUsage(T.DynamicDrawUsage);
      g.setAttribute('iPuff', this.aP); g.setAttribute('iShade', this.aS); g.instanceCount = puffs.length;
      const tx = W.TERRAIN_DATA.ready ? null : null;
      this.mat = new T.ShaderMaterial({ uniforms: Object.assign({}, W.ATM.U, { tNoise: { value: W.terrainDetailTexture ? W.terrainDetailTexture() : null }, uOpacity: { value: 0.85 } }), vertexShader: CLOUD_V, fragmentShader: CLOUD_F, transparent: true, depthWrite: false });
      this.mesh = new T.Mesh(g, this.mat); this.mesh.frustumCulled = false; this.mesh.renderOrder = 5;
      scene.add(this.mesh);
      this.sortT = 0; this.wrap = 70000;
    }
    update(dt, cam) {
      this.sortT -= dt; if (this.sortT > 0) return; this.sortT = 0.25;
      const H = this.wrap / 2, P = this.puffs;
      // keep clouds around the camera (whole clouds move together)
      P.forEach(p => { if (p.x - cam.x > H) p.x -= this.wrap; else if (cam.x - p.x > H) p.x += this.wrap; if (p.z - cam.z > H) p.z -= this.wrap; else if (cam.z - p.z > H) p.z += this.wrap; p.d = (p.x - cam.x) ** 2 + (p.y - cam.y) ** 2 + (p.z - cam.z) ** 2; });
      const o = P.slice().sort((a, b) => b.d - a.d);
      const a = this.aP.array, s = this.aS.array;
      o.forEach((p, i) => { a[i * 4] = p.x; a[i * 4 + 1] = p.y; a[i * 4 + 2] = p.z; a[i * 4 + 3] = p.s; s[i * 2] = p.top; s[i * 2 + 1] = p.seed; });
      this.aP.needsUpdate = true; this.aS.needsUpdate = true;
    }
    // how deep in cloud a point is: 0 clear air .. 1 inside the core of a cloud
    densityAt(p) {
      let d = 0;
      const P = this.puffs;
      for (let i = 0; i < P.length; i++) {
        const q = P[i], s = q.s * 0.5;
        const dx = p.x - q.x; if (dx > s || dx < -s) continue;
        const dy = p.y - q.y; if (dy > s || dy < -s) continue;
        const dz = p.z - q.z; if (dz > s || dz < -s) continue;
        const r = Math.sqrt(dx * dx + dy * dy + dz * dz) / s;
        if (r < 1) { const v = (1 - r) * (1 - r) * (3 - 2 * (1 - r)) * 1.6; d = Math.max(d, Math.min(1, v * (0.75 + 0.25 * (1 - q.top)))); }
      }
      return d;
    }
    dispose() { this.scene.remove(this.mesh); this.mesh.geometry.dispose(); this.mat.dispose(); }
  }
  W.Clouds = Clouds;

  const pm = (c, o) => W.mat(c, Object.assign({ plain: true, roughness: 0.9, metalness: 0 }, o || {}));
  // ---------- Carrier object ----------
  class Carrier {
    constructor(scene, cfg, x, z) {
      this.cfg = cfg; this.pos = new T.Vector3(x, 0, z); this.speed = 14; this.dir = new T.Vector3(0, 0, -1);
      this.mesh = W.buildCarrier(cfg); scene.add(this.mesh);
      this.landing = W.carrierLanding(cfg);
      this.cats = cfg.type === 'catobar' ? W.carrierCats(cfg) : null;
      this.deckH = 18;
      this.wake = new T.Mesh(new T.PlaneGeometry(40, 600), new T.MeshStandardMaterial({ color: 0xe8f2f8, transparent: true, opacity: 0.35, depthWrite: false, roughness: 1 }));
      this.wake.rotation.x = -Math.PI / 2; scene.add(this.wake);
      this.update(0);
    }
    update(dt) {
      this.pos.addScaledVector(this.dir, this.speed * dt);
      this.mesh.position.copy(this.pos);
      this.wake.position.set(this.pos.x, 0.3, this.pos.z + this.cfg.length / 2 + 300);
    }
    vel() { return this.dir.clone().multiplyScalar(this.speed); }
    local(x, z) { return { x: x - this.pos.x, z: z - this.pos.z }; }
    world(lx, ly, lz) { return new T.Vector3(this.pos.x + lx, ly, this.pos.z + lz); }
    onDeck(x, z) {
      const l = this.local(x, z), c = this.cfg;
      if (Math.abs(l.z) > c.length / 2) return false;
      // a slightly narrower deck towards the bow
      const half = c.beam / 2 * (l.z < -c.length * 0.3 ? 0.75 : 1);
      return Math.abs(l.x) < half;
    }
    // Along-track and lateral position relative to the landing line (stern start)
    landingFrame(x, z) {
      if (!this.landing) return null;
      const l = this.local(x, z), L = this.landing;
      const rx = l.x - L.sx, rz = l.z - L.sz;
      const along = rx * L.dx + rz * L.dz;
      const lat = rx * (-L.dz) + rz * L.dx; // positive = right of line when looking along landing direction
      return { along, lat };
    }
    // Ideal approach point behind the deck along the glideslope
    glidePoint(distBehind) {
      const L = this.landing;
      if (!L) { const p = this.world(-this.cfg.beam * 0.18, 0, 40 + distBehind); p.y = this.deckH + 30; return p; }
      const td = L.wires[Math.min(L.wires.length - 1, 1)];
      const lx = L.sx + L.dx * (td - distBehind), lz = L.sz + L.dz * (td - distBehind);
      return this.world(lx, this.deckH + distBehind * Math.tan(L.glide * Math.PI / 180), lz);
    }
    dispose(scene) { scene.remove(this.mesh); scene.remove(this.wake); }
  }
  W.Carrier = Carrier;

  // ---------- World ----------
  class World {
    constructor(renderer, opts) {
      this.opts = opts || {};
      this.scene = new T.Scene();
      const s = this.scene, o = this.opts;
      const hours = o.night ? W.TIMES.night : (o.hours !== undefined ? o.hours : W.TIMES.noon);
      this.atm = new W.Atmosphere(renderer, { hours, weather: o.weather || 'clear', timeFlow: o.timeFlow !== undefined ? o.timeFlow : 1 });
      this.night = this.atm.night;
      this.weather = this.atm.weather;
      this.sun = new T.DirectionalLight(0xffffff, 1);
      s.add(this.sun); this.atm.sunLight = this.sun;
      // the fog object only switches on the aerial-perspective code in every material
      s.fog = new T.Fog(0x000000, 1, 2);
      this.sky = new T.Mesh(new T.SphereGeometry(100000, 48, 24), W.ATM.skyMaterial());
      this.sky.renderOrder = -100; this.sky.frustumCulled = false; s.add(this.sky);
      this.terrain = new W.TerrainClipmap(s, o.quality);
      this.decor = new Decor(s, o.quality, renderer);
      this.buildAirfield();
      this.buildOutlying();
      this.cities = W.Cities ? new W.Cities(s, o.quality) : null;
      this.buildBaseDetail();
      this.towns = W.Towns ? new W.Towns(s, o.quality, this) : null;
      this.buildRoads();
      this.clouds = new Clouds(s, this.weather.clouds);
      this.cityLights = W.CityLights ? new W.CityLights(s, this) : null;
      // shadows follow the player's aircraft
      this.sun.castShadow = o.quality !== 'low';
      const sm = o.quality === 'high' ? 2048 : 1024;
      this.sun.shadow.mapSize.set(sm, sm); this.sun.shadow.bias = -0.0004; this.sun.shadow.normalBias = 0.4; this.sun.shadow.radius = 3; this.sun.shadow.blurSamples = 12;
      s.add(this.sun.target);
      this.effects = [];
      this.objects = [];
      this.carrier = null;
      this.wind = new T.Vector3(0, 0, 0);
      this.renderer = renderer;
    }
    get sunDir() { return W.ATM.U.uSunDir.value; }
    setTime(h) { this.atm.setTime(h); this.night = this.atm.night; }
    setWeather(k) { this.front = null; if (this.clouds2) { this.clouds2.dispose(); this.clouds2 = null; } this.atm.setWeather(k); this.weather = this.atm.weather; this.clouds.dispose(); this.clouds = new Clouds(this.scene, this.weather.clouds); }
    // a weather change on its way: starts after 'delay' seconds and takes 'dur' to arrive
    startFront(to, delay, dur) { if (!W.WEATHER[to] || to === this.atm.weatherKey) return; this.front = { from: this.atm.weatherKey, to, t: -delay, dur, lut: 0 }; }
    updateFront(dt) {
      const F = this.front; if (!F) return;
      F.t += dt; if (F.t < 0) return;
      const k = Math.min(1, F.t / F.dur), A = W.WEATHER[F.from], B = W.WEATHER[F.to], L = (a, b) => (a || 0) + ((b || 0) - (a || 0)) * k;
      if (!this.clouds2) { this.clouds2 = new Clouds(this.scene, B.clouds); this.clouds2.mat.uniforms.uOpacity.value = 0; }
      this.clouds.mat.uniforms.uOpacity.value = 0.85 * (1 - k); this.clouds2.mat.uniforms.uOpacity.value = 0.85 * k;
      const atm = this.atm;
      atm.weather = { name: B.name, mie: L(A.mie, B.mie), hm: L(A.hm, B.hm), humidity: L(A.humidity, B.humidity), clouds: L(A.clouds, B.clouds), rain: L(A.rain, B.rain) > 0.05 ? L(A.rain, B.rain) : 0, lightning: !!B.lightning && k > 0.6 };
      atm.wxBlend = { from: F.from, to: F.to, k };
      const AU = W.ATM.U; AU.uMie.value = atm.weather.mie; AU.uHumidity.value = atm.weather.humidity;
      F.lut -= dt; if (F.lut <= 0) { F.lut = 4; atm.applyWeather(); }
      if (k >= 0.5) atm.weatherKey = F.to;
      this.weather = atm.weather;
      if (k >= 1) { this.clouds.dispose(); this.clouds = this.clouds2; this.clouds2 = null; this.front = null; atm.weather = B; atm.wxBlend = null; atm.weatherKey = F.to; atm.applyWeather(); this.weather = B; }
    }
    // outlying airfields: runway, taxiway, apron, hangars, tower, lights (runway 36 like the home base)
    buildOutlying() {
      const s = this.scene, white = pm(0xe6e6e6, { roughness: 0.7 }), lp = [];
      this.outlying = [];
      (W.AIRFIELDS || []).forEach(A => {
        const g = new T.Group(), e = A.elev; g.position.set(A.x, 0, A.z);
        const rw = new T.Mesh(new T.BoxGeometry(A.width, 0.4, A.len), pm(0x34363a)); rw.position.set(0, e + 0.05, 0); g.add(rw);
        for (let z = -A.len / 2 + 120; z < A.len / 2 - 120; z += 60) { const d = new T.Mesh(new T.PlaneGeometry(0.9, 30), white); d.rotation.x = -Math.PI / 2; d.position.set(0, e + 0.27, z); g.add(d); }
        [1, -1].forEach(end => { for (let i = -4; i <= 4; i++) { if (!i) continue; const b = new T.Mesh(new T.PlaneGeometry(1.8, 30), white); b.rotation.x = -Math.PI / 2; b.position.set(i * 4.4, e + 0.27, end * (A.len / 2 - 25)); g.add(b); } });
        const tw = new T.Mesh(new T.BoxGeometry(20, 0.3, A.len - 300), pm(0x3a3c3f)); tw.position.set(140, e + 0.03, 0); g.add(tw);
        const ap = new T.Mesh(new T.BoxGeometry(200, 0.3, 320), pm(0x3d4043)); ap.position.set(260, e + 0.03, 150); g.add(ap);
        for (let i = 0; i < 3; i++) { const h = new T.Mesh(new T.BoxGeometry(50, 15, 44), pm(0x80868c)); h.position.set(400, e + 7.5, 60 + i * 62); g.add(h); }
        const tower = new T.Mesh(new T.BoxGeometry(8, 22, 8), pm(0xb8bcc0)); tower.position.set(240, e + 11, -120); g.add(tower);
        const cab = new T.Mesh(new T.BoxGeometry(12, 5, 12), pm(0x2a4a66)); cab.position.set(240, e + 24.5, -120); g.add(cab);
        for (let z = -A.len / 2; z <= A.len / 2; z += 60) lp.push(A.x + A.width / 2 + 1, e + 0.6, A.z + z, A.x - A.width / 2 - 1, e + 0.6, A.z + z);
        for (let d = 60; d <= 600; d += 30) for (let x = -6; x <= 6; x += 3) lp.push(A.x + x, e + 1, A.z + A.len / 2 + d);
        s.add(g); this.outlying.push(g);
      });
      if (lp.length) {
        const lg = new T.BufferGeometry(); lg.setAttribute('position', new T.Float32BufferAttribute(lp, 3));
        this.outLights = new T.Points(lg, new T.PointsMaterial({ color: new T.Color(0xfff1b0).multiplyScalar(6), size: 2.5, sizeAttenuation: false }));
        s.add(this.outLights);
      }
    }
    buildAirfield() {
      const R = W.RUNWAY, s = this.scene, grp = new T.Group();
      const rw = new T.Mesh(new T.BoxGeometry(R.width, 0.4, R.len), pm(0x2e3033)); rw.position.set(0, R.elev + 0.05, 0); grp.add(rw);
      const white = pm(0xe6e6e6, { roughness: 0.7 });
      for (let z = -R.len / 2 + 120; z < R.len / 2 - 120; z += 60) { const d = new T.Mesh(new T.PlaneGeometry(0.9, 30), white); d.rotation.x = -Math.PI / 2; d.position.set(0, R.elev + 0.27, z); grp.add(d); }
      [1, -1].forEach(end => {
        for (let i = -4; i <= 4; i++) { if (i === 0) continue; const b = new T.Mesh(new T.PlaneGeometry(1.8, 30), white); b.rotation.x = -Math.PI / 2; b.position.set(i * 4.4, R.elev + 0.27, end * (R.len / 2 - 25)); grp.add(b); }
        [300, 450].forEach(d => [1, -1].forEach(sx => { const m = new T.Mesh(new T.PlaneGeometry(6, 40), white); m.rotation.x = -Math.PI / 2; m.position.set(sx * 9, R.elev + 0.27, end * (R.len / 2 - d)); grp.add(m); }));
      });
      // taxiway, apron, hangars, tower
      const tw = new T.Mesh(new T.BoxGeometry(22, 0.3, R.len - 200), pm(0x3a3c3f)); tw.position.set(160, R.elev + 0.03, 0); grp.add(tw);
      const ap = new T.Mesh(new T.BoxGeometry(260, 0.3, 500), pm(0x3d4043)); ap.position.set(300, R.elev + 0.03, 200); grp.add(ap);
      for (let i = 0; i < 5; i++) { const h = new T.Mesh(new T.BoxGeometry(60, 18, 50), pm(0x7b8288)); h.position.set(470, R.elev + 9, -40 + i * 70); grp.add(h); const rf = new T.Mesh(new T.CylinderGeometry(30, 30, 50, 12, 1, false, 0, Math.PI), pm(0x6b7278)); rf.rotation.z = Math.PI / 2; rf.rotation.y = Math.PI / 2; rf.scale.set(1, 1, 0.35); rf.position.set(470, R.elev + 18, -40 + i * 70); grp.add(rf); }
      const tower = new T.Mesh(new T.BoxGeometry(10, 30, 10), pm(0xb8bcc0)); tower.position.set(260, R.elev + 15, -200); grp.add(tower);
      const cab = new T.Mesh(new T.BoxGeometry(14, 6, 14), pm(0x2a4a66)); cab.position.set(260, R.elev + 33, -200); grp.add(cab);
      // PAPI at south threshold (landing north), left side
      this.papi = [];
      for (let i = 0; i < 4; i++) { const p = new T.Mesh(new T.BoxGeometry(1.5, 1, 1.5), new T.MeshBasicMaterial({ color: 0xffffff, toneMapped: false })); p.position.set(-35 - i * 9, R.elev + 0.8, R.south - 320); grp.add(p); this.papi.push(p); }
      // edge lights
      const lp = [];
      for (let z = -R.len / 2; z <= R.len / 2; z += 60) { lp.push(R.width / 2 + 1, R.elev + 0.6, z, -R.width / 2 - 1, R.elev + 0.6, z); }
      const lg = new T.BufferGeometry(); lg.setAttribute('position', new T.Float32BufferAttribute(lp, 3));
      this.rwLights = new T.Points(lg, new T.PointsMaterial({ color: new T.Color(0xfff1b0).multiplyScalar(6), size: 3, sizeAttenuation: false }));
      grp.add(this.rwLights);
      // approach lights
      const al = [];
      for (let d = 60; d <= 900; d += 30) for (let x = -6; x <= 6; x += 3) al.push(x, R.elev + 1, R.south + d);
      const ag = new T.BufferGeometry(); ag.setAttribute('position', new T.Float32BufferAttribute(al, 3));
      grp.add(new T.Points(ag, new T.PointsMaterial({ color: new T.Color(0xffffff).multiplyScalar(6), size: 2.5, sizeAttenuation: false })));
      s.add(grp);
      this.airfield = grp;
      // parked aircraft silhouettes
      this.parked = [];
    }
    buildBaseDetail() {
      const R = W.RUNWAY, e = R.elev, g = new T.Group(), s = this.scene;
      const conc = pm(0x8a8b86), dark = pm(0x1e2022), yel = pm(0xe0b82c, { roughness: 0.7 });
      // taxiway centreline and hold-short bars
      for (let z = -R.len / 2 + 100; z < R.len / 2 - 100; z += 20) { const d = new T.Mesh(new T.PlaneGeometry(0.4, 12), yel); d.rotation.x = -Math.PI / 2; d.position.set(160, e + 0.2, z); g.add(d); }
      [-1300, -400, 400, 1300].forEach(z => { const st = new T.Mesh(new T.BoxGeometry(140, 0.3, 18), pm(0x3a3c3f)); st.position.set(90, e + 0.02, z); g.add(st); const hs = new T.Mesh(new T.PlaneGeometry(1.2, 18), yel); hs.rotation.x = -Math.PI / 2; hs.position.set(60, e + 0.2, z); g.add(hs); });
      // hardened aircraft shelters on the west side
      for (let i = 0; i < 7; i++) {
        const z = -1050 + i * 330;
        const hg = new T.CylinderGeometry(13, 13, 34, 16, 1, false, 0, Math.PI); hg.rotateZ(Math.PI / 2); const h2 = new T.Mesh(hg, conc); h2.position.set(-230, e, z); g.add(h2);
        const door = new T.Mesh(new T.CircleGeometry(12, 16, 0, Math.PI), dark); door.rotation.y = Math.PI / 2; door.position.set(-212.9, e + 0.1, z); g.add(door);
        const ap = new T.Mesh(new T.BoxGeometry(170, 0.3, 24), pm(0x3a3c3f)); ap.position.set(-130, e + 0.02, z); g.add(ap);
        h2.castShadow = true; h2.receiveShadow = true;
      }
      // fuel farm, radar, barracks, water tower
      for (let i = 0; i < 4; i++) { const t = new T.Mesh(new T.CylinderGeometry(9, 9, 10, 20), pm(0xd5d8da)); t.position.set(380 + (i % 2) * 24, e + 5, -700 - Math.floor(i / 2) * 24); t.castShadow = true; g.add(t); }
      const rd = new T.Mesh(new T.SphereGeometry(8, 20, 12), pm(0xf0f0f0)); rd.position.set(330, e + 14, -1100); g.add(rd);
      const rt = new T.Mesh(new T.CylinderGeometry(3, 4, 8, 10), pm(0x9a9a9a)); rt.position.set(330, e + 4, -1100); g.add(rt);
      for (let i = 0; i < 6; i++) { const b = new T.Mesh(new T.BoxGeometry(40, 9, 14), pm(i % 2 ? 0xb9b3a4 : 0xa7a294)); b.position.set(560 + (i % 2) * 60, e + 4.5, 700 + Math.floor(i / 2) * 50); b.castShadow = true; g.add(b); }
      const wt = new T.Mesh(new T.CylinderGeometry(6, 5, 7, 14), pm(0xe8e8e8)); wt.position.set(640, e + 26, 400); g.add(wt);
      const wl = new T.Mesh(new T.CylinderGeometry(0.6, 0.6, 23, 6), pm(0x777777)); wl.position.set(640, e + 11.5, 400); g.add(wl);
      // windsock
      const pole = new T.Mesh(new T.CylinderGeometry(0.15, 0.15, 7, 6), pm(0xdddddd)); pole.position.set(-45, e + 3.5, 1250); g.add(pole);
      const sock = new T.Mesh(new T.ConeGeometry(0.6, 3.5, 10, 1, true), new T.MeshStandardMaterial({ color: 0xff6a1a, side: T.DoubleSide, roughness: 0.9 })); sock.rotation.x = Math.PI / 2; sock.position.set(-45, e + 6.6, 1252); g.add(sock);
      // perimeter fence
      const fm = new T.MeshStandardMaterial({ color: 0x8a8f94, transparent: true, opacity: 0.6, roughness: 0.8, metalness: 0.4 });
      [[-420, 0, 0.4, 4600], [720, 0, 0.4, 4600], [150, -2300, 1140, 0.4], [150, 2300, 1140, 0.4]].forEach(f => { const m = new T.Mesh(new T.BoxGeometry(f[2], 2.4, f[3]), fm); m.position.set(f[0], e + 1.2, f[1]); g.add(m); });
      // ground vehicles on the apron
      const veh = (x, z, l, w, h, c, rot) => { const b = new T.Mesh(new T.BoxGeometry(w, h, l), pm(c)); b.position.set(x, e + h / 2 + 0.4, z); b.rotation.y = rot || 0; b.castShadow = true; g.add(b); const cab = new T.Mesh(new T.BoxGeometry(w, h * 0.8, l * 0.3), pm(0xdedede)); cab.position.set(x, e + h * 0.4 + 0.4, z - l * 0.62); cab.rotation.y = rot || 0; g.add(cab); };
      veh(235, 40, 8, 2.5, 2.8, 0x3d5a3a); veh(300, 30, 3.5, 2, 1.4, 0xe0b82c); veh(360, 150, 9, 2.5, 3.0, 0x3d5a3a); veh(250, 330, 3.5, 2, 1.4, 0xe0b82c); veh(410, 280, 6, 2.4, 2.4, 0xd8d8d8);
      s.add(g); this.baseDetail = g;
    }
    // Roads from the base to nearby towns, with some traffic
    buildRoads() {
      const e = W.RUNWAY.elev;
      const gate = new T.Vector3(720, e, 1500), J = new T.Vector3(1600, 0, 1650);
      const mat = new T.MeshStandardMaterial({ color: 0x2e2f31, roughness: 0.92, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 });
      this.roads = []; this.cars = [];
      const makeRoad = (from, to, wig, seedK, cars) => {
        const pts = []; const d = Math.hypot(to.x - from.x, to.z - from.z), n = Math.max(2, Math.ceil(d / 8));
        const amp = Math.min(180, d * 0.06);
        for (let i = 0; i <= n; i++) {
          const f = i / n, w = wig ? Math.sin(f * Math.PI * 3 + seedK) * amp * Math.sin(f * Math.PI) : 0;
          const nx = -(to.z - from.z) / d, nz = (to.x - from.x) / d;
          const x = from.x + (to.x - from.x) * f + nx * w, z = from.z + (to.z - from.z) * f + nz * w;
          const h = W.terrainHeight(x, z); if (h < 1) return false;
          pts.push(new T.Vector3(x, h + 0.45, z));
        }
        const pos = [], idx = [];
        pts.forEach((p, i) => {
          const q = pts[Math.min(pts.length - 1, i + 1)], r0 = pts[Math.max(0, i - 1)];
          const dx = q.x - r0.x, dz = q.z - r0.z, l = Math.hypot(dx, dz) || 1;
          const ox = -dz / l * 4, oz = dx / l * 4;
          pos.push(p.x + ox, W.terrainHeight(p.x + ox, p.z + oz) + 0.45, p.z + oz, p.x - ox, W.terrainHeight(p.x - ox, p.z - oz) + 0.45, p.z - oz);
          if (i > 0) { const a = (i - 1) * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
        });
        const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
        const m = new T.Mesh(g, mat); m.receiveShadow = true; this.scene.add(m);
        this.roads.push(pts);
        for (let c = 0; c < cars; c++) {
          const car = new T.Mesh(new T.BoxGeometry(1.9, 1.5, 4.4), pm([0xb22222, 0xdddddd, 0x223355, 0x2e2e2e, 0x6b7a3a][(c + seedK) % 5], { roughness: 0.4, metalness: 0.5 }));
          const lights = new T.Mesh(new T.BoxGeometry(1.6, 0.3, 0.1), new T.MeshBasicMaterial({ color: new T.Color(0xfff6d0).multiplyScalar(5) })); lights.position.set(0, 0, -2.25); car.add(lights);
          this.scene.add(car); this.cars.push({ mesh: car, road: pts, t: Math.random() * (pts.length - 1), v: (Math.random() < 0.5 ? 1 : -1) * (1.6 + Math.random() * 1.2), side: 0 });
        }
        return true;
      };
      makeRoad(gate, J, false, 0, 1);
      if (this.towns && this.towns.baseEntry) makeRoad(gate, new T.Vector3(this.towns.baseEntry.x, 0, this.towns.baseEntry.z), false, 1, 0);
      const towns = W.townsNear(0, 0, 22000).sort((a, b) => Math.hypot(a.x, a.z) - Math.hypot(b.x, b.z)).slice(0, 5);
      towns.forEach((t, ti) => { const end = W.townEntry(t); makeRoad(J, new T.Vector3(end.x, 0, end.z), true, ti + 2, 4); });
    }
    addParked(acList, insignia) {
      acList.forEach((ac, i) => {
        const m = W.buildAircraft(ac, insignia);
        if (m.userData.gear) m.userData.gear.visible = true;
        m.position.set(250 + (i % 3) * 55, W.RUNWAY.elev + m.userData.gearH, 80 + Math.floor(i / 3) * 70);
        m.traverse(o => { if (o.isMesh) o.castShadow = true; });
        m.rotation.y = -Math.PI / 2;
        this.scene.add(m); this.parked.push(m);
      });
    }
    // Field carrier landing box painted on the runway
    addFCLPBox() {
      const g = new T.Group(), yel = pm(0xf2c22e, { roughness: 0.7 });
      const z0 = W.RUNWAY.south - 330;
      [[0, -60, 0.8, 140], [-12, -60, 0.6, 140], [12, -60, 0.6, 140]].forEach(p => { const m = new T.Mesh(new T.PlaneGeometry(p[2], p[3]), yel); m.rotation.x = -Math.PI / 2; m.position.set(p[0], W.RUNWAY.elev + 0.29, z0 + p[1]); g.add(m); });
      for (let i = 0; i < 3; i++) { const w = new T.Mesh(new T.PlaneGeometry(26, 0.5), yel); w.rotation.x = -Math.PI / 2; w.position.set(0, W.RUNWAY.elev + 0.3, z0 - i * 12); g.add(w); }
      this.scene.add(g);
      this.fclp = { z0 };
    }
    addCarrier(cfg) {
      this.carrier = new Carrier(this.scene, cfg, (W.CARRIER_POS || { x: 32000 }).x, (W.CARRIER_POS || { z: 4000 }).z);
      this.wind.set(0, 0, 9); // wind from the north, towards +Z; carrier steams into it
      return this.carrier;
    }
    surfaceAt(x, z) {
      const R = W.RUNWAY;
      if (this.carrier && this.carrier.onDeck(x, z)) {
        const C = this.carrier, l = C.local(x, z);
        let h = C.deckH;
        if (C.cfg.type !== 'catobar') { const bow = -C.cfg.length / 2; if (l.z < bow + 38 && Math.abs(l.x + C.cfg.beam * 0.12) < C.cfg.beam * 0.23) h += (bow + 38 - l.z) * Math.tan(0.21); }
        return { type: 'deck', h, vel: C.vel() };
      }
      if (Math.abs(x - R.x) < R.width / 2 + 2 && Math.abs(z - R.z) < R.len / 2 + 5) return { type: 'runway', h: R.elev + 0.25, vel: null };
      const AF = W.AIRFIELDS;
      for (let i = 0; AF && i < AF.length; i++) { const A = AF[i]; if (Math.abs(x - A.x) < A.width / 2 + 2 && Math.abs(z - A.z) < A.len / 2 + 5) return { type: 'runway', h: A.elev + 0.25, vel: null, field: A }; }
      const th = W.terrainHeight(x, z);
      if (th < 0) return { type: 'water', h: 0, vel: null };
      return { type: 'terrain', h: th, vel: null };
    }
    groundHeight(x, z) { return Math.max(0, W.terrainHeight(x, z)); }
    // prepare: once at start, builds everything near the start point and the first environment map
    prepare(camPos) { if (this.cities) this.cities.update(camPos); this.terrain.update(camPos); this.terrain.updateShadows(this.renderer, true); this.decor.update(camPos.x, camPos.z, true, camPos.y, 0.5); if (this.towns) this.towns.update(camPos, true); this.atm.update(0, camPos, this.scene, true); }
    update(dt, camPos, plane) {
      this.terrain.update(camPos); this.terrain.updateShadows(this.renderer);
      this.decor.update(camPos.x, camPos.z, false, camPos.y, dt);
      if (this.towns) this.towns.update(camPos);
      if (this.cities) this.cities.update(camPos);
      this.sky.position.copy(camPos);
      this.atm.update(dt, camPos, this.scene);
      this.night = this.atm.night;
      this.clouds.update(dt, camPos); if (this.clouds2) this.clouds2.update(dt, camPos); this.updateFront(dt);
      if (this.carrier) this.carrier.update(dt);
      // sea state and ship wake for the water shader
      const sh = this.terrain.shared;
      if (sh && sh.uWind) {
        const wk = { clear: 0.3, hazy: 0.25, humid: 0.4, cloudy: 0.75, rain: 0.9, storm: 1 }[this.atm.weatherKey] || 0.35;
        const wl = this.wind.length();
        sh.uWind.value.set(this.wind.x, this.wind.z, wl > 0.5 ? Math.atan2(this.wind.z, this.wind.x) : 0.6, Math.min(1, wk + wl * 0.04));
        const C = this.carrier;
        if (C) { sh.uShip.value.set(C.pos.x, C.pos.z, C.dir.x, C.dir.z); sh.uShip2.value.set(C.speed, C.cfg.length, C.cfg.beam * 0.55, 1); C.wake.visible = false; }
        else sh.uShip2.value.w = 0;
      }
      if (this.cityLights) this.cityLights.update(camPos, dt);
      if (plane && this.sun.castShadow) {
        // soft directional shadows: tight around the aircraft in flight, wider near the ground so
        // hangars, ships, vehicles and parked aircraft cast them too
        const L = plane.model.userData.length || 15, agl = plane.pos.y - this.groundHeight(plane.pos.x, plane.pos.z);
        const ext = Math.round(Math.max(40, L * 1.6) * (agl < 300 ? 4 : 1) / 10) * 10;
        this.sun.position.copy(plane.pos).addScaledVector(W.ATM.U.uSunDir.value, 600); this.sun.target.position.copy(plane.pos);
        const c = this.sun.shadow.camera; if (c.right !== ext) { c.left = -ext; c.right = ext; c.top = ext; c.bottom = -ext; c.near = 10; c.far = 1400; c.updateProjectionMatrix(); }
      }
      (this.cars || []).forEach(c => {
        c.t += c.v * dt; const n = c.road.length - 1;
        if (c.t <= 0 || c.t >= n) { c.v = -c.v; c.t = Math.max(0, Math.min(n, c.t)); }
        const i = Math.floor(Math.min(c.t, n - 1e-3)), f = c.t - i, a = c.road[i], b = c.road[i + 1];
        const dx = b.x - a.x, dz = b.z - a.z, l = Math.hypot(dx, dz) || 1, side = c.v > 0 ? 1.9 : -1.9;
        c.mesh.position.set(a.x + dx * f - dz / l * side, a.y + (b.y - a.y) * f + 0.75, a.z + dz * f + dx / l * side);
        c.mesh.rotation.y = Math.atan2(-dx, -dz) + (c.v > 0 ? 0 : Math.PI);
      });
      // PAPI
      if (plane && this.papi) {
        const dz = plane.pos.z - (W.RUNWAY.south - 320), dy = plane.pos.y - W.RUNWAY.elev;
        const ang = dz > 0 ? Math.atan2(dy, dz) * 180 / Math.PI : 0;
        const th = [2.5, 2.83, 3.17, 3.5];
        this.papi.forEach((p, i) => p.material.color.setHex(ang > th[3 - i] ? 0xffffff : 0xff2020).multiplyScalar(8));
      }
      for (let i = this.effects.length - 1; i >= 0; i--) {
        const e = this.effects[i]; e.t += dt;
        if (e.t < 0) continue;
        const k = e.t / e.life;
        if (k >= 1) { this.scene.remove(e.mesh); if (e.mesh.material && e.mesh.material.dispose) e.mesh.material.dispose(); this.effects.splice(i, 1); continue; }
        e.mesh.scale.setScalar(e.size * (0.3 + k * e.grow));
        e.mesh.material.opacity = (1 - k) * (1 - k) * e.op * Math.min(1, e.t * 12);
        if (e.glow) e.mesh.material.color.copy(e.glow).multiplyScalar((W.ATMU ? W.ATMU.uInvExp.value : 1) * (1 - 0.5 * k));
        if (e.rise) e.mesh.position.y += e.rise * dt;
      }
    }
    // fireball and smoke as soft sprites; fire is set in display units so it never blows out to a white disc
    explosion(pos, size, opts) {
      size = size || 1; opts = opts || {};
      const tex = W.softSprite();
      const add = (col, life, s, grow, op, rise, glow, off, delay) => {
        const m = new T.Sprite(new T.SpriteMaterial({ map: tex, color: new T.Color(col), transparent: true, opacity: 0, depthWrite: false, blending: glow ? T.AdditiveBlending : T.NormalBlending, fog: false }));
        m.position.copy(pos); if (off) m.position.add(off); m.material.rotation = Math.random() * 6.28; this.scene.add(m);
        this.effects.push({ mesh: m, t: -(delay || 0), life, size: s * size, grow, op, rise, glow: glow ? new T.Color(col).multiplyScalar(glow) : null });
      };
      const rnd = r => new T.Vector3((Math.random() - 0.5) * r, (Math.random() - 0.3) * r, (Math.random() - 0.5) * r);
      for (let i = 0; i < 7; i++) add(i % 2 ? 0xff9a3c : 0xffc46b, 0.7 + Math.random() * 0.6, 6 + Math.random() * 5, 1.6, 0.9, 2, 1.25, rnd(10 * size), i * 0.05);
      for (let i = 0; i < 3; i++) add(0xff5a1f, 0.5 + Math.random() * 0.3, 5, 1.4, 0.8, 0, 1.0, rnd(6 * size), 0);
      for (let i = 0; i < 6; i++) add(i % 2 ? 0x2a2622 : 0x3b3631, 4 + Math.random() * 3, 9 + Math.random() * 5, 2.4, 0.75, 5 + Math.random() * 4, 0, rnd(12 * size), 0.3 + i * 0.12);
      if (opts.debris !== false) for (let i = 0; i < 10; i++) add(0xffb060, 0.9 + Math.random() * 0.8, 0.9, 0.2, 1, 18 + Math.random() * 20, 1.4, rnd(4 * size), 0);
    }
    puff(pos, col, size, life) {
      const m = new T.Mesh(new T.SphereGeometry(1, 8, 6), new T.MeshStandardMaterial({ color: col || 0xdddddd, transparent: true, opacity: 0.6, depthWrite: false, roughness: 1, metalness: 0 }));
      m.position.copy(pos); this.scene.add(m); this.effects.push({ mesh: m, t: 0, life: life || 2.5, size: size || 3, grow: 2.5, op: 0.6, rise: 0 });
    }
    add(obj) { this.scene.add(obj); this.objects.push(obj); return obj; }
    dispose() {
      if (W.FX) W.FX.clear(this); if (W.DamageFX) W.DamageFX.clear(this); if (this.cityLights) this.cityLights.dispose(); this.terrain.dispose(); this.decor.dispose(); if (this.towns) this.towns.dispose(); if (this.cities) this.cities.dispose(); this.clouds.dispose(); if (this.clouds2) this.clouds2.dispose(); this.atm.dispose();
      this.scene.traverse(o => { if (o.geometry && o.geometry.dispose) o.geometry.dispose(); });
    }
  }
  W.softSprite = function () {
    if (W._soft) return W._soft;
    const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d');
    for (let i = 0; i < 26; i++) { const r = 18 + Math.random() * 30, px = 64 + (Math.random() - 0.5) * 50, py = 64 + (Math.random() - 0.5) * 50;
      const g = x.createRadialGradient(px, py, 0, px, py, r); g.addColorStop(0, 'rgba(255,255,255,0.35)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, 128, 128); }
    const id = x.getImageData(0, 0, 128, 128); for (let i = 0; i < id.data.length; i += 4) { const px = (i / 4) % 128 - 64, py = Math.floor(i / 512) - 64, d = Math.sqrt(px * px + py * py) / 64; id.data[i + 3] *= Math.max(0, 1 - d * d); } x.putImageData(id, 0, 0);
    const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; W._soft = t; return t;
  };
  W.World = World;

  // ---------- Ground objects ----------
  W.makeTarget = function (kind, nightGlow) {
    const g = new T.Group();
    const c = 0x5c6450;
    if (kind === 'vehicle') { const b = W.box(7, 2.2, 3.4, c); b.position.y = 1.1; g.add(b); const t = W.box(3, 1.2, 2.4, 0x4c5444); t.position.y = 2.8; g.add(t); const gun = W.box(0.3, 0.3, 4, 0x333333); gun.position.set(0, 2.8, -2.4); g.add(gun); }
    else if (kind === 'truck') { const b = W.box(3, 2.6, 8, 0x6b6a52); b.position.y = 1.4; g.add(b); }
    else if (kind === 'sam') { const b = W.box(5, 1.6, 7, c); b.position.y = 0.8; g.add(b); const l = W.box(2.4, 1.6, 6, 0x555b4a); l.position.set(0, 2.6, 0); l.rotation.x = -0.6; g.add(l); }
    else if (kind === 'building') { const b = W.box(24, 12, 18, 0x8a8478); b.position.y = 6; g.add(b); }
    else if (kind === 'hangar') { const b = W.box(40, 14, 36, 0x6f746a); b.position.y = 7; g.add(b); }
    else if (kind === 'ship') { const h = W.box(14, 6, 90, 0x56606a); h.position.y = 2; g.add(h); const s = W.box(9, 10, 18, 0x6a747e); s.position.set(0, 9, 8); g.add(s); }
    else if (kind === 'sub') { const h = new T.Mesh(new T.CylinderGeometry(3, 3, 60, 10), pm(0x222222)); h.rotation.x = Math.PI / 2; h.position.y = 0.5; g.add(h); const s = W.box(2.5, 5, 7, 0x222222); s.position.set(0, 3.5, -8); g.add(s); }
    else if (kind === 'panel') { const b = W.box(10, 0.5, 10, 0xff6a00); b.position.y = 0.25; g.add(b); const w = W.box(4, 0.6, 4, 0xffffff); w.position.y = 0.3; g.add(w); }
    else if (kind === 'dz') { const r = new T.Mesh(new T.RingGeometry(60, 75, 32), new T.MeshBasicMaterial({ color: 0xff6a00, side: T.DoubleSide })); r.rotation.x = -Math.PI / 2; r.position.y = 0.6; g.add(r); const x = W.box(20, 0.4, 4, 0xffffff); x.position.y = 0.6; g.add(x); }
    if (nightGlow) { const l = new T.PointLight(0xff8844, 900, 250, 2); l.position.y = 8; g.add(l); }
    return g;
  };
})();

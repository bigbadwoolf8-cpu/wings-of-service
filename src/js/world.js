// World: procedural terrain, sea, sky, home airfield, carrier, clouds, effects.
'use strict';
(function () {
  const W = window.WOS;
  const T = THREE;

  // ---------- Noise ----------
  function hash(ix, iz) {
    let h = (ix * 374761393 + iz * 668265263) | 0;
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
  }
  function vnoise(x, z) {
    const ix = Math.floor(x), iz = Math.floor(z), fx = x - ix, fz = z - iz;
    const u = fx * fx * (3 - 2 * fx), v = fz * fz * (3 - 2 * fz);
    const a = hash(ix, iz), b = hash(ix + 1, iz), c = hash(ix, iz + 1), d = hash(ix + 1, iz + 1);
    return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
  }
  function fbm(x, z, oct) {
    let s = 0, a = 0.5, f = 1, n = 0;
    for (let i = 0; i < (oct || 5); i++) { s += a * vnoise(x * f, z * f); n += a; a *= 0.5; f *= 2.03; }
    return s / n;
  }
  const smooth = (e0, e1, x) => { const t = Math.min(1, Math.max(0, (x - e0) / (e1 - e0))); return t * t * (3 - 2 * t); };
  W.smooth = smooth;

  const FIELD_ELEV = 40;
  W.FIELD_ELEV = FIELD_ELEV;
  W.RUNWAY = { x: 0, z: 0, len: 3000, width: 45, elev: FIELD_ELEV, south: 1500, north: -1500 };
  W.RANGE = { x: -7000, z: -11000, elev: 60 };
  const FLATS = [
    { x: 0, z: 0, hx: 420, hz: 2300, elev: FIELD_ELEV, blend: 2000 },
    { x: W.RANGE.x, z: W.RANGE.z, hx: 1200, hz: 1200, elev: W.RANGE.elev, blend: 1500 },
  ];
  W.COAST_X = 15000;

  W.terrainHeight = function (x, z) {
    const n = fbm(x / 7000 + 3.1, z / 7000 - 1.7, 5);
    let m = Math.pow(Math.max(0, n - 0.3) / 0.7, 1.5) * 1700 + fbm(x / 800, z / 800, 3) * 50;
    const dist = Math.hypot(x, z);
    m *= 0.12 + 0.88 * smooth(3000, 16000, dist);
    const coast = smooth(W.COAST_X - 3000, W.COAST_X + 2500, x + (fbm(z / 5000, 7.3, 3) - 0.5) * 5000);
    let h = (m + 30) * (1 - coast) - coast * 70;
    for (let i = 0; i < FLATS.length; i++) {
      const F = FLATS[i];
      const dx = Math.max(0, Math.abs(x - F.x) - F.hx), dz = Math.max(0, Math.abs(z - F.z) - F.hz);
      const f = smooth(0, F.blend, Math.hypot(dx, dz));
      h = F.elev + (h - F.elev) * f;
    }
    return h;
  };

  const FIELD_COLS = [[0.62, 0.58, 0.3], [0.38, 0.52, 0.24], [0.45, 0.36, 0.24], [0.27, 0.42, 0.2], [0.5, 0.55, 0.28], [0.33, 0.47, 0.21]];
  function colorFor(h, slope, col, x, z) {
    if (h < 2) col.setRGB(0.76, 0.7, 0.5);
    else if (h < 300) {
      col.setRGB(0.32 - slope * 0.1, 0.46 - slope * 0.1, 0.22);
      // farmland patchwork on flat lowland
      if (slope < 0.12 && x !== undefined) {
        const fx = Math.floor(x / 420 + (vnoise(z / 900, 3) - 0.5)), fz = Math.floor(z / 310);
        const pick = hash(fx * 7 + 3, fz * 13 + 1);
        if (pick < 0.7) { const c = FIELD_COLS[Math.floor(hash(fx, fz) * FIELD_COLS.length)]; col.setRGB(c[0], c[1], c[2]); }
      }
      const f = fbm(x / 1500, z / 1500, 2); if (f > 0.62 && slope < 0.4) col.setRGB(0.18, 0.31, 0.15); // woodland tint
    }
    else if (h < 700) col.setRGB(0.24, 0.34, 0.19);
    else if (h < 1150) col.setRGB(0.42, 0.38, 0.32);
    else col.setRGB(0.92, 0.93, 0.95);
    if (slope > 0.55 && h > 2 && h < 1150) col.setRGB(0.42, 0.39, 0.34);
    return col;
  }
  W.hash2 = hash; W.fbm = fbm;

  // ---------- Towns (deterministic, from a 6 km grid) ----------
  const townCache = new Map();
  W.townAt = function (i, j) {
    const k = i + ',' + j;
    if (townCache.has(k)) return townCache.get(k);
    let t = null;
    if (hash(i * 31 + 7, j * 17 + 3) < 0.5) {
      const x = (i + 0.2 + hash(i, j * 5) * 0.6) * 6000, z = (j + 0.2 + hash(i * 3, j) * 0.6) * 6000;
      const h = W.terrainHeight(x, z);
      const nearBase = Math.hypot(x, z) < 3500 || Math.hypot(x - W.RANGE.x, z - W.RANGE.z) < 3500;
      const slope = Math.abs(W.terrainHeight(x + 80, z) - h) + Math.abs(W.terrainHeight(x, z + 80) - h);
      if (h > 4 && h < 420 && !nearBase && slope < 25) t = { x, z, h, r: 250 + hash(i, j) * 550, n: 40 + Math.floor(hash(j, i) * 160) };
    }
    townCache.set(k, t);
    return t;
  };
  W.townsNear = function (x, z, radius) {
    const out = [], c0 = Math.floor((x - radius) / 6000), c1 = Math.floor((x + radius) / 6000), r0 = Math.floor((z - radius) / 6000), r1 = Math.floor((z + radius) / 6000);
    for (let i = c0; i <= c1; i++) for (let j = r0; j <= r1; j++) { const t = W.townAt(i, j); if (t && Math.hypot(t.x - x, t.z - z) < radius) out.push(t); }
    return out;
  };
  function onRunwayArea(x, z) { return Math.abs(x) < 700 && Math.abs(z) < 2500; }

  function detailTexture() {
    const S = 256, c = document.createElement('canvas'); c.width = c.height = S;
    const x = c.getContext('2d'); x.fillStyle = '#c8c8c8'; x.fillRect(0, 0, S, S);
    const img = x.getImageData(0, 0, S, S), d = img.data;
    for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) {
      const n = 0.55 * vnoise(i / 6, j / 6) + 0.3 * vnoise(i / 2.2 + 40, j / 2.2) + 0.15 * Math.random();
      const v = 232 + (n - 0.5) * 60; const k = (j * S + i) * 4; d[k] = d[k + 1] = d[k + 2] = v; d[k + 3] = 255;
    }
    x.putImageData(img, 0, 0);
    const t = new T.CanvasTexture(c); t.wrapS = t.wrapT = T.RepeatWrapping; t.anisotropy = 4;
    return t;
  }
  // ---------- Terrain chunks ----------
  class Terrain {
    constructor(scene, quality) {
      this.scene = scene;
      this.layers = [
        { size: 2000, seg: quality === 'low' ? 20 : 36, radius: quality === 'low' ? 3 : 4, chunks: new Map(), drop: 0 },
        { size: 14000, seg: 22, radius: 3, chunks: new Map(), drop: 14 },
      ];
      this.mat = new T.MeshLambertMaterial({ vertexColors: true, flatShading: false, map: detailTexture() });
      this.quality = quality;
      this.decoRadius = quality === 'low' ? 1 : quality === 'high' ? 3 : 2;
      this.deco = new Map();
      this.queue = [];
      this.treeGeo = { con: new T.ConeGeometry(1, 1, 7), leaf: new T.IcosahedronGeometry(1, 0), trunk: new T.CylinderGeometry(0.12, 0.18, 1, 5) };
      this.treeGeo.con.translate(0, 0.5, 0); this.treeGeo.leaf.translate(0, 0.5, 0); this.treeGeo.trunk.translate(0, 0.5, 0);
      this.treeMat = new T.MeshLambertMaterial({ color: 0xffffff });
      this.trunkMat = new T.MeshLambertMaterial({ color: 0x4a3522 });
      const hg = new T.BoxGeometry(1, 1, 1); hg.translate(0, 0.5, 0);
      const rg = new T.CylinderGeometry(0.72, 0.72, 1, 3, 1); rg.rotateZ(Math.PI / 2); rg.scale(1, 0.55, 1); rg.translate(0, 0.25, 0);
      this.houseGeo = hg; this.roofGeo = rg;
      this.houseMat = new T.MeshLambertMaterial({ color: 0xffffff }); this.roofMat = new T.MeshLambertMaterial({ color: 0xffffff });
    }
    // Trees and buildings for one near chunk (instanced)
    decorate(cx, cz, S) {
      const grp = new T.Group();
      const ox = cx * S, oz = cz * S, dummy = new T.Object3D(), col = new T.Color();
      // trees
      const con = [], leaf = [];
      const rng = (k) => hash(cx * 9173 + k * 31, cz * 7919 + k * 17);
      const tries = this.quality === 'high' ? 1400 : this.quality === 'low' ? 450 : 900;
      for (let k = 0; k < tries; k++) {
        const x = ox + (rng(k) - 0.5) * S, z = oz + (rng(k + 5000) - 0.5) * S;
        const h = W.terrainHeight(x, z);
        if (h < 3 || h > 1050 || onRunwayArea(x, z)) continue;
        const forest = fbm(x / 1500, z / 1500, 2);
        const fieldEdge = hash(Math.floor(x / 420) * 7 + 3, Math.floor(z / 310) * 13 + 1) >= 0.7;
        if (forest < 0.55 && !(fieldEdge && rng(k + 9) < 0.25) && !(h > 300 && rng(k + 11) < 0.5)) continue;
        if (W.townsNear(x, z, 900).some(t => Math.hypot(t.x - x, t.z - z) < t.r)) continue;
        const sl = Math.abs(W.terrainHeight(x + 10, z) - h) / 10; if (sl > 0.9) continue;
        (h > 350 || rng(k + 3) < 0.35 ? con : leaf).push([x, h, z, 8 + rng(k + 7) * 12, rng(k + 2)]);
      }
      const mkTrees = (list, geo, tint) => {
        if (!list.length) return;
        const im = new T.InstancedMesh(geo, this.treeMat, list.length), tr = new T.InstancedMesh(this.treeGeo.trunk, this.trunkMat, list.length);
        list.forEach((t, i) => {
          const ht = t[3], w = geo === this.treeGeo.con ? ht * 0.3 : ht * 0.42;
          dummy.position.set(t[0], t[1] + ht * 0.25, t[2]); dummy.scale.set(w, ht * (geo === this.treeGeo.con ? 0.85 : 0.75), w); dummy.rotation.y = t[4] * 6; dummy.updateMatrix(); im.setMatrixAt(i, dummy.matrix);
          col.setRGB(tint[0] * (0.8 + t[4] * 0.4), tint[1] * (0.8 + t[4] * 0.4), tint[2]); im.setColorAt(i, col);
          dummy.position.set(t[0], t[1] - 0.5, t[2]); dummy.scale.set(ht * 0.5, ht * 0.35, ht * 0.5); dummy.updateMatrix(); tr.setMatrixAt(i, dummy.matrix);
        });
        grp.add(im, tr);
      };
      mkTrees(con, this.treeGeo.con, [0.12, 0.26, 0.14]);
      mkTrees(leaf, this.treeGeo.leaf, [0.22, 0.36, 0.14]);
      // buildings
      const houses = [];
      W.townsNear(ox, oz, S * 0.75 + 900).forEach(t => {
        for (let k = 0; k < t.n; k++) {
          const a = hash(Math.floor(t.x) + k, 77) * Math.PI * 2, rr = Math.sqrt(hash(k, Math.floor(t.z))) * t.r;
          const x = t.x + Math.cos(a) * rr, z = t.z + Math.sin(a) * rr;
          if (Math.abs(x - ox) > S / 2 || Math.abs(z - oz) > S / 2) continue;
          const h = W.terrainHeight(x, z); if (h < 2) continue;
          const core = rr < t.r * 0.25;
          const tall = core && hash(k, 5) < 0.35;
          houses.push([x, h, z, 8 + hash(k, 1) * 8, tall ? 14 + hash(k, 2) * 22 : 5 + hash(k, 3) * 3, 8 + hash(k, 4) * 6, Math.round(a / (Math.PI / 2)) * Math.PI / 2 + (hash(k, 9) - 0.5) * 0.3, tall, hash(k, 8)]);
        }
      });
      if (houses.length) {
        const hm = new T.InstancedMesh(this.houseGeo, this.houseMat, houses.length), rm = new T.InstancedMesh(this.roofGeo, this.roofMat, houses.length);
        const wallCols = [[0.86, 0.83, 0.76], [0.78, 0.7, 0.58], [0.66, 0.42, 0.33], [0.9, 0.9, 0.88], [0.72, 0.74, 0.76]];
        const roofCols = [[0.6, 0.25, 0.18], [0.35, 0.33, 0.32], [0.5, 0.3, 0.22], [0.42, 0.45, 0.5]];
        houses.forEach((b, i) => {
          dummy.position.set(b[0], b[1] - 0.5, b[2]); dummy.rotation.set(0, b[6], 0); dummy.scale.set(b[3], b[4] + 0.5, b[5]); dummy.updateMatrix(); hm.setMatrixAt(i, dummy.matrix);
          const wc = wallCols[Math.floor(b[8] * wallCols.length)]; col.setRGB(wc[0], wc[1], wc[2]); hm.setColorAt(i, col);
          if (b[7]) { dummy.scale.set(0.01, 0.01, 0.01); } else { dummy.position.set(b[0], b[1] + b[4], b[2]); dummy.scale.set(b[3] * 1.05, b[4] * 0.6, b[5] * 1.1); }
          dummy.updateMatrix(); rm.setMatrixAt(i, dummy.matrix);
          const rc = roofCols[Math.floor(b[8] * 7 % 1 * roofCols.length)]; col.setRGB(rc[0], rc[1], rc[2]); rm.setColorAt(i, col);
        });
        hm.castShadow = true; grp.add(hm, rm);
      }
      grp.children.forEach(m => { m.frustumCulled = false; m.receiveShadow = true; });
      this.scene.add(grp);
      return grp;
    }
    build(layer, cx, cz) {
      const S = layer.size, n = layer.seg;
      const g = new T.PlaneGeometry(S, S, n, n);
      g.rotateX(-Math.PI / 2);
      const pos = g.attributes.position, cols = new Float32Array(pos.count * 3), col = new T.Color();
      const ox = cx * S, oz = cz * S;
      for (let i = 0; i < pos.count; i++) {
        const x = pos.getX(i) + ox, z = pos.getZ(i) + oz;
        const h = W.terrainHeight(x, z);
        const e = S / n;
        const slope = Math.min(1, Math.abs(W.terrainHeight(x + e, z) - h) / e + Math.abs(W.terrainHeight(x, z + e) - h) / e);
        pos.setY(i, h - layer.drop);
        colorFor(h, slope, col, x, z);
        cols[i * 3] = col.r; cols[i * 3 + 1] = col.g; cols[i * 3 + 2] = col.b;
      }
      g.setAttribute('color', new T.BufferAttribute(cols, 3));
      g.computeVertexNormals();
      const uv = g.attributes.uv; const rep = S / 60; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * rep, uv.getY(i) * rep);
      const m = new T.Mesh(g, this.mat);
      m.receiveShadow = layer.drop === 0;
      m.position.set(ox, 0, oz);
      m.matrixAutoUpdate = false; m.updateMatrix();
      this.scene.add(m);
      return m;
    }
    update(px, pz, force) {
      let built = 0;
      for (const L of this.layers) {
        const ccx = Math.round(px / L.size), ccz = Math.round(pz / L.size);
        const want = new Set();
        for (let dz = -L.radius; dz <= L.radius; dz++) for (let dx = -L.radius; dx <= L.radius; dx++) {
          const k = (ccx + dx) + ',' + (ccz + dz); want.add(k);
          if (!L.chunks.has(k) && (force || built < 2)) { L.chunks.set(k, this.build(L, ccx + dx, ccz + dz)); built++; }
        }
        for (const [k, m] of L.chunks) if (!want.has(k)) { this.scene.remove(m); m.geometry.dispose(); L.chunks.delete(k); }
      }
      // decorations on the nearest chunks
      const L0 = this.layers[0], dcx = Math.round(px / L0.size), dcz = Math.round(pz / L0.size), dw = new Set();
      let dBuilt = 0;
      for (let dz = -this.decoRadius; dz <= this.decoRadius; dz++) for (let dx = -this.decoRadius; dx <= this.decoRadius; dx++) {
        const k = (dcx + dx) + ',' + (dcz + dz); dw.add(k);
        if (!this.deco.has(k) && (force || dBuilt < 1)) { this.deco.set(k, this.decorate(dcx + dx, dcz + dz, L0.size)); dBuilt++; }
      }
      for (const [k, g] of this.deco) if (!dw.has(k)) { this.scene.remove(g); g.children.forEach(m => m.dispose && m.dispose()); this.deco.delete(k); }
    }
    dispose() {
      for (const L of this.layers) { for (const [, m] of L.chunks) { this.scene.remove(m); m.geometry.dispose(); } L.chunks.clear(); }
      for (const [, g] of this.deco) { this.scene.remove(g); g.children.forEach(m => m.dispose && m.dispose()); } this.deco.clear();
    }
  }

  const pm = (c, o) => W.mat(c, Object.assign({ plain: true, roughness: 0.9, metalness: 0 }, o || {}));
  // ---------- Carrier object ----------
  class Carrier {
    constructor(scene, cfg, x, z) {
      this.cfg = cfg; this.pos = new T.Vector3(x, 0, z); this.speed = 14; this.dir = new T.Vector3(0, 0, -1);
      this.mesh = W.buildCarrier(cfg); scene.add(this.mesh);
      this.landing = W.carrierLanding(cfg);
      this.cats = cfg.type === 'catobar' ? W.carrierCats(cfg) : null;
      this.deckH = 18;
      this.wake = new T.Mesh(new T.PlaneGeometry(40, 600), new T.MeshBasicMaterial({ color: 0xe8f2f8, transparent: true, opacity: 0.35, depthWrite: false }));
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
      this.night = !!this.opts.night;
      const s = this.scene;
      this.hemi = new T.HemisphereLight(0xcfe3ff, 0x5a6a40, this.night ? 0.12 : 0.85);
      this.sun = new T.DirectionalLight(this.night ? 0x8899cc : 0xfff2dd, this.night ? 0.15 : 1.25);
      this.sun.position.set(4000, 9000, 3000);
      s.add(this.hemi, this.sun);
      this.skyCol = new T.Color(this.night ? 0x05080f : 0x8fbce8);
      this.fogCol = new T.Color(this.night ? 0x070b14 : 0xbcd4ea);
      s.background = this.skyCol;
      s.fog = new T.Fog(this.fogCol, 2000, 26000);
      this.buildSky();
      this.terrain = new Terrain(s, this.opts.quality);
      const wm = new T.MeshStandardMaterial({ color: this.night ? 0x081320 : 0x1d5a86, roughness: 0.22, metalness: 0.15 });
      this.water = new T.Mesh(new T.PlaneGeometry(300000, 300000), wm);
      this.water.rotation.x = -Math.PI / 2; this.water.position.y = 0; s.add(this.water);
      this.buildAirfield();
      this.buildBaseDetail();
      this.buildRoads();
      this.buildClouds();
      // shadows follow the player's aircraft
      this.sun.castShadow = this.opts.quality !== 'low';
      const sm = this.opts.quality === 'high' ? 2048 : 1024;
      this.sun.shadow.mapSize.set(sm, sm); this.sun.shadow.bias = -0.0004; this.sun.shadow.normalBias = 0.4;
      this.sunDir = new T.Vector3(0.35, 0.8, 0.25).normalize();
      s.add(this.sun.target);
      if (renderer) s.environment = W.makeEnv(renderer, this.night);
      this.effects = [];
      this.objects = [];
      this.carrier = null;
      this.wind = new T.Vector3(0, 0, 0);
    }
    buildSky() {
      const g = new T.SphereGeometry(60000, 24, 12);
      const cols = [], pos = g.attributes.position, top = new T.Color(this.night ? 0x020409 : 0x2f6fc2), hor = this.fogCol.clone();
      for (let i = 0; i < pos.count; i++) { const y = pos.getY(i) / 60000; const c = hor.clone().lerp(top, Math.min(1, Math.max(0, y * 2.2))); cols.push(c.r, c.g, c.b); }
      g.setAttribute('color', new T.Float32BufferAttribute(cols, 3));
      this.sky = new T.Mesh(g, new T.MeshBasicMaterial({ vertexColors: true, side: T.BackSide, fog: false, depthWrite: false }));
      this.scene.add(this.sky);
      if (this.night) {
        const sg = new T.BufferGeometry(), sp = [];
        for (let i = 0; i < 1500; i++) { const th = Math.random() * Math.PI * 2, ph = Math.random() * 1.4; sp.push(Math.cos(th) * Math.sin(ph) * 55000, Math.cos(ph) * 55000, Math.sin(th) * Math.sin(ph) * 55000); }
        sg.setAttribute('position', new T.Float32BufferAttribute(sp, 3));
        this.stars = new T.Points(sg, new T.PointsMaterial({ color: 0xffffff, size: 2, sizeAttenuation: false, fog: false }));
        this.scene.add(this.stars);
      }
    }
    buildAirfield() {
      const R = W.RUNWAY, s = this.scene, grp = new T.Group();
      const rw = new T.Mesh(new T.BoxGeometry(R.width, 0.4, R.len), pm(0x2e3033)); rw.position.set(0, R.elev + 0.05, 0); grp.add(rw);
      const white = new T.MeshBasicMaterial({ color: this.night ? 0x666666 : 0xe6e6e6 });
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
      for (let i = 0; i < 4; i++) { const p = new T.Mesh(new T.BoxGeometry(1.5, 1, 1.5), new T.MeshBasicMaterial({ color: 0xffffff })); p.position.set(-35 - i * 9, R.elev + 0.8, R.south - 320); grp.add(p); this.papi.push(p); }
      // edge lights
      const lp = [];
      for (let z = -R.len / 2; z <= R.len / 2; z += 60) { lp.push(R.width / 2 + 1, R.elev + 0.6, z, -R.width / 2 - 1, R.elev + 0.6, z); }
      const lg = new T.BufferGeometry(); lg.setAttribute('position', new T.Float32BufferAttribute(lp, 3));
      this.rwLights = new T.Points(lg, new T.PointsMaterial({ color: 0xfff1b0, size: this.night ? 4 : 2, sizeAttenuation: false }));
      grp.add(this.rwLights);
      // approach lights
      const al = [];
      for (let d = 60; d <= 900; d += 30) for (let x = -6; x <= 6; x += 3) al.push(x, R.elev + 1, R.south + d);
      const ag = new T.BufferGeometry(); ag.setAttribute('position', new T.Float32BufferAttribute(al, 3));
      grp.add(new T.Points(ag, new T.PointsMaterial({ color: 0xffffff, size: this.night ? 4 : 1.5, sizeAttenuation: false })));
      s.add(grp);
      this.airfield = grp;
      // parked aircraft silhouettes
      this.parked = [];
    }
    buildBaseDetail() {
      const R = W.RUNWAY, e = R.elev, g = new T.Group(), s = this.scene;
      const conc = pm(0x8a8b86), dark = pm(0x1e2022), yel = new T.MeshBasicMaterial({ color: this.night ? 0x7a6a20 : 0xe0b82c });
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
      const sock = new T.Mesh(new T.ConeGeometry(0.6, 3.5, 10, 1, true), new T.MeshLambertMaterial({ color: 0xff6a1a, side: T.DoubleSide })); sock.rotation.x = Math.PI / 2; sock.position.set(-45, e + 6.6, 1252); g.add(sock);
      // perimeter fence
      const fm = new T.MeshLambertMaterial({ color: 0x8a8f94, transparent: true, opacity: 0.6 });
      [[-420, 0, 0.4, 4600], [720, 0, 0.4, 4600], [150, -2300, 1140, 0.4], [150, 2300, 1140, 0.4]].forEach(f => { const m = new T.Mesh(new T.BoxGeometry(f[2], 2.4, f[3]), fm); m.position.set(f[0], e + 1.2, f[1]); g.add(m); });
      // ground vehicles on the apron
      const veh = (x, z, l, w, h, c, rot) => { const b = new T.Mesh(new T.BoxGeometry(w, h, l), pm(c)); b.position.set(x, e + h / 2 + 0.4, z); b.rotation.y = rot || 0; b.castShadow = true; g.add(b); const cab = new T.Mesh(new T.BoxGeometry(w, h * 0.8, l * 0.3), pm(0xdedede)); cab.position.set(x, e + h * 0.4 + 0.4, z - l * 0.62); cab.rotation.y = rot || 0; g.add(cab); };
      veh(235, 40, 8, 2.5, 2.8, 0x3d5a3a); veh(300, 30, 3.5, 2, 1.4, 0xe0b82c); veh(360, 150, 9, 2.5, 3.0, 0x3d5a3a); veh(250, 330, 3.5, 2, 1.4, 0xe0b82c); veh(410, 280, 6, 2.4, 2.4, 0xd8d8d8);
      s.add(g); this.baseDetail = g;
    }
    // Roads from the base to nearby towns, with some traffic
    buildRoads() {
      const e = W.RUNWAY.elev;
      const gate = new T.Vector3(720, e, 1500);
      const towns = W.townsNear(0, 0, 20000).sort((a, b) => Math.hypot(a.x, a.z) - Math.hypot(b.x, b.z)).slice(0, 4);
      const mat = new T.MeshLambertMaterial({ color: this.night ? 0x1a1b1d : 0x3b3c3e, polygonOffset: true, polygonOffsetFactor: -2 });
      this.roads = []; this.cars = [];
      towns.forEach((t, ti) => {
        const pts = []; const d = Math.hypot(t.x - gate.x, t.z - gate.z), n = Math.ceil(d / 50);
        let ok = true;
        for (let i = 0; i <= n; i++) {
          const f = i / n, w = Math.sin(f * Math.PI * 3 + ti) * 180 * Math.sin(f * Math.PI);
          const nx = -(t.z - gate.z) / d, nz = (t.x - gate.x) / d;
          const x = gate.x + (t.x - gate.x) * f + nx * w, z = gate.z + (t.z - gate.z) * f + nz * w;
          const h = W.terrainHeight(x, z); if (h < 1) { ok = false; break; }
          pts.push(new T.Vector3(x, h + 0.35, z));
        }
        if (!ok || pts.length < 3) return;
        const pos = [], idx = [];
        pts.forEach((p, i) => {
          const q = pts[Math.min(pts.length - 1, i + 1)], r0 = pts[Math.max(0, i - 1)];
          const dx = q.x - r0.x, dz = q.z - r0.z, l = Math.hypot(dx, dz) || 1;
          const ox = -dz / l * 4, oz = dx / l * 4;
          pos.push(p.x + ox, p.y, p.z + oz, p.x - ox, p.y, p.z - oz);
          if (i > 0) { const a = (i - 1) * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
        });
        const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
        const m = new T.Mesh(g, mat); m.receiveShadow = true; this.scene.add(m);
        this.roads.push(pts);
        for (let c = 0; c < 4; c++) {
          const car = new T.Mesh(new T.BoxGeometry(1.9, 1.5, 4.4), pm([0xb22222, 0xdddddd, 0x223355, 0x2e2e2e, 0x6b7a3a][(c + ti) % 5]));
          const lights = new T.Mesh(new T.BoxGeometry(1.6, 0.3, 0.1), new T.MeshBasicMaterial({ color: 0xfff6d0 })); lights.position.set(0, 0, -2.25); car.add(lights);
          this.scene.add(car); this.cars.push({ mesh: car, road: pts, t: Math.random() * (pts.length - 1), v: (Math.random() < 0.5 ? 1 : -1) * (0.25 + Math.random() * 0.2), side: 0 });
        }
      });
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
      const g = new T.Group(), yel = new T.MeshBasicMaterial({ color: 0xf2c22e });
      const z0 = W.RUNWAY.south - 330;
      [[0, -60, 0.8, 140], [-12, -60, 0.6, 140], [12, -60, 0.6, 140]].forEach(p => { const m = new T.Mesh(new T.PlaneGeometry(p[2], p[3]), yel); m.rotation.x = -Math.PI / 2; m.position.set(p[0], W.RUNWAY.elev + 0.29, z0 + p[1]); g.add(m); });
      for (let i = 0; i < 3; i++) { const w = new T.Mesh(new T.PlaneGeometry(26, 0.5), yel); w.rotation.x = -Math.PI / 2; w.position.set(0, W.RUNWAY.elev + 0.3, z0 - i * 12); g.add(w); }
      this.scene.add(g);
      this.fclp = { z0 };
    }
    buildClouds() {
      this.clouds = new T.Group();
      const m = new T.MeshLambertMaterial({ color: this.night ? 0x1c2230 : 0xffffff, emissive: this.night ? 0x05070a : 0x9aa4ae, transparent: true, opacity: 0.82, depthWrite: false });
      const geo = new T.IcosahedronGeometry(1, 2);
      for (let i = 0; i < 45; i++) {
        const c = new T.Group();
        const n = 3 + Math.floor(Math.random() * 4);
        for (let j = 0; j < n; j++) { const p = new T.Mesh(geo, m); const s = 250 + Math.random() * 350; p.scale.set(s * 1.6, s * 0.45, s); p.position.set((Math.random() - 0.5) * 900, Math.random() * 80, (Math.random() - 0.5) * 600); c.add(p); }
        c.position.set((Math.random() - 0.5) * 60000, 2200 + Math.random() * 1800, (Math.random() - 0.5) * 60000);
        this.clouds.add(c);
      }
      this.scene.add(this.clouds);
    }
    addCarrier(cfg) {
      this.carrier = new Carrier(this.scene, cfg, 32000, 4000);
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
      const th = W.terrainHeight(x, z);
      if (th < 0) return { type: 'water', h: 0, vel: null };
      return { type: 'terrain', h: th, vel: null };
    }
    groundHeight(x, z) { return Math.max(0, W.terrainHeight(x, z)); }
    update(dt, camPos, plane) {
      this.terrain.update(camPos.x, camPos.z);
      this.sky.position.copy(camPos); if (this.stars) this.stars.position.copy(camPos);
      this.water.position.set(Math.round(camPos.x / 1000) * 1000, 0, Math.round(camPos.z / 1000) * 1000);
      // fog grows with altitude so high flights can see further
      const alt = Math.max(0, camPos.y);
      this.scene.fog.near = 2000 + alt * 0.6; this.scene.fog.far = 24000 + alt * 2.2;
      this.clouds.children.forEach(c => {
        if (c.position.x - camPos.x > 30000) c.position.x -= 60000; else if (camPos.x - c.position.x > 30000) c.position.x += 60000;
        if (c.position.z - camPos.z > 30000) c.position.z -= 60000; else if (camPos.z - c.position.z > 30000) c.position.z += 60000;
      });
      if (this.carrier) this.carrier.update(dt);
      if (plane && this.sun.castShadow) {
        const L = plane.model.userData.length || 15, ext = Math.max(40, L * 1.6);
        this.sun.position.copy(plane.pos).addScaledVector(this.sunDir, 600); this.sun.target.position.copy(plane.pos);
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
        this.papi.forEach((p, i) => p.material.color.setHex(ang > th[3 - i] ? 0xffffff : 0xff2020));
      }
      for (let i = this.effects.length - 1; i >= 0; i--) {
        const e = this.effects[i]; e.t += dt;
        const k = e.t / e.life;
        if (k >= 1) { this.scene.remove(e.mesh); this.effects.splice(i, 1); continue; }
        e.mesh.scale.setScalar(e.size * (0.3 + k * e.grow));
        e.mesh.material.opacity = (1 - k) * e.op;
        if (e.rise) e.mesh.position.y += e.rise * dt;
      }
    }
    explosion(pos, size) {
      size = size || 1;
      const add = (col, life, s, grow, op, rise) => {
        const m = new T.Mesh(new T.SphereGeometry(1, 10, 8), new T.MeshBasicMaterial({ color: col, transparent: true, opacity: op, depthWrite: false }));
        m.position.copy(pos); this.scene.add(m); this.effects.push({ mesh: m, t: 0, life, size: s * size, grow, op, rise });
      };
      add(0xffb347, 0.9, 14, 2.2, 0.95, 0);
      add(0xff5a1f, 0.6, 9, 2.0, 0.9, 0);
      add(0x333333, 4.0, 14, 3.0, 0.7, 6);
    }
    puff(pos, col, size, life) {
      const m = new T.Mesh(new T.SphereGeometry(1, 6, 4), new T.MeshBasicMaterial({ color: col || 0xdddddd, transparent: true, opacity: 0.6, depthWrite: false }));
      m.position.copy(pos); this.scene.add(m); this.effects.push({ mesh: m, t: 0, life: life || 2.5, size: size || 3, grow: 2.5, op: 0.6, rise: 0 });
    }
    add(obj) { this.scene.add(obj); this.objects.push(obj); return obj; }
    dispose() {
      this.terrain.dispose();
      this.scene.traverse(o => { if (o.geometry && o.geometry.dispose) o.geometry.dispose(); });
    }
  }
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
    if (nightGlow) { const l = new T.PointLight(0xff8844, 2, 200); l.position.y = 8; g.add(l); }
    return g;
  };
})();

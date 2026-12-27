// Imported glTF aircraft (Sketchfab, see the credits screen). Each file is normalised once at load:
// nose to -Z, real length, origin at the centre of the airframe with the wheels gearH below it.
// Wingtips, nozzles, landing gear, propellers and the pilot's eye point are found from the geometry
// (with per-model corrections), then W.buildAircraft uses the model instead of the built-in shapes.
'use strict';
(function () {
  const W = window.WOS;
  const T = THREE;

  // nose: direction of the nose in the file. len: real length in metres. ids: game aircraft using it.
  // eye: optional [x, y, z] correction to the automatic eye point (metres, after normalising).
  // noz: optional nozzle list [[x, y, z, r], ...] (metres, after normalising); otherwise automatic.
  const CFG = {
    T6: { nose: '-x', len: 10.16, ids: ['T6A', 'T6B', 'TEXANT1']  , pit: 1, eyeAt: [0, 0.85, -1.5] },
    PREFECT: { nose: '+z', len: 9.1, ids: ['PREFECT', 'PREFECTI'] },
    PC7: { nose: '-x', len: 9.78, ids: ['PC7']  , pit: 1, eyeAt: [0, 0.85, -1.0] },
    T45: { nose: '-x', len: 11.99, ids: ['T45', 'T45I'] , pit: 1 },
    T38: { nose: '-x', len: 14.14, ids: ['T38', 'T38I'] , noz: [[0.25,-0.11,7.0,0.22],[-0.25,-0.11,7.0,0.22]] , pit: 1 },
    YAK130: { nose: '+z', len: 11.49, ids: ['YAK130', 'YAK130I', 'YAK130N'] , gen: [0, -0.02, -3.3] },
    F16: { nose: '+z', len: 15.06, ids: ['F16'] , noz: [[0,0.14,7.2,0.55]]  , gen: [0, 0.3, -3.55] },
    FA18: { nose: '+x', len: 18.31, ids: ['FA18E', 'EA18G'] , noz: [[0.6,-0.78,8.3,0.45],[-0.6,-0.78,8.3,0.45]]  , pit: 1 },
    F35: { nose: '+z', len: 15.6, ids: ['F35A', 'F35B', 'F35C', 'F35BRN'] , noz: [[0,0,7.3,0.6]] , gen: [0, 0.42, -4.3] },
    SU30: { nose: '+x', len: 21.9, ids: ['SU30MKI', 'SU30SM', 'SU30SMN'] , noz: [[1.37,-1.2,9.7,0.55],[-1.37,-1.2,9.7,0.55]]  },
    SU35: { nose: '+x', len: 21.9, ids: ['SU35S', 'SU33'] , noz: [[1.18,-0.45,9.0,0.55],[-1.18,-0.45,9.0,0.55]]  },
    RAFALE: { nose: '-x', len: 15.27, ids: ['RAFALE', 'RAFALEM'] , noz: [[0.51,-1.0,6.6,0.4],[-0.51,-1.0,6.6,0.4]]  },
    F22: { nose: '-z', len: 18.92, ids: ['F22'] , noz: [[0.62,0,7.8,0.42],[-0.62,0,7.8,0.42]] , pit: 1 },
    F15: { nose: '+z', len: 19.43, ids: ['F15E', 'F15EX'] , noz: [[0.75,-0.22,9.4,0.48],[-0.75,-0.22,9.4,0.48]]  },
    MIG29: { nose: '+x', len: 17.37, ids: ['MIG29UPG', 'MIG29K', 'MIG29KR'] , noz: [[0.87,-0.39,7.2,0.46],[-0.87,-0.39,7.2,0.46]]  , pit: 1, eyeAt: [0, 0.86, -3.05] },
    M2000: { nose: '-x', len: 14.36, ids: ['M2000'] , noz: [[0,-0.15,7.3,0.48]]  , pit: 1, eyeAt: [0, 0.55, -2.5] },
    TYPHOON: { nose: '+x', len: 15.96, ids: ['TYPHOON'] , noz: [[0.5,-0.17,7.0,0.33],[-0.5,-0.17,7.0,0.33]]  },
    SR71: { nose: 'pca', hint: [-0.73, 0, -0.68], len: 32.74, ids: ['SR71'] , noz: [[4.45,0,16.0,0.62],[-4.45,0,16.0,0.62]] },
    SU57: { nose: '+z', len: 20.1, ids: ['SU57'] , noz: [[1.42,0.26,8.7,0.52],[-1.42,0.26,8.7,0.52]]  , pit: 1, eyeAt: [0, 1.35, -4.3] },
    HAWKT1: { nose: '+z', len: 11.96, ids: ['HAWK132', 'HAWKT2', 'HAWKI', 'HAWKIN', 'HAWKT2I', 'HAWKRN'] },
    JAGUAR: { nose: '-x', len: 16.83, ids: ['JAGUAR'], noz: [[0.46, -0.14, 5.9, 0.38], [-0.46, -0.14, 5.9, 0.38]] },
    SU25: { nose: '-z', len: 15.53, ids: ['SU25'], gen: [0, 0.6, -4.2] },
    TU160: { nose: '+z', len: 54.1, ids: ['TU160'], noz: [[4.0, -2.6, 12, 0.6], [5.8, -2.6, 12, 0.6], [-4.0, -2.6, 12, 0.6], [-5.8, -2.6, 12, 0.6]] },
    C17: { nose: 'pca', hint: [-0.7, 0, 0.7], yawAdd: Math.PI / 2, len: 53.04, ids: ['C17', 'C17IN', 'C17UK'] },
    C130: { nose: 'pca', hint: [-0.7, 0, 0.7], yawAdd: Math.PI / 2, len: 29.79, ids: ['C130J', 'C130JIN'], gen: [-0.5, -0.3, -12.9] },
    F14: { nose: 'pca', hint: [-0.7, 0, 0.7], len: 19.1, ids: ['F14D'], gen: [0, 1.35, -4.35], noz: [[1.5, 0, 9.2, 0.6], [-1.5, 0, 9.2, 0.6]] },
    TEJAS: { nose: '+z', len: 13.2, ids: ['TEJAS'], noz: [[0, 0.05, 6.5, 0.42]] },
    IL78: { nose: '-z', len: 46.6, ids: ['IL78', 'IL78RU', 'IL76', 'IL76RU'] },
    // KC135: its lettering is modelled into the airframe and cannot be removed; uses the built-in shape
    MIG21: { nose: '-x', len: 14.7, ids: ['MIG21'], gen: [0, 0.8, -3.6], noz: [[0, 0.03, 6.2, 0.4]] },
    A10: { nose: '+z', len: 16.26, ids: ['A10'], pit: 1, eyeAt: [0, 1.38, -4.7] },
  };
  W.GLTF_CFG = CFG;
  const BY_ID = {}; Object.keys(CFG).forEach(k => CFG[k].ids.forEach(id => { BY_ID[id] = k; }));
  const TPL = W.GLTF = {};
  W.MODEL_CREDITS = [];

  const YAW = { '-z': 0, '+z': Math.PI, '+x': Math.PI / 2, '-x': -Math.PI / 2 };
  function meshVerts(root, fn) {
    const v = new T.Vector3();
    root.traverse(o => {
      if (!o.isMesh || !o.geometry.attributes.position) return;
      const p = o.geometry.attributes.position, step = Math.max(1, Math.floor(p.count / 4000));
      for (let i = 0; i < p.count; i += step) { v.fromBufferAttribute(p, i).applyMatrix4(o.matrixWorld); fn(v, o); }
    });
  }
  function normalise(scene, cfg, ac) {
    const inner = new T.Group(); inner.add(scene);
    let yaw = YAW[cfg.nose];
    if (cfg.nose === 'pca') {
      // principal horizontal axis of the airframe, signed by the hint
      scene.updateMatrixWorld(true);
      let n = 0, mx = 0, mz = 0, sxx = 0, szz = 0, sxz = 0;
      meshVerts(scene, v => { n++; mx += v.x; mz += v.z; });
      mx /= n; mz /= n;
      meshVerts(scene, v => { const dx = v.x - mx, dz = v.z - mz; sxx += dx * dx; szz += dz * dz; sxz += dx * dz; });
      const ang = 0.5 * Math.atan2(2 * sxz, sxx - szz); let d = new T.Vector3(Math.cos(ang), 0, Math.sin(ang));
      if (d.x * cfg.hint[0] + d.z * cfg.hint[2] < 0) d.negate();
      yaw = Math.atan2(d.x, -d.z); // rotation about Y that takes d to -Z
    }
    inner.rotation.y = yaw + (cfg.yawAdd || 0);
    const outer = new T.Group(); outer.add(inner);
    outer.updateMatrixWorld(true);
    let bb = new T.Box3().setFromObject(inner);
    const s = cfg.len / Math.max(0.01, bb.max.z - bb.min.z);
    inner.scale.setScalar(s); inner.updateMatrixWorld(true);
    bb = new T.Box3().setFromObject(inner);
    const h = bb.max.y - bb.min.y;
    inner.position.set(-(bb.min.x + bb.max.x) / 2, -(bb.min.y + h * 0.42), -(bb.min.z + bb.max.z) / 2);
    outer.updateMatrixWorld(true);
    bb = new T.Box3().setFromObject(inner);
    return { root: outer, bb };
  }
  function analyse(root, bb, cfg, key) {
    const L = bb.max.z - bb.min.z, H = bb.max.y - bb.min.y, span = bb.max.x - bb.min.x;
    const meta = { gear: [], gearUp: [], props: [], glass: [], plumes: [] };
    const named = (o, re) => { for (let p = o; p; p = p.parent) if (re.test(p.name || '')) return true; return false; };
    root.updateMatrixWorld(true);
    root.traverse(o => {
      if (!o.isMesh) return;
      const mats = Array.isArray(o.material) ? o.material : [o.material];
      const mname = mats.map(m => m.name || '').join(' ');
      if (/plume/i.test(mname)) { meta.plumes.push(o); return; }
      const b = new T.Box3().setFromObject(o);
      const isGlass = mats.some(m => m.transparent || (m.transmission || 0) > 0 || /glass|canop/i.test(m.name || ''));
      const gc = b.getCenter(new T.Vector3());
      if (isGlass && b.max.y > bb.min.y + H * 0.45 && gc.z < bb.min.z + L * 0.6 && Math.abs(gc.x) < span * 0.08 && b.max.y < bb.min.y + H * 0.85) meta.glass.push(b);
      if (named(o, /gear_?up/i)) { meta.gearUp.push(o); return; }
      const gearName = named(o, /gear|wheel|tire|tyre|strut|landing_?leg/i) && !named(o, /door/i);
      const low = b.min.y < bb.min.y + H * 0.05 && (b.max.y - b.min.y) < H * 0.5 && Math.max(b.max.x - b.min.x, b.max.z - b.min.z) < L * 0.3;
      if (gearName || low) meta.gear.push(o);
      if (W.AC && cfg.prop) {
        const c = b.getCenter(new T.Vector3());
        if (c.z < bb.min.z + L * 0.07 && (b.max.x - b.min.x) > span * 0.12 && (b.max.z - b.min.z) < L * 0.06) meta.props.push(o);
      }
    });
    // wingtips: outermost vertices on each side
    const tipR = new T.Vector3(), tipL = new T.Vector3(); let nR = 0, nL = 0;
    meshVerts(root, v => { if (v.x > bb.max.x - span * 0.015) { tipR.add(v); nR++; } if (v.x < bb.min.x + span * 0.015) { tipL.add(v); nL++; } });
    meta.tips = [nR ? tipR.multiplyScalar(1 / nR) : new T.Vector3(span / 2, 0, 0), nL ? tipL.multiplyScalar(1 / nL) : new T.Vector3(-span / 2, 0, 0)];
    // eye point: inside the canopy, front seat
    if (meta.glass.length) {
      const gb = new T.Box3(); meta.glass.forEach(b => { if (Math.abs((b.min.x + b.max.x) / 2) < span * 0.1) gb.union(b); });
      if (!gb.isEmpty()) { const gl = gb.max.z - gb.min.z; meta.eye = new T.Vector3(0, gb.min.y + (gb.max.y - gb.min.y) * 0.66, gb.min.z + Math.min(gl * 0.45, 1.4)); }
    }
    if (cfg.eye && meta.eye) meta.eye.add(new T.Vector3().fromArray(cfg.eye));
    if (cfg.eyeAt) meta.eye = new T.Vector3().fromArray(cfg.eyeAt);
    // nozzles: rear-most part of the fuselage
    if (cfg.noz) meta.noz = cfg.noz.map(a => ({ x: a[0], y: a[1], z: a[2], r: a[3] }));
    else {
      // the rear-most part of the fuselage core (tails and stabilisers are outside |x| < 12% span or above 60% height)
      const core = []; let zc = -1e9;
      meshVerts(root, v => { if (Math.abs(v.x) < span * 0.12 && v.y < bb.min.y + H * 0.6 && v.y > bb.min.y + H * 0.15) { core.push(v.clone()); zc = Math.max(zc, v.z); } });
      const pts = core.filter(v => v.z > zc - Math.max(0.5, L * 0.03));
      const side = sx => { const q = pts.filter(p => sx === 0 || Math.sign(p.x) === sx); if (!q.length) return null; const c = new T.Vector3(); q.forEach(p => c.add(p)); c.multiplyScalar(1 / q.length); let r = 0; q.forEach(p => { r = Math.max(r, Math.hypot(p.x - c.x, p.y - c.y)); }); return { x: c.x, y: c.y, z: Math.max(...q.map(p => p.z)) - 0.2, r: Math.min(Math.max(r * 0.8, 0.25), 0.8) }; };
      meta.autoNoz = { one: side(0), two: [side(1), side(-1)].filter(Boolean) };
    }
    meta.length = L; meta.span = span; meta.height = H; meta.gearH = -bb.min.y;
    return meta;
  }

  // Propeller blades and spinner are usually merged into the airframe mesh: cut the triangles in front of the
  // cowling out into their own mesh so they can spin. The cut sits just behind the blade disc.
  function splitProp(root, bb) {
    root.updateMatrixWorld(true);
    const inv = new T.Matrix4(), v = new T.Vector3(), bins = new Float32Array(40), z0 = bb.min.z, BIN = 0.04;
    const yc = (() => { let s = 0, n = 0; meshVerts(root, p => { if (p.z < z0 + 0.12) { s += p.y; n++; } }); return n ? s / n : 0; })();
    meshVerts(root, p => { const i = Math.floor((p.z - z0) / BIN); if (i >= 0 && i < 40) bins[i] = Math.max(bins[i], Math.hypot(p.x, p.y - yc)); });
    let i0 = -1, i1 = -1;
    for (let i = 0; i < 40; i++) { if (bins[i] > 0.75) { if (i0 < 0) i0 = i; i1 = i; } else if (i0 >= 0) break; }
    if (i0 < 0) return null;
    const zCut = z0 + (i1 + 1) * BIN + 0.02;
    const pos = [], nor = [], uv = []; let mat = null, rMax = 0;
    const meshes = []; root.traverse(o => { if (o.isMesh && !(o.material && o.material.transparent)) meshes.push(o); });
    meshes.forEach(o => {
      const gm = o.geometry, P = gm.attributes.position, N = gm.attributes.normal, U = gm.attributes.uv;
      const idx = gm.index ? gm.index.array : null, tri = idx ? idx.length / 3 : P.count / 3;
      const keep = [], wp = [];
      const nm = new T.Matrix3().getNormalMatrix(o.matrixWorld);
      const vz = new Float32Array(P.count);
      for (let k = 0; k < P.count; k++) { v.fromBufferAttribute(P, k).applyMatrix4(o.matrixWorld); vz[k] = v.z; }
      let moved = 0;
      for (let t = 0; t < tri; t++) {
        const a = idx ? idx[t * 3] : t * 3, b = idx ? idx[t * 3 + 1] : t * 3 + 1, c = idx ? idx[t * 3 + 2] : t * 3 + 2;
        if (vz[a] < zCut && vz[b] < zCut && vz[c] < zCut) {
          [a, b, c].forEach(k => {
            v.fromBufferAttribute(P, k).applyMatrix4(o.matrixWorld); pos.push(v.x, v.y, v.z); rMax = Math.max(rMax, Math.hypot(v.x, v.y - yc));
            if (N) { v.fromBufferAttribute(N, k).applyMatrix3(nm).normalize(); nor.push(v.x, v.y, v.z); } else nor.push(0, 0, -1);
            if (U) uv.push(U.getX(k), U.getY(k)); else uv.push(0, 0);
          });
          moved++; if (!mat) mat = o.material;
        } else keep.push(a, b, c);
      }
      if (!moved) return;
      const ng = gm.clone(); ng.setIndex(keep); if (!gm.index) { /* non-indexed source: indices over its vertices */ }
      ng.computeBoundingBox(); ng.computeBoundingSphere(); o.geometry = ng;
    });
    if (!pos.length) return null;
    const pg = new T.BufferGeometry();
    pg.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); pg.setAttribute('normal', new T.Float32BufferAttribute(nor, 3)); pg.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
    const pm = new T.Mesh(pg, mat); pm.name = 'prop_split'; pm.castShadow = true;
    // centre the blades on the spin axis so the pivot in buildGltfAircraft turns them about it
    pg.translate(0, -yc, 0); pm.position.set(0, yc, 0);
    root.add(pm);
    // blur disc, shown while the engine turns fast
    const disc = new T.Mesh(new T.CircleGeometry(rMax, 40), new T.MeshBasicMaterial({ color: 0x202020, transparent: true, opacity: 0.22, depthWrite: false, side: T.DoubleSide }));
    disc.position.set(0, yc, z0 + (i0 + i1 + 1) * BIN / 2); disc.name = 'prop_disc'; root.add(disc);
    return { mesh: pm, disc };
  }

  // Landing gear merged into the airframe mesh: the triangles near the ground that belong to parts
  // touching the ground (wheels and the lower legs, not tanks or bombs) are cut out into a mesh that
  // can be hidden when the gear is up.
  function splitGear(root, bb, cutH) {
    root.updateMatrixWorld(true);
    const y0 = bb.min.y, yCut = y0 + cutH, v = new T.Vector3();
    const out = [];
    const meshes = []; root.traverse(o => { if (o.isMesh && o.name !== 'prop_split' && o.name !== 'prop_disc' && !(o.material && o.material.transparent)) meshes.push(o); });
    meshes.forEach(o => {
      const gm = o.geometry, P = gm.attributes.position; if (!P) return;
      const idx = gm.index ? gm.index.array : null, tri = idx ? idx.length / 3 : P.count / 3;
      const wy = new Float32Array(P.count), key = new Array(P.count);
      for (let k = 0; k < P.count; k++) { v.fromBufferAttribute(P, k).applyMatrix4(o.matrixWorld); wy[k] = v.y; key[k] = Math.round(v.x * 200) + ',' + Math.round(v.y * 200) + ',' + Math.round(v.z * 200); }
      const cand = [];
      for (let t = 0; t < tri; t++) { const a = idx ? idx[t * 3] : t * 3, b = idx ? idx[t * 3 + 1] : t * 3 + 1, c = idx ? idx[t * 3 + 2] : t * 3 + 2; if (wy[a] < yCut && wy[b] < yCut && wy[c] < yCut) cand.push(t); }
      if (!cand.length) return;
      // connected components over shared positions
      const id = new Map(), par = [];
      const find = x => { while (par[x] !== x) { par[x] = par[par[x]]; x = par[x]; } return x; };
      const node = k => { let n = id.get(k); if (n === undefined) { n = par.length; par.push(n); id.set(k, n); } return n; };
      const triN = cand.map(t => { const vs = [0, 1, 2].map(j => idx ? idx[t * 3 + j] : t * 3 + j); const ns = vs.map(x => node(key[x])); par[find(ns[1])] = find(ns[0]); par[find(ns[2])] = find(ns[0]); return { t, vs, n: ns[0] }; });
      const minY = new Map();
      triN.forEach(q => { const r = find(q.n); const m = Math.min(wy[q.vs[0]], wy[q.vs[1]], wy[q.vs[2]]); minY.set(r, Math.min(minY.has(r) ? minY.get(r) : 1e9, m)); });
      const take = new Set(); triN.forEach(q => { if (minY.get(find(q.n)) < y0 + 0.12) take.add(q.t); });
      if (!take.size) return;
      const keep = [], gi = [];
      for (let t = 0; t < tri; t++) { const a = idx ? idx[t * 3] : t * 3, b = idx ? idx[t * 3 + 1] : t * 3 + 1, c = idx ? idx[t * 3 + 2] : t * 3 + 2; (take.has(t) ? gi : keep).push(a, b, c); }
      const ng = gm.clone(); ng.setIndex(keep); ng.computeBoundingSphere(); o.geometry = ng;
      const gg = gm.clone(); gg.setIndex(gi); gg.computeBoundingSphere();
      const gmesh = new T.Mesh(gg, o.material); gmesh.name = 'gear_split'; gmesh.castShadow = true; gmesh.receiveShadow = true;
      o.add(gmesh); // same local frame as its source mesh
      out.push(gmesh);
    });
    return out;
  }

  W.loadModels = async function (onProgress) {
    if (!window.wosAPI || !window.wosAPI.model || !T.GLTFLoader) return;
    const loader = new T.GLTFLoader(), keys = Object.keys(CFG);
    for (let i = 0; i < keys.length; i++) {
      const k = keys[i]; if (TPL[k]) continue;
      try {
        if (onProgress) onProgress(i, keys.length, k);
        const u8 = await window.wosAPI.model(k + '.glb'); if (!u8) continue;
        const buf = u8.buffer.slice(u8.byteOffset, u8.byteOffset + u8.byteLength);
        const g = await new Promise((res, rej) => loader.parse(buf, '', res, rej));
        const cfg = Object.assign({}, CFG[k], { prop: CFG[k].ids.some(id => W.AC[id] && W.AC[id].prop && !(W.AC[id].engines > 1)) });
        g.scene.traverse(o => {
          if (!o.isMesh) return;
          const ms = Array.isArray(o.material) ? o.material : [o.material];
          ms.forEach(m => { if (m.map) m.map.anisotropy = 4; if (m.transparent) m.depthWrite = false; m.needsUpdate = true; });
          o.castShadow = !ms.some(m => m.transparent); o.receiveShadow = true; o.frustumCulled = true;
        });
        const { root, bb } = normalise(g.scene, cfg);
        const pr = cfg.prop ? splitProp(root, bb) : null;
        const meta = analyse(root, bb, cfg, k);
        if (pr) { meta.props = [pr.mesh]; meta.disc = pr.disc; }
        const named = meta.gear.filter(o => /gear|wheel|tire|tyre|strut|landing/i.test(o.name || ''));
        if (named.length < 3) { const sg = splitGear(root, bb, cfg.gearCut || (cfg.prop ? 0.55 : 0.75)); if (sg.length) meta.gear = meta.gear.concat(sg); }
        meta.plumes.forEach(o => { o.visible = false; });
        const hp = W.gltfHardpoints ? W.gltfHardpoints(root, bb, meta.tips) : null;
        if (!/^(F22|F35|SU57|SR71)$/.test(k)) meta.slots = hp;
        meta.decal = hp && hp.find(q => q.frac <= 0.75) || (hp && hp[0]);
        TPL[k] = { root, meta, cfg };
        const ex = (g.asset && g.asset.extras) || {};
        W.MODEL_CREDITS.push({ key: k, title: ex.title || k, author: ex.author || '', license: ex.license || '', source: ex.source || '' });
      } catch (e) { console.error('model ' + k, e); }
    }
  };
  W.hasGltf = id => !!TPL[BY_ID[id]];
  W.gltfKey = id => BY_ID[id];

  // Clone a model and attach the game's parts (plumes, lights, gear switch, trails, eye point)
  // paint tint per fictional nation (the models were repainted neutral grey)
  const TINT = { aur: [0.86, 0.9, 1.0], tam: [1.0, 0.95, 0.84], wes: [0.86, 0.95, 0.88], dro: [0.92, 0.95, 1.04] };
  const tintCache = {};
  W.buildGltfAircraft = function (ac, ins) {
    const t = TPL[BY_ID[ac.id]]; if (!t) return null;
    const grp = new T.Group();
    const m = t.root.clone(true); grp.add(m);
    const meta = t.meta;
    const tint = TINT[ins];
    if (tint) m.traverse(o => {
      if (!o.isMesh || !o.material || o.material.transparent || /glass|canop/i.test(o.material.name || '')) return;
      const key = o.material.uuid + ins;
      if (!tintCache[key]) { const c = o.material.clone(); c.color.multiply(new T.Color(tint[0], tint[1], tint[2])); tintCache[key] = c; }
      o.material = tintCache[key];
    });
    // the nation's insignia on the upper wings and the fuselage sides
    if (ins && W.insigniaMaterial && meta.decal) {
      const d = meta.decal, sz = Math.min(2.2, Math.max(0.6, d.chord * 0.45)), im = W.insigniaMaterial(ins);
      [1, -1].forEach(sx => { const p = new T.Mesh(new T.PlaneGeometry(sz, sz), im); p.rotation.x = -Math.PI / 2; p.position.set(sx * d.x, d.y + 0.1 + d.chord * 0.035 + 0.03, d.z); p.renderOrder = 3; grp.add(p); });
    }
    // map the template's special meshes to the clone (same traversal order)
    const srcList = [], dstList = [];
    t.root.traverse(o => srcList.push(o)); m.traverse(o => dstList.push(o));
    const map = o => dstList[srcList.indexOf(o)];
    const gear = meta.gear.map(map).filter(Boolean), up = meta.gearUp.map(map).filter(Boolean);
    up.forEach(o => { o.visible = false; });
    let gv = true;
    // the gear disappears a few seconds after it is selected up (retraction time) and reappears quickly
    let want = true, since = 0;
    const apply = v => { gv = v; gear.forEach(o => { o.visible = v; }); up.forEach(o => { o.visible = !v; }); };
    grp.userData.gear = {
      get visible() { return gv; },
      set visible(v) {
        const now = performance.now();
        if (v !== want) { want = v; since = now; }
        if (gv !== want && (now - since > (want ? 600 : 3200) || grp.userData.gearInstant)) apply(want);
      },
      snap(v) { want = v; apply(v); }
    };
    // propellers spin about the nose axis
    const props = [];
    grp.updateMatrixWorld(true);
    meta.props.map(map).filter(Boolean).forEach(o => {
      const b = new T.Box3().setFromObject(o), c = b.getCenter(new T.Vector3());
      const piv = new T.Group(); piv.position.set(0, c.y, c.z); grp.add(piv); piv.updateMatrixWorld(true);
      piv.attach(o); props.push(piv);
    });
    if (props.length) grp.userData.props = props;
    if (meta.disc) { const d = map(meta.disc); if (d) grp.userData.propDisc = d; }
    // afterburner plumes
    if (ac.ab) {
      const list = meta.noz || (ac.engines >= 2 && meta.autoNoz.two.length === 2 ? meta.autoNoz.two : (meta.autoNoz.one ? [meta.autoNoz.one] : []));
      list.forEach(n => {
        const fg = new T.Group(); fg.add(W.makePlume(n.r)); fg.position.set(n.x, n.y, n.z); fg.visible = false; fg.userData.r = n.r;
        grp.userData.flames = grp.userData.flames || []; grp.userData.flames.push(fg); grp.add(fg);
      });
    }
    // navigation lights at the tips and a beacon on the spine
    const lamp = c => new T.Mesh(new T.SphereGeometry(0.08, 8, 6), new T.MeshBasicMaterial({ color: new T.Color(c).multiplyScalar(3) }));
    const g = lamp(0x30ff60); g.position.copy(meta.tips[0]); grp.add(g);
    const r = lamp(0xff3030); r.position.copy(meta.tips[1]); grp.add(r);
    const bc = lamp(0xff2020); bc.position.set(0, meta.height * 0.3, meta.length * 0.1); grp.add(bc); grp.userData.beacon = bc;
    grp.userData.tips = meta.tips.map(v => v.clone());
    const tz = (meta.tips[0].z + meta.tips[1].z) / 2;
    grp.userData.vapor = { z: tz - meta.length * 0.12, y: 0, r: Math.max(meta.span * 0.36, 1.5) };
    grp.userData.length = meta.length; grp.userData.span = meta.span; grp.userData.gearH = meta.gearH;
    grp.userData.stores = (meta.slots && (ac.aam || ac.bombs) && W.hangStores) ? W.hangStores(grp, ac, meta.slots) : { aam: [], bomb: [] };
    if (meta.eye) grp.userData.eye = meta.eye.clone();
    grp.userData.cockpit = !!(CFG[BY_ID[ac.id]].pit && meta.eye);
    if (CFG[BY_ID[ac.id]].gen) grp.userData.genEyeCfg = new T.Vector3().fromArray(CFG[BY_ID[ac.id]].gen);
    grp.userData.gltf = BY_ID[ac.id];
    return grp;
  };
})();

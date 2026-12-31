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
    PREFECT: { nose: '+z', len: 9.1, ids: ['PREFECT', 'PREFECTI'] , surf: ['ail', 'stab', 'rud'], gearExtra: [[1.15, 1.95, -1.2, -0.12, -1.65, -0.45], [-1.95, -1.15, -1.2, -0.12, -1.65, -0.45], [-0.35, 0.35, -1.2, -0.4, -3.6, -2.5]] },
    PC7: { nose: '-x', len: 9.78, ids: ['PC7']  , pit: 1, eyeAt: [0, 0.85, -1.0] },
    T45: { nose: '-x', len: 11.99, ids: ['T45', 'T45I'] , pit: 1 },
    T38: { nose: '-x', len: 14.14, ids: ['T38', 'T38I'] , noz: [[0.25,-0.11,7.0,0.22],[-0.25,-0.11,7.0,0.22]] , pit: 1 , surf: ['stab'] },
    YAK130: { nose: '+z', len: 11.49, ids: ['YAK130', 'YAK130I', 'YAK130N'] , gen: [0, -0.02, -3.3], pg: { nose: 0.24, main: 0.6, half: 1.25 } },
    F16: { nose: '+z', len: 15.06, ids: ['F16'] , noz: [[0,0.14,7.2,0.55]]  , gen: [0, 0.3, -3.55], pg: { nose: 0.29, main: 0.57, half: 1.18 } , surf: ['stab'] },
    FA18: { nose: '+x', len: 18.31, ids: ['FA18E', 'EA18G'] , noz: [[0.6,-0.78,8.3,0.45],[-0.6,-0.78,8.3,0.45]]  , pit: 1, pg: { nose: 0.22, main: 0.6, half: 1.6, twinNose: 1 } , surf: ['rud'] },
    F35: { nose: '+z', len: 15.6, ids: ['F35A', 'F35B', 'F35C', 'F35BRN'] , noz: [[0,0,7.3,0.6]] , gen: [0, 0.42, -4.3], pg: { nose: 0.27, main: 0.6, half: 1.7 } , surf: ['stab'] },
    SU30: { nose: '+x', len: 21.9, ids: ['SU30MKI', 'SU30SM', 'SU30SMN'] , noz: [[1.37,-1.2,9.7,0.55],[-1.37,-1.2,9.7,0.55]], pg: { nose: 0.27, main: 0.6, half: 2.2, twinNose: 1 } , surf: ['ail'] },
    SU35: { nose: '+x', len: 21.9, ids: ['SU35S', 'SU33'] , noz: [[1.18,-0.45,9.0,0.55],[-1.18,-0.45,9.0,0.55]], pg: { nose: 0.27, main: 0.6, half: 2.2, twinNose: 1 } , surf: ['ail', 'rud'] },
    RAFALE: { nose: '-x', len: 15.27, ids: ['RAFALE', 'RAFALEM'] , noz: [[0.51,-1.0,6.6,0.4],[-0.51,-1.0,6.6,0.4]], pg: { nose: 0.24, main: 0.6, half: 1.35, twinNose: 1 } , surf: ['rud'] },
    F22: { nose: '-z', len: 18.92, ids: ['F22'] , noz: [[0.62,0,7.8,0.42],[-0.62,0,7.8,0.42]] , pit: 1 , surf: ['ail', 'flp'] },
    F15: { nose: '+z', len: 19.43, ids: ['F15E', 'F15EX'] , noz: [[0.75,-0.22,9.4,0.48],[-0.75,-0.22,9.4,0.48]], fold: [{ box: [1.3, 0.3, 4, -0.8, 2.3], minTop: 1.0, hinge: [0.62, -0.52], angle: 0.714, brake: true }] , surf: ['stab'] },
    MIG29: { nose: '+x', len: 17.37, ids: ['MIG29UPG', 'MIG29K', 'MIG29KR'] , noz: [[0.87,-0.39,7.2,0.46],[-0.87,-0.39,7.2,0.46]]  , pit: 1, eyeAt: [0, 0.86, -3.05] , tailMax: 1.1 },
    M2000: { nose: '-x', len: 14.36, ids: ['M2000'] , noz: [[0,-0.15,7.3,0.48]]  , pit: 1, eyeAt: [0, 0.55, -2.5] , surf: ['rud'] },
    TYPHOON: { nose: '+x', len: 15.96, ids: ['TYPHOON'] , gearExtra: [[1.3, 2.6, -2.6, -0.62, 0.5, 2.7], [-2.6, -1.3, -2.6, -0.62, 0.5, 2.7]], noz: [[0.5,-0.17,7.0,0.33],[-0.5,-0.17,7.0,0.33]]  },
    SR71: { nose: 'pca', hint: [-0.73, 0, -0.68], len: 32.74, ids: ['SR71'] , gearExtra: [[1.7, 3.4, -2.6, -1.35, 4.4, 7.6], [-3.4, -1.7, -2.6, -1.35, 4.4, 7.6]], noz: [[4.45,0,16.0,0.62],[-4.45,0,16.0,0.62]] , surf: ['evn'] },
    SU57: { nose: '+z', len: 20.1, ids: ['SU57'] , noz: [[1.42,0.26,8.7,0.52],[-1.42,0.26,8.7,0.52]]  , pit: 1, eyeAt: [0, 1.35, -4.3] , tailMax: 1.1 },
    HAWKT1: { nose: '+z', len: 11.96, ids: ['HAWK132', 'HAWKT2', 'HAWKI', 'HAWKIN', 'HAWKT2I', 'HAWKRN'], pg: { nose: 0.2, main: 0.57, half: 1.73 } },
    JAGUAR: { nose: '-x', len: 16.83, ids: ['JAGUAR'], noz: [[0.46, -0.14, 5.9, 0.38], [-0.46, -0.14, 5.9, 0.38]], fold: [{ hx: 0.7, poly: [[-1.98, 0.98], [-2.5, 2.3], [-2.95, 2.3], [-3.3, 1.58], [-2.73, 0.98]], hinge: [1.0, -2.09], angle: -0.8 }] },
    SU25: { nose: '-z', len: 15.53, ids: ['SU25'], gen: [0, 0.6, -4.2] , surf: ['stab', 'rud'] },
    TU160: { sweep: { pivot: [7.6, -1.5, 0.6], cut: [[9.0, -2.2], [9.0, -1.1], [9.4, 3.7], [10.9, 5.6], [10.9, 11.2]], reg: [-3.3, -1.1, -2.2, 11.2, 29.5], at: 20, min: 20, max: 65 },  nose: '+z', len: 54.1, ids: ['TU160'], noz: [[4.0, -2.6, 12, 0.6], [5.8, -2.6, 12, 0.6], [-4.0, -2.6, 12, 0.6], [-5.8, -2.6, 12, 0.6]] },
    C17: { nose: 'pca', hint: [-0.7, 0, 0.7], yawAdd: Math.PI / 2, len: 53.04, ids: ['C17', 'C17IN', 'C17UK'], pg: { nose: 0.12, main: 0.5, half: 2.6, cargo: 3, wr: 0.65, twinNose: 1 } , surf: ['stab', 'rud'] },
    C130: { nose: 'pca', hint: [-0.7, 0, 0.7], yawAdd: Math.PI / 2, len: 29.79, ids: ['C130J', 'C130JIN'], gen: [-0.5, -0.3, -12.9], pg: { nose: 0.12, main: 0.47, half: 2.0, cargo: 2, wr: 0.58, twinNose: 1 } , surf: ['stab'] },
    F14: { sweep: { pivot: [2.7, 0.4, 1.7], mesh: [/^kr_r/, /^kr_l/], gloveStores: true, box: [0, 0, 0, 0, 0, 0], at: 68, min: 20, max: 68 },  nose: 'pca', hint: [-0.7, 0, 0.7], len: 19.1, ids: ['F14D'], gen: [0, 1.35, -4.35], noz: [[1.5, 0, 9.2, 0.6], [-1.5, 0, 9.2, 0.6]] , tailMax: 1.1, gearBoxes: [[-3.6, 3.6, -2.2, -0.22, 1.2, 3.9], [-0.28, 0.28, -2.2, -0.62, -5.7, -2.8]] },
    TEJAS: { nose: '+z', len: 13.2, ids: ['TEJAS'], noz: [[0, 0.05, 6.5, 0.42]], fold: [{ hx: 0.7, poly: [[-1.5, 0.84], [-2.25, 2.1], [-2.45, 2.15], [-2.8, 1.45], [-2.25, 0.38], [-1.92, 0.38]], hinge: [0.82, -1.55], angle: -0.953 }] , surf: ['rud'] },
    IL78: { nose: '-z', len: 46.6, ids: ['IL78', 'IL78RU', 'IL76', 'IL76RU'] },
    KC135: { nose: '+z', len: 41.53, ids: ['KC135'] },
    // user-supplied models, v3.8
    TORNADO: { sweep: { pivot: [1.9, -1.1, -0.8], cut: [[2.33, -1.6], [2.33, -0.45], [1.55, 2.05], [1.55, 3.7]], reg: [-2.5, -0.35, -1.6, 3.7, 7.6], swivel: true, at: 25, min: 25, max: 67 },  nose: '+x', len: 16.72, ids: ['TORNADO'], noz: [[0.55, -1.15, 7.15, 0.42], [-0.55, -1.15, 7.15, 0.42]], pg: { nose: 0.24, main: 0.58, half: 1.55 } },
    SU34: { nose: '+x', len: 23.34, ids: ['SU34'], noz: [[1.15, -0.5, 8.4, 0.5], [-1.15, -0.5, 8.4, 0.5]] },
    SU24: { sweep: { pivot: [2.2, -0.1, 1.9], meshRe: /planer_0$|planer011/, cut: [[2.52, 1.0], [2.52, 5.6]], reg: [-0.8, 0.9, 1.0, 5.6, 8.6], swivel: true, at: 16, min: 16, max: 69 },  nose: '+z', len: 22.67, ids: ['SU24M'], noz: [[0.55, -0.35, 10.0, 0.42], [-0.55, -0.35, 10.0, 0.42]] },
    A400M: { nose: '+z', len: 45.1, ids: ['A400M'] },
    C2: { nose: '-z', len: 17.32, ids: ['C2A'] },
    C5: { nose: '-z', len: 75.31, ids: ['C5M'], pg: { nose: 0.13, main: 0.52, half: 3.0, cargo: 3, wr: 0.65, twinNose: 1, ground: -7.6, attachM: -6.1, attachN: -4.9 } },
    VOYAGER: { nose: '+z', len: 58.8, ids: ['VOYAGER'] },
    TU22M3: { sweep: { pivot: [5.3, -2.47, 5.5], meshRe: /^Object_2[24]$/, cut: [[6.72, -1.2], [6.72, 6.15], [5.3, 8.4], [5.3, 10.6]], reg: [-3.7, -1.9, -1.2, 10.6, 18.2], at: 20, min: 20, max: 65 },  nose: '+z', len: 42.46, ids: ['TU22M3'], noz: [[0.9, -1.6, 19.9, 0.7], [-0.9, -1.6, 19.9, 0.7]], pg: { nose: 0.14, main: 0.6, half: 3.3, wr: 0.55, twinNose: 1, ground: -4.9, attachM: -3.0, attachN: -3.1 } },
    TU95: { nose: '+z', len: 46.2, ids: ['TU95', 'TU142', 'TU142RU'], propCyl: [[5.8, -1.9, -10.8, -9.2, 2.6], [-5.8, -1.9, -10.8, -9.2, 2.6], [11.5, -1.6, -7.8, -6.2, 2.6], [-11.5, -1.6, -7.8, -6.2, 2.6]] },
    B2: { nose: '-z', len: 21.0, ids: ['B2'] },
    B1: { sweep: { pivot: [6.0, -2.31, 0.0], mesh: [/^_LAYER08/, /^_LAYER07/], at: 15, min: 15, max: 67.5 },  nose: '-z', len: 44.5, ids: ['B1B'], noz: [[2.9, -3.6, 11.0, 0.5], [4.1, -3.6, 11.0, 0.5], [-2.9, -3.6, 11.0, 0.5], [-4.1, -3.6, 11.0, 0.5]], pg: { nose: 0.13, main: 0.56, half: 2.2, wr: 0.55, twinNose: 1, ground: -5.0, attachM: -2.9, attachN: -2.3 } },
    B52: { nose: '-z', len: 48.5, ids: ['B52'], pg: { nose: 0.3, main: 0.62, half: 1.9, wr: 0.6, twinNose: 1, cargo: 1 } },
    MIG25: { nose: '+x', len: 19.75, ids: ['MIG25'], noz: [[0.55, -0.4, 9.3, 0.58], [-0.55, -0.4, 9.3, 0.58]] },
    MIG31: { nose: '+x', len: 22.69, ids: ['MIG31'] },
    KC46: { nose: '+z', len: 50.5, ids: ['KC46'] },
    T7: { nose: '+x', len: 14.15, ids: ['T7A'], noz: [[0, -0.15, 6.9, 0.38]] },
    MIG21: { nose: '-x', len: 14.7, ids: ['MIG21'], gen: [0, 0.8, -3.6], noz: [[0, 0.03, 6.2, 0.4]] },
    A10: { nose: '+z', len: 16.26, ids: ['A10'], pit: 1, eyeAt: [0, 1.38, -4.7] , surf: ['stab'] },
  };
  // nose legs that fold aft into the fuselage (the rest fold forward)
  ['T6', 'PC7', 'F16', 'PREFECT'].forEach(k => { if (CFG[k]) CFG[k].noseAft = true; });
  // legs that do not swing clear of the skin on these models rise straight into the wells
  ['T6', 'PC7'].forEach(k => { if (CFG[k]) CFG[k].gearSlide = true; });
  // tails with a fixed stabiliser and a hinged elevator (the rest are all-moving)
  ['T6', 'PC7', 'PREFECT', 'A10', 'SU25', 'C17', 'C130', 'KC135', 'KC46', 'VOYAGER', 'IL78', 'A400M', 'C2', 'C5', 'B52', 'TU95'].forEach(k => { if (CFG[k]) CFG[k].elevator = true; });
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
  // Propellers of multi-engine aircraft: connected pieces that are thin along the flight axis and lie
  // off the centre line are grouped by engine; a group about as tall as it is wide is a propeller
  // (blades and spinner). Each one becomes its own mesh so it can turn about its own hub.
  // Swing wings: the outer panels (triangles inside the box, and its mirror image) each become a mesh
  // turning about the pivot; at = sweep (deg) the file is modelled at
  // Wing panel cut along the hinge line seen from above: sw.cut is the line [[x, z], ...] (right side),
  // sw.reg = [y0, y1, z0, z1, xmax] the region of the wing. A triangle with two or more corners outboard
  // of the line moves with the panel; corners on the wrong side of the line are moved onto it, so the
  // panel root and the glove both end in a clean edge instead of leaving slivers behind.
  function cutX(cut, z) {
    if (z <= cut[0][1]) return cut[0][0];
    for (let i = 1; i < cut.length; i++) if (z <= cut[i][1]) { const a = cut[i - 1], b = cut[i], f = (z - a[1]) / Math.max(1e-6, b[1] - a[1]); return a[0] + (b[0] - a[0]) * f; }
    return cut[cut.length - 1][0];
  }
  // non-indexed geometry from vertex specs [k1, k2, t] (the point t of the way from vertex k1 to k2)
  function specGeometry(gm, specs) {
    const ng = new T.BufferGeometry(), n = specs.length;
    for (const name of Object.keys(gm.attributes)) {
      const a = gm.attributes[name], sz = a.itemSize, arr = new Float32Array(n * sz), get = [a.getX, a.getY, a.getZ, a.getW];
      specs.forEach(([k1, k2, t], i) => { for (let c = 0; c < sz; c++) { const u = get[c].call(a, k1); arr[i * sz + c] = t ? u + (get[c].call(a, k2) - u) * t : u; } });
      ng.setAttribute(name, new T.BufferAttribute(arr, sz));
    }
    ng.computeBoundingSphere(); ng.computeBoundingBox();
    return ng;
  }
  // Wing panel cut along the hinge line seen from above: sw.cut is the line [[x, z], ...] (right side),
  // sw.reg = [y0, y1, z0, z1, xmax] the region of the wing. Triangles that cross the line are clipped
  // exactly along it, so the glove and the panel root both end in a clean edge with no gaps or slivers.
  function cutPanel(o, gm, P, idx, tri, wp, M, side, hub, sw) {
    const [y0, y1, z0, z1, xmax] = sw.reg, cut = sw.cut;
    const sv = new Float32Array(P.count); for (let k = 0; k < P.count; k++) sv[k] = wp[k * 3] * side - cutX(cut, wp[k * 3 + 2]);
    const keep = [], whole = [], inS = [], outS = [];
    for (let t = 0; t < tri; t++) {
      const v3 = idx ? [idx[t * 3], idx[t * 3 + 1], idx[t * 3 + 2]] : [t * 3, t * 3 + 1, t * 3 + 2];
      const cx = (wp[v3[0] * 3] + wp[v3[1] * 3] + wp[v3[2] * 3]) / 3 * side, cy = (wp[v3[0] * 3 + 1] + wp[v3[1] * 3 + 1] + wp[v3[2] * 3 + 1]) / 3, cz = (wp[v3[0] * 3 + 2] + wp[v3[1] * 3 + 2] + wp[v3[2] * 3 + 2]) / 3;
      const reg = cx > -1 && cx <= xmax && cy >= y0 && cy <= y1 && cz >= z0 && cz <= z1;
      const nout = (sv[v3[0]] > 0) + (sv[v3[1]] > 0) + (sv[v3[2]] > 0);
      if (!reg || nout === 0) { keep.push(...v3); continue; }
      if (nout === 3) { whole.push(...v3); continue; }
      [[1, outS], [-1, inS]].forEach(([sg, dst]) => {
        const poly = [];
        for (let i = 0; i < 3; i++) {
          const p = v3[i], q = v3[(i + 1) % 3], sp = sv[p], sq = sv[q];
          const ip = sg > 0 ? sp > 0 : sp <= 0, iq = sg > 0 ? sq > 0 : sq <= 0;
          if (ip) poly.push([p, p, 0]);
          if (ip !== iq) poly.push([p, q, sp / (sp - sq)]);
        }
        for (let i = 1; i + 1 < poly.length; i++) dst.push(poly[0], poly[i], poly[i + 1]);
      });
    }
    if (!whole.length && !outS.length) return;
    const ng = gm.clone(); ng.setIndex(keep); ng.computeBoundingSphere(); o.geometry = ng;
    if (inS.length) { const gl = new T.Mesh(specGeometry(gm, inS), o.material); gl.name = 'wing_glove'; gl.castShadow = true; gl.receiveShadow = true; o.add(gl); }
    // the panel: pylons and stores hanging under it become their own pieces that swivel
    const pyl = sw.swivel ? findPylons(whole, wp, side, sw) : [];
    const inPyl = new Set(); pyl.forEach(g => g.tris.forEach(q => inPyl.add(q)));
    const pan = outS.slice();
    for (let t = 0; t < whole.length; t += 3) if (!inPyl.has(t)) pan.push([whole[t], whole[t], 0], [whole[t + 1], whole[t + 1], 0], [whole[t + 2], whole[t + 2], 0]);
    const mk = (specs, parent, off) => {
      const pm = new T.Mesh(specGeometry(gm, specs), o.material); pm.name = 'wing_split'; pm.userData.src = o.name; pm.castShadow = true; pm.receiveShadow = true;
      pm.applyMatrix4(M); pm.position.sub(off); parent.add(pm);
    };
    if (pan.length) mk(pan, hub, hub.position);
    pyl.forEach(g => {
      const sub = new T.Group(); sub.name = 'wing_pylon'; sub.position.copy(g.top).sub(hub.position); sub.userData.swivel = 0; hub.add(sub);
      const list = []; g.tris.forEach(t => list.push([whole[t], whole[t], 0], [whole[t + 1], whole[t + 1], 0], [whole[t + 2], whole[t + 2], 0]));
      mk(list, sub, g.top);
    });
  }
  // connected pieces of the panel that hang below it and run fore and aft (pylons, tanks, missiles)
  function findPylons(gi, wp, side, sw) {
    const key = k => Math.round(wp[k * 3] * 200) + ',' + Math.round(wp[k * 3 + 1] * 200) + ',' + Math.round(wp[k * 3 + 2] * 200);
    const id = new Map(), par = [];
    const find = x => { while (par[x] !== x) { par[x] = par[par[x]]; x = par[x]; } return x; };
    const node = k => { const kk = key(k); let n = id.get(kk); if (n === undefined) { n = par.length; par.push(n); id.set(kk, n); } return n; };
    const tn = []; for (let t = 0; t < gi.length; t += 3) { const a = node(gi[t]), b = node(gi[t + 1]), c = node(gi[t + 2]); tn.push(a); par[find(b)] = find(a); par[find(c)] = find(a); }
    const comps = new Map();
    for (let i = 0; i < tn.length; i++) { const r = find(tn[i]); let c = comps.get(r); if (!c) { c = { tris: [], box: new T.Box3() }; comps.set(r, c); } c.tris.push(i * 3); for (let j = 0; j < 3; j++) { const k = gi[i * 3 + j]; c.box.expandByPoint(new T.Vector3(wp[k * 3], wp[k * 3 + 1], wp[k * 3 + 2])); } }
    const py = sw.pivot[1], sz = new T.Vector3();
    const cand = [...comps.values()].filter(c => { c.box.getSize(sz); return sz.x < 0.8 && sz.z > 0.5 && sz.z < 7 && c.box.min.y < py - 0.2 && c.box.max.y < py + 0.35; });
    const groups = cand.map(c => ({ tris: c.tris.slice(), box: c.box.clone() }));
    for (let ch = true; ch;) { ch = false; for (let i = 0; i < groups.length; i++) for (let j = i + 1; j < groups.length; j++) if (groups[i].box.clone().expandByScalar(0.05).intersectsBox(groups[j].box)) { groups[i].tris.push(...groups[j].tris); groups[i].box.union(groups[j].box); groups.splice(j, 1); j--; ch = true; } }
    return groups.filter(g => g.box.getSize(sz).x < 1.2).map(g => { const c = g.box.getCenter(new T.Vector3()); g.top = new T.Vector3(c.x, g.box.max.y, c.z); return g; });
  }
  function sweepWings(root, sw) {
    root.updateMatrixWorld(true);
    const inv = new T.Matrix4().copy(root.matrixWorld).invert(), v = new T.Vector3(), out = [];
    const meshes = []; root.traverse(o => { if (o.isMesh && o.geometry.attributes.position && (sw.cut || !(o.material && o.material.transparent)) && o.name !== 'gear_split' && o.name !== 'prop_split' && (!sw.meshRe || sw.meshRe.test(o.name || ''))) meshes.push(o); });
    const [x0, x1, y0, y1, z0, z1] = sw.box || [0, 0, 0, 0, 0, 0];
    [1, -1].forEach(side => {
      const hub = new T.Group(); hub.name = 'wing_pivot'; hub.position.set(side * sw.pivot[0], sw.pivot[1], sw.pivot[2]); hub.userData.side = side; root.add(hub);
      meshes.forEach(o => {
        const gm = o.geometry, P = gm.attributes.position, idx = gm.index ? gm.index.array : null, tri = idx ? idx.length / 3 : P.count / 3;
        const M = new T.Matrix4().multiplyMatrices(inv, o.matrixWorld);
        // a triangle goes with the panel when its centre is in the box (big low-poly triangles run
        // from the glove to the tip, so all three corners rarely are)
        const wp = new Float32Array(P.count * 3);
        for (let k = 0; k < P.count; k++) { v.fromBufferAttribute(P, k).applyMatrix4(M); wp[k * 3] = v.x; wp[k * 3 + 1] = v.y; wp[k * 3 + 2] = v.z; }
        // named wing meshes (the model's own panels) go whole; otherwise triangles are chosen by the box
        if (sw.mesh) {
          if (!(side > 0 ? sw.mesh[0] : sw.mesh[1]).test(o.name || '')) return;
          const pm = new T.Mesh(gm, o.material); pm.name = 'wing_split'; pm.castShadow = true; pm.receiveShadow = true;
          o.visible = false; o.geometry = new T.BufferGeometry(); o.geometry.setAttribute('position', new T.Float32BufferAttribute([], 3));
          pm.applyMatrix4(M); pm.position.sub(hub.position); hub.add(pm);
          return;
        }
        if (sw.cut) { cutPanel(o, gm, P, idx, tri, wp, M, side, hub, sw); return; }
        const keep = [], gi = [];
        for (let t = 0; t < tri; t++) {
          const a = idx ? idx[t * 3] : t * 3, b = idx ? idx[t * 3 + 1] : t * 3 + 1, c = idx ? idx[t * 3 + 2] : t * 3 + 2;
          const cx = (wp[a * 3] + wp[b * 3] + wp[c * 3]) / 3 * side, cy = (wp[a * 3 + 1] + wp[b * 3 + 1] + wp[c * 3 + 1]) / 3, cz = (wp[a * 3 + 2] + wp[b * 3 + 2] + wp[c * 3 + 2]) / 3;
          const inC = cx >= x0 && cx <= x1 && cy >= y0 && cy <= y1 && cz >= z0 && cz <= z1;
          // all corners must at least be on this side of the fuselage and inside the height band
          const ok = inC && [a, b, c].every(q => wp[q * 3] * side > x0 * 0.7 && wp[q * 3 + 1] >= y0 - 0.3 && wp[q * 3 + 1] <= y1 + 0.3);
          (ok ? gi : keep).push(a, b, c);
        }
        if (!gi.length) return;
        const ng = gm.clone(); ng.setIndex(keep); ng.computeBoundingSphere(); o.geometry = ng;
        const pm = new T.Mesh(compactGeometry(gm, gi), o.material); pm.name = 'wing_split'; pm.userData.src = o.name; pm.castShadow = true; pm.receiveShadow = true;
        pm.applyMatrix4(M); pm.position.sub(hub.position); hub.add(pm);
      });
      if (hub.children.length) out.push(hub); else root.remove(hub);
      // pieces of one store station that came from different meshes swivel about one shared point
      const subs = hub.children.filter(c => c.name === 'wing_pylon'), cl = [];
      subs.forEach(c => { const b = new T.Box3(); c.updateMatrixWorld(true); c.children.forEach(m => { m.geometry.computeBoundingBox(); b.union(m.geometry.boundingBox.clone().applyMatrix4(new T.Matrix4().compose(m.position.clone().add(c.position), m.quaternion, m.scale))); }); cl.push({ subs: [c], b }); });
      for (let ch = true; ch;) { ch = false; for (let i = 0; i < cl.length; i++) for (let j = i + 1; j < cl.length; j++) { const A = cl[i].b, B = cl[j].b; if (A.min.x - 0.15 <= B.max.x && B.min.x - 0.15 <= A.max.x && A.min.z - 0.15 <= B.max.z && B.min.z - 0.15 <= A.max.z) { cl[i].subs.push(...cl[j].subs); A.union(B); cl.splice(j, 1); j--; ch = true; } } }
      cl.forEach(g => { if (g.subs.length < 2) return; const c = g.b.getCenter(new T.Vector3()); const top = new T.Vector3(c.x, g.b.max.y, c.z);
        const nsub = new T.Group(); nsub.name = 'wing_pylon'; nsub.position.copy(top); nsub.userData.swivel = 0; hub.add(nsub);
        g.subs.forEach(sb => { sb.children.slice().forEach(m => { m.position.add(sb.position).sub(top); nsub.add(m); }); hub.remove(sb); }); });
    });
    return out;
  }
  // Propellers given by hand as cylinders [x, y, z0, z1, r] (for models whose blades are welded to
  // the nacelle): the triangles inside each become a mesh turning about the cylinder's axis
  function cylProps(root, list) {
    root.updateMatrixWorld(true);
    const inv = new T.Matrix4().copy(root.matrixWorld).invert(), v = new T.Vector3(), out = [];
    const meshes = []; root.traverse(o => { if (o.isMesh && o.geometry.attributes.position && !(o.material && o.material.transparent)) meshes.push(o); });
    list.forEach(([x, y, z0, z1, r]) => {
      const hub = new T.Group(); hub.name = 'prop_hub'; hub.position.set(x, y, (z0 + z1) / 2); root.add(hub);
      meshes.forEach(o => {
        const gm = o.geometry, P = gm.attributes.position, idx = gm.index ? gm.index.array : null, tri = idx ? idx.length / 3 : P.count / 3;
        const M = new T.Matrix4().multiplyMatrices(inv, o.matrixWorld), inn = new Uint8Array(P.count);
        for (let k = 0; k < P.count; k++) { v.fromBufferAttribute(P, k).applyMatrix4(M); inn[k] = v.z >= z0 && v.z <= z1 && Math.hypot(v.x - x, v.y - y) <= r ? 1 : 0; }
        const keep = [], gi = [];
        for (let t = 0; t < tri; t++) { const a = idx ? idx[t * 3] : t * 3, b = idx ? idx[t * 3 + 1] : t * 3 + 1, c = idx ? idx[t * 3 + 2] : t * 3 + 2; (inn[a] && inn[b] && inn[c] ? gi : keep).push(a, b, c); }
        if (!gi.length) return;
        const ng = gm.clone(); ng.setIndex(keep); ng.computeBoundingSphere(); o.geometry = ng;
        const pm = new T.Mesh(compactGeometry(gm, gi), o.material); pm.name = 'prop_split'; pm.castShadow = true;
        pm.applyMatrix4(M); pm.position.sub(hub.position); hub.add(pm);
      });
      if (hub.children.length) out.push(hub); else root.remove(hub);
    });
    return out;
  }
  function splitPropsMulti(root, bb) {
    root.updateMatrixWorld(true);
    const inv = new T.Matrix4().copy(root.matrixWorld).invert(), v = new T.Vector3();
    const span = bb.max.x - bb.min.x, L = bb.max.z - bb.min.z;
    const meshes = []; root.traverse(o => { if (o.isMesh && o.geometry.attributes.position && !(o.material && o.material.transparent)) meshes.push(o); });
    const comps = []; // { o, tris: [...], box }
    meshes.forEach(o => {
      const gm = o.geometry, P = gm.attributes.position, idx = gm.index ? gm.index.array : null, tri = idx ? idx.length / 3 : P.count / 3;
      const M = new T.Matrix4().multiplyMatrices(inv, o.matrixWorld);
      const wp = new Float32Array(P.count * 3), key = new Array(P.count);
      for (let k = 0; k < P.count; k++) { v.fromBufferAttribute(P, k).applyMatrix4(M); wp[k * 3] = v.x; wp[k * 3 + 1] = v.y; wp[k * 3 + 2] = v.z; key[k] = Math.round(v.x * 500) + ',' + Math.round(v.y * 500) + ',' + Math.round(v.z * 500); }
      const id = new Map(), par = [];
      const find = x => { while (par[x] !== x) { par[x] = par[par[x]]; x = par[x]; } return x; };
      const vn = new Int32Array(P.count); for (let k = 0; k < P.count; k++) { let n = id.get(key[k]); if (n === undefined) { n = par.length; par.push(n); id.set(key[k], n); } vn[k] = n; }
      const tv = t => idx ? [idx[t * 3], idx[t * 3 + 1], idx[t * 3 + 2]] : [t * 3, t * 3 + 1, t * 3 + 2];
      for (let t = 0; t < tri; t++) { const [a, b, c] = tv(t); const r = find(vn[a]); par[find(vn[b])] = r; par[find(vn[c])] = r; }
      const byR = new Map();
      for (let t = 0; t < tri; t++) { const vs = tv(t), r = find(vn[vs[0]]); let c = byR.get(r); if (!c) { c = { o, tris: [], box: new T.Box3() }; byR.set(r, c); } c.tris.push(...vs); vs.forEach(k => c.box.expandByPoint(v.set(wp[k * 3], wp[k * 3 + 1], wp[k * 3 + 2]))); }
      byR.forEach(c => comps.push(c));
    });
    // blade, hub and spinner candidates
    if (W._propDbg) W._propDbg.push('comps ' + comps.length + ' ' + comps.slice().sort((p, q) => q.tris.length - p.tris.length).slice(0, 12).map(c => { const z = c.box.getSize(new T.Vector3()), q = c.box.getCenter(new T.Vector3()); return c.tris.length / 3 + ':' + [q.x, q.y, q.z, z.x, z.y, z.z].map(u => u.toFixed(1)).join(','); }).join(' '));
    const sz = new T.Vector3(), ce = new T.Vector3();
    const cand = comps.filter(c => { c.box.getSize(sz); c.box.getCenter(ce); return sz.z < Math.max(0.5, L * 0.03) && Math.max(sz.x, sz.y) > 0.15 && Math.max(sz.x, sz.y) < span * 0.18 && Math.abs(ce.x) > span * 0.06; });
    // group by engine: centres close in x and z
    const groups = [];
    cand.forEach(c => groups.push({ list: [c], box: c.box.clone() }));
    // merge pieces whose boxes touch (blades meet at the spinner) until nothing changes
    for (let changed = true; changed;) {
      changed = false;
      for (let i = 0; i < groups.length && !changed; i++) for (let j = i + 1; j < groups.length; j++) {
        if (groups[i].box.clone().expandByScalar(0.35).intersectsBox(groups[j].box)) { groups[i].list.push(...groups[j].list); groups[i].box.union(groups[j].box); groups.splice(j, 1); changed = true; break; }
      }
    }
    const out = [];
    groups.forEach(g => {
      g.box.getSize(sz); g.box.getCenter(ce);
      const d = Math.max(sz.x, sz.y), ratio = sz.x / Math.max(0.01, sz.y);
      if (W._propDbg) W._propDbg.push([ce.x, ce.y, ce.z, sz.x, sz.y, sz.z, g.list.length].map(q => +(+q).toFixed(2)).join(','));
      if (d < 1.2 || ratio < 0.55 || ratio > 1.8 || sz.z > Math.max(0.6, d * 0.45) || g.list.length < 2 && sz.z > 0.25) return;
      // one mesh per source mesh in the group, all turning about the group's hub
      const bySrc = new Map(); g.list.forEach(c => { if (!bySrc.has(c.o)) bySrc.set(c.o, []); bySrc.get(c.o).push(...c.tris); });
      const hub = new T.Group(); hub.name = 'prop_hub'; hub.position.copy(ce); root.add(hub);
      bySrc.forEach((tris, o) => {
        const gm = o.geometry, idx = gm.index ? gm.index.array : null, tri = idx ? idx.length / 3 : gm.attributes.position.count / 3;
        const ts = new Set(); for (let i = 0; i < tris.length; i += 3) ts.add(tris[i] + ',' + tris[i + 1] + ',' + tris[i + 2]);
        const keep = [];
        for (let t = 0; t < tri; t++) { const a = idx ? idx[t * 3] : t * 3, b = idx ? idx[t * 3 + 1] : t * 3 + 1, c = idx ? idx[t * 3 + 2] : t * 3 + 2; if (!ts.has(a + ',' + b + ',' + c)) keep.push(a, b, c); }
        const ng = gm.clone(); ng.setIndex(keep); ng.computeBoundingSphere(); o.geometry = ng;
        const pm = new T.Mesh(compactGeometry(gm, tris), o.material); pm.name = 'prop_split'; pm.castShadow = true;
        // into the hub's frame
        const M = new T.Matrix4().multiplyMatrices(inv, o.matrixWorld); pm.applyMatrix4(M); pm.position.sub(ce);
        hub.add(pm);
      });
      out.push(hub);
    });
    return out;
  }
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
  // gear given as boxes in model space ([x0,x1,y0,y1,z0,z1]): every triangle wholly inside a box
  // belongs to the landing gear and hides when it retracts
  function boxGear(root, boxes, skip) {
    root.updateMatrixWorld(true);
    const inv = new T.Matrix4().copy(root.matrixWorld).invert(), v = new T.Vector3(), out = [];
    const inside = p => boxes.some(b => p.x >= b[0] && p.x <= b[1] && p.y >= b[2] && p.y <= b[3] && p.z >= b[4] && p.z <= b[5]);
    const meshes = []; root.traverse(o => { if (o.isMesh && o.geometry.attributes.position && !(o.material && o.material.transparent) && !(skip && skip.has(o))) meshes.push(o); });
    meshes.forEach(o => {
      const gm = o.geometry, P = gm.attributes.position, idx = gm.index ? gm.index.array : null, tri = idx ? idx.length / 3 : P.count / 3;
      const M = new T.Matrix4().multiplyMatrices(inv, o.matrixWorld), inn = new Uint8Array(P.count);
      for (let k = 0; k < P.count; k++) { v.fromBufferAttribute(P, k).applyMatrix4(M); inn[k] = inside(v) ? 1 : 0; }
      const keep = [], gi = [];
      for (let t = 0; t < tri; t++) { const a = idx ? idx[t * 3] : t * 3, b = idx ? idx[t * 3 + 1] : t * 3 + 1, c = idx ? idx[t * 3 + 2] : t * 3 + 2; (inn[a] && inn[b] && inn[c] ? gi : keep).push(a, b, c); }
      if (!gi.length) return;
      const ng = gm.clone(); ng.setIndex(keep); ng.computeBoundingSphere(); o.geometry = ng;
      const gmesh = new T.Mesh(compactGeometry(gm, gi), o.material); gmesh.name = 'gear_split'; gmesh.castShadow = true; gmesh.receiveShadow = true;
      o.add(gmesh); out.push(gmesh);
    });
    return out;
  }
  // Gear found automatically: the pieces touching the ground (wheels) mark where each leg is; the
  // box above each one, up to the airframe's lower skin, holds its leg, struts and doors
  function autoGear(root, bb, cutH, skip) {
    const comps = splitGear(root, bb, cutH, true, skip); if (!comps.length) return [];
    // merge pieces into clusters (a twin-wheel leg is one cluster)
    const cl = [];
    comps.forEach(b => { const c = cl.find(q => q.clone().expandByScalar(0.6).intersectsBox(b)); if (c) c.union(b); else cl.push(b.clone()); });
    root.updateMatrixWorld(true);
    const inv = new T.Matrix4().copy(root.matrixWorld).invert();
    const rc = new T.Raycaster(); rc.far = 20;
    const boxes = [];
    cl.forEach(b => {
      const c = b.getCenter(new T.Vector3()), sz = b.getSize(new T.Vector3());
      // lower skin above the wheel: lowest first hit of rays going up beside the leg
      // rays from below the wheel, a little to each side: the first hit above the wheel top is
      // doors, legs or skin; the middle value of several rays is taken so one strut does not decide
      const hs = [];
      for (const [dx, dz] of [[0.8, 0], [-0.8, 0], [0, 1.0], [0, -1.0], [0.6, 0.7], [-0.6, -0.7], [0.6, -0.7], [-0.6, 0.7]]) {
        rc.set(new T.Vector3(c.x + dx, b.max.y + 0.05, c.z + dz), new T.Vector3(0, 1, 0));
        const h = rc.intersectObject(root, true).find(q => q.object.isMesh && q.object.name !== 'gear_split' && !(skip && skip.has(q.object)) && !(q.object.material && q.object.material.transparent));
        if (h) hs.push(h.point.y);
      }
      hs.sort((p, q) => p - q);
      // the highest of the rays (doors and struts reach the skin), but not far above the lowest
      let belly = hs.length ? Math.max(hs[Math.floor(hs.length / 2)], Math.min(hs[hs.length - 1], hs[0] + 0.9)) : b.max.y + 1.2;
      belly = Math.max(belly, b.max.y + 0.5);
      // built in world space, then taken into the root's own frame (boxGear works there)
      const wb = new T.Box3(new T.Vector3(b.min.x - 0.45, bb.min.y - 0.2, b.min.z - Math.max(0.9, sz.z)), new T.Vector3(b.max.x + 0.45, belly - 0.04, b.max.z + Math.max(0.9, sz.z))).applyMatrix4(inv);
      boxes.push([wb.min.x, wb.max.x, wb.min.y, wb.max.y, wb.min.z, wb.max.z]);
    });
    return boxGear(root, boxes, skip);
  }
  function splitGear(root, bb, cutH, dry, skip) {
    root.updateMatrixWorld(true);
    const y0 = bb.min.y, yCut = y0 + cutH, v = new T.Vector3();
    const out = [];
    const meshes = []; root.traverse(o => { if (o.isMesh && o.name !== 'prop_split' && o.name !== 'prop_disc' && !(o.material && o.material.transparent) && !(skip && skip.has(o))) meshes.push(o); });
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
      const gTol = dry ? 0.32 : 0.12; // some models sit nose-down: main wheels clear the ground a little
      const take = new Set(); triN.forEach(q => { if (minY.get(find(q.n)) < y0 + gTol) take.add(q.t); });
      if (!take.size) return;
      if (dry) {
        // bounding boxes of the ground-touching pieces (wheels and the lower legs)
        const bx = new Map();
        triN.forEach(q => { const r = find(q.n); if (!(minY.get(r) < y0 + gTol)) return; let b = bx.get(r); if (!b) { b = new T.Box3(); bx.set(r, b); } q.vs.forEach(x => b.expandByPoint(v.fromBufferAttribute(P, x).applyMatrix4(o.matrixWorld))); });
        bx.forEach(b => out.push(b));
        return;
      }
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


  // A geometry holding only the vertices that the given triangle list uses (bounding boxes and
  // vertex scans then see only those)
  function compactGeometry(gm, tris) {
    const remap = new Map(), order = [];
    const idx = tris.map(i => { let n = remap.get(i); if (n === undefined) { n = order.length; remap.set(i, n); order.push(i); } return n; });
    const ng = new T.BufferGeometry();
    for (const name of Object.keys(gm.attributes)) {
      // read through the accessors: works for interleaved and quantised (normalised) attributes alike
      const a = gm.attributes[name], sz = a.itemSize, arr = new Float32Array(order.length * sz), get = [a.getX, a.getY, a.getZ, a.getW];
      order.forEach((src, k) => { for (let c = 0; c < sz; c++) arr[k * sz + c] = get[c].call(a, src); });
      ng.setAttribute(name, new T.BufferAttribute(arr, sz));
    }
    ng.setIndex(idx);
    return ng;
  }
  // Parts modelled open (canopies, speed brakes): connected pieces that lie wholly inside a box are
  // cut into their own mesh and turned about a hinge line (parallel to X) to their closed position.
  // box: [half width, y min, y max, z min, z max]; minTop: the piece must reach above this height.
  function foldParts(root, f) {
    root.updateMatrixWorld(true);
    const inv = new T.Matrix4().copy(root.matrixWorld).invert(), v = new T.Vector3();
    const H = new T.Matrix4().makeTranslation(0, f.hinge[0], f.hinge[1])
      .multiply(new T.Matrix4().makeRotationX(f.angle)).multiply(new T.Matrix4().makeTranslation(0, -f.hinge[0], -f.hinge[1]));
    // poly: outline [[z, y], ...] of the open part seen from the side; triangles wholly inside it move
    const inPoly = (z, y) => { let c = false; const P = f.poly; for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const [zi, yi] = P[i], [zj, yj] = P[j]; if ((yi > y) !== (yj > y) && z < (zj - zi) * (y - yi) / (yj - yi) + zi) c = !c; } return c; };
    const inside = f.poly ? (p => Math.abs(p.x) <= f.hx && inPoly(p.z, p.y)) : (p => { const [hx, y0, y1, z0, z1] = f.box; return Math.abs(p.x) <= hx && p.y >= y0 && p.y <= y1 && p.z >= z0 && p.z <= z1; });
    const meshes = []; root.traverse(o => { if (o.isMesh && o.geometry.attributes.position) meshes.push(o); });
    let moved = 0;
    meshes.forEach(o => {
      if (f.skipMat && f.skipMat.test((o.material && o.material.name) || '')) return;
      const gm = o.geometry, P = gm.attributes.position, idx = gm.index ? gm.index.array : null, tri = idx ? idx.length / 3 : P.count / 3;
      const M = new T.Matrix4().multiplyMatrices(inv, o.matrixWorld);
      const pos = [], key = new Array(P.count);
      for (let k = 0; k < P.count; k++) { v.fromBufferAttribute(P, k).applyMatrix4(M); pos.push(v.clone()); key[k] = Math.round(v.x * 500) + ',' + Math.round(v.y * 500) + ',' + Math.round(v.z * 500); }
      const id = new Map(), par = [];
      const find = x => { while (par[x] !== x) { par[x] = par[par[x]]; x = par[x]; } return x; };
      const node = k => { let n = id.get(k); if (n === undefined) { n = par.length; par.push(n); id.set(k, n); } return n; };
      const vi = (t, j) => idx ? idx[t * 3 + j] : t * 3 + j;
      for (let t = 0; t < tri; t++) { const a = node(key[vi(t, 0)]), b = node(key[vi(t, 1)]), c = node(key[vi(t, 2)]); par[find(b)] = find(a); par[find(c)] = find(a); }
      const ok = new Map(), top = new Map();
      for (let t = 0; t < tri; t++) {
        const r = find(node(key[vi(t, 0)]));
        for (let j = 0; j < 3; j++) { const p = pos[vi(t, j)]; if (!inside(p)) ok.set(r, false); else if (!ok.has(r)) ok.set(r, true); top.set(r, Math.max(top.has(r) ? top.get(r) : -1e9, p.y)); }
      }
      const keep = [], fold = [];
      for (let t = 0; t < tri; t++) {
        const r = find(node(key[vi(t, 0)]));
        const mv = f.poly ? (inside(pos[vi(t, 0)]) && inside(pos[vi(t, 1)]) && inside(pos[vi(t, 2)])) : (ok.get(r) && top.get(r) >= f.minTop);
        (mv ? fold : keep).push(vi(t, 0), vi(t, 1), vi(t, 2));
      }
      if (!fold.length) return;
      const kg = gm.clone(); kg.setIndex(keep); kg.computeBoundingSphere(); o.geometry = kg;
      const fg = compactGeometry(gm, fold); fg.computeBoundingSphere();
      const fm = new T.Mesh(fg, o.material); fm.name = 'folded'; fm.castShadow = o.castShadow; fm.receiveShadow = true; fm.renderOrder = o.renderOrder;
      new T.Matrix4().multiplyMatrices(H, M).decompose(fm.position, fm.quaternion, fm.scale);
      if (f.brake) { fm.userData.sbHinge = new T.Vector3(0, f.hinge[0], f.hinge[1]); fm.userData.sbAngle = f.angle; }
      root.add(fm); moved += fold.length / 3;
    });
    return moved;
  }

  // Models built with the gear retracted get a modelled tricycle gear: oleo legs from the airframe's
  // lower surface down to the wheels, a nose leg, and for transports tandem wheels each side.
  let gearMats = null;
  function gearMaterials() {
    if (!gearMats) gearMats = {
      tyre: new T.MeshStandardMaterial({ color: 0x161616, roughness: 0.92, metalness: 0 }),
      hub: new T.MeshStandardMaterial({ color: 0x9a9ea3, roughness: 0.45, metalness: 0.6 }),
      leg: new T.MeshStandardMaterial({ color: 0xc4c8cc, roughness: 0.35, metalness: 0.7 }),
      bay: new T.MeshStandardMaterial({ color: 0x4a4e52, roughness: 0.8, metalness: 0.2 }),
    };
    return gearMats;
  }
  function lowerSurfaceY(root, x, z, fallback) {
    // the ray from below enters stores and the airframe; the airframe's lower skin is the entry point of
    // the highest solid it crosses (stores hang below it)
    const rc = new T.Raycaster(new T.Vector3(x, -50, z), new T.Vector3(0, 1, 0), 0, 100);
    const hits = rc.intersectObject(root, true).filter(h => h.object.isMesh && !(h.object.material && h.object.material.transparent)).map(h => h.point.y).sort((a, b) => a - b);
    const u = []; hits.forEach(y => { if (!u.length || y - u[u.length - 1] > 0.02) u.push(y); });
    if (u.length >= 2) return u[u.length - 2];
    return u.length ? u[0] : fallback;
  }
  function buildGear(root, bb, cfg) {
    const g = cfg.pg, M = gearMaterials(), L = bb.max.z - bb.min.z;
    root.updateMatrixWorld(true);
    const zN = bb.min.z + L * g.nose, zM = bb.min.z + L * g.main;
    const r = g.wr || Math.min(0.58, Math.max(0.3, L * 0.026)), rn = r * 0.7;
    const legLen = g.cargo ? 0.35 : (g.leg || L * 0.062);
    const aM = g.attachM !== undefined ? g.attachM : lowerSurfaceY(root, g.half, zM, bb.min.y + 0.5), aN = g.attachN !== undefined ? g.attachN : lowerSurfaceY(root, 0, zN, bb.min.y + 0.5);
    // the ground is below the wheels and below anything hanging under the airframe
    const groundY = g.ground !== undefined ? g.ground : Math.min(aM - legLen - 2 * r, bb.min.y - 0.18);
    const parts = [];
    const wheel = (rad, w, x, y, z) => {
      const grp = new T.Group(); grp.position.set(x, y, z); grp.userData.wheel = 1;
      const ty = new T.Mesh(new T.TorusGeometry(rad * 0.72, rad * 0.28, 10, 22), M.tyre); ty.rotation.y = Math.PI / 2; ty.scale.set(1, 1, w / (rad * 0.56)); grp.add(ty);
      const hb = new T.Mesh(new T.CylinderGeometry(rad * 0.48, rad * 0.48, w * 0.8, 16), M.hub); hb.rotation.z = Math.PI / 2; grp.add(hb);
      return grp;
    };
    const leg = (x, yTop, yBot, z, rad) => { const h = Math.max(0.05, yTop - yBot); const m = new T.Mesh(new T.CylinderGeometry(rad, rad * 1.15, h, 10), M.leg); m.position.set(x, yBot + h / 2, z); m.userData.leg = h; return m; };
    const wy = groundY + r, wny = groundY + rn;
    if (g.cargo) {
      // tandem main wheels in fairings low on the fuselage sides
      for (const sx of [1, -1]) for (let i = 0; i < g.cargo; i++) {
        const z = zM + (i - (g.cargo - 1) / 2) * r * 2.5;
        const top = lowerSurfaceY(root, sx * g.half, z, aM);
        parts.push(leg(sx * g.half, top + 0.1, wy, z, r * 0.22));
        parts.push(wheel(r, r * 0.6, sx * (g.half + r * 0.35), wy, z), wheel(r, r * 0.6, sx * (g.half - r * 0.35), wy, z));
      }
    } else {
      for (const sx of [1, -1]) {
        const top = lowerSurfaceY(root, sx * g.half, zM, aM);
        parts.push(leg(sx * g.half, top + 0.05, wy, zM, r * 0.2));
        // torque link and side brace
        const br = new T.Mesh(new T.CylinderGeometry(r * 0.07, r * 0.07, Math.hypot(top - wy, g.half * 0.35), 6), M.leg);
        br.position.set(sx * g.half * 0.82, (top + wy) / 2 + r * 0.3, zM); br.rotation.z = sx * Math.atan2(g.half * 0.35, top - wy); parts.push(br);
        parts.push(wheel(r, r * 0.55, sx * (g.half + r * 0.3), wy, zM));
      }
    }
    // nose leg, single or twin wheel
    parts.push(leg(0, aN + 0.05, wny, zN, rn * 0.22));
    if (g.twinNose) parts.push(wheel(rn, rn * 0.5, rn * 0.32, wny, zN), wheel(rn, rn * 0.5, -rn * 0.32, wny, zN));
    else parts.push(wheel(rn, rn * 0.55, 0, wny, zN));
    parts.forEach(o => { o.name = 'gear_model'; o.traverse(q => { if (q.isMesh) { q.castShadow = true; q.receiveShadow = true; } }); root.add(o); });
    return { parts, groundY };
  }

  // ---------------- landing gear legs for the retraction animation ----------------
  function buildLegs(grp, gear, cfg) {
    if (!gear.length) return [];
    grp.updateMatrixWorld(true);
    const inv = new T.Matrix4().copy(grp.matrixWorld).invert();
    // a part hung under another gear part moves with it: turn only the top ones
    const gs = new Set(gear), under = o => { for (let p = o.parent; p; p = p.parent) if (gs.has(p)) return true; return false; };
    const len = grp.userData.length || new T.Box3().setFromObject(grp).getSize(new T.Vector3()).z || 15;
    // which leg a point belongs to (in the aircraft's frame)
    const tops = gear.filter(o => !under(o));
    const all0 = new T.Box3(); tops.forEach(o => all0.union(new T.Box3().setFromObject(o).applyMatrix4(inv)));
    const zMid0 = (all0.min.z + all0.max.z) / 2, cx = Math.max(0.5, len * 0.03);
    const legOf = c => Math.abs(c.x) < cx && c.z < zMid0 - len * 0.05 ? 'nose' : Math.abs(c.x) < cx && c.z > zMid0 + len * 0.2 ? 'tail' : c.x < 0 ? 'left' : 'right';
    // a gear mesh that holds more than one leg (all the wheels in one piece) is cut up by leg
    const cache = buildLegs.cache || (buildLegs.cache = new Map());
    tops.slice().forEach(o => {
      if (!o.isMesh || o.children.length || !o.geometry.attributes.position) return;
      const gm = o.geometry, M = new T.Matrix4().multiplyMatrices(inv, o.matrixWorld), P = gm.attributes.position, idx = gm.index ? gm.index.array : null, n = idx ? idx.length / 3 : P.count / 3;
      const key = gm.uuid + ':' + M.elements.map(v => v.toFixed(3)).join(',');
      let parts = cache.get(key);
      if (!parts) {
        const lists = {}, a = new T.Vector3(), b = new T.Vector3(), c = new T.Vector3();
        for (let t = 0; t < n; t++) {
          const i0 = idx ? idx[t * 3] : t * 3, i1 = idx ? idx[t * 3 + 1] : t * 3 + 1, i2 = idx ? idx[t * 3 + 2] : t * 3 + 2;
          a.fromBufferAttribute(P, i0).applyMatrix4(M); b.fromBufferAttribute(P, i1).applyMatrix4(M); c.fromBufferAttribute(P, i2).applyMatrix4(M);
          const k = legOf(a.add(b).add(c).multiplyScalar(1 / 3)); (lists[k] || (lists[k] = [])).push(i0, i1, i2);
        }
        const ks = Object.keys(lists);
        parts = ks.length > 1 ? ks.map(k => compactGeometry(gm, lists[k])) : [];
        cache.set(key, parts);
      }
      if (!parts.length) return;
      const par = o.parent;
      parts.forEach(g2 => { const m2 = new T.Mesh(g2, o.material); m2.name = o.name + '_leg'; m2.position.copy(o.position); m2.quaternion.copy(o.quaternion); m2.scale.copy(o.scale); m2.castShadow = o.castShadow; m2.visible = o.visible; par.add(m2); gear.push(m2); tops.push(m2); });
      par.remove(o); gear.splice(gear.indexOf(o), 1); tops.splice(tops.indexOf(o), 1);
    });
    grp.updateMatrixWorld(true);
    const info = tops.map(o => { const b = new T.Box3().setFromObject(o).applyMatrix4(inv); return b.isEmpty() ? null : { o, b, c: b.getCenter(new T.Vector3()) }; }).filter(Boolean);
    if (!info.length) return [];
    const all = new T.Box3(); info.forEach(i => all.union(i.b));
    // nose leg: near the centreline and forward of the rest; mains split by side
    const groups = { nose: [], left: [], right: [], tail: [] };
    const zs = info.map(i => i.c.z).sort((a, b) => a - b), zFront = zs[0];
    info.forEach(i => groups[legOf(i.c)].push(i));
    void zFront;
    const legs = [];
    Object.keys(groups).forEach(key => {
      const g = groups[key]; if (!g.length) return;
      const b = new T.Box3(); g.forEach(i => b.union(i.b));
      const c = b.getCenter(new T.Vector3());
      // the strut: a column of geometry standing on the wheel. Its top is the hinge. Parts that are
      // mostly outside the column (doors, well walls) stay where they are and go when the wells close.
      const vq = new T.Vector3(), pts = g.map(i => { const o = i.o, out = []; o.traverse(m => { if (!m.isMesh || !m.geometry.attributes.position) return; const P = m.geometry.attributes.position, M = new T.Matrix4().multiplyMatrices(inv, m.matrixWorld), st = Math.max(1, Math.floor(P.count / 1500)); for (let k = 0; k < P.count; k += st) out.push(vq.fromBufferAttribute(P, k).applyMatrix4(M).clone()); }); return out; });
      const flat = [].concat(...pts); if (!flat.length) return;
      const ht = b.max.y - b.min.y, low = flat.filter(p => p.y < b.min.y + ht * 0.25);
      const wc = low.reduce((a, p) => a.add(p), new T.Vector3()).multiplyScalar(1 / Math.max(1, low.length));
      const rad = Math.max(0.35, ht * 0.4), inCol = p => Math.hypot(p.x - wc.x, p.z - wc.z) < rad;
      g.forEach((i, j) => { const ps = pts[j]; i.static = ps.length > 0 && ps.filter(inCol).length < ps.length * 0.3; });
      const col = flat.filter(inCol); let topY = b.max.y, topZ = c.z;
      if (col.length > 4) { topY = Math.max(...col.map(p => p.y)); const tp = col.filter(p => p.y > topY - ht * 0.15); topZ = tp.reduce((a, p) => a + p.z, 0) / tp.length; }
      const pivW = new T.Vector3(wc.x, topY, topZ);
      let axisW, angle;
      const wingMounted = Math.abs(c.x) > Math.max(2.2, len * 0.11);
      if (key === 'nose' || key === 'tail') { axisW = new T.Vector3(1, 0, 0); angle = key === 'nose' && !(cfg && cfg.noseAft) ? Math.PI / 2 : -Math.PI / 2; }
      else if (wingMounted) { axisW = new T.Vector3(0, 0, 1); angle = (key === 'left' ? 1 : -1) * Math.PI / 2 * 0.98; }
      else { axisW = new T.Vector3(1, 0, 0); angle = Math.PI / 2 * 0.96; }
      const parts = g.filter(i => !i.static).map(i => {
        const o = i.o, par = o.parent;
        const pm = new T.Matrix4().multiplyMatrices(inv, par.matrixWorld), pmi = new T.Matrix4().copy(pm).invert();
        const piv = pivW.clone().applyMatrix4(pmi);
        const rq = new T.Quaternion(); pm.decompose(new T.Vector3(), rq, new T.Vector3());
        const axis = axisW.clone().applyQuaternion(rq.clone().invert()).normalize();
        // straight up into the well, for legs that cannot swing clear of the skin on a model
        const lift = new T.Vector3(0, ht * 0.6, 0).applyQuaternion(rq.clone().invert()).divide(new T.Vector3().setFromMatrixScale(pm));
        return { o, piv, axis, lift, p0: o.position.clone(), q0: o.quaternion.clone() };
      });
      // the nose leg starts first; the mains follow a moment later
      legs.push({ key, parts, angle, slide: !!(cfg && cfg.gearSlide), delay: key === 'nose' ? 0 : 0.08, rate: key === 'nose' ? 1.05 : 1.12 });
    });
    return legs;
  }

  // ---------------- moving control surfaces ----------------
  // The models are single meshes, so ailerons, flaps, elevators (or all-moving stabilators), elevons
  // and rudders are found by shape: strips along the trailing edges of the wing, the horizontal tail
  // and the fins. Their triangles are cut out into meshes hung from a hinge line, and turned with
  // the pilot's controls in flight.
  function pct(a, q) { if (!a.length) return 0; const s = a.slice().sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.max(0, Math.floor(q * (s.length - 1))))]; }
  function splitSurfaces(root, bb, meta, cfg) {
    // only where the shape analysis was checked on the model (cfg.surf lists the surfaces that came out right)
    // every model gets the shape analysis; cfg.surf === false switches it off, cfg.nosurf drops the
    // surfaces that come out wrong on a model
    if (cfg.surf === false) return [];
    const tStart = performance.now();
    root.updateMatrixWorld(true);
    const inv = new T.Matrix4().copy(root.matrixWorld).invert(), v = new T.Vector3();
    const L = bb.max.z - bb.min.z, H = bb.max.y - bb.min.y, semi = (bb.max.x - bb.min.x) / 2, zc = (bb.min.z + bb.max.z) / 2;
    const skip = new Set(); (meta.gear || []).forEach(o => o.traverse(q => skip.add(q))); (meta.props || []).forEach(o => skip.add(o)); (meta.plumes || []).forEach(o => skip.add(o));
    const meshes = []; root.traverse(o => { if (!o.isMesh || skip.has(o) || !o.geometry.attributes.position) return; const m = Array.isArray(o.material) ? o.material[0] : o.material; if (m && (m.transparent || /glass|canop/i.test(m.name || ''))) return; meshes.push(o); });
    // all vertices in model space
    const V = [];
    const data = meshes.map(o => {
      const P = o.geometry.attributes.position, M = new T.Matrix4().multiplyMatrices(inv, o.matrixWorld), pos = new Array(P.count);
      for (let k = 0; k < P.count; k++) { v.fromBufferAttribute(P, k).applyMatrix4(M); pos[k] = v.clone(); if (k % 2 === 0) V.push(pos[k]); }
      return { o, M, pos };
    });
    const rear = bb.max.z - L * 0.3;
    // ---- planform sampling: vertical rays through the model on a grid; at each spanwise station the
    // wing is the run of hits along z that carries on from the station outboard of it
    const tris = [];
    data.forEach(D => {
      const gm = D.o.geometry, idx = gm.index ? gm.index.array : null, n = idx ? idx.length / 3 : gm.attributes.position.count / 3;
      for (let t = 0; t < n; t++) { const a = D.pos[idx ? idx[t * 3] : t * 3], b = D.pos[idx ? idx[t * 3 + 1] : t * 3 + 1], c = D.pos[idx ? idx[t * 3 + 2] : t * 3 + 2]; tris.push(a, b, c); }
    });
    const nz = 240, dz = L / nz;
    // all hit heights at z samples along the line x = xs
    const hitsAt = xs => {
      const H2 = Array.from({ length: nz }, () => []);
      for (let i = 0; i < tris.length; i += 3) {
        const a = tris[i], b = tris[i + 1], c = tris[i + 2];
        if ((a.x < xs && b.x < xs && c.x < xs) || (a.x > xs && b.x > xs && c.x > xs)) continue;
        const z0 = Math.min(a.z, b.z, c.z), z1 = Math.max(a.z, b.z, c.z);
        const j0 = Math.max(0, Math.ceil((z0 - bb.min.z) / dz - 0.5)), j1 = Math.min(nz - 1, Math.floor((z1 - bb.min.z) / dz - 0.5));
        const d = (b.x - a.x) * (c.z - a.z) - (c.x - a.x) * (b.z - a.z); if (Math.abs(d) < 1e-9) continue;
        for (let j = j0; j <= j1; j++) {
          const z = bb.min.z + (j + 0.5) * dz;
          const u = ((xs - a.x) * (c.z - a.z) - (c.x - a.x) * (z - a.z)) / d, w = ((b.x - a.x) * (z - a.z) - (xs - a.x) * (b.z - a.z)) / d;
          if (u < -1e-6 || w < -1e-6 || u + w > 1 + 1e-6) continue;
          H2[j].push(a.y + u * (b.y - a.y) + w * (c.y - a.y));
        }
      }
      return H2;
    };
    // runs of samples with a hit near yRef (any height when yRef is null)
    const runsAt = (xs, yRef, band) => {
      const hs = [hitsAt(xs), hitsAt(-xs)], runs = []; let cur = null, gap = 0;
      for (let j = 0; j < nz; j++) {
        const ys = []; hs.forEach(h => h[j].forEach(y => { if (yRef === null || Math.abs(y - yRef) < band) ys.push(y); }));
        if (ys.length) { if (!cur) { cur = { a: j, b: j, ys: [] }; runs.push(cur); } cur.b = j; ys.forEach(y => cur.ys.push(y)); gap = 0; }
        else if (cur && ++gap > 2) cur = null;
      }
      return runs.map(r => { const ys = r.ys.sort((p, q) => p - q); return { le: bb.min.z + r.a * dz, te: bb.min.z + (r.b + 1) * dz, y: ys[ys.length >> 1], thick: ys[Math.floor(ys.length * 0.95)] - ys[Math.floor(ys.length * 0.05)] }; });
    };
    // walk from a start station in and out along the span, following one surface
    const walk = (xsList, iStart, first, bandOf, keepRun) => {
      const out = new Array(xsList.length).fill(null); if (!first) return out;
      out[iStart] = Object.assign({ x: xsList[iStart] }, first);
      [-1, 1].forEach(dir => {
        let prev = out[iStart], prev2 = null;
        for (let i = iStart + dir; i >= 0 && i < xsList.length; i += dir) {
          const xs = xsList[i], slope = prev2 ? (prev.y - prev2.y) / (prev.x - prev2.x) : 0, yRef = prev.y + slope * (xs - prev.x), pc = prev.te - prev.le;
          const rs = runsAt(xs, yRef, bandOf(pc)).filter(r => !keepRun || keepRun(r));
          let best = null, bo = 0; rs.forEach(r => { const o = Math.min(r.te, prev.te) - Math.max(r.le, prev.le); if (o > bo) { bo = o; best = r; } });
          if (!best || Math.abs(best.te - prev.te) > Math.max(0.3, pc * 0.4) || best.te - best.le > pc * 1.8 + 0.5 || best.te - best.le < 0.2) break;
          out[i] = Object.assign({ x: xs }, best); prev2 = prev; prev = out[i];
        }
      });
      return out;
    };
    const bins = 24, xsW = Array.from({ length: bins }, (_, b) => semi * (0.06 + 0.93 * (b + 0.5) / bins));
    const iW = Math.round(bins * 0.68);
    const firstW = (() => { const rs = runsAt(xsW[iW], null, 0).filter(r => r.te - r.le > 0.3 && r.thick < Math.max(0.6, (r.te - r.le) * 0.25)); rs.sort((p, q) => (q.te - q.le) - (p.te - p.le)); return rs[0] || null; })();
    const stW = walk(xsW, iW, firstW, pc => Math.max(0.15, pc * 0.1));
    // the older estimate from vertex percentiles per bin: better on some models, so both are tried
    const stP = [];
    for (let b = 0; b < 10; b++) {
      const x0 = semi * (0.12 + 0.086 * b), x1 = semi * (0.12 + 0.086 * (b + 1));
      const pts = V.filter(p => Math.abs(p.x) >= x0 && Math.abs(p.x) < x1);
      if (pts.length < 12) { stP.push(null); continue; }
      const ym = pct(pts.map(p => p.y), 0.5), thin = pts.filter(p => Math.abs(p.y - ym) < Math.max(0.25, H * 0.12));
      if (thin.length < 8) { stP.push(null); continue; }
      stP.push({ x: (x0 + x1) / 2, y: ym, le: pct(thin.map(p => p.z), 0.03), te: pct(thin.map(p => p.z), 0.97) });
    }
    const tailPts = V.filter(p => p.z > bb.max.z - L * 0.22 && Math.abs(p.x) > semi * 0.14);
    // ---- horizontal tail: thin, flat surfaces in the rear third outside the fuselage
    let tail = null;
    if (tailPts.length > 30) {
      const yt = pct(tailPts.map(p => p.y), 0.35);
      const flat = tailPts.filter(p => Math.abs(p.y - yt) < Math.max(0.2, H * 0.08));
      const tsemi = pct(flat.map(p => Math.abs(p.x)), 0.98);
      if (flat.length > 20 && tsemi > semi * 0.22 && tsemi < semi * (cfg.tailMax || 0.85) && !cfg.tailless) tail = { y: yt, semi: tsemi, le: pct(flat.map(p => p.z), 0.04), te: pct(flat.map(p => p.z), 0.99) };
    }
    // a wing station is real wing only ahead of the tail (or anywhere, on a tailless delta)
    [stW, stP].forEach(st => st.forEach((s, i) => { if (s && tail && Math.abs(s.x) < tail.semi * 1.05 && s.te > tail.le - 0.2) st[i] = null; }));
    // ---- fins: tall surfaces above the fuselage in the rear
    const yTop = bb.min.y + H * 0.62;
    const finPts = V.filter(p => p.z > rear - L * 0.05 && p.y > yTop);
    const fins = [];
    if (finPts.length > 20) {
      const xs = finPts.map(p => p.x), xm = pct(xs.map(Math.abs), 0.5);
      const twin = xm > semi * 0.07;
      const groups = twin ? [finPts.filter(p => p.x > 0), finPts.filter(p => p.x < 0)] : [finPts];
      groups.forEach(g => {
        if (g.length < 15) return;
        const yb = pct(g.map(p => p.y), 0.05), yt2 = pct(g.map(p => p.y), 0.97);
        const lo = g.filter(p => p.y < yb + (yt2 - yb) * 0.3), hi = g.filter(p => p.y > yb + (yt2 - yb) * 0.7);
        if (lo.length < 4 || hi.length < 4) return;
        const f = { side: twin ? Math.sign(g[0].x) : 0, xlo: pct(lo.map(p => p.x), 0.5), xhi: pct(hi.map(p => p.x), 0.5), ylo: yb + (yt2 - yb) * 0.12, yhi: yb + (yt2 - yb) * 0.9,
          telo: pct(lo.map(p => p.z), 0.97), lelo: pct(lo.map(p => p.z), 0.03), tehi: pct(hi.map(p => p.z), 0.97), lehi: pct(hi.map(p => p.z), 0.03) };
        fins.push(f);
      });
    }
    const delta = !tail;
    // tail stations, both ways
    let tstW = null, tstP = null;
    if (tail) {
      const x0 = semi * (cfg.stabIn || 0.15), nb = 8, xsT = Array.from({ length: nb }, (_, b) => x0 + (tail.semi - x0) * (b + 0.5) / nb), band0 = Math.max(0.22, H * 0.09);
      // a tailplane lies in the rear third: that keeps a wing whose trailing edge reaches back that far out of it
      const aft = r => r.le > bb.max.z - L * 0.32 && r.te - r.le > 0.25;
      let iT = -1, firstT = null;
      for (let i = nb - 2; i >= 1 && !firstT; i--) { const rs = runsAt(xsT[i], tail.y, band0).filter(aft); rs.sort((p, q) => q.te - p.te); if (rs[0]) { firstT = rs[0]; iT = i; } }
      tstW = firstT ? walk(xsT, iT, firstT, pc => Math.max(0.15, pc * 0.12), aft).filter(Boolean) : [];
      tstP = [];
      for (let b = 0; b < 4; b++) {
        const a0 = x0 + (tail.semi - x0) * b / 4, a1 = x0 + (tail.semi - x0) * (b + 1) / 4;
        const pts = tailPts.filter(p => Math.abs(p.x) >= a0 && Math.abs(p.x) < a1 && Math.abs(p.y - tail.y) < band0 && p.z > bb.max.z - L * 0.32);
        if (pts.length >= 6) tstP.push({ x: (a0 + a1) / 2, y: pct(pts.map(p => p.y), 0.5), le: pct(pts.map(p => p.z), 0.03), te: pct(pts.map(p => p.z), 0.97) });
      }
    }
    const evaluate = (st, tst) => {
    // ---- surface regions: each is a convex block in model space (half-spaces n.p + d >= 0) with its
    // hinge line. Triangles that cross a block edge are cut along it, so a surface comes out clean even
    // on models whose wing skin is a few large triangles.
    const valid = st.filter(Boolean).sort((a, b) => a.x - b.x), vx0 = valid.length ? valid[0].x - semi * 0.05 : 0, vx1 = valid.length ? valid[valid.length - 1].x + semi * 0.05 : 0;
    const stLin = ax => {
      if (!valid.length) return null;
      let near = 1e9; valid.forEach(s => { near = Math.min(near, Math.abs(s.x - ax)); }); if (near > semi * 0.2) return null;
      if (ax <= valid[0].x) return Object.assign({}, valid[0], { x: ax });
      const n = valid.length - 1; if (ax >= valid[n].x) return Object.assign({}, valid[n], { x: ax });
      for (let i = 0; i < n; i++) { const a = valid[i], b = valid[i + 1]; if (ax >= a.x && ax <= b.x) { const t = (ax - a.x) / Math.max(1e-6, b.x - a.x), l = (p, q) => p + (q - p) * t; return { x: ax, y: l(a.y, b.y), le: l(a.le, b.le), te: l(a.te, b.te) }; } }
      return null;
    };
    const regs = [];
    const mkPlane = (nx, ny, nz, d) => ({ n: new T.Vector3(nx, ny, nz), d });
    // spanwise strip between stations A and B (A.x < B.x, both positive), on side s; f = chord fraction
    const strip = (key, t, s, A, B, f, band, allMoving) => {
      if (!A || !B || B.x - A.x < 0.2) return;
      const cA = A.te - A.le, cB = B.te - B.le; if (cA < 0.3 || cB < 0.3) return;
      const m = 0.08 + (cA + cB) * 0.02;
      const hA = allMoving ? A.le - m : A.te - cA * f, hB = allMoving ? B.le - m : B.te - cB * f;
      const dx = B.x - A.x, kh = (hB - hA) / dx, kt = (B.te - A.te) / dx, ky = (B.y - A.y) / dx;
      const planes = [mkPlane(s, 0, 0, -A.x), mkPlane(-s, 0, 0, B.x),
        mkPlane(-kh * s, 0, 1, -(hA - kh * A.x)), mkPlane(kt * s, 0, -1, A.te + m - kt * A.x),
        mkPlane(-ky * s, 1, 0, -(A.y - ky * A.x) + band), mkPlane(ky * s, -1, 0, (A.y - ky * A.x) + band)];
      const xs = [s * A.x, s * B.x], bbx = new T.Box3(new T.Vector3(Math.min(...xs), Math.min(A.y, B.y) - band, Math.min(hA, hB)), new T.Vector3(Math.max(...xs), Math.max(A.y, B.y) + band, Math.max(A.te, B.te) + m));
      const area = ((A.te + m - hA) + (B.te + m - hB)) / 2 * dx * 2;
      let a, b;
      if (allMoving) { const pz = A.le + cA * 0.45; a = new T.Vector3(s * A.x, A.y, pz); b = new T.Vector3(s * B.x, B.y, pz); }
      else { a = new T.Vector3(s * A.x, A.y, A.te - cA * f); b = new T.Vector3(s * B.x, B.y, B.te - cB * f); }
      // hinge axis points to the right (+x) on both sides: a positive angle is trailing edge down
      const ax = (s > 0 ? b.clone().sub(a) : a.clone().sub(b)); if (allMoving) ax.set(1, 0, 0); else ax.normalize();
      regs.push({ key, t, side: s, planes, bb: bbx, area, piv: s > 0 ? a : b, ax });
    };
    const wingBand = (A, B) => Math.max(0.12, ((A.te - A.le) + (B.te - B.le)) / 2 * 0.07);
    const wingStrip = (key, t, r0, r1) => [1, -1].forEach(s => { if (cfg.sweep) return; const x0 = Math.max(semi * r0, vx0), x1 = Math.min(semi * r1, vx1); if (x1 - x0 < semi * (r1 - r0) * 0.4) return; const A = stLin(x0), B = stLin(x1); if (A && B) strip(key + (s > 0 ? 'R' : 'L'), t, s, A, B, 0.24, wingBand(A, B)); });
    if (delta) wingStrip('evn', 'evn', 0.2, 0.92);
    else { wingStrip('ail', 'ail', 0.6, 0.93); wingStrip('flp', 'flp', 0.2, 0.56); }
    if (tail && tst && tst.length >= 2) {
      const x0 = semi * (cfg.stabIn || 0.15), A = Object.assign({}, tst[0], { x: Math.max(x0, tst[0].x - (tail.semi - x0) / 8) }), B = Object.assign({}, tst[tst.length - 1], { x: Math.min(tail.semi * 1.02, tst[tst.length - 1].x + (tail.semi - x0) / 8) });
      const band = Math.max(0.22, H * 0.09), conv = !!cfg.elevator;
      [1, -1].forEach(s => strip((conv ? 'elv' : 'stab') + (s > 0 ? 'R' : 'L'), conv ? 'elv' : 'stab', s, A, B, 0.32, band, !conv));
    }
    fins.forEach((f, i) => {
      const cl = f.telo - f.lelo, ch = f.tehi - f.lehi; if (cl < 0.3 || ch < 0.3) return;
      const dy = f.yhi - f.ylo, kx = (f.xhi - f.xlo) / dy, hlo = f.telo - cl * 0.3, hhi = f.tehi - ch * 0.3, khy = (hhi - hlo) / dy, kt = (f.tehi - f.telo) / dy;
      const w = Math.max(0.35, L * 0.012), m = 0.08 + (cl + ch) * 0.02;
      const planes = [mkPlane(0, 1, 0, -f.ylo), mkPlane(0, -1, 0, f.yhi),
        mkPlane(1, -kx, 0, -(f.xlo - kx * f.ylo) + w), mkPlane(-1, kx, 0, (f.xlo - kx * f.ylo) + w),
        mkPlane(0, -khy, 1, -(hlo - khy * f.ylo)), mkPlane(0, kt, -1, f.telo + m - kt * f.ylo)];
      const bbx = new T.Box3(new T.Vector3(Math.min(f.xlo, f.xhi) - w, f.ylo, Math.min(hlo, hhi)), new T.Vector3(Math.max(f.xlo, f.xhi) + w, f.yhi, Math.max(f.telo, f.tehi) + m));
      const a = new T.Vector3(f.xlo, f.ylo, hlo), b = new T.Vector3(f.xhi, f.yhi, hhi);
      regs.push({ key: 'rud' + i, t: 'rud', side: 0, planes, bb: bbx, area: ((cl * 0.3 + m) + (ch * 0.3 + m)) / 2 * dy * 2, piv: a, ax: b.clone().sub(a).normalize() });
    });
    const inside = (R, p) => R.planes.every(P => P.n.dot(p) + P.d >= -1e-5);
    const regOf = p => { for (let i = 0; i < regs.length; i++) if (regs[i].bb.containsPoint(p) && inside(regs[i], p)) return i; return -1; };
    // split a convex polygon (points carry barycentric weights w over the source triangle) by a plane
    const splitPoly = (poly, P) => {
      const inn = [], out = [], ev = poly.map(q => P.n.dot(q.p) + P.d);
      for (let i = 0; i < poly.length; i++) {
        const j = (i + 1) % poly.length, a = poly[i], b = poly[j], ea = ev[i], eb = ev[j];
        if (ea >= 0) inn.push(a); else out.push(a);
        if ((ea >= 0) !== (eb >= 0)) {
          const t = ea / (ea - eb), q = { p: a.p.clone().lerp(b.p, t), w: [a.w[0] + (b.w[0] - a.w[0]) * t, a.w[1] + (b.w[1] - a.w[1]) * t, a.w[2] + (b.w[2] - a.w[2]) * t] };
          inn.push(q); out.push({ p: q.p, w: q.w });
        }
      }
      return [inn.length >= 3 ? inn : null, out.length >= 3 ? out : null];
    };
    const polyArea = poly => { let s = 0; for (let i = 1; i + 1 < poly.length; i++) s += triA(poly[0].p, poly[i].p, poly[i + 1].p); return s; };
    const triA = (p, q, r) => new T.Vector3().subVectors(q, p).cross(new T.Vector3().subVectors(r, p)).length() / 2;
    const tb = new T.Box3();
    // pass 1: sort triangles into regions, cutting the ones that cross a region's edge
    const per = [], area = {};
    data.forEach(D => {
      const gm = D.o.geometry, idx = gm.index ? gm.index.array : null, n = idx ? idx.length / 3 : gm.attributes.position.count / 3, base = gm.attributes.position.count;
      const vi = (t, j) => idx ? idx[t * 3 + j] : t * 3 + j;
      const rv = new Int16Array(base).fill(-2); const rof = k => { if (rv[k] === -2) rv[k] = regOf(D.pos[k]); return rv[k]; };
      const moved = {}, keep = [], extra = [];
      const vid = (q, tri) => { for (let c = 0; c < 3; c++) if (q.w[c] > 0.99999) return tri[c]; extra.push({ tri, w: q.w }); return base + extra.length - 1; };
      const emit = (poly, tri, list) => { const ids = poly.map(q => vid(q, tri)); for (let i = 1; i + 1 < ids.length; i++) list.push(ids[0], ids[i], ids[i + 1]); };
      for (let t = 0; t < n; t++) {
        const a = vi(t, 0), b = vi(t, 1), c = vi(t, 2), ra = rof(a);
        if (ra >= 0 && ra === rof(b) && ra === rof(c)) { const k = regs[ra].key; (moved[k] || (moved[k] = [])).push(a, b, c); area[k] = (area[k] || 0) + triA(D.pos[a], D.pos[b], D.pos[c]); continue; }
        tb.makeEmpty(); tb.expandByPoint(D.pos[a]); tb.expandByPoint(D.pos[b]); tb.expandByPoint(D.pos[c]);
        let rest = [[{ p: D.pos[a], w: [1, 0, 0] }, { p: D.pos[b], w: [0, 1, 0] }, { p: D.pos[c], w: [0, 0, 1] }]], cut = false;
        const tri = [a, b, c];
        for (let r = 0; r < regs.length && rest.length; r++) {
          const R = regs[r]; if (!R.bb.intersectsBox(tb)) continue;
          const next = [];
          rest.forEach(poly => {
            let cur = poly, inPart = true;
            for (const P of R.planes) { const [i, o] = splitPoly(cur, P); if (o) next.push(o); if (!i) { inPart = false; break; } cur = i; }
            if (inPart && cur) { const A = polyArea(cur); if (A > 1e-7) { cut = true; const k = R.key; emit(cur, tri, moved[k] || (moved[k] = [])); area[k] = (area[k] || 0) + A; } }
          });
          if (cut) rest = next;
        }
        if (!cut) keep.push(a, b, c); else rest.forEach(poly => emit(poly, tri, keep));
      }
      per.push({ D, moved, keep, extra, base });
    });
    // a surface is kept only when the cut-out has about the area such a surface should have (both
    // skins): a few slivers, or a chunk far bigger than the block, mean the shape was not understood
    const regByKey = {}; regs.forEach(R => { regByKey[R.key] = R; });
    const okKey = {};
    Object.keys(area).forEach(k => { const R = regByKey[k], r = area[k] / Math.max(1e-6, R.area), t = R.t; okKey[k] = r > 0.45 && r < 2.4 && !(cfg.nosurf && cfg.nosurf.indexOf(t) >= 0); });
    // left and right surfaces go together or not at all
    Object.keys(okKey).forEach(k => { if (/[RL]$/.test(k)) { const o = k.slice(0, -1) + (k.endsWith('R') ? 'L' : 'R'); if (!okKey[o]) okKey[k] = false; } });
    let score = 0; Object.keys(okKey).forEach(k => { if (okKey[k]) score += 1 + 0.5 * (1 - Math.min(1, Math.abs(Math.log(area[k] / regByKey[k].area)))); });
    return { per, area, okKey, regByKey, valid, score };
    };
    // try the station estimates together and keep the one that finds the most surfaces, cleanly
    let best = null;
    [[stW, tstW], [stP, tstW], [stW, tstP], [stP, tstP]].forEach(([a, b], i) => { if (i >= 2 && !tail) return; const r = evaluate(a, b); r.which = i; if (!best || r.score > best.score + 1e-6) best = r; });
    const { per, area, okKey, regByKey, valid } = best;
    const groups = {};
    per.forEach(({ D, moved, keep, extra, base }) => {
      const keys = Object.keys(moved).filter(k => okKey[k]);
      if (!keys.length) return;
      const gm = withExtra(D.o.geometry, extra, base);
      const kept = keep.slice(); Object.keys(moved).forEach(k => { if (!okKey[k]) kept.push(...moved[k]); });
      const kg = gm.clone(); kg.setIndex(kept); D.o.geometry = kg;
      keys.forEach(k => { (groups[k] || (groups[k] = [])).push({ o: D.o, M: D.M, geo: compactGeometry(gm, moved[k]) }); });
      if (W.surfDebug) keys.forEach(k => { const b = new T.Box3(), P = gm.attributes.position, q = new T.Vector3(); moved[k].forEach(i => b.expandByPoint(q.fromBufferAttribute(P, i).applyMatrix4(D.M))); (meta.surfDbg || (meta.surfDbg = [])).push(k + ' ' + D.o.name + ' tris ' + moved[k].length / 3 + ' box ' + [b.min.x, b.min.y, b.min.z, b.max.x, b.max.y, b.max.z].map(v => v.toFixed(2)).join(',') + ' reg ' + [regByKey[k].bb.min.x, regByKey[k].bb.min.y, regByKey[k].bb.min.z, regByKey[k].bb.max.x, regByKey[k].bb.max.y, regByKey[k].bb.max.z].map(v => v.toFixed(2)).join(',')); });
    });
    meta.surfMs = Math.round(performance.now() - tStart);
    meta.surfSt = 'set' + best.which + ' ' + valid.map(s => [s.x, s.y, s.le, s.te].map(v => v.toFixed(2)).join(',')).join(' / ') + ' semi ' + semi.toFixed(2) + (tail ? ' tail ' + [tail.semi, tail.le, tail.te].map(v => v.toFixed(2)).join(',') : '');
    meta.surfArea = Object.keys(area).map(k => k + ':' + (area[k] / Math.max(1e-6, regByKey[k].area)).toFixed(2) + (okKey[k] ? '' : 'x')).join(' ');
    const out = [];
    Object.keys(groups).forEach(k => {
      const R = regByKey[k];
      const piv = new T.Group(); piv.name = 'surf_' + k; piv.position.copy(R.piv);
      piv.userData.surf = { t: R.t, side: R.side, ax: R.ax.toArray() };
      groups[k].forEach(g => {
        const m = new T.Mesh(g.geo, g.o.material); m.castShadow = g.o.castShadow; m.receiveShadow = true;
        new T.Matrix4().makeTranslation(-R.piv.x, -R.piv.y, -R.piv.z).multiply(g.M).decompose(m.position, m.quaternion, m.scale);
        piv.add(m);
      });
      root.add(piv); out.push(piv);
    });
    return out;
  }
  // a copy of a geometry with new vertices added: each a weighted blend of a source triangle's corners
  function withExtra(gm, extra, base) {
    if (!extra.length) return gm;
    const ng = new T.BufferGeometry(), n = base + extra.length, get = ['getX', 'getY', 'getZ', 'getW'];
    for (const name of Object.keys(gm.attributes)) {
      const a = gm.attributes[name], sz = a.itemSize, arr = new Float32Array(n * sz);
      for (let k = 0; k < base; k++) for (let c = 0; c < sz; c++) arr[k * sz + c] = a[get[c]](k);
      const blend = /^(position|normal|uv\d?|color|tangent)$/.test(name);
      extra.forEach((e, j) => {
        const o = (base + j) * sz;
        if (blend) { for (let c = 0; c < sz; c++) { let s = 0; for (let q = 0; q < 3; q++) s += e.w[q] * a[get[c]](e.tri[q]); arr[o + c] = s; } }
        else { const q = e.w.indexOf(Math.max(...e.w)); for (let c = 0; c < sz; c++) arr[o + c] = a[get[c]](e.tri[q]); }
        if (name === 'normal') { const l = Math.hypot(arr[o], arr[o + 1], arr[o + 2]) || 1; arr[o] /= l; arr[o + 1] /= l; arr[o + 2] /= l; }
        if (name === 'tangent' && sz === 4) arr[o + 3] = a.getW(e.tri[0]);
      });
      ng.setAttribute(name, new T.BufferAttribute(arr, sz));
    }
    return ng;
  }

  // the model files that carry these aircraft
  W.modelKeysFor = ids => { const set = new Set(ids); return Object.keys(CFG).filter(k => CFG[k].ids.some(id => set.has(id))); };
  W.loadModels = async function (onProgress, only) {
    if (!window.wosAPI || !window.wosAPI.model || !T.GLTFLoader) return;
    const loader = new T.GLTFLoader(), keys = only || Object.keys(CFG);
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
        const nm = normalise(g.scene, cfg), root = nm.root; let bb = nm.bb;
        if (cfg.fold) cfg.fold.forEach(f => { const n = foldParts(root, f); if (!n) console.warn('model ' + k + ': nothing to fold'); });
        // a folded part (a tanker's boom raised to its stowed place) may have set the lowest point
        if (cfg.fold && cfg.refit) { root.updateMatrixWorld(true); bb = new T.Box3().setFromObject(root, true); }
        const pr = cfg.prop ? splitProp(root, bb) : null;
        const multi = !cfg.prop && CFG[k].ids.some(id => W.AC[id] && W.AC[id].prop && (W.AC[id].engines || 1) > 1) ? (cfg.propCyl ? cylProps(root, cfg.propCyl) : splitPropsMulti(root, bb)) : null;
        const meta = analyse(root, bb, cfg, k);
        if (pr) { meta.props = [pr.mesh]; meta.disc = pr.disc; }
        if (multi && multi.length) { meta.props = multi; meta.hubs = true; }
        if (cfg.sweep) { const ws = sweepWings(root, cfg.sweep); if (ws.length === 2) meta.wings = ws; else console.warn('model ' + k + ': swing wings not found'); }
        {
          // anti-collision beacon on the top skin of the spine, behind the cockpit
          root.updateMatrixWorld(true);
          const zb = (bb.min.z + bb.max.z) / 2 + meta.length * 0.1;
          const hit = new T.Raycaster(new T.Vector3(0, 60, zb), new T.Vector3(0, -1, 0), 0, 120).intersectObject(root, true).find(h => h.object.isMesh && !(h.object.material && h.object.material.transparent));
          meta.beacon = new T.Vector3(0, hit ? hit.point.y + 0.06 : meta.height * 0.3, zb);
        }
        try { meta.surfaces = splitSurfaces(root, bb, meta, cfg); } catch (e) { console.warn('surfaces ' + k, e); meta.surfaces = []; }
        if (cfg.pg) {
          // gear modelled here: nothing of the airframe itself is hidden when it retracts
          const pg = buildGear(root, bb, cfg);
          meta.gear = pg.parts; meta.gearH = -pg.groundY;
        } else if (cfg.gearBoxes) {
          meta.gear = meta.gear.concat(boxGear(root, cfg.gearBoxes));
        } else {
          const named = meta.gear.filter(o => /gear|wheel|tire|tyre|strut|landing/i.test(o.name || ''));
          // named gear parts first, then whatever is still standing on the ground and the legs above it
          const cut = cfg.gearCut || (cfg.prop ? 0.55 : 0.75);
          if (cfg.noAutoGear) { if (named.length < 3) { const sg = splitGear(root, bb, cut); if (sg.length) meta.gear = meta.gear.concat(sg); } }
          else {
            const hidden = new Set(); meta.gear.forEach(o => o.traverse(q => hidden.add(q)));
            const vis = []; root.traverse(o => { if (o.isMesh && hidden.has(o)) { vis.push([o, o.visible]); o.visible = false; } });
            const sg = autoGear(root, bb, cut, hidden); vis.forEach(([o, v]) => { o.visible = v; });
            if (sg.length) meta.gear = meta.gear.concat(sg);
          }
          if (cfg.gearExtra) meta.gear = meta.gear.concat(boxGear(root, cfg.gearExtra));
        }
        meta.plumes.forEach(o => { o.visible = false; });
        const hp = W.gltfHardpoints ? W.gltfHardpoints(root, bb, meta.tips) : null;
        if (!/^(F22|F35|SU57|SR71)$/.test(k)) meta.slots = hp;
        meta.decal = hp && hp.find(q => q.frac <= 0.75) || (hp && hp[0]);
        try { if (W.Livery) W.Livery.bake(root, meta); } catch (e) { console.warn('livery bake ' + k, e); }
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
    let painted = false;
    try { painted = !!(W.Livery && W.Livery.apply(grp, m, ac, ins, meta, t.cfg)); } catch (e) { console.warn('livery ' + ac.id, e); }
    const tint = painted ? null : TINT[ins];
    if (tint) m.traverse(o => {
      if (!o.isMesh || !o.material || o.material.transparent || /glass|canop/i.test(o.material.name || '')) return;
      const key = o.material.uuid + ins;
      if (!tintCache[key]) { const c = o.material.clone(); c.color.multiply(new T.Color(tint[0], tint[1], tint[2])); tintCache[key] = c; }
      o.material = tintCache[key];
    });
    // the nation's insignia on the upper wings and the fuselage sides
    if (!painted && ins && W.insigniaMaterial && meta.decal) {
      const d = meta.decal, sz = Math.min(2.2, Math.max(0.6, d.chord * 0.45)), im = W.insigniaMaterial(ins);
      [1, -1].forEach(sx => { const p = new T.Mesh(new T.PlaneGeometry(sz, sz), im); p.rotation.x = -Math.PI / 2; p.position.set(sx * d.x, d.y + 0.1 + d.chord * 0.035 + 0.03, d.z); p.renderOrder = 3; p.userData.decal = true; grp.add(p); });
    }
    // map the template's special meshes to the clone (same traversal order)
    const srcList = [], dstList = [];
    t.root.traverse(o => srcList.push(o)); m.traverse(o => dstList.push(o));
    const map = o => dstList[srcList.indexOf(o)];
    const gear = meta.gear.map(map).filter(Boolean), up = meta.gearUp.map(map).filter(Boolean);
    up.forEach(o => { o.visible = false; });
    // hydraulic retraction: the gear is grouped into legs (nose, left, right); each leg swings about
    // the top of its strut, the nose gear and fuselage-mounted mains forward, wing-mounted mains
    // inward, over about five seconds with a slow start and a cushioned stop, then the wells close
    const rlegs = buildLegs(grp, gear, t.cfg || {});
    let gv = true, k = 1, want = true, last = performance.now();
    const pose = () => {
      rlegs.forEach(L => {
        const e = Math.min(1, Math.max(0, (1 - k) * L.rate - L.delay)), a = (e < 0.5 ? 2 * e * e : 1 - Math.pow(-2 * e + 2, 2) / 2) * L.angle;
        if (L.slide) { const f = a / L.angle; L.parts.forEach(q => { q.o.position.copy(q.p0).addScaledVector(q.lift, f); }); return; }
        L.parts.forEach(q => { const R = new T.Quaternion().setFromAxisAngle(q.axis, a); q.o.position.copy(q.p0).sub(q.piv).applyQuaternion(R).add(q.piv); q.o.quaternion.copy(R).multiply(q.q0); });
      });
      const allUp = k <= 0.001;
      if (allUp !== !gv) { gv = !allUp; gear.forEach(o => { o.visible = gv; }); up.forEach(o => { o.visible = !gv; }); }
    };
    grp.userData.gear = {
      get visible() { return gv; },
      get k() { return k; },
      set visible(v) {
        const now = performance.now(), dt = Math.min(0.1, (now - last) / 1000); last = now;
        want = v;
        if (grp.userData.gearInstant || !rlegs.length) { const t = v ? 1 : 0; if (t !== k) { k = t; pose(); } return; }
        const tgt = v ? 1 : 0; if (k === tgt) return;
        k = v ? Math.min(1, k + dt / 6.0) : Math.max(0, k - dt / 5.2);
        pose();
      },
      snap(v) { want = v; k = v ? 1 : 0; last = performance.now(); pose(); }
    };
    // propellers spin about the nose axis
    const props = [];
    grp.updateMatrixWorld(true);
    if (meta.hubs) meta.props.map(map).filter(Boolean).forEach(h => props.push(h));
    else meta.props.map(map).filter(Boolean).forEach(o => {
      const b = new T.Box3().setFromObject(o), c = b.getCenter(new T.Vector3());
      const piv = new T.Group(); piv.position.set(0, c.y, c.z); grp.add(piv); piv.updateMatrixWorld(true);
      piv.attach(o); props.push(piv);
    });
    if (props.length) grp.userData.props = props;
    if (meta.wings) { grp.userData.wings = meta.wings.map(map).filter(Boolean); grp.userData.sweepCfg = t.cfg.sweep; }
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
    // on swing wings the tip lights ride on the moving panels
    if (grp.userData.wings) { grp.updateMatrixWorld(true); [g, r].forEach(l => { const w = grp.userData.wings.find(h => Math.sign(l.position.x) === h.userData.side); if (w) w.attach(l); }); }
    const bc = lamp(0xff2020); bc.position.copy(meta.beacon); grp.add(bc); grp.userData.beacon = bc;
    grp.userData.tips = meta.tips.map(v => v.clone());
    const tz = (meta.tips[0].z + meta.tips[1].z) / 2;
    grp.userData.vapor = { z: tz - meta.length * 0.12, y: 0, r: Math.max(meta.span * 0.36, 1.5) };
    grp.userData.length = meta.length; grp.userData.span = meta.span; grp.userData.gearH = meta.gearH;
    const nKids = grp.children.length;
    // the Tomcat carries its weapons under the fixed glove and the fuselage, never on the moving panels
    let slots = meta.slots;
    if (slots && t.cfg.sweep && t.cfg.sweep.gloveStores) { const px = t.cfg.sweep.pivot[0]; const inb = slots.filter(q => q.x < px * 0.95); slots = inb.length ? inb : slots.map(q => Object.assign({}, q, { x: Math.min(q.x, px * 0.85) })); }
    grp.userData.stores = (slots && (ac.aam || ac.bombs) && W.hangStores) ? W.hangStores(grp, ac, slots) : { aam: [], bomb: [] };
    // stores and pylons out on swing wings travel with the panel and swivel to stay pointing ahead
    if (grp.userData.wings) {
      const px = t.cfg.sweep.pivot[0]; grp.updateMatrixWorld(true);
      const wb = grp.userData.wings.map(h => new T.Box3().setFromObject(h));
      grp.children.slice(nKids).concat(grp.children.filter(o => o.userData.decal)).forEach(o => { if (Math.abs(o.position.x) <= px) return; const wi = grp.userData.wings.findIndex(h => Math.sign(o.position.x) === h.userData.side); if (wi < 0) return; const w = grp.userData.wings[wi], b = wb[wi];
        // only what really sits on the panel: inside its outline, and for markings on its upper skin
        const p = o.position; if (p.x < b.min.x - 0.3 || p.x > b.max.x + 0.3 || p.z < b.min.z - 0.3 || p.z > b.max.z + 0.3) return;
        if (o.userData.decal && p.y < b.min.y + (b.max.y - b.min.y) * 0.3) return; w.attach(o); if (!o.userData.decal) o.userData.swivel = o.rotation.y; });
    }
    if (meta.eye) grp.userData.eye = meta.eye.clone();
    grp.userData.cockpit = !!(CFG[BY_ID[ac.id]].pit && meta.eye);
    if (CFG[BY_ID[ac.id]].gen) grp.userData.genEyeCfg = new T.Vector3().fromArray(CFG[BY_ID[ac.id]].gen);
    grp.userData.gltf = BY_ID[ac.id];
    // a modelled speed brake (folded closed at load) opens back about its hinge in flight
    const sb = []; m.traverse(o => { if (o.userData.sbHinge) sb.push({ obj: o, hinge: new T.Vector3().copy(o.userData.sbHinge), angle: o.userData.sbAngle, pos0: o.position.clone(), quat0: o.quaternion.clone() }); });
    if (sb.length) grp.userData.sbParts = sb;
    // control surfaces: each hangs from its hinge line
    const surf = []; m.traverse(o => { if (o.userData.surf) surf.push({ obj: o, t: o.userData.surf.t, side: o.userData.surf.side, ax: new T.Vector3().fromArray(o.userData.surf.ax) }); });
    if (surf.length) grp.userData.surfaces = surf;
    // oleo legs shorten as the gear takes the weight
    const legs = []; m.traverse(o => { if (o.userData.leg) legs.push({ obj: o, len: o.userData.leg, y0: o.position.y }); else if (o.userData.wheel) legs.push({ obj: o, wheel: true, y0: o.position.y }); });
    if (legs.length) grp.userData.gearLegs = legs;
    return grp;
  };
})();

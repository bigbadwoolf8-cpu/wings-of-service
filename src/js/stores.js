// Weapons on the aircraft and in flight: air-to-air missiles, general-purpose and guided bombs,
// pylons, and the hardpoints on glTF airframes.
'use strict';
(function () {
  const W = window.WOS, T = THREE;
  const mats = {};
  const M = (k, c, o) => mats[k] || (mats[k] = new T.MeshStandardMaterial(Object.assign({ color: c, roughness: 0.55, metalness: 0.25 }, o || {})));

  // a body of revolution from a radius profile [[z, r], ...] (z along -Z is forward)
  function lathe(profile, seg) {
    const pts = profile.map(p => new T.Vector2(Math.max(0.0005, p[1]), p[0]));
    const g = new T.LatheGeometry(pts, seg || 14);
    g.rotateX(Math.PI / 2); // lathe axis Y -> Z
    return g;
  }
  function fin(span, root, tip, sweep, thick) {
    const s = new T.Shape(); s.moveTo(0, 0); s.lineTo(root, 0); s.lineTo(sweep + tip, span); s.lineTo(sweep, span); s.closePath();
    const g = new T.ExtrudeGeometry(s, { depth: thick, bevelEnabled: false });
    g.translate(0, 0, -thick / 2); g.rotateY(-Math.PI / 2); // chord along +Z, span along +Y
    return g;
  }
  function cross(g, geo, mat, z, n, rot) {
    for (let i = 0; i < (n || 4); i++) { const m = new T.Mesh(geo, mat); m.position.z = z; const h = new T.Group(); h.rotation.z = i * Math.PI * 2 / (n || 4) + (rot || 0); h.add(m); g.add(h); }
  }

  const cache = {};
  // kind 'srm' (short range, Sidewinder / R-73 style) or 'mrm' (medium range, AMRAAM / R-77 style)
  W.makeAAM = function (kind) {
    kind = kind || 'srm';
    if (!cache[kind]) {
      const g = new T.Group(), L = kind === 'mrm' ? 3.65 : 2.9, r = kind === 'mrm' ? 0.089 : 0.064;
      const body = M('mslW', 0xe9e9e6), band = M('mslY', 0xd8b02a), dome = M('mslD', 0x6b5a3a, { roughness: 0.2, metalness: 0.1 }), finM = M('mslF', 0xcfcfcb);
      const z0 = -L / 2;
      g.add(new T.Mesh(lathe([[z0, 0], [z0 + 0.04, r * 0.7], [z0 + 0.12, r], [L / 2 - 0.05, r], [L / 2, r * 0.75]]), body));
      const d = new T.Mesh(new T.SphereGeometry(r * 1.001, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2), dome); d.rotation.x = -Math.PI / 2; d.position.z = z0 + 0.12; d.scale.set(1, 1, kind === 'mrm' ? 2.4 : 1.3); g.add(d);
      [0.35, 0.42].forEach(f => { const b = new T.Mesh(new T.CylinderGeometry(r * 1.01, r * 1.01, 0.04, 14, 1, true), band); b.rotation.x = Math.PI / 2; b.position.z = z0 + L * f; g.add(b); });
      if (kind === 'srm') {
        cross(g, fin(0.12, 0.2, 0.06, 0.12, 0.01), finM, z0 + 0.28, 4, Math.PI / 4);       // canards
        cross(g, fin(0.2, 0.32, 0.12, 0.2, 0.012), finM, L / 2 - 0.36, 4, Math.PI / 4);  // tail wings with rollerons
      } else {
        cross(g, fin(0.11, 0.42, 0.08, 0.3, 0.01), finM, -0.25, 4, Math.PI / 4);           // mid-body strakes
        cross(g, fin(0.17, 0.3, 0.1, 0.2, 0.012), finM, L / 2 - 0.32, 4, Math.PI / 4);   // tail control fins
      }
      const noz = new T.Mesh(new T.CylinderGeometry(r * 0.55, r * 0.7, 0.06, 12, 1, true), M('mslN', 0x2a2a2a, { metalness: 0.6 })); noz.rotation.x = Math.PI / 2; noz.position.z = L / 2 + 0.02; g.add(noz);
      g.userData.length = L;
      cache[kind] = g;
    }
    const c = cache[kind].clone(); c.userData = { length: cache[kind].userData.length, kind };
    return c;
  };
  // guided: laser-guided bomb with seeker and canards, else a low-drag general-purpose bomb
  W.makeBomb = function (guided) {
    const key = guided ? 'gbu' : 'mk82';
    if (!cache[key]) {
      const g = new T.Group(), L = guided ? 3.3 : 2.2, r = 0.14;
      const olive = M('bombO', 0x5c6650, { roughness: 0.7, metalness: 0.1 }), band = M('bombY', 0xd8c23a), fm = M('bombF', 0x4f5846, { roughness: 0.7 });
      const z0 = -L / 2;
      if (guided) {
        g.add(new T.Mesh(lathe([[z0, 0], [z0 + 0.05, 0.07], [z0 + 0.5, 0.08], [z0 + 0.55, r * 0.85], [z0 + 1.0, r], [L / 2 - 0.55, r], [L / 2 - 0.2, r * 0.6], [L / 2, r * 0.55]]), olive));
        const seeker = new T.Mesh(new T.SphereGeometry(0.075, 12, 8), M('bombS', 0x777777, { metalness: 0.7, roughness: 0.2 })); seeker.position.z = z0; g.add(seeker);
        cross(g, fin(0.1, 0.18, 0.08, 0.1, 0.01), fm, z0 + 0.15, 4, Math.PI / 4);
        cross(g, fin(0.26, 0.5, 0.3, 0.2, 0.012), fm, L / 2 - 0.55, 4, Math.PI / 4);
      } else {
        g.add(new T.Mesh(lathe([[z0, 0], [z0 + 0.1, 0.06], [z0 + 0.45, r * 0.85], [z0 + 0.8, r], [L / 2 - 0.65, r], [L / 2 - 0.3, r * 0.55], [L / 2, r * 0.5]]), olive));
        cross(g, fin(0.2, 0.42, 0.3, 0.12, 0.012), fm, L / 2 - 0.45, 4, Math.PI / 4);
      }
      const b = new T.Mesh(new T.CylinderGeometry(r * 0.9, r * 0.9, 0.05, 14, 1, true), band); b.rotation.x = Math.PI / 2; b.position.z = z0 + (guided ? 0.75 : 0.35); g.add(b);
      g.userData.length = L;
      cache[key] = g;
    }
    const c = cache[key].clone(); c.userData = { length: cache[key].userData.length, guided };
    return c;
  };
  W.makePylon = function (len, h) {
    const g = new T.Mesh(new T.BoxGeometry(0.09, h, len), M('pyl', 0x8a9096, { metalness: 0.3 }));
    return g;
  };
  // a small hot glow at the missile's tail while the motor burns
  W.makeMotorGlow = function (r) {
    const m = new T.Mesh(new T.ConeGeometry(r * 1.4, r * 9, 10, 1, true), new T.MeshBasicMaterial({ color: new T.Color(0xffc070).multiplyScalar(6), transparent: true, opacity: 0.85, blending: T.AdditiveBlending, depthWrite: false }));
    m.rotation.x = Math.PI / 2; m.position.z = r * 4.5;
    const g = new T.Group(); g.add(m); return g;
  };

  // Hardpoints under the wings of a normalised glTF airframe (nose -Z, metres)
  W.gltfHardpoints = function (root, bb, tips) {
    root.updateMatrixWorld(true);
    const v = new T.Vector3(), pts = [];
    root.traverse(o => {
      if (!o.isMesh || !o.geometry.attributes.position || /gear_split|prop_/.test(o.name)) return;
      const p = o.geometry.attributes.position, step = Math.max(1, Math.floor(p.count / 20000));
      for (let i = 0; i < p.count; i += step) { v.fromBufferAttribute(p, i).applyMatrix4(o.matrixWorld); pts.push(v.x, v.y, v.z); }
    });
    const half = (bb.max.x - bb.min.x) / 2, L = bb.max.z - bb.min.z, H = bb.max.y - bb.min.y;
    const tipZ = (tips[0].z + tips[1].z) / 2;
    const slots = [];
    [0.88, 0.7, 0.54, 0.4].forEach(f => {
      const xs = half * f, win = Math.max(0.15, half * 0.04);
      let ymax = -1e9;
      const zlo = tipZ - L * 0.32, zhi = tipZ + L * 0.12;
      for (let i = 0; i < pts.length; i += 3) if (Math.abs(pts[i] - xs) < win && pts[i + 2] > zlo && pts[i + 2] < zhi && pts[i + 1] > bb.min.y + H * 0.2) ymax = Math.max(ymax, pts[i + 1]);
      if (ymax < -1e8) return;
      let z0 = 1e9, z1 = -1e9;
      for (let i = 0; i < pts.length; i += 3) if (Math.abs(pts[i] - xs) < win && pts[i + 2] > zlo && pts[i + 2] < zhi && pts[i + 1] > ymax - 0.45) { z0 = Math.min(z0, pts[i + 2]); z1 = Math.max(z1, pts[i + 2]); }
      const chord = z1 - z0; if (!(chord > 0.4)) return;
      slots.push({ x: xs, y: ymax - 0.1 - chord * 0.035, z: z0 + chord * 0.45, chord, frac: f });
    });
    return slots;
  };
  // Hang the aircraft's missiles and bombs on the slots; returns { aam: [...], bomb: [...] }
  W.hangStores = function (grp, ac, slots) {
    const stores = { aam: [], bomb: [] };
    if (!slots || !slots.length) return stores;
    const nA = Math.min(ac.aam || 0, 6), nB = Math.min(ac.bombs || 0, 4);
    const big = ac.role === 'interceptor' || ac.role === 'fighter';
    let si = 0;
    const put = (kind, k) => {
      const s = slots[si++]; if (!s) return;
      [1, -1].forEach(sx => {
        const m = kind === 'aam' ? W.makeAAM(k) : W.makeBomb(!!ac.guided);
        const r = kind === 'aam' ? (k === 'mrm' ? 0.089 : 0.064) : 0.14, ph = 0.16;
        const py = W.makePylon(Math.min(1.3, s.chord * 0.5), ph); py.position.set(sx * s.x, s.y - ph / 2 + 0.02, s.z + 0.15); grp.add(py);
        m.position.set(sx * s.x, s.y - ph - r, s.z + 0.2); grp.add(m);
        stores[kind].push(m);
      });
    };
    for (let i = 0; i < Math.ceil(nA / 2); i++) put('aam', i === 0 ? 'srm' : (big ? 'mrm' : 'srm'));
    for (let i = 0; i < Math.ceil(nB / 2); i++) put('bomb');
    return stores;
  };
})();

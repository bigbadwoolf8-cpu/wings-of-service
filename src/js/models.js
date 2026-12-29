// Low-poly parametric aircraft, carrier and ground-object models.
'use strict';
(function () {
  const W = window.WOS;
  const T = THREE;
  const D2R = Math.PI / 180;

  // ---------------- materials and textures ----------------
  const texCache = {};
  // Procedural livery: base colour, subtle weathering noise, panel lines, optional two-tone camouflage
  function livery(color, camo) {
    const key = color + '|' + (camo || '');
    if (texCache[key]) return texCache[key];
    const S = 512, c = document.createElement('canvas'); c.width = c.height = S;
    const x = c.getContext('2d');
    const base = new T.Color(color);
    x.fillStyle = '#' + base.getHexString(); x.fillRect(0, 0, S, S);
    let seed = (color * 9301 + 49297) % 233280;
    const rnd = () => { seed = (seed * 9301 + 49297) % 233280; return seed / 233280; };
    if (camo) {
      camo.forEach((cc, k) => {
        x.fillStyle = '#' + new T.Color(cc).getHexString();
        for (let i = 0; i < 14; i++) {
          x.beginPath(); const cx = rnd() * S, cy = rnd() * S, r0 = 30 + rnd() * 70;
          for (let a = 0; a < 12; a++) { const ang = a / 12 * Math.PI * 2, rr = r0 * (0.6 + rnd() * 0.6); x.lineTo(cx + Math.cos(ang) * rr * 1.6, cy + Math.sin(ang) * rr); }
          x.closePath(); x.fill();
        }
      });
    }
    // weathering
    const img = x.getImageData(0, 0, S, S), d = img.data;
    for (let i = 0; i < d.length; i += 4) { const n = (rnd() - 0.5) * 4; d[i] += n; d[i + 1] += n; d[i + 2] += n; }
    x.putImageData(img, 0, 0);
    // panel lines
    x.strokeStyle = 'rgba(0,0,0,0.28)'; x.lineWidth = 1.2;
    for (let i = 1; i < 8; i++) { const y = i * S / 8 + (rnd() - 0.5) * 10; x.beginPath(); x.moveTo(0, y); x.lineTo(S, y); x.stroke(); }
    for (let i = 0; i < 26; i++) { const xx = rnd() * S, y0 = Math.floor(rnd() * 8) * S / 8; x.beginPath(); x.moveTo(xx, y0); x.lineTo(xx, y0 + S / 8); x.stroke(); }
    x.fillStyle = 'rgba(0,0,0,0.18)';
    for (let i = 0; i < 120; i++) x.fillRect(rnd() * S, rnd() * S, 2, 2);
    const t = new T.CanvasTexture(c);
    t.wrapS = t.wrapT = T.RepeatWrapping; t.anisotropy = 4;
    if (T.SRGBColorSpace) t.colorSpace = T.SRGBColorSpace;
    texCache[key] = t;
    return t;
  }
  const matCache = {};
  let curCamo = null;
  // Painted skin (with livery texture) or plain part (opts.plain)
  function mat(color, opts) {
    opts = opts || {};
    const painted = !opts.plain && !opts.transparent;
    const key = color + JSON.stringify(opts) + (painted ? '|' + (curCamo || '') : '');
    if (!matCache[key]) {
      const o = { color: painted ? 0xffffff : color, roughness: opts.roughness !== undefined ? opts.roughness : 0.55, metalness: opts.metalness !== undefined ? opts.metalness : 0.2, side: T.DoubleSide };
      if (painted) o.map = livery(color, curCamo);
      if (opts.transparent) { o.transparent = true; o.opacity = opts.opacity || 0.85; }
      if (opts.emissive) o.emissive = new T.Color(opts.emissive);
      matCache[key] = new T.MeshStandardMaterial(o);
    }
    return matCache[key];
  }
  const GLASS = () => mat(0x26394d, { plain: true, transparent: true, opacity: 0.82, metalness: 0.9, roughness: 0.06 });
  const METAL = () => mat(0x4a4d52, { plain: true, metalness: 0.85, roughness: 0.35 });
  const DARK = () => mat(0x1c1e21, { plain: true, roughness: 0.8 });
  const GREY = () => mat(0x9aa0a6, { plain: true, metalness: 0.6, roughness: 0.4 });

  const CAMO = { SU30MKI: [0x5e6b78], SU30SM: [0x8e9aa6], SU30SMN: [0x5b6876], SU35S: [0x8fb2cf], JAGUAR: [0x4a5238, 0x6b5a3e], SU25: [0x4f5a3a, 0x7a6845], A10: [0x5a6268], MIG29UPG: [0x6f7c88], SU34: [0x5e7189], TEJAS: [0x8090a0], MIG21: [0x6b7682] };

  // Builder state for the aircraft being built
  let B = null;

  // ---------------- geometry helpers ----------------
  // Smooth a sparse radius profile with a Catmull-Rom spline
  function smoothProfile(profile, n) {
    const pts = profile.map(p => new T.Vector2(p[0], p[1]));
    const curve = new T.SplineCurve(pts);
    return curve.getPoints(n);
  }
  // Fuselage from a radius profile [[pos 0..1 from tail to nose, radius factor]]
  function fuselage(len, r, profile, color, segs, squash) {
    const sp = smoothProfile(profile, 40).map(p => new T.Vector2(Math.max(0.002, p.y * r), (p.x - 0.5) * len));
    const g = new T.LatheGeometry(sp, Math.max(20, (segs || 10) * 2.5 | 0));
    g.rotateX(-Math.PI / 2);
    if (squash) g.scale(squash[0], squash[1], 1);
    // UV: wrap texture twice along the length
    const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setY(i, uv.getY(i) * Math.max(1, len / 8));
    g.computeVertexNormals();
    const m = new T.Mesh(g, mat(color));
    if (!B.fuselage) B.fuselage = { len, r, squash: squash || [1, 1] };
    return m;
  }
  // NACA 4-digit symmetric half thickness at chord fraction xc for thickness ratio t
  const naca = (xc, t) => 5 * t * (0.2969 * Math.sqrt(xc) - 0.126 * xc - 0.3516 * xc * xc + 0.2843 * xc * xc * xc - 0.1036 * xc * xc * xc * xc);
  // Airfoil surface between two sections. Local frame: span +X, thickness Y, chord +Z (LE at z).
  function airfoilGeometry(sections, n) {
    n = n || 12;
    const pos = [], uv = [], idx = [];
    const ring = 2 * n;
    sections.forEach((s, k) => {
      for (let j = 0; j < ring; j++) {
        let xc, sgn;
        if (j < n) { xc = (1 - Math.cos(Math.PI * (n - j) / n)) / 2; sgn = 1; } // upper TE -> LE
        else { xc = (1 - Math.cos(Math.PI * (j - n) / n)) / 2; sgn = -1; } // lower LE -> TE
        const yt = naca(Math.max(0, xc), s.t) * s.chord;
        pos.push(s.x, s.y + sgn * yt, s.z + xc * s.chord);
        uv.push(k / (sections.length - 1), xc);
      }
    });
    for (let k = 0; k < sections.length - 1; k++) for (let j = 0; j < ring; j++) {
      const a = k * ring + j, b = k * ring + (j + 1) % ring, c = (k + 1) * ring + j, d = (k + 1) * ring + (j + 1) % ring;
      idx.push(a, c, b, b, c, d);
    }
    // caps
    [0, sections.length - 1].forEach((k, e) => {
      const s = sections[k], ci = pos.length / 3;
      pos.push(s.x, s.y, s.z + s.chord * 0.4); uv.push(e, 0.4);
      for (let j = 0; j < ring; j++) { const a = k * ring + j, b = k * ring + (j + 1) % ring; if (e === 0) idx.push(ci, b, a); else idx.push(ci, a, b); }
    });
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
    g.setIndex(idx); g.computeVertexNormals();
    return g;
  }
  function mirrorX(g) {
    const m = g.clone(); m.scale(-1, 1, 1);
    const ix = m.index.array; for (let i = 0; i < ix.length; i += 3) { const t = ix[i + 1]; ix[i + 1] = ix[i + 2]; ix[i + 2] = t; }
    m.index.needsUpdate = true; m.computeVertexNormals();
    return m;
  }
  function tRatio(thick, chord, lo, hi) { return Math.min(hi || 0.12, Math.max(lo || 0.045, thick / Math.max(0.5, chord) * 0.9 + 0.035)); }
  // Wing planform: halfSpan, rootChord, tipChord, sweep (aft offset of tip leading edge). Returns a pair (right+left).
  function wingPair(half, root, tip, sweep, thick, color, opts) {
    opts = opts || {};
    const tr = tRatio(thick, root), tt = tr * 0.75;
    const secs = [{ x: 0, y: 0, z: 0, chord: root, t: tr }, { x: half * 0.5, y: 0, z: sweep * 0.5, chord: (root + tip) / 2, t: (tr + tt) / 2 }, { x: half, y: 0, z: sweep, chord: tip, t: tt }];
    const g = airfoilGeometry(secs, 12);
    const grp = new T.Group();
    const r = new T.Mesh(g, mat(color));
    const l = new T.Mesh(mirrorX(g), mat(color));
    const dih = (opts.dihedral || 0) * D2R;
    r.rotation.z = dih; l.rotation.z = -dih;
    r.position.x = opts.offset || 0; l.position.x = -(opts.offset || 0);
    grp.add(r, l);
    grp.userData = { half, root, tip, sweep, tr, tt, dih, offset: opts.offset || 0, r, l };
    if (!B.mainWing && !opts.notMain) B.mainWing = grp;
    return grp;
  }
  // Vertical fin: height, root chord, tip chord, sweep. Upright along +y with chord along +z.
  function fin(h, root, tip, sweep, thick, color) {
    const tr = tRatio(thick, root, 0.04, 0.09);
    const g = airfoilGeometry([{ x: 0, y: 0, z: 0, chord: root, t: tr }, { x: h, y: 0, z: sweep, chord: tip, t: tr * 0.7 }], 10);
    g.rotateZ(Math.PI / 2); // span X -> +Y
    g.computeVertexNormals();
    return new T.Mesh(g, mat(color));
  }
  function cyl(rt, rb, h, color, segs, opts) {
    const g = new T.CylinderGeometry(rt, rb, h, Math.max(16, segs || 8));
    g.rotateX(Math.PI / 2);
    return new T.Mesh(g, typeof color === 'object' ? color : mat(color, opts));
  }
  function box(x, y, z, color, opts) { return new T.Mesh(new T.BoxGeometry(x, y, z), typeof color === 'object' ? color : mat(color, Object.assign({ plain: true }, opts || {}))); }
  function sphere(r, color, opts) { return new T.Mesh(new T.SphereGeometry(r, 16, 10), typeof color === 'object' ? color : mat(color, opts)); }

  // Nation insignia textures
  const insCache = {};
  function insignia(kind) {
    if (insCache[kind]) return insCache[kind];
    const c = document.createElement('canvas'); c.width = c.height = 256;
    const x = c.getContext('2d'); x.scale(2, 2);
    const ring = (r, col) => { x.fillStyle = col; x.beginPath(); x.arc(64, 64, r, 0, Math.PI * 2); x.fill(); };
    const star = (cx, cy, R, col) => {
      x.fillStyle = col; x.beginPath();
      for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5; const rr = i % 2 ? R * 0.4 : R; x.lineTo(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr); }
      x.closePath(); x.fill();
    };
    const poly = (pts, col) => { x.fillStyle = col; x.beginPath(); pts.forEach(p => x.lineTo(p[0], p[1])); x.closePath(); x.fill(); };
    // fictional nations
    if (kind === 'aur') { ring(60, '#f1faee'); ring(52, '#1d3557'); star(64, 64, 44, '#e9b44c'); }
    else if (kind === 'tam') { poly([[64, 6], [122, 112], [6, 112]], '#f4f1de'); poly([[64, 20], [108, 104], [20, 104]], '#0f766e'); poly([[64, 52], [88, 98], [40, 98]], '#e9c46a'); }
    else if (kind === 'wes') { poly([[64, 4], [124, 64], [64, 124], [4, 64]], '#d9d9d9'); poly([[64, 14], [114, 64], [64, 114], [14, 64]], '#2d4a3e'); poly([[64, 40], [88, 64], [64, 88], [40, 64]], '#a4161a'); }
    else if (kind === 'dro') { x.fillStyle = '#f3f4f6'; x.fillRect(8, 30, 112, 68); x.fillStyle = '#374151'; x.fillRect(14, 36, 100, 56); poly([[30, 40], [104, 64], [30, 88]], '#e76f51'); }
    else if (kind === 'us') { x.fillStyle = '#4c5862'; x.fillRect(4, 50, 120, 28); ring(34, '#4c5862'); star(64, 64, 30, '#b9c0c6'); }
    else if (kind === 'in') { ring(60, '#ff9933'); ring(40, '#ffffff'); ring(20, '#138808'); }
    else if (kind === 'uk') { ring(60, '#012169'); ring(40, '#ffffff'); ring(20, '#c8102e'); }
    else if (kind === 'ru') { star(64, 68, 62, '#0039a6'); star(64, 68, 54, '#ffffff'); star(64, 68, 44, '#d52b1e'); }
    if (W.liveryRoundelCanvas && W.LIVERY && W.LIVERY[kind] && W.LIVERY[kind].ui) { x.setTransform(1, 0, 0, 1, 0, 0); x.clearRect(0, 0, c.width, c.height); x.drawImage(W.liveryRoundelCanvas(kind, c.width), 0, 0); }
    const t = new T.CanvasTexture(c);
    if (T.SRGBColorSpace) t.colorSpace = T.SRGBColorSpace;
    insCache[kind] = new T.MeshStandardMaterial({ map: t, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, side: T.DoubleSide, roughness: 0.6 });
    return insCache[kind];
  }
  W.insigniaMaterial = insignia;
  // Explicit insignia: only used for aircraft without an airfoil main wing (the flying wing)
  function addInsignia(grp, kind, x, y, z, size) {
    if (!kind || B.mainWing) return;
    [1, -1].forEach(sx => {
      const p = new T.Mesh(new T.PlaneGeometry(size, size), insignia(kind));
      p.rotation.x = -Math.PI / 2; p.position.set(sx * x, y, z);
      grp.add(p);
    });
  }

  function gear(grp, len, noseZ, mainZ, mainX, bottomY, wheelR) {
    const g = new T.Group();
    const strutM = GREY(), tyre = DARK(), hub = mat(0xc8ccd0, { plain: true, metalness: 0.7, roughness: 0.3 });
    const strut = (x, z, twin) => {
      const s = cyl(0.07 + wheelR * 0.12, 0.07 + wheelR * 0.12, len, strutM); s.rotation.x = 0; s.position.set(x, bottomY + len / 2 + wheelR, z); g.add(s);
      const tg = new T.CylinderGeometry(wheelR, wheelR, wheelR * 0.7, 18);
      const offs = twin ? [-wheelR * 0.45, wheelR * 0.45] : [0];
      offs.forEach(o => {
        const w = new T.Mesh(tg, tyre); w.rotation.z = Math.PI / 2; w.position.set(x + o, bottomY + wheelR, z); g.add(w);
        const h = new T.Mesh(new T.CylinderGeometry(wheelR * 0.5, wheelR * 0.5, wheelR * 0.75, 12), hub); h.rotation.z = Math.PI / 2; h.position.copy(w.position); g.add(h);
      });
      const door = box(0.04, len * 0.7, wheelR * 2.2, strutM); door.position.set(x + (x >= 0 ? 0.25 : -0.25), bottomY + len * 0.65 + wheelR, z); g.add(door);
    };
    strut(0, noseZ, wheelR > 0.4); strut(mainX, mainZ, wheelR > 0.5); strut(-mainX, mainZ, wheelR > 0.5);
    const light = new T.Mesh(new T.SphereGeometry(0.08, 8, 6), new T.MeshBasicMaterial({ color: 0xfff4d0 })); light.position.set(0, bottomY + len * 0.6 + wheelR, noseZ - 0.15); g.add(light);
    grp.add(g);
    grp.userData.gear = g;
    grp.userData.gearH = -bottomY;
  }

  function flame(grp, x, y, z, r) {
    const fg = new T.Group();
    fg.add(W.makePlume ? W.makePlume(r) : new T.Group());
    fg.position.set(x, y, z); fg.visible = false; fg.userData.r = r;
    nozzle(grp, x, y, z - r * 0.8, r * 1.15, r * 1.9);
    grp.userData.flames = grp.userData.flames || [];
    grp.userData.flames.push(fg);
    grp.add(fg);
  }
  function nozzle(grp, x, y, z, r, len) {
    const g = new T.CylinderGeometry(r * 0.92, r, len || r * 1.8, 20, 1, true); g.rotateX(Math.PI / 2);
    const m = new T.Mesh(g, METAL()); m.position.set(x, y, z); grp.add(m);
    const inner = new T.Mesh(new T.CircleGeometry(r * 0.85, 20), mat(0x0d0d0f, { plain: true })); inner.position.set(x, y, z - (len || r * 1.8) * 0.3); grp.add(inner);
  }
  function prop(grp, x, y, z, r) {
    const p = new T.Group();
    const hub = new T.Mesh(new T.ConeGeometry(r * 0.16, r * 0.5, 16), mat(0x2a2c2f, { plain: true, metalness: 0.5 })); hub.rotation.x = -Math.PI / 2; hub.position.z = -r * 0.1; p.add(hub);
    const bladeG = new T.BoxGeometry(r * 0.12, r * 0.95, 0.05); bladeG.translate(0, r * 0.5, 0);
    const pos = bladeG.attributes.position; for (let i = 0; i < pos.count; i++) { const yy = pos.getY(i); pos.setX(i, pos.getX(i) * (1.2 - 0.6 * yy / r)); }
    bladeG.computeVertexNormals();
    for (let i = 0; i < 4; i++) { const b = new T.Mesh(bladeG, mat(0x1c1c1c, { plain: true })); b.rotation.y = 0.35; const h = new T.Group(); h.add(b); h.rotation.z = i * Math.PI / 2; p.add(h); }
    const tip = new T.Mesh(new T.RingGeometry(r * 0.9, r, 28), new T.MeshBasicMaterial({ color: 0xf2d24a, transparent: true, opacity: 0.06, side: T.DoubleSide, depthWrite: false })); p.add(tip);
    const disc = new T.Mesh(new T.CircleGeometry(r, 28), new T.MeshBasicMaterial({ color: 0x888888, transparent: true, opacity: 0.08, side: T.DoubleSide, depthWrite: false })); p.add(disc);
    p.position.set(x, y, z);
    grp.userData.props = grp.userData.props || [];
    grp.userData.props.push(p);
    grp.add(p);
  }
  function hook(grp, z, y) {
    const h = new T.Group(); const bar = box(0.1, 0.1, 2.4, 0x333333); bar.position.z = 1.2; h.add(bar);
    const tip = box(0.3, 0.12, 0.25, 0xd8b23a); tip.position.z = 2.4; h.add(tip);
    h.position.set(0, y - 0.25, z); h.rotation.x = -0.5; h.visible = false;
    grp.userData.hook = h; grp.add(h);
  }
  function canopy(grp, z, y, len, w) {
    const c = new T.Mesh(new T.SphereGeometry(1, 28, 14, 0, Math.PI * 2, 0, Math.PI / 2), GLASS());
    c.scale.set(w, w * 0.95, len); c.position.set(0, y, z); grp.add(c);
    // frame bows
    const fm = DARK();
    [-0.35, 0.3].forEach(f => { const t = new T.Mesh(new T.TorusGeometry(1, 0.035, 6, 24, Math.PI), fm); t.scale.set(w * 1.01, w * 0.96, 1); t.position.set(0, y, z + f * len); grp.add(t); });
    const rail = new T.Mesh(new T.TorusGeometry(1, 0.03, 6, 32), fm); rail.rotation.x = Math.PI / 2; rail.scale.set(w * 1.01, len * 1.0, 1); rail.position.set(0, y + 0.01, z); grp.add(rail);
    if (!B.canopy) B.canopy = { z, y, len, w };
  }
  function engineUnderWing(grp, x, y, z, r, l, color, withProp) {
    const n = cyl(r * 0.85, r, l, color, 20); n.position.set(x, y, z); grp.add(n);
    const lip = new T.Mesh(new T.TorusGeometry(r * 0.9, r * 0.1, 8, 20), GREY()); lip.position.set(x, y, z - l / 2); grp.add(lip);
    const fan = new T.Mesh(new T.CircleGeometry(r * 0.85, 20), DARK()); fan.position.set(x, y, z - l / 2 + 0.2); grp.add(fan);
    const pylon = box(0.25, Math.abs(y) * 0.6 + 0.4, l * 0.55, color, { plain: false }); pylon.position.set(x, y + r * 0.9, z + l * 0.1); grp.add(pylon);
    nozzle(grp, x, y, z + l / 2 + 0.2, r * 0.6, 0.8);
    if (withProp) prop(grp, x, y, z - l / 2 - 0.2, r * 2.6);
  }

  // Missiles and bombs under the main wing; hidden one by one as they are fired
  function missileMesh() {
    const g = new T.Group();
    const body = cyl(0.09, 0.09, 2.9, mat(0xe6e6e6, { plain: true })); g.add(body);
    const nose = new T.Mesh(new T.ConeGeometry(0.09, 0.35, 12), mat(0x9a7a4a, { plain: true })); nose.rotation.x = -Math.PI / 2; nose.position.z = -1.62; g.add(nose);
    [0, 1, 2, 3].forEach(i => { const f = box(0.02, 0.32, 0.3, 0xcccccc); f.position.set(0, 0, 1.25); const h = new T.Group(); h.add(f); f.position.y = 0.16; h.rotation.z = i * Math.PI / 2 + Math.PI / 4; h.position.z = 0; g.add(h); });
    return g;
  }
  function bombMesh() {
    const g = new T.Group();
    const b = sphere(1, mat(0x5b6450, { plain: true })); b.scale.set(0.2, 0.2, 1.1); g.add(b);
    [0, 1, 2, 3].forEach(i => { const f = box(0.02, 0.25, 0.3, 0x4b5442); f.position.y = 0.14; const h = new T.Group(); h.add(f); h.rotation.z = i * Math.PI / 2 + Math.PI / 4; h.position.z = 1.0; g.add(h); });
    const band = new T.Mesh(new T.TorusGeometry(0.2, 0.02, 6, 16), mat(0xd8c23a, { plain: true })); band.position.z = -0.6; g.add(band);
    return g;
  }
  function addStores(grp, ac) {
    const w = B.mainWing; if (!w) return;
    const noExternal = ['stealthFighter', 'stealthFighterRu', 'f117', 'flyingWing', 'sr71', 'bomberHeavy', 'bomberSwing', 'turbopropBomber', 'glider', 'jetTwin', 'jetTwinRadome', 'jetQuad', 'jetQuadRadome', 'airlifter', 'turbopropQuad', 'turbopropRadome', 'turbopropTwin'];
    if (noExternal.indexOf(ac.shape) >= 0) return;
    const d = w.userData, stores = { aam: [], bomb: [] };
    const place = (frac, kind) => {
      const chord = d.root + (d.tip - d.root) * frac, x = d.offset + d.half * frac, z = d.sweep * frac + chord * 0.3;
      const yb = -naca(0.3, d.tr + (d.tt - d.tr) * frac) * chord;
      [1, -1].forEach(sx => {
        const target = sx > 0 ? d.r : d.l;
        const pyl = box(0.08, 0.24, Math.min(1.4, chord * 0.5), 0x8a9096); pyl.position.set(sx * x, yb - 0.1, z); target.add(pyl);
        const m = kind === 'aam' ? (W.makeAAM ? W.makeAAM(frac > 0.85 ? 'srm' : 'mrm') : missileMesh()) : (W.makeBomb ? W.makeBomb(!!ac.guided) : bombMesh());
        m.position.set(sx * x, yb - (kind === 'aam' ? 0.3 : 0.42), z + 0.1); target.add(m);
        stores[kind].push(m);
      });
    };
    const nA = Math.min(ac.aam || 0, 6), nB = Math.min(ac.bombs || 0, 4), slots = [0.93, 0.7, 0.5, 0.32];
    let si = 0;
    for (let i = 0; i < Math.ceil(nA / 2) && si < slots.length; i++) place(slots[si++], 'aam');
    for (let i = 0; i < Math.ceil(nB / 2) && si < slots.length; i++) place(slots[si++], 'bomb');
    grp.userData.stores = stores;
  }
  function addLights(grp) {
    const w = B.mainWing; if (!w) return;
    const d = w.userData;
    const mk = (col) => new T.Mesh(new T.SphereGeometry(0.09, 8, 6), new T.MeshBasicMaterial({ color: col }));
    const tipZ = d.sweep + d.tip * 0.3;
    const g = mk(0x30ff60); g.position.set(d.offset + d.half + 0.05, 0, tipZ); d.r.add(g);
    const r = mk(0xff3030); r.position.set(-(d.offset + d.half + 0.05), 0, tipZ); d.l.add(r);
    const fz = B.fuselage;
    if (fz) {
      const bc = new T.Mesh(new T.SphereGeometry(0.12, 8, 6), new T.MeshBasicMaterial({ color: 0xff2020 }));
      bc.position.set(0, fz.r * fz.squash[1] * 0.95, fz.len * 0.1); grp.add(bc); grp.userData.beacon = bc;
      const tail = mk(0xffffff); tail.position.set(0, 0, fz.len * 0.5); grp.add(tail);
    }
  }
  function addPitot(grp, ac) {
    const fz = B.fuselage; if (!fz) return;
    if (!/trainerJet|fighter|delta|jaguar|mig21|attack|harrier|trainerT7|sr71/.test(ac.shape)) return;
    const p = cyl(0.025, 0.04, 1.2, GREY()); p.position.set(0, 0, -fz.len / 2 - 0.5); grp.add(p);
  }

  // Build an aircraft model for an AC entry. Origin = centre of gravity on fuselage axis. Forward = -Z.
  W.buildAircraft = function (ac, nationInsignia) {
    if (W.buildGltfAircraft && W.useGltf !== false) { const gm = W.buildGltfAircraft(ac, nationInsignia); if (gm) return gm; }
    B = {}; curCamo = CAMO[ac.id] || null;
    const c = ac.color, grp = new T.Group();
    const ins = nationInsignia;
    let L, r;
    switch (ac.shape) {
      case 'trainerProp': {
        // Modern tandem-seat turboprop trainer (T-6 Texan II, PC-7, Prefect, Yak-152)
        L = 10.2; r = 0.62;
        grp.add(fuselage(L, r, [[0, 0.12], [0.12, 0.42], [0.35, 0.82], [0.55, 1.0], [0.75, 1.02], [0.9, 0.9], [1, 0.42]], c, 12, [1, 1.12]));
        const w = wingPair(5.1, 2.0, 1.05, 0.3, 0.3, c, { dihedral: 6 }); w.position.set(0, -0.42, -0.9); grp.add(w);
        const h = wingPair(2.1, 1.2, 0.6, 0.35, 0.12, c, { notMain: true }); h.position.set(0, 0.15, 3.95); grp.add(h);
        const f = fin(1.9, 1.7, 0.8, 0.95, 0.14, c); f.position.set(0, 0.35, 3.55); grp.add(f);
        const fil = fin(0.5, 2.0, 0.2, 1.6, 0.1, c); fil.position.set(0, 0.45, 2.4); grp.add(fil);
        canopy(grp, -0.2, 0.55, 2.4, 0.5);
        [1, -1].forEach(sx => { const ex = cyl(0.11, 0.13, 0.5, METAL()); ex.rotation.y = sx * 0.6; ex.position.set(sx * 0.55, 0.05, -3.4); grp.add(ex); });
        const inlet = box(0.5, 0.25, 0.6, 0x222222); inlet.position.set(0, -0.48, -4.4); grp.add(inlet);
        prop(grp, 0, 0.02, -5.25, 1.2);
        gear(grp, 0.9, -3.2, -0.3, 1.45, -1.55, 0.3);
        break;
      }
      case 'trainerT7': {
        // Boeing T-7A Red Hawk: shoulder wing, twin canted tails, single engine, stepped tandem canopy
        L = 14.1; r = 0.85;
        grp.add(fuselage(L, r, [[0, 0.6], [0.12, 0.85], [0.45, 1.05], [0.7, 0.95], [0.85, 0.7], [1, 0.05]], c, 12, [1.25, 1.05]));
        const w = wingPair(4.7, 3.4, 1.1, 2.4, 0.25, c, { offset: 0.6, dihedral: -2 }); w.position.set(0, 0.35, -0.4); grp.add(w);
        const lx = wingPair(1.0, 3.2, 0.2, 2.9, 0.12, c, { notMain: true, offset: 0.7 }); lx.position.set(0, 0.35, -3.2); grp.add(lx);
        const h = wingPair(2.3, 1.9, 0.8, 1.2, 0.12, c, { notMain: true, offset: 0.7 }); h.position.set(0, -0.05, 5.0); grp.add(h);
        [1, -1].forEach(sx => { const f = fin(2.3, 2.2, 0.9, 1.5, 0.12, c); f.position.set(sx * 0.85, 0.55, 3.9); f.rotation.z = -sx * 0.3; grp.add(f); });
        [1, -1].forEach(sx => { const i = box(0.7, 0.9, 3.0, c, { plain: false }); i.position.set(sx * 1.05, -0.05, -1.2); grp.add(i); const m = new T.Mesh(new T.PlaneGeometry(0.6, 0.8), DARK()); m.position.set(sx * 1.05, -0.05, -2.71); grp.add(m); });
        canopy(grp, -3.0, 0.62, 2.9, 0.6);
        flame(grp, 0, 0, 7.4, 0.42);
        gear(grp, 1.0, -4.1, 0.9, 1.3, -1.9, 0.32);
        break;
      }
      case 'trainerJet': {
        L = 12; r = 0.75;
        grp.add(fuselage(L, r, [[0, 0.5], [0.1, 0.8], [0.55, 1], [0.8, 0.85], [1, 0.05]], c, 10));
        const w = wingPair(4.6, 2.8, 1.1, 1.8, 0.2, c, { dihedral: 2 }); w.position.set(0, -0.35, -0.4); grp.add(w);
        const h = wingPair(2.1, 1.3, 0.6, 0.8, 0.1, c); h.position.set(0, 0, 4.4); grp.add(h);
        const f = fin(2.2, 2.0, 0.8, 1.4, 0.1, c); f.position.set(0, 0.4, 3.9); grp.add(f);
        canopy(grp, -2.4, 0.5, 2.6, 0.6);
        flame(grp, 0, 0, 6.0, 0.35);
        gear(grp, 1.0, -3.6, 0.6, 1.6, -1.75, 0.3);
        addInsignia(grp, ins, 3.3, -0.24, 0.9, 0.9);
        break;
      }
      case 'fighterTwin': case 'mig31': {
        const big = ac.shape === 'mig31';
        L = big ? 22 : 19; r = 1.05;
        grp.add(fuselage(L, r, [[0, 0.7], [0.15, 1], [0.5, 1.1], [0.7, 0.9], [0.85, 0.6], [1, 0.05]], c, 8, [1.6, 0.8]));
        const w = wingPair(big ? 6.4 : 6.6, big ? 6.5 : 6.2, 1.6, big ? 4.0 : 4.6, 0.3, c, { offset: 1.2 }); w.position.set(0, 0, -0.6); grp.add(w);
        const h = wingPair(2.8, 2.6, 1.0, 1.8, 0.15, c, { offset: 1.6 }); h.position.set(0, -0.1, 6.2); grp.add(h);
        [1, -1].forEach(sx => { const f = fin(big ? 3.2 : 3.3, 3.0, 1.1, 2.2, 0.15, c); f.position.set(sx * 1.6, 0.4, 4.6); f.rotation.z = -sx * (big ? 0.12 : 0.2); grp.add(f); });
        canopy(grp, -5.6, 0.55, 2.8, 0.65);
        [1, -1].forEach(sx => flame(grp, sx * 0.75, -0.1, 9.9, 0.5));
        [1, -1].forEach(sx => { const ig = new T.CylinderGeometry(0.62, 0.72, 4, 4, 1, true); ig.rotateY(Math.PI / 4); ig.rotateX(Math.PI / 2); const i = new T.Mesh(ig, mat(c)); i.scale.set(1, 1.05, 1); i.position.set(sx * 1.35, -0.55, -1.8); grp.add(i); const m = new T.Mesh(new T.PlaneGeometry(0.85, 0.85), DARK()); m.position.set(sx * 1.35, -0.55, -3.75); grp.add(m); });
        gear(grp, 1.4, -5.5, 1.0, 1.9, -2.4, 0.4);
        hook(grp, 7.5, -0.5);
        addInsignia(grp, ins, 4.6, 0.18, 1.6, 1.3);
        break;
      }
      case 'fighterSingle': {
        L = 15; r = 0.9;
        grp.add(fuselage(L, r, [[0, 0.55], [0.15, 0.9], [0.5, 1], [0.75, 0.85], [1, 0.05]], c, 10, [1.2, 1]));
        const w = wingPair(4.8, 5.0, 1.3, 3.6, 0.25, c, { offset: 0.8 }); w.position.set(0, 0, -0.8); grp.add(w);
        const h = wingPair(2.5, 2.2, 0.9, 1.4, 0.12, c, { offset: 0.7 }); h.position.set(0, -0.1, 4.8); grp.add(h);
        const f = fin(3.0, 3.0, 1.0, 2.2, 0.15, c); f.position.set(0, 0.6, 3.6); grp.add(f);
        const intake = box(1.2, 0.8, 3.5, c); intake.position.set(0, -1.0, -1.0); grp.add(intake);
        canopy(grp, -3.8, 0.7, 2.4, 0.6);
        flame(grp, 0, 0, 7.6, 0.55);
        gear(grp, 1.1, -3.8, 0.8, 1.2, -2.1, 0.35);
        addInsignia(grp, ins, 3.4, 0.14, 0.8, 1.1);
        break;
      }
      case 'stealthFighter': case 'stealthFighterRu': {
        const ru = ac.shape === 'stealthFighterRu';
        L = ru ? 20 : 17; r = 1.1;
        grp.add(fuselage(L, r, [[0, 0.8], [0.15, 1.2], [0.55, 1.25], [0.75, 0.9], [1, 0.05]], c, 6, [1.7, 0.6]));
        const w = wingPair(ru ? 6.8 : 6.0, 7.2, 1.3, 5.0, 0.25, c, { offset: 1.4 }); w.position.set(0, 0, -1.4); grp.add(w);
        const h = wingPair(2.8, 3.0, 1.1, 2.0, 0.12, c, { offset: 1.5 }); h.position.set(0, 0, ru ? 6.8 : 5.6); grp.add(h);
        [1, -1].forEach(sx => { const f = fin(2.6, 3.0, 1.0, 2.0, 0.12, c); f.position.set(sx * (ru ? 2.2 : 1.6), 0.3, ru ? 4.8 : 3.8); f.rotation.z = -sx * 0.45; grp.add(f); });
        canopy(grp, ru ? -6.0 : -4.6, 0.55, 2.6, 0.62);
        if (ru) [1, -1].forEach(sx => { flame(grp, sx * 1.1, 0, 10.2, 0.5); });
        else if (ac.engines > 1) [1, -1].forEach(sx => flame(grp, sx * 0.7, 0, 8.8, 0.5));
        else flame(grp, 0, 0, 8.6, 0.6);
        gear(grp, 1.3, -4.5, 0.8, 1.8, -2.1, 0.4);
        hook(grp, 6.5, -0.4);
        addInsignia(grp, ins, 4.4, 0.16, 1.0, 1.2);
        break;
      }
      case 'delta': case 'deltaCanard': case 'mig21': {
        L = ac.shape === 'mig21' ? 14 : 15.5; r = 0.85;
        grp.add(fuselage(L, r, [[0, 0.6], [0.15, 0.9], [0.5, 1], [0.8, 0.85], [1, 0.08]], c, 10, [1.15, 1]));
        const w = wingPair(ac.shape === 'mig21' ? 3.6 : 4.6, 8.5, 0.6, 7.6, 0.25, c, { offset: 0.6 }); w.position.set(0, -0.2, -2.6); grp.add(w);
        const f = fin(3.1, 3.6, 0.9, 2.8, 0.15, c); f.position.set(0, 0.6, 3.0); grp.add(f);
        if (ac.shape === 'deltaCanard') { const cn = wingPair(1.6, 1.6, 0.5, 1.0, 0.1, c, { offset: 0.7 }); cn.position.set(0, 0.1, -4.6); grp.add(cn); }
        if (ac.shape === 'mig21') { const h = wingPair(1.9, 1.6, 0.6, 1.2, 0.1, c, { offset: 0.5 }); h.position.set(0, 0, 4.9); grp.add(h); }
        canopy(grp, -3.9, 0.6, 2.3, 0.6);
        if (ac.engines > 1) [1, -1].forEach(sx => flame(grp, sx * 0.6, 0, L / 2 + 0.6, 0.45)); else flame(grp, 0, 0, L / 2 + 0.6, 0.55);
        gear(grp, 1.2, -4.0, 1.0, 1.4, -2.1, 0.35);
        hook(grp, 6.4, -0.6);
        addInsignia(grp, ins, 3.2, -0.04, 1.5, 1.1);
        break;
      }
      case 'jaguar': {
        L = 16.5; r = 0.85;
        grp.add(fuselage(L, r, [[0, 0.7], [0.15, 0.95], [0.5, 1], [0.8, 0.8], [1, 0.05]], c, 10, [1.3, 1]));
        const w = wingPair(4.3, 3.6, 1.2, 2.6, 0.2, c, { dihedral: -3 }); w.position.set(0, 0.7, 0); grp.add(w);
        const h = wingPair(2.6, 2.2, 0.8, 1.5, 0.12, c); h.position.set(0, 0, 5.6); grp.add(h);
        const f = fin(2.6, 2.8, 0.9, 2.0, 0.15, c); f.position.set(0, 0.7, 4.6); grp.add(f);
        canopy(grp, -4.4, 0.6, 2.3, 0.6);
        [1, -1].forEach(sx => flame(grp, sx * 0.55, -0.1, 8.7, 0.42));
        gear(grp, 1.0, -4.8, 0.8, 1.3, -1.95, 0.35);
        addInsignia(grp, ins, 3.0, 0.86, 1.3, 1.0);
        break;
      }
      case 'fighterSwing': {
        const twin = ac.id === 'F14D';
        L = twin ? 19 : 17.5; r = 1.0;
        grp.add(fuselage(L, r, [[0, 0.7], [0.15, 1], [0.5, 1.1], [0.8, 0.85], [1, 0.05]], c, 8, [1.6, 0.85]));
        const w = wingPair(6.6, 4.0, 1.3, 4.2, 0.25, c, { offset: 1.4 }); w.position.set(0, 0.2, -0.8); grp.add(w);
        const h = wingPair(3.0, 3.0, 1.0, 2.2, 0.15, c, { offset: 1.2 }); h.position.set(0, -0.1, 5.6); grp.add(h);
        if (twin) [1, -1].forEach(sx => { const f = fin(3.0, 3.0, 1.0, 2.0, 0.15, c); f.position.set(sx * 1.5, 0.4, 4.4); f.rotation.z = -sx * 0.08; grp.add(f); });
        else { const f = fin(3.6, 3.8, 1.2, 2.6, 0.15, c); f.position.set(0, 0.6, 3.6); grp.add(f); }
        canopy(grp, -5.2, 0.6, 2.8, 0.62);
        [1, -1].forEach(sx => flame(grp, sx * (twin ? 1.1 : 0.6), -0.1, L / 2 + 0.5, 0.5));
        gear(grp, 1.3, -5.0, 1.0, 1.7, -2.3, 0.4);
        hook(grp, 7.2, -0.5);
        addInsignia(grp, ins, 4.8, 0.38, 1.4, 1.2);
        break;
      }
      case 'attackTwin': {
        L = 16; r = 0.9;
        grp.add(fuselage(L, r, [[0, 0.5], [0.15, 0.85], [0.5, 1], [0.8, 0.95], [1, 0.45]], c, 10));
        const w = wingPair(8.7, 3.0, 1.6, 0.6, 0.3, c, { dihedral: 4 }); w.position.set(0, -0.4, -0.6); grp.add(w);
        const h = wingPair(2.8, 1.9, 1.5, 0.2, 0.15, c); h.position.set(0, 0.5, 6.6); grp.add(h);
        [1, -1].forEach(sx => { const f = fin(2.2, 1.8, 1.4, 0.3, 0.15, c); f.position.set(sx * 2.8, -0.2, 6.4); grp.add(f); });
        [1, -1].forEach(sx => { const e = cyl(0.7, 0.7, 3, c, 10); e.position.set(sx * 1.2, 1.2, 3.4); grp.add(e); });
        canopy(grp, -5.4, 0.7, 1.8, 0.55);
        const gun = cyl(0.12, 0.12, 1.2, 0x222222); gun.position.set(0, -0.3, -8.4); grp.add(gun);
        gear(grp, 0.9, -5.2, -0.2, 2.4, -1.9, 0.4);
        addInsignia(grp, ins, 5.6, -0.08, 0.3, 1.2);
        break;
      }
      case 'attackSu25': {
        L = 15.5; r = 0.85;
        grp.add(fuselage(L, r, [[0, 0.4], [0.15, 0.9], [0.5, 1], [0.8, 0.85], [1, 0.25]], c, 10));
        const w = wingPair(7.2, 3.6, 1.2, 1.6, 0.25, c, { dihedral: -2, offset: 1.4 }); w.position.set(0, 0.3, -0.4); grp.add(w);
        const h = wingPair(2.6, 2.0, 0.9, 1.0, 0.12, c); h.position.set(0, 0.6, 6.0); grp.add(h);
        const f = fin(2.4, 2.8, 1.0, 1.6, 0.15, c); f.position.set(0, 0.6, 4.8); grp.add(f);
        [1, -1].forEach(sx => { const e = cyl(0.65, 0.65, 5, c, 10); e.position.set(sx * 1.25, 0, 0.8); grp.add(e); });
        canopy(grp, -4.6, 0.6, 1.8, 0.55);
        gear(grp, 0.9, -4.6, 0.8, 1.6, -1.9, 0.4);
        addInsignia(grp, ins, 5.0, 0.45, 0.8, 1.1);
        break;
      }
      case 'harrier': {
        L = 14; r = 0.95;
        grp.add(fuselage(L, r, [[0, 0.3], [0.15, 0.8], [0.5, 1.1], [0.8, 0.9], [1, 0.1]], c, 10));
        const w = wingPair(4.6, 3.4, 1.0, 2.4, 0.22, c, { dihedral: -10 }); w.position.set(0, 0.85, -0.4); grp.add(w);
        const h = wingPair(2.1, 1.6, 0.7, 1.0, 0.1, c, { dihedral: -12 }); h.position.set(0, 0.2, 5.2); grp.add(h);
        const f = fin(2.0, 2.2, 0.8, 1.4, 0.12, c); f.position.set(0, 0.6, 4.4); grp.add(f);
        [1, -1].forEach(sx => [-0.6, 1.2].forEach(z => { const n = cyl(0.35, 0.35, 0.8, 0x333333); n.rotation.x = 0; n.position.set(sx * 1.15, -0.4, z); grp.add(n); }));
        canopy(grp, -4.0, 0.7, 2.0, 0.55);
        const pod = box(0.4, 0.6, 5.5, c); pod.position.set(0, -1.0, 0); grp.add(pod);
        gear(grp, 0.9, -1.0, 1.4, 3.8, -1.95, 0.35);
        addInsignia(grp, ins, 3.0, 0.98, 0.6, 1.0);
        break;
      }
      case 'f117': {
        L = 20; r = 1.4;
        const body = new T.Mesh(new T.ConeGeometry(2.2, L, 4), mat(c)); body.rotation.x = -Math.PI / 2; body.rotation.z = Math.PI / 4; body.scale.set(1.6, 0.55, 1); body.position.z = 0; grp.add(body);
        const w = wingPair(6.6, 8.5, 0.8, 8.2, 0.3, c, { offset: 0.8 }); w.position.set(0, -0.3, -1.8); grp.add(w);
        [1, -1].forEach(sx => { const f = fin(3.0, 2.8, 1.4, 1.6, 0.12, c); f.position.set(sx * 1.1, 0.2, 6.2); f.rotation.z = -sx * 0.75; grp.add(f); });
        canopy(grp, -5.0, 0.55, 2.0, 0.55);
        gear(grp, 1.2, -6.0, 1.0, 2.0, -2.1, 0.4);
        addInsignia(grp, ins, 4.6, -0.12, 2.8, 0.9);
        break;
      }
      case 'flyingWing': {
        L = 21; r = 1.6;
        grp.userData.span = 52;
        const s = new T.Shape();
        const pts = [[0, -10.5], [26, 4], [26, 6], [18, 9], [13, 6.5], [7, 10], [0, 7.5]];
        s.moveTo(0, -10.5); pts.slice(1).forEach(p => s.lineTo(p[0], p[1]));
        for (let i = pts.length - 2; i >= 1; i--) s.lineTo(-pts[i][0], pts[i][1]);
        s.lineTo(0, -10.5);
        const g = new T.ExtrudeGeometry(s, { depth: 0.8, bevelEnabled: false }); g.rotateX(Math.PI / 2); g.translate(0, 0.4, 0);
        grp.add(new T.Mesh(g, mat(c)));
        const hump = new T.Mesh(new T.SphereGeometry(1, 10, 6), mat(c)); hump.scale.set(4, 1.4, 8); hump.position.set(0, 0.4, -1); grp.add(hump);
        canopy(grp, -6.0, 1.1, 1.8, 0.9);
        gear(grp, 1.6, -5.0, 1.5, 6.0, -2.5, 0.5);
        addInsignia(grp, ins, 18, 0.45, 5.0, 2.0);
        break;
      }
      case 'bomberHeavy': {
        L = 48; r = 2.3;
        grp.add(fuselage(L, r, [[0, 0.35], [0.1, 0.8], [0.3, 1], [0.85, 1], [1, 0.5]], c, 12));
        const w = wingPair(28, 11, 3.2, 14, 0.6, c, { dihedral: -2 }); w.position.set(0, 1.9, -7); grp.add(w);
        const h = wingPair(7.5, 5, 2, 4, 0.3, c); h.position.set(0, 0.5, 18.5); grp.add(h);
        const f = fin(7.5, 8.0, 3.0, 5.0, 0.3, c); f.position.set(0, 1.5, 16); grp.add(f);
        [[7, -2], [14, 4]].forEach(p => [1, -1].forEach(sx => { [-0.8, 0.8].forEach(dx => { const e = cyl(0.65, 0.7, 4.5, c, 8); e.position.set(sx * p[0] + dx, 0.1, p[1] - 3); grp.add(e); }); }));
        canopy(grp, -20.5, 1.6, 2.5, 1.4);
        gear(grp, 1.6, -9, 5, 1.4, -4.6, 0.7);
        addInsignia(grp, ins, 20, 2.25, 4, 3);
        break;
      }
      case 'bomberSwing': {
        const tu = ac.id === 'TU160', b1 = ac.id === 'B1B';
        L = tu ? 54 : b1 ? 44 : 42; r = 2.0;
        grp.add(fuselage(L, r, [[0, 0.5], [0.15, 1], [0.6, 1.1], [0.85, 0.9], [1, 0.05]], c, 10, [1.5, 0.9]));
        const w = wingPair(tu ? 24 : 19, 9, 2.4, tu ? 15 : 12, 0.5, c, { offset: 2.5 }); w.position.set(0, 0.6, -6); grp.add(w);
        const h = wingPair(7, 5, 2, 4, 0.3, c); h.position.set(0, 0.8, L / 2 - 5); grp.add(h);
        const f = fin(7, 9, 3, 6, 0.3, c); f.position.set(0, 1.2, L / 2 - 10); grp.add(f);
        const nEng = ac.engines;
        const xs = nEng === 4 ? [-3.4, -1.6, 1.6, 3.4] : [-1.2, 1.2];
        xs.forEach(x => { const e = cyl(0.8, 0.85, 7, c, 10); e.position.set(x, -1.7, 8); grp.add(e); flame(grp, x, -1.7, 11.6, 0.7); });
        canopy(grp, -L / 2 + 6, 1.2, 2.8, 1.2);
        gear(grp, 1.8, -L / 2 + 9, 4, 3.0, -4.4, 0.6);
        addInsignia(grp, ins, 12, 0.9, 1, 2.6);
        break;
      }
      case 'turbopropBomber': {
        L = 46; r = 1.9;
        grp.add(fuselage(L, r, [[0, 0.35], [0.1, 0.8], [0.3, 1], [0.85, 1], [1, 0.5]], c, 12));
        const w = wingPair(25, 9, 3, 11, 0.6, c, { offset: 1.4 }); w.position.set(0, 0, -4.5); grp.add(w);
        const h = wingPair(7, 5, 2, 4, 0.3, c); h.position.set(0, 0.8, 19); grp.add(h);
        const f = fin(7, 7, 3, 5, 0.3, c); f.position.set(0, 1.4, 16); grp.add(f);
        [[7, -1.8], [14, 2.5]].forEach(p => [1, -1].forEach(sx => { const e = cyl(0.8, 0.8, 6, c, 8); e.position.set(sx * p[0], -0.3, p[1] - 1); grp.add(e); prop(grp, sx * p[0], -0.3, p[1] - 4.3, 2.8); }));
        canopy(grp, -20, 1.3, 2.4, 1.2);
        gear(grp, 1.8, -12, 2.5, 7, -4.2, 0.7);
        addInsignia(grp, ins, 20, 0.35, 6, 3);
        break;
      }
      case 'jetTwin': case 'jetTwinRadome': case 'jetQuad': case 'jetQuadRadome': {
        const quad = ac.shape.indexOf('Quad') >= 0;
        L = quad ? 42 : (ac.id === 'NETRA' ? 30 : (ac.id === 'VOYAGER' ? 58 : 39)); r = quad ? 1.9 : (ac.id === 'VOYAGER' ? 2.8 : 2.0);
        grp.add(fuselage(L, r, [[0, 0.3], [0.1, 0.75], [0.25, 1], [0.85, 1], [1, 0.4]], c, 12));
        const half = L * 0.48;
        const w = wingPair(half, L * 0.2, L * 0.05, L * 0.17, 0.5, c, { dihedral: 5 }); w.position.set(0, -r * 0.6, -L * 0.08); grp.add(w);
        const h = wingPair(L * 0.16, L * 0.1, L * 0.04, L * 0.07, 0.25, c, { dihedral: 5 }); h.position.set(0, r * 0.2, L * 0.4); grp.add(h);
        const f = fin(L * 0.18, L * 0.15, L * 0.06, L * 0.12, 0.3, c); f.position.set(0, r * 0.7, L * 0.33); grp.add(f);
        const er = r * (quad ? 0.4 : 0.6);
        const spots = quad ? [half * 0.35, half * 0.62] : [half * 0.35];
        spots.forEach((x, i) => [1, -1].forEach(sx => engineUnderWing(grp, sx * x, -r * 1.05, -L * 0.08 + L * 0.06 * (x / half) * 2 - L * 0.05, er, er * 5, c, false)));
        if (ac.shape.indexOf('Radome') >= 0) {
          if (ac.id === 'NETRA' || ac.id === 'E7') { const bm = box(0.8, 1.6, L * 0.4, 0xb0b6bb); bm.position.set(0, r + 1.0, 0); grp.add(bm); }
          else { const d = new T.Mesh(new T.CylinderGeometry(4.6, 4.6, 0.9, 20), mat(0x8a9095)); d.position.set(0, r + 2.4, L * 0.12); grp.add(d); [1, -1].forEach(sz => { const p = box(0.4, 2, 0.4, c); p.position.set(0, r + 1.2, L * 0.12 + sz * 1.6); grp.add(p); }); }
        }
        if (ac.role === 'tanker' && ac.id !== 'VOYAGER') { const bm = box(0.4, 0.4, 8, 0x666666); bm.position.set(0, -r * 0.7, L / 2 + 3); bm.rotation.x = 0.5; grp.add(bm); }
        const cock = box(r * 1.2, r * 0.3, 1.2, 0x1b2b3a); cock.position.set(0, r * 0.55, -L / 2 + L * 0.06); grp.add(cock);
        gear(grp, 1.2, -L * 0.38, 0.8, r * 1.4, -r - 1.9, 0.6);
        addInsignia(grp, ins, half * 0.75, -r * 0.3, -L * 0.02, 2.4);
        break;
      }
      case 'airlifter': {
        L = ac.id === 'C5M' || ac.id === 'AN124' ? 68 : (ac.id === 'C17' || ac.id === 'C17IN' || ac.id === 'C17UK' ? 53 : 46); r = L * 0.055;
        grp.add(fuselage(L, r, [[0, 0.3], [0.12, 0.8], [0.25, 1], [0.85, 1], [1, 0.45]], c, 12));
        const half = L * 0.48;
        const w = wingPair(half, L * 0.15, L * 0.05, L * 0.12, 0.6, c, { dihedral: -3 }); w.position.set(0, r * 0.95, -L * 0.05); grp.add(w);
        const f = fin(L * 0.2, L * 0.15, L * 0.09, L * 0.1, 0.4, c); f.position.set(0, r * 0.8, L * 0.32); grp.add(f);
        const h = wingPair(L * 0.15, L * 0.08, L * 0.04, L * 0.05, 0.3, c); h.position.set(0, r * 0.8 + L * 0.2, L * 0.38); grp.add(h);
        [half * 0.32, half * 0.58].forEach(x => [1, -1].forEach(sx => engineUnderWing(grp, sx * x, r * 0.2, -L * 0.08 + (x / half) * L * 0.08, r * 0.3, r * 1.6, c, false)));
        const cock = box(r * 1.2, r * 0.3, 1.2, 0x1b2b3a); cock.position.set(0, r * 0.6, -L / 2 + L * 0.07); grp.add(cock);
        gear(grp, 1.0, -L * 0.36, 1, r * 1.1, -r - 1.1, 0.6);
        addInsignia(grp, ins, half * 0.75, r * 0.95 + 0.4, -L * 0.03, 2.8);
        break;
      }
      case 'turbopropQuad': case 'turbopropTwin': case 'turbopropRadome': {
        const quad = ac.shape === 'turbopropQuad';
        L = quad ? (ac.id === 'A400M' ? 45 : 34) : (ac.id === 'DO228' ? 16 : ac.id === 'SHADOW' || ac.id === 'AVENGER' ? 14.5 : 23);
        r = L * (quad ? 0.065 : 0.07);
        const low = ac.id === 'IL38N' || ac.id === 'SHADOW' || ac.id === 'AVENGER';
        grp.add(fuselage(L, r, [[0, 0.35], [0.12, 0.8], [0.25, 1], [0.85, 1], [1, 0.5]], c, 12));
        const half = L * (ac.shape === 'turbopropRadome' ? 0.6 : 0.62);
        const w = wingPair(half, L * 0.13, L * 0.07, L * 0.02, 0.4, c, { dihedral: low ? 5 : 0 }); w.position.set(0, low ? -r * 0.6 : r * 0.95, -L * 0.08); grp.add(w);
        const wy = low ? -r * 0.6 : r * 0.95;
        const xs = quad ? [half * 0.3, half * 0.6] : [half * 0.3];
        xs.forEach(x => [1, -1].forEach(sx => { const e = cyl(r * 0.28, r * 0.3, L * 0.16, c, 8); e.position.set(sx * x, wy - r * 0.2, -L * 0.12); grp.add(e); prop(grp, sx * x, wy - r * 0.2, -L * 0.21, L * (quad ? 0.08 : 0.1)); }));
        if (ac.shape === 'turbopropRadome') {
          const d = new T.Mesh(new T.CylinderGeometry(3.6, 3.6, 0.7, 20), mat(0xd9dde0)); d.position.set(0, r + 1.8, 0.5); grp.add(d);
          const h = wingPair(4, 2.5, 2.2, 0.3, 0.2, c); h.position.set(0, r * 0.4, L * 0.4); grp.add(h);
          [1.6, 3.9].forEach(x => [1, -1].forEach(sx => { const f = fin(2.5, 2.2, 1.6, 0.3, 0.12, c); f.position.set(sx * x, r * 0.4, L * 0.39); grp.add(f); }));
        } else {
          const h = wingPair(L * 0.2, L * 0.1, L * 0.05, L * 0.05, 0.25, c); h.position.set(0, r * 0.3, L * 0.41); grp.add(h);
          const f = fin(L * 0.22, L * 0.15, L * 0.07, L * 0.11, 0.3, c); f.position.set(0, r * 0.6, L * 0.33); grp.add(f);
        }
        const cock = box(r * 1.2, r * 0.3, 1.0, 0x1b2b3a); cock.position.set(0, r * 0.6, -L / 2 + L * 0.08); grp.add(cock);
        gear(grp, 0.8, -L * 0.36, 0.4, r * 1.2, -r - 0.9, Math.max(0.35, r * 0.25));
        hook(grp, L * 0.45, -r * 0.6);
        addInsignia(grp, ins, half * 0.7, wy + 0.25, -L * 0.04, Math.max(1.2, L * 0.07));
        break;
      }
      case 'glider': {
        L = 19; r = 0.85;
        grp.add(fuselage(L, r, [[0, 0.3], [0.15, 0.7], [0.5, 1], [0.8, 0.9], [1, 0.2]], c, 10));
        const w = wingPair(15.5, 3.2, 1.2, 0.8, 0.2, c, { dihedral: 1 }); w.position.set(0, 0, -1.0); grp.add(w);
        const h = wingPair(3.4, 1.6, 0.9, 0.8, 0.1, c); h.position.set(0, 0.4, 8.2); grp.add(h);
        const f = fin(3.2, 2.6, 1.2, 1.6, 0.15, c); f.position.set(0, 0.5, 7.2); grp.add(f);
        canopy(grp, -5.0, 0.6, 1.8, 0.55);
        gear(grp, 0.6, -2.6, 3.0, 0.01, -1.5, 0.35);
        addInsignia(grp, ins, 12, 0.12, 0.2, 1.0);
        break;
      }
      case 'sr71': {
        L = 32; r = 1.1;
        grp.add(fuselage(L, r, [[0, 0.6], [0.25, 1.1], [0.55, 1.2], [0.8, 0.8], [1, 0.05]], c, 8, [2.4, 0.6]));
        const w = wingPair(8.5, 16, 1.0, 14.5, 0.3, c, { offset: 1.0 }); w.position.set(0, -0.1, -4.0); grp.add(w);
        [1, -1].forEach(sx => {
          const n = cyl(1.0, 1.1, 14, c, 12); n.position.set(sx * 4.6, -0.1, 4.5); grp.add(n);
          const sp = new T.Mesh(new T.ConeGeometry(0.7, 3, 10), mat(c)); sp.rotation.x = -Math.PI / 2; sp.position.set(sx * 4.6, -0.1, -4.0); grp.add(sp);
          const f = fin(3.4, 3.4, 1.4, 2.4, 0.15, c); f.position.set(sx * 4.6, 0.8, 7.8); f.rotation.z = -sx * 0.25; grp.add(f);
          flame(grp, sx * 4.6, -0.1, 11.8, 0.9);
        });
        canopy(grp, -9.5, 0.55, 2.4, 0.55);
        gear(grp, 1.4, -8.5, 3.0, 3.5, -2.4, 0.45);
        break;
      }
      case 'drone': {
        L = 11; r = 0.55;
        grp.add(fuselage(L, r, [[0, 0.4], [0.2, 0.9], [0.6, 1], [0.85, 1.1], [1, 0.7]], c, 10));
        const w = wingPair(10, 1.1, 0.6, 0.15, 0.12, c, { dihedral: 2 }); w.position.set(0, 0.1, -0.2); grp.add(w);
        [1, -1].forEach(sx => { const f = fin(2.0, 1.1, 0.6, 0.5, 0.08, c); f.position.set(sx * 0.2, 0.2, 4.0); f.rotation.z = -sx * 0.8; grp.add(f); });
        const vf = fin(1.2, 1.0, 0.6, 0.3, 0.08, c); vf.rotation.z = Math.PI; vf.position.set(0, -0.3, 4.0); grp.add(vf);
        prop(grp, 0, 0, 5.7, 1.2);
        const ball = new T.Mesh(new T.SphereGeometry(0.35, 8, 6), mat(0x333333)); ball.position.set(0, -0.6, -4.2); grp.add(ball);
        gear(grp, 0.8, -3.6, 0.4, 1.4, -1.5, 0.25);
        break;
      }
      default: {
        L = 14; r = 0.9;
        grp.add(fuselage(L, r, [[0, 0.5], [0.5, 1], [1, 0.1]], c, 10));
        const w = wingPair(5, 3, 1, 2, 0.2, c); grp.add(w);
        gear(grp, 1, -4, 1, 1.5, -2, 0.35);
      }
    }
    grp.userData.length = Math.max(L, (grp.userData.span || 0) * 0.75);
    if (grp.userData.gearH === undefined) grp.userData.gearH = 2;
    // automatic insignia on the main wing, stores, lights, pitot
    if (ins && B.mainWing) {
      const d = B.mainWing.userData, frac = 0.62, chord = d.root + (d.tip - d.root) * frac;
      const size = Math.min(chord * 0.62, d.half * 0.32);
      const y = naca(0.45, d.tr + (d.tt - d.tr) * frac) * chord + 0.015;
      [d.r, d.l].forEach((m, i) => { const p = new T.Mesh(new T.PlaneGeometry(size, size), insignia(ins)); p.rotation.x = -Math.PI / 2; p.position.set((i ? -1 : 1) * (d.offset + d.half * frac), y, d.sweep * frac + chord * 0.45); m.add(p); });
    }
    addStores(grp, ac); addLights(grp); addPitot(grp, ac);
    // wingtip positions (vortex trails) and the vapour-cone station
    grp.updateMatrixWorld(true);
    if (B.mainWing) {
      const d = B.mainWing.userData, tipX = d.offset + d.half * Math.cos(d.dih), tipY = d.half * Math.sin(d.dih), tipZ = d.sweep + d.tip * 0.75;
      grp.userData.tips = [new T.Vector3(tipX, tipY, tipZ), new T.Vector3(-tipX, tipY, tipZ)].map(v => B.mainWing.localToWorld(v));
      const root = B.mainWing.localToWorld(new T.Vector3(0, 0, d.root * 0.35));
      grp.userData.vapor = { z: root.z, y: root.y, r: Math.max(d.half * 0.75, (B.fuselage ? B.fuselage.r : 1) * 2.2) };
    } else {
      const bb = new T.Box3().setFromObject(grp), sx = (grp.userData.span || (bb.max.x - bb.min.x)) / 2;
      grp.userData.tips = [new T.Vector3(sx * 0.97, 0, bb.max.z * 0.3), new T.Vector3(-sx * 0.97, 0, bb.max.z * 0.3)];
      grp.userData.vapor = { z: (bb.min.z + bb.max.z) * 0.5, y: 0, r: sx * 0.6 };
    }
    grp.traverse(o => { if (o.isMesh && o.material && !o.material.transparent && !o.material.isMeshBasicMaterial) { o.castShadow = true; o.receiveShadow = true; } });
    curCamo = null;
    return grp;
  };

  // ---------------- Carrier ----------------
  W.buildCarrier = function (cfg) {
    const g = new T.Group();
    const Lc = cfg.length, B = cfg.beam;
    const hull = new T.Mesh(new T.BoxGeometry(B * 0.55, 18, Lc * 0.96), mat(0x5b6670)); hull.position.y = 9 - 4; g.add(hull);
    const bowShape = new T.Mesh(new T.ConeGeometry(B * 0.28, 30, 4), mat(0x4e5961)); bowShape.rotation.x = -Math.PI / 2; bowShape.rotation.y = Math.PI / 4; bowShape.scale.set(0.45, 1, 0.45); bowShape.position.set(0, 8, -Lc / 2 - 8); g.add(bowShape);
    const deck = new T.Mesh(new T.BoxGeometry(B, 1.2, Lc), mat(0x4a4e53)); deck.position.y = 17.4; g.add(deck);
    // island
    const isl = new T.Mesh(new T.BoxGeometry(9, 18, 30), mat(0x6b757d)); isl.position.set(B / 2 - 7, 27, cfg.type === 'stovl' ? -40 : 30); g.add(isl);
    if (cfg.type === 'stovl') { const isl2 = new T.Mesh(new T.BoxGeometry(9, 16, 22), mat(0x6b757d)); isl2.position.set(B / 2 - 7, 26, 40); g.add(isl2); }
    const mast = new T.Mesh(new T.BoxGeometry(1.2, 14, 1.2), mat(0x888888)); mast.position.set(B / 2 - 7, 43, cfg.type === 'stovl' ? -40 : 30); g.add(mast);
    // markings
    const lineMat = new T.MeshBasicMaterial({ color: 0xe8e8e8 });
    const yel = new T.MeshBasicMaterial({ color: 0xf2c22e });
    const L = W.carrierLanding(cfg);
    if (L) {
      const len = 230;
      const c = new T.Mesh(new T.PlaneGeometry(0.8, len), lineMat); c.rotation.x = -Math.PI / 2;
      c.rotation.z = L.angle; // angle about vertical
      const mid = { x: L.sx + L.dx * len / 2, z: L.sz + L.dz * len / 2 };
      c.position.set(mid.x, 18.05, mid.z); g.add(c);
      [1, -1].forEach(s => { const e = new T.Mesh(new T.PlaneGeometry(0.5, len), lineMat); e.rotation.x = -Math.PI / 2; e.rotation.z = L.angle; e.position.set(mid.x + s * 14 * Math.cos(L.angle), 18.05, mid.z - s * 14 * Math.sin(L.angle)); g.add(e); });
      L.wires.forEach(d => {
        const w = new T.Mesh(new T.PlaneGeometry(26, 0.35), new T.MeshBasicMaterial({ color: 0x222222 }));
        w.rotation.x = -Math.PI / 2; w.rotation.z = L.angle;
        w.position.set(L.sx + L.dx * d, 18.08, L.sz + L.dz * d); g.add(w);
      });
      // Fresnel lens / IFLOLS on port side
      const lens = new T.Mesh(new T.BoxGeometry(0.6, 1.6, 0.6), new T.MeshBasicMaterial({ color: 0xffb030 }));
      lens.position.set(-cfg.beam / 2 + 1, 19, L.sz + L.dz * L.wires[Math.min(1, L.wires.length - 1)]);
      g.add(lens);
    }
    if (cfg.type === 'catobar') {
      W.carrierCats(cfg).forEach(ct => { const m = new T.Mesh(new T.PlaneGeometry(0.6, ct.stroke), yel); m.rotation.x = -Math.PI / 2; m.position.set(ct.x, 18.06, ct.z - ct.stroke / 2); g.add(m); });
    } else {
      // ski jump at the bow
      const sj = new T.Mesh(new T.BoxGeometry(B * 0.45, 1.2, 40), mat(0x3a3d40));
      sj.position.set(-B * 0.12, 19.4, -Lc / 2 + 18); sj.rotation.x = 0.21; g.add(sj);
      const tl = new T.Mesh(new T.PlaneGeometry(0.8, Lc * 0.6), yel); tl.rotation.x = -Math.PI / 2; tl.position.set(-B * 0.12, 18.06, -Lc * 0.15); g.add(tl);
    }
    if (cfg.type === 'stovl') {
      for (let i = 0; i < 4; i++) { const spot = new T.Mesh(new T.RingGeometry(5, 6, 20), yel); spot.rotation.x = -Math.PI / 2; spot.position.set(-B * 0.18, 18.07, -40 + i * 40); g.add(spot); }
    }
    return g;
  };
  // Landing area geometry in carrier-local coords (forward -Z). Returns start (stern), direction, wire distances.
  W.carrierLanding = function (cfg) {
    if (cfg.type === 'stovl') return null;
    const ang = 9 * D2R;
    const sx = cfg.beam * 0.1, sz = cfg.length / 2 - 4;
    const n = cfg.wires || 3;
    const wires = []; for (let i = 0; i < n; i++) wires.push(42 + i * 12);
    return { sx, sz, dx: -Math.sin(ang), dz: -Math.cos(ang), angle: ang, wires, glide: 3.5 };
  };
  W.carrierCats = function (cfg) {
    return [{ x: 10, z: -cfg.length / 2 + 110, stroke: 92 }, { x: -12, z: -cfg.length / 2 + 110, stroke: 92 }];
  };

  // Sky-gradient environment map for metallic/glass reflections
  const envCache = new WeakMap();
  W.makeEnv = function (renderer, night) {
    const key = renderer; const c = envCache.get(key) || {};
    if (c[night ? 'n' : 'd']) return c[night ? 'n' : 'd'];
    const sc = new T.Scene();
    const g = new T.SphereGeometry(100, 32, 16), cols = [], pos = g.attributes.position;
    const top = new T.Color(night ? 0x0a1020 : 0x3f7fd0), hor = new T.Color(night ? 0x1a2030 : 0xdfe8f2), gnd = new T.Color(night ? 0x050608 : 0x55604a);
    for (let i = 0; i < pos.count; i++) { const y = pos.getY(i) / 100; const col = y >= 0 ? hor.clone().lerp(top, Math.min(1, y * 1.6)) : hor.clone().lerp(gnd, Math.min(1, -y * 4)); cols.push(col.r, col.g, col.b); }
    g.setAttribute('color', new T.Float32BufferAttribute(cols, 3));
    sc.add(new T.Mesh(g, new T.MeshBasicMaterial({ vertexColors: true, side: T.BackSide })));
    if (!night) { const sun = new T.Mesh(new T.SphereGeometry(6, 12, 8), new T.MeshBasicMaterial({ color: 0xffffff })); sun.position.set(40, 70, 30); sc.add(sun); }
    const pm = new T.PMREMGenerator(renderer);
    const tex = pm.fromScene(sc, 0.04).texture; pm.dispose();
    c[night ? 'n' : 'd'] = tex; envCache.set(key, c);
    return tex;
  };
  W.mat = mat;
  W.box = box;
})();

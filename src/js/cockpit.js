// Generic cockpits: for aircraft whose model has no interior, a built-in cockpit (trainer, fast jet or
// heavy flight deck) is placed around the pilot's eye so the first-person view is always from inside.
'use strict';
(function () {
  const W = window.WOS, T = THREE;

  // ---- which kind of cockpit an aircraft gets
  const HEAVY = { tanker: 1, transport: 1, bomber: 1, awacs: 1, ew: 1, maritime: 1 };
  W.cockpitKind = function (ac) {
    if (HEAVY[ac.role] && !/^(EA18G|F15E|SU30|F14)/.test(ac.id)) return 'heavy';
    if (ac.role === 'recon' && (ac.crew || 1) > 2) return 'heavy';
    if (ac.role === 'trainer' || ac.prop) return 'trainer';
    return 'jet';
  };

  // ---- pilot's eye from the airframe shape: under the highest point of the fuselage near the front
  const eyeCache = {};
  W.estimateEye = function (model, ac) {
    const key = ac.id + (model.userData.gltf ? ':g' : ':p');
    if (model.userData.genEyeCfg) return model.userData.genEyeCfg.clone();
    if (eyeCache[key]) return eyeCache[key].clone();
    const kind = W.cockpitKind(ac);
    model.updateMatrixWorld(true);
    const inv = new T.Matrix4().copy(model.matrixWorld).invert(), v = new T.Vector3();
    const bb = new T.Box3();
    const pts = [];
    model.traverse(o => {
      if (!o.isMesh || !o.geometry || !o.geometry.attributes.position || !o.visible) return;
      const p = o.geometry.attributes.position, m = new T.Matrix4().multiplyMatrices(inv, o.matrixWorld);
      const step = Math.max(1, Math.floor(p.count / 6000));
      for (let i = 0; i < p.count; i += step) { v.fromBufferAttribute(p, i).applyMatrix4(m); bb.expandByPoint(v); pts.push(v.x, v.y, v.z); }
    });
    if (bb.isEmpty()) return null;
    const L = bb.max.z - bb.min.z, H = bb.max.y - bb.min.y;
    const fz = kind === 'heavy' ? 0.075 : kind === 'trainer' ? 0.3 : 0.27;
    const zc = bb.min.z + L * fz, halfW = kind === 'heavy' ? 1.2 : 0.4;
    let top = -1e9, bot = 1e9;
    for (let i = 0; i < pts.length; i += 3) {
      if (Math.abs(pts[i]) < halfW && Math.abs(pts[i + 2] - zc) < Math.max(0.4, L * 0.03)) { top = Math.max(top, pts[i + 1]); bot = Math.min(bot, pts[i + 1]); }
    }
    if (top < -1e8) { top = bb.min.y + H * 0.7; bot = bb.min.y + H * 0.3; }
    // keep the eye inside the fuselage section, at least 0.45 m under its roof
    const y = Math.max(bot + (top - bot) * 0.55, top - (kind === 'heavy' ? 1.05 : 0.5));
    const eye = new T.Vector3(kind === 'heavy' ? -0.5 : 0, Math.min(y, top - 0.3), zc);
    eyeCache[key] = eye.clone();
    return eye;
  };

  // ---- instrument panel textures (drawn once)
  const texCache = {};
  function canvasTex(w, h, draw) {
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    const g = c.getContext('2d'); draw(g, w, h);
    const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4; return t;
  }
  function gauge(g, x, y, r, label, needle) {
    g.fillStyle = '#111'; g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill();
    g.strokeStyle = '#555'; g.lineWidth = r * 0.08; g.stroke();
    g.strokeStyle = '#ddd'; g.lineWidth = Math.max(1, r * 0.03);
    for (let i = 0; i < 12; i++) { const a = -Math.PI * 1.25 + i / 11 * Math.PI * 1.5; g.beginPath(); g.moveTo(x + Math.cos(a) * r * 0.78, y + Math.sin(a) * r * 0.78); g.lineTo(x + Math.cos(a) * r * 0.92, y + Math.sin(a) * r * 0.92); g.stroke(); }
    const a = -Math.PI * 1.25 + needle * Math.PI * 1.5;
    g.strokeStyle = '#f2f2f2'; g.lineWidth = r * 0.06; g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * r * 0.75, y + Math.sin(a) * r * 0.75); g.stroke();
    g.fillStyle = '#bbb'; g.font = Math.round(r * 0.22) + 'px sans-serif'; g.textAlign = 'center'; g.fillText(label, x, y + r * 0.5);
  }
  function adi(g, x, y, r) {
    g.save(); g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.clip();
    g.fillStyle = '#2d6fb0'; g.fillRect(x - r, y - r, r * 2, r); g.fillStyle = '#7a4a22'; g.fillRect(x - r, y, r * 2, r);
    g.strokeStyle = '#fff'; g.lineWidth = r * 0.04; g.beginPath(); g.moveTo(x - r, y); g.lineTo(x + r, y); g.stroke();
    for (let i = 1; i <= 3; i++) { g.beginPath(); g.moveTo(x - r * 0.2, y - i * r * 0.2); g.lineTo(x + r * 0.2, y - i * r * 0.2); g.stroke(); }
    g.restore();
    g.strokeStyle = '#f0c020'; g.lineWidth = r * 0.07; g.beginPath(); g.moveTo(x - r * 0.55, y); g.lineTo(x - r * 0.15, y); g.lineTo(x, y + r * 0.12); g.lineTo(x + r * 0.15, y); g.lineTo(x + r * 0.55, y); g.stroke();
    g.strokeStyle = '#444'; g.lineWidth = r * 0.1; g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.stroke();
  }
  function mfd(g, x, y, w, h, kind) {
    g.fillStyle = '#0d0f10'; g.fillRect(x - 8, y - 8, w + 16, h + 16);
    for (let i = 0; i < 5; i++) { g.fillStyle = '#2a2d30'; [x + w * (i + 0.5) / 5 - 7].forEach(bx => { g.fillRect(bx, y - 7, 14, 6); g.fillRect(bx, y + h + 1, 14, 6); }); g.fillRect(x - 7, y + h * (i + 0.5) / 5 - 7, 6, 14); g.fillRect(x + w + 1, y + h * (i + 0.5) / 5 - 7, 6, 14); }
    g.fillStyle = '#020604'; g.fillRect(x, y, w, h);
    g.strokeStyle = '#3cff7a'; g.fillStyle = '#3cff7a'; g.lineWidth = 2; g.font = '14px monospace';
    if (kind === 0) { // radar
      g.beginPath(); g.moveTo(x + w / 2, y + h - 6); g.arc(x + w / 2, y + h - 6, h * 0.85, -Math.PI * 0.8, -Math.PI * 0.2); g.closePath(); g.stroke();
      for (let i = 1; i < 4; i++) { g.beginPath(); g.arc(x + w / 2, y + h - 6, h * 0.85 * i / 4, -Math.PI * 0.8, -Math.PI * 0.2); g.stroke(); }
      g.fillRect(x + w * 0.62, y + h * 0.35, 8, 8); g.fillText('RWS 40', x + 6, y + 16);
    } else if (kind === 1) { // map
      g.strokeStyle = '#2a8f52'; for (let i = 0; i < 6; i++) { g.beginPath(); g.moveTo(x, y + h * Math.random()); g.bezierCurveTo(x + w * 0.3, y + h * Math.random(), x + w * 0.6, y + h * Math.random(), x + w, y + h * Math.random()); g.stroke(); }
      g.strokeStyle = '#3cff7a'; g.beginPath(); g.moveTo(x + w / 2, y + h / 2 - 10); g.lineTo(x + w / 2 - 8, y + h / 2 + 8); g.lineTo(x + w / 2 + 8, y + h / 2 + 8); g.closePath(); g.stroke(); g.fillText('NAV', x + 6, y + 16);
    } else { // systems
      ['ENG', 'FUEL', 'HYD', 'ELEC'].forEach((t, i) => { g.fillText(t, x + 8, y + 22 + i * 26); g.strokeRect(x + 60, y + 10 + i * 26, w - 74, 14); g.fillRect(x + 60, y + 10 + i * 26, (w - 74) * (0.55 + 0.4 * Math.random()), 14); });
    }
  }
  function panelTex(kind) {
    if (texCache[kind]) return texCache[kind];
    const t = canvasTex(1024, 512, (g, w, h) => {
      g.fillStyle = '#23272b'; g.fillRect(0, 0, w, h);
      g.fillStyle = '#1b1e21'; for (let i = 0; i < 40; i++) g.fillRect(Math.random() * w, Math.random() * h, 30, 10);
      if (kind === 'trainer') {
        adi(g, 512, 170, 95); gauge(g, 330, 170, 75, 'KIAS', 0.45); gauge(g, 694, 170, 75, 'ALT', 0.3);
        gauge(g, 330, 365, 70, 'VSI', 0.5); gauge(g, 694, 365, 70, 'TRQ', 0.62); gauge(g, 512, 380, 78, 'HSI', 0.0);
        gauge(g, 140, 140, 60, 'RPM', 0.7); gauge(g, 140, 300, 60, 'ITT', 0.55); gauge(g, 884, 140, 60, 'FUEL', 0.8); gauge(g, 884, 300, 60, 'OIL', 0.5);
        g.fillStyle = '#0a0a0a'; g.fillRect(100, 420, 120, 60); g.fillStyle = '#ffb000'; g.font = '22px monospace'; g.fillText('COM 121.5', 100, 458);
      } else if (kind === 'jet') {
        mfd(g, 40, 120, 260, 230, 0); mfd(g, 382, 140, 260, 250, 1); mfd(g, 724, 120, 260, 230, 2);
        adi(g, 512, 455, 48); g.fillStyle = '#000'; g.fillRect(380, 30, 264, 80); g.fillStyle = '#3cff7a'; g.font = '26px monospace'; g.fillText('UFC  251.0', 400, 82);
        ['MASTER', 'FIRE', 'CAUT'].forEach((s, i) => { g.fillStyle = i === 1 ? '#5a1010' : '#4a3a08'; g.fillRect(40 + i * 110, 30, 96, 50); g.fillStyle = '#ddd'; g.font = '16px sans-serif'; g.fillText(s, 52 + i * 110, 62); });
      } else {
        [60, 270, 560, 770].forEach((x, i) => mfd(g, x, 110, 190, 190, [1, 0, 2, 1][i]));
        adi(g, 155, 410, 55); adi(g, 865, 410, 55); g.fillStyle = '#000'; g.fillRect(420, 330, 184, 140);
        g.fillStyle = '#3cff7a'; g.font = '18px monospace'; ['N1  92.1', 'N1  91.8', 'EGT 640', 'FF  3.2'].forEach((s, i) => g.fillText(s, 434, 360 + i * 28));
      }
    });
    texCache[kind] = t; return t;
  }
  function consoleTex() {
    if (texCache.console) return texCache.console;
    texCache.console = canvasTex(256, 512, (g, w, h) => {
      g.fillStyle = '#25292d'; g.fillRect(0, 0, w, h);
      for (let y = 20; y < h - 20; y += 46) {
        g.fillStyle = '#1a1d20'; g.fillRect(14, y, w - 28, 36);
        for (let x = 30; x < w - 30; x += 40) { g.fillStyle = Math.random() < 0.2 ? '#a07a10' : '#8c9196'; g.beginPath(); g.arc(x, y + 18, 7, 0, Math.PI * 2); g.fill(); }
      }
    });
    return texCache.console;
  }

  const M = (c, o) => new T.MeshStandardMaterial(Object.assign({ color: c, roughness: 0.75, metalness: 0.15 }, o || {}));
  function box(w, h, d, mat) { return new T.Mesh(new T.BoxGeometry(w, h, d), mat); }
  // a frame member between two points
  function bar(a, b, r, mat) {
    const d = new T.Vector3().subVectors(b, a), m = new T.Mesh(new T.CylinderGeometry(r, r, d.length(), 8), mat);
    m.position.copy(a).addScaledVector(d, 0.5); m.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), d.normalize()); return m;
  }
  function arch(z, rx, ry, y0, r, mat, a0, a1) {
    const pts = []; for (let i = 0; i <= 18; i++) { const a = a0 + (a1 - a0) * i / 18; pts.push(new T.Vector3(Math.cos(a) * rx, y0 + Math.sin(a) * ry, z)); }
    return new T.Mesh(new T.TubeGeometry(new T.CatmullRomCurve3(pts), 24, r, 6, false), mat);
  }

  // Build a cockpit around the eye (eye at the origin of the returned group, looking -Z)
  W.buildGenericCockpit = function (ac) {
    const kind = W.cockpitKind(ac), g = new T.Group();
    // lit a little from within so the panel reads in the shade of the canopy rail
    const glow = c => ({ emissive: new T.Color(c) });
    const dark = M(0x4a5056, glow(0x4a5056)), frame = M(0x5a6068, Object.assign({ metalness: 0.35 }, glow(0x5a6068))), black = M(0x26292c, glow(0x26292c));
    const pt = panelTex(kind);
    const screen = new T.MeshStandardMaterial({ map: pt, emissiveMap: pt, emissive: new T.Color(0xd0d0d0), roughness: 0.6, metalness: 0 });
    if (kind === 'heavy') {
      // two-pilot flight deck; eye in the left seat at x = 0, centre line at x = +0.5
      const cx = 0.5;
      const pan = box(1.9, 0.5, 0.06, [dark, dark, dark, dark, screen, dark]); pan.position.set(cx, -0.3, -0.95); pan.rotation.x = -0.18; g.add(pan);
      const glare = box(2.0, 0.06, 0.4, black); glare.position.set(cx, -0.05, -0.88); g.add(glare);
      const ped = box(0.38, 0.22, 0.75, [dark, dark, screen, dark, dark, dark]); ped.position.set(cx, -0.65, -0.42); g.add(ped);
      // throttles on the pedestal
      for (let i = 0; i < 4; i++) { const t = box(0.03, 0.14, 0.03, M(0x999999)); t.position.set(cx - 0.09 + i * 0.06, -0.48, -0.5); t.rotation.x = -0.4; g.add(t); }
      // yokes
      [0, 1].forEach(s => { const x = s ? 1.0 : 0; const col = bar(new T.Vector3(x, -0.95, -0.55), new T.Vector3(x, -0.48, -0.52), 0.025, black); g.add(col); const yk = arch(-0.5, 0.16, 0.08, -0.46, 0.018, black, Math.PI * 1.1, Math.PI * 1.9); yk.position.x = x; g.add(yk); });
      // overhead panel and roof
      const ov = box(0.9, 0.05, 0.9, [dark, dark, dark, screen, dark, dark]); ov.position.set(cx, 0.38, -0.25); ov.rotation.x = 0.35; g.add(ov);
      const roof = box(2.4, 0.06, 1.2, dark); roof.position.set(cx, 0.48, 0.25); g.add(roof);
      // window frame posts
      const ys = -0.05, yt = 0.42, zf = -0.82;
      [-0.68, -0.15, 0.5, 1.15, 1.68].forEach((x, i) => g.add(bar(new T.Vector3(cx + (x - 0.5) * 1.0 - (i === 2 ? 0 : 0), ys, zf - (i === 0 || i === 4 ? -0.35 : 0)), new T.Vector3(cx + (x - 0.5) * 0.85, yt, zf + 0.25), 0.022, frame)));
      g.add(bar(new T.Vector3(cx - 1.15, ys, -0.45), new T.Vector3(cx + 1.15, ys, -0.45), 0.03, frame));
      // side walls under the side windows
      [-1, 1].forEach(s => { const wl = box(0.06, 0.55, 1.6, dark); wl.position.set(cx + s * 1.2, -0.45, 0.1); g.add(wl); const sw = bar(new T.Vector3(cx + s * 1.18, ys, -0.45), new T.Vector3(cx + s * 1.18, yt, 0.6), 0.03, frame); g.add(sw); });
      const seatBack = box(0.5, 0.75, 0.12, M(0x3a3226)); seatBack.position.set(1.0, -0.45, 0.35); g.add(seatBack);
    } else {
      const jet = kind === 'jet';
      const pw = jet ? 0.82 : 0.78;
      const pan = box(pw, 0.4, 0.05, [dark, dark, dark, dark, screen, dark]); pan.position.set(0, -0.37, -0.72); pan.rotation.x = -0.25; g.add(pan);
      const glare = box(pw + 0.06, 0.05, 0.3, black); glare.position.set(0, -0.16, -0.7); g.add(glare);
      const lip = arch(-0.56, (pw + 0.06) / 2, 0.06, -0.16, 0.025, black, Math.PI, Math.PI * 2); lip.rotation.x = 0; g.add(lip);
      if (jet) {
        // head-up display combiner on the glareshield
        const hb = box(0.2, 0.08, 0.18, black); hb.position.set(0, -0.1, -0.7); g.add(hb);
        const comb = new T.Mesh(new T.PlaneGeometry(0.17, 0.15), new T.MeshStandardMaterial({ color: 0x9fe0b0, transparent: true, opacity: 0.16, roughness: 0.05, metalness: 0.3, side: T.DoubleSide, depthWrite: false }));
        comb.position.set(0, 0.03, -0.68); comb.rotation.x = -0.35; g.add(comb);
      }
      // side consoles
      const cs = new T.MeshStandardMaterial({ map: consoleTex(), roughness: 0.8 });
      [-1, 1].forEach(s => { const c = box(0.17, 0.08, 0.75, [dark, dark, cs, dark, dark, dark]); c.position.set(s * 0.36, -0.62, -0.05); g.add(c); const sill = box(0.05, 0.3, 1.2, dark); sill.position.set(s * 0.44, -0.47, -0.05); g.add(sill); });
      // stick and throttle
      g.add(bar(new T.Vector3(jet ? 0.3 : 0, -0.95, -0.38), new T.Vector3(jet ? 0.3 : 0, -0.6, -0.4), 0.017, black));
      const grip = box(0.04, 0.11, 0.05, black); grip.position.set(jet ? 0.3 : 0, -0.55, -0.41); g.add(grip);
      const thr = box(0.05, 0.08, 0.1, black); thr.position.set(-0.33, -0.52, -0.2); g.add(thr);
      // canopy bow (windscreen frame) and rails
      g.add(arch(-0.6, 0.44, jet ? 0.5 : 0.44, -0.18, 0.016, frame, 0.05, Math.PI - 0.05));
      if (!jet) g.add(arch(0.35, 0.46, 0.46, -0.18, 0.018, frame, 0.05, Math.PI - 0.05));
      [-1, 1].forEach(s => g.add(bar(new T.Vector3(s * 0.44, -0.19, -0.6), new T.Vector3(s * 0.46, -0.19, 0.9), 0.016, frame)));
      // a mirror on the bow
      const mir = box(0.16, 0.05, 0.01, M(0x9aa3ab, { metalness: 0.9, roughness: 0.15 })); mir.position.set(0, 0.2, -0.58); g.add(mir);
    }
    // drawn over the airframe (the hull would otherwise hide parts of it), back to front by distance
    // from the eye; the depth is still written so clouds and glass behind it stay hidden
    const meshes = []; g.traverse(o => { if (o.isMesh) meshes.push(o); });
    g.updateMatrixWorld(true);
    meshes.forEach(o => { o.castShadow = false; o.receiveShadow = false; o.geometry.computeBoundingSphere(); const c = o.geometry.boundingSphere.center.clone().applyMatrix4(o.matrixWorld); o.userData.d = c.length(); });
    meshes.sort((a, b) => b.userData.d - a.userData.d).forEach((o, i) => {
      o.renderOrder = 900 + i; o.frustumCulled = false;
      [].concat(o.material).forEach(m => { if (!m.userData.pitDone) { m.userData.pitDone = true; m.depthTest = false; m.depthWrite = true; } });
    });
    g.userData.kind = kind;
    return g;
  };

  // Attach (once) and show / hide the generic cockpit on a model. While it is shown the airframe
  // is drawn front faces only, so from inside it the hull vanishes but wings and nose stay visible.
  W.setGenericCockpit = function (model, ac, on) {
    const ud = model.userData;
    if (on && !ud.genPit) {
      const eye = W.estimateEye(model, ac); if (!eye) return null;
      ud.genEye = eye;
      ud.genPit = W.buildGenericCockpit(ac); ud.genPit.position.copy(eye); ud.genPit.visible = false; model.add(ud.genPit);
    }
    if (!ud.genPit) return null;
    if (ud.genPit.visible !== on) {
      ud.genPit.visible = on;
      model.traverse(o => {
        if (!o.isMesh || o.parent === ud.genPit || isIn(o, ud.genPit)) return;
        [].concat(o.material).forEach(m => {
          if (!m) return;
          if (on) { if (m.userData.side0 === undefined) m.userData.side0 = m.side; m.side = T.FrontSide; }
          else if (m.userData.side0 !== undefined) { m.side = m.userData.side0; delete m.userData.side0; }
        });
      });
    }
    return ud.genEye;
  };
  function isIn(o, root) { for (let p = o; p; p = p.parent) if (p === root) return true; return false; }
})();

// Nation liveries: procedural camouflage worked out in the aircraft's own frame (so it fits every
// model without UVs), projected decals (roundels, fin flash, crests, serials) drawn into one atlas
// per nation, low-visibility variants and national accents. Spec: liverycolours.md.
'use strict';
(function () {
  const W = window.WOS;
  const T = THREE;

  // ---------------- nation data ----------------
  const LIV = {
    aur: {
      prefix: 'AR', pat: 0, camo: ['#A8D0E6', '#3A506B', '#C8B273', '#3A506B'], under: '#C9DDE9', rough: 0.78,
      low: ['#5C708A', '#3A506B', '#5C708A', '#3A506B'], lowUnder: '#6E8296', lowMark: ['#5f7189', '#8a9bb0'],
      text: '#1B2A4A', lowText: '#2c3a4e', ui: { bg: '#1B2A4A', panel: '#24365C', text: '#F5F1E6', accent: '#D4AF37', hud: '#E9C46A' },
      flag: ['#1B2A4A', '#D4AF37', '#FFFFFF'], seed: 1.7,
      lore: 'The Aurelian Republic guards a coast of a thousand harbours. Its Air Corps flies by one creed, Virtus · Libertas · Unitas: valour, freedom, unity.'
    },
    tam: {
      prefix: 'TF', pat: 1, camo: ['#335932', '#4A6B6C', '#D1C7A3', '#1A3A3A'], under: '#AEB8B0', rough: 0.84,
      low: ['#4A6B6C', '#1A3A3A', '#4A6B6C', '#1A3A3A'], lowUnder: '#5d7474', lowMark: ['#566e6e', '#7f9696'],
      text: '#D1C7A3', lowText: '#6F8A8A', ui: { bg: '#0F4C3A', panel: '#14594A', text: '#F1F5F2', accent: '#E5A93C', hud: '#3FC9B8' },
      flag: ['#0F4C3A', '#008080', '#E5A93C'], seed: 4.3,
      lore: 'Many provinces, one sky. The Tamaran Federation rose from the ashes of its old wars under the phoenix: E Pluribus Concordia, out of many, harmony.'
    },
    wes: {
      prefix: 'WM', pat: 2, camo: ['#A3B1B8', '#2F3538', '#253328', '#111111'], under: '#C3CCD1', rough: 0.8,
      low: ['#6E7A80', '#2F3538', '#6E7A80', '#2F3538'], lowUnder: '#7d888d', lowMark: ['#4A5357', '#6b767b'],
      text: '#111111', lowText: '#2f3538', ui: { bg: '#141414', panel: '#1F1D1B', text: '#F3EEE2', accent: '#8B0000', hud: '#E8C35A' },
      flag: ['#8B0000', '#111111', '#D4AF37'], seed: 7.9,
      lore: 'The oldest crown of the north still flies its banners. Wessmark\'s pilots swear one oath, Pro Rege et Patria: for king and country.'
    },
    dro: {
      prefix: 'DU', pat: 3, camo: ['#A9AAA6', '#3F4733', '#6B5B49', '#33353A'], under: '#9EA7AE', rough: 0.82, tips: '#990000',
      low: ['#3F4733', '#33353A', '#3F4733', '#33353A'], lowUnder: '#4f5446', lowMark: ['#5A5F55', '#777c70'],
      text: '#FFFFFF', lowText: '#8a8f86', ui: { bg: '#22252A', panel: '#2E323A', text: '#F2F2F2', accent: '#990000', hud: '#FF6A55' },
      flag: ['#990000', '#22252A', '#E5B22E'], seed: 2.2,
      lore: 'Forged in the foundries of the frontier, the Drovenian Union builds its wings as it builds its cities: Labor · Unitas · Defensio, work, unity, defence.'
    },
    // opponents with no nation of their own: a plain two-grey aggressor splinter, no markings
    agg: { prefix: '', pat: 2, camo: ['#7c858c', '#55606a', '#8d969c', '#4a535c'], under: '#a9b0b5', rough: 0.8, low: null, text: '#222', ui: null, seed: 9.1 }
  };
  W.LIVERY = LIV;
  const ROLE_DIGIT = { trainer: 1, fighter: 2, stealth: 2, attack: 3, strike: 3, bomber: 4, transport: 5, tanker: 5, awacs: 6, ew: 6, maritime: 6, recon: 6, drone: 7, interceptor: 8 };

  // ---------------- decal atlas (2048 x 2048, drawn once per nation and variant) ----------------
  const AS = 2048;
  const RECT = { roundel: [0, 0, 512, 512], fus: [512, 0, 1024, 512], emblem: [1536, 0, 512, 512], flash: [0, 512, 768, 512], navy: [768, 512, 512, 512] };
  const GLYPHS = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ-', GW = 96, GH = 128, GPR = 21, GY = 1024;
  const P = Math.PI;
  function star(x, cx, cy, R, r, n, rot, fill) {
    x.beginPath();
    for (let i = 0; i < n * 2; i++) { const a = rot + i * P / n, rr = i % 2 ? r : R; x.lineTo(cx + Math.sin(a) * rr, cy - Math.cos(a) * rr); }
    x.closePath(); x.fillStyle = fill; x.fill();
  }
  function disc(x, cx, cy, r, fill) { x.beginPath(); x.arc(cx, cy, r, 0, P * 2); x.fillStyle = fill; x.fill(); }
  function gear(x, cx, cy, R, teeth, fill) {
    x.beginPath();
    for (let i = 0; i < teeth * 4; i++) { const a = i * P * 2 / (teeth * 4), rr = (i % 4 < 2) ? R : R * 0.8; x.lineTo(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr); }
    x.closePath(); x.fillStyle = fill; x.fill();
  }
  function crown(x, cx, cy, w, gold, jewel) {
    const h = w * 0.62;
    x.beginPath(); x.moveTo(cx - w / 2, cy + h / 2); x.lineTo(cx - w / 2, cy - h * 0.1);
    x.lineTo(cx - w * 0.3, cy + h * 0.12); x.lineTo(cx - w * 0.15, cy - h * 0.38); x.lineTo(cx, cy + h * 0.05); x.lineTo(cx + w * 0.15, cy - h * 0.38);
    x.lineTo(cx + w * 0.3, cy + h * 0.12); x.lineTo(cx + w / 2, cy - h * 0.1); x.lineTo(cx + w / 2, cy + h / 2); x.closePath();
    x.fillStyle = gold; x.fill();
    x.fillStyle = jewel; x.fillRect(cx - w / 2, cy + h * 0.3, w, h * 0.12);
    disc(x, cx, cy - h * 0.5, w * 0.07, gold); disc(x, cx - w * 0.15, cy - h * 0.46, w * 0.05, gold); disc(x, cx + w * 0.15, cy - h * 0.46, w * 0.05, gold);
  }
  function anchor(x, cx, cy, s, fill) {
    x.strokeStyle = fill; x.fillStyle = fill; x.lineWidth = s * 0.09; x.lineCap = 'round';
    x.beginPath(); x.moveTo(cx, cy - s * 0.42); x.lineTo(cx, cy + s * 0.42); x.stroke();
    x.beginPath(); x.moveTo(cx - s * 0.22, cy - s * 0.26); x.lineTo(cx + s * 0.22, cy - s * 0.26); x.stroke();
    x.beginPath(); x.arc(cx, cy - s * 0.5, s * 0.08, 0, P * 2); x.stroke();
    x.beginPath(); x.arc(cx, cy + s * 0.05, s * 0.38, P * 0.15, P * 0.85); x.stroke();
    star(x, cx - s * 0.36, cy + s * 0.2, s * 0.09, s * 0.04, 2, -0.6, fill); star(x, cx + s * 0.36, cy + s * 0.2, s * 0.09, s * 0.04, 2, 0.6, fill);
  }
  function laurel(x, cx, cy, r, fill) {
    x.fillStyle = fill;
    [-1, 1].forEach(sd => { for (let i = 0; i < 9; i++) { const a = P * (0.62 + i * 0.075); const px = cx + sd * Math.cos(a) * -r, py = cy + Math.sin(a) * r;
      x.save(); x.translate(px, py); x.rotate(sd * (a - P / 2) + (sd > 0 ? 0 : P)); x.beginPath(); x.ellipse(0, 0, r * 0.11, r * 0.04, 0.5 * sd, 0, P * 2); x.fill(); x.restore(); } });
  }
  function roundel(x, k, cx, cy, R) {
    if (k === 'aur') {
      disc(x, cx, cy, R, '#D4AF37'); disc(x, cx, cy, R * 0.92, '#1B2A4A');
      laurel(x, cx, cy, R * 0.74, '#D4AF37');
      star(x, cx, cy, R * 0.6, R * 0.12, 4, 0, '#FFFFFF'); star(x, cx, cy, R * 0.36, R * 0.1, 4, P / 4, '#D4AF37');
    } else if (k === 'tam') {
      disc(x, cx, cy, R, '#E5A93C'); disc(x, cx, cy, R * 0.95, '#008080'); disc(x, cx, cy, R * 0.7, '#FFFFFF');
      star(x, cx, cy, R * 0.58, R * 0.26, 8, 0, '#E5A93C');
    } else if (k === 'wes') {
      disc(x, cx, cy, R, '#8B0000'); disc(x, cx, cy, R * 0.8, '#D4AF37'); disc(x, cx, cy, R * 0.74, '#FFFFFF');
      x.save(); x.beginPath(); x.arc(cx, cy, R * 0.74, 0, P * 2); x.clip();
      x.fillStyle = '#111111'; x.fillRect(cx - R * 0.15, cy - R, R * 0.3, R * 2); x.fillRect(cx - R, cy - R * 0.15, R * 2, R * 0.3); x.restore();
      disc(x, cx, cy, R * 0.26, '#111111'); crown(x, cx, cy + R * 0.02, R * 0.36, '#D4AF37', '#8B0000');
    } else if (k === 'dro') {
      star(x, cx, cy + R * 0.06, R, R * 0.4, 5, 0, '#E5B22E'); star(x, cx, cy + R * 0.06, R * 0.86, R * 0.34, 5, 0, '#B0141A');
      gear(x, cx, cy + R * 0.06, R * 0.36, 10, '#8A9096'); disc(x, cx, cy + R * 0.06, R * 0.24, '#5a1012'); star(x, cx, cy + R * 0.06, R * 0.2, R * 0.08, 5, 0, '#FFFFFF');
    }
  }
  function drawAtlas(k) {
    const c = document.createElement('canvas'); c.width = AS; c.height = AS;
    const x = c.getContext('2d'), L = LIV[k];
    // roundel
    roundel(x, k, 256, 256, 236);
    // fuselage marking (Tamaran roundel with wing bars; the others a roundel in the middle)
    if (k === 'tam') {
      [-1, 1].forEach(sd => {
        x.fillStyle = '#0F4C3A'; x.beginPath(); x.moveTo(1024 + sd * 180, 170); x.lineTo(1024 + sd * 500, 190); x.lineTo(1024 + sd * 470, 250); x.lineTo(1024 + sd * 180, 250); x.closePath(); x.fill();
        x.fillStyle = '#008080'; x.beginPath(); x.moveTo(1024 + sd * 180, 270); x.lineTo(1024 + sd * 440, 270); x.lineTo(1024 + sd * 400, 330); x.lineTo(1024 + sd * 180, 340); x.closePath(); x.fill();
      });
    }
    roundel(x, k, 1024, 256, k === 'tam' ? 200 : 236);
    // fin emblem
    if (k === 'aur') star(x, 1792, 266, 230, 92, 5, 0, '#D4AF37');
    if (k === 'wes') crown(x, 1792, 270, 380, '#D4AF37', '#8B0000');
    if (k === 'dro') roundel(x, k, 1792, 256, 236);
    // fin flash or flag (3:2)
    const fx = 0, fy = 512, fw = 768, fh = 512;
    if (k === 'aur') { ['#1B2A4A', '#D4AF37', '#FFFFFF'].forEach((col, i) => { x.fillStyle = col; x.fillRect(fx, fy + i * fh / 3, fw, fh / 3 + 1); }); }
    if (k === 'tam') {
      x.save(); x.beginPath(); x.rect(fx, fy, fw, fh); x.clip();
      x.fillStyle = '#0F4C3A'; x.fillRect(fx, fy, fw, fh);
      x.fillStyle = '#008080'; x.beginPath(); x.moveTo(fx + fw, fy); x.lineTo(fx + fw, fy + fh); x.lineTo(fx, fy + fh); x.closePath(); x.fill();
      x.strokeStyle = '#FFFFFF'; x.lineWidth = 70; x.beginPath(); x.moveTo(fx - 20, fy + fh + 14); x.lineTo(fx + fw + 20, fy - 14); x.stroke();
      disc(x, fx + fw / 2, fy + fh / 2, 82, '#FFFFFF');
      x.fillStyle = '#E5A93C'; x.beginPath(); x.moveTo(fx + fw / 2, fy + fh / 2 + 50); x.lineTo(fx + fw / 2 - 64, fy + fh / 2 - 36); x.lineTo(fx + fw / 2 - 18, fy + fh / 2 - 14); x.lineTo(fx + fw / 2, fy + fh / 2 - 52); x.lineTo(fx + fw / 2 + 18, fy + fh / 2 - 14); x.lineTo(fx + fw / 2 + 64, fy + fh / 2 - 36); x.closePath(); x.fill();
      for (let i = 0; i < 7; i++) { const a = -P / 2 + i * P * 2 / 7; star(x, fx + fw / 2 + Math.cos(a) * 170, fy + fh / 2 + Math.sin(a) * 170, 34, 14, 5, 0, '#E5A93C'); }
      x.restore();
    }
    if (k === 'wes') {
      x.fillStyle = '#8B0000'; x.fillRect(fx, fy, fw, fh);
      const cxl = fx + fw * 0.36, cyl = fy + fh / 2;
      x.fillStyle = '#D4AF37'; x.fillRect(cxl - 58, fy, 116, fh); x.fillRect(fx, cyl - 58, fw, 116);
      x.fillStyle = '#111111'; x.fillRect(cxl - 38, fy, 76, fh); x.fillRect(fx, cyl - 38, fw, 76);
      crown(x, fx + fw * 0.15, fy + fh * 0.2, 110, '#D4AF37', '#111111');
    }
    if (k === 'dro') { x.fillStyle = '#B0141A'; x.fillRect(fx, fy, fw, fh); }
    // naval crest: anchor on the nation's colours in a rope ring
    {
      const cx = 1024, cy = 768, R = 230, col = { aur: ['#1B2A4A', '#D4AF37'], tam: ['#0F4C3A', '#E5A93C'], wes: ['#1B2A4A', '#D4AF37'], dro: ['#22252A', '#E5B22E'] }[k];
      disc(x, cx, cy, R, '#C9A86A'); disc(x, cx, cy, R * 0.9, col[0]);
      if (k === 'dro') star(x, cx, cy + 8, R * 0.62, R * 0.25, 5, 0, '#B0141A');
      anchor(x, cx, cy, R * 1.05, col[1]);
    }
    // serial glyphs
    x.textAlign = 'center'; x.textBaseline = 'middle'; x.font = '600 110px "IBM Plex Mono", Consolas, monospace';
    [L.text, L.lowText || L.text].forEach((tc, row) => {
      for (let i = 0; i < GLYPHS.length; i++) {
        const gx = (i % GPR) * GW, gy = GY + Math.floor(i / GPR) * GH + row * 2 * GH;
        x.fillStyle = tc; x.fillText(GLYPHS[i], gx + GW / 2, gy + GH / 2 + 4);
      }
    });
    return c;
  }
  // low-visibility twin: the same shapes in two greys taken from the camouflage, no white or gold
  function lowVis(src, k) {
    const c = document.createElement('canvas'); c.width = AS; c.height = AS; const x = c.getContext('2d');
    x.drawImage(src, 0, 0, AS, GY, 0, 0, AS, GY);
    const id = x.getImageData(0, 0, AS, GY), d = id.data, m = LIV[k].lowMark || ['#555', '#777'];
    const a = new T.Color(m[0]), b = new T.Color(m[1]);
    const A = [a.r * 255, a.g * 255, a.b * 255], B = [b.r * 255, b.g * 255, b.b * 255];
    for (let i = 0; i < d.length; i += 4) {
      if (!d[i + 3]) continue;
      const l = (0.3 * d[i] + 0.59 * d[i + 1] + 0.11 * d[i + 2]) / 255, t = l > 0.45 ? 1 : 0;
      d[i] = t ? B[0] : A[0]; d[i + 1] = t ? B[1] : A[1]; d[i + 2] = t ? B[2] : A[2]; d[i + 3] *= 0.9;
    }
    x.putImageData(id, 0, 0);
    x.drawImage(src, 0, GY, AS, AS - GY, 0, GY, AS, AS - GY);
    return c;
  }
  const atlasCache = {};
  function atlas(k, low) {
    const key = k + (low ? 'L' : '');
    if (atlasCache[key]) return atlasCache[key];
    if (!atlasCache[k + 'C']) atlasCache[k + 'C'] = drawAtlas(k);
    const cv = low ? lowVis(atlasCache[k + 'C'], k) : atlasCache[k + 'C'];
    const t = new T.CanvasTexture(cv); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4; t.generateMipmaps = true;
    t.minFilter = T.LinearMipmapLinearFilter;
    atlasCache[key] = t; return t;
  }
  // redraw the atlases once the serial font has loaded
  if (document.fonts && document.fonts.load) document.fonts.load('600 110px "IBM Plex Mono"').then(() => {
    Object.keys(atlasCache).forEach(key => { if (key.endsWith('C')) { const k = key.slice(0, -1); const c = drawAtlas(k); atlasCache[key] = c; ['', 'L'].forEach(s => { const t = atlasCache[k + s]; if (t) { t.image = s ? lowVis(c, k) : c; t.needsUpdate = true; } }); } });
  }).catch(() => {});
  const rectUV = r => [r[0] / AS, 1 - (r[1] + r[3]) / AS, r[2] / AS, r[3] / AS];

  // the roundel alone as a small texture (flags in menus, procedural models)
  W.liveryRoundelCanvas = function (k, size) {
    const c = document.createElement('canvas'); c.width = c.height = size || 128; const x = c.getContext('2d');
    x.scale(c.width / 512, c.height / 512); roundel(x, k, 256, 256, 236); return c;
  };

  // ---------------- bake: frame attributes and decal anchors on the template ----------------
  // acPos / acNrm.xyz: position and normal in the aircraft's own frame (paint sticks to moving parts);
  // acNrm.w = 1 marks parts left unpainted (gear, propellers, glass, interior)
  function bake(root, meta) {
    root.updateMatrixWorld(true);
    const skip = new Set();
    [].concat(meta.gear || [], meta.props || [], meta.plumes || []).forEach(o => o && o.traverse && o.traverse(q => skip.add(q)));
    const v = new T.Vector3(), n = new T.Vector3(), nm = new T.Matrix3();
    root.traverse(o => {
      if (!o.isMesh || !o.geometry || !o.geometry.attributes.position) return;
      const mat = Array.isArray(o.material) ? o.material[0] : o.material;
      let kind = skip.has(o) ? 1 : 0;
      if (mat && (mat.transparent || /glass|canop|window|pilot|seat|interior|cockpit|helmet|light|lamp/i.test((mat.name || '') + ' ' + (o.name || '')))) kind = 1;
      if (kind) skip.add(o);
      if (o.geometry.userData.acBaked) o.geometry = o.geometry.clone();
      const g = o.geometry, Pa = g.attributes.position, Na = g.attributes.normal;
      const ap = new Float32Array(Pa.count * 3), an = new Float32Array(Pa.count * 4);
      nm.getNormalMatrix(o.matrixWorld);
      for (let i = 0; i < Pa.count; i++) {
        v.fromBufferAttribute(Pa, i).applyMatrix4(o.matrixWorld); ap[i * 3] = v.x; ap[i * 3 + 1] = v.y; ap[i * 3 + 2] = v.z;
        if (Na) { n.fromBufferAttribute(Na, i).applyMatrix3(nm).normalize(); an[i * 4] = n.x; an[i * 4 + 1] = n.y; an[i * 4 + 2] = n.z; } else an[i * 4 + 1] = 1;
        an[i * 4 + 3] = kind;
      }
      g.setAttribute('acPos', new T.BufferAttribute(ap, 3)); g.setAttribute('acNrm', new T.BufferAttribute(an, 4));
      g.userData.acBaked = true;
    });
    // anchors for the markings, found by casting rays at the airframe
    const targets = []; root.traverse(o => { if (o.isMesh && !skip.has(o) && o.visible !== false && !(o.material && o.material.transparent)) targets.push(o); });
    const rc = new T.Raycaster(), bb = new T.Box3().setFromObject(root), L = meta.length, span = meta.span;
    const cast = (o, d) => { rc.set(o, d); rc.far = 200; const h = rc.intersectObjects(targets, false)[0]; if (!h || !h.face) return null; const nn = h.face.normal.clone().applyMatrix3(new T.Matrix3().getNormalMatrix(h.object.matrixWorld)).normalize(); if (nn.dot(d) > 0) nn.negate(); return { p: h.point.clone(), n: nn }; };
    const top = bb.max.y + 5, bot = bb.min.y - 5, z0 = bb.min.z, zL = bb.max.z - bb.min.z;
    const liv = { L, span, decals: [], serial: [] };
    const add = (name, h, size, aspect, d) => { if (!h) return; const D = d || h.n; const U = new T.Vector3(0, 1, 0).addScaledVector(D, -D.y); if (U.lengthSq() < 0.05) U.set(0, 0, -1).addScaledVector(D, D.z); U.normalize(); liv.decals.push({ name, c: h.p, d: D.clone(), u: U, size, aspect }); };
    // wings: upper left, lower right
    const dw = meta.decal;
    if (dw) {
      const sz = Math.min(2.6, Math.max(0.55, dw.chord * 0.45)), dx = Math.abs(dw.x);
      const up = cast(new T.Vector3(-dx, top, dw.z), new T.Vector3(0, -1, 0)), lo = cast(new T.Vector3(dx, bot, dw.z), new T.Vector3(0, 1, 0));
      const fwd = new T.Vector3(0, 0, -1);
      if (up) liv.decals.push({ name: 'wingU', c: up.p, d: new T.Vector3(0, 1, 0), u: fwd.clone(), size: sz, aspect: 1 });
      if (lo) liv.decals.push({ name: 'wingL', c: lo.p, d: new T.Vector3(0, -1, 0), u: fwd.clone(), size: sz, aspect: 1 });
    }
    // fuselage height and side point at a station (fraction of length from the nose)
    const station = f => {
      const z = z0 + zL * f, t = cast(new T.Vector3(0, top, z), new T.Vector3(0, -1, 0)), b = cast(new T.Vector3(0, bot, z), new T.Vector3(0, 1, 0));
      if (!t || !b) return null;
      const yc = (t.p.y + b.p.y) / 2, h = t.p.y - b.p.y;
      return { z, yc, h, top: t.p.y };
    };
    const side = (s, st, dy) => st && cast(new T.Vector3(s * (span + 5), st.yc + (dy || 0) * st.h, st.z), new T.Vector3(-s, 0, 0));
    liv.side = side; liv.station = station;
    // vertical fins: outer faces seen from either side
    const fin = s => {
      const pts = [];
      // fuselage top beside the fin root (a ray down the centreline would land on the fin itself)
      const tops = [];
      [0.82, 0.88].forEach(f => [0.45, -0.45].forEach(x => { const h = cast(new T.Vector3(x, top, z0 + zL * f), new T.Vector3(0, -1, 0)); if (h) tops.push(h.p.y); }));
      tops.sort((a, b) => a - b);
      const fusTop = tops.length ? tops[Math.floor(tops.length / 2)] : (bb.min.y + bb.max.y) / 2;
      for (let zf = 0.6; zf <= 1.001; zf += 0.02) for (let yf = 0.12; yf <= 0.98; yf += 0.06) {
        const y = fusTop + (bb.max.y - fusTop) * yf, h = cast(new T.Vector3(s * (span + 5), y, z0 + zL * zf), new T.Vector3(-s, 0, 0));
        if (h && Math.abs(h.n.x) > 0.55 && Math.abs(h.p.x) < span * 0.3 && h.p.y > fusTop + 0.15) pts.push(h);
      }
      if (pts.length < 6) return null;
      const yMin = Math.min(...pts.map(q => q.p.y)), yMax = Math.max(...pts.map(q => q.p.y)), H = yMax - yMin;
      if (H < 0.6) return null;
      const band = (a, b) => { const r = pts.filter(q => q.p.y >= yMin + H * a && q.p.y <= yMin + H * b); if (!r.length) return null; const zs = r.map(q => q.p.z); return { z0: Math.min(...zs), z1: Math.max(...zs) }; };
      const at = (yf, zf, bd) => { const y = yMin + H * yf, z = bd.z0 + (bd.z1 - bd.z0) * zf; return cast(new T.Vector3(s * (span + 5), y, z), new T.Vector3(-s, 0, 0)); };
      return { H, yMin, band, at };
    };
    liv.fins = [1, -1].map(s => ({ s, f: fin(s) }));
    meta.liv = liv;
  }
  W.Livery = { bake, LIV, low: false, next: null };

  // per-nation placement of the side, fin and nose markings
  function placeMarkings(meta, k, navy) {
    const liv = meta.liv, out = [], ser = [];
    if (!liv) return { out, ser };
    liv.decals.forEach(d => out.push(Object.assign({ cell: 'roundel' }, d)));
    // fuselage sides
    const stF = { aur: 0.33, tam: 0.3, wes: 0.3, dro: 0.25 }[k] || 0.3;
    let st = liv.station(stF) || liv.station(stF + 0.06) || liv.station(stF - 0.06);
    if (st) [1, -1].forEach(s => {
      // the flattest bit of the side near mid-height (chines and intakes turn the skin up or down)
      let h = null;
      [0.05, -0.05, 0.15, -0.15, 0.25, -0.25].forEach(dy => { const q = liv.side(s, st, dy); if (q && Math.abs(q.p.x) < liv.span * 0.3 && (!h || Math.abs(q.n.x) > Math.abs(h.n.x) + 0.08)) h = q; });
      if (!h) return;
      const sz = Math.min(2.2, Math.max(0.45, st.h * 0.45, liv.L * 0.042));
      const D = new T.Vector3(s, 0, 0), U = new T.Vector3(0, 1, 0);
      out.push({ cell: 'fus', c: h.p, d: D, u: U, size: k === 'tam' ? sz * 2 : sz * 2, aspect: 0.5 });
    });
    // naval crest on the nose
    if (navy) { const sn = liv.station(0.14); if (sn) [1, -1].forEach(s => { const h = liv.side(s, sn, 0.08); if (h && Math.abs(h.p.x) < liv.span * 0.25) out.push({ cell: 'navy', c: h.p, d: new T.Vector3(s, 0, 0), u: new T.Vector3(0, 1, 0), size: Math.min(0.8, Math.max(0.3, sn.h * 0.5)), aspect: 1 }); }); }
    // fins: flash or flag, emblem, serial
    liv.fins.forEach(({ s, f }) => {
      if (!f) return;
      const D = new T.Vector3(s, 0, 0);
      const up = f.band(0.55, 0.9), mid = f.band(0.4, 0.75), lowB = f.band(0.1, 0.35);
      if (up) {
        const ch = up.z1 - up.z0;
        if (k === 'dro') {
          const h = f.at(0.72, 0.92, up); if (h) out.push({ cell: 'flash', c: h.p, d: h.n, u: null, size: ch * 0.12, aspect: (f.H * 0.4) / (ch * 0.12), depth: 0.12 });
          const e = f.at(0.62, 0.5, mid || up); if (e) out.push({ cell: 'emblem', c: e.p, d: e.n, u: null, size: Math.min(f.H * 0.42, ch * 0.42), aspect: 1 });
        } else {
          const w = Math.min(ch * (k === 'tam' ? 0.42 : 0.34), f.H * 0.45);
          const h = f.at(0.72, k === 'wes' ? 0.55 : 0.6, up); if (h) out.push({ cell: 'flash', c: h.p, d: h.n, u: null, size: w, aspect: 2 / 3 });
          if (k === 'aur') { const e = f.at(0.72, 0.25, up); if (e) out.push({ cell: 'emblem', c: e.p, d: e.n, u: null, size: Math.min(w * 0.45, ch * 0.16), aspect: 1 }); }
          if (k === 'wes') { const e = f.at(0.93, 0.6, f.band(0.8, 1.0) || up); if (e) out.push({ cell: 'emblem', c: e.p, d: e.n, u: null, size: Math.min(w * 0.4, ch * 0.16), aspect: 1 }); }
        }
      }
      if (lowB) { const h = f.at(0.24, 0.5, lowB); if (h) ser.push({ c: h.p, d: h.n, charH: Math.min(0.4, Math.max(0.12, f.H * 0.11)), maxW: (lowB.z1 - lowB.z0) * 0.8 }); }
    });
    return { out, ser };
  }

  // ---------------- the pilot's own paint: squadron badge, nose art, shark mouth, commander markings ----------------
  const CS = 1024, CRECT = { badge: [0, 0, 512, 512], crest: [512, 0, 512, 512], art: [0, 512, 1024, 256], shark: [0, 768, 512, 256], gold: [512, 768, 256, 256] };
  const crectUV = r => [r[0] / CS, 1 - (r[1] + r[3]) / CS, r[2] / CS, r[3] / CS];
  const SYMBOLS = {
    bolt(x, c) { x.fillStyle = c; x.beginPath(); [[290, 90], [170, 280], [250, 280], [200, 430], [350, 220], [265, 220], [320, 90]].forEach((p, i) => i ? x.lineTo(p[0], p[1]) : x.moveTo(p[0], p[1])); x.closePath(); x.fill(); },
    star(x, c) { star(x, 256, 262, 150, 60, 5, 0, c); },
    arrow(x, c) { x.fillStyle = c; x.beginPath(); [[256, 90], [370, 250], [295, 250], [295, 420], [217, 420], [217, 250], [142, 250]].forEach((p, i) => i ? x.lineTo(p[0], p[1]) : x.moveTo(p[0], p[1])); x.closePath(); x.fill(); },
    wings(x, c) { x.fillStyle = c; [-1, 1].forEach(sd => { for (let i = 0; i < 4; i++) { x.beginPath(); x.ellipse(256 + sd * (70 + i * 30), 250 - i * 8, 85 - i * 12, 18, sd * (0.25 + i * 0.08), 0, P * 2); x.fill(); } }); disc(x, 256, 255, 42, c); },
    comet(x, c) { x.fillStyle = c; x.beginPath(); x.moveTo(330, 170); x.quadraticCurveTo(150, 260, 120, 420); x.quadraticCurveTo(210, 300, 360, 220); x.closePath(); x.fill(); disc(x, 340, 190, 52, c); },
    swords(x, c) { x.strokeStyle = c; x.lineWidth = 26; x.lineCap = 'round'; [[150, 140, 360, 380], [360, 140, 150, 380]].forEach(l => { x.beginPath(); x.moveTo(l[0], l[1]); x.lineTo(l[2], l[3]); x.stroke(); }); x.lineWidth = 18; [[180, 330, 260, 300], [330, 330, 250, 300]].forEach(l => { x.beginPath(); x.moveTo(l[0], l[1]); x.lineTo(l[2], l[3]); x.stroke(); }); },
    peak(x, c) { x.fillStyle = c; x.beginPath(); x.moveTo(110, 380); x.lineTo(220, 170); x.lineTo(270, 250); x.lineTo(320, 200); x.lineTo(410, 380); x.closePath(); x.fill(); },
    wave(x, c) { x.strokeStyle = c; x.lineWidth = 30; x.lineCap = 'round'; for (let k = 0; k < 3; k++) { x.beginPath(); for (let i = 0; i <= 40; i++) { const px = 120 + i * 7, py = 200 + k * 70 + Math.sin(i * 0.42) * 22; i ? x.lineTo(px, py) : x.moveTo(px, py); } x.stroke(); } }
  };
  W.PAINT_SYMBOLS = Object.keys(SYMBOLS);
  W.PAINT_SHAPES = ['shield', 'disc', 'diamond', 'pennant'];
  function badge(x, b) {
    const c1 = b.c1 || '#1B2A4A', c2 = b.c2 || '#D4AF37';
    x.save(); x.beginPath();
    if (b.shape === 'disc') x.arc(256, 256, 230, 0, P * 2);
    else if (b.shape === 'diamond') { x.moveTo(256, 20); x.lineTo(490, 256); x.lineTo(256, 492); x.lineTo(22, 256); x.closePath(); }
    else if (b.shape === 'pennant') { x.moveTo(40, 40); x.lineTo(472, 40); x.lineTo(472, 330); x.lineTo(256, 490); x.lineTo(40, 330); x.closePath(); }
    else { x.moveTo(60, 40); x.lineTo(452, 40); x.lineTo(452, 250); x.quadraticCurveTo(452, 420, 256, 492); x.quadraticCurveTo(60, 420, 60, 250); x.closePath(); }
    x.fillStyle = c2; x.fill(); x.clip();
    x.translate(256, 256); x.scale(0.9, 0.9); x.translate(-256, -256);
    x.beginPath();
    if (b.shape === 'disc') x.arc(256, 256, 230, 0, P * 2);
    else if (b.shape === 'diamond') { x.moveTo(256, 20); x.lineTo(490, 256); x.lineTo(256, 492); x.lineTo(22, 256); x.closePath(); }
    else if (b.shape === 'pennant') { x.moveTo(40, 40); x.lineTo(472, 40); x.lineTo(472, 330); x.lineTo(256, 490); x.lineTo(40, 330); x.closePath(); }
    else { x.moveTo(60, 40); x.lineTo(452, 40); x.lineTo(452, 250); x.quadraticCurveTo(452, 420, 256, 492); x.quadraticCurveTo(60, 420, 60, 250); x.closePath(); }
    x.fillStyle = c1; x.fill();
    (SYMBOLS[b.symbol] || SYMBOLS.bolt)(x, c2);
    x.restore();
  }
  W.drawBadge = function (canvas, b) { const x = canvas.getContext('2d'); x.clearRect(0, 0, canvas.width, canvas.height); x.save(); x.scale(canvas.width / 512, canvas.height / 512); badge(x, b); x.restore(); };
  function customAtlas(k, paint) {
    const c = document.createElement('canvas'); c.width = c.height = CS; const x = c.getContext('2d');
    if (paint.badge && paint.showBadge !== false) { x.save(); badge(x, paint.badge); x.restore(); }
    // commander's crest: a shield in the national colours carrying the roundel, in a gold wreath
    const L = LIV[k] || {}, fl = L.flag || ['#333', '#999', '#ddd'];
    x.save(); x.translate(512, 0);
    laurel(x, 256, 270, 230, '#D4AF37');
    x.beginPath(); x.moveTo(120, 70); x.lineTo(392, 70); x.lineTo(392, 250); x.quadraticCurveTo(392, 400, 256, 460); x.quadraticCurveTo(120, 400, 120, 250); x.closePath();
    x.fillStyle = fl[0]; x.fill(); x.lineWidth = 12; x.strokeStyle = '#D4AF37'; x.stroke();
    x.save(); x.clip(); x.fillStyle = fl[1]; x.fillRect(256, 70, 140, 400); x.restore();
    roundel(x, k, 256, 240, 92);
    x.restore();
    if (paint.art) {
      x.save(); x.font = 'italic 700 150px "Barlow Semi Condensed", Georgia, serif'; x.textAlign = 'center'; x.textBaseline = 'middle';
      const w = Math.min(1, 980 / Math.max(1, x.measureText(paint.art).width)); x.translate(512, 640); x.scale(w, 1);
      x.lineWidth = 14; x.strokeStyle = '#1a1a1a'; x.strokeText(paint.art, 0, 0); x.fillStyle = paint.artColor || '#f0f0f0'; x.fillText(paint.art, 0, 0); x.restore();
    }
    // shark mouth: red mouth, white teeth, an eye above
    x.save(); x.translate(0, 768);
    x.fillStyle = '#b3141b'; x.beginPath(); x.moveTo(20, 100); x.quadraticCurveTo(250, 250, 500, 60); x.quadraticCurveTo(250, 140, 20, 100); x.fill();
    x.fillStyle = '#f4f4f4'; for (let i = 0; i < 12; i++) { const t = i / 11, px = 40 + t * 440, py = 100 + Math.sin(t * P) * 52 - t * 30; x.beginPath(); x.moveTo(px - 14, py - 8); x.lineTo(px + 14, py - 8); x.lineTo(px, py + 18); x.closePath(); x.fill(); }
    x.fillStyle = '#ffffff'; x.beginPath(); x.ellipse(420, 40, 34, 22, 0, 0, P * 2); x.fill(); disc(x, 430, 40, 14, '#111');
    x.restore();
    x.fillStyle = '#D4AF37'; x.fillRect(512, 768, 256, 256);
    const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4; return t;
  }
  W.paintFor = function () {
    const S = W.app && W.app.settings, p = S && S.paint; if (!p) return {};
    const o = { paint: p }; if (p.slot !== undefined && p.slot !== '' && p.slot !== null) o.slot = +p.slot; if (p.seed !== undefined && p.seed !== null) o.seed = p.seed / 20; return o;
  };
  function paintMarkings(meta, k, paint, out) {
    const liv = meta.liv; if (!liv || !paint) return;
    const nose = liv.station(0.18) || liv.station(0.22), tip = liv.station(0.07) || liv.station(0.1);
    const fighter = meta.length < 26;
    [1, -1].forEach(s => {
      if (nose) {
        const h = liv.side(s, nose, 0.12);
        if (h && Math.abs(h.p.x) < liv.span * 0.25) {
          const sz = Math.min(1.2, Math.max(0.35, nose.h * 0.42));
          if (paint.commander && s < 0) out.push({ cell: 'crest', custom: true, c: h.p, d: new T.Vector3(s, 0, 0), u: new T.Vector3(0, 1, 0), size: sz * 1.1, aspect: 1 });
          else if (paint.badge && paint.showBadge !== false) out.push({ cell: 'badge', custom: true, c: h.p, d: new T.Vector3(s, 0, 0), u: new T.Vector3(0, 1, 0), size: sz, aspect: 1 });
        }
        const a = paint.art && s < 0 ? liv.side(s, liv.station(0.12) || nose, -0.12) : null;
        if (a && Math.abs(a.p.x) < liv.span * 0.25) out.push({ cell: 'art', custom: true, c: a.p, d: new T.Vector3(s, 0, 0), u: new T.Vector3(0, 1, 0), size: Math.min(3.2, nose.h * 1.6), aspect: 0.25 });
      }
      if (paint.shark && tip && fighter) { const h = liv.side(s, tip, -0.18); if (h) out.push({ cell: 'shark', custom: true, c: h.p, d: new T.Vector3(s, 0, 0), u: new T.Vector3(0, 1, 0), size: Math.min(3.4, tip.h * 2.2), aspect: 0.5, flip: s < 0 }); }
    });
    // commander: a gold band across the top of each fin
    if (paint.commander) liv.fins.forEach(({ f }) => { if (!f) return; const b = f.band(0.9, 1.0); if (!b) return; const h = f.at(0.95, 0.5, b); if (h) out.push({ cell: 'gold', custom: true, c: h.p, d: h.n, u: null, size: (b.z1 - b.z0) * 1.05, aspect: (f.H * 0.08) / Math.max(0.1, (b.z1 - b.z0) * 1.05), depth: 0.12 }); });
  }

  // ---------------- shader ----------------
  const ND = 22;
  const GLSL_V = `
attribute vec3 acPos; attribute vec4 acNrm; varying vec3 vAc; varying vec4 vAcN;`;
  const GLSL_F = `
uniform sampler2D tLvAtlas; uniform sampler2D tLvCustom; uniform float uLvDT[${ND}]; uniform int uLvPat; uniform vec3 uLvCol[4]; uniform vec3 uLvUnder; uniform float uLvSeed, uLvLen, uLvHalfSpan, uLvBaseLum, uLvHardU;
uniform vec4 uLvTip; uniform vec4 uLvNoz[4]; uniform vec4 uLvEye;
uniform vec4 uLvDC[${ND}]; uniform vec4 uLvDD[${ND}]; uniform vec4 uLvDU[${ND}]; uniform vec4 uLvDR[${ND}];
uniform vec4 uLvSC[2]; uniform vec4 uLvSD[2]; uniform vec4 uLvSU[2]; uniform float uLvSer[8]; uniform float uLvSerRow; uniform vec3 uLvTxt[2]; uniform vec4 uLvHit[12];
varying vec3 vAc; varying vec4 vAcN;
float lvH(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float lvN(vec3 x) { vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(lvH(i), lvH(i + vec3(1,0,0)), f.x), mix(lvH(i + vec3(0,1,0)), lvH(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(lvH(i + vec3(0,0,1)), lvH(i + vec3(1,0,1)), f.x), mix(lvH(i + vec3(0,1,1)), lvH(i + vec3(1,1,1)), f.x), f.y), f.z); }
float lvF(vec3 p) { return 0.55 * lvN(p) + 0.28 * lvN(p * 2.03 + 11.7) + 0.17 * lvN(p * 4.01 + 3.1); }
// nearest cell of a 3D Voronoi: its random id (flat cells with straight edges = splinter)
float lvV(vec3 p) { vec3 i = floor(p), f = fract(p); float best = 9.0, id = 0.0;
  for (int z = -1; z <= 1; z++) for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
    vec3 g = vec3(float(x), float(y), float(z)), o = vec3(lvH(i + g), lvH(i + g + 19.1), lvH(i + g + 47.3));
    vec3 r = g + o - f; float d = dot(r, r); if (d < best) { best = d; id = lvH(i + g + 71.7); } }
  return id; }
vec3 lvPick(float h, vec4 w) { return h < w.x ? uLvCol[0] : h < w.x + w.y ? uLvCol[1] : h < w.x + w.y + w.z ? uLvCol[2] : uLvCol[3]; }
vec3 lvCamo(vec3 P, vec3 N) {
  vec3 q = P / uLvLen + uLvSeed; vec3 col;
  if (uLvPat == 0) { // maritime wave: soft rounded swells running fore and aft
    float n = lvF(q * vec3(7.0, 7.0, 4.2)), s = lvF(q * vec3(6.0, 6.0, 3.8) + 7.3);
    col = mix(uLvCol[0], uLvCol[1], smoothstep(0.5, 0.53, n));
    float sand = smoothstep(0.56, 0.59, s) * step(-0.2, N.y) * (1.0 - smoothstep(0.15, 0.4, P.z / uLvLen));
    col = mix(col, uLvCol[2], sand);
  } else if (uLvPat == 1) { // forest and littoral: hard-edged organic blobs, sand on the dark edges
    float n = lvF(q * vec3(5.5, 5.5, 4.2)), s2 = lvF(q * vec3(6.5, 6.5, 5.0) + 5.1);
    col = n < 0.46 ? uLvCol[0] : n < 0.57 ? uLvCol[1] : uLvCol[3];
    if (s2 > 0.64 && n > 0.4) col = uLvCol[2];
  } else if (uLvPat == 2) { // geometric splinter: flat cells, straight edges
    col = lvPick(lvV(q * 7.5), vec4(0.45, 0.3, 0.25, 0.0));
    if (lvV(q * 15.0 + 3.3) < 0.07) col = uLvCol[3];
  } else { // industrial wedges: cells stretched along the fuselage and turned off its axis
    float a = 0.42; vec3 r = vec3(q.x * cos(a) - q.z * sin(a), q.y, q.x * sin(a) + q.z * cos(a));
    col = lvPick(lvV(r * vec3(7.0, 6.0, 2.6)), vec4(0.35, 0.25, 0.25, 0.15));
  }
  // underside where the surface faces more than 30 degrees down
  float wob = uLvPat == 3 ? (lvN(q * 18.0) - 0.5) * 0.25 : 0.0;
  float u = 1.0 - smoothstep(-0.5 - uLvHardU + wob, -0.5 + uLvHardU + wob, N.y);
  col = mix(col, uLvUnder, u);
  if (uLvTip.w > 0.0 && abs(P.x) > uLvHalfSpan * 0.94) col = uLvTip.rgb;
  return col;
}
`;
  const GLSL_APPLY = `
  if (vAcN.w < 0.5) {
    vec3 P = vAc, N = normalize(vAcN.xyz);
    bool paint = true;
    for (int i = 0; i < 4; i++) { vec4 nz = uLvNoz[i]; if (nz.w > 0.0 && length(P.xy - nz.xy) < nz.w * 1.3 && P.z > nz.z - nz.w * 2.0) paint = false; }
    if (uLvEye.w > 0.0 && distance(P, uLvEye.xyz) < uLvEye.w) paint = false;
    if (paint) {
      float lum = dot(diffuseColor.rgb, vec3(0.299, 0.587, 0.114));
      float detail = mix(1.0, clamp(lum / max(uLvBaseLum, 0.03), 0.55, 1.3), 0.7);
      vec3 col = lvCamo(P, N); vec3 base = col;
      for (int i = 0; i < ${ND}; i++) {
        vec4 C = uLvDC[i]; if (C.w <= 0.0) continue;
        vec3 D = uLvDD[i].xyz, rel = P - C.xyz; if (abs(dot(rel, D)) > uLvDD[i].w || dot(N, D) < 0.15) continue;
        vec3 U = uLvDU[i].xyz, R = cross(U, D);
        float x = dot(rel, R) / C.w + 0.5, y = dot(rel, U) / (C.w * uLvDU[i].w) + 0.5;
        if (x < 0.0 || x > 1.0 || y < 0.0 || y > 1.0) continue;
        vec4 r = uLvDR[i]; vec2 duv = vec2(r.x + x * r.z, r.y + y * r.w); vec4 t = uLvDT[i] > 0.5 ? texture2D(tLvCustom, duv) : texture2D(tLvAtlas, duv);
        col = mix(col, t.rgb, t.a);
      }
      for (int k = 0; k < 2; k++) {
        vec4 C = uLvSC[k]; if (C.w <= 0.0) continue;
        vec3 D = uLvSD[k].xyz, rel = P - C.xyz; if (abs(dot(rel, D)) > uLvSD[k].w || dot(N, D) < 0.3) continue;
        vec3 U = uLvSU[k].xyz, R = cross(U, D); float n = uLvSU[k].w, cw = C.w * 0.62;
        float x = dot(rel, R) / (cw * n) + 0.5, y = dot(rel, U) / C.w + 0.5;
        if (x < 0.0 || x >= 1.0 || y < 0.0 || y > 1.0) continue;
        float ci = floor(x * n), lx = fract(x * n); float g = uLvSer[int(ci)]; if (g < 0.0) continue;
        float gx = mod(g, ${GPR}.0), gy = floor(g / ${GPR}.0) + uLvSerRow * 2.0;
        vec2 uv = vec2((gx + lx) * ${GW}.0 / ${AS}.0, 1.0 - (${GY}.0 + (gy + 1.0 - y) * ${GH}.0) / ${AS}.0);
        float ta = texture2D(tLvAtlas, uv).a; vec3 tc = dot(base, vec3(0.299, 0.587, 0.114)) > 0.16 ? uLvTxt[0] : uLvTxt[1]; col = mix(col, tc, ta);
      }
      // battle damage: soot around each hit, torn skin and holes near its centre
      for (int k = 0; k < 12; k++) {
        vec4 H = uLvHit[k]; if (H.w <= 0.0) continue;
        float d = distance(P, H.xyz) / H.w; if (d > 1.0) continue;
        float n = lvN(P * 9.0 + H.xyz), soot = smoothstep(1.0, 0.25, d + (n - 0.5) * 0.5);
        col *= mix(1.0, 0.12, soot * 0.9);
        if (d < 0.55 && lvN(P * 26.0 + H.yzx) > 0.72) col = vec3(0.015);
        if (d < 0.3 && lvN(P * 4.0) > 0.5) col = mix(col, vec3(0.32, 0.31, 0.3), 0.6); // bare metal
      }
      diffuseColor.rgb = col * detail;
    }
  }`;

  // average brightness of a material's texture (for keeping its panel detail under the new paint)
  const lumCache = new Map();
  function texLum(tex) {
    if (!tex || !tex.image) return 0.6;
    if (lumCache.has(tex.uuid)) return lumCache.get(tex.uuid);
    let l = 0.6;
    try { const c = document.createElement('canvas'); c.width = c.height = 16; const x = c.getContext('2d'); x.drawImage(tex.image, 0, 0, 16, 16); const d = x.getImageData(0, 0, 16, 16).data; let s = 0; for (let i = 0; i < d.length; i += 4) s += (0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2]) / 255; l = Math.pow(s / 256, 2.2); } catch (e) { }
    lumCache.set(tex.uuid, l); return l;
  }

  function serialFor(k, ac, navy, opts) {
    const L = LIV[k]; if (!L || !L.prefix) return '';
    const d = ac.shape === 'drone' ? 7 : (ROLE_DIGIT[ac.role] || 2);
    const slot = opts && opts.slot !== undefined ? opts.slot : Math.floor(Math.random() * 100);
    return L.prefix + (navy ? 'N' : '') + '-' + d + String(slot % 100).padStart(2, '0');
  }

  // Paint a fresh clone: per-aircraft materials sharing one set of livery uniforms
  W.Livery.apply = function (grp, m, ac, k, meta, cfg, extra) {
    if (!meta.liv) return false;
    const nk = LIV[k] ? k : 'agg', L = LIV[nk];
    const o = extra || W.Livery.next || {}; W.Livery.next = null;
    const navy = o.navy !== undefined ? o.navy : !!(ac.carrier && ac.hook);
    const low = o.low !== undefined ? o.low : W.Livery.low;
    const pal = (low && L.low) ? L.low : L.camo, under = (low && L.low) ? L.lowUnder : L.under;
    const lin = h => new T.Color(h);
    const U = {
      tLvAtlas: { value: nk === 'agg' ? null : atlas(nk, low && !!L.low) }, uLvPat: { value: L.pat }, uLvCol: { value: pal.map(lin) }, uLvUnder: { value: lin(under) },
      uLvSeed: { value: L.seed + (o.seed !== undefined ? o.seed : Math.random() * 3) }, uLvLen: { value: meta.length || 15 }, uLvHalfSpan: { value: (meta.span || 10) / 2 },
      uLvHardU: { value: nk === 'aur' ? 0.08 : 0.02 }, uLvTip: { value: new T.Vector4(0, 0, 0, 0) }, uLvEye: { value: new T.Vector4(0, 0, 0, 0) },
      uLvNoz: { value: [0, 1, 2, 3].map(() => new T.Vector4(0, 0, 0, 0)) },
      uLvDC: { value: [] }, uLvDD: { value: [] }, uLvDU: { value: [] }, uLvDR: { value: [] },
      uLvSC: { value: [new T.Vector4(0, 0, 0, 0), new T.Vector4(0, 0, 0, 0)] }, uLvSD: { value: [new T.Vector4(), new T.Vector4()] }, uLvSU: { value: [new T.Vector4(), new T.Vector4()] },
      uLvSer: { value: new Array(8).fill(-1) }, tLvCustom: { value: null }, uLvDT: { value: new Array(ND).fill(0) }, uLvHit: { value: Array.from({ length: 12 }, () => new T.Vector4(0, 0, 0, 0)) }, uLvTxt: { value: [new T.Color(low ? '#2a2f33' : '#14181c'), new T.Color(low ? '#8d959b' : '#eef1f3')] }, uLvSerRow: { value: low && L.low ? 1 : 0 }
    };
    if (L.tips && !low) { const c = lin(L.tips); U.uLvTip.value.set(c.r, c.g, c.b, 1); }
    if (meta.eye && !/(B52|C5|C17|KC|A400|VOYAGER|E3|IL76|AN124|TU95|TU160|B1|P8|E6|E7|C130)/.test(ac.id)) U.uLvEye.value.set(meta.eye.x, meta.eye.y, meta.eye.z, 0.9);
    const nz = (cfg && cfg.noz) || (meta.noz && meta.noz.map(n => n.isVector3 ? [n.x, n.y, n.z, 0.4] : n)) || [];
    nz.slice(0, 4).forEach((n, i) => { if (Array.isArray(n)) U.uLvNoz.value[i].set(n[0], n[1], n[2], n[3] || 0.4); });
    // decals
    const dec = nk === 'agg' ? { out: [], ser: [] } : placeMarkings(meta, nk, navy);
    if (o.paint && nk !== 'agg') { paintMarkings(meta, nk, o.paint, dec.out); U.tLvCustom.value = customAtlas(nk, o.paint); }
    for (let i = 0; i < ND; i++) {
      const d = dec.out[i];
      if (!d) { U.uLvDC.value.push(new T.Vector4(0, 0, 0, 0)); U.uLvDD.value.push(new T.Vector4()); U.uLvDU.value.push(new T.Vector4()); U.uLvDR.value.push(new T.Vector4()); continue; }
      const D = d.d.clone().normalize();
      let Uv = d.u ? d.u.clone() : new T.Vector3(0, 1, 0); Uv.addScaledVector(D, -Uv.dot(D)); if (Uv.lengthSq() < 1e-4) Uv.set(0, 0, -1).addScaledVector(D, -D.z); Uv.normalize();
      const r = d.custom ? crectUV(CRECT[d.cell]) : rectUV(RECT[d.cell]);
      if (d.flip) { r[0] += r[2]; r[2] = -r[2]; }
      U.uLvDT.value[i] = d.custom ? 1 : 0;
      U.uLvDC.value.push(new T.Vector4(d.c.x, d.c.y, d.c.z, d.size)); U.uLvDD.value.push(new T.Vector4(D.x, D.y, D.z, d.depth || Math.max(0.25, d.size * 0.35)));
      U.uLvDU.value.push(new T.Vector4(Uv.x, Uv.y, Uv.z, d.aspect)); U.uLvDR.value.push(new T.Vector4(r[0], r[1], r[2], r[3]));
    }
    const serial = serialFor(nk, ac, navy, o); grp.userData.serial = serial;
    if (serial) {
      serial.split('').slice(0, 8).forEach((ch, i) => { U.uLvSer.value[i] = GLYPHS.indexOf(ch); });
      dec.ser.slice(0, 2).forEach((s, i) => {
        const D = s.d.clone().normalize(), Uv = new T.Vector3(0, 1, 0).addScaledVector(D, -D.y).normalize();
        const ch = Math.min(s.charH, s.maxW / (serial.length * 0.62));
        U.uLvSC.value[i].set(s.c.x, s.c.y, s.c.z, ch); U.uLvSD.value[i].set(D.x, D.y, D.z, 0.3); U.uLvSU.value[i].set(Uv.x, Uv.y, Uv.z, serial.length);
      });
    }
    grp.userData.livery = { nation: nk, navy, low, uniforms: U };
    // materials
    const cache = new Map();
    m.traverse(ob => {
      if (!ob.isMesh || !ob.material || Array.isArray(ob.material)) return;
      const src = ob.material;
      if (src.transparent || /glass|canop/i.test(src.name || '') || !ob.geometry.attributes.acPos) return;
      let mat = cache.get(src.uuid);
      if (!mat) {
        mat = src.clone();
        mat.roughness = Math.max(src.roughness !== undefined ? src.roughness : 0.7, L.rough - 0.1); mat.metalness = Math.min(src.metalness || 0, 0.15);
        if (mat.color) mat.color.setRGB(1, 1, 1);
        const base = { value: src.map ? texLum(src.map) : 1.0 };
        const prev = src.onBeforeCompile;
        mat.onBeforeCompile = function (sh, r) {
          if (prev) prev.call(this, sh, r);
          Object.assign(sh.uniforms, U); sh.uniforms.uLvBaseLum = base;
          sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>' + GLSL_V).replace('#include <begin_vertex>', '#include <begin_vertex>\n  vAc = acPos; vAcN = acNrm;');
          sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>' + GLSL_F).replace('#include <map_fragment>', '#include <map_fragment>' + GLSL_APPLY);
        };
        const pk = src.customProgramCacheKey ? src.customProgramCacheKey.bind(src) : null;
        mat.customProgramCacheKey = () => 'livery1' + (pk ? pk() : '');
        mat.needsUpdate = true;
        cache.set(src.uuid, mat);
      }
      ob.material = mat;
    });
    return true;
  };
  W.Livery.serialFor = serialFor;
})();

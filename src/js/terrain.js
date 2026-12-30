// Terrain: baked eroded heightmaps (see build/bake/terrain.c), CPU height sampling for physics,
// and the GPU renderer: geometry clipmaps with height morphing, splat texturing
// (grass / rock / sand / snow by slope and altitude, triplanar cliffs, anti-tiling) and water.
'use strict';
(function () {
  const W = window.WOS;
  const T = THREE;
  const TD = W.TERRAIN_DATA = { ready: false };

  // ---------------- data loading ----------------
  W.loadTerrain = async function () {
    if (TD.ready) return;
    const buf = await window.wosAPI.asset('terrain.bin.gz');
    const u8 = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
    const dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength);
    const L = dv.getUint32(4, true);
    const hdr = JSON.parse(new TextDecoder().decode(u8.subarray(8, 8 + L)));
    let off = 8 + L; off += (16 - off % 16) % 16;
    const take = n => { const a = u8.slice(off, off + n); off += n; off += (16 - n % 16) % 16; return a; };
    // 'delta2': heights stored as differences along each row, info maps as separate channels with
    // row differences; both compress far better (the file is about 30% smaller)
    const D = hdr.enc === 'delta2';
    const decodeH = (bytes, n) => {
      const v = new Uint16Array(bytes.buffer, 0, n * n), f = new Float32Array(n * n);
      if (D) for (let y = 0; y < n; y++) { let acc = 0; for (let x = 0, i = y * n; x < n; x++, i++) { acc = (acc + v[i]) & 0xffff; f[i] = acc * hdr.hScale - hdr.hOffset; } }
      else for (let i = 0; i < f.length; i++) f[i] = v[i] * hdr.hScale - hdr.hOffset;
      return f;
    };
    const decodeI = (bytes, n) => {
      if (!D) return bytes;
      const out = new Uint8Array(n * n * 4), N = n * n;
      for (let c = 0; c < 4; c++) for (let y = 0; y < n; y++) { let acc = 0; const b = c * N + y * n; for (let x = 0; x < n; x++) { acc = (acc + bytes[b + x]) & 255; out[(y * n + x) * 4 + c] = acc; } }
      return out;
    };
    const C = hdr.cont, R = hdr.region;
    TD.cont = Object.assign({}, C, { h: decodeH(take(C.n * C.n * 2), C.n) }); TD.cont.info = decodeI(take(C.n * C.n * 4), C.n);
    TD.region = Object.assign({}, R, { h: decodeH(take(R.n * R.n * 2), R.n) }); TD.region.info = decodeI(take(R.n * R.n * 4), R.n);
    TD.detail = take(hdr.detail.n * hdr.detail.n * 4); TD.detailN = hdr.detail.n;
    TD.materials = take(hdr.material.n * hdr.material.n * 4 * 4); TD.matN = hdr.material.n;
    if (hdr.order.indexOf('contAO') >= 0) { TD.cont.ao = take(C.n * C.n); TD.region.ao = take(R.n * R.n); }
    if (hdr.flats) {
      FLATS = hdr.flats.map(f => ({ x: f.x, z: f.z, hx: f.hx, hz: f.hz, blend: f.blend, elev: f.elev, name: f.name }));
      const names = ['Plateau Field', 'Riverbend Field', 'Northgate Field', 'Corran Field'];
      W.AIRFIELDS = FLATS.slice(2).map((f, i) => ({ name: names[i] || 'Field ' + (i + 1), x: f.x, z: f.z, elev: f.elev, len: 3000, width: 45, south: f.z + 1500, north: f.z - 1500 }));
      // home runway and weapons range follow the baked flats (real terrain moves them)
      W.RUNWAY.elev = FLATS[0].elev; W.FIELD_ELEV = FLATS[0].elev;
      W.RANGE = { x: FLATS[1].x, z: FLATS[1].z, elev: FLATS[1].elev };
    }
    W.SEA = hdr.sea || 1;                      // +1 open sea to the east of the base, -1 to the west
    W.CARRIER_POS = hdr.carrier || { x: 32000, z: 4000 };
    W.REAL_TERRAIN = !!(hdr.flats && hdr.sea === -1);
    TD.ready = true;
    planSites();
  };

  // ---------------- CPU sampling (mirrors the vertex shader exactly) ----------------
  const smooth = (e0, e1, x) => { const t = Math.min(1, Math.max(0, (x - e0) / (e1 - e0))); return t * t * (3 - 2 * t); };
  W.smooth = smooth;
  const FIELD_ELEV = 40;
  W.FIELD_ELEV = FIELD_ELEV;
  W.RUNWAY = { x: 0, z: 0, len: 3000, width: 45, elev: FIELD_ELEV, south: 1500, north: -1500 };
  W.RANGE = { x: -7000, z: -11000, elev: 60 };
  W.COAST_X = 16500;
  let FLATS = [{ x: 300, z: 0, hx: 1600, hz: 2800, blend: 2500 }, { x: -7000, z: -11000, hx: 1200, hz: 1200, blend: 1500 }];
  W.AIRFIELDS = [];
  // Pads: ground levelled for the added airfields and cities, blended into the hills around them
  let PADS = [];
  W.PADS = PADS; W.CITY_SITES = [];
  const padW = (F, x, z) => { const dx = Math.max(0, Math.abs(x - F.x) - F.hx), dz = Math.max(0, Math.abs(z - F.z) - F.hz); return 1 - smooth(0, F.blend, Math.hypot(dx, dz)); };
  function padMix(x, z, h) { for (let i = 0; i < PADS.length; i++) { const w = padW(PADS[i], x, z); if (w > 0) h += (PADS[i].elev - h) * w; } return h; }
  W.padWeight = (x, z) => { let m = 0; for (let i = 0; i < PADS.length; i++) m = Math.max(m, padW(PADS[i], x, z)); return m; };
  // fixed pseudo-random numbers, so every run of the game lays out the same map
  const rnd = (i, k) => { let h = Math.imul(i * 374761393 + k * 668265263, 0x27d4eb2d) >>> 0; h = Math.imul(h ^ (h >>> 15), 2246822519) >>> 0; return ((h ^ (h >>> 13)) >>> 0) / 4294967296; };
  // Ten more airfields and thirty cities on the flattest open land, kept apart from each other and
  // from the airfields baked into the terrain
  function planSites() {
    const before = PADS.length; if (W._sitesPlanned) return; W._sitesPlanned = true;
    const fields = [{ x: W.RUNWAY.x, z: W.RUNWAY.z }].concat(W.AIRFIELDS.map(a => ({ x: a.x, z: a.z })));
    // roughness of a rectangle: spread of heights over a grid of samples
    const rough = (cx, cz, hx, hz, n) => { let lo = 1e9, hi = -1e9, sum = 0, k = 0; for (let i = 0; i <= n; i++) for (let j = 0; j <= n; j++) { const h = W.terrainHeight(cx - hx + 2 * hx * i / n, cz - hz + 2 * hz * j / n); if (h < 4) return null; lo = Math.min(lo, h); hi = Math.max(hi, h); sum += h; k++; } return { spread: hi - lo, mean: sum / k }; };
    const X0 = -30000, X1 = 230000, Z0 = -210000, Z1 = 210000;
    const pick = (count, hx, hz, minFar, step, maxSpread, taken, tag) => {
      const cands = [];
      for (let x = X0; x <= X1; x += step) for (let z = Z0; z <= Z1; z += step) {
        const jx = x + (rnd(x, z) - 0.5) * step * 0.6, jz = z + (rnd(z, x) - 0.5) * step * 0.6;
        const r = rough(jx, jz, hx, hz, 4); if (!r || r.spread > maxSpread || r.mean > 900) continue;
        cands.push({ x: jx, z: jz, spread: r.spread, elev: r.mean });
      }
      cands.sort((a, b) => a.spread - b.spread);
      const out = [];
      for (const c of cands) {
        if (out.length >= count) break;
        if (taken.some(t => Math.hypot(t.x - c.x, t.z - c.z) < (t.far || minFar))) continue;
        out.push(c); taken.push({ x: c.x, z: c.z, far: minFar });
      }
      return out;
    };
    const taken = fields.map(f => ({ x: f.x, z: f.z, far: 30000 }));
    taken.push({ x: W.RANGE.x, z: W.RANGE.z, far: 6000 }, { x: W.CARRIER_POS ? W.CARRIER_POS.x : 0, z: W.CARRIER_POS ? W.CARRIER_POS.z : 0, far: 8000 });
    const names = ['Ashford Field', 'Kestrel Ridge', 'Marrow Downs', 'Saltmere Field', 'Harrowgate', 'Vale Cross', 'Ironbridge Field', 'Larkspur', 'Thornbury Field', 'Eastwatch'];
    pick(10, 420, 1900, 30000, 6000, 120, taken, 'af').forEach((c, i) => {
      // the runway runs north-south along x = c.x; the apron and hangars are on its east side
      const A = { name: names[i], x: c.x, z: c.z, elev: Math.round(c.elev * 10) / 10, len: 3000, width: 45, south: c.z + 1500, north: c.z - 1500, added: true };
      W.AIRFIELDS.push(A);
      PADS.push({ x: c.x + 180, z: c.z + 150, hx: 480, hz: 2150, blend: 1600, elev: A.elev });
    });
    // cities: four layouts, scaled to a few hundred metres to a couple of kilometres across
    const kinds = 4;
    const sites = pick(30, 900, 900, 11000, 7000, 160, taken, 'city');
    sites.forEach((c, i) => {
      const kind = Math.floor(rnd(i, 77) * kinds), size = [1250, 950, 1800, 760][kind] * (0.85 + rnd(i, 78) * 0.3);
      const half = size * 0.62;
      W.CITY_SITES.push({ x: c.x, z: c.z, elev: Math.round(c.elev), kind, size, rot: Math.floor(rnd(i, 79) * 4) * Math.PI / 2 + (rnd(i, 80) - 0.5) * 0.4, half });
      PADS.push({ x: c.x, z: c.z, hx: half, hz: half, blend: 1400, elev: Math.round(c.elev) });
    });
    // levelled ground also keeps the 2 m detail noise and the trees off it
    PADS.slice(before).forEach(P => FLATS.push({ x: P.x, z: P.z, hx: P.hx, hz: P.hz, blend: Math.min(P.blend, 900), elev: P.elev }));
  }
  // GLSL version of flatMask() for the flats in the loaded data
  function flatGLSL() {
    const pd = F => 'length(max(abs(p - vec2(' + F.x.toFixed(1) + ', ' + F.z.toFixed(1) + ')) - vec2(' + F.hx.toFixed(1) + ', ' + F.hz.toFixed(1) + '), 0.0))';
    return 'float flatMask(vec2 p) {\n  float m = 1.0;\n' + FLATS.map(F => '  m *= smoothT(0.0, ' + F.blend.toFixed(1) + ', ' + pd(F) + ');\n').join('') + '  return m;\n}\n' +
      'float padMix(vec2 p, float h) {\n  float w;\n' + PADS.map(F => '  w = 1.0 - smoothT(0.0, ' + F.blend.toFixed(1) + ', ' + pd(F) + '); h = mix(h, ' + F.elev.toFixed(2) + ', w);\n').join('') + '  return h;\n}\n' +
      'float padW(vec2 p) {\n  float m = 0.0;\n' + PADS.map(F => '  m = max(m, 1.0 - smoothT(0.0, ' + F.blend.toFixed(1) + ', ' + pd(F) + '));\n').join('') + '  return m;\n}';
  }
  function bil(h, n, fx, fz) {
    fx = Math.min(Math.max(fx, 0), n - 1.001); fz = Math.min(Math.max(fz, 0), n - 1.001);
    const ix = Math.floor(fx), iz = Math.floor(fz), u = fx - ix, v = fz - iz, i = iz * n + ix;
    const a = h[i], b = h[i + 1], c = h[i + n], d = h[i + n + 1];
    return (a + (b - a) * u) * (1 - v) + (c + (d - c) * u) * v;
  }
  function detailR(fx, fz) { // bilinear of the detail tile's R channel (wraps), in [-0.5, 0.5]
    const N = TD.detailN, d = TD.detail, ix = Math.floor(fx), iz = Math.floor(fz), u = fx - ix, v = fz - iz;
    const x0 = ix & (N - 1), x1 = (ix + 1) & (N - 1), z0 = iz & (N - 1), z1 = (iz + 1) & (N - 1);
    const a = d[(z0 * N + x0) * 4], b = d[(z0 * N + x1) * 4], c = d[(z1 * N + x0) * 4], e = d[(z1 * N + x1) * 4];
    return ((a + (b - a) * u) * (1 - v) + (c + (e - c) * u) * v) / 255 - 0.5;
  }
  function detailA(fx, fz) {
    const N = TD.detailN, d = TD.detail, ix = Math.floor(fx), iz = Math.floor(fz), u = fx - ix, v = fz - iz;
    const x0 = ix & (N - 1), x1 = (ix + 1) & (N - 1), z0 = iz & (N - 1), z1 = (iz + 1) & (N - 1);
    const a = d[(z0 * N + x0) * 4 + 3], b = d[(z0 * N + x1) * 4 + 3], c = d[(z1 * N + x0) * 4 + 3], e = d[(z1 * N + x1) * 4 + 3];
    return ((a + (b - a) * u) * (1 - v) + (c + (e - c) * u) * v) / 255;
  }
  W.flatMask = function (x, z) {
    let m = 1;
    for (let i = 0; i < FLATS.length; i++) { const F = FLATS[i], dx = Math.max(0, Math.abs(x - F.x) - F.hx), dz = Math.max(0, Math.abs(z - F.z) - F.hz); m *= smooth(0, F.blend, Math.hypot(dx, dz)); }
    return m;
  };
  // base height (eroded maps) and the regional blend weight
  function baseHeight(x, z, out) {
    const C = TD.cont, R = TD.region;
    const hc = bil(C.h, C.n, (x - C.ox) / C.cell, (z - C.oz) / C.cell);
    const rx = (x - R.ox) / R.cell, rz = (z - R.oz) / R.cell;
    let w = 0, h = hc;
    if (rx > 0 && rz > 0 && rx < R.n - 1 && rz < R.n - 1) {
      w = smooth(0, 2000, Math.min(rx, rz, R.n - 1 - rx, R.n - 1 - rz) * R.cell);
      if (w > 0) h = hc + (bil(R.h, R.n, rx, rz) - hc) * w;
    }
    if (out) out.w = w;
    return h;
  }
  const tmpO = { w: 0 };
  W.terrainHeight = function (x, z) {
    if (!TD.ready) return 0;
    const hb = baseHeight(x, z, tmpO);
    const fm = W.flatMask(x, z);
    const a1 = (3 + 7 * smooth(40, 1200, hb)) * fm;
    const a2 = 60 * (1 - tmpO.w) * smooth(0, 300, hb);
    let h = hb + a1 * detailR(x * 0.5, z * 0.5);
    if (a2 > 0) h += a2 * detailR((0.8 * x + 0.6 * z) / 23, (-0.6 * x + 0.8 * z) / 23);
    return PADS.length ? padMix(x, z, h) : h;
  };
  W.forestAt = (x, z) => TD.ready ? detailA(x / 9, z / 9) + (detailA((0.8 * x + 0.6 * z) / 111, (-0.6 * x + 0.8 * z) / 111) - 0.5) * 0.5 : 0;
  W.terrainSlope = function (x, z) { const e = 6, h = W.terrainHeight(x, z); return (Math.abs(W.terrainHeight(x + e, z) - h) + Math.abs(W.terrainHeight(x, z + e) - h)) / e; };

  // ---------------- GPU textures ----------------
  let tex = null;
  function textures() {
    if (tex) return tex;
    const mkH = (g) => { const t = new T.DataTexture(g.h, g.n, g.n, T.RedFormat, T.FloatType); t.minFilter = t.magFilter = T.NearestFilter; t.needsUpdate = true; return t; };
    const mkI = (g) => { const t = new T.DataTexture(g.info, g.n, g.n, T.RGBAFormat, T.UnsignedByteType); t.minFilter = T.LinearMipmapLinearFilter; t.magFilter = T.LinearFilter; t.generateMipmaps = true; t.needsUpdate = true; return t; };
    const det = new T.DataTexture(TD.detail, TD.detailN, TD.detailN, T.RGBAFormat, T.UnsignedByteType);
    det.wrapS = det.wrapT = T.RepeatWrapping; det.minFilter = T.LinearMipmapLinearFilter; det.magFilter = T.LinearFilter; det.generateMipmaps = true; det.needsUpdate = true;
    const mats = [];
    const MS = TD.matN, sz = MS * MS * 4;
    for (let k = 0; k < 4; k++) {
      const t = new T.DataTexture(TD.materials.subarray(k * sz, (k + 1) * sz), MS, MS, T.RGBAFormat, T.UnsignedByteType);
      t.colorSpace = T.SRGBColorSpace; t.wrapS = t.wrapT = T.RepeatWrapping; t.minFilter = T.LinearMipmapLinearFilter; t.magFilter = T.LinearFilter; t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true;
      mats.push(t);
    }
    const mkA = (g) => { const d = g.ao || new Uint8Array(g.n * g.n).fill(255); const t = new T.DataTexture(d, g.n, g.n, T.RedFormat, T.UnsignedByteType); t.minFilter = T.LinearMipmapLinearFilter; t.magFilter = T.LinearFilter; t.generateMipmaps = true; t.needsUpdate = true; return t; };
    tex = { regH: mkH(TD.region), contH: mkH(TD.cont), regI: mkI(TD.region), contI: mkI(TD.cont), regA: mkA(TD.region), contA: mkA(TD.cont), det, mats };
    return tex;
  }

  // ---------------- shaders ----------------
  const HEIGHT_GLSL = `
uniform sampler2D tRegH; uniform sampler2D tContH; uniform sampler2D tDetail;
uniform vec4 uRegion; uniform vec4 uCont; // ox, oz, cell, n
float bilFetch(sampler2D t, vec2 f, float n) {
  f = clamp(f, vec2(0.0), vec2(n - 1.001));
  ivec2 i = ivec2(floor(f)); vec2 u = f - vec2(i);
  float a = texelFetch(t, i, 0).r, b = texelFetch(t, i + ivec2(1, 0), 0).r, c = texelFetch(t, i + ivec2(0, 1), 0).r, d = texelFetch(t, i + ivec2(1, 1), 0).r;
  return (a + (b - a) * u.x) * (1.0 - u.y) + (c + (d - c) * u.x) * u.y;
}
float detFetch(vec2 f) {
  ivec2 i = ivec2(floor(f)); vec2 u = f - vec2(i);
  ivec2 i0 = i & 511, i1 = (i + 1) & 511;
  float a = texelFetch(tDetail, ivec2(i0.x, i0.y), 0).r * 255.0, b = texelFetch(tDetail, ivec2(i1.x, i0.y), 0).r * 255.0;
  float c = texelFetch(tDetail, ivec2(i0.x, i1.y), 0).r * 255.0, d = texelFetch(tDetail, ivec2(i1.x, i1.y), 0).r * 255.0;
  return ((a + (b - a) * u.x) * (1.0 - u.y) + (c + (d - c) * u.x) * u.y) / 255.0 - 0.5;
}
float smoothT(float e0, float e1, float x) { float t = clamp((x - e0) / (e1 - e0), 0.0, 1.0); return t * t * (3.0 - 2.0 * t); }
/*FLATMASK*/
float regionW(vec2 p) {
  vec2 r = (p - uRegion.xy) / uRegion.z;
  if (r.x <= 0.0 || r.y <= 0.0 || r.x >= uRegion.w - 1.0 || r.y >= uRegion.w - 1.0) return 0.0;
  return smoothT(0.0, 2000.0, min(min(r.x, r.y), min(uRegion.w - 1.0 - r.x, uRegion.w - 1.0 - r.y)) * uRegion.z);
}
float baseH(vec2 p, out float w) {
  float hc = bilFetch(tContH, (p - uCont.xy) / uCont.z, uCont.w);
  w = regionW(p);
  if (w > 0.0) return hc + (bilFetch(tRegH, (p - uRegion.xy) / uRegion.z, uRegion.w) - hc) * w;
  return hc;
}
// full height; dw fades the 2 m detail far from the camera (identical for every level at a given point)
float terrainH(vec2 p, float dw) {
  float w; float hb = baseH(p, w);
  float a1 = (3.0 + 7.0 * smoothT(40.0, 1200.0, hb)) * flatMask(p) * dw;
  float a2 = 60.0 * (1.0 - w) * smoothT(0.0, 300.0, hb);
  float h = hb;
  if (a1 > 0.0) h += a1 * detFetch(p * 0.5);
  if (a2 > 0.0) h += a2 * detFetch(vec2(0.8 * p.x + 0.6 * p.y, -0.6 * p.x + 0.8 * p.y) / 23.0);
  return padMix(p, h);
}
`;
  const VERT = `
#include <common>
#include <logdepthbuf_pars_vertex>
${W.ATM.GLSL}
${HEIGHT_GLSL}
uniform vec2 uCenter; uniform float uSpacing; uniform float uM; uniform float uLast;
varying vec3 vW; varying vec3 vT; varying vec3 vS; varying float vH;
float dwAt(vec2 p) { return 1.0 - smoothT(5000.0, 9000.0, length(p - cameraPosition.xz)); }
void main() {
  vec2 p = uCenter + position.xz * uSpacing;
  float halfE = uM * 0.5 * uSpacing;
  vec2 dc = abs(p - cameraPosition.xz);
  float alpha = uLast > 0.5 ? 0.0 : clamp((max(dc.x, dc.y) - halfE * 0.6) / (halfE * 0.25), 0.0, 1.0);
  float h = terrainH(p, dwAt(p));
  if (alpha > 0.0) {
    vec2 idx = floor(p / uSpacing + 0.5); vec2 odd = mod(idx, 2.0);
    vec2 o = vec2(odd.x, odd.y) * uSpacing;
    float hc = h;
    if (odd.x > 0.5 || odd.y > 0.5) { vec2 pa = p - o, pb = p + o; hc = 0.5 * (terrainH(pa, dwAt(pa)) + terrainH(pb, dwAt(pb))); }
    h = mix(h, hc, alpha);
  }
  vH = h;
  float y = max(h, 0.0);
  vW = vec3(p.x, y, p.y);
  atmAP(cameraPosition, vW, vT, vS);
  vec2 dd = p - cameraPosition.xz;
  vec3 rp = vec3(p.x, y - dot(dd, dd) * uCurv, p.y);
  gl_Position = projectionMatrix * viewMatrix * vec4(rp, 1.0);
  #include <logdepthbuf_vertex>
}`;
  const FRAG = `
#include <common>
#include <logdepthbuf_pars_fragment>
${W.ATM.GLSL}
uniform sampler2D tRegI; uniform sampler2D tContI; uniform sampler2D tDetail; uniform sampler2D tRegA; uniform sampler2D tContA; uniform sampler2D tRegS; uniform sampler2D tContS;
uniform sampler2D tGrass; uniform sampler2D tRock; uniform sampler2D tSand; uniform sampler2D tSnow;
uniform vec4 uRegion; uniform vec4 uCont; uniform vec4 uInner;
uniform vec3 uSkyIrr; uniform vec3 uGroundIrr; uniform vec3 uHorizon; uniform vec3 uZenith; uniform float uTime;
uniform vec4 uWind; uniform vec4 uShip; uniform vec4 uShip2;
uniform sampler2D tRefl; uniform mat4 uReflVP; uniform float uReflOn; uniform float uReflPass; uniform float uWet; uniform float uWinter; uniform float uAutumn;
varying vec3 vW; varying vec3 vT; varying vec3 vS; varying float vH;
float smoothT(float e0, float e1, float x) { float t = clamp((x - e0) / (e1 - e0), 0.0, 1.0); return t * t * (3.0 - 2.0 * t); }
float hash12(vec2 p) { vec3 p3 = fract(vec3(p.xyx) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
// texture lookup without visible repetition: two offset copies picked by a low-frequency noise
vec4 texNT(sampler2D t, vec2 uv, float k) {
  vec2 dx = dFdx(uv), dy = dFdy(uv);
  float i = floor(k), f = fract(k);
  vec2 oa = sin(vec2(3.0, 7.0) * i) * 131.7, ob = sin(vec2(3.0, 7.0) * (i + 1.0)) * 131.7;
  vec4 ca = textureGrad(t, uv + oa, dx, dy), cb = textureGrad(t, uv + ob, dx, dy);
  return mix(ca, cb, smoothstep(0.2, 0.8, f - 0.1 * dot(ca - cb, vec4(1.0))));
}
vec3 decN(vec4 i) { vec2 n = i.xy * 2.0 - 1.0; return vec3(n.x, sqrt(max(0.0, 1.0 - dot(n, n))), n.y); }
/*FLATMASK*/
void main() {
  #include <logdepthbuf_fragment>
  vec2 p = vW.xz;
  if (p.x > uInner.x && p.y > uInner.y && p.x < uInner.z && p.y < uInner.w) discard;
  if (uReflPass > 0.5 && vH < 0.5) discard;
  float dist = length(vW - cameraPosition);
  // ---- baked info: normal, sediment, flow
  vec2 rr = (p - uRegion.xy) / uRegion.z;
  float w = 0.0;
  if (rr.x > 0.0 && rr.y > 0.0 && rr.x < uRegion.w - 1.0 && rr.y < uRegion.w - 1.0) w = smoothT(0.0, 2000.0, min(min(rr.x, rr.y), min(uRegion.w - 1.0 - rr.x, uRegion.w - 1.0 - rr.y)) * uRegion.z);
  vec2 cuv = ((p - uCont.xy) / uCont.z + 0.5) / uCont.w, ruv = (rr + 0.5) / uRegion.w;
  vec4 ic = texture2D(tContI, cuv);
  vec4 info = ic; float ao = texture2D(tContA, cuv).r, shd = texture2D(tContS, cuv).r;
  if (w > 0.0) { info = mix(ic, texture2D(tRegI, ruv), w); ao = mix(ao, texture2D(tRegA, ruv).r, w); shd = mix(shd, texture2D(tRegS, ruv).r, w); }
  vec3 nb = decN(info);
  { float pw = padW(p); nb = normalize(mix(nb, vec3(0.0, 1.0, 0.0), pw)); ao = mix(ao, 1.0, pw); shd = mix(shd, 1.0, pw); }
  vec2 g = -nb.xz / max(nb.y, 0.05);
  // detail slopes (same amplitudes as the height function)
  float hb = vH;
  float a1 = (3.0 + 7.0 * smoothT(40.0, 1200.0, hb));
  float fm = flatMask(p);
  vec4 dt1 = texture2D(tDetail, p * 0.5 / 512.0);
  g += (dt1.yz * 2.0 - 1.0) / 8.0 * a1 * fm * 0.5 * (1.0 - smoothT(4000.0, 9000.0, dist));
  float a2 = 60.0 * (1.0 - w) * smoothT(0.0, 300.0, hb);
  if (a2 > 0.0) { vec4 dt2 = texture2D(tDetail, vec2(0.8 * p.x + 0.6 * p.y, -0.6 * p.x + 0.8 * p.y) / 23.0 / 512.0); vec2 gr = (dt2.yz * 2.0 - 1.0) / 8.0; g += a2 * vec2(gr.x * 0.8 - gr.y * 0.6, gr.x * 0.6 + gr.y * 0.8) / 23.0; }
  vec3 n = normalize(vec3(g.x, 1.0, g.y));
  float slope = 1.0 - n.y; // 0 flat .. ~0.3 at 45 deg
  float sed = info.z, flow = info.w;
  vec3 V = normalize(cameraPosition - vW);
  vec3 L = uSunDir;
  vec3 sunL = uSunE * atmSunT(max(vW.y, 0.0), L.y);
  vec3 col;
  float var = dt1.a;
  float macro = texture2D(tDetail, p / 9.0 / 512.0).a + (texture2D(tDetail, vec2(0.8 * p.x + 0.6 * p.y, -0.6 * p.x + 0.8 * p.y) / 111.0 / 512.0).a - 0.5) * 0.5; // forest / variation noise (also used for tree placement)
  if (vH < 0.0) {
    // ---- sea: a few long wind waves plus two scrolling ripple layers, Fresnel sky reflection, a sun
    // glint that widens with distance, light scattered through wave crests, whitecaps from the wind,
    // and the wake of a ship
    float depth = -vH;
    float fadeW = 1.0 - smoothT(3000.0, 40000.0, dist);
    // Gerstner waves: sharp crests and wide troughs; the Jacobian of the horizontal displacement
    // drops towards zero where a crest folds over, which is where foam breaks
    vec2 wg = vec2(0.0); float crest = 0.0; float jxx = 1.0, jzz = 1.0, jxz = 0.0;
    for (int i = 0; i < 6; i++) {
      float fi = float(i);
      vec2 dir = vec2(cos(uWind.z + (fi - 2.5) * 0.42), sin(uWind.z + (fi - 2.5) * 0.42));
      float lambda = 110.0 / (1.0 + fi * 0.75), k = 6.2831853 / lambda, amp = (0.12 + uWind.w * 0.45) / (1.0 + fi * 0.75);
      float Q = 0.75 / (k * amp * 6.0);
      float ph = dot(p, dir) * k - uTime * sqrt(9.81 * k) + fi * 1.7;
      float c = cos(ph), sn = sin(ph), wa = k * amp;
      wg += dir * (wa * c); crest += sn * amp;
      jxx -= Q * wa * dir.x * dir.x * sn; jzz -= Q * wa * dir.y * dir.y * sn; jxz -= Q * wa * dir.x * dir.y * sn;
    }
    float jac = jxx * jzz - jxz * jxz;
    wg *= fadeW;
    vec2 wuv = p * 0.03 + vec2(uTime * 0.02, uTime * 0.013);
    wg += 0.5 * ((texture2D(tDetail, wuv / 4.0).yz * 2.0 - 1.0) + 0.6 * (texture2D(tDetail, p * 0.11 / 4.0 - vec2(uTime * 0.03, -uTime * 0.021)).yz * 2.0 - 1.0)) * 0.09 * (1.0 - smoothT(1500.0, 20000.0, dist));
    vec3 wn = normalize(vec3(-wg.x, 1.0, -wg.y));
    // light absorbed on the way down to the seabed and back: red goes first, then green
    vec3 deep = vec3(0.004, 0.016, 0.03);
    vec3 absorb = vec3(0.42, 0.075, 0.05);
    float path = depth * (1.0 + 1.0 / max(V.y, 0.12));
    vec3 trW = exp(-absorb * path);
    vec3 sandC = vec3(0.62, 0.55, 0.4);
    // caustics: sunlight focused by the waves into a moving web on the sea floor
    float caus = 0.0;
    if (depth < 18.0 && dist < 4000.0) {
      vec2 cq = p * 0.16;
      float c1 = texture2D(tDetail, cq / 4.0 + vec2(uTime * 0.021, uTime * 0.013)).a, c2 = texture2D(tDetail, cq / 3.3 - vec2(uTime * 0.017, -uTime * 0.019)).a;
      caus = pow(max(1.0 - abs(c1 - c2) * 4.0, 0.0), 5.0) * 2.2 * exp(-depth * 0.12) * (1.0 - smoothT(1500.0, 4000.0, dist));
    }
    vec3 base = sandC * trW * (0.16 + caus * 0.12) + mix(vec3(0.012, 0.05, 0.05), deep, smoothT(2.0, 30.0, depth)) * (1.0 - trW);
    vec3 R = reflect(-V, wn); R.y = abs(R.y);
    vec3 skyc = mix(uHorizon, uZenith, pow(clamp(R.y, 0.0, 1.0), 0.45));
    // planar reflection of the land, ships and aircraft above the water, rippled by the waves
    if (uReflOn > 0.5 && dist < 25000.0) {
      vec4 rc = uReflVP * vec4(vW.x, 0.0, vW.z, 1.0);
      vec2 ruv = rc.xy / rc.w * 0.5 + 0.5 + wn.xz * 0.035 * (1.0 - smoothT(500.0, 8000.0, dist));
      if (rc.w > 0.0 && ruv.x > 0.0 && ruv.y > 0.0 && ruv.x < 1.0 && ruv.y < 1.0) {
        vec4 rf = texture2D(tRefl, ruv);
        skyc = mix(skyc, rf.rgb, rf.a * (1.0 - smoothT(12000.0, 25000.0, dist)));
      }
    }
    float fr = 0.02 + 0.98 * pow(1.0 - max(dot(wn, V), 0.0), 5.0);
    float rough = mix(900.0, 90.0, smoothT(500.0, 25000.0, dist));
    float rl = max(dot(R, L), 0.0);
    float spec = pow(rl, rough) * rough * 0.12 + pow(rl, 40.0) * 0.35;
    float sss = pow(max(dot(V, -L), 0.0), 3.0) * max(crest, 0.0) * 2.0 * fadeW;
    col = base * (sunL * max(L.y, 0.0) * 0.3 + uSkyIrr) / 3.14159 * (1.0 - fr) + skyc * fr + sunL * spec * 0.02 + vec3(0.02, 0.09, 0.08) * sunL * sss * 0.05;
    vec3 white = (sunL * max(L.y, 0.0) + uSkyIrr) / 3.14159 * 0.85;
    // shore break
    float foam = smoothT(2.5, 0.0, depth) * (0.5 + 0.5 * sin(dot(p, vec2(0.05, 0.03)) + uTime * 1.3)) * (1.0 - smoothT(1500.0, 6000.0, dist));
    // whitecaps on windy days
    float capN = texture2D(tDetail, p / 37.0 / 512.0 + uTime * 0.002).a;
    foam = max(foam, smoothT(0.25, 0.45, crest) * smoothT(0.62, 0.8, capN) * uWind.w * 0.8 * fadeW);
    // Jacobian foam on folding crests, streaked by small-scale noise
    foam = max(foam, smoothT(0.42, 0.12, jac) * smoothT(0.45, 0.8, capN) * fadeW * uWind.w * uWind.w * 0.9);
    // ship wake: turbulent centre trail, Kelvin wave arms and a bow wave
    if (uShip2.w > 0.5) {
      vec2 rel = p - uShip.xy; vec2 sd = uShip.zw;
      float along = -dot(rel, sd), lat = abs(rel.x * sd.y - rel.y * sd.x);
      float hl = uShip2.y * 0.5, bm = uShip2.z;
      float a = along - hl;
      float tn = texture2D(tDetail, (p + sd * uTime * uShip2.x) / 9.0 / 512.0).a * 0.4 + texture2D(tDetail, p / 1.3 / 512.0 + uTime * 0.003).a * 0.6;
      if (a > 0.0 && a < 4000.0) {
        // churned, aerated water (pale turquoise) with white foam patches near the stern
        float wdt2 = bm * 0.3 + a * 0.02;
        float body = exp(-pow(lat / wdt2, 2.0)) * exp(-a / 1400.0);
        vec3 turq = vec3(0.06, 0.16, 0.16) * (sunL * max(L.y, 0.0) + uSkyIrr) / 3.14159;
        col = mix(col, turq, body * 0.55);
        foam = max(foam, body * smoothT(0.5, 0.82, tn) * (0.15 + 0.5 * exp(-a / 300.0)));
      }
      float fromBow = along + hl;
      if (fromBow > 0.0 && fromBow < 3000.0) {
        float arm = abs(lat - 0.354 * fromBow), aw = 3.0 + fromBow * 0.012;
        float kel = exp(-pow(arm / aw, 2.0)) * exp(-fromBow / 600.0) * (0.75 + 0.25 * sin(fromBow * 0.11 - uTime * 1.5)) * smoothT(0.45, 0.78, tn);
        foam = max(foam, kel * 0.28);
      }
      if (fromBow > -12.0 && fromBow < 40.0 && lat < bm * 0.5 + 14.0) foam = max(foam, smoothT(bm * 0.5 + 14.0, bm * 0.5, lat) * smoothT(40.0, 0.0, fromBow) * (0.6 + 0.4 * tn));
    }
    col = mix(col, white, clamp(foam, 0.0, 1.0) * 0.85);
  } else {
    // ---- land: splat weights from altitude, slope, sediment and water flow
    float h = vH;
    // winter: snow down to the valley floors, thinning on the low ground and blown off steep rock
    // summer: snow only on the high peaks; winter: an even cover down to the shore, thinner where the
    // wind scours exposed ground, blown off steep rock
    float snowLine = 2350.0 + 220.0 * (macro - 0.5) + 200.0 * (n.z * 0.5 + n.x * 0.2);
    float wSnowS = smoothT(snowLine - 100.0, snowLine + 150.0, h) * (1.0 - smoothT(0.22, 0.34, slope));
    float scour = texture2D(tDetail, p / 2600.0 + 0.71).a;
    float wSnowW = smoothT(2.0, 9.0, h) * (1.0 - smoothT(0.32, 0.5, slope)) * (0.86 + 0.14 * smoothT(0.35, 0.65, scour));
    float wSnow = mix(wSnowS, wSnowW, uWinter);
    float wRock = smoothT(0.10 - 0.05 * smoothT(900.0, 1800.0, h), 0.2, slope) + smoothT(1700.0, 2300.0, h) * (1.0 - wSnow) * (0.6 + 0.4 * var) + smoothT(0.62, 0.7, var) * smoothT(800.0, 1400.0, h) * 0.8;
    float wSand = (1.0 - smoothT(1.5, 5.0, h)) + smoothT(0.8, 0.92, flow) * (1.0 - smoothT(0.03, 0.08, slope)) * 0.5;
    float soil = smoothT(0.55, 0.9, sed) * (1.0 - smoothT(0.08, 0.16, slope)) * (0.4 + 0.6 * var) * fm;
    wSand *= 1.0 - smoothT(900.0, 1400.0, h);
    float wGrass = 1.0;
    // texture coordinates; height-based blending using each material's alpha (height)
    float k = texture2D(tDetail, p * 0.0009).a * 8.0;
    vec4 cG = vec4(0.0), cR = vec4(0.0), cS = vec4(0.0), cN = vec4(0.0);
    cG = texNT(tGrass, p / 11.0, k);
    if (wSand > 0.01) cS = texNT(tSand, p / 9.0, k + 3.0);
    if (wSnow > 0.01) cN = texNT(tSnow, p / 17.0, k + 5.0);
    if (wRock > 0.01) {
      // triplanar on cliffs
      vec3 bw = pow(abs(n), vec3(4.0)); bw /= dot(bw, vec3(1.0));
      vec3 q = vW / 19.0;
      vec4 rx = texture2D(tRock, q.zy), ry = texNT(tRock, q.xz, k + 1.0), rz = texture2D(tRock, q.xy);
      cR = rx * bw.x + ry * bw.y + rz * bw.z;
    }
    // grass variations: farmland patchwork on lowland flats, darker forest, dry grass higher up
    vec3 grass = cG.rgb * 0.58; grass = mix(vec3(dot(grass, vec3(0.3, 0.55, 0.15))), grass, 0.55);
    // meadow colour drifts between lush, olive and dry grass over several scales (no straight edges)
    float g1 = texture2D(tDetail, p / 21000.0 + 0.11).a, g2 = texture2D(tDetail, vec2(0.6 * p.x - 0.8 * p.y, 0.8 * p.x + 0.6 * p.y) / 6500.0 + 0.53).a;
    vec3 gt = mix(vec3(0.92, 1.0, 0.78), vec3(1.05, 0.98, 0.72), smoothT(0.3, 0.7, g1));
    gt = mix(gt, vec3(1.32, 1.08, 0.7), smoothT(0.5, 0.78, g2) * 0.75);
    gt = mix(gt, vec3(0.78, 0.9, 0.72), smoothT(0.62, 0.85, var) * 0.5);
    grass *= gt;
    // small irregular fields on gentle valley floors only, with soft, warped edges and muted colours
    vec2 wq = p + (vec2(texture2D(tDetail, p / 1400.0).a, texture2D(tDetail, p / 1400.0 + 0.37).a) - 0.5) * 520.0;
    vec2 cell = floor(wq / vec2(260.0, 190.0)); vec2 cf = fract(wq / vec2(260.0, 190.0));
    float ch = hash12(cell);
    float edge = smoothT(0.0, 0.06, min(min(cf.x, 1.0 - cf.x), min(cf.y, 1.0 - cf.y)));
    float farm = (1.0 - smoothT(0.02, 0.05, slope)) * (1.0 - smoothT(120.0, 300.0, h)) * step(0.45, ch) * (1.0 - smoothT(0.5, 0.6, macro)) * edge * smoothT(0.4, 0.6, texture2D(tDetail, p / 5000.0).a);
    vec3 fieldTint = ch < 0.65 ? vec3(1.08, 0.98, 0.78) : ch < 0.8 ? vec3(1.02, 0.9, 0.78) : vec3(0.92, 1.04, 0.9);
    grass = mix(grass, grass * fieldTint, farm * (1.0 - smoothT(3000.0, 15000.0, dist)) * 0.8);
    float forest = smoothT(0.56, 0.68, macro) * (1.0 - smoothT(1500.0, 1800.0, h)) * (1.0 - farm);
    grass = mix(grass, grass * vec3(0.55, 0.66, 0.56), forest * 0.8);
    // dark fir forest shows through the snow; dormant winter grass
    wSnow *= 1.0 - 0.55 * forest * (0.55 + 0.45 * smoothT(0.35, 0.65, var)) * uWinter * (1.0 - smoothT(1100.0, 1500.0, h));
    grass = mix(grass, vec3(dot(grass, vec3(0.33))) * mix(vec3(1.05, 1.0, 0.88), vec3(0.62, 0.74, 0.66), forest), 0.55 * uWinter);
    grass = mix(grass, vec3(0.05, 0.068, 0.058), forest * uWinter * 0.75);
    // autumn: meadows go gold and brown, broadleaf woods rust, fir stays dark
    grass = mix(grass, vec3(dot(grass, vec3(0.33))) * mix(vec3(1.3, 1.02, 0.6), vec3(1.15, 0.72, 0.42), forest * smoothT(0.4, 0.7, var)), 0.6 * uAutumn);
    grass = mix(grass, vec3(dot(grass, vec3(0.33))) * vec3(1.25, 1.05, 0.72), smoothT(500.0, 1500.0, h) * (0.55 + 0.35 * var));
    grass *= mix(1.0, 0.75, smoothT(0.55, 0.85, flow)); // wetter along drainage lines
    grass = mix(grass, vec3(0.2, 0.16, 0.11) * (0.8 + 0.4 * cG.a), soil * 0.7); // bare soil and gravel on sediment fans
    // combine
    float hG = cG.a * wGrass, hR = cR.a + wRock * 2.0 - 1.0, hS = cS.a + wSand * 2.0 - 1.0, hN = cN.a + wSnow * 2.2 - 1.0;
    hG = hG + 1.0 - max(max(wRock, wSand), wSnow) * 1.6 - 0.3;
    float mx = max(max(hG, hR), max(hS, hN)) - 0.25;
    vec4 bwt = max(vec4(hG, hR, hS, hN) - mx, 0.0); bwt.y *= step(0.01, wRock); bwt.z *= step(0.01, wSand); bwt.w *= step(0.01, wSnow);
    bwt /= max(dot(bwt, vec4(1.0)), 1e-4);
    vec3 alb = grass * bwt.x + cR.rgb * vec3(0.55, 0.5, 0.44) * bwt.y + cS.rgb * vec3(0.62, 0.58, 0.52) * bwt.z + cN.rgb * mix(vec3(1.0), vec3(0.8, 0.84, 0.9), uWinter) * bwt.w;
    // macro brightness variation to break uniformity at distance
    alb *= 0.85 + 0.3 * var;
    // rivers along strong drainage on flat ground
    float river = smoothT(0.80, 0.86, flow) * (1.0 - smoothT(0.01, 0.04, slope)) * (1.0 - smoothT(900.0, 1300.0, h));
    float NL = max(dot(n, L), 0.0);
    float aoK = ao * ao;
    vec3 amb = mix(uGroundIrr, uSkyIrr, 0.5 + 0.5 * n.y) * aoK * 0.85;
    col = alb / 3.14159 * (sunL * NL * shd * mix(0.75, 1.0, ao) + amb);
    float specS = pow(max(dot(reflect(-V, n), L), 0.0), 40.0) * bwt.w * 0.3; // snow glint
    col += sunL * specS * 0.05;
    if (uWet > 0.0) {
      col *= 1.0 - 0.38 * uWet * (1.0 - bwt.w);
      float flat0 = 1.0 - smoothT(0.01, 0.05, slope);
      float puddle = smoothT(0.55, 0.7, texture2D(tDetail, p / 31.0 / 512.0).a + flow * 0.25) * flat0 * uWet * (1.0 - smoothT(2000.0, 6000.0, dist));
      float frW = 0.02 + 0.98 * pow(1.0 - max(V.y, 0.0), 5.0);
      vec3 skyW = mix(uHorizon, uZenith, 0.25);
      col = mix(col, col * 0.4 + skyW * frW, max(puddle, uWet * 0.25 * frW * flat0));
    }
    if (river > 0.0) {
      vec3 R = reflect(-V, vec3(0.0, 1.0, 0.0));
      float fr = 0.02 + 0.98 * pow(1.0 - max(V.y, 0.0), 5.0);
      vec3 wc = vec3(0.01, 0.03, 0.035) * (sunL * L.y + uSkyIrr) / 3.14159 * (1.0 - fr) + mix(uHorizon, uZenith, 0.3) * fr;
      col = mix(col, wc, river * 0.85);
    }
  }
  col = col * vT + vS;
  gl_FragColor = vec4(col, 1.0);
}`;

  const SHADOW_F = `
${W.ATM.GLSL}
${HEIGHT_GLSL}
uniform vec4 uGrid;
void main() {
  vec2 p = uGrid.xy + (gl_FragCoord.xy - 0.5) * uGrid.z;
  float w; float h = max(baseH(p, w), 0.0) + 2.0;
  vec3 L = uSunDir;
  float lh = length(L.xz);
  float vis = smoothstep(-0.03, 0.03, L.y);
  if (lh > 1e-3 && vis > 0.0) {
    vec2 dir = L.xz / lh; float tanE = L.y / lh;
    float t = uGrid.z * 1.2;
    for (int i = 0; i < 28; i++) {
      vec2 q = p + dir * t; float wq; float hq = max(baseH(q, wq), 0.0);
      float clear = h + t * tanE - hq;
      vis = min(vis, smoothstep(-t * 0.02, t * 0.02, clear));
      if (vis < 0.01 || h + t * tanE > 5200.0) break;
      t *= 1.22;
    }
  }
  gl_FragColor = vec4(vis, vis, vis, 1.0);
}`;

  // ---------------- clipmap renderer ----------------
  class TerrainClipmap {
    constructor(scene, quality) {
      const tx = textures();
      const Q = { low: { M: 64, s0: 8 }, medium: { M: 96, s0: 5 }, high: { M: 128, s0: 4 } }[quality] || { M: 96, s0: 5 };
      this.M = Q.M; this.s0 = Q.s0;
      let n = 1; while (Q.M / 2 * Q.s0 * Math.pow(2, n - 1) < 520000) n++;
      this.nLevels = n;
      const M = this.M, verts = [], idx = [];
      for (let j = 0; j <= M; j++) for (let i = 0; i <= M; i++) verts.push(i - M / 2, 0, j - M / 2);
      for (let j = 0; j < M; j++) for (let i = 0; i < M; i++) {
        const a = j * (M + 1) + i, b = a + 1, c = a + M + 1, d = c + 1;
        idx.push(a, c, d, a, d, b);
      }
      const geo = new T.BufferGeometry();
      geo.setAttribute('position', new T.Float32BufferAttribute(verts, 3)); geo.setIndex(idx);
      geo.boundingSphere = new T.Sphere(new T.Vector3(), 1e9);
      this.geo = geo;
      const A = W.ATM.U, Rg = TD.region, C = TD.cont;
      const shared = {
        tRegH: { value: tx.regH }, tContH: { value: tx.contH }, tRegI: { value: tx.regI }, tContI: { value: tx.contI }, tDetail: { value: tx.det },
        tRegA: { value: tx.regA }, tContA: { value: tx.contA }, tRegS: { value: null }, tContS: { value: null },
        tGrass: { value: tx.mats[0] }, tRock: { value: tx.mats[1] }, tSand: { value: tx.mats[2] }, tSnow: { value: tx.mats[3] },
        uRegion: { value: new T.Vector4(Rg.ox, Rg.oz, Rg.cell, Rg.n) }, uCont: { value: new T.Vector4(C.ox, C.oz, C.cell, C.n) }, uM: { value: M },
        uWind: { value: new T.Vector4(0, 0, 0.6, 0.3) }, uShip: { value: new T.Vector4(0, 0, 0, -1) }, uShip2: { value: new T.Vector4(0, 0, 0, 0) },
        tRefl: { value: null }, uReflVP: { value: new T.Matrix4() }, uReflOn: { value: 0 }, uReflPass: { value: 0 }, uWet: { value: 0 }, uWinter: { value: 1 }, uAutumn: { value: 0 },
      };
      this.levels = [];
      for (let l = 0; l < n; l++) {
        const u = Object.assign({}, A, shared, { uCenter: { value: new T.Vector2() }, uSpacing: { value: this.s0 * Math.pow(2, l) }, uLast: { value: l === n - 1 ? 1 : 0 }, uInner: { value: new T.Vector4(1, 1, -1, -1) } });
        const fg = flatGLSL(), mat = new T.ShaderMaterial({ uniforms: u, vertexShader: VERT.replace('/*FLATMASK*/', fg), fragmentShader: FRAG.replace('/*FLATMASK*/', fg), fog: false, lights: false });
        mat.extensions = { derivatives: true };
        const mesh = new T.Mesh(geo, mat);
        mesh.frustumCulled = false; mesh.renderOrder = -10 + l; mesh.matrixAutoUpdate = false;
        scene.add(mesh);
        this.levels.push(mesh);
      }
      this.scene = scene; this.shared = shared;
      // sun visibility maps: rendered on the GPU from the heightmaps whenever the sun moves
      const mkRT = n => { const r = new T.WebGLRenderTarget(n, n, { depthBuffer: false }); r.texture.minFilter = T.LinearMipmapLinearFilter; r.texture.magFilter = T.LinearFilter; r.texture.generateMipmaps = true; return r; };
      this.sRT = { reg: mkRT(Math.min(Rg.n, 2048)), cont: mkRT(C.n) };
      shared.tRegS.value = this.sRT.reg.texture; shared.tContS.value = this.sRT.cont.texture;
      this.shMat = new T.ShaderMaterial({ uniforms: Object.assign({}, A, shared, { uGrid: { value: new T.Vector4() } }), vertexShader: 'void main(){ gl_Position = vec4(position.xy, 0.0, 1.0); }', fragmentShader: SHADOW_F.replace('/*FLATMASK*/', flatGLSL()), depthTest: false, depthWrite: false });
      this.shScene = new T.Scene(); const q = new T.Mesh(new T.PlaneGeometry(2, 2), this.shMat); q.frustumCulled = false; this.shScene.add(q);
      this.shCam = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1); this.lastSun = new T.Vector3(0, -2, 0);
    }
    // re-render the terrain shadow maps when the light has moved
    updateShadows(renderer, force) {
      const s = W.ATM.U.uSunDir.value;
      if (!force && this.lastSun.angleTo(s) < 0.006) return;
      this.lastSun.copy(s);
      const prev = renderer.getRenderTarget(), Rg = TD.region, C = TD.cont;
      const sn = this.sRT.reg.width; this.shMat.uniforms.uGrid.value.set(Rg.ox, Rg.oz, Rg.cell * Rg.n / sn, sn); renderer.setRenderTarget(this.sRT.reg); renderer.render(this.shScene, this.shCam);
      this.shMat.uniforms.uGrid.value.set(C.ox, C.oz, C.cell, C.n); renderer.setRenderTarget(this.sRT.cont); renderer.render(this.shScene, this.shCam);
      renderer.setRenderTarget(prev);
    }
    update(cam) {
      const M = this.M;
      let prev = null;
      this.levels.forEach((m, l) => {
        const u = m.material.uniforms, s = u.uSpacing.value, c = u.uCenter.value;
        c.set(Math.round(cam.x / (2 * s)) * 2 * s, Math.round(cam.z / (2 * s)) * 2 * s);
        if (prev) { const ps = prev.s, half = M / 2 * ps - ps * 0.3; u.uInner.value.set(prev.c.x - half, prev.c.y - half, prev.c.x + half, prev.c.y + half); }
        prev = { s, c };
      });
    }
    dispose() { this.levels.forEach(m => { this.scene.remove(m); m.material.dispose(); }); this.geo.dispose(); this.sRT.reg.dispose(); this.sRT.cont.dispose(); this.shMat.dispose(); }
  }
  W.TerrainClipmap = TerrainClipmap;
  W.terrainDetailTexture = () => textures().det;
})();

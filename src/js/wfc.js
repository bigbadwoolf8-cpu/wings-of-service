// Towns and airbase surroundings generated with wave function collapse from a modular tile set
// (roads, junctions, houses, apartment blocks, shops, warehouses, hangars, aprons, parks, fields).
// Each location has a fixed seed, and the road network is guaranteed to be connected to the entry
// road. Buildings use an interior-mapping shader: rooms seen through the windows are faked with a
// ray/box intersection, with no extra geometry.
'use strict';
(function () {
  const W = window.WOS;
  const T = THREE;
  const TS = 22; // tile size, metres
  const N = 0, E = 1, S = 2, Wd = 3, OPP = [2, 3, 0, 1], DX = [0, 1, 0, -1], DZ = [-1, 0, 1, 0];

  // ---------------- tile set ----------------
  // sockets per side [N, E, S, W]: r road, e road verge, u urban lot, o open ground, h industrial
  const OK = { r: 'r', e: 'uoh', u: 'euo', o: 'euoh', h: 'eho' };
  const compat = (a, b) => OK[a].indexOf(b) >= 0;
  const BASE = [
    { name: 'straight', s: 'rere', rot: 2, road: true },
    { name: 'corner', s: 'rree', rot: 4, road: true },
    { name: 'tee', s: 'rrre', rot: 4, road: true },
    { name: 'cross', s: 'rrrr', rot: 1, road: true },
    { name: 'end', s: 'reee', rot: 4, road: true },
    { name: 'house', s: 'uuuu' }, { name: 'apartment', s: 'uuuu' }, { name: 'shop', s: 'uuuu' },
    { name: 'park', s: 'oooo' }, { name: 'field', s: 'oooo' },
    { name: 'warehouse', s: 'hhhh' }, { name: 'hangar', s: 'hhhh' }, { name: 'apron', s: 'hhhh' },
  ];
  const TILES = [];
  BASE.forEach(b => { for (let r = 0; r < b.rot || (r === 0 && !b.rot); r++) { const s = []; for (let d = 0; d < 4; d++) s[(d + r) % 4] = b.s[d]; TILES.push({ name: b.name, road: !!b.road, rot: r, s }); if (!b.rot) break; } });
  const NT = TILES.length;
  const ALL = NT >= 31 ? 0x7fffffff : (1 << NT) - 1;
  const allowed = TILES.map(t => [0, 1, 2, 3].map(d => { let m = 0; TILES.forEach((u, k) => { if (compat(t.s[d], u.s[OPP[d]])) m |= 1 << k; }); return m; }));
  const idx = name => TILES.findIndex(t => t.name === name);
  const tileId = (name, rot) => TILES.findIndex(t => t.name === name && t.rot === (rot || 0));
  const popc = m => { let c = 0; while (m) { m &= m - 1; c++; } return c; };
  function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

  // weights by kind of area and distance from the centre (0 centre .. 1 edge)
  function weight(t, d, kind) {
    const n = t.name;
    if (kind === 'base') {
      const near = 1 - d; // d: 0 next to the airfield fence .. 1 far side
      return ({ straight: 0.3, corner: 0.12, tee: 0.12, cross: 0.05, end: 0.06, warehouse: 1.6 * near + 0.2, hangar: 1.4 * near, apron: 1.2 * near, house: 2.2 * d * d, apartment: 0.5 * d, shop: 0.15, park: 0.6, field: 0.2 })[n] || 0;
    }
    const c = 1 - d;
    return ({ straight: 0.42, corner: 0.18, tee: 0.11 + 0.08 * c, cross: 0.03 + 0.1 * c * c, end: 0.05, apartment: 6.0 * c * c * c, shop: 3.0 * c * c, house: 1.2 + 4.5 * d, park: 0.9, field: 2.5 * d * d * d, warehouse: 0.15 * d, hangar: 0, apron: 0 })[n] || 0;
  }

  // area: { nx, nz, inside(i,j), dist(i,j) 0..1, kind, entry: { i, j, dir } , seed }
  function solve(area) {
    const { nx, nz } = area, n = nx * nz;
    const entryOut = { i: area.entry.i + DX[area.entry.dir], j: area.entry.j + DZ[area.entry.dir] };
    let best = null, nIn = 0;
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) if (area.inside(i, j)) nIn++;
    for (let attempt = 0; attempt < 14; attempt++) {
      const R = rng(area.seed + attempt * 7919);
      const P = new Int32Array(n);
      const fixed = new Uint8Array(n);
      for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
        const k = j * nx + i;
        if (!area.inside(i, j)) { P[k] = 1 << idx('field'); fixed[k] = 1; }
        else { let m = 0; TILES.forEach((t, q) => { if (weight(t, area.dist(i, j), area.kind) > 0) m |= 1 << q; }); P[k] = m; }
      }
      // entry: the road leaves the area through this side
      const outK = entryOut.j * nx + entryOut.i, axis = area.entry.dir % 2;
      // the entry road continues straight out to the edge of the grid
      for (let ii = entryOut.i, jj = entryOut.j; ii >= 0 && jj >= 0 && ii < nx && jj < nz; ii += DX[area.entry.dir], jj += DZ[area.entry.dir]) { const kk = jj * nx + ii; P[kk] = 1 << tileId('straight', axis); fixed[kk] = 1; }
      P[area.entry.j * nx + area.entry.i] = 1 << tileId('straight', axis);
      // a spine of road cells (main street) constrains the collapse; side streets grow from it
      let roadMask = 0; TILES.forEach((t, q) => { if (t.road) roadMask |= 1 << q; });
      (area.spine || []).forEach(([i, j]) => { const k = j * nx + i; if (area.inside(i, j)) P[k] &= roadMask; });
      const stack = [], ent = new Float32Array(n), noise = new Float32Array(n);
      for (let k = 0; k < n; k++) { stack.push(k); noise[k] = R() * 0.5; }
      let bad = false;
      const propagate = () => {
        while (stack.length) {
          const k = stack.pop(), i = k % nx, j = (k / nx) | 0, pk = P[k];
          for (let d = 0; d < 4; d++) {
            const ni = i + DX[d], nj = j + DZ[d]; if (ni < 0 || nj < 0 || ni >= nx || nj >= nz) continue;
            let un = 0; for (let q = 0; q < NT; q++) if (pk & (1 << q)) un |= allowed[q][d];
            const nk = nj * nx + ni, nv = P[nk] & un;
            if (nv !== P[nk]) { if (!nv) { bad = true; return; } P[nk] = nv; ent[nk] = popc(nv); stack.push(nk); }
          }
        }
      };
      for (let k = 0; k < n; k++) ent[k] = popc(P[k]);
      propagate();
      while (!bad) {
        // lowest entropy cell
        let best = -1, be = 1e9;
        for (let k = 0; k < n; k++) { const c = ent[k]; if (c > 1) { const e = c + noise[k]; if (e < be) { be = e; best = k; } } }
        if (best < 0) break;
        const i = best % nx, j = (best / nx) | 0, dd = area.dist(i, j);
        if (best < 0) break;
        let tot = 0; const opts = [];
        for (let q = 0; q < NT; q++) if (P[best] & (1 << q)) { const w = weight(TILES[q], dd, area.kind) / (TILES[q].road ? BASE.find(b => b.name === TILES[q].name).rot : 1); opts.push([q, w]); tot += w; }
        let r = R() * tot, pick = opts[0][0];
        for (const [q, w] of opts) { r -= w; if (r <= 0) { pick = q; break; } }
        P[best] = 1 << pick; ent[best] = 1; stack.push(best); propagate();
      }
      if (bad) continue;
      const grid = Array.from(P, m => 31 - Math.clz32(m));
      // guarantee one connected road network: keep what joins the entry, turn the rest into open ground
      const keep = new Uint8Array(n), q = [area.entry.j * nx + area.entry.i]; keep[q[0]] = 1;
      while (q.length) {
        const k = q.pop(), i = k % nx, j = (k / nx) | 0;
        for (let d = 0; d < 4; d++) {
          if (TILES[grid[k]].s[d] !== 'r') continue;
          const ni = i + DX[d], nj = j + DZ[d]; if (ni < 0 || nj < 0 || ni >= nx || nj >= nz) continue;
          const nk = nj * nx + ni; if (!keep[nk] && TILES[grid[nk]].road) { keep[nk] = 1; q.push(nk); }
        }
      }
      const park = idx('park');
      let roads = 0;
      for (let k = 0; k < n; k++) if (TILES[grid[k]].road) { if (!keep[k] || fixed[k]) { if (!fixed[k]) grid[k] = park; } else roads++; }
      // lots need street access: houses and shops beside a road, flats within two tiles
      const nearRoad = (k, r) => { const i = k % nx, j = (k / nx) | 0; for (let b = -r; b <= r; b++) for (let a = -r; a <= r; a++) { if (Math.abs(a) + Math.abs(b) > r) continue; const ii = i + a, jj = j + b; if (ii < 0 || jj < 0 || ii >= nx || jj >= nz) continue; const kk = jj * nx + ii; if (TILES[grid[kk]].road && keep[kk]) return true; } return false; };
      for (let k = 0; k < n; k++) { const nm = TILES[grid[k]].name; if ((nm === 'house' || nm === 'shop' || nm === 'warehouse' || nm === 'hangar') && !nearRoad(k, 1)) grid[k] = nm === 'house' || nm === 'shop' ? park : idx('apron'); else if (nm === 'apartment' && !nearRoad(k, 2)) grid[k] = park; }
      const res = { grid, keep, attempt, roads, entryOut };
      const frac = roads / Math.max(1, nIn); res.score = -Math.abs(frac - 0.27);
      if (!best || res.score > best.score) best = res;
      // a connected network that serves a reasonable share of the area is good enough
      if (frac >= 0.12 && frac <= 0.46) return res;
    }
    return best;
  }
  W.WFC = { solve, TILES, TS };

  // ---------------- interior-mapped building shader ----------------
  const BLD_V = `
#include <common>
#include <logdepthbuf_pars_vertex>
${W.ATM.GLSL}
attribute vec3 iSize; attribute vec4 iParam;
varying vec3 vObj; varying vec3 vCamObj; varying vec3 vN; varying vec3 vWN; varying vec3 vW; varying vec4 vP; varying vec3 vSize; varying vec3 vTr; varying vec3 vSc;
void main() {
  vec3 lp = position * iSize;
  vObj = lp; vN = normal; vP = iParam; vSize = iSize;
  mat4 M = modelMatrix * instanceMatrix;
  vec4 wp = M * vec4(lp, 1.0); vW = wp.xyz;
  mat3 R = mat3(M);
  vWN = R * normal;
  vCamObj = transpose(R) * (cameraPosition - M[3].xyz);
  atmAP(cameraPosition, wp.xyz, vTr, vSc);
  vec2 dd = wp.xz - cameraPosition.xz; wp.y -= dot(dd, dd) * uCurv;
  gl_Position = projectionMatrix * viewMatrix * wp;
  #include <logdepthbuf_vertex>
}`;
  const BLD_F = `
#include <common>
#include <logdepthbuf_pars_fragment>
${W.ATM.GLSL}
uniform sampler2D tDetail; uniform vec3 uSkyIrr; uniform vec3 uGroundIrr; uniform vec3 uHorizon; uniform vec3 uZenith; uniform float uNight;
varying vec3 vObj; varying vec3 vCamObj; varying vec3 vN; varying vec3 vWN; varying vec3 vW; varying vec4 vP; varying vec3 vSize; varying vec3 vTr; varying vec3 vSc;
float h1(vec3 p) { p = fract(p * 0.1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
vec3 palette(float r, float style) {
  if (style > 2.5) return mix(vec3(0.42, 0.44, 0.45), vec3(0.32, 0.36, 0.33), step(0.5, r));
  if (r < 0.25) return vec3(0.72, 0.66, 0.56);
  if (r < 0.45) return vec3(0.55, 0.32, 0.24);
  if (r < 0.65) return vec3(0.78, 0.77, 0.73);
  if (r < 0.82) return vec3(0.62, 0.6, 0.58);
  return vec3(0.75, 0.62, 0.45);
}
void main() {
  #include <logdepthbuf_fragment>
  float seed = vP.x, style = vP.y, floorH = vP.z, litK = vP.w;
  vec3 n = normalize(vN), wn = normalize(vWN);
  vec3 L = uSunDir;
  vec3 sunL = uSunE * atmSunT(max(vW.y, 0.0), L.y);
  vec3 amb = mix(uGroundIrr, uSkyIrr, 0.5 + 0.5 * wn.y);
  vec3 Vw = normalize(vW - cameraPosition);
  float grime = texture2D(tDetail, vW.xz * 0.02 + vW.y * 0.013).a;
  vec3 col;
  if (n.y > 0.5) {
    vec3 roof = style > 2.5 ? vec3(0.45, 0.47, 0.48) : vec3(0.36, 0.35, 0.34);
    roof *= 0.8 + 0.4 * grime;
    col = roof / 3.14159 * (sunL * max(dot(wn, L), 0.0) + amb);
  } else if (n.y < -0.5) {
    col = vec3(0.05);
  } else {
    bool xFace = abs(n.x) > 0.5;
    vec3 sAx = xFace ? vec3(0.0, 0.0, -sign(n.x)) : vec3(sign(n.z), 0.0, 0.0);
    float wallW = xFace ? vSize.z : vSize.x, depthMax = xFace ? vSize.x : vSize.z;
    float face = xFace ? (n.x > 0.0 ? 1.0 : 3.0) : (n.z > 0.0 ? 2.0 : 4.0);
    float uu = dot(vObj, sAx) + wallW * 0.5;
    float cw = style < 0.5 ? 3.0 : style < 1.5 ? 3.6 : style < 2.5 ? 4.5 : 6.0;
    float ncol = max(1.0, floor(wallW / cw)); float cW = wallW / ncol;
    float ix = floor(uu / cW), fu = fract(uu / cW);
    float iy = floor(vObj.y / floorH), fv = fract(vObj.y / floorH);
    float nfl = max(1.0, floor(vSize.y / floorH + 0.01));
    float wu = style > 1.5 && style < 2.5 && iy < 0.5 ? 0.04 : 0.2, wv0 = style > 1.5 && style < 2.5 && iy < 0.5 ? 0.04 : 0.3, wv1 = 0.82;
    bool win = fu > wu && fu < 1.0 - wu && fv > wv0 && fv < wv1 && iy < nfl && uu > 0.3 && uu < wallW - 0.3;
    if (style > 2.5) win = win && iy > nfl - 1.5 && fv > 0.55 && h1(vec3(ix, seed, face)) < 0.5; // high strip windows on sheds
    if (style < 0.5 && iy < 0.5 && abs(ix - floor(ncol * 0.5)) < 0.5 && face == 2.0) win = false; // front door wall on houses
    vec3 wallC = palette(fract(seed * 7.13), style) * (0.82 + 0.3 * grime);
    if (style > 2.5) wallC *= 0.9 + 0.1 * step(0.5, fract(uu * 1.2)); // corrugated sheet
    if (win) {
      vec3 V = normalize(vObj - vCamObj);
      vec3 inw = -n;
      float ds = dot(V, sAx), dy = V.y, dt = max(dot(V, inw), 1e-3);
      float rnd = h1(vec3(ix + face * 37.0, iy, seed * 91.0)), rnd2 = h1(vec3(iy, ix * 1.7, seed * 13.0 + face));
      float depth = min(depthMax * 0.48, 3.0 + 3.5 * rnd2);
      vec3 p0 = vec3(uu, vObj.y, 0.0);
      float s0 = ix * cW, s1 = s0 + cW, y0 = iy * floorH, y1 = y0 + floorH;
      float tS = ((ds > 0.0 ? s1 : s0) - p0.x) / (abs(ds) < 1e-4 ? 1e-4 : ds);
      float tY = ((dy > 0.0 ? y1 : y0) - p0.y) / (abs(dy) < 1e-4 ? 1e-4 : dy);
      float tB = depth / dt;
      float tm = min(min(tS, tY), tB);
      vec3 hp = p0 + tm * vec3(ds, dy, dt);
      vec3 wallIn = mix(vec3(0.75, 0.7, 0.62), vec3(0.55, 0.62, 0.68), step(0.5, rnd)) * (0.8 + 0.3 * rnd2);
      vec3 sc; float lightK;
      if (tm == tB) { sc = wallIn; lightK = 0.8; if (fract(hp.x * 0.9 + rnd) < 0.25 && hp.y - y0 < floorH * 0.75 && hp.y - y0 > floorH * 0.2) sc *= 0.6; } // a cupboard or picture
      else if (tm == tY) { if (dy < 0.0) { sc = mix(vec3(0.35, 0.22, 0.14), vec3(0.4, 0.4, 0.42), step(0.6, rnd2)); lightK = 0.6 + 0.4 * hp.z / depth; } else { sc = vec3(0.85); lightK = 1.0; } }
      else { sc = wallIn * 0.9; lightK = 0.7; }
      float on = step(rnd, mix(0.06, 0.42, uNight) * litK);
      vec3 lampC = mix(vec3(1.0, 0.72, 0.42), vec3(0.85, 0.92, 1.0), step(0.75, rnd2));
      vec3 inside = sc * (amb * 0.07 + sunL * 0.012 * max(L.y, 0.0)) + on * sc * lampC * lightK * 0.55;
      // blinds / curtains on some windows
      float wy = (fv - wv0) / (wv1 - wv0);
      if (rnd2 > 0.55 && wy > 1.0 - (rnd2 - 0.55) * 1.6) inside = mix(vec3(0.6, 0.55, 0.48), vec3(0.4, 0.45, 0.6), step(0.8, rnd2)) * (amb * 0.25 + on * lampC * 0.4);
      vec3 R = reflect(Vw, wn);
      vec3 sky = mix(uHorizon, uZenith, pow(clamp(R.y, 0.0, 1.0), 0.5));
      float fr = 0.04 + 0.96 * pow(1.0 - abs(dot(V, n)), 5.0);
      col = inside * (1.0 - fr) + sky * fr * 0.9 + sunL * pow(max(dot(R, L), 0.0), 300.0) * 0.5;
      // frame
      float fe = min(min(fu - wu, 1.0 - wu - fu) * cW, min(fv - wv0, wv1 - fv) * floorH);
      if (fe < 0.06) col = vec3(0.12) / 3.14159 * (sunL * max(dot(wn, L), 0.0) + amb);
    } else {
      float band = step(fv, 0.04) * step(0.5, iy) * step(style, 1.5) * 0.15;
      vec3 a = wallC * (1.0 - band);
      col = a / 3.14159 * (sunL * max(dot(wn, L), 0.0) + amb);
      if (style > 3.5 && face == 2.0 && uu > wallW * 0.1 && uu < wallW * 0.9 && vObj.y < vSize.y * 0.8) col *= 0.35; // hangar doors
    }
  }
  gl_FragColor = vec4(col * vTr + vSc, 1.0);
}`;
  let bldMat = null;
  function buildingMaterial() {
    if (bldMat) return bldMat;
    bldMat = new T.ShaderMaterial({ uniforms: Object.assign({}, W.ATM.U, { tDetail: { value: W.terrainDetailTexture() } }), vertexShader: BLD_V, fragmentShader: BLD_F });
    return bldMat;
  }
  W.buildingMaterial = buildingMaterial;

  // ---------------- building a solved area into meshes ----------------
  const pm = (c, o) => W.mat(c, Object.assign({ plain: true, roughness: 0.9, metalness: 0 }, o || {}));
  function buildArea(area, sol) {
    const grp = new T.Group();
    const { nx, nz, x0, z0 } = area, grid = sol.grid, R = rng(area.seed ^ 0x5bd1e995);
    const H = W.terrainHeight;
    const cx = i => x0 + (i + 0.5) * TS, cz = j => z0 + (j + 0.5) * TS;
    // roads: a centre square plus an arm to every road side, draped on the terrain
    const rp = [], ri = [], mk = [];
    const quad = (ax, az, bx, bz, list, lift) => {
      const sx = Math.max(1, Math.ceil(Math.abs(bx - ax) / 4)), sz = Math.max(1, Math.ceil(Math.abs(bz - az) / 4)), base = list.p.length / 3;
      for (let b = 0; b <= sz; b++) for (let a = 0; a <= sx; a++) { const x = ax + (bx - ax) * a / sx, z = az + (bz - az) * b / sz; list.p.push(x, H(x, z) + lift, z); }
      for (let b = 0; b < sz; b++) for (let a = 0; a < sx; a++) { const k = base + b * (sx + 1) + a; list.i.push(k, k + sx + 1, k + 1, k + 1, k + sx + 1, k + sx + 2); }
    };
    const road = { p: rp, i: ri }, mark = { p: mk, i: [] }, lamps = [];
    const RW = 4.2;
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
      const t = TILES[grid[j * nx + i]]; if (!t.road || !area.inside(i, j) && !(i === sol.entryOut.i && j === sol.entryOut.j)) continue;
      const x = cx(i), z = cz(j);
      quad(x - RW, z - RW, x + RW, z + RW, road, 0.45);
      for (let d = 0; d < 4; d++) if (t.s[d] === 'r') {
        if (d === N) quad(x - RW, z - TS / 2, x + RW, z - RW, road, 0.45); if (d === S) quad(x - RW, z + RW, x + RW, z + TS / 2, road, 0.45);
        if (d === E) quad(x + RW, z - RW, x + TS / 2, z + RW, road, 0.45); if (d === Wd) quad(x - TS / 2, z - RW, x - RW, z + RW, road, 0.45);
      }
      if (t.name === 'straight') { // dashed centre line
        if (t.rot === 0) { quad(x - 0.12, z - 9, x + 0.12, z - 4, mark, 0.5); quad(x - 0.12, z + 2, x + 0.12, z + 7, mark, 0.5); }
        else { quad(x - 9, z - 0.12, x - 4, z + 0.12, mark, 0.5); quad(x + 2, z - 0.12, x + 7, z + 0.12, mark, 0.5); }
      }
      if ((i * 7 + j * 3) % 5 === 0) lamps.push(x + RW + 0.6, H(x + RW + 0.6, z + RW + 0.6) + 6, z + RW + 0.6);
    }
    const mkMesh = (L, mat) => { if (!L.p.length) return; const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(L.p, 3)); g.setIndex(L.i); g.computeVertexNormals(); const m = new T.Mesh(g, mat); m.receiveShadow = true; grp.add(m); };
    mkMesh(road, pm(0x2c2d2f, { roughness: 0.95, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }));
    mkMesh(mark, pm(0xd8d8d0, { roughness: 0.7, polygonOffset: true, polygonOffsetFactor: -6, polygonOffsetUnits: -6 }));
    // street lights: warm points, switched on at night
    if (lamps.length) {
      const lg = new T.BufferGeometry(); lg.setAttribute('position', new T.Float32BufferAttribute(lamps, 3));
      const lm = new T.Points(lg, new T.PointsMaterial({ color: new T.Color(1, 0.72, 0.38).multiplyScalar(1.6), size: 3, sizeAttenuation: true }));
      lm.userData.nightOnly = true; grp.add(lm);
    }
    // buildings
    const blds = [], roofs = [], hangRoofs = [], aprons = [], trees = [];
    const roadSide = (i, j) => { for (let d = 0; d < 4; d++) { const ni = i + DX[d], nj = j + DZ[d]; if (ni < 0 || nj < 0 || ni >= nx || nj >= nz) continue; if (TILES[grid[nj * nx + ni]].road) return d; } return Math.floor(R() * 4); };
    const ground = (x, z, w, d, rot) => { let lo = 1e9; for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1], [0, 0]]) { const c = Math.cos(rot), s = Math.sin(rot), px = x + (a * w / 2) * c + (b * d / 2) * s, pz = z - (a * w / 2) * s + (b * d / 2) * c; lo = Math.min(lo, H(px, pz)); } return lo; };
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
      if (!area.inside(i, j)) continue;
      const t = TILES[grid[j * nx + i]], x = cx(i), z = cz(j), nm = t.name, dd = area.dist(i, j);
      const face = roadSide(i, j); // building front faces the road (local +Z)
      const rot = [Math.PI, Math.PI / 2, 0, -Math.PI / 2][face];
      const add = (w, h, d, style, floorH, ox, oz, lit) => {
        const c = Math.cos(rot), s = Math.sin(rot), px = x + ox * c + oz * s, pz = z - ox * s + oz * c;
        const y = ground(px, pz, w, d, rot) - 0.4;
        blds.push({ x: px, y, z: pz, w, h: h + 0.4, d, rot, style, floorH, seed: R(), lit: lit === undefined ? 1 : lit });
        return { px, pz, y };
      };
      if (nm === 'house') {
        const w = 8 + R() * 3, d = 7 + R() * 3, fl = R() < 0.45 ? 2 : 1, h = fl * 2.9;
        const b = add(w, h, d, 0, 2.9, (R() - 0.5) * 3, -2 + (R() - 0.5) * 2);
        roofs.push({ x: b.px, y: b.y + h + 0.4, z: b.pz, w: w * 1.08, d: d * 1.1, h: 2.2 + R() * 1.4, rot, c: R() });
        if (R() < 0.6) trees.push([x + (R() - 0.5) * 16, z + (R() - 0.5) * 16]);
      } else if (nm === 'apartment') {
        const fl = Math.round(3 + R() * 4 + 6 * (1 - dd) * R());
        add(14 + R() * 4, fl * 3.2, 12 + R() * 5, 1, 3.2, 0, 0);
      } else if (nm === 'shop') {
        const fl = 1 + Math.floor(R() * 3);
        add(17 + R() * 3, fl * 3.6, 12 + R() * 4, 2, 3.6, 0, -1.5);
      } else if (nm === 'warehouse') {
        add(18 + R() * 2, 7 + R() * 3, 15 + R() * 4, 3, 7.5, 0, 0, 0.3);
      } else if (nm === 'hangar') {
        const w = 19, d = 19, h = 7;
        const b = add(w, h, d, 4, 7.5, 0, 0, 0.2);
        hangRoofs.push({ x: b.px, y: b.y + h + 0.4, z: b.pz, w, d, rot });
      } else if (nm === 'apron') {
        aprons.push({ x, z, y: H(x, z) });
      } else if (nm === 'park') {
        const k = 2 + Math.floor(R() * 4); for (let q = 0; q < k; q++) trees.push([x + (R() - 0.5) * 18, z + (R() - 0.5) * 18]);
      }
    }
    const dummy = new T.Object3D(), col = new T.Color();
    if (blds.length) {
      const g = new T.BoxGeometry(1, 1, 1); g.translate(0, 0.5, 0);
      const sz = new Float32Array(blds.length * 3), pr = new Float32Array(blds.length * 4);
      blds.forEach((b, k) => { sz.set([b.w, b.h, b.d], k * 3); pr.set([b.seed, b.style, b.floorH, b.lit], k * 4); });
      g.setAttribute('iSize', new T.InstancedBufferAttribute(sz, 3)); g.setAttribute('iParam', new T.InstancedBufferAttribute(pr, 4));
      const im = new T.InstancedMesh(g, buildingMaterial(), blds.length);
      blds.forEach((b, k) => { dummy.position.set(b.x, b.y, b.z); dummy.rotation.set(0, b.rot, 0); dummy.scale.set(1, 1, 1); dummy.updateMatrix(); im.setMatrixAt(k, dummy.matrix); });
      im.frustumCulled = false; grp.add(im);
      // shadow casting stand-in with a standard depth material
      const sm = new T.InstancedMesh(new T.BoxGeometry(1, 1, 1).translate(0, 0.5, 0), new T.MeshBasicMaterial({ colorWrite: false, depthWrite: false }), blds.length);
      blds.forEach((b, k) => { dummy.position.set(b.x, b.y, b.z); dummy.rotation.set(0, b.rot, 0); dummy.scale.set(b.w, b.h, b.d); dummy.updateMatrix(); sm.setMatrixAt(k, dummy.matrix); });
      sm.castShadow = false; sm.visible = false; grp.add(sm);
    }
    if (roofs.length) {
      const g = new T.CylinderGeometry(0.72, 0.72, 1, 3, 1); g.rotateZ(Math.PI / 2); g.scale(1, 0.62, 1); g.translate(0, 0.31, 0);
      const im = new T.InstancedMesh(g, new T.MeshStandardMaterial({ color: 0xffffff, roughness: 0.85 }), roofs.length);
      const rc = [[0.45, 0.18, 0.12], [0.25, 0.24, 0.24], [0.38, 0.22, 0.15], [0.3, 0.33, 0.36]];
      roofs.forEach((r, k) => { dummy.position.set(r.x, r.y, r.z); dummy.rotation.set(0, r.rot, 0); dummy.scale.set(r.w, r.h, r.d); dummy.updateMatrix(); im.setMatrixAt(k, dummy.matrix); const c = rc[Math.floor(r.c * rc.length)]; col.setRGB(c[0], c[1], c[2]); im.setColorAt(k, col); });
      im.frustumCulled = false; grp.add(im);
    }
    if (hangRoofs.length) {
      const g = new T.CylinderGeometry(0.5, 0.5, 1, 16, 1, false, 0, Math.PI); g.rotateX(Math.PI / 2); g.rotateZ(Math.PI / 2); g.scale(1, 0.5, 1);
      const im = new T.InstancedMesh(g, pm(0x7d8388, { metalness: 0.5, roughness: 0.5, side: T.DoubleSide }), hangRoofs.length);
      hangRoofs.forEach((r, k) => { dummy.position.set(r.x, r.y, r.z); dummy.rotation.set(0, r.rot, 0); dummy.scale.set(r.w, r.w, r.d); dummy.updateMatrix(); im.setMatrixAt(k, dummy.matrix); });
      im.frustumCulled = false; grp.add(im);
    }
    if (aprons.length) {
      const im = new T.InstancedMesh(new T.BoxGeometry(TS, 0.6, TS), pm(0x8a8b86, { polygonOffset: true, polygonOffsetFactor: -2 }), aprons.length);
      aprons.forEach((a, k) => { dummy.position.set(a.x, a.y + 0.05, a.z); dummy.rotation.set(0, 0, 0); dummy.scale.set(1, 1, 1); dummy.updateMatrix(); im.setMatrixAt(k, dummy.matrix); });
      im.receiveShadow = true; im.frustumCulled = false; grp.add(im);
    }
    if (trees.length && W.Trees && W.Trees.ready()) {
      // modelled trees (broadleaf species in town gardens and streets)
      const list = trees.map(t => { const s = R(), p = W.TreeLib.pick('leaf', R()); return [t[0], H(t[0], t[1]), t[1], p.h0 * 0.7 + s * (p.h1 - p.h0) * 0.6, s, p.cell]; });
      grp.add(W.Trees.plant(list, W._treeNear));
    } else if (trees.length) {
      const TA = W.treeAssets();
      const im = new T.InstancedMesh(TA.leaf, TA.mat, trees.length);
      trees.forEach((t, k) => { const h = 7 + R() * 7; dummy.position.set(t[0], H(t[0], t[1]) - 0.3, t[1]); dummy.rotation.set(0, R() * 6, 0); dummy.scale.set(h * 0.75, h, h * 0.75); dummy.updateMatrix(); im.setMatrixAt(k, dummy.matrix); const v = 0.85 + R() * 0.3; col.setRGB(v, v, v * 0.9); im.setColorAt(k, col); });
      im.frustumCulled = false; grp.add(im);
    }
    grp.userData.stats = { buildings: blds.length, roads: sol.roads, attempt: sol.attempt };
    return grp;
  }

  // ---------------- areas ----------------
  function townArea(t) {
    const half = Math.ceil(t.r / TS) + 1, nx = half * 2 + 1, nz = nx;
    const x0 = t.x - nx * TS / 2, z0 = t.z - nz * TS / 2;
    const ci = (nx - 1) / 2, cj = ci;
    const inside = (i, j) => { const dx = (i - ci) * TS, dz = (j - cj) * TS; return Math.hypot(dx, dz) < t.r && i > 0 && j > 0 && i < nx - 1 && j < nz - 1; };
    const dist = (i, j) => Math.min(1, Math.hypot((i - ci) * TS, (j - cj) * TS) / t.r);
    // entry towards the airfield gate
    const gx = 720 - t.x, gz = 1500 - t.z, dir = Math.abs(gx) > Math.abs(gz) ? (gx > 0 ? E : Wd) : (gz > 0 ? S : N);
    let i = ci, j = cj; while (inside(i + DX[dir], j + DZ[dir])) { i += DX[dir]; j += DZ[dir]; }
    const spine = []; for (let q = -half; q <= half; q++) spine.push(dir % 2 ? [ci + q, cj] : [ci, cj + q]);
    return { nx, nz, x0, z0, inside, dist, kind: 'town', entry: { i, j, dir }, seed: t.seed, spine };
  }
  W.townEntry = function (t) {
    const a = townArea(t), e = a.entry;
    return { x: a.x0 + (e.i + DX[e.dir] + 0.5) * TS, z: a.z0 + (e.j + DZ[e.dir] + 0.5) * TS };
  };
  // airbase surroundings: support area along the east fence (stores, hangars, married quarters)
  function baseArea() {
    const x0 = 760, z0 = -2160, nx = 30, nz = 150;
    const inside = (i, j) => i > 0 && j > 0 && i < nx - 1 && j < nz - 1;
    const dist = (i) => Math.min(1, i / (nx - 1));
    const spine = []; for (let j = 1; j < nz - 1; j++) spine.push([1, j]); for (let j = 8; j < nz - 4; j += 26) for (let i = 1; i < nx - 1; i++) spine.push([i, j]);
    return { nx, nz, x0, z0, inside, dist, kind: 'base', entry: { i: 1, j: nz - 2, dir: S }, seed: 0xA1B2C3, spine };
  }

  class Towns {
    constructor(scene, quality, world) {
      this.scene = scene; this.world = world;
      this.radius = quality === 'low' ? (W.app && W.app.settings && W.app.settings.laptop ? 4000 : 6000) : quality === 'high' ? 12000 : 9000;
      this.built = new Map();
      const ba = baseArea(), sol = solve(ba);
      if (sol) { this.base = buildArea(ba, sol); scene.add(this.base); this.baseEntry = { x: ba.x0 + (ba.entry.i + 0.5) * TS, z: ba.z0 + (ba.entry.j + 1.5) * TS }; }
    }
    update(cam, force) {
      const want = new Set(), list = W.townsNear(cam.x, cam.z, this.radius);
      let n = 0;
      list.forEach(t => {
        const k = t.i + ',' + t.j; want.add(k);
        if (!this.built.has(k) && (force || n < 1)) {
          const a = townArea(t), sol = solve(a);
          const g = sol ? buildArea(a, sol) : new T.Group();
          this.scene.add(g); this.built.set(k, g); n++;
        }
      });
      for (const [k, g] of this.built) if (!want.has(k) && !W.townsNear(cam.x, cam.z, this.radius + 3000).some(t => t.i + ',' + t.j === k)) { this.scene.remove(g); g.traverse(o => { if (o.geometry) o.geometry.dispose(); if (o.userData && o.userData.treeList && W._treeNear) W._treeNear.remove(o.userData.treeList); }); this.built.delete(k); }
      // street lights only at night
      const night = W.ATM.U.uNight.value > 0.5;
      if (this.nightState !== night) { this.nightState = night; }
      const vis = o => { if (o.userData.nightOnly) o.visible = night; };
      if (this.base) this.base.traverse(vis);
      for (const [, g] of this.built) g.traverse(vis);
    }
    dispose() {
      const rm = g => { this.scene.remove(g); g.traverse(o => { if (o.geometry) o.geometry.dispose(); if (o.userData && o.userData.treeList && W._treeNear) W._treeNear.remove(o.userData.treeList); }); };
      if (this.base) rm(this.base); for (const [, g] of this.built) rm(g); this.built.clear();
    }
  }
  W.Towns = Towns;
  W.WFC.townArea = townArea; W.WFC.baseArea = baseArea; W.WFC.buildArea = buildArea;
})();

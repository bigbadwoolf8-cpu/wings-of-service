// Graphics systems added in 3.5:
//   GPU particles (smoke, fire, sparks, dust, debris dust) and GPU rain, fractal lightning,
//   Voronoi fracture of destroyed targets, aircraft surface detail (procedural panel lines and
//   rivets as a normal map, a roughness map, grime) with a Fresnel rim light, planar reflection of
//   the sea, wet ground in rain, buoyancy of ships, light pools baked onto the ground instead of
//   point lights, and the performance side: frustum and terrain occlusion culling, level of detail
//   and billboard impostors for aircraft, batching of static airbase meshes, and object pooling.
'use strict';
(function () {
  const W = window.WOS, T = THREE;
  const rnd = (a, b) => a + Math.random() * (b - a);

  // =====================================================================
  //  GPU PARTICLES: the whole life of every particle is computed in the vertex shader from its
  //  start position, velocity and birth time; the CPU only writes new particles into a ring buffer
  // =====================================================================
  const P_V = `
#include <common>
#include <logdepthbuf_pars_vertex>
attribute vec4 aStart; attribute vec4 aVel; attribute vec4 aParam; attribute vec4 aCol;
uniform float uTime; uniform float uScale;
varying vec4 vCol; varying float vAge; varying float vSeed; varying float vType; varying float vNear;
void main() {
  float age = uTime - aStart.w, life = aVel.w;
  vType = aParam.z; vSeed = aParam.w; vCol = aCol;
  if (age < 0.0 || age > life || life <= 0.0) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); gl_PointSize = 0.0; return; }
  float k = age / life; vAge = k;
  // drag eases the launch velocity; smoke rises and spreads, sparks and debris fall
  float drag = aParam.z < 0.5 ? 1.6 : aParam.z < 1.5 ? 2.5 : aParam.z < 2.5 ? 0.6 : 0.9;
  vec3 p = aStart.xyz + aVel.xyz * (1.0 - exp(-drag * age)) / drag;
  if (aParam.z < 0.5) p.y += age * (2.0 + aParam.w * 3.0);
  if (aParam.z > 1.5) p.y -= 4.9 * age * age * (aParam.z > 2.5 ? 0.25 : 1.0);
  vec4 mv = viewMatrix * vec4(p, 1.0);
  gl_Position = projectionMatrix * mv;
  float size = mix(aParam.x, aParam.y, aParam.z < 0.5 ? sqrt(k) : k);
  gl_PointSize = clamp(size * uScale / max(-mv.z, 1.0), 0.0, 900.0);
  // a puff right at the eye (own exhaust, vortices seen from the cockpit) fades out instead of filling the screen
  vNear = smoothstep(size * 0.6, size * 2.5 + 2.0, -mv.z);
  #include <logdepthbuf_vertex>
}`;
  const P_F = `
#include <common>
#include <logdepthbuf_pars_fragment>
uniform vec3 uSunE; uniform vec3 uSkyIrr; uniform float uAdd; uniform float uInvExp;
varying vec4 vCol; varying float vAge; varying float vSeed; varying float vType; varying float vNear;
float h21(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float vn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h21(i), h21(i + vec2(1, 0)), f.x), mix(h21(i + vec2(0, 1)), h21(i + vec2(1, 1)), f.x), f.y); }
void main() {
  #include <logdepthbuf_fragment>
  vec2 q = gl_PointCoord * 2.0 - 1.0; float r = dot(q, q);
  if (r > 1.0) discard;
  float n = vn(gl_PointCoord * 4.0 + vSeed * 37.0) * 0.6 + vn(gl_PointCoord * 9.0 - vSeed * 11.0) * 0.4;
  float a = (1.0 - r) * (0.55 + 0.45 * n) * vNear;
  if (uAdd > 0.5) {
    // fire and sparks: hot white core cooling to orange and red
    float heat = (1.0 - vAge) * (1.0 - r * 0.7);
    // display units (scaled by 1/exposure) so a fireball reads as fire, not a white disc, at any exposure
    vec3 c = mix(vec3(1.0, 0.3, 0.06), vec3(1.0, 0.78, 0.45), heat) * vCol.rgb * vCol.a * (0.35 + 1.1 * heat) * uInvExp;
    gl_FragColor = vec4(c * a, 1.0);
  } else {
    // smoke and dust: lit by the sun and the sky, thinning as it spreads
    vec3 lit = vCol.rgb * (uSunE * 0.045 + uSkyIrr * 0.09);
    float op = vCol.a * a * (1.0 - vAge) * (1.0 - vAge * 0.3);
    gl_FragColor = vec4(lit, op);
  }
}`;
  class GPUParticles {
    constructor(scene, max) {
      this.max = max; this.head = 0; this.time = 0; this.scene = scene;
      const mk = add => {
        const g = new T.BufferGeometry();
        const A = n => { const a = new T.BufferAttribute(new Float32Array(max * n), n); a.setUsage(T.DynamicDrawUsage); return a; };
        g.setAttribute('position', new T.BufferAttribute(new Float32Array(max * 3), 3));
        g.setAttribute('aStart', A(4)); g.setAttribute('aVel', A(4)); g.setAttribute('aParam', A(4)); g.setAttribute('aCol', A(4));
        g.boundingSphere = new T.Sphere(new T.Vector3(), 1e9);
        const m = new T.ShaderMaterial({ uniforms: { uTime: { value: 0 }, uScale: { value: 500 }, uAdd: { value: add ? 1 : 0 }, uInvExp: W.ATM.U.uInvExp, uSunE: W.ATM.U.uSunE, uSkyIrr: W.ATM.U.uSkyIrr }, vertexShader: P_V, fragmentShader: P_F, transparent: true, depthWrite: false, blending: add ? T.AdditiveBlending : T.NormalBlending });
        const pts = new T.Points(g, m); pts.frustumCulled = false; pts.renderOrder = add ? 7 : 6;
        scene.add(pts);
        return { g, m, pts, head: 0, lo: max, hi: -1 };
      };
      this.sets = [mk(false), mk(true)];
    }
    // type: 0 smoke/dust, 1 fire, 2 sparks/debris, 3 embers (slow fall)
    emit(type, pos, vel, s0, s1, life, col, alpha) {
      const S = this.sets[type === 0 ? 0 : 1], i = S.head; S.head = (S.head + 1) % this.max;
      const g = S.g;
      g.attributes.aStart.setXYZW(i, pos.x, pos.y, pos.z, this.time);
      g.attributes.aVel.setXYZW(i, vel.x, vel.y, vel.z, life);
      g.attributes.aParam.setXYZW(i, s0, s1, type, Math.random());
      const c = col instanceof T.Color ? col : new T.Color(col === undefined ? 0xdddddd : col);
      g.attributes.aCol.setXYZW(i, c.r, c.g, c.b, alpha === undefined ? 0.6 : alpha);
      S.lo = Math.min(S.lo, i); S.hi = Math.max(S.hi, i);
    }
    update(dt, camera, h) {
      this.time += dt;
      const scale = h / (2 * Math.tan(camera.fov * Math.PI / 360));
      this.sets.forEach(S => {
        S.m.uniforms.uTime.value = this.time; S.m.uniforms.uScale.value = scale;
        if (S.hi >= S.lo) {
          ['aStart', 'aVel', 'aParam', 'aCol'].forEach(k => { const a = S.g.attributes[k]; a.clearUpdateRanges ? (a.clearUpdateRanges(), a.addUpdateRange(S.lo * a.itemSize, (S.hi - S.lo + 1) * a.itemSize)) : (a.updateRange.offset = S.lo * a.itemSize, a.updateRange.count = (S.hi - S.lo + 1) * a.itemSize); a.needsUpdate = true; });
          S.lo = this.max; S.hi = -1;
        }
      });
    }
    dispose() { this.sets.forEach(S => { this.scene.remove(S.pts); S.g.dispose(); S.m.dispose(); }); }
  }
  W.GPUParticles = GPUParticles;

  // the world's smoke puffs and explosions now go through the particle system (no mesh per puff)
  function parts(world) { if (!world.gpuParts) world.gpuParts = new GPUParticles(world.scene, 12000); return world.gpuParts; }
  const _v = new T.Vector3();
  W.World.prototype.puff = function (pos, col, size, life) {
    const P = parts(this); size = size || 3; life = life || 2.5;
    _v.set(rnd(-1, 1), rnd(-0.5, 1), rnd(-1, 1)).multiplyScalar(size * 0.4);
    P.emit(0, pos, _v, size * 1.4, size * 4.5, life, col === undefined ? 0xdddddd : col, 0.55);
  };
  W.World.prototype.explosion = function (pos, size) {
    const P = parts(this); size = size || 1;
    // fireball
    for (let i = 0; i < 26; i++) { _v.set(rnd(-1, 1), rnd(-0.4, 1.2), rnd(-1, 1)).normalize().multiplyScalar(rnd(6, 26) * size); P.emit(1, pos, _v, 8 * size, 24 * size, rnd(0.5, 1.1), 0xffffff, 0.5); }
    // sparks and burning debris arcing out
    for (let i = 0; i < 40; i++) { _v.set(rnd(-1, 1), rnd(0.2, 1.4), rnd(-1, 1)).normalize().multiplyScalar(rnd(25, 70) * size); P.emit(2, pos, _v, 1.6, 0.6, rnd(0.8, 2.2), 0xffd9a0, 1); }
    // embers
    for (let i = 0; i < 14; i++) { _v.set(rnd(-1, 1), rnd(0.5, 1.5), rnd(-1, 1)).multiplyScalar(rnd(8, 20) * size); P.emit(3, pos, _v, 2.2, 1.2, rnd(2, 4), 0xff9a40, 0.8); }
    // rising black smoke column
    for (let i = 0; i < 22; i++) { _v.set(rnd(-1, 1) * 6, rnd(2, 9), rnd(-1, 1) * 6).multiplyScalar(size); P.emit(0, pos.clone().add(new T.Vector3(rnd(-4, 4), rnd(0, 6), rnd(-4, 4)).multiplyScalar(size)), _v, 10 * size, 46 * size, rnd(5, 9), i % 3 ? 0x2a2622 : 0x45403a, 0.75); }
    // light flash for bloom and the ground around it
    // a short flash (pooled: a few lights reused instead of one per explosion)
    const pool = this.flashPool || (this.flashPool = []);
    let fl = pool.find(l => l.userData.t <= 0);
    if (!fl && pool.length < 4) { fl = new T.PointLight(0xffa860, 0, 400, 2); fl.userData.t = 0; this.scene.add(fl); pool.push(fl); } // normally filled at the start (Flight.warmShaders)
    if (fl) { fl.position.copy(pos).y += 6; fl.userData.t = 0.35; fl.userData.i = 5000 * size; fl.distance = 400 * size; }
  };
  function flashes(world, dt) { (world.flashPool || []).forEach(l => { const u = l.userData; if (u.t > 0) { u.t -= dt; l.intensity = u.i * Math.max(0, u.t / 0.35); } else l.intensity = 0; }); }

  // =====================================================================
  //  GPU RAIN: drops wrapped in a box around the camera, stretched along their motion relative to
  //  the aircraft, all positions computed on the GPU
  // =====================================================================
  const RAIN_V = `
#include <common>
#include <logdepthbuf_pars_vertex>
attribute vec3 aOff; uniform float uTime; uniform vec3 uRel; uniform float uBox;
varying float vA;
void main() {
  vec3 cam = cameraPosition;
  vec3 p = aOff * uBox + vec3(0.0, -uTime * 9.0, 0.0) - cam * 0.0;
  p = mod(p - cam + uBox * 0.5, uBox) - uBox * 0.5 + cam;
  // a quad: position.x across, position.y along the streak
  vec3 dir = normalize(uRel); float len = clamp(length(uRel) * 0.012, 0.3, 4.5);
  vec3 toC = normalize(cam - p); vec3 side = normalize(cross(dir, toC)) * 0.012 * (1.0 + length(cam - p) * 0.01);
  vec3 wp = p + side * position.x + dir * len * position.y;
  vA = smoothstep(uBox * 0.5, uBox * 0.2, length(p - cam));
  gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.0);
  #include <logdepthbuf_vertex>
}`;
  const RAIN_F = `
#include <common>
#include <logdepthbuf_pars_fragment>
uniform vec3 uSkyIrr; uniform float uK; varying float vA;
void main() {
  #include <logdepthbuf_fragment>
  gl_FragColor = vec4(uSkyIrr * 0.12 + 0.02, 0.35 * vA * uK); }`;
  class Rain {
    constructor(scene, n) {
      const g = new T.InstancedBufferGeometry();
      g.setAttribute('position', new T.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
      const off = new Float32Array(n * 3); for (let i = 0; i < off.length; i++) off[i] = Math.random();
      g.setAttribute('aOff', new T.InstancedBufferAttribute(off, 3)); g.instanceCount = n;
      this.mat = new T.ShaderMaterial({ uniforms: { uTime: { value: 0 }, uRel: { value: new T.Vector3(0, -9, 0) }, uBox: { value: 90 }, uK: { value: 1 }, uSkyIrr: W.ATM.U.uSkyIrr }, vertexShader: RAIN_V, fragmentShader: RAIN_F, transparent: true, depthWrite: false });
      this.mesh = new T.Mesh(g, this.mat); this.mesh.frustumCulled = false; this.mesh.renderOrder = 8; scene.add(this.mesh); this.scene = scene;
    }
    update(dt, rel, k) { this.mat.uniforms.uTime.value += dt; this.mat.uniforms.uRel.value.copy(rel); this.mat.uniforms.uK.value = k; this.mesh.visible = k > 0.01; }
    dispose() { this.scene.remove(this.mesh); this.mesh.geometry.dispose(); this.mat.dispose(); }
  }

  // =====================================================================
  //  FRACTAL LIGHTNING: midpoint displacement from the cloud base to the ground with branches,
  //  drawn as camera-facing ribbons bright enough to bloom
  // =====================================================================
  function bolt(world, camPos) {
    const a = Math.random() * Math.PI * 2, d = rnd(3000, 14000);
    const top = new T.Vector3(camPos.x + Math.cos(a) * d, 2600 + rnd(0, 900), camPos.z + Math.sin(a) * d);
    const bot = top.clone(); bot.x += rnd(-600, 600); bot.z += rnd(-600, 600); bot.y = world.groundHeight(bot.x, bot.z);
    const segs = [];
    const split = (p, q, off, depth, w) => {
      if (depth === 0) { segs.push([p, q, w]); return; }
      const m = p.clone().lerp(q, 0.5); m.x += rnd(-off, off); m.z += rnd(-off, off); m.y += rnd(-off, off) * 0.3;
      split(p, m, off * 0.55, depth - 1, w); split(m, q, off * 0.55, depth - 1, w);
      if (depth > 3 && Math.random() < 0.35) { const br = m.clone().add(q.clone().sub(p).multiplyScalar(0.35)).add(new T.Vector3(rnd(-1, 1), -0.3, rnd(-1, 1)).multiplyScalar(off * 1.5)); split(m, br, off * 0.5, depth - 2, w * 0.45); }
    };
    split(top, bot, top.distanceTo(bot) * 0.18, 8, 9);
    const pos = [];
    segs.forEach(([p, q, w]) => {
      const dir = q.clone().sub(p), mid = p.clone().lerp(q, 0.5), side = dir.clone().cross(camPos.clone().sub(mid)).normalize().multiplyScalar(w);
      const a1 = p.clone().add(side), a2 = p.clone().sub(side), b1 = q.clone().add(side), b2 = q.clone().sub(side);
      pos.push(a1.x, a1.y, a1.z, a2.x, a2.y, a2.z, b1.x, b1.y, b1.z, a2.x, a2.y, a2.z, b2.x, b2.y, b2.z, b1.x, b1.y, b1.z);
    });
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
    const m = new T.MeshBasicMaterial({ color: new T.Color(0.75, 0.82, 1).multiplyScalar(160), transparent: true, depthWrite: false, blending: T.AdditiveBlending, side: T.DoubleSide, fog: false });
    const mesh = new T.Mesh(g, m); mesh.frustumCulled = false; world.scene.add(mesh);
    const fl = world.boltLight || (world.boltLight = new T.PointLight(0xc8d4ff, 0, 20000, 2)); if (!fl.parent) world.scene.add(fl); fl.intensity = 4e8; fl.position.copy(top).lerp(bot, 0.3);
    return { mesh, fl, t: 0, life: rnd(0.22, 0.45), dist: d };
  }

  // =====================================================================
  //  VORONOI FRACTURE: the bounding box of a destroyed object is split into convex cells around
  //  random seeds; each cell is a fragment that flies, tumbles, bounces and settles
  // =====================================================================
  // a convex polyhedron as a list of polygons (arrays of Vector3); clip it by the half-space n.x <= d
  function clipPoly(faces, n, d) {
    const out = [], cap = [];
    faces.forEach(f => {
      const res = [];
      for (let i = 0; i < f.length; i++) {
        const a = f[i], b = f[(i + 1) % f.length], da = a.dot(n) - d, db = b.dot(n) - d;
        if (da <= 0) res.push(a);
        if ((da <= 0) !== (db <= 0)) { const p = a.clone().lerp(b, da / (da - db)); res.push(p); cap.push(p); }
      }
      if (res.length >= 3) out.push(res);
    });
    if (cap.length >= 3) {
      const c = cap.reduce((s, p) => s.add(p), new T.Vector3()).multiplyScalar(1 / cap.length);
      const u = cap[0].clone().sub(c).normalize(), v = n.clone().cross(u);
      cap.sort((p, q) => Math.atan2(p.clone().sub(c).dot(v), p.clone().sub(c).dot(u)) - Math.atan2(q.clone().sub(c).dot(v), q.clone().sub(c).dot(u)));
      out.push(cap.reverse());
    }
    return out;
  }
  function boxFaces(b) {
    const { min: a, max: c } = b, V = (x, y, z) => new T.Vector3(x, y, z);
    return [
      [V(a.x, a.y, a.z), V(a.x, c.y, a.z), V(c.x, c.y, a.z), V(c.x, a.y, a.z)], [V(a.x, a.y, c.z), V(c.x, a.y, c.z), V(c.x, c.y, c.z), V(a.x, c.y, c.z)],
      [V(a.x, a.y, a.z), V(a.x, a.y, c.z), V(a.x, c.y, c.z), V(a.x, c.y, a.z)], [V(c.x, a.y, a.z), V(c.x, c.y, a.z), V(c.x, c.y, c.z), V(c.x, a.y, c.z)],
      [V(a.x, a.y, a.z), V(c.x, a.y, a.z), V(c.x, a.y, c.z), V(a.x, a.y, c.z)], [V(a.x, c.y, a.z), V(a.x, c.y, c.z), V(c.x, c.y, c.z), V(c.x, c.y, a.z)]
    ];
  }
  W.voronoiCells = function (box, n) {
    const seeds = []; for (let i = 0; i < n; i++) seeds.push(new T.Vector3(rnd(box.min.x, box.max.x), rnd(box.min.y, box.max.y), rnd(box.min.z, box.max.z)));
    return seeds.map((s, i) => {
      let faces = boxFaces(box);
      seeds.forEach((o, j) => { if (i === j) return; const nn = o.clone().sub(s), mid = o.clone().add(s).multiplyScalar(0.5); const nl = nn.normalize(); faces = clipPoly(faces, nl, mid.dot(nl)); });
      return { seed: s, faces };
    }).filter(c => c.faces.length >= 4);
  };
  function cellGeometry(cell) {
    const pos = [], c = cell.faces.flat().reduce((a, p) => a.add(p), new T.Vector3()).multiplyScalar(1 / cell.faces.flat().length);
    cell.faces.forEach(f => { for (let i = 1; i < f.length - 1; i++) [f[0], f[i], f[i + 1]].forEach(p => pos.push(p.x - c.x, p.y - c.y, p.z - c.z)); });
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.computeVertexNormals();
    return { g, c };
  }
  const debris = [];
  W.fracture = function (world, obj, n, colour) {
    if (!obj) return;
    obj.updateMatrixWorld(true);
    const box = new T.Box3().setFromObject(obj); if (box.isEmpty()) return;
    const size = box.getSize(new T.Vector3()); if (size.length() > 400) return;
    let col = colour; if (col === undefined) obj.traverse(o => { if (col === undefined && o.isMesh && o.material && o.material.color) col = o.material.color.getHex(); });
    const mat = new T.MeshStandardMaterial({ color: new T.Color(col || 0x555555).multiplyScalar(0.55), roughness: 0.9, metalness: 0.2, flatShading: true });
    const cells = W.voronoiCells(box, n || Math.max(6, Math.min(14, Math.round(size.length() / 3))));
    const ctr = box.getCenter(new T.Vector3());
    cells.forEach(cell => {
      const { g, c } = cellGeometry(cell);
      const m = new T.Mesh(g, mat); m.position.copy(c); m.castShadow = true; world.scene.add(m);
      const out = c.clone().sub(ctr).normalize();
      debris.push({ m, world, v: out.multiplyScalar(rnd(8, 22)).add(new T.Vector3(0, rnd(8, 20), 0)), w: new T.Vector3(rnd(-6, 6), rnd(-6, 6), rnd(-6, 6)), t: 0, rest: false, r: g.boundingSphere ? g.boundingSphere.radius : 1 });
    });
    if (debris.length > 160) debris.splice(0, debris.length - 160).forEach(d => { d.world.scene.remove(d.m); d.m.geometry.dispose(); });
  };
  function updateDebris(dt) {
    for (let i = debris.length - 1; i >= 0; i--) {
      const d = debris[i]; d.t += dt;
      if (!d.rest) {
        d.v.y -= 9.81 * dt; d.m.position.addScaledVector(d.v, dt);
        d.m.rotation.x += d.w.x * dt; d.m.rotation.y += d.w.y * dt; d.m.rotation.z += d.w.z * dt;
        const gh = Math.max(0, W.terrainHeight(d.m.position.x, d.m.position.z)) + (d.r || 1) * 0.4;
        if (d.m.position.y < gh) { d.m.position.y = gh; d.v.y = -d.v.y * 0.3; d.v.x *= 0.5; d.v.z *= 0.5; d.w.multiplyScalar(0.5); if (Math.abs(d.v.y) < 1.5) d.rest = true; if (Math.random() < 0.5) d.world.puff(d.m.position.clone(), 0x7a6e5c, 2, 1.5); }
      }
      if (d.t > 40) { d.world.scene.remove(d.m); d.m.geometry.dispose(); debris.splice(i, 1); }
    }
  }

  // =====================================================================
  //  AIRCRAFT SURFACE DETAIL: panel lines and rivets as a bump (normal) map in the aircraft's own
  //  frame, a roughness map from wear and grime, and a Fresnel rim light when backlit
  // =====================================================================
  const DET_V_DECL = '\nvarying vec3 vPnl;\n';
  const DET_V = '\nvPnl = position * length(modelMatrix[0].xyz);\n';
  const DET_F_DECL = `
varying vec3 vPnl; uniform float uPanel; float uRiv = 1.0;
float pnlLine(float x, float w) { float f = abs(fract(x) - 0.5); return smoothstep(0.5 - w, 0.5, f); }
float pnlH(vec3 p) {
  vec3 q = p / vec3(1.05, 0.62, 0.85);
  float lx = pnlLine(q.x + 0.31 * floor(q.z), 0.018), lz = pnlLine(q.z, 0.015), ly = pnlLine(q.y + 0.27 * floor(q.x), 0.016);
  float line = max(max(lx, lz), ly * 0.7);
  // rivet rows just inside each panel line
  vec3 r = p / 0.09; float riv = smoothstep(0.32, 0.0, length(fract(r.xz) - 0.5)) * max(pnlLine(q.z + 0.06, 0.02), pnlLine(q.x + 0.06, 0.02));
  return -line * 0.8 + riv * 0.25 * uRiv;
}
float pnlGrime(vec3 p) { return fract(sin(dot(floor(p / vec3(1.05, 0.62, 0.85)), vec3(12.9898, 78.233, 37.719))) * 43758.5453); }
`;
  const DET_NORMAL = `
  if (uPanel > 0.0) {
    float vd0 = length(vViewPosition);
    uRiv = 1.0 - smoothstep(4.0, 10.0, vd0);
    // bump height in metres: panel seams about 3 mm deep
    float hgt = pnlH(vPnl) * 0.003;
    vec3 sX = dFdx(-vViewPosition), sY = dFdy(-vViewPosition);
    vec3 R1 = cross(sY, normal), R2 = cross(normal, sX); float det = dot(sX, R1);
    vec3 grad = sign(det) * (dFdx(hgt) * R1 + dFdy(hgt) * R2);
    float fade = 1.0 - smoothstep(12.0, 60.0, vd0);
    vec3 nb = normalize(abs(det) * normal - grad * fade * uPanel);
    // never tilt the normal more than ~25 degrees: keeps aliasing from turning pixels black
    normal = dot(nb, normal) > 0.9 ? nb : normalize(mix(normal, nb, 0.3));
  }`;
  const DET_ROUGH = `
  if (uPanel > 0.0) { float gr = pnlGrime(vPnl); float ln = -min(pnlH(vPnl), 0.0); roughnessFactor = clamp(roughnessFactor + (gr - 0.5) * 0.18 + ln * 0.25, 0.04, 1.0); }`;
  const DET_COLOR = `
  if (uPanel > 0.0) { float gr = pnlGrime(vPnl); float ln = -min(pnlH(vPnl), 0.0); diffuseColor.rgb *= (1.0 - ln * 0.22 * (1.0 - smoothstep(30.0, 160.0, length(vViewPosition)))) * (0.94 + gr * 0.1); }`;
  const DET_RIM = `
  if (uPanel > 0.0) {
    vec3 vd = normalize(vViewPosition);
    vec3 sv = normalize((viewMatrix * vec4(uSunDir, 0.0)).xyz);
    float fr = pow(1.0 - clamp(dot(normal, vd), 0.0, 1.0), 4.0);
    float back = smoothstep(0.0, 0.7, dot(-vd, sv));
    outgoingLight += uSunE * fr * back * 0.035 * uPanel;
  }`;
  function detailMaterial(m) {
    if (!m || m.userData.pnl || !(m.isMeshStandardMaterial || m.isMeshPhysicalMaterial) || m.transparent) return;
    const nm = (m.name || '').toLowerCase(); if (/glass|canopy|cockpit|interior|pilot|seat|hud|screen|tyre|tire|wheel/.test(nm)) return;
    m.userData.pnl = true;
    const base = Object.prototype.hasOwnProperty.call(m, 'onBeforeCompile') ? m.onBeforeCompile : T.Material.prototype.onBeforeCompile;
    m.onBeforeCompile = function (shader, r) {
      base.call(this, shader, r);
      shader.uniforms.uPanel = W.GFX.uPanel;
      shader.uniforms.uSunDir = W.ATM.U.uSunDir; shader.uniforms.uSunE = W.ATM.U.uSunE;
      shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>' + DET_V_DECL).replace('#include <begin_vertex>', '#include <begin_vertex>' + DET_V);
      let f = shader.fragmentShader.replace('#include <common>', '#include <common>' + DET_F_DECL);
      if (f.indexOf('uniform vec3 uSunDir;') < 0) f = f.replace('#include <common>', '#include <common>\nuniform vec3 uSunDir; uniform vec3 uSunE;');
      f = f.replace('#include <color_fragment>', '#include <color_fragment>' + DET_COLOR)
        .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>' + DET_ROUGH)
        .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>' + DET_NORMAL)
        .replace('#include <opaque_fragment>', DET_RIM + '\n#include <opaque_fragment>');
      shader.fragmentShader = f;
    };
    const key = Object.prototype.hasOwnProperty.call(m, 'customProgramCacheKey') ? m.customProgramCacheKey : T.Material.prototype.customProgramCacheKey;
    m.customProgramCacheKey = function () { return key.call(this) + 'pnl'; };
    m.needsUpdate = true;
  }
  {
    const orig = W.buildAircraft;
    W.buildAircraft = function (ac, ins) {
      const g = orig(ac, ins);
      const skip = new Set(); [g.userData.genPit, g.userData.cockpit].forEach(p => { if (p && p.traverse) p.traverse(o => skip.add(o)); });
      g.traverse(o => { if (o.isMesh && !skip.has(o) && (o.renderOrder || 0) < 900) (Array.isArray(o.material) ? o.material : [o.material]).forEach(detailMaterial); });
      return g;
    };
  }

  // =====================================================================
  //  BILLBOARD IMPOSTORS AND LEVEL OF DETAIL FOR AIRCRAFT
  // =====================================================================
  let impMat = null;
  function impostorSprite() {
    if (!impMat) {
      const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d');
      // a small grey jet silhouette seen from above and the side blended into a soft dot
      g.fillStyle = 'rgba(70,74,80,1)'; g.beginPath(); g.moveTo(32, 10); g.lineTo(36, 30); g.lineTo(58, 40); g.lineTo(36, 40); g.lineTo(35, 52); g.lineTo(42, 56); g.lineTo(22, 56); g.lineTo(29, 52); g.lineTo(28, 40); g.lineTo(6, 40); g.lineTo(28, 30); g.closePath(); g.fill();
      const t = new T.CanvasTexture(c);
      impMat = new T.SpriteMaterial({ map: t, transparent: true, depthWrite: false, fog: false });
    }
    const s = new T.Sprite(impMat); s.visible = false; return s;
  }
  function lodUpdate(f, cam) {
    f.ais.forEach(a => {
      if (!a.model) return;
      const d = a.pos.distanceTo(cam);
      const L = a.model.userData.length || 15;
      if (!a.imp) { a.imp = impostorSprite(); f.world.scene.add(a.imp); }
      const far = d > 9000, alive = a.alive !== false && a.model.parent;
      // beyond 9 km the model is a few pixels: draw a sprite instead; beyond 60 km nothing
      a.model.visible = alive && !far && !a.occluded;
      a.imp.visible = alive && far && d < 60000 && !a.occluded;
      if (a.imp.visible) { a.imp.position.copy(a.pos); const s = Math.max(L * 1.2, d * 0.0016); a.imp.scale.set(s, s, 1); }
      // nearer than that, fine details (gear, missiles, small parts) drop out with distance
      if (!far && a.model.userData.lodParts) a.model.userData.lodParts.forEach(p => { p.visible = d < 2500; });
    });
  }
  function markLodParts(model) {
    if (model.userData.lodParts) return;
    const parts = [];
    model.traverse(o => { if (o.isMesh && o.geometry) { if (!o.geometry.boundingSphere) o.geometry.computeBoundingSphere(); const r = o.geometry.boundingSphere ? o.geometry.boundingSphere.radius * o.getWorldScale(new T.Vector3()).x : 99; if (r < 0.6) parts.push(o); } });
    model.userData.lodParts = parts;
  }

  // =====================================================================
  //  TERRAIN OCCLUSION CULLING: objects hidden behind a ridge are not drawn
  // =====================================================================
  function hiddenByTerrain(from, to) {
    const d = from.distanceTo(to); if (d < 2500) return false;
    const n = Math.min(24, Math.ceil(d / 1500));
    for (let i = 1; i < n; i++) {
      const k = i / n, x = from.x + (to.x - from.x) * k, z = from.z + (to.z - from.z) * k, y = from.y + (to.y - from.y) * k;
      if (W.terrainHeight(x, z) > y + 40) return true;
    }
    return false;
  }
  function occlusion(f, cam) {
    f._occT = (f._occT || 0) - 1; if (f._occT > 0) return; f._occT = 8; // every 8 frames
    f.ais.forEach(a => { a.occluded = hiddenByTerrain(cam, a.pos); });
    (f.targets || []).forEach(t => { if (t.mesh) { const h = hiddenByTerrain(cam, t.pos); if (t.alive) t.mesh.visible = !h; } });
    const tw = f.world.towns;
    if (tw && tw.built) for (const [, g] of tw.built) { if (!g.userData.c) { const b = new T.Box3().setFromObject(g); if (b.isEmpty()) continue; g.userData.c = b.getCenter(new T.Vector3()); g.userData.c.y = b.max.y; } g.visible = !hiddenByTerrain(cam, g.userData.c); }
  }

  // =====================================================================
  //  BATCHING: static airbase meshes sharing a material are merged into one draw call
  // =====================================================================
  function mergeStatic(world) {
    if (world._batched) return; world._batched = true;
    const groups = new Map(), drop = [];
    (world.cars || []).forEach(c => { if (c.mesh) c.mesh.userData.noBatch = true; });
    if (world.carrier && world.carrier.wake) world.carrier.wake.userData.noBatch = true;
    (world.papi || []).forEach(m => { m.userData.noBatch = true; });
    world.scene.children.forEach(o => {
      if (!o.isMesh || o.userData.noBatch || !o.material || Array.isArray(o.material) || o.material.transparent || o.isInstancedMesh || o.isSkinnedMesh) return;
      if (!o.geometry || !o.geometry.attributes.position || o.geometry.attributes.uv === undefined) return;
      if (o === world.terrain || o.matrixAutoUpdate === false) return;
      const key = o.material.uuid; if (!groups.has(key)) groups.set(key, []); groups.get(key).push(o);
    });
    let merged = 0;
    groups.forEach(list => {
      if (list.length < 4) return;
      const P = [], N = [], U = [];
      list.forEach(o => {
        o.updateMatrixWorld(true);
        const g = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone(); g.applyMatrix4(o.matrixWorld);
        if (!g.attributes.normal) g.computeVertexNormals();
        P.push(g.attributes.position.array); N.push(g.attributes.normal.array); U.push(g.attributes.uv ? g.attributes.uv.array : new Float32Array(g.attributes.position.count * 2));
        g.dispose();
      });
      const cat = arrs => { const n = arrs.reduce((s, a) => s + a.length, 0), out = new Float32Array(n); let o = 0; arrs.forEach(a => { out.set(a, o); o += a.length; }); return out; };
      const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(cat(P), 3)); g.setAttribute('normal', new T.BufferAttribute(cat(N), 3)); g.setAttribute('uv', new T.BufferAttribute(cat(U), 2));
      g.computeBoundingSphere();
      const m = new T.Mesh(g, list[0].material); m.castShadow = list.some(o => o.castShadow); m.receiveShadow = list.some(o => o.receiveShadow); m.userData.noBatch = true;
      list.forEach(o => { drop.push(o); }); world.scene.add(m); merged += list.length;
    });
    drop.forEach(o => world.scene.remove(o));
    world.batchedCount = merged;
  }
  // instanced trees: give each tile a real bounding sphere so whole tiles are frustum-culled
  function cullTrees(world) {
    const d = world.decor; if (!d || !d.chunks) return;
    for (const grp of d.chunks.values()) {
      if (!grp || grp.userData.culled) continue; grp.userData.culled = true;
      grp.children.forEach(m => { if (m.isInstancedMesh && m.computeBoundingSphere) { m.computeBoundingSphere(); m.frustumCulled = true; } });
    }
  }

  // =====================================================================
  //  BAKED LIGHT POOLS: target lights at night become a glow painted on the ground
  // =====================================================================
  let poolMat = null;
  function lightPool(r, col) {
    if (!poolMat) {
      const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d');
      const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.35, 'rgba(255,255,255,0.45)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
      poolMat = new T.MeshBasicMaterial({ map: new T.CanvasTexture(c), transparent: true, depthWrite: false, blending: T.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -4 });
    }
    const m = new T.Mesh(new T.PlaneGeometry(r * 2, r * 2), poolMat.clone()); m.material.color.set(col).multiplyScalar(2.5); m.rotation.x = -Math.PI / 2; m.position.y = 0.3; return m;
  }
  {
    const orig = W.makeTarget;
    W.makeTarget = function (kind, nightGlow) {
      const g = orig(kind, false);
      g.traverse(o => { if (o.isMesh && !(o.material && o.material.transparent)) { o.castShadow = true; o.receiveShadow = true; } });
      if (nightGlow) { const p = lightPool(60, 0xff8844); g.add(p); const b = new T.Mesh(new T.SphereGeometry(0.6, 8, 6), new T.MeshBasicMaterial({ color: new T.Color(0xffb070).multiplyScalar(30) })); b.position.y = 8; g.add(b); }
      return g;
    };
  }

  // =====================================================================
  //  BUOYANCY: ships ride the same swell as the water shader
  // =====================================================================
  function seaWaves(world) {
    const sh = world.terrain && world.terrain.shared; const w = sh && sh.uWind ? sh.uWind.value : { z: 0.6, w: 0.3 };
    return { dir: w.z, rough: w.w };
  }
  W.waveAt = function (world, x, z, t) {
    const S = seaWaves(world); let h = 0, sx = 0, sz = 0;
    for (let i = 0; i < 6; i++) {
      const a = S.dir + (i - 2.5) * 0.42, dx = Math.cos(a), dz = Math.sin(a);
      const lambda = 110 / (1 + i * 0.75), k = 2 * Math.PI / lambda, amp = (0.12 + S.rough * 0.45) / (1 + i * 0.75);
      const ph = (x * dx + z * dz) * k - t * Math.sqrt(9.81 * k) + i * 1.7;
      h += amp * Math.sin(ph); sx += amp * k * dx * Math.cos(ph); sz += amp * k * dz * Math.cos(ph);
    }
    return { h, sx, sz };
  };
  function buoyancy(world, t) {
    const C = world.carrier; if (!C) return;
    // a long hull averages the short waves: sample bow, stern and both sides
    const L = C.cfg.length * 0.45, B = C.cfg.beam * 0.45, p = C.pos;
    const f = W.waveAt(world, p.x, p.z - L, t), a = W.waveAt(world, p.x, p.z + L, t), l = W.waveAt(world, p.x - B, p.z, t), r = W.waveAt(world, p.x + B, p.z, t);
    const swell = 0.4 + seaWaves(world).rough * 1.6; // long ocean swell the short waves ride on
    const sw = Math.sin(t * 0.55) * swell * 0.6, sp = Math.sin(t * 0.37 + 1) * 0.006 * swell, sr = Math.sin(t * 0.29 + 2) * 0.01 * swell;
    const heave = (f.h + a.h + l.h + r.h) * 0.25 * 0.5 + sw;
    const pitch = Math.atan2(f.h - a.h, 2 * L) * 0.5 + sp, roll = Math.atan2(l.h - r.h, 2 * B) * 0.5 + sr;
    C.heave = heave; C.pitch = pitch; C.roll = roll;
    C.mesh.position.y = heave; C.mesh.rotation.set(pitch, C.mesh.rotation.y, roll);
    C.deckH = 18 + heave;
  }
  // the deck height under a point follows pitch and roll too
  {
    const sa = W.World.prototype.surfaceAt;
    W.World.prototype.surfaceAt = function (x, z) {
      const s = sa.call(this, x, z);
      if (s.type === 'deck' && this.carrier && this.carrier.pitch !== undefined) { const C = this.carrier, l = C.local(x, z); s.h += -l.z * Math.tan(C.pitch) - l.x * Math.tan(C.roll); }
      return s;
    };
  }

  // =====================================================================
  //  PLANAR REFLECTION OF THE SEA
  // =====================================================================
  const reflCam = new T.PerspectiveCamera();
  function reflection(f) {
    const R = f.renderer, cam = f.camera, w = f.world, sh = w.terrain.shared;
    const want = f.settings.quality === 'high' && (f.degrade || 0) < 3 && f.settings.reflections !== false && cam.position.y < 3500 && cam.position.y > 0;
    if (!want) { sh.uReflOn.value = 0; return; }
    // only when there is sea near the camera or ahead
    f._reflT = (f._reflT || 0) + 1;
    if (f._reflT % 30 === 1) { const fw = new T.Vector3(0, 0, -1).applyQuaternion(cam.quaternion); f._seaNear = [0, 2000, 6000, 12000].some(d => W.terrainHeight(cam.position.x + fw.x * d, cam.position.z + fw.z * d) < 0); }
    if (!f._seaNear) { sh.uReflOn.value = 0; return; }
    if (f._reflT % 2 === 0 && sh.uReflOn.value) return; // every second frame
    const size = R.getSize(new T.Vector2()), k = 0.35, rw = Math.max(64, Math.round(size.x * k)), rh = Math.max(64, Math.round(size.y * k));
    if (!f._reflRT || f._reflRT.width !== rw || f._reflRT.height !== rh) { if (f._reflRT) f._reflRT.dispose(); f._reflRT = new T.WebGLRenderTarget(rw, rh, { type: T.HalfFloatType }); }
    cam.updateMatrixWorld();
    reflCam.copy(cam);
    const pos = cam.position.clone(); pos.y = -pos.y;
    const fwd = new T.Vector3(0, 0, -1).applyQuaternion(cam.quaternion), up = new T.Vector3(0, 1, 0).applyQuaternion(cam.quaternion);
    fwd.y = -fwd.y; up.y = -up.y;
    reflCam.position.copy(pos); reflCam.up.copy(up); reflCam.lookAt(pos.clone().add(fwd)); reflCam.updateMatrixWorld(); reflCam.projectionMatrix.copy(cam.projectionMatrix); reflCam.projectionMatrixInverse.copy(cam.projectionMatrixInverse);
    sh.uReflPass.value = 1; sh.uReflOn.value = 0;
    const parts = w.gpuParts ? w.gpuParts.sets.map(S => S.pts) : [];
    parts.forEach(p => p.visible = false);
    const au = R.shadowMap.autoUpdate; R.shadowMap.autoUpdate = false;
    R.setRenderTarget(f._reflRT); R.clear(); R.render(w.scene, reflCam); R.setRenderTarget(null);
    R.shadowMap.autoUpdate = au;
    parts.forEach(p => p.visible = true);
    sh.uReflPass.value = 0; sh.uReflOn.value = 1; sh.tRefl.value = f._reflRT.texture;
    sh.uReflVP.value.multiplyMatrices(reflCam.projectionMatrix, reflCam.matrixWorldInverse);
  }

  // =====================================================================
  //  DRIVER
  // =====================================================================
  W.GFX = {
    uPanel: { value: 1 },
    start(f) {
      this.lt = null;
      if (f.world.gpuParts) { f.world.gpuParts.dispose(); f.world.gpuParts = null; }
      parts(f.world);
      if (f.rain) { f.rain.dispose(); f.rain = null; }
      f.rain = new Rain(f.world.scene, f.settings.quality === 'low' ? 1500 : 4000);
      this.uPanel.value = f.settings.quality === 'low' ? 0 : 1;
      try { mergeStatic(f.world); } catch (e) { console.error('batch', e); }
      if (f.plane) markLodParts(f.plane.model);
    },
    beforeRender(f) {
      const dt = Math.min(0.1, f._gfxDt || 1 / 60), w = f.world, cam = f.camera.position;
      try {
        if (w.gpuParts) w.gpuParts.update(dt, f.camera, f.renderer.getSize(new T.Vector2()).y * (f.renderScale || 1));
        updateDebris(dt); flashes(w, dt);
        buoyancy(w, w.gpuParts ? w.gpuParts.time : 0);
        cullTrees(w);
        if (f.ais) { occlusion(f, cam); lodUpdate(f, cam); }
        // rain: drops everywhere below the cloud base in rain and storms
        const wx = w.atm.weather || W.WEATHER[w.atm.weatherKey] || {};
        if (f.rain) { const rel = new T.Vector3(0, -9, 0).sub(f.plane ? f.plane.vel : new T.Vector3()); f.rain.update(dt, rel, wx.rain && cam.y < 4200 ? Math.min(1, wx.rain) : 0); }
        w.terrain.shared.uWet.value += (((wx.rain ? 1 : 0) - w.terrain.shared.uWet.value) * dt * 0.05);
        { const SN = f.season || W.SEASON; w.terrain.shared.uWinter.value = SN.winter; if (w.terrain.shared.uAutumn) w.terrain.shared.uAutumn.value = SN.autumn; if (W.TreeLib && W.TreeLib.uFrost) W.TreeLib.uFrost.value = SN.winter; if (W.FX) W.FX.winter = SN.winter > 0.4; }
        if (f.ended === false || f.ended === undefined || true) {
          // fractal lightning when the storm flashes
          if (wx.lightning && (f.flash || 0) > 0.8 && !this.lt) this.lt = bolt(w, cam);
          if (this.lt) { const L = this.lt; L.t += dt; const fl = Math.random() < 0.6 ? 1 : 0.3; L.mesh.material.opacity = fl * (1 - L.t / L.life); L.fl.intensity = 4e8 * fl * (1 - L.t / L.life); if (L.t > L.life) { w.scene.remove(L.mesh); L.fl.intensity = 0; L.mesh.geometry.dispose(); L.mesh.material.dispose(); this.lt = null; } }
        }
        reflection(f);
        f._gfxDbg = { refl: w.terrain.shared.uReflOn.value, sea: f._seaNear, y: cam.y };
      } catch (e) { if (!this.warned) { this.warned = true; console.error('GFX', e); } }
    },
    stop(f) { if (f.rain) { f.rain.dispose(); f.rain = null; } debris.splice(0).forEach(d => { d.world.scene.remove(d.m); }); if (this.lt) { f.world.scene.remove(this.lt.mesh); this.lt.fl.intensity = 0; this.lt = null; } }
  };
})();

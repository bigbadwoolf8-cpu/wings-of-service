// Aircraft effects: wingtip vortex ribbons, afterburner plume with shock diamonds, and the
// transonic vapour cone.
'use strict';
(function () {
  const W = window.WOS;
  const T = THREE;
  const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  const A = () => W.ATM.U;

  // ---------------- afterburner plume with shock diamonds ----------------
  // A tapered open tube along +Z (aft). The fragment shader treats it as a glowing volume:
  // a blue core at the nozzle turning orange, and a row of evenly spaced diamonds that fade downstream.
  const PLUME_V = `
#include <common>
#include <logdepthbuf_pars_vertex>
uniform float uLen; uniform float uR; uniform float uCurv;
varying float vT; varying float vRim; varying float vAng;
void main() {
  float t = position.z; // 0 at the nozzle, 1 at the tail of the plume
  vec3 p = vec3(position.xy * uR * mix(0.92, 0.45, t) * (1.0 + 0.12 * sin(t * 3.14159)), t * uLen);
  vec4 wp = modelMatrix * vec4(p, 1.0);
  vec3 n = normalize(mat3(modelMatrix) * vec3(position.xy, 0.0));
  vec3 v = normalize(cameraPosition - wp.xyz);
  vRim = abs(dot(n, v)); vT = t; vAng = atan(position.y, position.x);
  vec2 dd = wp.xz - cameraPosition.xz; wp.y -= dot(dd, dd) * uCurv;
  gl_Position = projectionMatrix * viewMatrix * wp;
  #include <logdepthbuf_vertex>
}`;
  const PLUME_F = `
#include <common>
#include <logdepthbuf_pars_fragment>
uniform float uAB; uniform float uLen; uniform float uR; uniform float uTime; uniform float uSpacing; uniform float uGlow;
uniform float uInvExp; uniform float uNight;
varying float vT; varying float vRim; varying float vAng;
void main() {
  #include <logdepthbuf_fragment>
  float x = vT * uLen;
  // brightness is authored for the screen (divided by the camera exposure below), so a lit burner
  // reads as a flame in daylight instead of a white blob; both faces of the tube add up
  float face = gl_FrontFacing ? 1.0 : 0.6;
  float core = 0.25 + 0.75 * pow(vRim, 1.3);
  // flame body: yellow-white at the nozzle, orange, then a fading red-violet tail
  vec3 c0 = vec3(1.0, 0.66, 0.32), c1 = vec3(1.0, 0.38, 0.1), c2 = vec3(0.6, 0.15, 0.25);
  vec3 hue = mix(c0, c1, smoothstep(0.0, 0.3, vT)); hue = mix(hue, c2, smoothstep(0.35, 0.85, vT));
  float body = exp(-vT * 1.7) * core;
  vec3 col = hue * body * 1.25;
  // a short blue-pink mach disc just aft of the nozzle at low power
  col += vec3(0.35, 0.4, 1.0) * exp(-vT * 18.0) * core * 0.4 * (1.0 - 0.5 * uAB);
  // shock diamonds: small bright cells at regular spacing, weaker downstream
  float s = x / uSpacing - 0.55;
  float n = floor(s + 0.5);
  float f = abs(s - n) * 2.0; // 0 at a cell centre, 1 between cells
  float cell = pow(max(0.0, 1.0 - f * 2.2), 2.0) * step(0.0, n) * exp(-n * 0.55);
  col += vec3(1.0, 0.72, 0.38) * cell * pow(vRim, 3.0) * 0.75;
  // flicker
  col *= 0.88 + 0.12 * sin(uTime * 61.0 + vAng * 3.0 + x * 0.7);
  float fade = smoothstep(1.0, 0.7, vT) * smoothstep(0.0, 0.03, vT);
  float k = uAB * fade * face * (1.0 + 0.8 * uNight) * uGlow / 7.0;
  gl_FragColor = vec4(min(col * k, vec3(1.15)) * uInvExp, 1.0);
}`;
  let plumeGeo = null;
  function geo() {
    if (plumeGeo) return plumeGeo;
    const seg = 24, rings = 40, pos = [], idx = [];
    for (let j = 0; j <= rings; j++) for (let i = 0; i <= seg; i++) { const a = i / seg * Math.PI * 2; pos.push(Math.cos(a), Math.sin(a), j / rings); }
    for (let j = 0; j < rings; j++) for (let i = 0; i < seg; i++) { const a = j * (seg + 1) + i, b = a + 1, c = a + seg + 1, d = c + 1; idx.push(a, c, b, b, c, d); }
    plumeGeo = new T.BufferGeometry(); plumeGeo.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); plumeGeo.setIndex(idx);
    plumeGeo.boundingSphere = new T.Sphere(new T.Vector3(0, 0, 5), 30);
    return plumeGeo;
  }
  W.makePlume = function (r) {
    const mat = new T.ShaderMaterial({
      uniforms: { uAB: { value: 0 }, uLen: { value: r * 10 }, uR: { value: r }, uTime: A().uTime, uSpacing: { value: r * 1.7 }, uGlow: { value: 7 }, uCurv: A().uCurv, uInvExp: A().uInvExp, uNight: A().uNight },
      vertexShader: PLUME_V, fragmentShader: PLUME_F, transparent: true, depthWrite: false, blending: T.AdditiveBlending, side: T.DoubleSide,
    });
    const m = new T.Mesh(geo(), mat); m.frustumCulled = false; m.renderOrder = 8;
    return m;
  };
  // stage 0..1 of afterburner: length, brightness and diamond spacing follow it
  W.setPlume = function (fg, stage, mach, alt) {
    const m = fg.children[0]; if (!m || !m.material || !m.material.uniforms) return;
    const u = m.material.uniforms, r = fg.userData.r || 0.5;
    u.uAB.value = stage;
    u.uLen.value = r * (5 + 11 * stage);
    // the jet is more under-expanded at full reheat and at altitude: cells stretch out
    u.uSpacing.value = r * (1.35 + 0.6 * stage) * (1 + 0.25 * smooth(0, 12000, alt));
    u.uGlow.value = 5 + 2 * stage;
  };

  // ---------------- wingtip vortex ribbons ----------------
  const RIB_V = `
#include <common>
#include <logdepthbuf_pars_vertex>
${W.ATM.GLSL}
attribute float aAlpha; attribute float aSide;
varying float vAlpha; varying float vSide; varying vec3 vTr; varying vec3 vSc; varying float vH;
void main() {
  vec4 wp = modelMatrix * vec4(position, 1.0);
  // fade where the trail passes close to the camera so it never sweeps across the screen
  vAlpha = aAlpha * smoothstep(12.0, 45.0, length(wp.xyz - cameraPosition)); vSide = aSide; vH = wp.y;
  atmAP(cameraPosition, wp.xyz, vTr, vSc);
  vec2 dd = wp.xz - cameraPosition.xz; wp.y -= dot(dd, dd) * uCurv;
  gl_Position = projectionMatrix * viewMatrix * wp;
  #include <logdepthbuf_vertex>
}`;
  const RIB_F = `
#include <common>
#include <logdepthbuf_pars_fragment>
${W.ATM.GLSL}
uniform vec3 uSkyIrr;
varying float vAlpha; varying float vSide; varying vec3 vTr; varying vec3 vSc; varying float vH;
void main() {
  #include <logdepthbuf_fragment>
  float e = 1.0 - abs(vSide); e = e * e * (3.0 - 2.0 * e);
  float a = vAlpha * e;
  if (a < 0.003) discard;
  vec3 sunL = uSunE * atmSunT(max(vH, 0.0), uSunDir.y);
  vec3 col = 0.85 / 3.14159 * (sunL * (0.35 + 0.65 * max(uSunDir.y, 0.0)) + uSkyIrr * 1.2);
  gl_FragColor = vec4(col * vTr + vSc, a);
}`;
  const NPTS = 44, EMIT = 0.02;
  class Ribbons {
    constructor(scene) {
      this.scene = scene;
      const n = NPTS * 2 * 2; // 2 trails x 2 vertices per point
      this.pos = new Float32Array(n * 3); this.alpha = new Float32Array(n); this.side = new Float32Array(n);
      const g = new T.BufferGeometry();
      g.setAttribute('position', new T.BufferAttribute(this.pos, 3).setUsage(T.DynamicDrawUsage));
      g.setAttribute('aAlpha', new T.BufferAttribute(this.alpha, 1).setUsage(T.DynamicDrawUsage));
      g.setAttribute('aSide', new T.BufferAttribute(this.side, 1));
      const idx = [];
      for (let t = 0; t < 2; t++) for (let i = 0; i < NPTS - 1; i++) { const a = (t * NPTS + i) * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
      g.setIndex(idx);
      for (let i = 0; i < n; i++) this.side[i] = i % 2 ? 1 : -1;
      this.mat = new T.ShaderMaterial({ uniforms: Object.assign({}, A()), vertexShader: RIB_V, fragmentShader: RIB_F, transparent: true, depthWrite: false, side: T.DoubleSide });
      this.mesh = new T.Mesh(g, this.mat); this.mesh.frustumCulled = false; this.mesh.renderOrder = 7;
      scene.add(this.mesh);
      this.trails = [[], []]; this.acc = 0; this.geo = g;
    }
    // tipsW: world positions of the two tips; k: condensation strength 0..1
    update(dt, tipsW, k, cam, alive) {
      this.acc += dt;
      if (this.acc >= EMIT) {
        this.acc = 0;
        for (let t = 0; t < 2; t++) { const tr = this.trails[t]; tr.unshift({ p: tipsW[t].clone(), k: alive ? k * (0.6 + 0.4 * Math.random()) : 0, age: 0 }); if (tr.length > NPTS) tr.pop(); }
      }
      const P = this.pos, Al = this.alpha;
      const tmp = new T.Vector3(), dir = new T.Vector3(), side = new T.Vector3();
      let any = false;
      for (let t = 0; t < 2; t++) {
        const tr = this.trails[t];
        for (let i = 0; i < NPTS; i++) {
          const o = (t * NPTS + i) * 2;
          const q = tr[Math.min(i, tr.length - 1)];
          if (!q || i >= tr.length) { const h = tipsW[t]; P[o * 3] = P[o * 3 + 3] = h.x; P[o * 3 + 1] = P[o * 3 + 4] = h.y; P[o * 3 + 2] = P[o * 3 + 5] = h.z; Al[o] = Al[o + 1] = 0; continue; }
          const head = i === 0 ? tipsW[t] : q.p;
          const nb = tr[Math.min(i + 1, tr.length - 1)] || q, pb = i === 0 ? tipsW[t] : tr[i - 1].p;
          dir.copy(pb).sub(nb.p); if (dir.lengthSq() < 1e-6) dir.set(0, 0, 1); dir.normalize();
          tmp.copy(head).sub(cam); side.crossVectors(dir, tmp).normalize();
          const age = i * EMIT + this.acc, w = 0.1 + age * 0.32;
          P[o * 3] = head.x + side.x * w; P[o * 3 + 1] = head.y + side.y * w; P[o * 3 + 2] = head.z + side.z * w;
          P[o * 3 + 3] = head.x - side.x * w; P[o * 3 + 4] = head.y - side.y * w; P[o * 3 + 5] = head.z - side.z * w;
          const life = 1 - i / (NPTS - 1);
          const a = (i >= tr.length ? 0 : q.k) * life * life * 0.42 * (i === 0 ? 0.5 : 1);
          Al[o] = Al[o + 1] = a; if (a > 0.003) any = true;
        }
      }
      this.mesh.visible = any;
      if (any) { this.geo.attributes.position.needsUpdate = true; this.geo.attributes.aAlpha.needsUpdate = true; }
    }
    dispose() { this.scene.remove(this.mesh); this.geo.dispose(); this.mat.dispose(); }
  }

  // ---------------- transonic vapour cone ----------------
  const CONE_V = `
#include <common>
#include <logdepthbuf_pars_vertex>
uniform float uCurv;
varying vec2 vUv; varying float vRim; varying vec3 vW;
void main() {
  vUv = uv;
  vec4 wp = modelMatrix * vec4(position, 1.0); vW = wp.xyz;
  vec3 n = normalize(mat3(modelMatrix) * normal);
  vRim = abs(dot(n, normalize(cameraPosition - wp.xyz)));
  vec2 dd = wp.xz - cameraPosition.xz; wp.y -= dot(dd, dd) * uCurv;
  gl_Position = projectionMatrix * viewMatrix * wp;
  #include <logdepthbuf_vertex>
}`;
  const CONE_F = `
#include <common>
#include <logdepthbuf_pars_fragment>
${W.ATM.GLSL}
uniform float uI; uniform float uTime; uniform sampler2D tNoise; uniform vec3 uSkyIrr;
varying vec2 vUv; varying float vRim; varying vec3 vW;
void main() {
  #include <logdepthbuf_fragment>
  // u: around the fuselage, v: 0 at the sharp front shock, 1 at the soft trailing edge
  float n1 = texture2D(tNoise, vec2(vUv.x * 3.0, vUv.y * 0.6 - uTime * 2.7)).a;
  float n2 = texture2D(tNoise, vec2(vUv.x * 9.0 + 0.3, vUv.y * 1.7 - uTime * 5.3)).a;
  float dens = smoothstep(0.0, 0.06, vUv.y) * pow(1.0 - vUv.y, 1.6) * (0.45 + 0.9 * n1 * n2 * 1.6);
  float a = dens * uI * (0.35 + 0.65 * (1.0 - vRim * vRim));
  if (a < 0.004) discard;
  vec3 sunL = uSunE * atmSunT(max(vW.y, 0.0), uSunDir.y);
  vec3 col = 0.9 / 3.14159 * (sunL * (0.4 + 0.6 * max(uSunDir.y, 0.0)) + uSkyIrr * 1.3);
  gl_FragColor = vec4(col, clamp(a, 0.0, 0.9));
}`;
  function coneGeo() {
    // bell-shaped shell, apex forward (-Z), opening aft
    const pts = [];
    for (let i = 0; i <= 24; i++) { const t = i / 24; pts.push(new T.Vector2(0.22 + 0.78 * Math.pow(t, 0.55), t * 0.55)); }
    const g = new T.LatheGeometry(pts, 40); g.rotateX(Math.PI / 2); // lathe axis Y -> Z
    return g;
  }
  class VaporCone {
    constructor(scene, model) {
      const v = model.userData.vapor || { z: 0, y: 0, r: 5 };
      this.mat = new T.ShaderMaterial({ uniforms: Object.assign({}, A(), { uI: { value: 0 }, tNoise: { value: W.terrainDetailTexture() } }), vertexShader: CONE_V, fragmentShader: CONE_F, transparent: true, depthWrite: false, side: T.DoubleSide });
      this.mesh = new T.Mesh(coneGeo(), this.mat);
      this.mesh.scale.set(v.r, v.r, v.r * 1.4); this.mesh.position.set(0, v.y, v.z - v.r * 0.15);
      this.mesh.renderOrder = 9; this.mesh.frustumCulled = false; this.mesh.visible = false;
      model.add(this.mesh); this.model = model;
      this.i = 0;
    }
    update(dt, mach, alt, humidity) {
      // the cone forms as the jet nears the speed of sound: faint from about Mach 0.88, strongest just
      // below Mach 1, gone once the shock moves aft past the airframe. Densest in humid air down low,
      // still visible thinly at height.
      const bell = smooth(0.86, 0.97, mach) * (1 - smooth(1.02, 1.07, mach));
      const air = Math.max(0.3, Math.exp(-Math.max(0, alt) / 6500)) * smooth(0.15, 0.75, humidity + 0.1);
      const target = bell * air * 1.5;
      // builds in ~0.12 s, collapses within ~0.04 s once outside the band
      const tau = target > this.i ? 0.12 : 0.04;
      this.i += (target - this.i) * Math.min(1, dt / tau);
      const flick = 0.6 + 0.4 * Math.random();
      this.mat.uniforms.uI.value = this.i * flick;
      this.mesh.visible = this.i > 0.01;
    }
    dispose() { this.model.remove(this.mesh); this.mesh.geometry.dispose(); this.mat.dispose(); }
  }

  // ---------------- manager ----------------
  W.FX = {
    // condensation strength for tip vortices from load factor, angle of attack and humidity
    vortexK(G, alpha, V, hum, alt) {
      const load = smooth(W.FX.winter ? 1.6 : 2.0, 6.0, G) * 0.85 + smooth(0.14, 0.3, Math.abs(alpha)) * 0.45;
      // cold winter air down low condenses at a lighter pull (mist streaming off the wings in a turn)
      const cold = W.FX.winter ? 0.28 * (1 - smooth(1500, 4000, alt)) : 0;
      const air = smooth(0.32, 0.9, hum + 0.12 * load + cold) * (1 - 0.4 * smooth(6000, 12000, alt));
      return Math.min(1, load * air) * smooth(50, 90, V);
    },
    update(flight, dt) {
      const w = flight.world; if (!w || !flight.plane) return;
      const S = w.fx || (w.fx = { list: new Map() });
      const cam = flight.camera.position, hum = W.ATM.U.uHumidity.value;
      const entries = [{ id: 'player', model: flight.plane.model, G: flight.plane.gLoad, alpha: flight.plane.alpha, V: flight.plane.V, mach: flight.plane.mach, alt: flight.plane.pos.y, alive: !flight.plane.crashed && !flight.plane.onGround }];
      flight.ais.forEach((a, i) => { if (!a.model) return; const G = a.gLoad || 1 / Math.max(0.2, Math.cos(a.bank * Math.PI / 180)); entries.push({ id: a, model: a.model, G, alpha: a.alpha || 0.05, V: a.speed, mach: a.speed / W.speedOfSound(a.pos.y), alt: a.pos.y, alive: a.alive }); });
      const seen = new Set();
      entries.forEach(e => {
        seen.add(e.id);
        let s = S.list.get(e.id);
        if (!s) {
          if (!e.model.userData.tips) return;
          s = { rib: new Ribbons(w.scene), cone: new VaporCone(w.scene, e.model) }; S.list.set(e.id, s);
        }
        e.model.updateMatrixWorld();
        const tips = e.model.userData.tips.map(t => t.clone().applyMatrix4(e.model.matrixWorld));
        const k = e.alive && e.model.visible !== false ? W.FX.vortexK(e.G, e.alpha, e.V, hum, e.alt) : 0;
        s.rib.update(dt, tips, k, cam, e.alive);
        s.cone.update(dt, e.alive ? e.mach : 0, e.alt, hum);
      });
      for (const [id, s] of S.list) if (!seen.has(id)) { s.rib.dispose(); s.cone.dispose(); S.list.delete(id); }
    },
    clear(world) { if (world && world.fx) { for (const [, s] of world.fx.list) { s.rib.dispose(); s.cone.dispose(); } world.fx.list.clear(); } },
  };
})();

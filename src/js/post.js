// Post-processing on the HDR scene target:
//   ray-marched volumetric clouds (a coverage map baked from the cloud field, eroded by tiling
//   Perlin-Worley noise, sunlight marched through the cloud with a two-lobe phase function so the
//   thin edges glow when the sun is behind them), crepuscular rays, volumetric height fog and valley
//   mist, emissive bloom, ACES filmic tone mapping, colour grading by time of day and weather, and
//   camera motion blur from the depth buffer and the previous frame's camera.
'use strict';
(function () {
  const W = window.WOS;
  const T = THREE;

  const QUAD_V = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
  // camera ray and distance from the logarithmic depth buffer
  const DEPTH_GLSL = `
uniform sampler2D tDepth; uniform mat4 uInvProj; uniform mat4 uCamWorld; uniform vec3 uCamPos; uniform float uLogFar;
// rays are built through the near plane: the far plane loses precision with a 4 cm near clip
vec3 rayDir(vec2 uv) { vec4 v = uInvProj * vec4(uv * 2.0 - 1.0, -1.0, 1.0); return normalize((uCamWorld * vec4(normalize(v.xyz / v.w), 0.0)).xyz); }
vec3 camFwd() { return normalize((uCamWorld * vec4(0.0, 0.0, -1.0, 0.0)).xyz); }
// distance along the ray to the surface, or -1 for sky
float sceneDist(vec2 uv, vec3 dir) {
  float d = texture2D(tDepth, uv).r;
  if (d >= 0.99999) return -1.0;
  float w = exp2(d * uLogFar) - 1.0; // view-space depth
  return w / max(dot(dir, camFwd()), 1e-3);
}`;

  const MASK_F = `
uniform sampler2D tScene; uniform mat4 uInvProj; uniform mat4 uCamWorld; uniform vec3 uSunDir; varying vec2 vUv;
void main() {
  vec4 c = texture2D(tScene, vUv);
  vec4 v = uInvProj * vec4(vUv * 2.0 - 1.0, 1.0, 1.0); vec3 dir = normalize((uCamWorld * vec4(normalize(v.xyz / v.w), 0.0)).xyz);
  float sky = 1.0 - clamp(c.a, 0.0, 1.0);
  float cs = max(dot(dir, uSunDir), 0.0); float glow = pow(cs, 90.0) + 0.12 * pow(cs, 12.0);
  gl_FragColor = vec4(vec3(sky * glow), 1.0);
}`;
  const BLUR_F = `
uniform sampler2D tMask; uniform vec2 uSun; uniform float uDensity; uniform float uDecay; uniform float uWeight; varying vec2 vUv;
#ifndef NS
#define NS 48
#endif
void main() {
  vec2 uv = vUv; vec2 delta = (uv - uSun) * uDensity / float(NS);
  float illum = 1.0, sum = 0.0;
  float j = fract(sin(dot(vUv, vec2(12.9898, 78.233))) * 43758.5453);
  uv -= delta * j;
  for (int i = 0; i < NS; i++) { uv -= delta; sum += texture2D(tMask, clamp(uv, 0.0, 1.0)).r * illum * uWeight; illum *= uDecay; }
  gl_FragColor = vec4(vec3(sum), 1.0);
}`;

  // ---------------- volumetric clouds ----------------
  const CLOUD_F = () => 'precision highp sampler3D;\n' + W.ATM.GLSL + DEPTH_GLSL + `
uniform sampler2D tCov; uniform sampler3D tNoise3; uniform float uTime; uniform vec2 uWindXZ; uniform vec3 uSkyIrr; uniform vec3 uHorizon; uniform float uCover; uniform float uWrap; uniform float uSteps;
varying vec2 vUv;
const float CB = 1200.0, CT = 5600.0;
vec3 covAt(vec2 xz) {
  vec3 c = texture2D(tCov, xz / uWrap + 0.5).rgb;
  // rain and storms: a broken-to-overcast deck between 1500 and 4000 m on top of the cumulus field
  if (uCover > 0.0) { float deck = uCover * (0.55 + 0.45 * texture(tNoise3, vec3(xz / 40000.0, 0.3)).g); if (deck > c.r) { c.r = deck; c.g = min(c.g, 0.12); c.b = max(c.b, 0.75); } }
  return c;
}
float dens(vec3 p, vec3 cv, float lod) {
  float hb = 1000.0 + cv.g * 4000.0, ht = 1000.0 + cv.b * 4000.0;
  float hf = (p.y - hb) / max(ht - hb, 1.0);
  if (hf < 0.0 || hf > 1.0 || cv.r < 0.01) return 0.0;
  // rounded bottoms, cauliflower tops
  // a dome: dense cores build tall, the edges of a cloud stay low
  float shape = min(1.0, cv.r * 1.6) * smoothstep(0.0, 0.08, hf) * (1.0 - smoothstep(cv.r * 0.5, cv.r * 0.95 + 0.05, hf));
  vec3 q = (p + vec3(uWindXZ.x, 0.0, uWindXZ.y) * uTime) / 2600.0;
  vec4 n = texture(tNoise3, q);
  float base = n.r * 0.65 + n.g * 0.35;
  float d = shape - (1.0 - base) * 0.48;
  if (d <= 0.0) return 0.0;
  if (lod < 0.5) { float det = texture(tNoise3, q * 5.3 + 0.37).b; d -= (1.0 - det) * 0.22 * (1.0 - hf * 0.5); }
  return clamp(d, 0.0, 1.0);
}
float hg(float c, float g) { float g2 = g * g; return 0.0795775 * (1.0 - g2) / pow(max(1.0 + g2 - 2.0 * g * c, 1e-4), 1.5); }
void main() {
  vec3 dir = rayDir(vUv);
  float sd = sceneDist(vUv, dir); if (sd < 0.0) sd = 1e9;
  vec3 o = uCamPos;
  // intersect the cloud slab
  float t0, t1;
  if (abs(dir.y) < 1e-4) { if (o.y < CB || o.y > CT) { gl_FragColor = vec4(0.0, 0.0, 0.0, 1.0); return; } t0 = 0.0; t1 = 40000.0; }
  else { float a = (CB - o.y) / dir.y, b = (CT - o.y) / dir.y; t0 = max(min(a, b), 0.0); t1 = max(a, b); }
  t1 = min(min(t1, sd), t0 + 45000.0);
  if (t1 <= t0 || t0 > 60000.0) { gl_FragColor = vec4(0.0, 0.0, 0.0, 1.0); return; }
  float N = uSteps;
  float span = min(t1 - t0, 30000.0);
  // ordered (Bayer) dither of the start point: even, low-noise banding removal
  vec2 bq = mod(floor(gl_FragCoord.xy), 4.0);
  float j = (mod(bq.x * 4.0 + bq.y * 2.0 + floor(bq.x / 2.0) + floor(bq.y / 2.0) * 3.0, 16.0) + 0.5) / 16.0;
  float cs = dot(dir, uSunDir);
  // forward lobe gives the silver lining on backlit edges (light scattered through thin cloud)
  float ph = mix(hg(cs, -0.25), hg(cs, 0.72), 0.65);
  vec3 L = vec3(0.0); float Tr = 1.0;
  float tPrev = t0;
  for (int i = 1; i <= 96; i++) {
    if (float(i) > N || Tr < 0.02) break;
    // samples bunch up near the camera, where detail matters
    float t = t0 + span * pow((float(i) - 1.0 + j) / N, 1.7);
    float dt = max(t - tPrev, 1.0); tPrev = t;
    vec3 p = o + dir * t;
    vec3 cv = covAt(p.xz);
    float lod = t > 12000.0 ? 1.0 : 0.0;
    float d = dens(p, cv, lod);
    if (d > 0.001) {
      // optical depth towards the sun through the cloud above this point
      float tau = 0.0;
      for (int k = 1; k <= 4; k++) { float fk = float(k); tau += dens(p + uSunDir * (fk * fk * 55.0), cv, 1.0) * (2.0 * fk - 1.0) * 55.0; }
      tau *= 0.018;
      vec3 sunT = uSunE * atmSunT(p.y, uSunDir.y);
      // single scattering plus an approximation of the light scattered many times inside the cloud
      float single = exp(-tau) * ph;
      float multi = (0.5 * exp(-tau * 0.3) + 0.25 * exp(-tau * 0.08)) * 0.0796;
      float powder = 1.0 - exp(-d * 6.0);
      float hf = clamp((p.y - (1000.0 + cv.g * 4000.0)) / max((cv.b - cv.g) * 4000.0, 1.0), 0.0, 1.0);
      vec3 amb = uSkyIrr * (0.12 + 0.88 * hf * hf) * 0.3 / 3.14159;
      vec3 S = sunT * (single + multi) * mix(0.55, 1.0, powder) * 4.0 + amb;
      float sig = d * 0.03;
      float tr = exp(-sig * dt);
      L += Tr * S * (1.0 - tr);
      Tr *= tr;
    }
  }
  // distant clouds fade into the haze
  float k = smoothstep(18000.0, 50000.0, t0);
  L = mix(L, uHorizon * (1.0 - Tr) * 0.8, k);
  gl_FragColor = vec4(L, Tr);
}`;

  // ---------------- bloom ----------------
  const BRIGHT_F = `uniform sampler2D tScene; uniform float uExposure; uniform float uThresh; varying vec2 vUv;
void main() { vec3 c = texture2D(tScene, vUv).rgb * uExposure; float l = max(c.r, max(c.g, c.b)); float k = max(l - uThresh, 0.0) / max(l, 1e-4); gl_FragColor = vec4(min(c * k, vec3(40.0)), 1.0); }`;
  const GAUSS_F = `uniform sampler2D tIn; uniform vec2 uDir; varying vec2 vUv;
void main() { vec3 s = texture2D(tIn, vUv).rgb * 0.2270270;
  s += (texture2D(tIn, vUv + uDir * 1.3846153).rgb + texture2D(tIn, vUv - uDir * 1.3846153).rgb) * 0.3162162;
  s += (texture2D(tIn, vUv + uDir * 3.2307692).rgb + texture2D(tIn, vUv - uDir * 3.2307692).rgb) * 0.0702702;
  gl_FragColor = vec4(s, 1.0); }`;

  // ---------------- composite: clouds, fog, rays, bloom, tone map, grade ----------------
  const COMP_F = () => W.ATM.GLSL + DEPTH_GLSL + `
uniform sampler2D tScene; uniform sampler2D tRays; uniform sampler2D tClouds; uniform sampler2D tBloomA; uniform sampler2D tBloomB;
uniform float uExposure; uniform vec3 uRayCol; uniform float uRays; uniform float uNight;
uniform float uCloudsOn; uniform float uBloom; uniform vec3 uSkyIrr;
uniform vec4 uFog; // x: density at sea level (1/m), y: scale height (m), z: valley mist density, w: mist top (m)
uniform vec3 uLift; uniform vec3 uGamma; uniform vec3 uGain; uniform float uSat; uniform float uContrast; uniform float uVignette; uniform vec3 uNVG;
varying vec2 vUv;
vec3 aces(vec3 x) { const float a = 2.51, b = 0.03, c = 2.43, d = 0.59, e = 0.14; return clamp((x * (a * x + b)) / (x * (c * x + d) + e), 0.0, 1.0); }
vec3 toSRGB(vec3 c) { return mix(c * 12.92, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c)); }
// optical depth of an exponential height fog along a ray
float fogOD(float y0, float dy, float len, float rho, float H) {
  float a = rho * exp(-max(y0, 0.0) / H);
  float k = clamp(dy * len / H, -60.0, 60.0);
  float od = abs(k) < 1e-3 ? a * len : a * len * (1.0 - exp(-k)) / k;
  return od >= 0.0 && od < 1e6 ? od : (od >= 1e6 ? 1e6 : 0.0);
}
float hgF(float c, float g) { float g2 = g * g; return 0.0795775 * (1.0 - g2) / pow(max(1.0 + g2 - 2.0 * g * c, 1e-4), 1.5); }
void main() {
  vec4 sc = texture2D(tScene, vUv);
  vec3 c = sc.rgb;
  vec3 dir = rayDir(vUv);
  float sd = sceneDist(vUv, dir);
  float len = sd < 0.0 ? 30000.0 : min(sd, 60000.0);
  // volumetric clouds in front of the surface
  if (uCloudsOn > 0.5) {
    // a small filter over the half-resolution cloud image hides the dither pattern
    vec2 px = 1.0 / vec2(textureSize(tClouds, 0));
    vec4 cl = texture2D(tClouds, vUv) * 0.4 + (texture2D(tClouds, vUv + px * vec2(1.0, 1.0)) + texture2D(tClouds, vUv + px * vec2(-1.0, 1.0)) + texture2D(tClouds, vUv + px * vec2(1.0, -1.0)) + texture2D(tClouds, vUv + px * vec2(-1.0, -1.0))) * 0.15;
    c = c * cl.a + cl.rgb;
  }
  // height fog and valley mist, lit by the sun and the sky
  if (uFog.x > 0.0 || uFog.z > 0.0) {
    float od = fogOD(uCamPos.y, dir.y, len, uFog.x, uFog.y) + fogOD(uCamPos.y, dir.y, len, uFog.z, max(uFog.w, 30.0) * 0.45);
    if (sd < 0.0) od *= 0.35;
    float tr = exp(-od);
    float mu = dot(dir, uSunDir);
    vec3 sunT = uSunE * atmSunT(max(uCamPos.y, 0.0), max(uSunDir.y, -0.1));
    vec3 inS = sunT * (hgF(mu, 0.55) * 0.75 + 0.03) + uSkyIrr * 0.06;
    if (sd >= 0.0 && sd < 2.0) tr = 1.0; // the cockpit and anything at arm's length is never fogged
    c = c * tr + inS * (1.0 - tr);
  }
  if (uRays > 0.0) c += texture2D(tRays, vUv).r * uRayCol * uRays;
  c = max(c, 0.0) * uExposure;
  if (uBloom > 0.0) c += (texture2D(tBloomA, vUv).rgb * 0.6 + texture2D(tBloomB, vUv).rgb * 0.4) * uBloom;
  float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
  if (uNVG.x > 0.5) {
    // night-vision goggles: image intensifier gain, green phosphor, tube noise and the round field of view
    float Ln = l * uNVG.y; Ln = Ln / (1.0 + Ln);
    float gr = fract(sin(dot(gl_FragCoord.xy + uNVG.z, vec2(12.9898, 78.233))) * 43758.5453) - 0.5;
    Ln = clamp(Ln + gr * 0.09 * (1.0 - Ln), 0.0, 1.0);
    vec2 qq = (vUv - 0.5) * vec2(1.78, 1.0);
    float mask = 1.0 - smoothstep(0.43, 0.47, length(qq));
    vec3 nv = vec3(0.32, 1.0, 0.42) * pow(Ln, 0.85) * mask;
    gl_FragColor = vec4(toSRGB(nv), 1.0);
    return;
  }
  c = mix(c, l * vec3(0.72, 0.85, 1.15), uNight * 0.65 * (1.0 - smoothstep(0.4, 1.5, l)));
  c = aces(c);
  // colour grade: lift / gamma / gain, saturation, contrast around mid grey, vignette
  c = pow(max(c * uGain + uLift * (1.0 - c), 0.0), 1.0 / uGamma);
  float g = dot(c, vec3(0.2126, 0.7152, 0.0722));
  c = mix(vec3(g), c, uSat);
  c = clamp((c - 0.5) * uContrast + 0.5, 0.0, 1.0);
  vec2 q = vUv - 0.5; c *= 1.0 - uVignette * dot(q, q) * 1.6;
  float d = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) / 255.0;
  gl_FragColor = vec4(toSRGB(c) + d, 1.0);
}`;

  // ---------------- motion blur from the camera's motion ----------------
  const MB_F = DEPTH_GLSL + `
uniform sampler2D tColor; uniform mat4 uPrevVP; uniform float uMB; uniform vec2 uTexel; varying vec2 vUv;
void main() {
  vec3 dir = rayDir(vUv);
  float sd = sceneDist(vUv, dir);
  vec3 col = texture2D(tColor, vUv).rgb;
  // the player's own aircraft and cockpit move with the camera and stay sharp
  if (sd >= 0.0 && sd < 35.0) { gl_FragColor = vec4(col, 1.0); return; }
  vec3 wp = uCamPos + dir * (sd < 0.0 ? 1e6 : sd);
  vec4 pp = uPrevVP * vec4(wp, 1.0);
  vec2 prev = pp.xy / pp.w * 0.5 + 0.5;
  vec2 v = (vUv - prev) * uMB;
  float vl = length(v), mx = 0.04;
  if (vl > mx) v *= mx / vl;
  if (vl * 1000.0 < 0.6) { gl_FragColor = vec4(col, 1.0); return; }
  float j = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - 0.5;
  vec3 s = col; float n = 1.0;
  for (int i = 1; i < 8; i++) {
    vec2 uv = vUv - v * ((float(i) + j) / 8.0 - 0.5);
    float sdi = sceneDist(uv, rayDir(uv));
    if (sdi >= 0.0 && sdi < 35.0) continue; // do not smear the aircraft into the background
    s += texture2D(tColor, clamp(uv, uTexel, 1.0 - uTexel)).rgb; n += 1.0;
  }
  gl_FragColor = vec4(s / n, 1.0);
}`;
  const COPY_F = `uniform sampler2D tColor; varying vec2 vUv; void main(){ gl_FragColor = vec4(texture2D(tColor, vUv).rgb, 1.0); }`;

  // ---------------- tiling 3D noise for the clouds (Perlin-Worley shapes, Worley detail) ----------------
  let noise3 = null;
  function cloudNoise() {
    if (noise3) return noise3;
    const N = 64, data = new Uint8Array(N * N * N * 4);
    const hash = (x, y, z, s) => { let h = (x * 374761393 + y * 668265263 + z * 2147483647 + s * 1274126177) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
    // tiling Worley noise: distance to the nearest feature point in a periodic cell grid
    const worley = (x, y, z, cells, s) => {
      const fx = x * cells, fy = y * cells, fz = z * cells, ix = Math.floor(fx), iy = Math.floor(fy), iz = Math.floor(fz);
      let d = 9;
      for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (let c = -1; c <= 1; c++) {
        const cx = ix + a, cy = iy + b, cz = iz + c, wx = ((cx % cells) + cells) % cells, wy = ((cy % cells) + cells) % cells, wz = ((cz % cells) + cells) % cells;
        const px = cx + hash(wx, wy, wz, s), py = cy + hash(wx, wy, wz, s + 1), pz = cz + hash(wx, wy, wz, s + 2);
        const dd = (px - fx) ** 2 + (py - fy) ** 2 + (pz - fz) ** 2; if (dd < d) d = dd;
      }
      return Math.min(1, Math.sqrt(d));
    };
    // tiling value noise fbm
    const vn = (x, y, z, f, s) => {
      const X = x * f, Y = y * f, Z = z * f, ix = Math.floor(X), iy = Math.floor(Y), iz = Math.floor(Z), tx = X - ix, ty = Y - iy, tz = Z - iz;
      const sm = t => t * t * (3 - 2 * t), u = sm(tx), v = sm(ty), w = sm(tz), m = q => ((q % f) + f) % f;
      const h = (a, b, c) => hash(m(ix + a), m(iy + b), m(iz + c), s);
      const l = (a, b, t) => a + (b - a) * t;
      return l(l(l(h(0, 0, 0), h(1, 0, 0), u), l(h(0, 1, 0), h(1, 1, 0), u), v), l(l(h(0, 0, 1), h(1, 0, 1), u), l(h(0, 1, 1), h(1, 1, 1), u), v), w);
    };
    for (let z = 0; z < N; z++) for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const u = x / N, v = y / N, w = z / N;
      const per = vn(u, v, w, 4, 1) * 0.5 + vn(u, v, w, 8, 2) * 0.3 + vn(u, v, w, 16, 3) * 0.2;
      const w1 = 1 - worley(u, v, w, 4, 10), w2 = 1 - worley(u, v, w, 8, 20), w3 = 1 - worley(u, v, w, 16, 30);
      const wf = w1 * 0.625 + w2 * 0.25 + w3 * 0.125;
      const pw = Math.min(1, Math.max(0, per * 0.6 + wf * 0.7 - 0.2)); // Perlin-Worley
      const o = (x + y * N + z * N * N) * 4;
      data[o] = pw * 255; data[o + 1] = wf * 255; data[o + 2] = (w2 * 0.6 + w3 * 0.4) * 255; data[o + 3] = 255;
    }
    const t = new T.Data3DTexture(data, N, N, N);
    t.format = T.RGBAFormat; t.type = T.UnsignedByteType; t.minFilter = t.magFilter = T.LinearFilter; t.wrapS = t.wrapT = t.wrapR = T.RepeatWrapping; t.needsUpdate = true;
    noise3 = t;
    return t;
  }
  // coverage map baked from the cloud field: r = coverage, g = base, b = top (1000 + 4000 * value metres)
  W.bakeCloudCoverage = function (clouds) {
    const S = 1024, img = new Float32Array(S * S * 4), wrap = clouds.wrap || 70000;
    for (let i = 0; i < S * S; i++) { img[i * 4 + 1] = 1; img[i * 4 + 2] = 0; }
    clouds.puffs.forEach(p => {
      const r = p.s * 0.85, u = (((p.x / wrap + 0.5) % 1) + 1) % 1 * S, v = (((p.z / wrap + 0.5) % 1) + 1) % 1 * S, rr = r / wrap * S;
      for (let dy = -Math.ceil(rr); dy <= Math.ceil(rr); dy++) for (let dx = -Math.ceil(rr); dx <= Math.ceil(rr); dx++) {
        const q = Math.hypot(dx, dy) / rr; if (q > 1) continue;
        const X = ((Math.floor(u) + dx) % S + S) % S, Y = ((Math.floor(v) + dy) % S + S) % S, o = (X + Y * S) * 4;
        const k = (1 - q * q);
        img[o] = Math.max(img[o], k * (0.75 + 0.25 * (1 - p.top)));
        img[o + 1] = Math.min(img[o + 1], (p.y - r * 0.7 - 1000) / 4000);
        img[o + 2] = Math.max(img[o + 2], (p.y + r * 0.9 - 1000) / 4000);
      }
    });
    // soften the field so neighbouring puffs merge into one cloud instead of a cluster of balls
    const blur = (ch, R) => {
      const tmp = new Float32Array(S * S);
      for (let pass = 0; pass < 2; pass++) {
        for (let y = 0; y < S; y++) { let acc = 0; for (let k = -R; k <= R; k++) acc += img[(((y * S + ((k % S) + S) % S)) * 4) + ch]; for (let x = 0; x < S; x++) { tmp[y * S + x] = acc / (2 * R + 1); acc += img[(y * S + (x + R + 1) % S) * 4 + ch] - img[(y * S + (x - R + S) % S) * 4 + ch]; } }
        for (let x = 0; x < S; x++) { let acc = 0; for (let k = -R; k <= R; k++) acc += tmp[(((k % S) + S) % S) * S + x]; for (let y = 0; y < S; y++) { img[(y * S + x) * 4 + ch] = acc / (2 * R + 1); acc += tmp[((y + R + 1) % S) * S + x] - tmp[((y - R + S) % S) * S + x]; } }
      }
    };
    blur(0, 3);
    const d8 = new Uint8Array(S * S * 4);
    for (let i = 0; i < S * S; i++) { d8[i * 4] = img[i * 4] * 255; d8[i * 4 + 1] = Math.max(0, Math.min(1, img[i * 4 + 1])) * 255; d8[i * 4 + 2] = Math.max(0, Math.min(1, img[i * 4 + 2])) * 255; d8[i * 4 + 3] = 255; }
    const t = new T.DataTexture(d8, S, S, T.RGBAFormat); t.wrapS = t.wrapT = T.RepeatWrapping; t.minFilter = t.magFilter = T.LinearFilter; t.needsUpdate = true;
    return t;
  };

  // colour grade by time of day and weather
  function grade(atm) {
    const h = atm ? atm.hours : 12, wk = atm ? atm.weatherKey : 'clear';
    // cinematic base: cool, slightly lifted blue-grey shadows, clean highlights, gentle vignette
    const G = { lift: [0.004, 0.008, 0.016], gamma: [1.0, 1.0, 0.98], gain: [0.98, 1.0, 1.03], sat: 0.96, con: 1.08, vig: 0.3 };
    const mix = (a, b, k) => a.map((v, i) => v + (b[i] - v) * k);
    const warm = Math.max(0, 1 - Math.abs(h - 6.5) / 1.8), dusk = Math.max(0, 1 - Math.abs(h - 18.2) / 1.8);
    G.gain = mix(G.gain, [1.07, 0.99, 0.88], warm * 0.8); G.lift = mix(G.lift, [0.0, 0.004, 0.02], warm);
    G.gain = mix(G.gain, [1.08, 0.95, 0.86], dusk * 0.8); G.lift = mix(G.lift, [0.012, 0.0, 0.025], dusk);
    if (atm && atm.night) { G.gain = [0.92, 0.98, 1.08]; G.sat = 0.85; G.con = 1.08; G.vig = 0.35; }
    if (wk === 'rain') { G.sat = 0.82; G.con = 0.98; G.gain = mix(G.gain, [0.97, 1.0, 1.03], 0.8); }
    if (wk === 'storm') { G.sat = 0.72; G.con = 1.06; G.gain = mix(G.gain, [0.94, 0.98, 1.05], 0.9); G.vig = 0.38; }
    if (wk === 'hazy') { G.sat = 0.92; G.con = 0.97; G.lift = mix(G.lift, [0.01, 0.01, 0.008], 1); }
    return G;
  }
  // fog and valley mist by time of day and weather
  function fogFor(atm, camY) {
    // during a weather change the fog is blended between the two
    if (atm && atm.wxBlend && !atm._fb) { const B = atm.wxBlend; atm._fb = true; const k0 = atm.weatherKey; atm.weatherKey = B.from; const a = fogFor(atm, camY); atm.weatherKey = B.to; const b = fogFor(atm, camY); atm.weatherKey = k0; atm._fb = false; return a.map((v, i) => v + (b[i] - v) * B.k); }
    const h = atm ? atm.hours : 12, wk = atm ? atm.weatherKey : 'clear';
    const hum = atm && atm.weather ? (atm.weather.humidity || 0.5) : 0.5;
    let rho = 0.000012 + hum * 0.00002, H = 900, mist = 0, top = 250;
    const morning = Math.max(0, 1 - Math.abs(h - 6.8) / 2.2);
    mist = morning * (0.0004 + hum * 0.0006);
    // winter valleys hold a thin mist all day
    if ((W.SEASON ? W.SEASON.winter : 1) > 0.4 && !(atm && atm.night)) { mist = Math.max(mist, 0.00018 + hum * 0.00022); top = Math.max(top, 220); }
    if (wk === 'fog') { rho = 0.00006; H = 700; mist = Math.max(mist, 0.0032); top = 320; }
    if (wk === 'rain') { rho = 0.00008; H = 1200; mist = Math.max(mist, 0.0003); top = 500; }
    if (wk === 'storm') { rho = 0.00013; H = 1400; mist = Math.max(mist, 0.0005); top = 700; }
    if (wk === 'hazy') { rho = 0.00005; H = 1100; }
    if (atm && atm.night) { rho *= 0.6; mist *= 0.7; }
    return [rho, H, mist, top];
  }

  class Post {
    constructor(renderer) {
      this.r = renderer; this.w = 0; this.h = 0; this.rays = 'low';
      this.cam = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1);
      this.quad = new T.Mesh(new T.PlaneGeometry(2, 2)); this.quad.frustumCulled = false;
      this.scene = new T.Scene(); this.scene.add(this.quad);
      const SM = (u, f, defs) => new T.ShaderMaterial({ defines: defs || {}, uniforms: u, vertexShader: QUAD_V, fragmentShader: f, depthTest: false, depthWrite: false });
      const depthU = () => ({ tDepth: { value: null }, uInvProj: { value: new T.Matrix4() }, uCamWorld: { value: new T.Matrix4() }, uCamPos: { value: new T.Vector3() }, uLogFar: { value: 1 } });
      this.maskMat = SM({ tScene: { value: null }, uInvProj: { value: new T.Matrix4() }, uCamWorld: { value: new T.Matrix4() }, uSunDir: { value: new T.Vector3() } }, MASK_F);
      this.blurMats = {};
      this.cloudMat = SM(Object.assign(depthU(), W.ATM.U, { tCov: { value: null }, tNoise3: { value: null }, uWindXZ: { value: new T.Vector2() }, uCover: { value: 0.5 }, uWrap: { value: 70000 }, uSteps: { value: 48 } }), CLOUD_F());
      this.brightMat = SM({ tScene: { value: null }, uExposure: { value: 1 }, uThresh: { value: 1.6 } }, BRIGHT_F);
      this.gaussMat = SM({ tIn: { value: null }, uDir: { value: new T.Vector2() } }, GAUSS_F);
      this.compMat = SM(Object.assign(depthU(), W.ATM.U, { tScene: { value: null }, tRays: { value: null }, tClouds: { value: null }, tBloomA: { value: null }, tBloomB: { value: null }, uExposure: { value: 1 }, uRayCol: { value: new T.Vector3(1, 1, 1) }, uRays: { value: 0 }, uCloudsOn: { value: 0 }, uBloom: { value: 0 }, uFog: { value: new T.Vector4() }, uLift: { value: new T.Vector3() }, uGamma: { value: new T.Vector3(1, 1, 1) }, uGain: { value: new T.Vector3(1, 1, 1) }, uSat: { value: 1 }, uContrast: { value: 1 }, uVignette: { value: 0.2 }, uNVG: { value: new T.Vector3() } }), COMP_F());
      this.mbMat = SM(Object.assign(depthU(), { tColor: { value: null }, uPrevVP: { value: new T.Matrix4() }, uMB: { value: 0 }, uTexel: { value: new T.Vector2() } }), MB_F);
      this.copyMat = SM({ tColor: { value: null } }, COPY_F);
      this.prevVP = new T.Matrix4(); this.hasPrev = false; this.mbK = 0;
      this.opts = { clouds: false, bloom: true, motionBlur: true, fog: true };
    }
    blurMat(n) {
      if (!this.blurMats[n]) this.blurMats[n] = new T.ShaderMaterial({ defines: { NS: n }, uniforms: { tMask: { value: null }, uSun: { value: new T.Vector2() }, uDensity: { value: 0.9 }, uDecay: { value: 0.965 }, uWeight: { value: 0.04 } }, vertexShader: QUAD_V, fragmentShader: BLUR_F, depthTest: false, depthWrite: false });
      return this.blurMats[n];
    }
    setSize(w, h, samples) {
      if (w === this.w && h === this.h && samples === this.samples) return;
      this.w = w; this.h = h; this.samples = samples;
      [this.rt, this.mask, this.raysRT, this.cloudRT, this.b1, this.b1t, this.b2, this.b2t, this.ldr].forEach(t => t && t.dispose());
      const dt = new T.DepthTexture(w, h); dt.type = T.UnsignedIntType;
      this.rt = new T.WebGLRenderTarget(w, h, { type: T.HalfFloatType, samples: samples || 0, depthBuffer: true, depthTexture: dt });
      const k = 4, q = (n, d) => Math.max(1, (n / d) | 0);
      const HF = (a, b) => new T.WebGLRenderTarget(a, b, { type: T.HalfFloatType, depthBuffer: false });
      this.mask = HF(q(w, k), q(h, k)); this.raysRT = HF(q(w, k), q(h, k));
      this.cloudRT = HF(q(w, 2), q(h, 2));
      this.b1 = HF(q(w, 4), q(h, 4)); this.b1t = HF(q(w, 4), q(h, 4)); this.b2 = HF(q(w, 8), q(h, 8)); this.b2t = HF(q(w, 8), q(h, 8));
      this.ldr = new T.WebGLRenderTarget(w, h, { depthBuffer: false });
      this.hasPrev = false;
    }
    pass(mat, target) { this.quad.material = mat; this.r.setRenderTarget(target); this.r.render(this.scene, this.cam); }
    setDepthU(u, camera) {
      u.tDepth.value = this.rt.depthTexture; u.uInvProj.value.copy(camera.projectionMatrixInverse); u.uCamWorld.value.copy(camera.matrixWorld);
      u.uCamPos.value.setFromMatrixPosition(camera.matrixWorld); u.uLogFar.value = Math.log2(camera.far + 1);
    }
    gauss(src, tmp, dst, w, h) {
      const g = this.gaussMat.uniforms;
      g.tIn.value = src.texture; g.uDir.value.set(1 / w, 0); this.pass(this.gaussMat, tmp);
      g.tIn.value = tmp.texture; g.uDir.value.set(0, 1 / h); this.pass(this.gaussMat, dst);
    }
    // quality: 'off' | 'low' | 'high' (crepuscular rays); world: clouds and weather; speed: m/s for motion blur
    render(scene, camera, atm, quality, world, motion) {
      const r = this.r, O = this.opts;
      r.setRenderTarget(this.rt); r.clear(); r.render(scene, camera);
      const A = W.ATM.U, sun = A.uSunDir.value;
      // volumetric clouds
      const cl = world && world.clouds;
      const cloudsOn = O.clouds && cl && cl.puffs.length;
      if (cloudsOn) {
        if (!cl.covTex || cl.covFor !== cl.puffs) { cl.covTex = W.bakeCloudCoverage(cl); cl.covFor = cl.puffs; }
        const u = this.cloudMat.uniforms;
        this.setDepthU(u, camera);
        u.tCov.value = cl.covTex; u.tNoise3.value = cloudNoise(); u.uWrap.value = cl.wrap || 70000; u.uSteps.value = O.cloudSteps || 48;
        if (world.wind) u.uWindXZ.value.set(world.wind.x, world.wind.z);
        u.uCover.value = { rain: 0.7, storm: 0.92 }[atm && atm.weatherKey] || 0;
        // the coverage map is fixed to the world: the puff field wraps around the camera in steps of the map size
        this.pass(this.cloudMat, this.cloudRT);
      }
      if (cl && cl.mesh) cl.mesh.visible = !cloudsOn;
      // crepuscular rays
      let rays = 0;
      if (quality !== 'off' && atm && !atm.night) {
        const fwd = new T.Vector3(0, 0, -1).applyQuaternion(camera.quaternion);
        const facing = W.smooth(0.0, 0.55, fwd.dot(sun));
        const low = 0.25 + 0.75 * (1 - W.smooth(0.12, 0.55, sun.y));
        const p = new T.Vector4(sun.x, sun.y, sun.z, 0).applyMatrix4(camera.matrixWorldInverse).applyMatrix4(camera.projectionMatrix);
        rays = facing * low * W.smooth(-0.06, 0.03, sun.y);
        if (rays > 0.001 && p.w > 0) {
          const sx = (p.x / p.w) * 0.5 + 0.5, sy = (p.y / p.w) * 0.5 + 0.5;
          this.maskMat.uniforms.tScene.value = this.rt.texture;
          this.maskMat.uniforms.uInvProj.value.copy(camera.projectionMatrixInverse);
          this.maskMat.uniforms.uCamWorld.value.copy(camera.matrixWorld);
          this.maskMat.uniforms.uSunDir.value.copy(sun);
          this.pass(this.maskMat, this.mask);
          const bm = this.blurMat(quality === 'high' ? 96 : 40);
          bm.uniforms.tMask.value = this.mask.texture; bm.uniforms.uSun.value.set(sx, sy);
          bm.uniforms.uDecay.value = quality === 'high' ? 0.982 : 0.96; bm.uniforms.uWeight.value = quality === 'high' ? 0.022 : 0.045;
          this.pass(bm, this.raysRT);
        } else rays = 0;
      }
      // bloom from the bright parts: afterburners, explosions, flares, lights, the sun on the sea
      const exposure = atm ? atm.exposure : 1;
      if (O.bloom) {
        this.brightMat.uniforms.tScene.value = this.rt.texture; this.brightMat.uniforms.uExposure.value = exposure; this.brightMat.uniforms.uThresh.value = 1.4;
        this.pass(this.brightMat, this.b1);
        this.gauss(this.b1, this.b1t, this.b1, this.b1.width, this.b1.height);
        this.copyMat.uniforms.tColor.value = this.b1.texture; this.pass(this.copyMat, this.b2);
        this.gauss(this.b2, this.b2t, this.b2, this.b2.width, this.b2.height);
        this.gauss(this.b2, this.b2t, this.b2, this.b2.width, this.b2.height);
      }
      const c = this.compMat.uniforms;
      this.setDepthU(c, camera);
      c.tScene.value = this.rt.texture; c.tRays.value = this.raysRT.texture; c.uRays.value = rays * 0.7;
      c.tClouds.value = this.cloudRT.texture; c.uCloudsOn.value = cloudsOn ? 1 : 0;
      c.tBloomA.value = this.b1.texture; c.tBloomB.value = this.b2.texture; c.uBloom.value = O.bloom ? 0.5 : 0;
      c.uExposure.value = exposure; c.uNight.value = W.ATM.U.uNight.value;
      const F = O.fog ? fogFor(atm, camera.position.y) : [0, 1, 0, 1]; c.uFog.value.set(F[0], F[1], F[2], F[3]);
      { const nt = W.ATM.U.uNight ? W.ATM.U.uNight.value : 0; c.uNVG.value.set(this.opts.nvg ? 1 : 0, 1.5 + 30 * nt, (performance.now() * 0.06) % 1000); }
      const G = grade(atm); c.uLift.value.fromArray(G.lift); c.uGamma.value.fromArray(G.gamma); c.uGain.value.fromArray(G.gain); c.uSat.value = G.sat; c.uContrast.value = G.con; c.uVignette.value = G.vig;
      if (atm) { const s = atm.sunAt(camera.position.y); c.uRayCol.value.set(s.x, s.y, s.z).multiplyScalar(0.06); }
      // motion blur: strongest fast and low, eased in so camera cuts do not smear
      const vp = new T.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
      const want = O.motionBlur && motion ? motion : 0;
      this.mbK += (want - this.mbK) * 0.15;
      if (this.mbK > 0.02 && this.hasPrev) {
        this.pass(this.compMat, this.ldr);
        const m = this.mbMat.uniforms;
        this.setDepthU(m, camera);
        m.tColor.value = this.ldr.texture; m.uPrevVP.value.copy(this.prevVP); m.uMB.value = this.mbK; m.uTexel.value.set(1 / this.w, 1 / this.h);
        this.pass(this.mbMat, null);
      } else this.pass(this.compMat, null);
      this.prevVP.copy(vp); this.hasPrev = true;
    }
    cut() { this.hasPrev = false; this.mbK = 0; }
  }
  W.Post = Post;
})();

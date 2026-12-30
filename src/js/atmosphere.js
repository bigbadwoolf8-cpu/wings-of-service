// Atmosphere: Rayleigh + Mie single scattering sky, matching aerial perspective for every
// material, Earth curvature, sun/moon position from the time of day, weather, image-based
// lighting from a prefiltered map of the current sky, and auto exposure.
'use strict';
(function () {
  const W = window.WOS;
  const T = THREE;
  const D2R = Math.PI / 180;

  const RE = 6360e3, RT = 6420e3, HR = 8000;
  const BR = [5.8e-6, 13.5e-6, 33.1e-6], BMS = 21e-6, BME = BMS / 0.9;
  const SUN_I = 20;           // sun irradiance at the top of the atmosphere (scene units)
  const MOON_I = SUN_I * 0.011; // boosted for playability; real moonlight is far dimmer
  const LUT_W = 128, LUT_H = 32;

  // Weather presets: Mie density multiplier, Mie scale height, relative humidity, cloud cover
  W.WEATHER = {
    clear: { name: 'Clear', mie: 1.0, hm: 1200, humidity: 0.45, clouds: 0.25 },
    hazy: { name: 'Hazy', mie: 2.8, hm: 1500, humidity: 0.55, clouds: 0.12 },
    humid: { name: 'Humid', mie: 1.6, hm: 1300, humidity: 0.92, clouds: 0.5 },
    cloudy: { name: 'Broken cloud', mie: 1.8, hm: 1300, humidity: 0.75, clouds: 0.85 },
    rain: { name: 'Rain', mie: 2.4, hm: 1400, humidity: 1.0, clouds: 0.95, rain: 1 },
    storm: { name: 'Thunderstorm', mie: 2.8, hm: 1500, humidity: 1.0, clouds: 1.0, rain: 1.4, lightning: true },
    fog: { name: 'Fog', mie: 3.2, hm: 700, humidity: 1.0, clouds: 0.6 },
  };
  // Seasons: winter snow, the March and November thaw, autumn colour. 'calendar' follows the career's
  // date (or today's date outside a career)
  W.seasonFor = function (S, date) {
    const mode = (S && S.season) || 'calendar';
    if (mode === 'winter') return { winter: 1, autumn: 0, name: 'Winter' };
    if (mode === 'summer') return { winter: 0, autumn: 0, name: 'Summer' };
    const d = date ? new Date(date) : new Date(), m = d.getMonth(), day = d.getDate() / 31;
    const winter = [1, 1, 0.5 - day * 0.4, 0, 0, 0, 0, 0, 0, 0, 0.15 + day * 0.4, 1][m];
    const autumn = [0, 0, 0, 0, 0, 0, 0, 0.2 * day, 0.6 + 0.4 * day, 1, 0.6, 0][m];
    const name = winter >= 0.9 ? 'Winter' : winter > 0 ? (m < 6 ? 'Thaw' : 'First snow') : autumn > 0.3 ? 'Autumn' : m < 5 ? 'Spring' : 'Summer';
    return { winter, autumn, name };
  };
  W.SEASON = { winter: 1, autumn: 0 };
  W.TIMES = { dawn: 6.4, morning: 9, noon: 12.5, afternoon: 15.5, dusk: 18.1, night: 22.5 };

  const U = {
    uTransLUT: { value: null }, uSunDir: { value: new T.Vector3(0, 1, 0) }, uSunE: { value: new T.Vector3(1, 1, 1) },
    uMie: { value: 1 }, uHM: { value: 1200 }, uCurv: { value: 1 / (2 * 6371e3) }, uAmbScat: { value: new T.Vector3(0.02, 0.03, 0.05) },
    uSkyIrr: { value: new T.Vector3(1, 1, 1) }, uGroundIrr: { value: new T.Vector3(0.3, 0.3, 0.3) }, uHorizon: { value: new T.Vector3(1, 1, 1) }, uZenith: { value: new T.Vector3(0.3, 0.5, 1) },
    uTime: { value: 0 }, uNight: { value: 0 }, uInvExp: { value: 1 }, uMoonDir: { value: new T.Vector3(0, 1, 0) }, uRealSunDir: { value: new T.Vector3(0, 1, 0) }, uHumidity: { value: 0.5 },
  };
  W.ATMU = U;

  // ---------------- transmittance LUT (optical depth toward a light) ----------------
  function buildLUT(hm) {
    const data = new Uint16Array(LUT_W * LUT_H * 4);
    for (let j = 0; j < LUT_H; j++) {
      const v = (j + 0.5) / LUT_H, h = v * v * 60000;
      for (let i = 0; i < LUT_W; i++) {
        const mu = ((i + 0.5) / LUT_W) * 1.35 - 0.35;
        const r = RE + h, s = Math.sqrt(Math.max(0, 1 - mu * mu));
        // earth hit?
        const b = r * mu, cG = r * r - RE * RE, dG = b * b - cG;
        let odR, odM;
        if (mu < 0 && dG > 0) { odR = 1e4; odM = 1e4; }
        else {
          const cT = r * r - RT * RT, tT = -b + Math.sqrt(b * b - cT);
          const N = 48; odR = 0; odM = 0;
          for (let k = 0; k < N; k++) {
            const t = (k + 0.5) / N * tT, px = s * t, py = r + mu * t;
            const hh = Math.max(0, Math.hypot(px, py) - RE);
            odR += Math.exp(-hh / HR); odM += Math.exp(-hh / hm);
          }
          odR *= tT / N / 1000; odM *= tT / N / 1000; // km
        }
        const o = (j * LUT_W + i) * 4;
        data[o] = T.DataUtils.toHalfFloat(Math.min(odR, 6e4)); data[o + 1] = T.DataUtils.toHalfFloat(Math.min(odM, 6e4)); data[o + 2] = 0; data[o + 3] = T.DataUtils.toHalfFloat(1);
      }
    }
    if (!U.uTransLUT.value) {
      const t = new T.DataTexture(data, LUT_W, LUT_H, T.RGBAFormat, T.HalfFloatType);
      t.magFilter = t.minFilter = T.LinearFilter; t.wrapS = t.wrapT = T.ClampToEdgeWrapping; t.needsUpdate = true;
      U.uTransLUT.value = t;
    } else { U.uTransLUT.value.image.data.set(data); U.uTransLUT.value.needsUpdate = true; }
  }

  // ---------------- shared GLSL ----------------
  const GLSL = `
uniform sampler2D uTransLUT; uniform vec3 uSunDir; uniform vec3 uSunE; uniform float uMie; uniform float uHM; uniform float uCurv; uniform vec3 uAmbScat;
const vec3 ATM_BR = vec3(5.8e-6, 13.5e-6, 33.1e-6); const float ATM_BMS = 21e-6; const float ATM_BME = 21e-6 / 0.9; const float ATM_HR = 8000.0;
vec3 atmSunT(float h, float mu) {
  vec2 uv = vec2(clamp((mu + 0.35) / 1.35, 0.0, 1.0) * (127.0 / 128.0) + 0.5 / 128.0, sqrt(clamp(h / 60000.0, 0.0, 1.0)) * (31.0 / 32.0) + 0.5 / 32.0);
  vec2 od = texture2D(uTransLUT, uv).rg * 1000.0;
  return exp(-(ATM_BR * od.x + ATM_BME * uMie * od.y));
}
float atmPhaseR(float c) { return 0.0596831 * (1.0 + c * c); }
float atmPhaseM(float c) { const float g = 0.76; float g2 = g * g; return 0.1193662 * (1.0 - g2) * (1.0 + c * c) / ((2.0 + g2) * pow(max(1.0 + g2 - 2.0 * g * c, 1e-4), 1.5)); }
// Aerial perspective between the camera and a point, in flat world coordinates on a curved Earth.
void atmAP(vec3 cam, vec3 p, out vec3 tr, out vec3 sc) {
  vec3 d = p - cam; float len = length(d);
  if (len < 1.0) { tr = vec3(1.0); sc = vec3(0.0); return; }
  float c = dot(d / len, uSunDir), pr = atmPhaseR(c), pm = atmPhaseM(c);
  float h2 = dot(d.xz, d.xz);
  const int N = 8; float ds = len / float(N);
  vec2 od = vec2(0.0); vec3 s = vec3(0.0);
  for (int i = 0; i < N; i++) {
    float f = (float(i) + 0.5) / float(N);
    float h = max(0.0, mix(cam.y, p.y, f) - f * (1.0 - f) * h2 * uCurv);
    float rr = exp(-h / ATM_HR), rm = exp(-h / uHM) * uMie;
    vec2 odm = od + vec2(rr, rm) * ds * 0.5;
    vec3 tv = exp(-(ATM_BR * odm.x + ATM_BME * odm.y));
    vec3 up = normalize(vec3(d.x * f * 2.0 * uCurv, 1.0, d.z * f * 2.0 * uCurv));
    vec3 ts = atmSunT(h, dot(up, uSunDir));
    s += tv * ts * (ATM_BR * rr * pr + ATM_BMS * rm * pm) * ds;
    od += vec2(rr, rm) * ds;
  }
  tr = exp(-(ATM_BR * od.x + ATM_BME * od.y));
  sc = s * uSunE + uAmbScat * (1.0 - tr);
}
`;
  // Sky radiance along a view ray (spherical Earth). Used for the sky dome, the IBL cube and the readback.
  const SKY_GLSL = `
uniform float uNight; uniform vec3 uMoonDir; uniform vec3 uRealSunDir; uniform float uTime;
vec2 raySphere(vec3 o, vec3 d, float r) { float b = dot(o, d), c = dot(o, o) - r * r, h = b * b - c; if (h < 0.0) return vec2(-1.0); h = sqrt(h); return vec2(-b - h, -b + h); }
float hash13(vec3 p) { p = fract(p * 0.1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
vec3 skyRadiance(vec3 camPos, vec3 dir, float disks) {
  const float RE = 6360e3, RT = 6420e3;
  vec3 o = vec3(0.0, RE + max(camPos.y, 1.0), 0.0);
  vec2 top = raySphere(o, dir, RT); vec2 gnd = raySphere(o, dir, RE);
  bool hitG = gnd.x > 0.0;
  float tMax = hitG ? gnd.x : top.y;
  float tMin = max(0.0, top.x);
  float c = dot(dir, uSunDir), pr = atmPhaseR(c), pm = atmPhaseM(c);
  const int N = 20; vec2 od = vec2(0.0); vec3 s = vec3(0.0);
  float seg = tMax - tMin;
  for (int i = 0; i < N; i++) {
    float f0 = float(i) / float(N), f1 = float(i + 1) / float(N);
    float t0 = tMin + seg * f0 * f0, t1 = tMin + seg * f1 * f1, ds = t1 - t0, t = 0.5 * (t0 + t1);
    vec3 p = o + dir * t; float r = length(p); float h = max(0.0, r - RE);
    float rr = exp(-h / ATM_HR), rm = exp(-h / uHM) * uMie;
    vec2 odm = od + vec2(rr, rm) * ds * 0.5;
    vec3 tv = exp(-(ATM_BR * odm.x + ATM_BME * odm.y));
    vec3 ts = atmSunT(h, dot(p / r, uSunDir));
    s += tv * ts * (ATM_BR * rr * pr + ATM_BMS * rm * pm) * ds;
    od += vec2(rr, rm) * ds;
  }
  vec3 tr = exp(-(ATM_BR * od.x + ATM_BME * od.y));
  vec3 col = s * uSunE + uAmbScat * (1.0 - tr);
  if (hitG) {
    vec3 n = normalize(o + dir * tMax); float mu = max(dot(n, uSunDir), 0.0);
    vec3 gIrr = uSunE * atmSunT(0.0, dot(n, uSunDir)) * mu + vec3(0.25, 0.3, 0.38) * length(uAmbScat) * 6.0;
    col += tr * vec3(0.09, 0.1, 0.08) * gIrr / 3.14159;
  } else if (disks > 0.5) {
    float cs = dot(dir, uRealSunDir);
    if (cs > 0.99998) { float limb = 1.0 - 0.6 * (1.0 - clamp((cs - 0.99998) / 0.00002, 0.0, 1.0)); col += tr * vec3(1.0, 0.96, 0.9) * 2.4e4 * limb * (1.0 - uNight); }
    col += tr * vec3(1.0, 0.9, 0.75) * 6.0 * pow(max(cs, 0.0), 1200.0) * (1.0 - uNight);
    float cm = dot(dir, uMoonDir);
    if (cm > 0.99997) col += tr * vec3(0.9, 0.92, 1.0) * 18.0 * uNight;
    // stars
    vec3 q = floor(dir * 420.0); float st = hash13(q);
    if (st > 0.9965) { float tw = 0.6 + 0.4 * sin(uTime * 3.0 + st * 200.0); col += tr * vec3(0.9, 0.93, 1.0) * pow((st - 0.9965) / 0.0035, 3.0) * 0.06 * tw * smoothstep(0.03, 0.0, dot(col, vec3(0.33))); }
  }
  return col;
}
`;
  W.ATM = { U, GLSL, SKY_GLSL, SUN_I, RE };

  // ---------------- global hook: curvature + aerial perspective on all built-in materials ----------------
  const VERT_DECL = '\nvarying vec3 vApT; varying vec3 vApS;\n' + GLSL;
  const VERT_CODE = `
#ifdef USE_FOG
  vec4 apWP = vec4(transformed, 1.0);
  #ifdef USE_INSTANCING
    apWP = instanceMatrix * apWP;
  #endif
  apWP = modelMatrix * apWP;
  vec2 apDD = apWP.xz - cameraPosition.xz;
  vec4 apCV = apWP; apCV.y -= dot(apDD, apDD) * uCurv;
  mvPosition = viewMatrix * apCV; gl_Position = projectionMatrix * mvPosition;
  atmAP(cameraPosition, apWP.xyz, vApT, vApS);
#endif
`;
  const FRAG_CODE = `
#ifdef USE_FOG
  #ifdef AP_ADDITIVE
    gl_FragColor.rgb *= vApT;
  #else
    gl_FragColor.rgb = gl_FragColor.rgb * vApT + vApS;
  #endif
#endif
`;
  T.Material.prototype.onBeforeCompile = function (shader) {
    if (this.isShaderMaterial || this.isMeshDepthMaterial || this.isMeshDistanceMaterial) return;
    if (shader.vertexShader.indexOf('#include <project_vertex>') < 0 || shader.fragmentShader.indexOf('#include <fog_fragment>') < 0) return;
    Object.keys(U).forEach(k => { shader.uniforms[k] = U[k]; });
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>' + VERT_DECL).replace('#include <project_vertex>', '#include <project_vertex>' + VERT_CODE);
    shader.fragmentShader = (this.blending === T.AdditiveBlending ? '#define AP_ADDITIVE\n' : '') + shader.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vApT; varying vec3 vApS;').replace('#include <fog_fragment>', FRAG_CODE);
  };
  T.Material.prototype.customProgramCacheKey = function () { return 'atm2' + (this.blending === T.AdditiveBlending ? 'A' : 'N') + this.onBeforeCompile.toString().length; };

  // ---------------- sky material ----------------
  function skyMaterial() {
    return new T.ShaderMaterial({
      uniforms: U, side: T.BackSide, depthWrite: false, depthTest: false, fog: false,
      vertexShader: 'varying vec3 vDir; void main(){ vec4 wp = modelMatrix * vec4(position,1.0); vDir = wp.xyz - cameraPosition; gl_Position = projectionMatrix * viewMatrix * wp; gl_Position.z = gl_Position.w * 0.99999; }',
      fragmentShader: GLSL + SKY_GLSL + 'varying vec3 vDir; void main(){ gl_FragColor = vec4(skyRadiance(cameraPosition, normalize(vDir), 1.0), 0.0); }',
    });
  }
  W.ATM.skyMaterial = skyMaterial;

  // ---------------- sun / moon ----------------
  // Simple solar geometry for latitude 24 N in late spring. North is -Z, east is +X.
  function sunDirAt(hours) {
    const lat = 24 * D2R, dec = 14 * D2R, H = (hours - 12.3) * 15 * D2R;
    const sel = Math.sin(lat) * Math.sin(dec) + Math.cos(lat) * Math.cos(dec) * Math.cos(H);
    const el = Math.asin(sel);
    const cosAz = (Math.sin(dec) - Math.sin(el) * Math.sin(lat)) / (Math.cos(el) * Math.cos(lat));
    let az = Math.acos(Math.max(-1, Math.min(1, cosAz))); if (Math.sin(H) > 0) az = 2 * Math.PI - az;
    return new T.Vector3(Math.cos(el) * Math.sin(az), Math.sin(el), -Math.cos(el) * Math.cos(az)).normalize();
  }
  W.sunDirAt = sunDirAt;

  // ---------------- per-flight controller ----------------
  class Atmosphere {
    constructor(renderer, opts) {
      this.r = renderer; this.opts = opts || {};
      this.hours = opts.hours !== undefined ? opts.hours : 12;
      this.weather = W.WEATHER[opts.weather] || W.WEATHER.clear; this.weatherKey = opts.weather || 'clear';
      this.flow = opts.timeFlow !== undefined ? opts.timeFlow : 1; // game seconds per real second
      this.sunLight = null;
      this.skyScene = new T.Scene();
      this.skyDomeCube = new T.Mesh(new T.SphereGeometry(1000, 32, 16), skyMaterial());
      this.skyScene.add(this.skyDomeCube);
      this.cubeRT = new T.WebGLCubeRenderTarget(64, { type: T.HalfFloatType, generateMipmaps: false });
      this.cubeCam = new T.CubeCamera(1, 5000, this.cubeRT);
      this.skyScene.add(this.cubeCam);
      this.pmrem = new T.PMREMGenerator(renderer);
      this.envRT = null;
      // equirect readback for ambient values
      this.readRT = new T.WebGLRenderTarget(32, 16, { type: T.HalfFloatType, depthBuffer: false });
      this.readScene = new T.Scene(); this.readCam = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1);
      this.readMat = new T.ShaderMaterial({
        uniforms: Object.assign({ uCam: { value: new T.Vector3() } }, U), depthTest: false, depthWrite: false,
        vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
        fragmentShader: GLSL + SKY_GLSL + 'uniform vec3 uCam; varying vec2 vUv; void main(){ float az = vUv.x * 6.2831853; float el = (vUv.y - 0.5) * 3.14159265; vec3 d = vec3(cos(el) * sin(az), sin(el), -cos(el) * cos(az)); gl_FragColor = vec4(skyRadiance(uCam, d, 0.0), 1.0); }',
      });
      this.readScene.add(new T.Mesh(new T.PlaneGeometry(2, 2), this.readMat));
      this.readBuf = new Uint16Array(32 * 16 * 4);
      this.last = { dir: new T.Vector3(), alt: -1e9, t: -1e9, key: '' };
      this.exposure = 1; this.exposureTarget = 1;
      this.applyWeather();
      this.updateSun(true);
    }
    setTime(hours) { this.hours = ((hours % 24) + 24) % 24; this.updateSun(true); this.dirty = true; }
    setWeather(key) { this.weatherKey = key; this.weather = W.WEATHER[key] || W.WEATHER.clear; this.wxBlend = null; this.applyWeather(); this.dirty = true; }
    applyWeather() {
      U.uMie.value = this.weather.mie; U.uHM.value = this.weather.hm; U.uHumidity.value = this.weather.humidity;
      buildLUT(this.weather.hm);
    }
    // Light used for scattering: the sun by day, the moon at night, cross-faded through twilight.
    updateSun() {
      const s = sunDirAt(this.hours); this.sunDir = s;
      U.uRealSunDir.value.copy(s);
      const moon = new T.Vector3(-s.x * 0.8 + 0.3, Math.max(0.35, -s.y * 0.9 + 0.25), -s.z * 0.8 - 0.2).normalize();
      U.uMoonDir.value.copy(moon);
      const el = Math.asin(s.y) / D2R;
      const smooth = W.smooth;
      let night;
      if (el > -5) { U.uSunDir.value.copy(s); const k = smooth(-5, -1.5, el); U.uSunE.value.set(SUN_I, SUN_I, SUN_I).multiplyScalar(k); night = 1 - smooth(-4, 2, el); }
      else { U.uSunDir.value.copy(moon); const k = smooth(-5, -9, el); U.uSunE.value.set(MOON_I * 0.85, MOON_I * 0.92, MOON_I).multiplyScalar(k); night = 1; }
      U.uNight.value = night;
      this.night = night > 0.5;
    }
    // Directional light colour = light transmitted to the camera's altitude
    sunAt(alt) {
      const d = U.uSunDir.value, mu = d.y;
      // CPU transmittance (same model as the LUT)
      const r = RE + Math.max(0, alt), b = r * mu, dG = b * b - (r * r - RE * RE);
      if (mu < 0 && dG > 0) return new T.Vector3(0, 0, 0);
      const tT = -b + Math.sqrt(b * b - (r * r - RT * RT)), s = Math.sqrt(Math.max(0, 1 - mu * mu));
      let odR = 0, odM = 0; const N = 32;
      for (let k = 0; k < N; k++) { const t = (k + 0.5) / N * tT, hh = Math.max(0, Math.hypot(s * t, r + mu * t) - RE); odR += Math.exp(-hh / HR); odM += Math.exp(-hh / this.weather.hm); }
      odR *= tT / N; odM *= tT / N;
      const E = U.uSunE.value;
      return new T.Vector3(E.x * Math.exp(-(BR[0] * odR + BME * this.weather.mie * odM)), E.y * Math.exp(-(BR[1] * odR + BME * this.weather.mie * odM)), E.z * Math.exp(-(BR[2] * odR + BME * this.weather.mie * odM)));
    }
    // Re-render the environment when the sky has changed enough to matter
    update(dt, camPos, scene, force) {
      U.uTime.value += dt;
      if (this.flow > 0 && dt > 0) { this.hours = (this.hours + dt * this.flow / 3600) % 24; this.updateSun(); }
      const L = this.last, now = U.uTime.value;
      const moved = L.dir.angleTo(U.uSunDir.value) > 0.006, alt = Math.abs(camPos.y - L.alt) > 2200, key = this.weatherKey;
      if (force || this.dirty || ((moved || alt) && now - L.t > 8) || key !== L.key) {
        this.dirty = false; L.dir.copy(U.uSunDir.value); L.alt = camPos.y; L.t = now; L.key = key;
        this.renderEnv(camPos, scene);
      }
      // sun light follows the camera altitude every frame (cheap)
      if (this.sunLight) {
        const c = this.sunAt(camPos.y), m = Math.max(c.x, c.y, c.z, 1e-6);
        this.sunLight.color.setRGB(c.x / m, c.y / m, c.z / m); this.sunLight.intensity = m;
      }
      this.exposure += (this.exposureTarget - this.exposure) * Math.min(1, dt * 1.5);
      U.uInvExp.value = 1 / Math.max(this.exposure, 0.05); // emissive effects are authored in display units
    }
    renderEnv(camPos, scene) {
      const r = this.r, prevRT = r.getRenderTarget();
      // readback for ambient terms (ambient-in-scatter set to zero while reading so it does not feed itself)
      const amb = U.uAmbScat.value.clone(); U.uAmbScat.value.set(0, 0, 0);
      this.readMat.uniforms.uCam.value.set(0, Math.max(1, camPos.y), 0);
      r.setRenderTarget(this.readRT); r.render(this.readScene, this.readCam);
      r.readRenderTargetPixels(this.readRT, 0, 0, 32, 16, this.readBuf);
      U.uAmbScat.value.copy(amb);
      const f = T.DataUtils.fromHalfFloat, sky = [0, 0, 0], gnd = [0, 0, 0], hor = [0, 0, 0], zen = [0, 0, 0];
      let ws = 0, wg = 0, wh = 0, wz = 0;
      for (let j = 0; j < 16; j++) {
        const el = ((j + 0.5) / 16 - 0.5) * Math.PI, sw = Math.abs(Math.sin(el)) * Math.cos(el);
        for (let i = 0; i < 32; i++) {
          const o = (j * 32 + i) * 4, c = [f(this.readBuf[o]), f(this.readBuf[o + 1]), f(this.readBuf[o + 2])];
          if (!isFinite(c[0])) continue;
          for (let k = 0; k < 3; k++) { if (el > 0) sky[k] += c[k] * sw; else gnd[k] += c[k] * sw; if (Math.abs(el) < 0.12 && el > 0) hor[k] += c[k]; if (el > 1.2) zen[k] += c[k]; }
          if (el > 0) ws += sw; else wg += sw; if (Math.abs(el) < 0.12 && el > 0) wh++; if (el > 1.2) wz++;
        }
      }
      // irradiance on an up/down facing plane = pi * cosine-weighted mean radiance
      const sE = sky.map(v => Math.PI * v / Math.max(ws, 1e-6)), gE = gnd.map(v => Math.PI * v / Math.max(wg, 1e-6));
      U.uSkyIrr.value.set(sE[0], sE[1], sE[2]); U.uGroundIrr.value.set(gE[0], gE[1], gE[2]);
      U.uHorizon.value.set(hor[0] / Math.max(wh, 1), hor[1] / Math.max(wh, 1), hor[2] / Math.max(wh, 1));
      U.uZenith.value.set(zen[0] / Math.max(wz, 1), zen[1] / Math.max(wz, 1), zen[2] / Math.max(wz, 1));
      // isotropic multiple-scattering stand-in: a fraction of the mean sky radiance
      U.uAmbScat.value.set(sE[0], sE[1], sE[2]).multiplyScalar(0.22 / Math.PI);
      // night floor so moonless scenes stay readable
      const nf = 0.004; U.uSkyIrr.value.addScalar(nf); U.uAmbScat.value.addScalar(nf * 0.05);
      // prefiltered environment from a cube render of the current sky
      this.cubeCam.position.set(0, Math.max(1, camPos.y), 0); this.skyDomeCube.position.copy(this.cubeCam.position);
      this.cubeCam.update(r, this.skyScene);
      const old = this.envRT;
      this.envRT = this.pmrem.fromCubemap(this.cubeRT.texture);
      if (scene) scene.environment = this.envRT.texture;
      if (old) old.dispose();
      r.setRenderTarget(prevRT);
      // exposure: aim the brightness of a lit mid-grey surface at a fixed display level
      const sun = this.sunAt(camPos.y), lum = v => 0.2126 * v.x + 0.7152 * v.y + 0.0722 * v.z;
      const surf = (lum(sun) * Math.max(0.15, U.uSunDir.value.y) + lum(U.uSkyIrr.value)) * 0.18 / Math.PI;
      const horizonLum = lum(U.uHorizon.value) * 0.22;
      this.exposureTarget = Math.max(0.08, Math.min(3.2, 0.15 / Math.max(surf, horizonLum, 1e-5)));
      if (this.firstEnv === undefined) { this.firstEnv = true; this.exposure = this.exposureTarget; }
    }
    dispose() { if (this.envRT) this.envRT.dispose(); this.cubeRT.dispose(); this.readRT.dispose(); this.pmrem.dispose(); }
  }
  W.Atmosphere = Atmosphere;
  // Time of day and weather for a sortie: from the settings, or picked at random ("auto")
  W.sortieEnvironment = function (opts, S) {
    const night = !!(opts.mission && opts.mission.night) || !!(opts.params && opts.params.night);
    const pickW = (list) => { let t = Math.random() * list.reduce((s, x) => s + x[1], 0); for (const x of list) { t -= x[1]; if (t <= 0) return x[0]; } return list[0][0]; };
    let tod = (opts.env && opts.env.tod && opts.env.tod !== 'auto' ? opts.env.tod : null) || (S && S.timeOfDay) || 'auto';
    if (night) tod = 'night';
    else if (tod === 'auto' || !W.TIMES[tod]) tod = pickW([['dawn', 1], ['morning', 3], ['noon', 2], ['afternoon', 3], ['dusk', 1.5]]);
    let wx = (opts.env && opts.env.weather && opts.env.weather !== 'auto' ? opts.env.weather : null) || (S && S.weather) || 'auto';
    if (!W.WEATHER[wx]) wx = pickW([['clear', 4], ['hazy', 1.5], ['humid', 2], ['cloudy', 1.5], ['rain', 0.7], ['storm', 0.3]]);
    const hours = W.TIMES[tod] + (tod === 'night' ? 0 : (Math.random() - 0.5) * 0.4);
    return { tod, hours, weather: wx };
  };
  buildLUT(1200);
})();

// Post-processing: HDR scene target, crepuscular rays (screen-space radial blur of the
// unoccluded sky around the sun; terrain, aircraft and clouds block it through the alpha
// channel), exposure and filmic tone mapping.
'use strict';
(function () {
  const W = window.WOS;
  const T = THREE;

  const QUAD_V = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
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
  // dither the start so few samples do not band
  float j = fract(sin(dot(vUv, vec2(12.9898, 78.233))) * 43758.5453);
  uv -= delta * j;
  for (int i = 0; i < NS; i++) { uv -= delta; sum += texture2D(tMask, clamp(uv, 0.0, 1.0)).r * illum * uWeight; illum *= uDecay; }
  gl_FragColor = vec4(vec3(sum), 1.0);
}`;
  const COMP_F = `
uniform sampler2D tScene; uniform sampler2D tRays; uniform float uExposure; uniform vec3 uRayCol; uniform float uRays; uniform float uNight; varying vec2 vUv;
vec3 aces(vec3 x) { const float a = 2.51, b = 0.03, c = 2.43, d = 0.59, e = 0.14; return clamp((x * (a * x + b)) / (x * (c * x + d) + e), 0.0, 1.0); }
vec3 toSRGB(vec3 c) { return mix(c * 12.92, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c)); }
void main() {
  vec3 c = texture2D(tScene, vUv).rgb;
  if (uRays > 0.0) c += texture2D(tRays, vUv).r * uRayCol * uRays;
  c = max(c, 0.0) * uExposure;
  // scotopic shift: dim scenes lose colour and turn blue
  float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
  c = mix(c, l * vec3(0.72, 0.85, 1.15), uNight * 0.65 * (1.0 - smoothstep(0.4, 1.5, l)));
  c = aces(c);
  float d = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) / 255.0;
  gl_FragColor = vec4(toSRGB(c) + d, 1.0);
}`;

  class Post {
    constructor(renderer) {
      this.r = renderer; this.w = 0; this.h = 0; this.rays = 'low';
      this.cam = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1);
      this.quad = new T.Mesh(new T.PlaneGeometry(2, 2)); this.quad.frustumCulled = false;
      this.scene = new T.Scene(); this.scene.add(this.quad);
      this.maskMat = new T.ShaderMaterial({ uniforms: { tScene: { value: null }, uInvProj: { value: new T.Matrix4() }, uCamWorld: { value: new T.Matrix4() }, uSunDir: { value: new T.Vector3() } }, vertexShader: QUAD_V, fragmentShader: MASK_F, depthTest: false, depthWrite: false });
      this.blurMats = {};
      this.compMat = new T.ShaderMaterial({ uniforms: { tScene: { value: null }, tRays: { value: null }, uExposure: { value: 1 }, uRayCol: { value: new T.Vector3(1, 1, 1) }, uRays: { value: 0 }, uNight: { value: 0 } }, vertexShader: QUAD_V, fragmentShader: COMP_F, depthTest: false, depthWrite: false });
    }
    blurMat(n) {
      if (!this.blurMats[n]) this.blurMats[n] = new T.ShaderMaterial({ defines: { NS: n }, uniforms: { tMask: { value: null }, uSun: { value: new T.Vector2() }, uDensity: { value: 0.9 }, uDecay: { value: 0.965 }, uWeight: { value: 0.04 } }, vertexShader: QUAD_V, fragmentShader: BLUR_F, depthTest: false, depthWrite: false });
      return this.blurMats[n];
    }
    setSize(w, h, samples) {
      if (w === this.w && h === this.h && samples === this.samples) return;
      this.w = w; this.h = h; this.samples = samples;
      if (this.rt) { this.rt.dispose(); this.mask.dispose(); this.raysRT.dispose(); }
      this.rt = new T.WebGLRenderTarget(w, h, { type: T.HalfFloatType, samples: samples || 0, depthBuffer: true });
      const k = 4;
      this.mask = new T.WebGLRenderTarget(Math.max(1, w / k | 0), Math.max(1, h / k | 0), { type: T.HalfFloatType, depthBuffer: false });
      this.raysRT = new T.WebGLRenderTarget(Math.max(1, w / k | 0), Math.max(1, h / k | 0), { type: T.HalfFloatType, depthBuffer: false });
    }
    pass(mat, target) { this.quad.material = mat; this.r.setRenderTarget(target); this.r.render(this.scene, this.cam); }
    // quality: 'off' | 'low' | 'high'
    render(scene, camera, atm, quality) {
      const r = this.r;
      r.setRenderTarget(this.rt); r.clear(); r.render(scene, camera);
      const A = W.ATM.U, sun = A.uSunDir.value;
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
      const c = this.compMat.uniforms;
      c.tScene.value = this.rt.texture; c.tRays.value = this.raysRT.texture; c.uRays.value = rays * 0.7;
      c.uExposure.value = atm ? atm.exposure : 1; c.uNight.value = W.ATM.U.uNight.value;
      if (atm) { const s = atm.sunAt(camera.position.y); c.uRayCol.value.set(s.x, s.y, s.z).multiplyScalar(0.06); }
      this.pass(this.compMat, null);
    }
  }
  W.Post = Post;
})();

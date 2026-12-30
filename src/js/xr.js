// Head tracking (opentrack's "UDP over network" output: TrackIR, webcams, phones) and virtual reality
// (WebXR on an OpenXR runtime: SteamVR, Oculus, Windows Mixed Reality).
'use strict';
(function () {
  const W = window.WOS;
  const T = THREE;
  const D2R = Math.PI / 180;

  const XR = W.XR = {
    raw: null, zero: [0, 0, 0, 0, 0, 0], q: new T.Quaternion(), pos: new T.Vector3(), on: false, last: 0,
    // ---------------- head tracking ----------------
    headSetting(S) {
      const on = S.headTrack === 'opentrack';
      if (on === this.on) return; this.on = on;
      if (window.wosAPI && window.wosAPI.head) window.wosAPI.head(on, 4242);
    },
    install() {
      if (window.wosAPI && window.wosAPI.onHead) window.wosAPI.onHead(d => { this.raw = d; this.last = performance.now(); });
      window.addEventListener('keydown', e => { if (e.code === 'F12' && this.raw) { this.zero = this.raw.slice(); e.preventDefault(); } }, true);
      const tryInit = () => { if (W.app && W.app.settings) this.headSetting(W.app.settings); else setTimeout(tryInit, 500); };
      tryInit();
    },
    active() { return this.on && this.raw && performance.now() - this.last < 1000; },
    // turn the free-look rotation by the tracked head; the position is returned in metres (cockpit only)
    applyHead(lq, f) {
      if (!this.active() || (f && f.vr)) { this.pos.set(0, 0, 0); return; }
      const d = this.raw, z = this.zero;
      const yaw = (d[3] - z[3]) * D2R, pitch = (d[4] - z[4]) * D2R, roll = (d[5] - z[5]) * D2R;
      this.q.setFromEuler(new T.Euler(pitch, -yaw, -roll, 'YXZ'));
      lq.multiply(this.q);
      this.pos.set((d[0] - z[0]) / 100, (d[1] - z[1]) / 100, (d[2] - z[2]) / 100).clampLength(0, 0.35);
    },

    // ---------------- virtual reality ----------------
    async supported() { try { return !!(navigator.xr && await navigator.xr.isSessionSupported('immersive-vr')); } catch (e) { return false; } },
    async enter(f) {
      if (f.vr) return;
      let session;
      try { session = await navigator.xr.requestSession('immersive-vr', { optionalFeatures: ['local-floor', 'bounded-floor'] }); }
      catch (e) { W.toast('The headset could not be started: ' + (e.message || e)); return; }
      const r = f.renderer;
      const dolly = new T.Group(); f.world.scene.add(dolly);
      const cam = f.camera, parent0 = cam.parent;
      dolly.add(cam);
      // the HUD canvas on a panel in front of the pilot
      const hc = document.getElementById('hud');
      const tex = new T.CanvasTexture(hc); tex.colorSpace = T.SRGBColorSpace;
      const asp = hc.width / Math.max(1, hc.height);
      const panel = new T.Mesh(new T.PlaneGeometry(0.9 * asp, 0.9), new T.MeshBasicMaterial({ map: tex, transparent: true, depthTest: false, depthWrite: false, toneMapped: false }));
      panel.position.set(0, -0.08, -1.35); panel.renderOrder = 999; panel.frustumCulled = false; dolly.add(panel);
      f.vr = { session, dolly, panel, tex, parent0, tone: r.toneMapping, toneExp: r.toneMappingExposure, camMode: f.camMode, fog0: f.world.scene.fog };
      // the screen's post-processing (aerial haze, colour grade, bloom) does not run in the headset:
      // distance fog in the sky's colour stands in for the haze
      f.world.scene.fog = new T.FogExp2(0xb7c7d6, 1 / 30000);
      f.camMode = 1;
      r.xr.enabled = true; r.xr.setReferenceSpaceType('local');
      r.toneMapping = T.ACESFilmicToneMapping;
      await r.xr.setSession(session);
      r.setAnimationLoop(t => f.loop(t));
      session.addEventListener('end', () => this.exit(f));
      if (f.paused) f.togglePause();
      f.hud.message('VR: look around with your head. The HUD floats in front of you.', W.HUDCOL.CYAN, 4);
    },
    exit(f) {
      const v = f.vr; if (!v) return;
      f.vr = null;
      const r = f.renderer;
      r.setAnimationLoop(null); r.xr.enabled = false; r.toneMapping = v.tone; r.toneMappingExposure = v.toneExp;
      v.dolly.remove(v.panel); v.panel.geometry.dispose(); v.panel.material.dispose(); v.tex.dispose();
      if (v.parent0) v.parent0.add(f.camera); else v.dolly.remove(f.camera);
      f.world.scene.remove(v.dolly); f.world.scene.fog = v.fog0 || null;
      f.camMode = v.camMode;
      if (f.running) requestAnimationFrame(f.loop);
      try { v.session.end(); } catch (e) { /* already ended */ }
    },
    // called instead of the post-processing pipeline while the headset is on
    render(f) {
      const v = f.vr, cam = f.camera, r = f.renderer;
      // updateCamera has just placed the camera at the eye point: move the dolly there and let the
      // headset pose take over the camera inside it
      v.dolly.position.copy(cam.position); v.dolly.quaternion.copy(cam.quaternion);
      cam.position.set(0, 0, 0); cam.quaternion.identity();
      v.dolly.updateMatrixWorld(true);
      const exp = W.ATM && W.ATM.U && W.ATM.U.uInvExp ? 1 / Math.max(1e-3, W.ATM.U.uInvExp.value) : 1;
      r.toneMappingExposure = exp;
      v.tex.needsUpdate = true;
      // haze colour and thickness follow the sun and the weather
      const fog = f.world.scene.fog;
      if (fog && fog.isFogExp2) {
        const sy = W.ATM && W.ATM.U && W.ATM.U.uSunDir ? W.ATM.U.uSunDir.value.y : 0.5, night = W.ATM && W.ATM.U && W.ATM.U.uNight && W.ATM.U.uNight.value > 0.5;
        const day = new T.Color(0xb7c7d6), dusk = new T.Color(0xd9a27a), dark = new T.Color(0x141c28);
        const c = night ? dark : sy < 0.15 ? dusk.lerp(day, Math.max(0, sy / 0.15)) : day;
        fog.color.copy(c);
        const wx = (f.world.atm && f.world.atm.weather) || 'clear';
        fog.density = 1 / ({ fog: 2500, storm: 7000, rain: 10000, hazy: 16000, humid: 18000, cloudy: 22000 }[wx] || 32000);
        r.setClearColor(c);
      }
      r.setRenderTarget(null);
      r.render(f.world.scene, cam);
    }
  };
  XR.install();
})();

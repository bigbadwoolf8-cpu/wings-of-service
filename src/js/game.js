// Flight session: renderer, camera, main loop, mission context, scoring.
'use strict';
(function () {
  const W = window.WOS;
  const T = THREE;
  const D2R = Math.PI / 180;
  const clamp = W.clamp;

  const pickW = a => a[Math.floor(Math.random() * a.length)];
  // swap the canopy glass for a clear material and give the cockpit interior a little light of its
  // own; undone when the camera leaves the cockpit
  let clearGlass = null;
  function isIn(o, root) { for (let p = o; p; p = p.parent) if (p === root) return true; return false; }
  const PIT = { uEye: { value: new T.Vector3() }, uR: { value: 1.6 } };
  const clipCache = new Map();
  function clipMat(m) {
    let k = clipCache.get(m); if (k) return k;
    k = m.clone(); const prev = m.onBeforeCompile, pk = m.customProgramCacheKey ? m.customProgramCacheKey.bind(m) : () => '';
    k.onBeforeCompile = function (sh, r) {
      if (prev) prev.call(this, sh, r);
      sh.uniforms.uPitEye = PIT.uEye; sh.uniforms.uPitR = PIT.uR;
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vPitW;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvPitW = (modelMatrix * vec4(transformed, 1.0)).xyz;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vPitW; uniform vec3 uPitEye; uniform float uPitR;').replace('void main() {', 'void main() {\n  if (distance(vPitW, uPitEye) < uPitR) discard;\n  if (!gl_FrontFacing) discard;');
    };
    k.customProgramCacheKey = () => pk() + 'pitClip'; k.side = T.DoubleSide;
    clipCache.set(m, k); return k;
  }
  W.PIT_CLIP = PIT;
  function dressCockpit(model, eye, on, hideNear, keep) {
    if (!clearGlass) clearGlass = new T.MeshPhysicalMaterial({ color: 0xffffff, transparent: true, opacity: 0.06, roughness: 0.05, metalness: 0, depthWrite: false, side: T.DoubleSide, envMapIntensity: 0.35 });
    const box = new T.Box3(), c = new T.Vector3();
    model.updateMatrixWorld(true);
    const inv = new T.Matrix4().copy(model.matrixWorld).invert();
    model.traverse(o => {
      if (!o.isMesh || !o.material || Array.isArray(o.material)) return;
      const ud = o.userData;
      if (!on) {
        if (ud.pitMat) { if (o.material !== clearGlass && !o.material.customProgramCacheKey().endsWith('pitClip')) o.material.dispose(); o.material = ud.pitMat; ud.pitMat = null; }
        if (ud.pitShadow !== undefined) { o.castShadow = ud.pitShadow; ud.pitShadow = undefined; }
        if (ud.pitVis !== undefined) { o.visible = ud.pitVis; ud.pitVis = undefined; }
        return;
      }
      if (keep && isIn(o, keep)) return;
      const m = o.material;
      const glass = m.transparent || (m.transmission || 0) > 0 || /glass|canop|visor|wind/i.test(m.name || '') || /glass|canop/i.test(o.name || '');
      if (glass && !hideNear) { ud.pitMat = m; o.material = clearGlass; ud.pitShadow = o.castShadow; o.castShadow = false; return; }
      // parts near the pilot's eye: lit from within (the panel glow and the light through the canopy)
      if (!o.geometry.boundingBox) o.geometry.computeBoundingBox();
      box.copy(o.geometry.boundingBox).applyMatrix4(o.matrixWorld).applyMatrix4(inv);
      box.getCenter(c);
      const dEye = c.distanceTo(eye), size = box.getSize(new T.Vector3()).length();
      // a built-in cockpit stands in for the model's own: whatever of the airframe lies within a
      // bubble round the eye (seats, frames, the model's own panels and canopy) is not drawn
      if (hideNear) { ud.pitMat = m; o.material = clipMat(m); return; }
      if (!hideNear && dEye < 2.6 && size < 6 && m.color) {
        const k = m.clone(); ud.pitMat = m;
        if (k.emissive) { k.emissive.copy(m.color).multiplyScalar(0.22); k.emissiveIntensity = 1; if (m.map && !k.emissiveMap) k.emissiveMap = m.map; }
        o.material = k;
      }
    });
  }

  class Flight {
    constructor(app) {
      this.app = app;
      this.canvas = document.getElementById('gl');
      this.renderer = new T.WebGLRenderer({ canvas: this.canvas, antialias: false, powerPreference: 'high-performance', logarithmicDepthBuffer: true });
      this.renderer.setPixelRatio(1);
      this.renderer.toneMapping = T.NoToneMapping;
      this.post = new W.Post(this.renderer);
      this.hud = new W.HUD(document.getElementById('hud'));
      this.camera = new T.PerspectiveCamera(65, 1, 0.5, 2.5e6);
      this.running = false; this.paused = false;
      window.addEventListener('resize', () => this.resize());
      this.resize();
      this.loop = this.loop.bind(this);
    }
    resize() {
      const w = window.innerWidth, h = window.innerHeight;
      this.renderer.setSize(w, h, false); this.camera.aspect = w / h; this.camera.updateProjectionMatrix();
      const q = this.settings && this.settings.quality, k = (this.renderScale || 1) * (this.settings && this.settings.laptop ? 0.72 : 1);
      this.post.setSize(Math.max(320, Math.round(w * k)), Math.max(180, Math.round(h * k)), q === 'low' ? 0 : q === 'high' ? 4 : 2);
    }
    // Resolution scale: fixed from the settings, or adapted to hold the frame rate ("auto")
    // Compile every shader the sortie can need now, at the start, instead of in the middle of the flight
    // (on Windows each new shader can freeze the game for a fraction of a second). The light count is
    // also fixed here: a light added later (an explosion flash, lightning) would make every material
    // in the scene compile again.
    warmShaders() {
      const r = this.renderer, w = this.world, sc = w.scene, cam = this.camera, P = this.plane, t0 = performance.now();
      try {
        if (!w.flashPool) { w.flashPool = []; for (let i = 0; i < 4; i++) { const l = new T.PointLight(0xffa860, 0, 400, 2); l.userData.t = 0; l.position.set(0, -1e4, 0); sc.add(l); w.flashPool.push(l); } }
        if (!w.boltLight) { w.boltLight = new T.PointLight(0xc8d4ff, 0, 20000, 2); w.boltLight.position.set(0, -1e4, 0); sc.add(w.boltLight); }
        // one of each weapon and effect, hidden far below the ground while the shaders compile
        const kit = new T.Group(); kit.position.set(cam.position.x, -2e4, cam.position.z); sc.add(kit);
        const add = o => { if (o) { kit.add(o); o.traverse(c => { c.frustumCulled = false; }); } };
        try { if (W.makeAAM) { add(W.makeAAM('srm')); add(W.makeAAM('mrm')); } } catch (e) { /* none */ }
        try { if (W.makeBomb) add(W.makeBomb()); } catch (e) { /* none */ }
        try { if (W.Forces && W.Forces.heloModel) add(W.Forces.heloModel(true)); } catch (e) { /* none */ }
        // flare sprites and the lightning bolt's glowing ribbon
        { const c = document.createElement('canvas'); c.width = c.height = 4; add(new T.Sprite(new T.SpriteMaterial({ map: new T.CanvasTexture(c), blending: T.AdditiveBlending, depthWrite: false, transparent: true }))); }
        { const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute([0, 0, 0, 1, 0, 0, 0, 1, 0], 3)); add(new T.Mesh(g, new T.MeshBasicMaterial({ color: 0xffffff, transparent: true, depthWrite: false, blending: T.AdditiveBlending, side: T.DoubleSide, fog: false }))); }
        // compile for the HDR target the frame is really drawn into (linear output), not the screen
        const rt = new T.WebGLRenderTarget(4, 4, { type: T.HalfFloatType }); const prevRT = r.getRenderTarget(); r.setRenderTarget(rt);
        r.compile(sc, cam);
        // the cockpit versions of the player's materials (used when looking from inside)
        const swaps = [], vis = [];
        P.model.traverse(o => { if (!o.visible) { vis.push(o); o.visible = true; } if (o.isMesh && o.material && !Array.isArray(o.material)) { swaps.push([o, o.material]); o.material = clipMat(o.material); } });
        r.compile(sc, cam);
        swaps.forEach(([o, m]) => { o.material = m; });
        r.compile(sc, cam);
        vis.forEach(o => { o.visible = false; });
        if (W.setGenericCockpit && !(P.model.userData.cockpit && P.model.userData.eye)) { W.setGenericCockpit(P.model, P.ac, true); r.compile(sc, cam); W.setGenericCockpit(P.model, P.ac, false); }
        sc.remove(kit);
        r.setRenderTarget(prevRT); rt.dispose();
      } catch (e) { console.error('warm', e); try { this.renderer.setRenderTarget(null); } catch (x) { /* ok */ } }
      this.warmMs = Math.round(performance.now() - t0);
    }
    adaptResolution(dt) {
      const S = this.settings || {}, mode = S.resolution || 'auto';
      if (mode !== 'auto') { const k = +mode / 100 || 1; if (k !== this.renderScale) { this.renderScale = k; this.resize(); } return; }
      const P = this.perf || (this.perf = { acc: 0, n: 0, t: 0 });
      P.acc += dt; P.n++; P.t += dt;
      if (P.t < 1.5) return;
      const avg = P.acc / P.n; P.acc = 0; P.n = 0; P.t = 0;
      let k = this.renderScale || 1;
      if (avg > 1 / 44 && k > 0.5) k = Math.max(0.5, k - 0.1);
      else if (avg < 1 / 57 && k < 1) k = Math.min(1, k + 0.05);
      if (k !== this.renderScale) { this.renderScale = k; this.resize(); }
      // still slow at the lowest resolution: switch off the heaviest effects one at a time
      // (volumetric clouds, god rays, motion blur and reflections, shadows, bloom); kept for the session
      const A = this.app;
      if (k <= 0.5 && avg > 1 / 36) { P.slow = (P.slow || 0) + 1; if (P.slow >= 2 && (A.degrade || 0) < 5) { A.degrade = (A.degrade || 0) + 1; P.slow = 0; this.hud.message('Graphics lowered to hold the frame rate (' + ['', 'clouds', 'god rays', 'reflections', 'shadows', 'bloom'][A.degrade] + ' off)', W.HUDCOL.CYAN, 3); if (A.degrade >= 4) this.renderer.shadowMap.enabled = false; } }
      else P.slow = 0;
    }

    // opts: { ac, insignia, mission (def), params, branch, nation, onEnd }
    start(opts) {
      this.opts = opts;
      const S = this.settings = this.app.settings;
      this.camera.fov = S.fov || 65; this.camera.updateProjectionMatrix();
      W.audio.init(); W.audio.setVolume(S.volume); W.audio.voiceOn = S.voice;
      const env = W.sortieEnvironment(opts, S);
      // season from the setting or the career calendar
      { const st = this.app.state, inCareer = st && !opts.free && !opts.dev; this.season = W.seasonFor(S, inCareer ? (st.date || Date.now()) : Date.now()); W.SEASON = this.season; }
      const night = !!(opts.mission.night || (opts.params && opts.params.night)) || env.tod === 'night';
      const shadows = S.quality !== 'low' && (this.app.degrade || 0) < 4;
      this.renderer.shadowMap.enabled = shadows; this.renderer.shadowMap.type = T.PCFSoftShadowMap;
      this.envInfo = env;
      // weather that changes during the sortie (only when the weather was left to chance)
      this.frontPlan = null;
      { const wxSet = (opts.env && opts.env.weather && opts.env.weather !== 'auto' && opts.env.weather !== 'random') || (S.weather && S.weather !== 'auto');
        const next = { clear: ['cloudy', 'hazy'], hazy: ['cloudy', 'fog'], humid: ['rain', 'fog'], cloudy: ['rain', 'clear'], rain: ['storm', 'cloudy'], storm: ['rain'], fog: ['hazy', 'clear'] }[env.weather];
        if (!wxSet && next && Math.random() < 0.45) { let to = next[Math.floor(Math.random() * next.length)]; if (to === 'fog' && night) to = 'cloudy'; this.frontPlan = { to, delay: 240 + Math.random() * 480, dur: 180 + Math.random() * 120 }; } }
      if (this.world) { this.world.dispose(); this.world = null; }
      this.world = new W.World(this.renderer, { night, quality: S.quality, hours: env.hours, weather: env.weather, timeFlow: 1 });
      if (this.frontPlan) this.world.startFront(this.frontPlan.to, this.frontPlan.delay, this.frontPlan.dur);
      if (W.Forces) W.Forces.reset(); this.rec = null; this.replay = null; this.photo = null; this.hudHidden = false; if (W.Replay) W.Replay.hookWorld(this);
      this.resize();
      if (opts.mission.carrier && opts.branch.carrier) this.world.addCarrier(opts.branch.carrier);
      if (opts.mission.fclp) this.world.addFCLPBox();
      if (W.Livery) { const mk = S.markings || 'auto'; W.Livery.low = mk === 'lowvis' || (mk === 'auto' && (night || opts.ac.role === 'ew')); W.Livery.next = null; }
      // parked aircraft at home field
      const parked = (opts.branch.aircraft || []).slice(0, 6).map(id => W.AC[id]).filter(Boolean);
      this.world.addParked(parked, opts.insignia);
      this.weapons = new W.Weapons(this.world.scene, this.world);
      // loadout: stores, weight, drag, signature and fuel (operational missions choose one at the briefing)
      const lo = this.loadout = W.resolveLoadout(opts.ac, opts.mission);
      // livery: the pilot keeps one serial through a career; low-vis markings at night and on EW sorties
      if (W.Livery) {
        const st = this.app.state, nm = (st && (st.callsign || st.name)) || 'pilot';
        let hsh = 7; for (let i = 0; i < nm.length; i++) hsh = (hsh * 31 + nm.charCodeAt(i)) % 9973;
        const nation = opts.nation, navy = !!(nation && nation.branches && opts.branch === nation.branches.navy) || !!(opts.mission && opts.mission.carrier);
        W.Livery.next = Object.assign({ slot: 10 + hsh % 90, navy, seed: (hsh % 100) / 37 }, W.paintFor ? W.paintFor() : {});
        if (W.Livery.next.slot === undefined) W.Livery.next.slot = 10 + hsh % 90; if (W.Livery.next.seed === undefined) W.Livery.next.seed = (hsh % 100) / 37;
      }
      const model = W.buildAircraft(Object.assign({}, opts.ac, { aam: lo.srm + lo.mrm, bombs: lo.bombs }), opts.insignia);
      if (W.Livery) W.Livery.next = null;
      this.world.scene.add(model);
      this.plane = new W.Plane(opts.ac, model);
      this.plane.fm = S.flightModel === 'sim' ? 'sim' : 'arcade';
      this.plane.massK = lo.massK; this.plane.dragK = lo.dragK; this.rcs = lo.rcs;
      this.markers = []; this.objectives = []; this.threats = []; this.ais = []; this.targets = [];
      this.missionTime = 0; this.timeScale = 1; this.ended = false; this.endTimer = 0; this.result = null;
      this.cockpit = false; this.camMode = 0; this.camQuat = new T.Quaternion(); this.camPos = new T.Vector3();
      this.ammo = W.makeAmmo(opts.ac.guns ? 600 : 0, lo.srm, lo.mrm, lo.bombs);
      this.weaponSel = this.ammo.aam > 0 ? 'aam' : this.ammo.bombs > 0 ? 'bomb' : 'gun';
      this.aamKind = this.ammo.mrm > 0 ? 'mrm' : 'srm';
      this.lockT = 0; this.lockTarget = null; this.targetIdx = 0;
      this.metrics = {
        time: 0, jerk: 0, gOnset: 0, hiThrottle: 0, gSum: 0, spdSum: 0, prec: [], quirks: { lowFly: 0, bingo: 0, overG: 0, stall: 0, hardLand: 0, bolter: 0, overspeed: 0, crash: 0 },
        lastIn: { pitch: 0, roll: 0 }, lastG: 1, lowT: -99, stallT: -99, ogT: -99, osT: -99, kills: 0, shots: 0, hits: 0
      };
      const ctx = this.ctx = new W.MissionContext(this);
      this.cmdr = new W.Commander(this, !!opts.training);
      this.spawn(opts.mission.start || 'runway', opts.mission.startOpts || {});
      opts.mission.setup(ctx, opts.params || {});
      if (lo.fuel !== 1) this.plane.fuel = Math.min(this.plane.fuel * lo.fuel, lo.fuel);
      W.Combat.start(this);
      W.GFX.start(this);
      if (W.Realism) W.Realism.start(this);
      ['onTouchdown', 'onKill', 'onLiftoff', 'onLeftDeck', 'onLaunched', 'onSimHit', 'onPlayerHit', 'onBomb'].forEach(k => {
        if (typeof opts.mission[k] === 'function') ctx[k] = (...a) => opts.mission[k](ctx, ...a);
      });
      this.atc = S.atc !== false && W.ATC ? new W.ATC(this) : null;
      const gs = S.guide || 'early';
      this.guide = (gs === 'always' || (gs !== 'off' && opts.training && W.GUIDE_EARLY.indexOf(opts.mission.id) >= 0)) && W.FlightGuide ? new W.FlightGuide(this.world.scene, opts.ac) : null;
      this.world.prepare(this.plane.pos);
      if (this.lastShadows !== shadows) { this.world.scene.traverse(o => { if (o.material) [].concat(o.material).forEach(m => { m.needsUpdate = true; }); }); this.lastShadows = shadows; }
      { const gu = this.plane.model.userData.gear; if (gu && gu.snap) gu.snap(this.plane.gear); }
      this.plane.syncModel(0, 0);
      this.snapCamera();
      this.warmShaders();
      this.running = true; this.paused = false;
      this.app.input.active = true;
      document.getElementById('flight').classList.remove('hidden');
      document.getElementById('flight').style.cursor = S.mouseSteer ? 'crosshair' : 'default';
      this.last = performance.now();
      this.hud.msgs = [];
      this.captureMouse();
      requestAnimationFrame(this.loop);
    }

    spawn(kind, o) {
      const P = this.plane, R = W.RUNWAY, C = this.world.carrier;
      P.onGround = false; P.vel.set(0, 0, 0);
      if (kind === 'runway') {
        P.pos.set(o.x || 0, (o.elev !== undefined ? o.elev : R.elev) + 0.25 + P.gearH, o.z !== undefined ? o.z : R.south - 80);
        P.setAttitude(0, 0, 0); P.onGround = true; P.throttle = 0; P.gear = true; P.flaps = P.ac.prop ? 0.3 : 0.5; P.brake = false;
      } else if (kind === 'air') {
        P.pos.set(o.x || 0, o.alt || 1200, o.z || 0);
        const spd = o.speed || Math.max(P.ac.vs * 1.8, Math.min(P.ac.vmax * 0.6, 200));
        P.flaps = o.flaps || 0;
        P.setAttitude(o.hdg || 0, this.trimAlpha(P, spd, o.alt || 1200), 0);
        const h = (o.hdg || 0) * Math.PI / 180;
        P.vel.set(Math.sin(h) * spd, 0, -Math.cos(h) * spd);
        P.throttle = o.throttle || 0.7; P.gear = !!o.gear; P.flaps = o.flaps || 0; P.hook = !!o.hook;
        if (o.nozzle) { P.nozzle = P.nozzleTarget = o.nozzle; }
      } else if (kind === 'cat' && C) {
        const cat = C.cats ? C.cats[0] : null;
        if (cat) { const p = C.world(cat.x, 0, cat.z); P.pos.set(p.x, C.deckH + P.gearH, p.z); P.cat = null; P.holdBrake = true; }
        P.setAttitude(0, 0, 0); P.onGround = true; P.vel.copy(C.vel()); P.flaps = 0.5; P.gear = true; P.throttle = 0.6;
        this.catReady = true; if (W.CarrierOps) W.CarrierOps.begin(this);
      } else if (kind === 'deckRun' && C) {
        const p = C.world(-C.cfg.beam * 0.12, 0, C.cfg.length * (C.cfg.type === 'stovl' ? 0.32 : 0.2));
        P.pos.set(p.x, C.deckH + P.gearH, p.z); P.setAttitude(0, 0, 0); P.onGround = true; P.vel.copy(C.vel());
        P.flaps = 0.5; P.gear = true; P.throttle = 0.5; P.holdBrake = true; this.deckRunReady = true;
      } else if (kind === 'carrierApproach' && C) {
        const d = o.dist || 4500;
        const gp = C.glidePoint(d);
        P.pos.copy(gp); if (C.cfg.type === 'stovl') { P.pos.y = 300; }
        const tgt = C.glidePoint(0);
        const dir = tgt.clone().sub(P.pos); const hd = (Math.atan2(dir.x, -dir.z) * 180 / Math.PI + 360) % 360;
        const spd = C.cfg.type === 'stovl' ? 90 : P.ac.vs * 0.78 * 1.25 + 8;
        P.gear = true; P.flaps = 1; P.hook = !!P.ac.hook; P.throttle = 0.45;
        const gam = C.cfg.type === 'stovl' ? 0 : -3.5;
        P.setAttitude(hd, this.trimAlpha(P, spd, P.pos.y) + gam, 0);
        const h = hd * Math.PI / 180, g = gam * Math.PI / 180;
        P.vel.set(Math.sin(h) * Math.cos(g) * spd, Math.sin(g) * spd, -Math.cos(h) * Math.cos(g) * spd).add(this.world.wind);
      }
    }

    // angle of attack (deg) giving 1 g of lift at this speed
    trimAlpha(P, V, alt) {
      const sigma = Math.exp(-alt / 8500), vs = P.ac.vs * (1 - 0.22 * P.flaps);
      return Math.min(P.alphaStall * 0.9, P.alphaStall * Math.pow(vs / V, 2) / sigma) * 180 / Math.PI;
    }
    snapCamera() { if (this.post) this.post.cut(); this.updateCamera(1, true); }
    updateCamera(dt, snap) {
      const P = this.plane, cam = this.camera, L = P.model.userData.length || 15;
      const ud = P.model.userData, S = this.settings || {};
      const inCockpit = this.camMode === 1;
      this.app.input.cockpit = inCockpit;
      const look = this.app.input.look || { yaw: 0, pitch: 0 };
      const lq = this._lq = this._lq || new T.Quaternion(), le = this._le = this._le || new T.Euler(0, 0, 0, 'YXZ');
      le.set(look.pitch, look.yaw, 0, 'YXZ'); lq.setFromEuler(le);
      if (W.XR) W.XR.applyHead(lq, this);
      const pit = inCockpit && ud.cockpit && ud.eye && S.cockpitView !== false;
      const gen = inCockpit && !pit && S.cockpitView !== false && W.setGenericCockpit;
      if (!gen && ud.genPit && ud.genPit.visible) W.setGenericCockpit(P.model, P.ac, false);
      // from inside a modelled cockpit the canopy is made nearly clear (no tint, no shadow on the
      // pilot) and the panel lit a little, so the world outside and the instruments can be seen
      if (!inCockpit && this._dressed) { dressCockpit(this._dressed, null, false); this._dressed = null; }
      const near = inCockpit ? 0.04 : 0.5;
      if (cam.near !== near) { cam.near = near; cam.updateProjectionMatrix(); }
      if (inCockpit) {
        let eye = pit ? ud.eye : gen ? W.setGenericCockpit(P.model, P.ac, true) : null;
        const want = eye ? P.model : null, mode = pit ? 'pit' : 'gen';
        if (this._dressed && (this._dressed !== want || this._dressMode !== mode)) { dressCockpit(this._dressed, null, false); this._dressed = null; }
        if (want && !this._dressed) { dressCockpit(P.model, eye, true, !pit, ud.genPit); this._dressed = P.model; this._dressMode = mode; }
        if (!pit && ud.genPit) {
          // the bubble follows the head; the built-in panel's own light is set against the exposure
          PIT.uR.value = ud.genPit.userData.kind === 'heavy' ? 2.3 : 1.25;
          const inv = W.ATM && W.ATM.U.uInvExp ? W.ATM.U.uInvExp.value : 1;
          if (!ud.genPit.userData.mats) { const ms = new Set(); ud.genPit.traverse(o => { if (o.isMesh) [].concat(o.material).forEach(q => { if (q.emissive) ms.add(q); }); }); ud.genPit.userData.mats = [...ms]; ud.genPit.userData.mats.forEach(q => { q.userData.ei = q.emissiveMap ? 0.5 : 0.8; }); }
          ud.genPit.userData.mats.forEach(q => { q.emissiveIntensity = q.userData.ei * Math.min(12, inv); });
        }
        if (eye) {
          // inside the cockpit: eye point of the model, moved with the airframe, the head turned by
          // free look (leaning a little towards the side it looks at), small shake from g and buffet
          P.model.updateMatrixWorld(true);
          const head = this._head = this._head || new T.Vector3();
          head.copy(eye); if (W.XR) head.add(W.XR.pos); head.x += -Math.sin(look.yaw) * 0.12; head.y += Math.max(0, -look.pitch) * -0.05 + Math.abs(Math.sin(look.yaw)) * 0.03; head.z += (1 - Math.cos(look.yaw)) * 0.1;
          cam.position.copy(head).applyMatrix4(P.model.matrixWorld);
          PIT.uEye.value.copy(cam.position);
          const sh = Math.min(0.02, Math.abs((P.gLoad || 1) - 1) * 0.0015 + (P.buffet || 0) * 0.01 + (this.cloudShake || 0) * 0.02);
          if (sh > 0.0005) cam.position.addScaledVector(P.up, (Math.random() - 0.5) * sh).addScaledVector(P.right || P.up, (Math.random() - 0.5) * sh * 0.6);
          cam.quaternion.copy(P.quat).multiply(lq);
          P.model.visible = true;
          if (ud.propDisc) ud.propDisc.visible = true;
          return;
        }
        cam.position.copy(P.pos).addScaledVector(P.up, L * 0.08 + 0.6).addScaledVector(P.fwd, L * 0.28);
        cam.quaternion.copy(P.quat).multiply(lq);
        P.model.visible = false;
        return;
      }
      P.model.visible = true;
      if (this.camMode === 2) {
        // fly-by camera
        if (!this.flyby || this.flyby.distanceTo(P.pos) > 900 || snap) this.flyby = P.pos.clone().addScaledVector(P.vel.lengthSq() > 4 ? P.vel.clone().normalize() : P.fwd, 500).add(new T.Vector3(40, 15, 0));
        cam.position.copy(this.flyby); cam.lookAt(P.pos);
        return;
      }
      const k = snap ? 1 : Math.min(1, dt * 4);
      // in post-stall manoeuvres the chase camera follows the flight path, not the nose, so the jet is
      // seen rearing up in a cobra or turning flat in a spin
      const camAim = this._camAim = this._camAim || new T.Quaternion();
      camAim.copy(P.quat);
      if (P.psm && P.V > 15) {
        const w = W.smooth(0.3, 0.75, Math.abs(P.alpha));
        if (w > 0) {
          const fdir = P.vel.clone().normalize(), up = P.up.clone().addScaledVector(fdir, -P.up.dot(fdir));
          if (up.lengthSq() < 1e-4) up.set(0, 1, 0).addScaledVector(fdir, -fdir.y);
          const m4 = new T.Matrix4().lookAt(new T.Vector3(), fdir, up.normalize());
          camAim.slerp(new T.Quaternion().setFromRotationMatrix(m4), w);
        }
      }
      this.camQuat.slerp(camAim, k);
      // chase camera: free look swings it around the aircraft
      const oq = this._oq = this._oq || new T.Quaternion();
      oq.copy(this.camQuat).multiply(lq);
      const back = new T.Vector3(0, L * 0.28 + 2, L * 1.35 + 10).applyQuaternion(oq);
      const want = P.pos.clone().add(back);
      const swinging = Math.abs(look.yaw) + Math.abs(look.pitch) > 0.02;
      if (snap || swinging) this.camPos.copy(want); else this.camPos.lerp(want, Math.min(1, dt * 10));
      const gh = this.world.groundHeight(this.camPos.x, this.camPos.z) + 2;
      if (this.camPos.y < gh) this.camPos.y = gh;
      cam.position.copy(this.camPos);
      const lookAt = P.pos.clone().addScaledVector(new T.Vector3(0, 1, 0).applyQuaternion(oq), L * 0.12);
      cam.up.copy(new T.Vector3(0, 1, 0).applyQuaternion(oq));
      cam.lookAt(lookAt);
    }

    // inside a cloud: the view whites out, the air gets rough (buffet, gusts, rumble)
    cloudEffects(dt) {
      const C = this.world.clouds, P = this.plane;
      if (!C || !C.densityAt) return;
      this.cloudT = (this.cloudT || 0) - dt;
      if (this.cloudT <= 0) { this.cloudT = 0.05; this.cdCam = C.densityAt(this.camera.position); this.cdPlane = C.densityAt(P.pos); }
      const tgt = this.cdCam || 0;
      this.fogK = (this.fogK || 0) + (tgt - (this.fogK || 0)) * Math.min(1, dt * 6);
      const el = document.getElementById('cloudfog');
      if (el) {
        const s = W.ATM.U.uSunDir.value.y, li = Math.max(0.06, Math.min(1, s * 1.6 + 0.3)) * (W.ATM.U.uNight.value > 0.5 ? 0.25 : 1);
        el.style.background = 'rgb(' + Math.round(196 * li) + ',' + Math.round(203 * li) + ',' + Math.round(212 * li) + ')';
        el.style.opacity = Math.min(0.97, this.fogK * 1.2).toFixed(3);
      }
      const d = this.cdPlane || 0;
      this.cloudShake = d;
      if (d > 0.05 && !P.onGround && !P.crashed && dt > 0) {
        const k = d * Math.min(1.5, P.V / 120) * dt;
        const e = this._ce = this._ce || new T.Euler(), q = this._cq = this._cq || new T.Quaternion();
        e.set((Math.random() - 0.5) * 0.9 * k, (Math.random() - 0.5) * 0.4 * k, (Math.random() - 0.5) * 1.4 * k);
        P.quat.multiply(q.setFromEuler(e)).normalize();
        P.vel.y += (Math.random() - 0.5) * 9 * k;
        if (Math.random() < dt * 4) this.app.input.rumble(0.25 + d * 0.4, 90);
        if (!this.imcSaid || this.missionTime - this.imcSaid > 60) { this.imcSaid = this.missionTime; this.hud.message('In cloud: fly the instruments', W.HUDCOL.CYAN, 2.5); }
      }
    }

    loop(now) {
      if (!this.running) return;
      if (!this.vr) requestAnimationFrame(this.loop);
      // a missed frame is simulated in full (up to 0.1 s) and the step is smoothed so uneven frame
      // pacing does not make the motion judder
      const raw = Math.max(0, Math.min(0.1, (now - this.last) / 1000)); this.last = now;
      this.dtS = this.dtS ? this.dtS + (raw - this.dtS) * 0.3 : raw;
      if (Math.abs(raw - this.dtS) > 0.05) this.dtS = raw;
      this.adaptResolution(raw);
      this.fps = this.fps ? this.fps + ((raw > 0 ? 1 / raw : 60) - this.fps) * 0.05 : 60;
      if (this.settings && this.settings.showFps && this.hud && this.hud.setFps) this.hud.setFps(this.fps, this.renderScale || 1);
      this.frame(this.dtS);
    }
    // One simulation + render frame. `forced` lets tests inject input without the keyboard.
    frame(dt, forced, noRender) {
      if (this.photo && !noRender) { W.Replay.photoFrame(this, dt); return; }
      if (this.replay && !noRender) { W.Replay.frame(this, dt); return; }
      let inp = forced || this.app.input.poll(dt);
      if (!forced && this.app.input.action('pause') && !this.ended) { this.togglePause(); }
      if (this.paused) { if (!noRender) this.draw(); return; }
      if (!forced) { W.Combat.actions(this, dt); this.handleActions(inp, dt); }
      if (W.Physio.blocksInput(this)) { inp = Object.assign({}, inp, { pitch: 0, roll: 0, yaw: 0, fire: false }); }
      const steps = this.timeScale > 1 ? this.timeScale * 2 : 2;
      const sdt = dt * (this.timeScale) / steps;
      const air = W.Realism ? W.Realism.env(this, dt * this.timeScale) : {};
      const env = { wind: this.world.wind, surface: (x, z) => this.world.surfaceAt(x, z), carrier: this.world.carrier, fuelScale: this.opts.mission.fuelScale || 1, gust: air.gust, turbRate: air.rate };
      for (let i = 0; i < steps; i++) {
        if (!this.ended || !this.plane.crashed) this.plane.step(sdt, inp, env);
        if (this.world.carrier) this.world.carrier.update(sdt);
      }
      const gdt = dt * this.timeScale;
      this.missionTime += gdt;
      this.plane.syncModel(gdt, 0);
      if (W.Maneuver) W.Maneuver.update(this, gdt);
      if (W.Realism) W.Realism.update(this, gdt);
      this.ais.forEach(a => { if (a.alive && a.update) a.update(gdt); if (a.alive) a.step(gdt); });
      const allTargets = this.targets.concat(this.ais).concat([this.playerTarget()]);
      this.weapons.update(gdt, allTargets, (t, kind, owner, at) => this.onHit(t, kind, owner, at));
      if (inp.fire && this.ammo.gun > 0 && !this.plane.onGround && !this.ended) {
        if (this.weapons.fireGun(this.plane, gdt)) { this.ammo.gun--; W.audio.gun(); this.metrics.shots++; if (this.ammo.gun % 4 === 0) this.app.input.rumble(0.35, 60); }
      }
      this.updateLock(gdt);
      this.processEvents();
      this.track(gdt, inp);
      if (!this.ended) this.opts.mission.update(this.ctx, gdt);
      if (this.guide && !this.ended) this.guide.update(this.ctx, gdt);
      if (!this.ended) this.cmdr.update(gdt);
      if (!this.ended || !this.plane.crashed) W.Combat.update(this, gdt);
      if (W.DamageFX) W.DamageFX.update(this, gdt);
      if (W.Forces) W.Forces.update(this, gdt);
      if (W.Achv) W.Achv.update(this, gdt);
      if (W.Net && this.net) W.Net.update(this, gdt);
      if (W.Perf && !noRender) W.Perf.update(this, gdt);
      if (W.Replay) W.Replay.record(this, gdt);
      if (W.CarrierOps && this.world.carrier) W.CarrierOps.update(this, gdt);
      { const F = this.world.front; if (F && !F.told && F.t > -45) { F.told = true; const msg = { rain: 'Weather: rain moving in from the west', storm: 'Weather: thunderstorms building, expect turbulence', fog: 'Weather: fog forming in the valleys, the field may go below minimums', cloudy: 'Weather: cloud thickening', clear: 'Weather: clearing from the west', hazy: 'Weather: haze thickening' }[F.to]; if (msg) { this.hud.message(msg, W.HUDCOL.CYAN, 5); if (this.cmdr && this.cmdr.say) this.cmdr.say('wx', msg.replace('Weather: ', 'Weather update: '), 3, 1); } } }
      if (this.atc && !this.ended) this.atc.update(gdt);
      if (W.Eject) W.Eject.update(this, gdt);
      if (this.plane.crashed && !this.ended) {
        this.world.explosion(this.plane.pos.clone(), 2); W.audio.boom(); this.app.input.rumble(1, 900);
        if (W.DamageFX) W.DamageFX.wreck(this.world, this.plane.pos, 1);
        this.plane.model.visible = false;
        this.ctx.fail('Crash: ' + this.plane.crashReason, true);
      }
      if (this.ended && !noRender) {
        if (performance.now() - this.endAt > (this.plane.crashed ? 3500 : 2500) && !this.endShown) { this.endShown = true; this.showEnd(); }
      }
      if (noRender) { this.world.update(gdt, this.plane.pos, this.plane); return; }
      {
        // the engine sound follows the engine itself (spool), not the lever; a cold engine is silent
        // apart from the start: cranking whine, then the light-off
        const Pl = this.plane, st = this.startup, starting = st && st.busy && st.phase === 'eng';
        const sp = starting ? st.rpm * 0.5 : (Pl.spool === undefined ? Pl.throttle : Pl.spool);
        W.audio.engine(sp, Pl.ac.prop, Pl.V, Pl.ac.ab && sp > 0.86, !Pl.crashed && Pl.fuel > 0 && (Pl.engRun || starting), { heavy: (Pl.ac.engines || 1) > 1, inside: this.camMode === 1, q: 0.5 * Math.exp(-Pl.pos.y / 8500) * Pl.V * Pl.V, alpha: Pl.alpha, sb: Pl.speedBrake || 0, gear: Pl.gear && !Pl.onGround });
      }
      let warn = null;
      if (!this.plane.onGround && !this.plane.crashed) {
        const agl = this.plane.pos.y - this.world.groundHeight(this.plane.pos.x, this.plane.pos.z);
        if (this.plane.stalled && !this.plane.psm) warn = 'stall';
        else if (agl < 150 && this.plane.vel.y < -12 && agl / -this.plane.vel.y < 4) warn = 'pullup';
        else if (this.lockTarget && this.lockT >= 1.2) warn = 'lock';
        else if (this.rwrLaunch) warn = 'missile';
        else if (this.samWarning) warn = 'pullup';
      }
      W.audio.warning(warn);
      this.world.update(gdt, this.camera.position, this.plane);
      this.cloudEffects(gdt);
      this.updateCamera(dt);
      if (W.FX) W.FX.update(this, gdt);
      this.draw();
      this.weaponText = this.weaponStatus();
      this.hud.draw(this, dt);
    }

    draw() {
      if (this.vr && W.XR) { W.XR.render(this); return; }
      this.camera.updateMatrixWorld();
      const S = this.settings, q = S.quality, O = this.post.opts, P = this.plane;
      O.clouds = !S.laptop && (S.volClouds === 'on' || (S.volClouds !== 'off' && q === 'high')); O.cloudSteps = q === 'high' ? 56 : 40;
      O.bloom = q !== 'low' && S.bloom !== false; O.motionBlur = q !== 'low' && S.motionBlur !== false && !this.photo && !this.eject; O.fog = S.fog !== false;
      const dg = this.app.degrade || 0; this.degrade = dg;
      if (dg >= 1) O.clouds = false; if (dg >= 3) O.motionBlur = false; if (dg >= 5) O.bloom = false;
      let motion = 0;
      if (P && !P.onGround && this.camMode !== 2 && !this.photo && !(this.replay && this.replay.paused)) { const agl = P.pos.y - this.world.groundHeight(P.pos.x, P.pos.z); motion = W.clamp((P.V - 110) / 260, 0, 1) * (0.6 + 0.4 * (1 - W.clamp(agl / 600, 0, 1))) * 0.9; }
      const now = performance.now(); this._gfxDt = this._gfxLast ? (now - this._gfxLast) / 1000 : 1 / 60; this._gfxLast = now;
      if (W.GFX) W.GFX.beforeRender(this);
      if (this.photo && this.post.cut) this.post.cut();
      O.nvg = !!this.nvg;
      this.post.render(this.world.scene, this.camera, this.world.atm, (this.app.degrade || 0) >= 2 || S.laptop ? 'off' : (S.godRays || 'low'), this.world, motion);
      if (W.Realism) W.Realism.renderTGP(this);
    }
    playerTarget() {
      const P = this.plane;
      return { alive: !P.crashed, pos: P.pos, radius: (P.model.userData.length || 15) * 0.45, isPlayer: true, vel: P.vel, self: P };
    }

    handleActions(inp, dt) {
      const P = this.plane, I = this.app.input;
      if (this.pendingAct) { if (!I.actions) I.actions = new Set(); I.actions.add(this.pendingAct); this.pendingAct = null; }
      if (inp.throttle !== null && inp.throttle !== undefined) P.throttle = inp.throttle;
      P.throttle = clamp(P.throttle + inp.throttleDelta * dt, 0, 1);
      const hydOK = !P.sys || P.sys.hyd > 0.35;
      if (I.action('gear')) {
        if (P.onGround && !this.world.carrier) this.hud.message('Gear handle locked on the ground', W.HUDCOL.AMBER, 2);
        else if (!P.onGround) {
          if (hydOK) { P.gear = !P.gear; W.audio.clunk(); }
          else if (!P.gear) { P.gear = true; P.sys.gearBlown = true; W.audio.clunk(); this.hud.message('Emergency gear extension: the gear cannot be raised again', W.HUDCOL.AMBER, 4); }
          else this.hud.message('No hydraulic pressure: gear stays down', W.HUDCOL.AMBER, 2);
        }
      }
      if (I.action('flaps')) { if (!hydOK) this.hud.message('No hydraulic pressure: flaps inoperative', W.HUDCOL.AMBER, 2); else { P.flaps = P.flaps >= 1 ? 0 : P.flaps >= 0.5 ? 1 : 0.5; W.audio.blip(500, 0.1, 0.08); } }
      if (I.action('brake')) {
        // on the ground B works the wheel brakes; in the air it opens and closes the speed brake
        if (P.onGround) { P.brake = !P.brake; if (P.holdBrake && !this.catReady) P.holdBrake = false; }
        else if (!hydOK) this.hud.message('No hydraulic pressure: speed brake inoperative', W.HUDCOL.AMBER, 2);
        else { P.sbTarget = P.sbTarget > 0.5 ? 0 : 1; W.audio.blip(P.sbTarget ? 330 : 260, 0.12, 0.08); }
      }
      if (I.action('startup') && W.Realism) { if (this.startup && !this.startup.done) W.Realism.startupNext(this); else this.hud.message('Engines are running', W.HUDCOL.GREEN, 2); }
      if (I.action('antiIce')) { P.antiIce = !P.antiIce; W.audio.clunk(); this.hud.message(P.antiIce ? 'Anti-ice on (engine and airframe)' : 'Anti-ice off', W.HUDCOL.CYAN, 2); }
      if (I.action('nvg')) { this.nvg = !this.nvg; W.audio.blip(this.nvg ? 1600 : 900, 0.15, 0.06); this.hud.message(this.nvg ? 'Night-vision goggles down' : 'Goggles up', W.HUDCOL.GREEN, 2); }
      if (I.action('tgp')) { this.tgp = !this.tgp; this.hud.message(this.tgp ? 'Targeting pod: ' + (this.lockTarget ? 'tracking the designated target' : 'boresight, designate a target with ' + W.keyName('target')) : 'Targeting pod off', W.HUDCOL.CYAN, 3); }
      if (I.action('psm')) {
        if (!P.tvc) this.hud.message('This aircraft has no thrust vectoring', W.HUDCOL.AMBER, 2);
        else {
          P.psm = !P.psm; W.audio.blip(P.psm ? 720 : 420, 0.12, 0.1);
          this.hud.message(P.psm ? 'PSM: angle-of-attack limiter off, nozzles at full authority. Pull hard and let go for a cobra; full rudder with power in a stall for a flat spin.' : 'PSM off: angle-of-attack limiter back on', P.psm ? W.HUDCOL.CYAN : W.HUDCOL.GREEN, 5);
        }
      }
      if (I.action('sweep') && P.model.userData.wings) {
        const order = ['auto', 'fwd', 'aft'], cur = P.sweepMode || 'auto';
        P.sweepMode = order[(order.indexOf(cur) + 1) % 3]; W.audio.clunk();
        const c = P.model.userData.sweepCfg;
        this.hud.message(P.sweepMode === 'auto' ? 'Wing sweep: automatic' : P.sweepMode === 'fwd' ? 'Wing sweep: forward ' + c.min + '°' : 'Wing sweep: back ' + c.max + '°', W.HUDCOL.CYAN, 2);
      }
      if (I.action('hook') && P.ac.hook) P.hook = !P.hook;
      this.flarePulse = (I.action('nozzle') && !P.ac.stovl) || I.action('lights');
      if (this.flarePulse && !P.onGround) W.EW.dropDecoys(this, P, I.device === 'gamepad' && I.action('nozzle') ? 'both' : 'flare');
      if (I.action('nozzle') && P.ac.stovl) {
        if (P.nozzleTarget < 0.5 && P.V > 80 && !P.onGround) this.hud.message('Slow below 155 kt before converting to hover', W.HUDCOL.AMBER, 3);
        else { P.nozzleTarget = P.nozzleTarget > 0.5 ? 0 : 1; this.hud.message(P.nozzleTarget > 0.5 ? 'Hover mode: stick moves the jet, throttle 50% holds height' : 'Nozzles aft: wing-borne flight. Add power.', W.HUDCOL.CYAN, 4); }
      }
      if (I.action('camera')) { this.camMode = (this.camMode + 1) % 3; this.snapCamera(); }
      if (I.action('timeUp')) { this.timeScale = Math.min(4, this.timeScale * 2); }
      if (I.action('timeDown')) { this.timeScale = Math.max(1, this.timeScale / 2); }
      if (I.action('weaponCycle')) {
        const A = this.ammo, list = ['gun', 'srm', 'mrm', 'bomb'].filter(k => k === 'gun' ? A.gun > 0 : k === 'bomb' ? A.bombs > 0 : A[k] > 0);
        const cur = this.weaponSel === 'aam' ? this.aamKind : this.weaponSel, i = list.indexOf(cur), nx = list[(i + 1) % list.length] || 'gun';
        if (nx === 'srm' || nx === 'mrm') { this.weaponSel = 'aam'; this.aamKind = nx; } else this.weaponSel = nx;
        this.lockT = 0;
      }
      if (I.action('target')) this.cycleTarget();
      if (I.action('launch')) {
        if (this.catReady && P.onGround && W.CarrierOps) W.CarrierOps.salute(this);
        else if (this.catReady && P.onGround) {
          if (P.throttle < 0.95) this.hud.message('Run the engines up to full power before the launch salute', W.HUDCOL.AMBER, 3);
          else { this.catReady = false; P.launchCat(P.ac.vs * 1.25 + 8); W.audio.thump(); this.app.input.rumble(1, 1800); this.ctx.say('Shooter: launch!'); }
        } else if (this.deckRunReady && P.onGround) { this.deckRunReady = false; P.holdBrake = false; this.ctx.say('Released. Ski jump ahead.'); }
        else if (P.onGround && P.holdBrake) P.holdBrake = false;
      }
      if (I.action('weapon')) this.fireSelected();
      if (I.action('clockFwd') || I.action('clockBack')) { const w = this.world; w.setTime(w.atm.hours + (I.action('clockFwd') ? 0.5 : -0.5)); const hh = Math.floor(w.atm.hours), mm = Math.floor((w.atm.hours - hh) * 60); this.hud.message('Local time ' + String(hh).padStart(2, '0') + ':' + String(mm).padStart(2, '0'), W.HUDCOL.CYAN, 2); }
      if (I.action('weatherCycle')) { const keys = Object.keys(W.WEATHER), w = this.world, k = keys[(keys.indexOf(w.atm.weatherKey) + 1) % keys.length]; w.setWeather(k); this.hud.message('Weather: ' + W.WEATHER[k].name, W.HUDCOL.CYAN, 2); }
      if (I.action('drop') && this.ctx.onDrop) this.ctx.onDrop();
      if (I.action('endMission') && this.ctx.canEndEarly) this.ctx.endEarly();
    }

    candidates() {
      return this.ais.filter(a => a.alive && a.hostile).concat(this.targets.filter(t => t.alive && t.hostile !== false));
    }
    cycleTarget() {
      const c = this.candidates();
      if (!c.length) { this.lockTarget = null; return; }
      const P = this.plane;
      c.sort((a, b) => a.pos.distanceTo(P.pos) - b.pos.distanceTo(P.pos));
      this.targetIdx = (this.targetIdx + 1) % c.length;
      this.lockTarget = c[this.targetIdx]; this.lockT = 0;
    }
    updateLock(dt) {
      const P = this.plane;
      if (this.lockTarget && !this.lockTarget.alive) { this.lockTarget = null; }
      if (!this.lockTarget) {
        // auto-designate the nearest target in front
        let best = null, bd = 1e9;
        this.candidates().forEach(t => { const d = t.pos.clone().sub(P.pos); const dist = d.length(); const ang = Math.acos(clamp(d.normalize().dot(P.fwd), -1, 1)); if (ang < 0.6 && dist < bd) { bd = dist; best = t; } });
        this.lockTarget = best; this.lockT = 0;
      }
      const t = this.lockTarget;
      this.markers.forEach(m => { m.locked = false; });
      if (!t) { this.ccip = (this.weaponSel === 'bomb' && !P.onGround) ? this.weapons.predictImpact(P.pos, P.vel) : null; this.gunCue = null; return; }
      const d = t.pos.clone().sub(P.pos), dist = d.length();
      const ang = Math.acos(clamp(d.normalize().dot(P.fwd), -1, 1));
      if (this.weaponSel === 'aam' && this.ammo[this.aamKind] <= 0 && this.ammo.aam > 0) this.aamKind = this.aamKind === 'mrm' ? 'srm' : 'mrm';
      if (this.weaponSel === 'aam' && W.EW.canLock(this, t, dist, ang)) this.lockT += dt; else this.lockT = Math.max(0, this.lockT - dt * 2);
      if (t.marker) t.marker.locked = this.weaponSel === 'aam' ? this.lockT >= 1.2 : true;
      // CCIP for bombs, gun cue for air targets
      this.ccip = (this.weaponSel === 'bomb' && !P.onGround) ? this.weapons.predictImpact(P.pos, P.vel) : (this.weaponSel === 'gun' && t.ground && dist < 3000 ? this.weapons.predictImpact(P.pos, P.vel.clone().addScaledVector(P.fwd, 1000)) : null);
      this.gunCue = (this.weaponSel === 'gun' && !t.ground && dist < 1500) ? t.pos.clone().addScaledVector(t.vel || new T.Vector3(), dist / 1000) : null;
    }
    fireSelected(auto) {
      const P = this.plane;
      if (P.onGround || this.ended) return;
      // CCRP: with a designated ground target ahead, the button arms the release and the computer
      // drops the bomb when its fall carries it onto the target
      if (!auto && this.weaponSel === 'bomb' && this.ammo.bombs > 0 && W.Realism) {
        const c = W.Realism.ccrp(this);
        if (c && c.along > 60 && c.tRel < 40) { this.ccrpArmed = !this.ccrpArmed; this.hud.message(this.ccrpArmed ? 'CCRP release armed: fly the steering line, the bomb goes automatically' : 'CCRP release cancelled', W.HUDCOL.AMBER, 3); return; }
      }
      if (this.weaponSel === 'aam') {
        const k = this.aamKind;
        if (this.ammo[k] <= 0) return this.hud.message('No ' + (k === 'mrm' ? 'radar' : 'IR') + ' missiles left', W.HUDCOL.AMBER, 2);
        if (!this.lockTarget || this.lockT < 1.2) return this.hud.message(k === 'mrm' ? (this.radarOn ? 'No radar lock: target inside 36 km and the radar cone' : 'Radar is silent: press ' + W.keyName('radar') + ' for a radar-missile lock') : 'No IR lock: get within 5.5 km, target in the seeker circle and clear of cloud', W.HUDCOL.AMBER, 3);
        this.ammo[k]--; P.storeReleased(k); { const from = this.hideStore('aam'); W.EW.launch(this, P, this.lockTarget, k === 'mrm' ? 'rad' : 'ir', { from }); } this.metrics.shots++; this.app.input.rumble(0.5, 200); this.ctx.say(k === 'mrm' ? 'Fox three!' : 'Fox two!', false); W.audio.burst(0.8, 0.25, 600);
      } else if (this.weaponSel === 'bomb') {
        if (this.ammo.bombs <= 0) return this.hud.message('No bombs left', W.HUDCOL.AMBER, 2);
        let tgt = this.lockTarget && this.lockTarget.ground ? this.lockTarget : null;
        // a wingman's laser spot guides the bomb when no target of your own is designated
        const lased = this.laseTarget && this.laseTarget.alive ? this.laseTarget : null;
        if (!tgt && lased) tgt = lased;
        const guided = this.opts.ac.guided && tgt && P.pos.distanceTo(tgt.pos) < Math.max(4000, P.pos.y * 4 + P.V * 20) * (tgt === lased ? 1.6 : 1);
        this.ammo.bombs--; P.storeReleased('bomb'); { const from = this.hideStore('bomb'); this.weapons.dropBomb(P, tgt, guided, from); } this.metrics.shots++; this.app.input.rumble(0.3, 120);
        this.hud.message(guided ? 'Weapon away, guiding' : 'Bomb away', W.HUDCOL.CYAN, 2);
        if (this.ctx.onBomb) this.ctx.onBomb(guided, tgt);
      }
    }
    hideStore(kind) { const st = this.plane.model.userData.stores; if (!st) return null; const m = st[kind].find(x => x.visible); if (!m) return null; m.visible = false; this.plane.model.updateMatrixWorld(true); return m.getWorldPosition(new T.Vector3()); }
    weaponStatus() {
      const a = this.ammo, s = this.weaponSel, out = [];
      if (a.gun > 0 || this.opts.ac.guns) out.push((s === 'gun' ? '▶ ' : '') + 'GUN ' + a.gun);
      if (a.srm || (s === 'aam' && this.aamKind === 'srm')) out.push((s === 'aam' && this.aamKind === 'srm' ? '▶ ' : '') + 'IR MSL ' + a.srm + (s === 'aam' && this.aamKind === 'srm' && this.lockT >= 1.2 ? '  LOCK' : ''));
      if (a.mrm || (s === 'aam' && this.aamKind === 'mrm')) out.push((s === 'aam' && this.aamKind === 'mrm' ? '▶ ' : '') + 'RDR MSL ' + a.mrm + (s === 'aam' && this.aamKind === 'mrm' && this.lockT >= 1.2 ? '  LOCK' : ''));
      if (a.bombs || (this.opts.ac.bombs && !this.loadout.id)) out.push((s === 'bomb' ? '▶ ' : '') + (this.opts.ac.guided ? 'GBU ' : 'BOMB ') + a.bombs);
      return out;
    }
    onHit(t, kind, owner, at) {
      if (t.isPlayer) {
        if (!this.ctx.simulatedWeapons) { W.Damage.hit(this, kind); if (W.DamageFX) W.DamageFX.hit(this, t, kind, at || this.plane.pos); }
        if (this.ctx.onPlayerHit) this.ctx.onPlayerHit(kind, owner);
        if (!this.ctx.simulatedWeapons) { this.cmdr.say('hit', kind === 'gun' ? 'You are taking hits! Break, break!' : 'You are hit!', 6, 3); W.app.input.rumble && W.app.input.rumble(0.8, 250); }
        if (this.plane.health <= 0 && !this.ctx.simulatedWeapons) { this.plane.crash('Shot down'); }
        return;
      }
      if (owner === this.plane) this.metrics.hits++;
      const dmg = kind === 'gun' ? (t.ground ? 12 : 9) : 100;
      if (this.ctx.simulatedWeapons && !t.ground) { t.simHits = (t.simHits || 0) + dmg; if (this.ctx.onSimHit) this.ctx.onSimHit(t, kind); return; }
      if (t.friendly && owner === this.plane && kind === 'gun') { this.ctx.friendlyFire = (this.ctx.friendlyFire || 0) + 1; if (this.ctx.friendlyFire % 15 === 1) this.ctx.say('Check fire! Check fire! You are shooting at me!', true, 'wing'); }
      t.health = (t.health === undefined ? 100 : t.health) - dmg;
      if (t.health <= 0 && t.alive) {
        t.alive = false;
        this.world.explosion(t.pos.clone(), t.ground ? 1.2 : 1.5); W.audio.boom();
        try { W.fracture(this.world, t.model || t.mesh); } catch (e) { console.error(e); }
        if (t.model) t.model.visible = false; if (t.mesh) t.mesh.visible = false;
        if (t.marker) t.marker.hidden = true;
        if (W.DamageFX) W.DamageFX.kill(this, t);
        if (t.friendly) { if (this.ctx.onWingmanLost) this.ctx.onWingmanLost(t); return; }
        if (owner === this.plane) this.metrics.kills++;
        if (owner && owner.isWingman) { owner.kills = (owner.kills || 0) + 1; this.ctx.say(pickW(['Splash one for ' + owner.callsign + '!', owner.callsign + ', target destroyed.', owner.callsign + ', good hits.']), true, 'wing'); }
        if (this.ctx.onKill) this.ctx.onKill(t, kind, owner);
      } else { if (Math.random() < 0.3) this.world.puff(at, 0x555555, 2, 1); if (W.DamageFX && !t.ground) W.DamageFX.hit(this, t, kind, at); }
    }

    processEvents() {
      const P = this.plane, M = this.metrics;
      while (P.events.length) {
        const e = P.events.shift();
        if (e.type === 'trap' && W.CarrierOps) W.CarrierOps.trapped(this, e.info);
        if (e.type === 'trap' && W.Achv) W.Achv.trapped(this, e.info);
        if (e.type === 'touchdown') {
          const td = e.info;
          if (td.sink > (P.ac.hook ? 6.5 : 3.2)) { M.quirks.hardLand++; this.hud.message('Hard landing: ' + td.sink.toFixed(1) + ' m/s sink', W.HUDCOL.AMBER, 3); }
          if (td.bolter) { M.quirks.bolter++; this.ctx.say('Bolter, bolter, bolter! Power up and go around.'); }
          if (td.wire) { this.ctx.say('Trap! ' + td.wire + ' wire.'); W.audio.thump(); }
          if (this.ctx.onTouchdown) this.ctx.onTouchdown(td);
          W.audio.screech(); this.cmdr.touchdown(td); this.app.input.rumble(Math.min(1, 0.25 + td.sink * 0.15), 220);
        } else if (e.type === 'liftoff' && this.ctx.onLiftoff) this.ctx.onLiftoff();
        else if (e.type === 'leftDeck' && this.ctx.onLeftDeck) this.ctx.onLeftDeck();
        else if (e.type === 'catEnd' && this.ctx.onLaunched) this.ctx.onLaunched();
      }
    }

    track(dt, inp) {
      const P = this.plane, M = this.metrics, t = this.missionTime;
      if (P.crashed || this.ended) return;
      M.time += dt;
      if (!P.onGround) {
        M.jerk += Math.abs(inp.pitch - M.lastIn.pitch) + Math.abs(inp.roll - M.lastIn.roll);
        const dG = Math.abs(P.gLoad - M.lastG) / Math.max(dt, 1e-3);
        if (dG > 7) M.gOnset += dt;
        M.gSum += Math.abs(P.gLoad - 1) * dt;
        M.spdSum += clamp(P.V / P.ac.vmax, 0, 1.3) * dt;
        if (P.throttle > 0.9) M.hiThrottle += dt;
        // quirks
        const agl = P.pos.y - this.world.groundHeight(P.pos.x, P.pos.z);
        const nearField = Math.abs(P.pos.x) < 800 && Math.abs(P.pos.z) < 4500;
        const nearShip = this.world.carrier && P.pos.distanceTo(this.world.carrier.pos) < 3000;
        const floor = this.ctx.lowFloor !== undefined ? this.ctx.lowFloor : 60;
        if (agl < floor && !nearField && !nearShip && P.pos.y > 1) { if (t - M.lowT > 8) { M.quirks.lowFly++; this.hud.message('Below the training floor', W.HUDCOL.AMBER, 2); } M.lowT = t; }
        if (P.stalled && P.V > 10) { if (t - M.stallT > 5) M.quirks.stall++; M.stallT = t; }
        if (P.gLoad > P.ac.g + 0.25 && !P.fbw) { if (t - M.ogT > 5) { M.quirks.overG++; P.health -= 3; this.hud.message('OVER-G: airframe limit is ' + P.ac.g + ' G', W.HUDCOL.RED, 3); } M.ogT = t; }
        const vlim = (P.topSpeedAt ? P.topSpeedAt(P.pos.y) : P.ac.vmax) * 1.04;
        if (P.V > vlim) { if (t - M.osT > 8) M.quirks.overspeed++; M.osT = t; }
      }
      M.lastIn.pitch = inp.pitch; M.lastIn.roll = inp.roll; M.lastG = P.gLoad;
      this.markers = this.ctx.markers;
      this.objectives = this.ctx.objectives;
      this.missionTitle = this.ctx.title;
      this.threats = this.ctx.threats;
      this.station = this.ctx.station; this.ball = this.ctx.ball; this.samWarning = this.ctx.samWarning;
      this.mapRange = this.ctx.mapRange; this.stealthFactor = this.ctx.stealthFactor;
      this.controlsHint = this.ctx.hint && this.app.input.device === 'gamepad' ? 'L-stick fly · R-stick rudder · RT/LT throttle · Y gear · X flaps · LB brakes' : this.ctx.hint;
    }

    // captive mouse: on unless mouse steering uses the cursor position
    captureMouse() {
      const I = this.app.input, S = this.settings || {};
      if (S.mouseCapture === false || S.mouseSteer) return;
      I.onLockLost = () => { if (this.running && !this.paused && !this.ended) this.togglePause(); };
      I.capture(document.getElementById('flight'));
    }
    togglePause() {
      this.paused = !this.paused;
      if (this.paused) this.app.input.release(); else this.captureMouse();
      W.audio.stopAll();
      this.app.ui.pauseMenu(this.paused, this);
    }
    computeResult(passedFlag, reason) {
      const M = this.metrics, P = this.plane, ctx = this.ctx;
      const time = Math.max(1, M.time);
      const jerkRate = M.jerk / time;
      let smooth = clamp(100 - (jerkRate - 0.35) * 32 - M.gOnset * 6 - M.quirks.hardLand * 6, 15, 100);
      const aggr = clamp((M.hiThrottle / time) * 55 + (M.gSum / time) / Math.max(1, P.ac.g - 1) * 140 + (M.spdSum / time) * 25 + (ctx.aggrBonus || 0), 0, 100);
      const prec = M.prec.length ? M.prec.reduce((s, p) => s + p.v * p.w, 0) / M.prec.reduce((s, p) => s + p.w, 0) : 70;
      if (!ctx.landed && P.fuel < 0.1 && !P.crashed) { /* fuel checked on landing */ }
      if (ctx.landed && P.fuel < 0.1) M.quirks.bingo++;
      if (P.crashed) M.quirks.crash++;
      const q = M.quirks;
      let safety = 100 - q.lowFly * 6 - q.overG * 8 - q.stall * 5 - q.hardLand * 6 - q.bolter * 3 - q.overspeed * 3 - q.bingo * 6;
      if (P.crashed) safety = 0;
      safety = clamp(safety, 0, 100);
      const obj = clamp(ctx.objScore, 0, 100);
      let score = obj * 0.45 + prec * 0.35 + safety * 0.2;
      if (P.crashed) score = Math.min(score, 15);
      score = Math.round(clamp(score, 0, 100));
      const pass = this.app.settings.difficulty === 'realistic' ? 66 : 60;
      const passed = passedFlag && score >= pass && !P.crashed;
      return {
        passed, score, reason, objective: Math.round(obj), precision: Math.round(prec), smoothness: Math.round(smooth), aggression: Math.round(aggr), safety: Math.round(safety),
        quirks: Object.assign({}, q), notes: ctx.notes.slice(), flightTime: M.time, kills: M.kills, hits: M.hits, shots: M.shots, crashed: P.crashed, aborted: false, passMark: pass, extra: ctx.extra || {}
      };
    }
    finish(passedFlag, reason) {
      if (this.ended) return;
      this.ended = true; this.endAt = performance.now(); this.endShown = false;
      this.result = this.computeResult(passedFlag, reason);
      if (W.Achv) try { W.Achv.sortie(this, this.result); } catch (e) { console.error(e); }
    }
    showEnd() { this.app.input.release(); this.app.ui.flightEnd(this.result, () => this.stop(this.result)); }
    abort() {
      const r = this.computeResult(false, 'Sortie aborted');
      r.aborted = true;
      this.stop(r);
    }
    stop(result) {
      if (W.Replay) { if (this.photo) W.Replay.photoOff(this); W.Replay.stop(this); } this.rec = null;
      if (this.atc) { this.atc.dispose(); this.atc = null; }
      W.Combat.stop(this); W.GFX.stop(this); if (W.Realism) W.Realism.stop(this); { const fr = document.getElementById('frost'); if (fr) fr.style.opacity = 0; } if (this.ctx && this.ctx.battle) this.ctx.battle.dispose();
      { const el = document.getElementById('cloudfog'); if (el) el.style.opacity = 0; }
      this.running = false; this.paused = false;
      this.app.input.active = false; this.app.input.release(); this.app.input.onLockLost = null;
      W.audio.stopAll();
      this.weapons.clear();
      this.world.dispose();
      this.world = null;
      this.renderer.renderLists.dispose();
      document.getElementById('flight').classList.add('hidden');
      const cb = this.opts.onEnd; this.opts = null;
      if (cb) cb(result);
    }
  }
  W.Flight = Flight;
})();

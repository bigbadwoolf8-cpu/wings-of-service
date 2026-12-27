// Mission context, training syllabus exercises and squadron mission generators.
'use strict';
(function () {
  const W = window.WOS;
  const T = THREE;
  const D2R = Math.PI / 180;
  const clamp = W.clamp;
  const R = () => W.RUNWAY;
  // mission geometry was laid out with the sea to the east; on a map with the sea to the west the
  // east-west coordinates of sea and land objectives are mirrored
  const SX = v => v * (W.SEA || 1);
  const rnd = (a, b) => a + Math.random() * (b - a);
  const pick = a => a[Math.floor(Math.random() * a.length)];
  const ftm = ft => ft / 3.28084;

  // Internal AI-only aircraft
  W.AC.BANDIT = Object.assign({}, W.AC.SU30SM || {}, { id: 'BANDIT', name: 'Bandit', shape: 'fighterTwin', color: 0x7a6a5a, vs: 65, vmax: 380, roll: 220, g: 8 });
  W.AC.AGGRESSOR = Object.assign({}, W.AC.F16, { id: 'AGGRESSOR', name: 'Aggressor', color: 0x7f97a8 });
  W.AC.TDRONE = Object.assign({}, W.AC.MQ9, { id: 'TDRONE', name: 'Target drone', shape: 'trainerJet', color: 0xff7a1a });
  W.AC.BOMBER_FR = W.AC.B52;

  class MissionContext {
    constructor(flight) {
      this.f = flight; this.title = ''; this.objectives = []; this.markers = []; this.threats = []; this.notes = [];
      this.objScore = 0; this.state = {}; this.lowFloor = undefined; this.station = null; this.ball = null; this.samWarning = null;
      this.mapRange = 20000; this.hint = ''; this.simulatedWeapons = false; this.landed = false; this.extra = {};
      this.meshes = [];
      this.stealthFactor = 1;
    }
    get plane() { return this.f.plane; }
    get world() { return this.f.world; }
    get carrier() { return this.f.world.carrier; }
    get time() { return this.f.missionTime; }
    get insignia() { return this.f.opts.insignia; }
    obj(text, pts) { const o = { text, done: false, pts: pts || 0 }; this.objectives.push(o); return o; }
    done(o, silent) { if (o.done) return; o.done = true; this.objScore += o.pts; W.audio.blip(880, 0.15, 0.12); if (!silent) this.f.hud.message('Objective complete: ' + o.text, W.HUDCOL.GREEN, 3); }
    failObj(o) { o.failed = true; }
    say(text, voice, kind) {
      const who = kind === 'wing' ? 'WINGMAN' : kind === 'tower' ? 'TOWER' : kind === 'awacs' ? 'AWACS' : (this.f.cmdr ? this.f.cmdr.name : 'COMMAND');
      this.f.hud.message(who + ': ' + text, kind === 'wing' ? W.HUDCOL.CYAN : W.HUDCOL.WHITE, 6);
      if (voice !== false) W.audio.say(text, voice === true, kind || 'cmdr', voice === true ? 2 : 2);
      if (this.f.cmdr) this.f.cmdr.quiet = 0;
    }
    note(t) { if (this.notes.indexOf(t) < 0) this.notes.push(t); }
    prec(v, w) { this.f.metrics.prec.push({ v: clamp(v, 0, 100), w: w || 1 }); }
    marker(pos, label, kind, color) { const m = { pos, label, kind: kind || 'wp', color }; this.markers.push(m); return m; }
    unmark(m) { const i = this.markers.indexOf(m); if (i >= 0) this.markers.splice(i, 1); }
    pillar(pos, color) {
      const m = new T.Mesh(new T.CylinderGeometry(6, 6, 400, 8, 1, true), new T.MeshBasicMaterial({ color: color || 0x6fd6ff, transparent: true, opacity: 0.25, depthWrite: false, side: T.DoubleSide }));
      m.position.set(pos.x, pos.y, pos.z); this.world.scene.add(m); this.meshes.push(m); return m;
    }
    remove(mesh) { if (mesh) this.world.scene.remove(mesh); }
    agl() { return this.plane.pos.y - this.world.groundHeight(this.plane.pos.x, this.plane.pos.z); }
    complete(why) { this.cleanup(); this.f.finish(true, why || 'Mission complete'); this.say(why || 'Mission complete.', true); }
    fail(why, silent) { this.cleanup(); this.f.finish(false, why); if (!silent) this.say(why, true); }
    cleanup() { this.station = null; this.ball = null; this.samWarning = null; }
    // ---------- spawning ----------
    ai(acId, o) {
      o = o || {};
      const ac = W.AC[acId];
      const model = W.buildAircraft(ac, o.hostile ? null : this.insignia);
      const a = new W.AIPlane(ac, model, this.world.scene);
      a.pos.copy(o.pos || new T.Vector3()); a.hdg = o.hdg || 0; a.speed = o.speed || 150; a.hostile = !!o.hostile; a.hostileOwner = !!o.hostile;
      if (o.turn) a.turnRate = o.turn;
      a.sync();
      this.f.ais.push(a);
      if (o.label !== false) a.marker = this.marker(() => a.alive ? a.pos : null, o.label || ac.name, o.hostile ? 'bandit' : 'friend', o.hostile ? W.HUDCOL.RED : W.HUDCOL.CYAN);
      return a;
    }
    target(kind, x, z, o) {
      o = o || {};
      const g = W.makeTarget(kind, this.world.night);
      const water = kind === 'ship' || kind === 'sub';
      const y = water ? 0 : this.world.groundHeight(x, z);
      g.position.set(x, y, z); g.rotation.y = o.rot || 0;
      this.world.scene.add(g); this.meshes.push(g);
      const t = { kind, mesh: g, pos: new T.Vector3(x, y + 2, z), radius: o.radius || (kind === 'building' || kind === 'hangar' ? 18 : kind === 'ship' ? 30 : 8), alive: true, ground: true, health: o.health || (kind === 'building' || kind === 'hangar' ? 200 : kind === 'ship' ? 300 : 40), hostile: o.hostile !== false };
      if (o.marker !== false) t.marker = this.marker(() => t.alive ? t.pos : null, o.label || kind.toUpperCase(), 'target', W.HUDCOL.RED);
      if (o.marker === false) t.marker = null;
      this.f.targets.push(t);
      return t;
    }
    threat(x, z, radius, o) {
      const site = this.target('sam', x, z, { label: 'SAM', health: 40, marker: o && o.marker });
      const th = { pos: site.pos, radius: radius || 9000, site, exposure: 0, cooldown: 0 };
      this.threats.push(th);
      return th;
    }
    ring(pos, dir, radius) {
      const m = new T.Mesh(new T.TorusGeometry(radius, Math.max(1, radius * 0.05), 6, 28), new T.MeshBasicMaterial({ color: 0xffc04d }));
      m.position.copy(pos); m.lookAt(pos.clone().add(dir)); this.world.scene.add(m); this.meshes.push(m);
      return { pos: pos.clone(), dir: dir.clone().normalize(), radius, mesh: m, side: null, passed: false, missed: false };
    }
    checkRing(r) {
      const rel = this.plane.pos.clone().sub(r.pos);
      const s = rel.dot(r.dir);
      if (r.side === null) { r.side = s; return null; }
      let res = null;
      if (r.side < 0 && s >= 0) {
        const lat = rel.clone().addScaledVector(r.dir, -s).length();
        if (lat <= r.radius) { r.passed = true; res = { hit: true, acc: 100 * (1 - 0.7 * lat / r.radius) }; r.mesh.material.color.setHex(0x2bd34a); }
        else if (lat < r.radius * 4) { r.missed = true; res = { hit: false }; r.mesh.material.color.setHex(0xff5050); }
      }
      r.side = s;
      return res;
    }
    // ---------- threats ----------
    updateThreats(dt) {
      const P = this.plane; let warn = null;
      const agl = this.agl();
      this.threats.forEach(th => {
        if (!th.site.alive) return;
        th.cooldown -= dt;
        const d = Math.hypot(P.pos.x - th.pos.x, P.pos.z - th.pos.z);
        const r = th.radius * this.stealthFactor * (this.f.rcs || 1);
        const visible = d < r && agl > 110;
        // beaming the site (moving across its radar beam) slows the track: the Doppler notch
        const los = P.pos.clone().sub(th.pos).normalize(), vr = Math.abs(P.vel.dot(los)), notch = P.V > 60 && vr < P.V * 0.28;
        if (visible) { th.exposure += dt * (notch ? 0.3 : 1); warn = th.exposure > 4 ? 'SAM LAUNCH' : 'RADAR LOCK'; } else th.exposure = Math.max(0, th.exposure - dt * 2);
        if (visible && th.exposure > 4 && th.cooldown <= 0) {
          th.cooldown = 14;
          const launcher = { pos: th.pos.clone().add(new T.Vector3(0, 10, 0)), vel: new T.Vector3(0, 60, 0), fwd: new T.Vector3(0, 1, 0), up: new T.Vector3(1, 0, 0), hostileOwner: true };
          const m = W.EW.launch(this.f, launcher, this.f.playerTarget(), 'rad', { agility: 2.6, hostile: true, launcher: th.site });
          this.say('SAM launch! Beam it and drop chaff (' + W.keyName('chaff') + ').', true);
          this.extra.samLaunches = (this.extra.samLaunches || 0) + 1;
        }
      });
      this.samWarning = warn;
      if (this.f.flarePulse) this.state.flares = (this.state.flares || 0) + 1;
    }
    // ---------- landing ----------
    gradeLanding(td) {
      const RW = R();
      let comments = [];
      if (td.surface === 'deck') {
        const C = this.carrier;
        if (C.cfg.type === 'stovl') { const s = 100 - Math.max(0, td.sink - 1.5) * 25; return { v: s, text: 'Vertical landing, ' + td.sink.toFixed(1) + ' m/s' }; }
        if (td.bolter) return { v: 30, text: 'Bolter' };
        const n = C.landing.wires.length, ideal = n >= 4 ? 3 : 2;
        const wv = td.wire === ideal ? 100 : Math.abs(td.wire - ideal) === 1 ? 78 : 58;
        const lu = clamp(100 - Math.abs(td.lat) * 5, 40, 100);
        return { v: wv * 0.7 + lu * 0.3, text: td.wire + '-wire' + (Math.abs(td.lat) > 4 ? ', lined up ' + (td.lat > 0 ? 'right' : 'left') : '') };
      }
      const north = this.plane.heading() < 90 || this.plane.heading() > 270;
      const along = north ? RW.south - td.z : td.z - RW.north;
      let a = along < 120 ? 70 : along <= 600 ? 100 : along <= 1200 ? 100 - (along - 600) / 12 : 35;
      if (along > 900) comments.push('long landing'); else if (along < 120) comments.push('landed short of the touchdown zone');
      const c = clamp(100 - Math.abs(td.x) * 4.5, 0, 100); if (Math.abs(td.x) > 6) comments.push('off the centreline by ' + Math.abs(td.x).toFixed(0) + ' m');
      const s = td.sink < 0.4 ? 92 : td.sink <= 2.0 ? 100 : clamp(100 - (td.sink - 2) * 30, 0, 100); if (td.sink > 2.5) comments.push('firm touchdown');
      return { v: a * 0.35 + c * 0.3 + s * 0.35, text: Math.round(along) + ' m past threshold, ' + td.sink.toFixed(1) + ' m/s sink' + (comments.length ? ' (' + comments.join(', ') + ')' : '') };
    }
    stoppedOn(type) { const P = this.plane; return P.onGround && P.V < 6 && P.surface && P.surface.type === type && P.vel.clone().sub(P.surface.vel || new T.Vector3()).length() < 3; }
    // generic "fly the circuit and land" helper; returns true when stopped
    landingPhase(o, dt) {
      const P = this.plane, S = this.state;
      if (!S.landInit) {
        S.landInit = true;
        S.lmk = [this.marker(new T.Vector3(0, R().elev + 400, R().south + 9000), 'INITIAL', 'wp'), this.marker(new T.Vector3(0, R().elev + 10, R().south - 300), 'RWY 36', 'wp', W.HUDCOL.GREEN)];
        S.lIdx = 0;
      }
      if (S.lIdx === 0 && (P.pos.distanceTo(S.lmk[0].pos) < 1500 || (Math.abs(P.pos.x) < 600 && P.pos.z > R().south && P.pos.z < R().south + 6000))) { S.lIdx = 1; this.unmark(S.lmk[0]); if (!this.f.atc) this.say('Cleared to land runway three-six. Gear down, check flaps.'); }
      if (this.stoppedOn('runway')) { this.unmark(S.lmk[1]); this.landed = true; return true; }
      return false;
    }
    endEarly() {
      if (!this.canEndEarly) return;
      this.objScore -= this.earlyPenalty || 8;
      this.note('Ended the sortie without landing (auto RTB).');
      this.complete('Sortie ended: RTB');
    }
  }
  W.MissionContext = MissionContext;

  // ---------------- helpers ----------------
  function trainerSpeed(ac) { return ac.prop ? clamp(ac.vmax * 0.72, 70, 110) : clamp(ac.vmax * 0.6, 120, 190); }
  function wpSeq(ctx, pts, opt) {
    opt = opt || {};
    return { pts, i: 0, radius: opt.radius || 700, marks: pts.map((p, i) => { const m = ctx.marker(p, (opt.prefix || 'WP') + (i + 1), 'wp'); m.hidden = i > 0; return m; }), pillars: opt.pillars ? pts.map(p => ctx.pillar(p)) : [] };
  }
  function wpUpdate(ctx, s, onPass) {
    if (s.i >= s.pts.length) return true;
    const P = ctx.plane, p = s.pts[s.i];
    const d = Math.hypot(P.pos.x - p.x, P.pos.z - p.z);
    if (d < s.radius) {
      onPass && onPass(s.i, d);
      s.marks[s.i].hidden = true; if (s.pillars[s.i]) ctx.remove(s.pillars[s.i]);
      s.i++;
      if (s.i < s.pts.length) s.marks[s.i].hidden = false;
      W.audio.blip(660, 0.12, 0.1);
    }
    return s.i >= s.pts.length;
  }
  function altHold(ctx, target, band, dt, weight) {
    const dev = Math.abs(ctx.plane.pos.y - target);
    ctx.state.ahT = (ctx.state.ahT || 0) + dt;
    if (ctx.state.ahT > 1) { ctx.state.ahT = 0; ctx.prec(dev <= band ? 100 : 100 - (dev - band) * 0.6, weight || 0.3); }
  }
  W.trainerSpeed = trainerSpeed;

  // =====================================================================
  //  TRAINING SYLLABUS
  // =====================================================================
  const SYL = [];
  W.SYLLABUS = SYL;
  const ex = d => { SYL.push(d); return d; };
  const hdgErr = (a, b) => { const d = Math.abs(((a - b) % 360 + 540) % 360 - 180); return d; };

  // ---- first lesson: the controls, in the air, one at a time
  ex({
    id: 'BASIC', phase: 'primary', name: 'Lesson 1: Controls and handling',
    brief: 'Before your first take-off, your instructor hands you the controls in level flight at 5,000 ft. You will use the throttle, raise and lower the nose, roll left and right, and fly banked turns. Each step is explained on the screen; take your time.',
    tips: ['Throttle: Shift more power, Ctrl less power, or the number keys (7 = 70%). Gamepad: right trigger up, left trigger down.', 'Pitch: S or Down arrow raises the nose, W or Up arrow lowers it. Gamepad: left stick back and forward.', 'Roll: A / D or Left / Right arrows. Gamepad: left stick left and right. In a turn, pull back a little to hold your height.'],
    start: 'air', startOpts: { x: 0, z: -9000, alt: 1524, hdg: 0, throttle: 0.6 }, fuelScale: 0.2,
    setup(ctx) {
      ctx.title = 'Lesson 1'; ctx.lowFloor = 0;
      const S = ctx.state;
      ctx.o1 = ctx.obj('Throttle: more power, less power, set 70%', 20);
      ctx.o2 = ctx.obj('Pitch: nose up 10°, back to level', 20);
      ctx.o3 = ctx.obj('Roll: 30° right, level, 30° left, level', 25);
      ctx.o4 = ctx.obj('Banked turns: 90° right, then 90° left, holding height', 35);
      S.step = 0; S.t = 0; S.hold = 0; S.alt0 = ctx.plane.pos.y;
      S.steps = [
        { say: 'We are level at five thousand feet. First, the throttle. Add power to ninety percent.', hint: 'THROTTLE UP to 90%: hold Shift (gamepad: right trigger)', ok: P => P.throttle >= 0.88, hold: 1.5 },
        { say: 'Good. Hear the engine and watch the speed climb on the left of the display. Now take power off to fifty percent.', hint: 'THROTTLE DOWN to 50%: hold Ctrl (gamepad: left trigger)', ok: P => P.throttle <= 0.52, hold: 1.5 },
        { say: 'Speed falls away. Set cruise power, seventy percent. You can press seven for seventy percent.', hint: 'SET 70%: press 7, or Shift / Ctrl until the throttle bar reads 70%', ok: P => P.throttle >= 0.65 && P.throttle <= 0.76, hold: 2, obj: 'o1' },
        { say: 'Now pitch. Raise the nose ten degrees. The ladder lines on the display show your pitch.', hint: 'NOSE UP 10°: S or Down arrow (gamepad: left stick back)', ok: P => P.pitchDeg() >= 8, hold: 1.5 },
        { say: 'We are climbing. Lower the nose back to level, the horizon line through the centre.', hint: 'LEVEL: W or Up arrow until pitch is near 0°', ok: P => Math.abs(P.pitchDeg()) < 3 && Math.abs(P.vel.y) < 8, hold: 3, obj: 'o2' },
        { say: 'Next, roll. Roll right to thirty degrees of bank. The horizon tilts the other way.', hint: 'ROLL RIGHT to 30°: D or Right arrow (gamepad: left stick right)', ok: P => P.rollDeg() > 24 && P.rollDeg() < 42, hold: 2 },
        { say: 'Now roll the wings level again.', hint: 'WINGS LEVEL: A or Left arrow until bank is 0°', ok: P => Math.abs(P.rollDeg()) < 5, hold: 2 },
        { say: 'Roll left, thirty degrees.', hint: 'ROLL LEFT to 30°: A or Left arrow (gamepad: left stick left)', ok: P => P.rollDeg() < -24 && P.rollDeg() > -42, hold: 2 },
        { say: 'And level the wings.', hint: 'WINGS LEVEL', ok: P => Math.abs(P.rollDeg()) < 5, hold: 2, obj: 'o3' },
        { say: 'Banking is how an aircraft turns. Roll into thirty degrees right and pull back gently to hold your height. Turn right until you face east, zero-nine-zero.', hint: 'TURN RIGHT to heading 090: bank 30° right, pull gently to hold height', turnTo: 90, ok: P => hdgErr(P.heading(), 90) < 8 && Math.abs(P.rollDeg()) < 12, hold: 1.5 },
        { say: 'Nicely done. Now turn left back to north, three-six-zero, same technique. Roll out a little before the heading.', hint: 'TURN LEFT to heading 360: bank 30° left, hold height', turnTo: 0, ok: P => hdgErr(P.heading(), 0) < 8 && Math.abs(P.rollDeg()) < 12, hold: 1.5, obj: 'o4' },
      ];
      ctx.hint = S.steps[0].hint;
      ctx.say('Welcome to your first lesson. No take-off today: we start in the air so you can feel each control on its own.');
    },
    update(ctx, dt) {
      const S = ctx.state, P = ctx.plane;
      S.t += dt;
      if (S.t < 5) return;
      const st = S.steps[S.step];
      if (!st) return;
      if (!st.said) { st.said = true; ctx.say(st.say); ctx.hint = st.hint; ctx.f.hud.message(st.hint, W.HUDCOL.CYAN, 8); S.hold = 0; S.stepT = 0; }
      S.stepT += dt;
      // height kept during the turns is graded; a reminder if it wanders
      if (st.turnTo !== undefined) {
        const dev = Math.abs(P.pos.y - S.alt0);
        S.dt = (S.dt || 0) + dt; if (S.dt > 1) { S.dt = 0; ctx.prec(100 - Math.max(0, dev - 60) * 0.4, 0.4); const b = Math.abs(P.rollDeg()); if (b > 2) ctx.prec(b < 45 ? 100 : 100 - (b - 45) * 3, 0.3); }
        if (dev > 150 && !S.warned) { S.warned = true; ctx.say(P.pos.y < S.alt0 ? 'You are sinking. Pull back a little more in the turn.' : 'You are climbing. Ease the back pressure.'); }
        if (dev < 80) S.warned = false;
      }
      if (st.ok(P)) S.hold += dt; else S.hold = Math.max(0, S.hold - dt * 2);
      if (S.stepT > 45 && !st.helped) { st.helped = true; ctx.say('Take your time. ' + st.hint.replace(/^[A-Z 0-9°]+:\s*/, '') + '.'); }
      if (S.hold >= st.hold) {
        W.audio.blip(990, 0.1, 0.1);
        if (st.obj) ctx.done(ctx[st.obj]);
        ctx.prec(Math.max(40, 100 - Math.max(0, S.stepT - 15) * 1.2), 1);
        S.step++;
        if (S.step >= S.steps.length) { ctx.say('That is the lesson. Next time: climbing, descending and slowing down.'); ctx.complete('Lesson 1 complete'); }
      }
      // too low: the instructor takes back control
      const agl = P.pos.y - ctx.f.world.groundHeight(P.pos.x, P.pos.z);
      if (agl < 350 && !S.low) { S.low = true; ctx.say('Too low! Wings level and raise the nose. Climb back to five thousand feet.'); }
      if (agl > 700) S.low = false;
      if (ctx.time > 1200) ctx.fail('Lesson ran out of time');
    }
  });

  // ---- shared step runner for the handling lessons: each step has an instructor call, an on-screen
  // prompt, a condition that must hold for a moment, and optionally an objective it completes
  function runSteps(ctx, dt, endSay, endWhy) {
    const S = ctx.state, P = ctx.plane;
    S.t = (S.t || 0) + dt;
    if (S.t < 4) return null;
    const st = S.steps[S.step];
    if (!st) return null;
    if (!st.said) { st.said = true; if (st.start) st.start(P, S, ctx); ctx.say(typeof st.say === 'function' ? st.say(P, S) : st.say); ctx.hint = st.hint; ctx.f.hud.message(st.hint, W.HUDCOL.CYAN, 8); S.hold = 0; S.stepT = 0; }
    S.stepT += dt;
    if (st.ok(P, S, ctx)) S.hold += dt; else S.hold = Math.max(0, S.hold - dt * 2);
    if (S.stepT > 50 && !st.helped) { st.helped = true; ctx.say('Take your time. ' + st.hint.replace(/^[A-Z 0-9°,%]+:\s*/, '') + '.'); }
    if (S.hold >= (st.hold || 1.5)) {
      W.audio.blip(990, 0.1, 0.1);
      if (st.obj) ctx.done(ctx[st.obj]);
      ctx.prec(Math.max(40, 100 - Math.max(0, S.stepT - 20) * 1.0), 1);
      S.step++;
      if (S.step >= S.steps.length) { ctx.say(endSay); ctx.complete(endWhy); }
    }
    return st;
  }
  const kt = v => Math.round(v * 1.944);
  const aglOf = (ctx, P) => P.pos.y - ctx.f.world.groundHeight(P.pos.x, P.pos.z);

  ex({
    id: 'LCLIMB', phase: 'primary', name: 'Lesson 2: Climbs, descents and speed',
    brief: 'Still in the air. You will climb and descend 1,000 ft and level off each time, then slow down to approach speed with flaps and gear, and speed up again. These are the pieces of every take-off and landing.',
    tips: ['Climb: full power first, then raise the nose about 10°. Level off: lower the nose to the horizon, then set 70% power.', 'Descend: power back to about 40% and lower the nose a few degrees. Watch the vertical speed under the altitude box.', 'F lowers the flaps a stage at a time, G the landing gear. Both slow you down and let you fly slower without stalling.'],
    start: 'air', startOpts: { x: 0, z: -9000, alt: 1000, hdg: 0, throttle: 0.7 }, fuelScale: 0.2,
    setup(ctx) {
      ctx.title = 'Lesson 2'; ctx.lowFloor = 0;
      const S = ctx.state, ac = ctx.plane.ac;
      ctx.o1 = ctx.obj('Climb 1,000 ft and level off', 30);
      ctx.o2 = ctx.obj('Descend 1,000 ft and level off', 30);
      ctx.o3 = ctx.obj('Slow to approach speed with flaps and gear, then speed up', 40);
      const appr = ac.vs * 1.45;
      S.step = 0;
      S.steps = [
        { say: 'Today: climbing and descending. To climb, power first. Full power, then raise the nose about ten degrees. Climb one thousand feet.', hint: 'CLIMB 1,000 FT: full power (Shift / 0), then nose up about 10°', start: (P, S) => { S.base = P.pos.y; }, ok: (P, S) => P.pos.y > S.base + 300, hold: 0.5 },
        { say: 'Coming up on the height. Lower the nose to the horizon, then set seventy percent power.', hint: 'LEVEL OFF: nose to the horizon, then 70% power (7)', ok: P => Math.abs(P.vel.y) < 2 && P.throttle > 0.6 && P.throttle < 0.8, hold: 3, obj: 'o1' },
        { say: 'Now down again. Power back to forty percent, lower the nose a few degrees, and descend one thousand feet.', hint: 'DESCEND 1,000 FT: power to 40% (4), nose a little below the horizon', start: (P, S) => { S.base = P.pos.y; }, ok: (P, S) => P.pos.y < S.base - 300, hold: 0.5 },
        { say: 'Level off: raise the nose to the horizon and set seventy percent.', hint: 'LEVEL OFF: nose to the horizon, then 70% power', ok: P => Math.abs(P.vel.y) < 2 && P.throttle > 0.6 && P.throttle < 0.8, hold: 3, obj: 'o2' },
        { say: 'To land we need to fly slowly. Take the power back to forty percent, lower the flaps with F, and hold your height as the speed falls to ' + kt(appr) + ' knots.', hint: 'SLOW DOWN to ' + kt(appr) + ' KT: power 40%, flaps down (F), keep the height', start: (P, S) => { S.base = P.pos.y; }, ok: (P, S) => P.V < appr + 3 && P.flaps > 0 && Math.abs(P.pos.y - S.base) < 120, hold: 3 },
        { say: 'Feel how the nose sits higher at low speed. Now lower the landing gear with G.', hint: 'GEAR DOWN: press G', ok: P => P.gear, hold: 2 },
        { say: 'That is the landing set-up. Now clean up and speed up: gear up, flaps up, eighty percent power.', hint: 'SPEED UP: gear up (G), flaps up (F until 0), power 80% (8)', ok: P => !P.gear && P.flaps === 0 && P.V > ac.vs * 2, hold: 2, obj: 'o3' },
      ];
      ctx.hint = 'Wait for your instructor';
      ctx.say('Lesson two. You know the controls; now we use them together.');
    },
    update(ctx, dt) {
      runSteps(ctx, dt, 'Good work. Next lesson: the take-off.', 'Lesson 2 complete');
      const P = ctx.plane;
      if (P.stalled && !ctx.state.stallSaid) { ctx.state.stallSaid = true; ctx.say('Stall! Lower the nose and add power.'); }
      if (!P.stalled) ctx.state.stallSaid = false;
      if (aglOf(ctx, P) < 250 && !ctx.state.low) { ctx.state.low = true; ctx.say('Too low. Climb, full power.'); }
      if (aglOf(ctx, P) > 450) ctx.state.low = false;
      if (ctx.time > 1200) ctx.fail('Lesson ran out of time');
    }
  });

  ex({
    id: 'LTO', phase: 'primary', name: 'Lesson 3: Take-off and climb-out',
    brief: 'Your first take-off, and only the take-off. Full power on the runway, keep straight, lift off at the rotation speed, raise the gear and flaps, and level off at 1,500 ft. No navigation and no landing today.',
    tips: ['Keep the aircraft on the centreline with the rudder (Q / E; gamepad bumpers or right stick).', 'Rotate means raising the nose gently, about 10°. Pull too hard and you can stall or strike the tail.', 'Gear up only once you are climbing away from the ground.'],
    start: 'runway',
    setup(ctx) {
      ctx.title = 'Lesson 3'; ctx.lowFloor = 0;
      const S = ctx.state, ac = ctx.plane.ac, e = R().elev;
      const vr = ac.vs * 1.15;
      ctx.o1 = ctx.obj('Take off: full power, straight, rotate at ' + kt(vr) + ' kt', 40);
      ctx.o2 = ctx.obj('Clean up: gear and flaps up', 25);
      ctx.o3 = ctx.obj('Level off at 1,500 ft with cruise power', 35);
      S.step = 0; S.tgt = e + ftm(1500);
      S.steps = [
        { say: 'You are lined up on runway three-six. Smoothly to full power.', hint: 'FULL POWER: hold Shift or press 0 (gamepad: right trigger)', ok: P => P.throttle > 0.95, hold: 1 },
        { say: 'We are rolling. Keep the nose on the centreline with small rudder inputs. Rotation speed is ' + kt(vr) + ' knots.', hint: 'KEEP STRAIGHT: rudder Q / E · rotate at ' + kt(vr) + ' KT', ok: P => P.V > vr * 0.97, hold: 0.2 },
        { say: 'Rotate. Raise the nose gently, about ten degrees.', hint: 'ROTATE: S or Down arrow, gently, to about 10° nose up', ok: (P, S, c) => !P.onGround && aglOf(c, P) > 12, hold: 0.5, obj: 'o1' },
        { say: 'Positive climb. Gear up.', hint: 'GEAR UP: press G', ok: (P, S, c) => !P.gear && aglOf(c, P) > 30, hold: 1 },
        { say: 'Flaps up.', hint: 'FLAPS UP: press F until the flaps read 0', ok: P => P.flaps === 0, hold: 1, obj: 'o2' },
        { say: 'Keep climbing at about ten degrees to one thousand five hundred feet, then level off.', hint: 'CLIMB to 1,500 FT, then nose to the horizon', ok: (P, S) => Math.abs(P.pos.y - S.tgt) < ftm(150) && Math.abs(P.vel.y) < 2.5, hold: 3 },
        { say: 'Cruise power, seventy percent.', hint: 'POWER 70%: press 7', ok: P => P.throttle > 0.6 && P.throttle < 0.8, hold: 2, obj: 'o3' },
      ];
      ctx.hint = 'Wait for your instructor';
      ctx.say('Lesson three, the take-off. I will talk you through every step.');
    },
    update(ctx, dt) {
      const S = ctx.state, P = ctx.plane;
      runSteps(ctx, dt, 'You flew your first take-off. Next lesson: the approach and landing.', 'Lesson 3 complete');
      // straight on the runway is graded during the roll
      if (P.onGround && P.V > 5) { S.ct = (S.ct || 0) + dt; if (S.ct > 1) { S.ct = 0; ctx.prec(100 - Math.abs(P.pos.x - R().x) * 4, 0.5); } }
      if (P.stalled && !S.stallSaid) { S.stallSaid = true; ctx.say('Nose down a little, you are too slow!'); }
      if (!P.stalled) S.stallSaid = false;
      if (ctx.time > 900) ctx.fail('Lesson ran out of time');
    }
  });

  ex({
    id: 'LLAND', phase: 'primary', name: 'Lesson 4: Approach and landing',
    brief: 'You start lined up on a long final, gear and flaps down. Follow the hoops down the glidepath, take the power off over the threshold, raise the nose a little to flare, touch down and brake to a stop. If it goes wrong, the instructor resets the approach.',
    tips: ['The PAPI lights left of the runway: two white and two red means on the glidepath. More white: too high. More red: too low.', 'Control speed with power and the glidepath with the nose. Small corrections.', 'Over the runway edge: power to idle, nose up slightly, let it settle. Then B to brake.'],
    start: 'air',
    get startOpts() { const e = R().elev; return { x: 0, z: R().south + 6500, alt: e + 6500 * 0.0524 + 20, hdg: 0, gear: true, flaps: 1, throttle: 0.45 }; },
    setup(ctx) {
      ctx.title = 'Lesson 4'; ctx.lowFloor = 0;
      const S = ctx.state, P = ctx.plane, e = R().elev;
      ctx.o1 = ctx.obj('Fly the glidepath to the runway', 30);
      ctx.o2 = ctx.obj('Touch down on the runway', 45);
      ctx.o3 = ctx.obj('Brake to a stop', 25);
      const appr = P.ac.vs * 1.4; P.vel.copy(P.fwd).multiplyScalar(appr);
      S.appr = appr; S.tries = 0;
      const mk = () => { S.wp = wpSeq(ctx, [new T.Vector3(0, e + 4500 * 0.0524, R().south + 4500), new T.Vector3(0, e + 2500 * 0.0524, R().south + 2500), new T.Vector3(0, e + 900 * 0.0524 + 4, R().south + 900), new T.Vector3(0, e + 6, R().south - 150)], { radius: 260, prefix: 'G' }); };
      mk(); S.mk = mk;
      S.step = 0;
      S.steps = [
        { say: 'You are on a four-mile final for runway three-six, gear and flaps down. Keep the runway centred and the wings level.', hint: 'LINE UP: keep the runway in the middle, wings level', ok: P => Math.abs(P.pos.x) < 80 && Math.abs(P.rollDeg()) < 8, hold: 2 },
        { say: 'Follow the hoops down. Power controls the speed, about ' + kt(appr) + ' knots; the nose controls the path.', hint: 'GLIDEPATH: fly through the hoops at about ' + kt(appr) + ' KT', ok: P => P.pos.z < R().south + 700, hold: 0.1, obj: 'o1' },
        { say: 'Over the threshold. Power to idle, raise the nose a little, and let it settle.', hint: 'FLARE: power to idle (` key or Ctrl), nose up slightly', ok: P => P.onGround && Math.abs(P.pos.x) < 30, hold: 0.3, obj: 'o2' },
        { say: 'Touchdown. Brakes on, B, keep it straight.', hint: 'BRAKE: hold B until stopped', ok: P => P.onGround && P.V < 3, hold: 1, obj: 'o3' },
      ];
      ctx.hint = 'Wait for your instructor';
      ctx.say('Lesson four, the landing. Gently does it.');
    },
    update(ctx, dt) {
      const S = ctx.state, P = ctx.plane, e = R().elev;
      if (S.wp && S.wp.i < S.wp.pts.length) wpUpdate(ctx, S.wp, (i, d) => ctx.prec(100 - d / 4, 1));
      // glidepath deviation graded on the way down
      if (!P.onGround && P.pos.z > R().south) {
        S.gt = (S.gt || 0) + dt;
        if (S.gt > 1) { S.gt = 0; const want = e + (P.pos.z - R().south) * 0.0524 + 4; ctx.prec(100 - Math.abs(P.pos.y - want) * 1.5, 0.5); }
      }
      runSteps(ctx, dt, 'You landed it. Next: FAM-1, where you put it all together: take-off, a short flight and a landing.', 'Lesson 4 complete');
      // missed it: past the runway still flying, or on the ground off the runway
      const missed = (!P.onGround && P.pos.z < R().north + 300) || (S.step < 2 && P.pos.y < e + 3 && P.pos.z > R().south + 50);
      if (missed && !ctx.f.ended && S.tries < 4) {
        S.tries++;
        ctx.say('Go around. We will set it up again.');
        const o = this.startOpts; P.pos.set(o.x, o.alt, o.z); P.setAttitude(0, 0, 0); P.vel.set(0, 0, -S.appr); P.onGround = false; P.gear = true; P.flaps = 1; P.throttle = 0.45;
        S.mk(); S.step = 0; S.steps.forEach(st => { st.said = false; st.helped = false; }); S.t = 3;
      }
      if (ctx.time > 1200) ctx.fail('Lesson ran out of time');
    },
    onTouchdown(ctx, td) { const g = ctx.gradeLanding(td); ctx.prec(g.v, 3); ctx.note('Landing: ' + g.text); }
  });

  ex({
    id: 'FAM1', phase: 'primary', name: 'FAM-1: First take-off',
    brief: 'Everything from the four lessons in one sortie. Take off from runway 36, climb to 3,000 ft, fly the three waypoints of the local area circuit, then return and land.',
    tips: ['Throttle up with Shift (or 0 for full). Rotate gently with S / Down arrow at about 1.1x the stall speed.', 'Raise the gear (G) once climbing, and hold 3,000 ft between waypoints.', 'On final, gear down, flaps (F) full, and aim for the touchdown markers. Brake with B after landing.'],
    start: 'runway',
    setup(ctx) {
      ctx.title = 'FAM-1'; const e = R().elev;
      ctx.o1 = ctx.obj('Take off and climb to 3,000 ft', 20);
      ctx.o2 = ctx.obj('Fly waypoints 1 to 3 at 3,000 ft', 30);
      ctx.o3 = ctx.obj('Return and make a full-stop landing', 50);
      ctx.hint = 'W/S pitch · A/D roll · Q/E rudder · Shift/Ctrl throttle · G gear · F flaps · B brakes';
      ctx.state.alt = e + ftm(3000);
      ctx.say('Tower: cleared for take-off runway three-six. Climb to three thousand.');
    },
    update(ctx, dt) {
      const P = ctx.plane, S = ctx.state;
      if (!ctx.o1.done && !P.onGround && P.pos.y > S.alt - 60) { ctx.done(ctx.o1); S.wp = wpSeq(ctx, [new T.Vector3(0, S.alt, -9000), new T.Vector3(7000, S.alt, -9000), new T.Vector3(7000, S.alt, 6000)], { radius: 800 }); }
      if (ctx.o1.done && !ctx.o2.done) {
        altHold(ctx, S.alt, ftm(300), dt);
        if (wpUpdate(ctx, S.wp, (i, d) => ctx.prec(100 - d / 10, 1))) { ctx.done(ctx.o2); ctx.say('Good. Head for the initial point south of the field and set up to land.'); }
      }
      if (ctx.o2.done && ctx.landingPhase()) { ctx.done(ctx.o3); ctx.complete('FAM-1 complete'); }
      if (ctx.time > 1500) ctx.fail('Ran out of sortie time');
    },
    onTouchdown(ctx, td) { if (ctx.o2.done) { const g = ctx.gradeLanding(td); ctx.prec(g.v, 3); ctx.note('Landing: ' + g.text); } }
  });

  ex({
    id: 'CIRC', phase: 'primary', name: 'Circuits: touch-and-go landings',
    brief: 'Fly the visual circuit at 1,000 ft. Make two touch-and-go landings and a full-stop landing. Each touchdown is graded on sink rate, centreline and touchdown point.',
    tips: ['Left-hand circuit: upwind, crosswind, downwind, base, final. Follow the markers.', 'For a touch-and-go: land, keep rolling, full power, rotate and climb straight ahead.', 'Watch the PAPI lights left of the runway: two white and two red is on the glidepath.'],
    start: 'runway',
    setup(ctx) {
      ctx.title = 'Circuits'; ctx.state.n = 0;
      ctx.o1 = ctx.obj('Touch-and-go 1', 25); ctx.o2 = ctx.obj('Touch-and-go 2', 25); ctx.o3 = ctx.obj('Full-stop landing', 50);
      ctx.hint = 'Follow the circuit markers · PAPI left of runway';
      ctx.state.pattern = () => { const e = R().elev, a = e + ftm(1000); return [new T.Vector3(0, a, -2600), new T.Vector3(-2000, a, -2600), new T.Vector3(-2000, a, 3500), new T.Vector3(-1200, e + 250, 5200), new T.Vector3(0, e + 150, 4300)]; };
      ctx.state.wp = wpSeq(ctx, ctx.state.pattern(), { radius: 500, prefix: 'CCT ' });
      ctx.lowFloor = 0;
    },
    update(ctx, dt) {
      const S = ctx.state, P = ctx.plane;
      if (S.wp && S.wp.i < S.wp.pts.length) { if (S.wp.i >= 1 && S.wp.i <= 2) altHold(ctx, R().elev + ftm(1000), ftm(150), dt, 0.25); wpUpdate(ctx, S.wp); }
      if (S.n >= 2 && ctx.stoppedOn('runway')) { ctx.landed = true; ctx.done(ctx.o3); ctx.complete('Circuits complete'); }
      if (S.needReset && !P.onGround && ctx.agl() > 60) { S.needReset = false; S.wp.marks.forEach(m => ctx.unmark(m)); S.wp = wpSeq(ctx, S.pattern(), { radius: 500, prefix: 'CCT ' }); }
      if (ctx.time > 1500) ctx.fail('Ran out of sortie time');
    },
    onTouchdown(ctx, td) {
      const S = ctx.state;
      if (ctx.time < 20) return;
      const g = ctx.gradeLanding(td); ctx.prec(g.v, 3); ctx.note('Landing ' + (S.n + 1) + ': ' + g.text);
      S.n++;
      if (S.n === 1) { ctx.done(ctx.o1); ctx.say('Touch-and-go. Power up and climb out.'); S.needReset = true; }
      else if (S.n === 2) { ctx.done(ctx.o2); ctx.say('Next one is a full stop.'); S.needReset = true; }
    }
  });

  ex({
    id: 'RINGS', phase: 'primary', name: 'Precision flying: ring course',
    brief: 'An air start over the training area. Fly through every ring of the course. Accuracy through the centre of each ring is graded.',
    tips: ['Small, early corrections. Use the flight path marker (circle) to aim, not the nose.', 'Trim your speed with the throttle before the turns, not during them.'],
    start: 'air', startOpts: { x: 0, z: -6000, alt: 1000, hdg: 0 },
    setup(ctx) {
      ctx.title = 'Ring course'; const ac = ctx.plane.ac;
      const spacing = ac.prop ? 900 : 1500, rad = ac.prop ? 32 : 45;
      let p = new T.Vector3(0, 1000, -6000 - spacing), h = 0, y = 1000;
      ctx.state.rings = []; ctx.state.idx = 0; ctx.state.hits = 0;
      for (let i = 0; i < 12; i++) {
        const dir = new T.Vector3(Math.sin(h * D2R), 0, -Math.cos(h * D2R));
        const ny = clamp(y + rnd(-70, 70), 700, 1500);
        const d3 = dir.clone(); d3.y = (ny - y) / spacing; d3.normalize();
        const r = ctx.ring(p.clone().setY(ny), d3, rad); ctx.state.rings.push(r);
        h += (i % 2 ? 1 : -1) * rnd(20, 38); y = ny;
        p.addScaledVector(new T.Vector3(Math.sin(h * D2R), 0, -Math.cos(h * D2R)), spacing);
      }
      ctx.o1 = ctx.obj('Fly through all 12 rings', 100);
      ctx.state.mk = ctx.marker(() => ctx.state.rings[ctx.state.idx] ? ctx.state.rings[ctx.state.idx].pos : null, 'RING', 'wp', W.HUDCOL.AMBER);
      ctx.say('Ring course is hot. Fly through each ring.');
    },
    update(ctx) {
      const S = ctx.state, r = S.rings[S.idx];
      if (!r) return;
      const res = ctx.checkRing(r);
      if (res) {
        if (res.hit) { S.hits++; ctx.prec(res.acc, 1); W.audio.blip(990, 0.1, 0.12); } else { ctx.prec(0, 1); ctx.f.hud.message('Missed ring', W.HUDCOL.RED, 2); }
        S.idx++;
        ctx.o1.text = 'Fly through all 12 rings (' + S.hits + '/' + S.idx + ')';
        if (S.idx >= S.rings.length) { ctx.objScore = S.hits / S.rings.length * 100; ctx.o1.done = S.hits >= 9; ctx.complete('Ring course complete: ' + S.hits + '/12'); }
      }
      // skipped a ring by flying far past it
      if (r && ctx.plane.pos.distanceTo(r.pos) > 4000 && S.idx < S.rings.length && r.side !== null && r.side > 0) { S.idx++; ctx.prec(0, 1); }
      if (ctx.time > 900) { ctx.objScore = S.hits / 12 * 100; ctx.fail('Ran out of time'); }
    }
  });

  ex({
    id: 'NAV', phase: 'primary', name: 'Navigation: cross-country route',
    brief: 'Take off and fly a five-leg navigation route at 2,000 ft. Hold altitude within 300 ft and arrive at the final turn point on time, then return and land.',
    tips: ['The HUD shows the next turn point. The time-on-target is in the objective line.', 'Use time compression ( ] and [ ) on the long legs if you like.'],
    start: 'runway',
    setup(ctx) {
      ctx.title = 'Navigation'; const e = R().elev; ctx.state.alt = e + ftm(2000) + 300;
      const a = ctx.state.alt;
      const pts = [new T.Vector3(-4000, a, -10000), new T.Vector3(-14000, a, -6000), new T.Vector3(-16000, a, 6000), new T.Vector3(-7000, a, 13000), new T.Vector3(2000, a, 9000)];
      const spd = trainerSpeed(ctx.plane.ac) * 1.1;
      let dist = 0, prev = new T.Vector3(0, a, 0); pts.forEach(p => { dist += p.distanceTo(prev); prev = p; });
      ctx.state.tot = 90 + dist / spd;
      ctx.o0 = ctx.obj('Take off', 10);
      ctx.o1 = ctx.obj('Fly the 5 turn points at 2,000 ft AGL ±300', 40);
      ctx.o2 = ctx.obj('Final turn point on time (TOT ' + Math.floor(ctx.state.tot / 60) + ':' + String(Math.floor(ctx.state.tot % 60)).padStart(2, '0') + ')', 15);
      ctx.o3 = ctx.obj('Return and land', 35);
      ctx.state.wp = wpSeq(ctx, pts, { radius: 900, prefix: 'TP', pillars: true });
      ctx.mapRange = 30000;
    },
    update(ctx, dt) {
      const S = ctx.state, P = ctx.plane;
      if (!ctx.o0.done && !P.onGround && ctx.agl() > 150) ctx.done(ctx.o0);
      if (ctx.o0.done && !ctx.o1.done) {
        if (S.wp.i > 0) altHold(ctx, S.alt, ftm(300), dt, 0.3);
        if (wpUpdate(ctx, S.wp, (i, d) => ctx.prec(100 - d / 12, 1))) {
          ctx.done(ctx.o1);
          const err = Math.abs(ctx.time - S.tot);
          ctx.prec(100 - err * 0.8, 2); ctx.note('Time on target error: ' + Math.round(err) + ' s');
          if (err < 45) ctx.done(ctx.o2); else ctx.failObj(ctx.o2);
          ctx.say('Route complete. Return to base and land.');
        }
      }
      if (ctx.o1.done && ctx.landingPhase()) { ctx.done(ctx.o3); ctx.complete('Navigation sortie complete'); }
      if (ctx.time > 2400) ctx.fail('Ran out of sortie time');
    },
    onTouchdown(ctx, td) { if (ctx.o1.done) { const g = ctx.gradeLanding(td); ctx.prec(g.v, 2); ctx.note('Landing: ' + g.text); } }
  });

  ex({
    id: 'PCHK', phase: 'primary', name: 'Primary checkride',
    brief: 'Checkride with an examiner. Fly the precision rings near the field. The examiner will then simulate an engine failure: glide to the runway and land without power.',
    tips: ['Engine failure: trim for best glide (about 1.4x stall speed). Turn towards the field at once.', 'Keep the gear up until the landing is assured, then gear and flaps down.'],
    start: 'air', startOpts: { x: 3000, z: 9000, alt: 1300, hdg: 330 },
    setup(ctx) {
      ctx.title = 'Primary checkride';
      const spacing = ctx.plane.ac.prop ? 900 : 1400, rad = ctx.plane.ac.prop ? 34 : 45;
      ctx.state.rings = []; ctx.state.idx = 0; ctx.state.hits = 0;
      let p = new T.Vector3(3000, 1300, 9000), h = 330;
      for (let i = 0; i < 6; i++) { const d = new T.Vector3(Math.sin(h * D2R), 0, -Math.cos(h * D2R)); p.addScaledVector(d, spacing); ctx.state.rings.push(ctx.ring(p.clone(), d, rad)); h += (i % 2 ? 30 : -25); }
      ctx.state.mk = ctx.marker(() => ctx.state.rings[ctx.state.idx] ? ctx.state.rings[ctx.state.idx].pos : null, 'RING', 'wp', W.HUDCOL.AMBER);
      ctx.o1 = ctx.obj('Fly the 6 precision rings', 35);
      ctx.o2 = ctx.obj('Engine failure: glide to the field', 25);
      ctx.o3 = ctx.obj('Land without power', 40);
    },
    update(ctx) {
      const S = ctx.state, P = ctx.plane;
      const r = S.rings[S.idx];
      if (r) {
        const res = ctx.checkRing(r);
        if (res) { if (res.hit) { S.hits++; ctx.prec(res.acc, 1); } else ctx.prec(0, 1); S.idx++; }
        if (r.side > 0 && P.pos.distanceTo(r.pos) > 3500) { S.idx++; ctx.prec(0, 1); }
        if (S.idx >= S.rings.length) {
          ctx.unmark(S.mk);
          ctx.objScore += 35 * S.hits / 6; ctx.o1.done = true;
          P.engineOut = true; P.throttle = 0;
          ctx.say('Examiner: simulated engine failure! Glide back to the field.');
          S.efT = ctx.time;
          S.fieldMk = ctx.marker(new T.Vector3(0, R().elev, R().south - 300), 'RWY', 'wp', W.HUDCOL.GREEN);
        }
      } else {
        if (!ctx.o2.done && Math.hypot(P.pos.x, P.pos.z - 2000) < 4000 && ctx.agl() > 60) ctx.done(ctx.o2);
        if (ctx.stoppedOn('runway')) { ctx.landed = true; ctx.done(ctx.o3); ctx.complete('Checkride complete'); }
      }
      if (ctx.time > 1200) ctx.fail('Ran out of time');
    },
    onTouchdown(ctx, td) { if (ctx.plane.engineOut) { const g = ctx.gradeLanding(td); ctx.prec(g.v, 3); ctx.note('Forced landing: ' + g.text); } }
  });

  ex({
    id: 'FORM', phase: 'intermediate', name: 'Formation: fingertip',
    brief: 'Join on your instructor\'s aircraft and hold the right fingertip position through a series of turns and climbs for three minutes.',
    tips: ['Use the station box at the bottom of the HUD: keep the dot inside the green square.', 'Throttle controls fore-and-aft. Make small, early corrections and match the leader\'s bank.'],
    start: 'air', startOpts: { x: 30, z: 350, alt: 1500, hdg: 0 },
    setup(ctx) {
      ctx.title = 'Formation';
      const spd = trainerSpeed(ctx.plane.ac);
      ctx.plane.vel.copy(ctx.plane.fwd).multiplyScalar(spd + 8); ctx.plane.throttle = 0.65;
      const lead = ctx.state.lead = ctx.ai(ctx.plane.ac.id, { pos: new T.Vector3(0, 1500, 0), hdg: 0, speed: spd, label: 'LEAD', turn: 5 });
      const L = (lead.model.userData.length || 12);
      ctx.state.off = new T.Vector3(L * 1.0, -L * 0.2, L * 0.9);
      ctx.state.tol = new T.Vector3(L * 0.5, L * 0.35, L * 0.9);
      ctx.state.legs = [[0, 1500], [70, 1650], [150, 1650], [210, 1450], [300, 1500], [20, 1700], [110, 1600]]; ctx.state.leg = 0; ctx.state.legT = 0;
      ctx.state.inT = 0; ctx.state.holdT = 0; ctx.state.devSum = 0; ctx.state.samples = 0;
      // the rest of the four-ship: students Three and Four already on the lead's left wing
      ctx.state.others = [1, 2].map(k => { const a = ctx.ai(ctx.plane.ac.id, { pos: lead.pos.clone(), hdg: 0, speed: spd, label: k === 1 ? '#3' : '#4' }); a.marker && (a.marker.primary = false); a.off = new T.Vector3(-L * k, -L * 0.2 * k, L * 0.9 * k); a.update = () => {}; return a; });
      ctx.o1 = ctx.obj('Join on the leader as Two (right fingertip)', 15);
      ctx.o2 = ctx.obj('Hold fingertip for 3:00 (0:00)', 85);
      ctx.say('Lead: four-ship formation today. Two, you are cleared to join, right fingertip.');
    },
    update(ctx, dt) {
      const S = ctx.state, P = ctx.plane, lead = S.lead;
      S.legT += dt;
      if (S.legT > 28) { S.legT = 0; S.leg = (S.leg + 1) % S.legs.length; }
      const leg = S.legs[S.leg];
      const tgt = lead.pos.clone().add(new T.Vector3(Math.sin(leg[0] * D2R) * 5000, 0, -Math.cos(leg[0] * D2R) * 5000)); tgt.y = leg[1];
      lead.flyToward(tgt, trainerSpeed(P.ac), dt, 5);
      const q = lead.model.quaternion;
      (S.others || []).forEach((a, k) => { const wob = new T.Vector3(Math.sin(ctx.time * 0.7 + k) * 0.6, Math.sin(ctx.time * 0.9 + k * 2) * 0.4, Math.sin(ctx.time * 0.5 + k) * 1.2); a.pos.copy(a.off.clone().add(wob).applyQuaternion(q).add(lead.pos)); a.hdg = lead.hdg; a.pitch = lead.pitch; a.bank = lead.bank; a.speed = 0; a.sync(); });
      const st = S.off.clone().applyQuaternion(q).add(lead.pos);
      const rel = P.pos.clone().sub(st).applyQuaternion(q.clone().invert());
      const ok = Math.abs(rel.x) < S.tol.x && Math.abs(rel.y) < S.tol.y && Math.abs(rel.z) < S.tol.z;
      ctx.station = { dx: rel.x, dy: rel.y, dz: -rel.z, ok, label: 'FINGERTIP' };
      const dist = rel.length();
      if (!ctx.o1.done && dist < 40) { ctx.done(ctx.o1); ctx.say('Lead: good join. Stay with me.'); }
      if (ctx.o1.done) {
        S.holdT += dt; if (ok) S.inT += dt;
        S.devSum += Math.min(60, dist); S.samples++;
        ctx.o2.text = 'Hold fingertip for 3:00 (' + Math.floor(S.inT / 60) + ':' + String(Math.floor(S.inT % 60)).padStart(2, '0') + ' in position)';
        if (S.holdT > 240 || S.inT >= 180) {
          const frac = S.inT / Math.max(1, S.holdT);
          ctx.objScore += 85 * clamp(frac / 0.75, 0, 1);
          ctx.prec(clamp(frac * 110, 0, 100), 3); ctx.prec(100 - (S.devSum / S.samples) * 2, 1);
          ctx.o2.done = frac > 0.5;
          ctx.note('Time in position: ' + Math.round(frac * 100) + '%');
          ctx.complete('Formation sortie complete');
        }
      }
      if (P.pos.distanceTo(lead.pos) < (lead.model.userData.length || 12) * 0.7) { ctx.plane.crash('Mid-air collision with the leader'); }
      if (dist > 3000 && ctx.time > 60) ctx.fail('Lost sight of the leader');
    }
  });

  ex({
    id: 'LOWNAV', phase: 'intermediate', name: 'Low-level navigation',
    brief: 'Fly a six-point low-level route over hills at 500 ft above the ground. Stay inside the height band and pass close to each turn point.',
    tips: ['The radar altitude (R) is shown under the altimeter.', 'Climb early before ridges, and never go below 250 ft.'],
    start: 'air', startOpts: { x: -3000, z: -5000, alt: 450, hdg: 300 },
    setup(ctx) {
      ctx.title = 'Low level';
      ctx.lowFloor = ftm(250);
      const pts = []; let p = new T.Vector3(-3000, 0, -5000), h = 300;
      for (let i = 0; i < 6; i++) { h += (i % 2 ? 55 : -40); p = p.clone().add(new T.Vector3(Math.sin(h * D2R) * 6500, 0, -Math.cos(h * D2R) * 6500)); const q = p.clone(); q.y = W.terrainHeight(q.x, q.z) + ftm(500); pts.push(q); }
      ctx.state.wp = wpSeq(ctx, pts, { radius: 600, prefix: 'LL', pillars: true });
      ctx.state.inB = 0; ctx.state.tot = 0;
      ctx.o1 = ctx.obj('Fly the 6 low-level turn points', 60);
      ctx.o2 = ctx.obj('Stay 300–800 ft AGL (in band: 0%)', 40);
      ctx.mapRange = 15000;
      ctx.plane.pos.y = W.terrainHeight(-3000, -5000) + ftm(600);
    },
    update(ctx, dt) {
      const S = ctx.state, agl = ctx.agl();
      S.tot += dt; if (agl > ftm(300) && agl < ftm(800)) S.inB += dt;
      ctx.o2.text = 'Stay 300–800 ft AGL (in band: ' + Math.round(100 * S.inB / S.tot) + '%)';
      if (wpUpdate(ctx, S.wp, (i, d) => { ctx.prec(100 - d / 6, 1); ctx.objScore += 10; })) {
        const frac = S.inB / S.tot; ctx.objScore += 40 * clamp(frac / 0.8, 0, 1); ctx.prec(frac * 100, 3);
        ctx.o1.done = true; ctx.o2.done = frac > 0.6;
        ctx.canEndEarly = false;
        ctx.complete('Low-level route complete');
      }
      if (ctx.time > 1200) ctx.fail('Ran out of time');
    }
  });

  ex({
    id: 'GUNNERY', phase: 'advanced', name: 'Air-to-ground gunnery',
    brief: 'Strafe the targets on the weapons range. Destroy at least four of the six targets. Pull out above 300 ft or the run is called foul.',
    tips: ['Roll in from about 2,000 ft, 2–3 km out, in a shallow dive. Short bursts (Space).', 'Recover early. Fouls cost you a lot more than a missed target.'],
    start: 'air', startOpts: { x: -7000, z: -3500, alt: 900, hdg: 0 },
    setup(ctx) {
      ctx.title = 'Gunnery range'; const G = W.RANGE;
      ctx.f.ammo.gun = 500; ctx.f.weaponSel = 'gun';
      ctx.state.t = [];
      for (let i = 0; i < 6; i++) ctx.state.t.push(ctx.target(i % 2 ? 'panel' : 'vehicle', G.x + (i % 3 - 1) * 140, G.z + Math.floor(i / 3) * 160 - 80, { label: 'TGT', health: 30 }));
      ctx.state.kills = 0; ctx.state.fouls = 0; ctx.lowFloor = 0;
      ctx.o1 = ctx.obj('Destroy 4 of 6 range targets (0)', 70);
      ctx.o2 = ctx.obj('No foul runs (below 300 ft)', 30);
      ctx.say('Range control: range is hot, cleared to strafe.');
    },
    update(ctx) {
      const S = ctx.state, agl = ctx.agl();
      const nearRange = Math.hypot(ctx.plane.pos.x - W.RANGE.x, ctx.plane.pos.z - W.RANGE.z) < 2500;
      if (nearRange && agl < ftm(300)) { if (!S.inFoul) { S.inFoul = true; S.fouls++; ctx.f.hud.message('FOUL! Below 300 ft', W.HUDCOL.RED, 2); ctx.f.metrics.quirks.lowFly++; } } else if (agl > ftm(450)) S.inFoul = false;
      if (S.kills >= 4 || ctx.f.ammo.gun <= 0 || ctx.time > 600) {
        ctx.objScore = 70 * Math.min(1, S.kills / 4) + (S.fouls === 0 ? 30 : Math.max(0, 30 - S.fouls * 12));
        ctx.prec(ctx.f.metrics.shots ? Math.min(100, 30 + 400 * ctx.f.metrics.hits / ctx.f.metrics.shots) : 0, 2);
        ctx.prec(100 - S.fouls * 25, 1);
        ctx.o2.done = S.fouls === 0;
        if (S.kills >= 4) ctx.complete('Range complete: ' + S.kills + ' targets'); else ctx.fail(ctx.f.ammo.gun <= 0 ? 'Out of ammunition' : 'Out of range time');
      }
    },
    onKill(ctx) { ctx.state.kills++; ctx.o1.text = 'Destroy 4 of 6 range targets (' + ctx.state.kills + ')'; if (ctx.state.kills >= 4) ctx.o1.done = true; }
  });

  ex({
    id: 'BFM', phase: 'advanced', name: 'Basic fighter manoeuvres (1v1 guns)',
    brief: 'One-versus-one against an instructor, guns only, simulated weapons. Score two gun kills before the instructor scores two on you. Training floor: 1,000 ft.',
    tips: ['Turn hard to get behind him, then pull lead so the gun cue (amber circle) sits on him.', 'Speed is life: do not bleed below about 1.5x stall speed in the turn.', 'Pressing too close risks a collision and a knock-it-off.'],
    start: 'air', startOpts: { x: 0, z: 2500, alt: 2500, hdg: 0 },
    setup(ctx) {
      ctx.title = 'BFM'; ctx.simulatedWeapons = true; ctx.f.ammo.gun = 800; ctx.f.weaponSel = 'gun';
      ctx.lowFloor = ftm(1000);
      ctx.state.myKills = 0; ctx.state.hisKills = 0; ctx.state.myHits = 0; ctx.state.hisHits = 0;
      const spd = trainerSpeed(ctx.plane.ac) * 1.15;
      const b = ctx.state.b = ctx.ai(ctx.plane.ac.id, { pos: new T.Vector3(150, 2500, -2500), hdg: 180, speed: spd, hostile: true, label: 'INSTRUCTOR', turn: ctx.plane.ac.prop ? 13 : 12 });
      ctx.state.spd = spd;
      ctx.o1 = ctx.obj('Score 2 gun kills (0)', 70);
      ctx.o2 = ctx.obj('Do not get shot twice (0)', 30);
      ctx.say('Fight\'s on! Fight\'s on!');
    },
    update(ctx, dt) {
      const S = ctx.state, P = ctx.plane, b = S.b;
      const toP = P.pos.clone().sub(b.pos), dist = toP.length();
      const myAng = Math.acos(clamp(b.pos.clone().sub(P.pos).normalize().dot(P.fwd), -1, 1));
      const hisAng = Math.acos(clamp(toP.clone().normalize().dot(b.fwd), -1, 1));
      // AI: evade when the player is behind, otherwise pursue with lead
      if (myAng < 0.6 && dist < 1600 && hisAng > 1.6) { S.evade = (S.evade || 0) + dt; const side = Math.sin(ctx.time * 0.4) > 0 ? 1 : -1; const away = b.pos.clone().add(new T.Vector3(Math.cos(b.hdg * D2R) * side * 2000, rnd(-200, 300), Math.sin(b.hdg * D2R) * side * 2000)); b.flyToward(away, S.spd * 1.1, dt); }
      else { const lead = P.pos.clone().addScaledVector(P.vel, Math.min(2, dist / 900)); b.flyToward(lead, S.spd, dt); }
      if (b.pos.y < 600) b.pitch = Math.max(b.pitch, 10);
      if (hisAng < 0.07 && dist < 700) ctx.f.weapons.fireGun(b, dt);
      ctx.aggrBonus = (myAng < 0.8 ? 10 : 0);
      if (dist < 25) { P.crash('Mid-air collision'); }
      if (ctx.agl() < ftm(1000)) { if (!S.floor) { S.floor = true; ctx.say('Knock it off! You busted the training floor.'); ctx.prec(30, 1); } } else S.floor = false;
      if (S.myKills >= 2 || S.hisKills >= 2 || ctx.time > 600) {
        ctx.objScore = 70 * Math.min(1, S.myKills / 2) + (S.hisKills === 0 ? 30 : S.hisKills === 1 ? 15 : 0);
        ctx.prec(ctx.f.metrics.shots ? Math.min(100, 40 + 600 * ctx.f.metrics.hits / ctx.f.metrics.shots) : 0, 2);
        ctx.o2.done = S.hisKills < 2; ctx.o1.done = S.myKills >= 2;
        if (S.myKills >= 2) ctx.complete('Knock it off. Good fight.'); else ctx.fail(S.hisKills >= 2 ? 'The instructor shot you twice' : 'Fight time expired');
      }
    },
    onSimHit(ctx, t) {
      const S = ctx.state;
      if (t === S.b && t.simHits >= 60) {
        t.simHits = 0; S.myKills++; ctx.o1.text = 'Score 2 gun kills (' + S.myKills + ')';
        ctx.say(S.myKills >= 2 ? 'Kill! That\'s two.' : 'Kill! Reset and fight\'s on again.');
        if (S.myKills < 2) { t.pos.copy(ctx.plane.pos).add(new T.Vector3(rnd(-400, 400), 200, -3000).applyAxisAngle(new T.Vector3(0, 1, 0), -ctx.plane.heading() * D2R)); t.hdg = (ctx.plane.heading() + 180) % 360; }
      }
    },
    onPlayerHit(ctx) {
      const S = ctx.state; S.hisHits += 2.5;
      if (S.hisHits >= 25) { S.hisHits = 0; S.hisKills++; ctx.o2.text = 'Do not get shot twice (' + S.hisKills + ')'; ctx.say('Instructor: guns kill on you. Reset.'); }
    }
  });

  ex({
    id: 'MISSILE', phase: 'advanced', name: 'Missile range: target drones',
    brief: 'Live firing against three target drones over the sea range. Lock each drone and fire. You have five training missiles.',
    tips: ['X fires the selected weapon, R changes weapon, T changes target.', 'Keep the target near the centre for about a second until LOCK shows, then fire.'],
    start: 'air', get startOpts() { return { x: SX(9000), z: -2000, alt: 3000, hdg: W.SEA < 0 ? 290 : 70 }; },
    setup(ctx) {
      ctx.title = 'Missile range'; ctx.f.ammo.srm = 5; ctx.f.ammo.mrm = 0; ctx.f.aamKind = 'srm'; ctx.f.opts.ac = Object.assign({}, ctx.f.opts.ac, { aam: 5 }); ctx.f.weaponSel = 'aam';
      ctx.state.k = 0;
      for (let i = 0; i < 3; i++) { const d = ctx.ai('TDRONE', { pos: new T.Vector3(SX(22000 + i * 2500), 2600 + i * 400, -4000 + i * 3500), hdg: W.SEA < 0 ? 160 - i * 30 : 200 + i * 30, speed: 140, hostile: true, label: 'DRONE ' + (i + 1), turn: 4 }); d.update = function (dt) { this.flyToward(new T.Vector3(SX(24000) + Math.sin(ctx.time * 0.05 + i) * 6000, 2600 + i * 400, Math.cos(ctx.time * 0.05 + i) * 6000), 140, dt, 4); }; }
      ctx.o1 = ctx.obj('Destroy 3 target drones (0)', 100);
      ctx.mapRange = 30000;
      ctx.say('Range is hot. Three drones bearing ' + (W.SEA < 0 ? 'west' : 'east') + '.');
    },
    update(ctx) {
      const S = ctx.state;
      if (S.k >= 3 || (ctx.f.ammo.aam <= 0 && ctx.f.weapons.missiles.length === 0) || ctx.time > 600) {
        ctx.objScore = 100 * S.k / 3;
        ctx.prec(100 * S.k / Math.max(1, ctx.f.metrics.shots), 2);
        if (S.k >= 3) ctx.complete('All drones destroyed'); else ctx.fail('Not all drones destroyed');
      }
    },
    onKill(ctx) { ctx.state.k++; ctx.o1.text = 'Destroy 3 target drones (' + ctx.state.k + ')'; ctx.say('Splash one.'); }
  });

  function tankerFor(nation, branch) {
    if (nation === 'US') return branch === 'navy' ? { id: 'FA18E', drogue: true } : { id: 'KC135', drogue: false };
    if (nation === 'IN') return { id: 'IL78', drogue: true };
    if (nation === 'UK') return { id: 'VOYAGER', drogue: true };
    return { id: 'IL78RU', drogue: true };
  }
  W.tankerFor = tankerFor;
  W.refuelSetup = (ctx, o) => refuelSetup(ctx, o); W.refuelUpdate = (ctx, R2, dt) => refuelUpdate(ctx, R2, dt);
  function refuelSetup(ctx, o) {
    const tk = tankerFor(ctx.f.opts.nation.id, ctx.f.opts.branch.id);
    const P = ctx.plane;
    const spd = o.speed || (P.ac.prop ? 100 : 145);
    const alt = o.alt || 4500;
    const t = ctx.ai(tk.id, { pos: new T.Vector3(P.pos.x + 60, alt, P.pos.z - 1800), hdg: P.heading(), speed: spd, label: 'TANKER', turn: 1.5 });
    const L = t.model.userData.length || 40;
    const off = tk.drogue ? new T.Vector3(tk.id === 'FA18E' ? 0 : L * 0.35, -6, L * 0.5 + 24) : new T.Vector3(0, -L * 0.2 - 4, L * 0.5 + 16);
    return { tanker: t, off, drogue: tk.drogue, spd, contactT: 0, disc: 0, connected: false };
  }
  function refuelUpdate(ctx, R2, dt) {
    const P = ctx.plane, t = R2.tanker;
    const st = R2.off.clone().applyQuaternion(t.model.quaternion).add(t.pos);
    const rel = P.pos.clone().sub(st).applyQuaternion(t.model.quaternion.clone().invert());
    const relV = P.vel.clone().sub(t.vel).length();
    const L = P.model.userData.length || 12;
    const noseOff = new T.Vector3(0, 0, -L * 0.45); // probe / receptacle near the nose
    rel.add(noseOff);
    const within = Math.abs(rel.x) < 2.6 && Math.abs(rel.y) < 2.6 && Math.abs(rel.z) < 3.5;
    if (!R2.connected && within && relV < 3) { R2.connected = true; ctx.say(R2.drogue ? 'Contact. Fuel flowing.' : 'Contact! Boom latched.'); W.audio.thump(); }
    if (R2.connected) {
      const hold = Math.abs(rel.x) < 4.5 && Math.abs(rel.y) < 4.5 && Math.abs(rel.z) < 6;
      if (!hold) { R2.connected = false; R2.disc++; ctx.say('Disconnect! Back to pre-contact.'); }
      else { R2.contactT += dt; P.fuel = Math.min(1, P.fuel + dt * 0.01); ctx.prec(100 - rel.length() * 12, 0.05); }
    }
    ctx.station = { dx: rel.x, dy: rel.y, dz: -rel.z, ok: within || R2.connected, label: R2.drogue ? 'DROGUE' : 'BOOM', extra: R2.connected ? 'CONTACT ' + Math.floor(R2.contactT) + ' s' : 'Δv ' + relV.toFixed(1) + ' m/s' };
  }

  ex({
    id: 'AAR', phase: 'advanced', name: 'Air-to-air refuelling',
    brief: 'Join the tanker, move to the pre-contact position, then make contact and hold it for a cumulative 30 seconds of fuel transfer. (In real pipelines this is taught at the operational conversion unit; it is introduced here.)',
    tips: ['Match the tanker\'s speed first, then close slowly from behind and below.', 'The station box at the bottom of the HUD shows where your probe is relative to the basket or boom.'],
    start: 'air', startOpts: { x: 0, z: 0, alt: 4400, hdg: 0 },
    setup(ctx) {
      ctx.title = 'Air refuelling';
      const P = ctx.plane;
      P.fuel = 0.35;
      ctx.state.r = refuelSetup(ctx, { alt: 4500 });
      P.vel.copy(P.fwd).multiplyScalar(ctx.state.r.spd + 10);
      ctx.o1 = ctx.obj('Make contact with the tanker', 30);
      ctx.o2 = ctx.obj('Take on fuel for 30 s (0 s)', 70);
      ctx.say('Tanker: cleared to pre-contact.');
    },
    update(ctx, dt) {
      const S = ctx.state, t = S.r.tanker;
      t.flyToward(t.pos.clone().add(new T.Vector3(Math.sin(t.hdg * D2R) * 3000, 0, -Math.cos(t.hdg * D2R) * 3000)).setY(4500), S.r.spd, dt, 1.2);
      if (ctx.time % 120 < 50) t.hdg = (t.hdg + dt * 1.2) % 360;
      refuelUpdate(ctx, S.r, dt);
      if (S.r.connected && !ctx.o1.done) ctx.done(ctx.o1);
      ctx.o2.text = 'Take on fuel for 30 s (' + Math.floor(S.r.contactT) + ' s)';
      if (ctx.plane.pos.distanceTo(t.pos) < (t.model.userData.length || 40) * 0.5) ctx.plane.crash('Collided with the tanker');
      if (S.r.contactT >= 30) { ctx.done(ctx.o2); ctx.prec(100 - S.r.disc * 12, 2); ctx.note('Disconnects: ' + S.r.disc); ctx.complete('Refuelling complete'); }
      if (ctx.time > 900) { ctx.objScore += 70 * S.r.contactT / 30; ctx.fail('Tanker time expired'); }
    }
  });

  // Field carrier landing practice (navy only)
  ex({
    id: 'FCLP', phase: 'advanced', branch: 'navy', name: 'Field carrier landing practice',
    brief: 'A carrier deck is painted on the runway. Fly three passes on the 3.5° glideslope using the "ball", touching down in the box and going around each time. No flare: fly it into the deck.',
    tips: ['The ball (right of the HUD) shows the glideslope: keep it level with the green datum lights.', 'Power controls the ball, pitch controls speed. On touchdown go to full power.'],
    start: 'air', fclp: true,
    setup(ctx) {
      ctx.title = 'FCLP'; ctx.lowFloor = 0;
      const P = ctx.plane;
      const z0 = R().south - 330;
      ctx.state.z0 = z0; ctx.state.n = 0; ctx.state.devs = [];
      const d = 2600;
      P.pos.set(0, R().elev + d * Math.tan(3.5 * D2R), z0 + d); P.setAttitude(0, -2, 0);
      P.gear = true; P.flaps = 1; P.hook = false; P.vel.copy(P.fwd).multiplyScalar(P.ac.vs * 1.18 + 6); P.throttle = 0.55;
      ctx.o1 = ctx.obj('3 passes on the ball (0/3)', 100);
      ctx.say('Paddles: call the ball.');
      ctx.state.pattern = null;
    },
    update(ctx, dt) {
      const S = ctx.state, P = ctx.plane;
      const dist = P.pos.z - S.z0;
      if (dist > 0 && dist < 3200 && Math.abs(P.pos.x) < 600 && P.heading() > 300 || dist > 0 && dist < 3200 && Math.abs(P.pos.x) < 600 && P.heading() < 60) {
        const ideal = R().elev + dist * Math.tan(3.5 * D2R);
        const ang = Math.atan2(P.pos.y - R().elev, dist) * 180 / Math.PI - 3.5;
        const lineup = Math.atan2(P.pos.x, dist) * 180 / Math.PI;
        ctx.ball = { dev: ang / 0.35, lineup: lineup * 4, label: 'BALL' };
        if (dist < 1500) S.devs.push(Math.abs(ang / 0.35));
      } else ctx.ball = null;
      if (S.wp) wpUpdate(ctx, S.wp);
      if (ctx.time > 1500) ctx.fail('Out of time');
    },
    onTouchdown(ctx, td) {
      const S = ctx.state;
      const along = td.z - S.z0;
      const inBox = along > -30 && along < 40 && Math.abs(td.x) < 10;
      const ballAvg = S.devs.length ? S.devs.reduce((a, b) => a + b, 0) / S.devs.length : 3;
      S.devs = [];
      const v = (inBox ? 100 : 60 - Math.min(40, Math.abs(along) / 3)) * 0.5 + clamp(100 - ballAvg * 30, 0, 100) * 0.5;
      ctx.prec(v, 2); S.n++;
      ctx.note('Pass ' + S.n + ': ' + (inBox ? 'in the box' : Math.round(along) + ' m from the box') + ', ball deviation ' + ballAvg.toFixed(1));
      ctx.objScore += 100 / 3;
      ctx.o1.text = '3 passes on the ball (' + S.n + '/3)';
      if (S.n >= 3) { ctx.o1.done = true; ctx.complete('FCLP complete'); return; }
      ctx.say('Power! Climb out and come around for another pass.');
      const a = R().elev + ftm(600);
      if (S.wp) S.wp.marks.forEach(m => ctx.unmark(m));
      S.wp = wpSeq(ctx, [new T.Vector3(0, a, -2500), new T.Vector3(-1800, a, -1500), new T.Vector3(-1800, a, 3200), new T.Vector3(-600, R().elev + 200, 3500)], { radius: 450, prefix: 'PATTERN ' });
    }
  });

  // Carrier qualification (navy only, uses a carrier-capable type)
  ex({
    id: 'CQ', phase: 'advanced', branch: 'navy', carrier: true, name: 'Carrier qualification',
    brief: 'Qualify aboard the ship. Two arrested landings (or vertical landings on a STOVL carrier), with a launch between them. The landing signal officer grades every pass.',
    tips: ['Fly the ball all the way to touchdown. Hook down (H), gear down, full flaps.', 'On touchdown, go to full power in case of a bolter. The wire will stop you.', 'Catapult: full power, then press C (launch). Ski jump: full power, then C to release the brakes.', 'STOVL (F-35B): N swings the nozzles to hover. Slow down behind the ship, hover alongside, slide over a landing spot and descend gently.'],
    start: 'carrierApproach',
    setup(ctx) {
      ctx.title = 'Carrier qualification'; ctx.lowFloor = 0;
      const C = ctx.carrier; ctx.state.traps = 0; ctx.state.devs = []; ctx.state.phase = 'approach';
      ctx.o1 = ctx.obj((C.cfg.type === 'stovl' ? 'Vertical landings' : 'Arrested landings') + ' (0/2)', 100);
      ctx.state.mk = ctx.marker(() => C.glidePoint(0), C.cfg.name.split(' (')[0], 'friend', W.HUDCOL.GREEN);
      ctx.mapRange = 12000;
      ctx.say(C.cfg.type === 'stovl' ? 'Mother: you are cleared to the ship. Hover alongside and land on spot.' : 'Paddles contact. Call the ball.');
    },
    update(ctx, dt) {
      const S = ctx.state, P = ctx.plane, C = ctx.carrier;
      if (C.landing && !P.onGround) {
        const f = C.landingFrame(P.pos.x, P.pos.z);
        const td = C.landing.wires[Math.min(1, C.landing.wires.length - 1)];
        const dist = td - f.along;
        if (dist > 0 && dist < 3500) {
          const ang = Math.atan2(P.pos.y - C.deckH, dist) * 180 / Math.PI - C.landing.glide;
          ctx.ball = { dev: ang / 0.35, lineup: -f.lat / Math.max(30, dist) * 180 / Math.PI * 4, label: 'BALL' };
          if (dist < 1500) S.devs.push(Math.abs(ang / 0.35));
          if (dist < 900 && Math.abs(ang) > 1.6 && !S.waved) { S.waved = true; ctx.say('Wave off, wave off!'); ctx.f.metrics.quirks.bolter++; }
        } else { ctx.ball = null; S.waved = false; }
      } else ctx.ball = null;
      // stopped on deck after a trap or a vertical landing
      const stopped = P.onGround && P.surface && P.surface.type === 'deck' && P.vel.clone().sub(C.vel()).length() < 1.5;
      if (stopped && S.phase === 'approach' && (P.trap || C.cfg.type === 'stovl')) {
        S.phase = 'deck'; S.deckT = 0;
      }
      if (S.phase === 'deck') {
        S.deckT += dt;
        if (S.deckT > 3) {
          S.traps++;
          ctx.o1.text = (C.cfg.type === 'stovl' ? 'Vertical landings' : 'Arrested landings') + ' (' + S.traps + '/2)';
          ctx.objScore += 50;
          if (S.traps >= 2) { ctx.o1.done = true; ctx.landed = true; ctx.complete('Carrier qualified!'); return; }
          P.trap = null; P.wire = 0; P.hook = false;
          ctx.f.spawn(C.cfg.type === 'catobar' ? 'cat' : 'deckRun');
          if (C.cfg.type === 'stovl') { P.nozzle = P.nozzleTarget = 0; }
          S.phase = 'launch';
          ctx.say(C.cfg.type === 'catobar' ? 'Taxied to catapult one. Full power, then ' + W.keyName('launch') + ' to launch.' : 'Lined up for the ski jump. Full power, then ' + W.keyName('launch') + ' to release brakes.');
        }
      }
      if (S.phase === 'launch' && !P.onGround && ctx.agl() > 40) {
        S.phase = 'approach';
        ctx.say('Good launch. Turn downwind and come back to the groove.');
        P.gear = true;
      }
      if (P.pos.distanceTo(C.pos) > 25000) ctx.fail('Too far from the ship');
      if (P.fuel < 0.03) ctx.fail('Out of fuel');
      if (ctx.time > 1800) ctx.fail('Out of time');
    },
    onTouchdown(ctx, td) {
      if (td.surface !== 'deck') return;
      const S = ctx.state;
      const g = ctx.gradeLanding(td);
      const ballAvg = S.devs.length ? S.devs.reduce((a, b) => a + b, 0) / S.devs.length : 2; S.devs = [];
      if (!td.bolter) { ctx.prec(g.v * 0.65 + clamp(100 - ballAvg * 30, 0, 100) * 0.35, 3); ctx.note('Pass: ' + g.text + ', ball ' + ballAvg.toFixed(1)); }
      else ctx.prec(30, 1);
    }
  });

  ex({
    id: 'NIGHTAPP', phase: 'advanced', branch: 'airforce', night: true, name: 'Night instrument approach',
    brief: 'A night sortie. Fly the published approach to runway 36 using the HUD and the PAPI lights, and land.',
    tips: ['The approach fix and final approach fix are marked. Cross the FAF at 1,500 ft.', 'On final, keep two white and two red PAPI lights.'],
    start: 'air', startOpts: { x: 6000, z: 22000, alt: 1500, hdg: 330 },
    setup(ctx) {
      ctx.title = 'Night approach'; ctx.lowFloor = 0;
      const e = R().elev;
      ctx.state.wp = wpSeq(ctx, [new T.Vector3(0, e + ftm(3000), R().south + 14000), new T.Vector3(0, e + ftm(1500), R().south + 8000)], { radius: 700, prefix: 'FIX ' });
      ctx.state.devs = [];
      ctx.o1 = ctx.obj('Fly the approach fixes', 30);
      ctx.o2 = ctx.obj('Land on runway 36', 70);
      ctx.say('Approach: cleared ILS runway three-six.');
    },
    update(ctx) {
      const S = ctx.state, P = ctx.plane;
      if (!ctx.o1.done && wpUpdate(ctx, S.wp, (i, d) => ctx.prec(100 - d / 8, 1))) ctx.done(ctx.o1);
      const dz = P.pos.z - (R().south - 320);
      if (ctx.o1.done && dz > 0 && dz < 8000 && Math.abs(P.pos.x) < 800 && !P.onGround) {
        const ang = Math.atan2(P.pos.y - R().elev, dz) * 180 / Math.PI - 3;
        S.devs.push(Math.abs(ang));
        ctx.ball = { dev: ang / 0.35, lineup: Math.atan2(-P.pos.x, dz) * 180 / Math.PI * 3, label: 'GLIDESLOPE' };
      } else ctx.ball = null;
      if (ctx.stoppedOn('runway')) { ctx.landed = true; ctx.done(ctx.o2); const avg = S.devs.length ? S.devs.reduce((a, b) => a + b, 0) / S.devs.length : 2; ctx.prec(100 - avg * 50, 2); ctx.note('Average glideslope error: ' + avg.toFixed(2) + '°'); ctx.complete('Approach complete'); }
      if (ctx.time > 1200) ctx.fail('Out of time');
    },
    onTouchdown(ctx, td) { const g = ctx.gradeLanding(td); ctx.prec(g.v, 3); ctx.note('Landing: ' + g.text); }
  });

  ex({
    id: 'AEROS', phase: 'advanced', branch: 'airforce', name: 'Aerobatics: loop and steep turn',
    brief: 'Fly a loop through eight rings in the vertical, then a level 360° steep turn through eight rings.',
    tips: ['Enter the loop with plenty of speed. Pull steadily, ease off over the top, and keep the wings level.', 'In the steep turn, hold about 60° of bank and use pitch to hold altitude.'],
    start: 'air', startOpts: { x: 0, z: 3000, alt: 1500, hdg: 0 },
    setup(ctx) {
      ctx.title = 'Aerobatics';
      const P = ctx.plane, ac = P.ac;
      const r = ac.prop ? 380 : 750, rad = ac.prop ? 45 : 60;
      P.vel.copy(P.fwd).multiplyScalar(ac.prop ? ac.vmax * 0.85 : Math.min(ac.vmax * 0.7, 240)); P.throttle = 1;
      const c = new T.Vector3(0, 1500 + r, -2000);
      ctx.state.rings = [];
      for (let i = 1; i <= 8; i++) { const a = -Math.PI / 2 + i * (Math.PI * 2 / 9); const p = new T.Vector3(0, c.y + Math.sin(a) * r, c.z - Math.cos(a) * r); const tan = new T.Vector3(0, Math.cos(a), Math.sin(a)); ctx.state.rings.push(ctx.ring(p, tan, rad)); }
      const tr = ac.prop ? 600 : 1300, tc = new T.Vector3(tr, 1500, -5000);
      for (let i = 1; i <= 8; i++) { const a = Math.PI + i * (Math.PI * 2 / 9); const p = new T.Vector3(tc.x + Math.cos(a) * tr, 1500, tc.z + Math.sin(a) * tr); const tan = new T.Vector3(-Math.sin(a), 0, Math.cos(a)); ctx.state.rings.push(ctx.ring(p, tan.negate(), rad)); }
      ctx.state.idx = 0; ctx.state.hits = 0;
      ctx.state.mk = ctx.marker(() => ctx.state.rings[ctx.state.idx] ? ctx.state.rings[ctx.state.idx].pos : null, 'RING', 'wp', W.HUDCOL.AMBER);
      ctx.o1 = ctx.obj('Loop: 8 rings', 50); ctx.o2 = ctx.obj('Steep turn: 8 rings', 50);
    },
    update(ctx) {
      const S = ctx.state, r = S.rings[S.idx];
      if (!r) return;
      const res = ctx.checkRing(r);
      if (res) { if (res.hit) { S.hits++; ctx.prec(res.acc, 1); ctx.objScore += 100 / 16; } else ctx.prec(0, 1); S.idx++; if (S.idx === 8) { ctx.o1.done = S.hits >= 6; ctx.say('Loop complete. Now the steep turn.'); } }
      if (r.side > 0 && ctx.plane.pos.distanceTo(r.pos) > 2500) { S.idx++; ctx.prec(0, 1); }
      if (S.idx >= S.rings.length) { ctx.o2.done = true; ctx.complete('Aerobatic sequence complete: ' + S.hits + '/16'); }
      if (ctx.time > 600) ctx.fail('Out of time');
    }
  });

  ex({
    id: 'FINAL', phase: 'advanced', name: 'Final checkride: tactical sortie',
    brief: 'The final check before wings. Take off, fly a three-point low-level route to the range, destroy at least three of four targets, then return and land.',
    tips: ['Same rules as the low-level and gunnery sorties: 300 ft floor on the range.', 'Fuel is planned tight. Do not dawdle.'],
    start: 'runway', fuelScale: 1.4,
    setup(ctx) {
      ctx.title = 'Final checkride'; const G = W.RANGE;
      ctx.f.ammo.gun = 500; ctx.f.weaponSel = 'gun'; ctx.lowFloor = ftm(250);
      const pts = [new T.Vector3(SX(3000), 0, -7000), new T.Vector3(SX(-2000), 0, -15000), new T.Vector3(SX(-9000), 0, -16000)].map(p => p.setY(W.terrainHeight(p.x, p.z) + ftm(500)));
      ctx.state.wp = null; ctx.state.pts = pts; ctx.state.k = 0;
      ctx.o0 = ctx.obj('Take off', 10);
      ctx.o1 = ctx.obj('Low-level route (3 points)', 25);
      ctx.o2 = ctx.obj('Destroy 3 of 4 targets (0)', 35);
      ctx.o3 = ctx.obj('Return and land', 30);
      ctx.mapRange = 25000;
    },
    update(ctx, dt) {
      const S = ctx.state, P = ctx.plane;
      if (!ctx.o0.done && !P.onGround && ctx.agl() > 100) { ctx.done(ctx.o0); S.wp = wpSeq(ctx, S.pts, { radius: 700, prefix: 'LL', pillars: true }); }
      if (S.wp && !ctx.o1.done && wpUpdate(ctx, S.wp, (i, d) => ctx.prec(100 - d / 7, 1))) {
        ctx.done(ctx.o1); ctx.say('Range in sight. Cleared hot.');
        for (let i = 0; i < 4; i++) ctx.target('vehicle', W.RANGE.x + (i % 2 ? 1 : -1) * 120, W.RANGE.z + (i < 2 ? -100 : 100), { label: 'TGT', health: 30 });
      }
      if (ctx.o1.done && !ctx.o2.done) {
        const near = Math.hypot(P.pos.x - W.RANGE.x, P.pos.z - W.RANGE.z) < 2500;
        if (near && ctx.agl() < ftm(300)) { if (!S.foul) { S.foul = true; ctx.f.hud.message('FOUL! Below 300 ft', W.HUDCOL.RED, 2); ctx.prec(20, 1); } } else if (ctx.agl() > ftm(450)) S.foul = false;
        if (ctx.f.ammo.gun <= 0 && S.k < 3) ctx.fail('Out of ammunition');
      }
      if (ctx.o2.done && ctx.landingPhase()) { ctx.done(ctx.o3); ctx.complete('Final checkride complete'); }
      if (P.fuel <= 0.01 && !P.onGround) ctx.note('Ran out of fuel');
      if (ctx.time > 2400) ctx.fail('Out of time');
    },
    onKill(ctx) { const S = ctx.state; S.k++; ctx.o2.text = 'Destroy 3 of 4 targets (' + S.k + ')'; if (S.k >= 3 && !ctx.o2.done) { ctx.done(ctx.o2); ctx.say('Good hits. Return to base.'); } },
    onTouchdown(ctx, td) { if (ctx.o2.done) { const g = ctx.gradeLanding(td); ctx.prec(g.v, 2); ctx.note('Landing: ' + g.text); } }
  });

  // Order per branch (CQ last for navy)
  W.syllabusFor = function (branch) {
    const hasInter = branch.phases.some(p => p.key === 'intermediate');
    const order = branch.id === 'navy'
      ? ['BASIC', 'LCLIMB', 'LTO', 'LLAND', 'FAM1', 'CIRC', 'RINGS', 'NAV', 'PCHK', 'FORM', 'LOWNAV', 'GUNNERY', 'BFM', 'MISSILE', 'AAR', 'FCLP', 'FINAL', 'CQ']
      : ['BASIC', 'LCLIMB', 'LTO', 'LLAND', 'FAM1', 'CIRC', 'RINGS', 'NAV', 'PCHK', 'FORM', 'LOWNAV', 'GUNNERY', 'BFM', 'MISSILE', 'AAR', 'NIGHTAPP', 'AEROS', 'FINAL'];
    return order.map(id => {
      const d = SYL.find(s => s.id === id);
      let phase = d.phase;
      if (phase === 'intermediate' && !hasInter) phase = 'advanced';
      return { id, phase };
    });
  };
  // state (optional): career options. jetOnly flies every stage in the advanced jet trainer; t7 swaps the T-38C for the T-7A.
  W.exerciseAircraft = function (exId, branch, nation, state) {
    const ph = W.syllabusFor(branch).find(e => e.id === exId).phase;
    if (exId === 'CQ') return { US: 'T45', IN: 'MIG29K', UK: 'F35BRN', RU: 'MIG29KR' }[nation.id];
    const last = branch.phases[branch.phases.length - 1];
    let p = branch.phases.find(x => x.key === ph) || last;
    if (state && state.jetOnly) p = last;
    let id = p.trainer;
    if (state && state.t7 && id === 'T38') id = 'T7A';
    return id;
  };

  // =====================================================================
  //  SQUADRON MISSIONS
  // =====================================================================
  function carrierStart(ctx) { return ctx.carrier ? (ctx.carrier.cfg.type === 'catobar' ? 'cat' : 'deckRun') : 'runway'; }
  function recovery(ctx, o, dt) {
    // after primary objectives: land back at base / ship
    const P = ctx.plane, S = ctx.state;
    if (ctx.carrier && ctx.f.opts.ac.carrier) {
      if (!S.recMk) { S.recMk = ctx.marker(() => ctx.carrier.glidePoint(0), 'SHIP', 'friend', W.HUDCOL.GREEN); }
      const C = ctx.carrier;
      if (C.landing && !P.onGround) {
        const f = C.landingFrame(P.pos.x, P.pos.z), td = C.landing.wires[1] || C.landing.wires[0], dist = td - f.along;
        if (dist > 0 && dist < 3500 && Math.abs(f.lat) < 600) { const ang = Math.atan2(P.pos.y - C.deckH, dist) * 180 / Math.PI - C.landing.glide; ctx.ball = { dev: ang / 0.35, lineup: -f.lat / Math.max(30, dist) * 180 / Math.PI * 4, label: 'BALL' }; } else ctx.ball = null;
      }
      const stopped = P.onGround && P.surface && P.surface.type === 'deck' && P.vel.clone().sub(C.vel()).length() < 1.5 && (P.trap || P.ac.stovl);
      if (stopped) { ctx.landed = true; return true; }
      return false;
    }
    return ctx.landingPhase(o, dt);
  }

  function missionBase(def) {
    return Object.assign({ carrier: false, start: 'runway' }, def);
  }

  // ---------------- AI wingmen ----------------
  // Wingmen fly formation on the player, engage when told (F1 attack my target, F2 engage at will, F3 rejoin)
  // and answer on the radio. They spawn once the player is airborne.
  const WING_CS = ['Two', 'Three', 'Four'];
  W.Wingmen = class {
    constructor(ctx, n, opts) {
      this.ctx = ctx; this.n = n; this.list = []; this.mode = 'form'; this.opts = opts || {}; this.spawned = false;
      ctx.wingmen = this;
      ctx.onWingmanLost = w => { ctx.objScore -= 12; ctx.note(w.callsign + ' was shot down.'); ctx.say(pick(['Two is hit! Ejecting!', 'I am hit, I am out!']).replace('Two', w.callsign), true, 'wing'); ctx.f.cmdr.say('wlost', 'We lost ' + w.callsign + '. Stay focused.', 10, 2); };
    }
    spawn() {
      const ctx = this.ctx, P = ctx.plane, ac = P.ac;
      this.spawned = true;
      for (let i = 0; i < this.n; i++) {
        const w = ctx.ai(ac.id, { pos: P.pos.clone().add(new T.Vector3((i % 2 ? -1 : 1) * 300, 50, 1200 + i * 300).applyAxisAngle(new T.Vector3(0, 1, 0), -P.heading() * D2R)), hdg: P.heading(), speed: Math.max(P.V, ac.vs * 1.6), label: '#' + (i + 2) + ' ' + WING_CS[i], turn: ac.role === 'bomber' || ac.role === 'tanker' ? 3 : 11 });
        w.friendly = true; w.isWingman = true; w.callsign = WING_CS[i]; w.idx = i; w.health = 100; w.mslT = 10 + i * 4; w.bombT = 0;
        w.aam = ac.aam || 0; w.bombs = ac.bombs || 0;
        if (w.marker) w.marker.primary = false;
        const L = w.model.userData.length || 15;
        const side = i === 1 ? -1 : 1, rank = i === 2 ? 2 : 1;
        w.station = new T.Vector3(side * L * 1.6 * rank, -L * 0.15 * rank, L * 1.4 * rank);
        w.update = dt => this.fly(w, dt);
        this.list.push(w);
      }
      ctx.say(this.n > 1 ? 'Flight is joined up, ' + (this.n + 1) + ' ship. On your wing.' : 'Two is on your wing.', true, 'wing');
    }
    command(c) {
      if (!this.spawned || !this.alive().length) return;
      const ctx = this.ctx;
      if (c === 'attack') {
        const t = ctx.f.lockTarget;
        if (!t) { ctx.say('Negative, no target. Designate one with ' + W.keyName('target') + '.', true, 'wing'); return; }
        this.mode = 'attack'; this.focus = t; ctx.say(this.alive()[0].callsign + ', engaging your target.', true, 'wing');
      } else if (c === 'engage') { this.mode = 'engage'; this.focus = null; ctx.say(this.alive()[0].callsign + ', cleared to engage. Weapons free.', true, 'wing'); }
      else { this.mode = 'form'; this.focus = null; ctx.say(this.alive()[0].callsign + ', rejoining. Covering you.', true, 'wing'); }
      W.audio.blip(1200, 0.06, 0.1);
    }
    alive() { return this.list.filter(w => w.alive); }
    targetFor(w) {
      const ctx = this.ctx;
      if (this.mode === 'attack' && this.focus && this.focus.alive) return this.focus;
      if (this.mode !== 'engage') return null;
      const c = ctx.f.ais.filter(a => a.alive && a.hostile).concat(ctx.f.targets.filter(t => t.alive && t.hostile !== false));
      let best = null, bd = 1e9; c.forEach(t => { const d = t.pos.distanceTo(w.pos) + (t.ground ? 4000 : 0); if (d < bd) { bd = d; best = t; } });
      return bd < 40000 ? best : null;
    }
    fly(w, dt) {
      const ctx = this.ctx, P = ctx.plane;
      // defend against missiles with flares
      ctx.f.weapons.missiles.forEach(ms => { if (ms.target === w && !ms.decoyed && ms.pos.distanceTo(w.pos) < 3000) { ms.decoyed = true; W.EW.dropDecoys(ctx.f, w, 'both'); } });
      const tgt = this.targetFor(w);
      const spdMax = Math.min(w.ac.vmax * 0.85, 320);
      if (!tgt) {
        const q = P.quat, st = w.station.clone().applyQuaternion(q).add(P.pos);
        const ahead = st.clone().addScaledVector(P.vel, 1.5);
        const along = st.clone().sub(w.pos).dot(P.fwd);
        const spd = clamp(P.V + along * 0.15, w.ac.vs * 1.3, spdMax);
        if (w.pos.distanceTo(st) < 60) {
          // close: slide into position and mirror the leader's attitude
          w.pos.lerp(st, Math.min(1, dt * 0.8)); w.hdg = P.heading(); w.pitch = P.pitchDeg(); w.bank = P.rollDeg(); w.attQ = (w.attQ || new T.Quaternion()).copy(P.quat); w.speed = P.V;
          w.pos.addScaledVector(w.fwd, -w.speed * dt); // step() will move it forward again
        } else w.flyToward(ahead, spd, dt);
        if (P.onGround && ctx.landed) { w.flyToward(w.pos.clone().add(new T.Vector3(0, 300, -3000)), spdMax, dt); }
        return;
      }
      const d = tgt.pos.distanceTo(w.pos);
      if (tgt.ground) {
        const aim = tgt.pos.clone().add(new T.Vector3(0, Math.max(600, Math.min(3000, d * 0.15)), 0));
        w.flyToward(d > 3000 ? aim : tgt.pos.clone().add(new T.Vector3(0, 900, 0)), spdMax * 0.8, dt);
        w.bombT -= dt;
        const horiz = Math.hypot(tgt.pos.x - w.pos.x, tgt.pos.z - w.pos.z);
        if (w.bombs > 0 && w.bombT <= 0 && horiz < Math.max(2500, (w.pos.y - tgt.pos.y) * 2.5)) { w.bombs--; w.bombT = 12; ctx.f.weapons.dropBomb(w, tgt, true); ctx.say(w.callsign + ', bombs away.', true, 'wing'); }
        else if (w.bombs <= 0 && w.ac.guns && horiz < 1500) { const ang = Math.acos(clamp(tgt.pos.clone().sub(w.pos).normalize().dot(w.fwd), -1, 1)); if (ang < 0.1) ctx.f.weapons.fireGun(w, dt); }
        return;
      }
      w.flyToward(tgt.pos.clone().addScaledVector(tgt.vel || new T.Vector3(), Math.min(2, d / 900)), spdMax, dt);
      const ang = Math.acos(clamp(tgt.pos.clone().sub(w.pos).normalize().dot(w.fwd), -1, 1));
      w.mslT -= dt;
      if (w.aam > 0 && w.mslT <= 0 && d < 15000 && d > 600 && ang < 0.35) { const rad = d > 5500; w.aam--; w.mslT = 14; W.EW.launch(ctx.f, w, tgt, rad ? 'rad' : 'ir', { agility: 3.4 }); ctx.say(w.callsign + (rad ? ', fox three!' : ', fox two!'), true, 'wing'); }
      if (d < 800 && ang < 0.08) ctx.f.weapons.fireGun(w, dt);
    }
    update() {
      const ctx = this.ctx, P = ctx.plane;
      if (!this.spawned && !P.onGround && ctx.agl() > 150) this.spawn();
      const I = ctx.f.app.input;
      if (I.action('wingAttack')) this.command('attack');
      if (I.action('wingEngage')) this.command('engage');
      if (I.action('wingForm')) this.command('form');
      if (I.action('wingCycle')) this.command(this.mode === 'form' ? 'engage' : this.mode === 'engage' ? 'attack' : 'form');
      if ((this.mode === 'attack' && (!this.focus || !this.focus.alive)) && this.spawned) { this.mode = 'engage'; }
    }
  };
  // friendlies that hostile AI can pick on
  function friendlies(ctx) { const l = [ctx.f.playerTarget()]; if (ctx.wingmen) ctx.wingmen.alive().forEach(w => l.push(w)); return l; }
  W.friendlies = friendlies;
  W.wingmenFor = (ac, lvl) => wingmenFor(ac, lvl); W.recovery = (ctx, o, dt) => recovery(ctx, o, dt); W.missionBase = def => missionBase(def);
  function wingmenFor(ac, lvl) {
    if (['fighter', 'strike', 'attack', 'interceptor'].includes(ac.role)) return lvl >= 4 ? 3 : 1;
    if (ac.role === 'bomber') return 1;
    return 0;
  }

  const GEN = {};
  W.MISSION_GEN = GEN;

  // Combat air patrol / intercept
  GEN.cap = function (ac, lvl) {
    const CS = W.Campaign ? W.Campaign.scale() : { air: 1 };
    const n = clamp(Math.round((2 + Math.floor(lvl / 3)) * CS.air), 1, 5);
    const plan = { bandits: [new T.Vector3(SX(45000), 0, -10000)] };
    return missionBase({
      kind: 'cap', name: 'Combat air patrol', plan, brief: n + ' hostile fighters are inbound from the ' + (W.SEA < 0 ? 'west' : 'east') + '. Intercept and destroy them, then recover.' + (wingmenFor(ac, lvl) ? ' You lead a ' + (wingmenFor(ac, lvl) + 1) + '-ship flight.' : ''),
      tips: ['Missiles: wait for LOCK, then X. Guns: Space with the amber cue on the target.', 'Countermeasures: L (gamepad: D-pad down). Turn hard across an incoming missile.', 'Wingmen: F1 attack my target, F2 engage at will, F3 rejoin (gamepad: right-stick click cycles).'],
      carrier: ac.carrier, start: ac.carrier ? 'carrier' : 'runway',
      setup(ctx) {
        ctx.title = 'CAP'; ctx.mapRange = 40000; W.Radio.start(ctx);
        ctx.state.k = 0; ctx.state.n = n;
        const base = ctx.carrier ? ctx.carrier.pos.clone() : new T.Vector3(0, 0, 0);
        for (let i = 0; i < n; i++) {
          const b = ctx.ai('BANDIT', { pos: base.clone().add(new T.Vector3(SX(45000 + i * 1500), 5500 + i * 300, -10000 + i * 2500)), hdg: W.SEA < 0 ? 100 : 260, speed: 220, hostile: true, label: 'BANDIT', turn: 9 + lvl * 0.4 });
          b.idx = i;
          W.banditBrain(ctx, b, { patrol: base.clone().add(new T.Vector3(SX(30000), 5500, -10000)), delay: 20 + i * 8, mrm: lvl >= 2 ? 2 : 0, srm: 2 });
        }
        ctx.o1 = ctx.obj('Destroy the bandits (0/' + n + ')', 80);
        if (wingmenFor(ac, lvl)) new W.Wingmen(ctx, wingmenFor(ac, lvl));
        ctx.o2 = ctx.obj(ac.carrier ? 'Recover aboard the ship' : 'Return to base and land', 20);
      },
      update(ctx, dt) {
        ctx.updateThreats(dt);
        if (ctx.wingmen) ctx.wingmen.update(dt);
        if (ctx.state.k >= ctx.state.n && recovery(ctx, null, dt)) { ctx.done(ctx.o2); ctx.complete('CAP complete'); }
        if (ctx.time > 2400) ctx.fail('Mission time expired');
      },
      onKill(ctx) { const S = ctx.state; S.k++; ctx.objScore += 80 / S.n; ctx.o1.text = 'Destroy the bandits (' + S.k + '/' + S.n + ')'; ctx.say('Splash one!'); if (S.k >= S.n) { ctx.o1.done = true; ctx.canEndEarly = true; ctx.say('All bandits down. RTB. (' + W.keyName('end') + ' to end the sortie now.)'); } },
      onTouchdown(ctx, td) { if (ctx.state.k >= ctx.state.n) { const g = ctx.gradeLanding(td); ctx.prec(g.v, 2); ctx.note('Recovery: ' + g.text); } }
    });
  };

  // Strike (fighters with bombs, strike, attack, bombers, stealth, drones)
  GEN.strike = function (ac, lvl, o) {
    o = o || {};
    const night = !!o.night;
    const bomber = ac.role === 'bomber' || ac.role === 'stealth';
    const n = bomber ? 6 : 4;
    const dist = bomber ? 55000 : 30000;
    const CS = W.Campaign ? W.Campaign.scale() : { sam: 1 };
    // laid out at generation so the briefing map shows the same picture as the sortie
    const rtx = W.SEA < 0 ? dist * 0.6 : -dist * 0.6, rtz = -dist * 0.8;
    const nThreat = clamp(Math.round(Math.min(4, 1 + Math.floor(lvl / 2)) * CS.sam), 1, 5);
    const plan = { target: new T.Vector3(rtx, 0, rtz), sams: [] };
    for (let i = 0; i < nThreat; i++) plan.sams.push({ p: new T.Vector3(rtx + rnd(-9000, 9000), 0, rtz + rnd(4000, 12000) * (i % 2 ? 1 : -1)), r: 9000 + lvl * 500 });
    return missionBase({ plan,
      kind: 'strike', night, name: night ? 'Night precision strike' : (ac.role === 'attack' ? 'Close air support' : 'Strike'),
      brief: (night ? 'Under darkness, destroy ' : 'Destroy ') + n + ' targets at a site ' + Math.round(dist / 1852) + ' NM north-' + (W.SEA < 0 ? 'east' : 'west') + '. Air defences are active' + (ac.role === 'stealth' ? ', but your signature shrinks their radar range' : '') + '. Stay below 360 ft to hide from radar, or stay out of the red rings.',
      tips: ['Bombs: R to select, T to designate, X to release. Guided weapons steer to the designated target.', 'CCIP (amber circle) shows where an unguided bomb will hit.', 'Wingmen: F1 attack my target, F2 engage at will, F3 rejoin (gamepad: right-stick click cycles).'],
      carrier: ac.carrier, start: ac.carrier ? 'carrier' : 'runway',
      setup(ctx) {
        ctx.title = this.name; ctx.mapRange = 50000;
        if (['F117', 'B2', 'F22', 'F35A', 'F35B', 'F35C', 'F35BRN', 'SU57'].includes(ac.id)) ctx.stealthFactor = 0.3;
        const base = ctx.carrier ? ctx.carrier.pos.clone() : new T.Vector3(0, 0, 0);
        const tx = base.x + rtx, tz = base.z + rtz;
        W.Radio.start(ctx, { awacs: true });
        ctx.state.k = 0; ctx.state.n = n;
        for (let i = 0; i < n; i++) ctx.target(pick(['building', 'hangar', 'vehicle', 'truck']), tx + (i % 3) * 180 - 180, tz + Math.floor(i / 3) * 200, { label: 'TGT', health: 60 });
        plan.sams.forEach(sm => ctx.threat(base.x + sm.p.x, base.z + sm.p.z, sm.r));
        if (!ctx.f.opts.mission.loadout) ctx.f.ammo.bombs = Math.max(ac.bombs, n + 2); else if (ctx.f.ammo.bombs) ctx.f.ammo.bombs = Math.max(ctx.f.ammo.bombs, n + 2);
        ctx.f.weaponSel = ctx.f.ammo.bombs > 0 ? 'bomb' : ctx.f.weaponSel;
        if (ctx.f.ammo.bombs === 0 && ac.guns && !ctx.f.ammo.aam) ctx.f.weaponSel = 'gun';
        ctx.o1 = ctx.obj('Destroy ' + n + ' targets (0)', 80);
        if (wingmenFor(ac, lvl) && ac.role !== 'stealth') new W.Wingmen(ctx, wingmenFor(ac, lvl));
        ctx.o2 = ctx.obj(ac.carrier ? 'Recover aboard the ship' : 'Return to base and land', 20);
        ctx.earlyPenalty = 10;
      },
      update(ctx, dt) {
        ctx.updateThreats(dt);
        if (ctx.wingmen) ctx.wingmen.update(dt);
        const S = ctx.state;
        if (S.k >= S.n && recovery(ctx, null, dt)) { ctx.done(ctx.o2); ctx.complete('Strike complete'); }
        if (ctx.f.ammo.bombs <= 0 && ctx.f.weapons.bombs.length === 0 && S.k < S.n && (!ac.guns || ctx.f.ammo.gun <= 0)) { ctx.objScore += 0; ctx.canEndEarly = true; }
        if (ctx.time > 3000) ctx.fail('Mission time expired');
      },
      onKill(ctx, t) {
        if (t.kind === 'sam') { ctx.extra.samKills = (ctx.extra.samKills || 0) + 1; ctx.say('SAM site destroyed.'); ctx.prec(90, 0.5); return; }
        const S = ctx.state; S.k++; ctx.objScore += 80 / S.n; ctx.o1.text = 'Destroy ' + S.n + ' targets (' + S.k + ')';
        if (S.k >= S.n) { ctx.o1.done = true; ctx.canEndEarly = true; ctx.say('All targets destroyed. RTB. (' + W.keyName('end') + ' to end now.)'); }
      },
      onBomb(ctx, guided, tgt) { if (tgt) ctx.prec(guided ? 90 : 70, 0.4); },
      onTouchdown(ctx, td) { if (ctx.state.k >= ctx.state.n) { const g = ctx.gradeLanding(td); ctx.prec(g.v, 2); ctx.note('Landing: ' + g.text); } }
    });
  };

  // Reconnaissance
  GEN.recon = function (ac, lvl) {
    const hi = ac.id === 'SR71' ? 21000 : ac.id === 'U2' ? 18000 : ac.id === 'MIG25' ? 18000 : 0;
    const orbit = !hi && ac.shape !== 'drone' && (ac.id.indexOf('RC135') === 0 || ac.id === 'SHADOW');
    return missionBase({
      kind: 'recon', name: orbit ? 'Signals collection orbit' : 'Reconnaissance run',
      brief: orbit ? 'Fly to the collection box and hold inside it for 4 minutes. Do not enter the SAM rings.' : 'Photograph 4 points of interest. Pass within 1.5 km of each' + (hi ? ' above ' + Math.round(hi * 3.28084 / 1000) + ',000 ft' : '') + '. SAMs will engage anything they can see.',
      tips: hi ? ['Climb with full afterburner. Above 20 km the SAMs cannot reach you if you are fast enough.', 'Use time compression on the climb ( ] ).'] : ['J takes the photo / marks the point when overhead.', 'Countermeasures: L.'],
      setup(ctx) {
        ctx.title = this.name; ctx.mapRange = hi ? 120000 : 50000;
        ctx.state.k = 0;
        if (orbit) {
          ctx.state.box = new T.Vector3(SX(-30000), 9000, -30000);
          ctx.marker(ctx.state.box, 'COLLECTION BOX', 'wp');
          ctx.threat(SX(-55000), -45000, 18000, { marker: false }); ctx.threat(SX(-50000), -10000, 15000, { marker: false });
          ctx.state.inT = 0;
          ctx.o1 = ctx.obj('Hold in the collection box 4:00 (0:00)', 80);
        } else {
          const far = hi ? 3.2 : 1;
          ctx.state.pts = [new T.Vector3(-15000, 0, -25000), new T.Vector3(-30000, 0, -32000), new T.Vector3(-38000, 0, -18000), new T.Vector3(-25000, 0, -8000)].map(p => p.multiplyScalar(far).setX(SX(p.x)).setY(hi || 2000));
          ctx.state.marks = ctx.state.pts.map((p, i) => ctx.marker(p, 'PHOTO ' + (i + 1), 'wp'));
          ctx.state.done = [false, false, false, false];
          ctx.state.pts.forEach(p => ctx.threat(p.x + rnd(-6000, 6000), p.z + rnd(-6000, 6000), 14000));
          ctx.o1 = ctx.obj('Photograph 4 points (0/4)', 80);
        }
        ctx.o2 = ctx.obj('Return to base and land', 20);
        ctx.lowFloor = 0;
        if (hi) ctx.threats.forEach(t => { t.ceiling = 20000; });
      },
      update(ctx, dt) {
        const S = ctx.state, P = ctx.plane;
        // SAMs cannot reach very high, very fast aircraft
        const untouchable = P.pos.y > 20000 && P.mach > 2.4;
        if (!untouchable) ctx.updateThreats(dt); else ctx.samWarning = null;
        if (orbit && !ctx.o1.done) {
          const d = Math.hypot(P.pos.x - S.box.x, P.pos.z - S.box.z);
          if (d < 9000 && Math.abs(P.pos.y - S.box.y) < 1500) S.inT += dt;
          ctx.o1.text = 'Hold in the collection box 4:00 (' + Math.floor(S.inT / 60) + ':' + String(Math.floor(S.inT % 60)).padStart(2, '0') + ')';
          if (S.inT >= 240) { ctx.done(ctx.o1); ctx.canEndEarly = true; ctx.say('Collection complete. RTB.'); }
        }
        if (!orbit) S.pts.forEach((p, i) => {
          if (S.done[i]) return;
          const d = Math.hypot(P.pos.x - p.x, P.pos.z - p.z);
          if (d < 1500 && (!hi || P.pos.y > hi * 0.9)) { S.done[i] = true; S.k++; S.marks[i].hidden = true; ctx.objScore += 20; ctx.prec(100 - d / 20, 1); ctx.o1.text = 'Photograph 4 points (' + S.k + '/4)'; W.audio.blip(1200, 0.2, 0.15); ctx.f.hud.message('Imagery captured', W.HUDCOL.GREEN, 2); if (S.k >= 4) { ctx.o1.done = true; ctx.canEndEarly = true; ctx.say('All imagery captured. RTB.'); } }
        });
        if (ctx.o1.done && recovery(ctx, null, dt)) { ctx.done(ctx.o2); ctx.complete('Reconnaissance complete'); }
        if (ctx.time > 4000) ctx.fail('Mission time expired');
      },
      onTouchdown(ctx, td) { if (ctx.o1.done) { const g = ctx.gradeLanding(td); ctx.prec(g.v, 2); ctx.note('Landing: ' + g.text); } }
    });
  };

  // Tanker track
  GEN.tanker = function (ac, lvl) {
    return missionBase({
      kind: 'tanker', name: 'Air refuelling track',
      brief: 'Fly to the refuelling anchor and hold a steady racetrack at 22,000 ft while receivers refuel. Hold altitude within 500 ft and bank no more than 30°.',
      tips: ['The receivers need a steady platform. Gentle inputs score better.', 'Fly from ANCHOR A to ANCHOR B and back. Time compression is fine.'],
      setup(ctx) {
        ctx.title = 'Tanker track'; ctx.mapRange = 50000;
        const alt = ftm(22000);
        ctx.state.alt = alt; ctx.state.a = new T.Vector3(-10000, alt, -30000); ctx.state.b = new T.Vector3(-10000, alt, -60000);
        ctx.state.wpA = ctx.marker(ctx.state.a, 'ANCHOR A', 'wp'); ctx.state.wpB = ctx.marker(ctx.state.b, 'ANCHOR B', 'wp');
        ctx.state.leg = 0; ctx.state.onT = 0; ctx.state.served = 0; ctx.state.recv = null;
        ctx.o1 = ctx.obj('Reach the anchor', 10);
        ctx.o2 = ctx.obj('Refuel 4 receivers (0/4)', 70);
        ctx.o3 = ctx.obj('Return to base and land', 20);
      },
      update(ctx, dt) {
        const S = ctx.state, P = ctx.plane;
        if (!ctx.o1.done && P.pos.distanceTo(S.a) < 3000) { ctx.done(ctx.o1); ctx.say('On station. Receivers are on the way.'); }
        if (ctx.o1.done && !ctx.o2.done) {
          altHold(ctx, S.alt, ftm(500), dt, 0.2);
          if (Math.abs(P.rollDeg()) > 32) { S.bankT = (S.bankT || 0) + dt; if (S.bankT > 1) { S.bankT = 0; ctx.prec(40, 0.3); } }
          const tgt = S.leg ? S.b : S.a; if (P.pos.distanceTo(tgt) < 3000) S.leg = 1 - S.leg;
          if (!S.recv) {
            const r = S.recv = ctx.ai(pick(ctx.f.opts.branch.aircraft.map(id => W.AC[id]).filter(a => a.role === 'fighter' || a.role === 'strike' || a.role === 'bomber').map(a => a.id).concat(['F16'])), { pos: P.pos.clone().add(new T.Vector3(400, -200, 2500)), hdg: P.heading(), speed: P.V + 15, label: 'RECEIVER' });
            r.phase = 0; r.t = 0;
          }
          const r = S.recv; r.t += dt;
          const L = P.model.userData.length || 40;
          const contact = new T.Vector3(0, -L * 0.25 - 6, L * 0.5 + 30).applyQuaternion(P.quat).add(P.pos);
          if (r.phase === 0) { r.flyToward(contact, P.V + 8, dt, 6); if (r.pos.distanceTo(contact) < 30) { r.phase = 1; r.t = 0; ctx.say('Receiver in contact.'); } }
          else if (r.phase === 1) { r.pos.lerp(contact, Math.min(1, dt * 2)); r.hdg = P.heading(); r.pitch = P.pitchDeg(); r.bank = P.rollDeg(); r.attQ = (r.attQ || new T.Quaternion()).copy(P.quat); r.speed = P.V; if (Math.abs(P.rollDeg()) > 35 || Math.abs(P.vel.y) > 8) { r.phase = 0; ctx.say('Receiver disconnect! Steady, please.'); ctx.prec(30, 1); } if (r.t > 25) { r.phase = 2; S.served++; ctx.objScore += 70 / 4; ctx.o2.text = 'Refuel 4 receivers (' + S.served + '/4)'; ctx.prec(95, 1); } }
          else { r.flyToward(r.pos.clone().add(new T.Vector3(3000, 500, 0)), P.V + 40, dt, 6); if (r.pos.distanceTo(P.pos) > 4000) { r.alive = false; r.remove(ctx.world.scene); if (r.marker) r.marker.hidden = true; S.recv = null; } }
          if (S.served >= 4) { ctx.o2.done = true; ctx.canEndEarly = true; ctx.say('All receivers serviced. RTB.'); }
        }
        if (ctx.o2.done && recovery(ctx, null, dt)) { ctx.done(ctx.o3); ctx.complete('Track complete'); }
        if (ctx.time > 4000) ctx.fail('Mission time expired');
      },
      onTouchdown(ctx, td) { if (ctx.o2.done) { const g = ctx.gradeLanding(td); ctx.prec(g.v, 2); ctx.note('Landing: ' + g.text); } }
    });
  };

  // Airlift / airdrop
  GEN.airdrop = function (ac, lvl) {
    return missionBase({
      kind: 'airdrop', name: 'Tactical airdrop',
      brief: 'Drop cargo on the drop zone. Run in at 1,000 ft above the ground and below ' + Math.round(ac.vs * 1.6 * 1.94) + ' kt, and press J over the DZ. Then return and land.',
      tips: ['Slow down early with flaps. The load lands slightly beyond the release point.', 'J releases the load.'],
      setup(ctx) {
        ctx.title = 'Airdrop'; ctx.mapRange = 40000;
        const dz = ctx.state.dz = new T.Vector3(SX(-12000), 0, -22000); dz.y = W.terrainHeight(dz.x, dz.z);
        ctx.target('dz', dz.x, dz.z, { marker: false, hostile: false });
        ctx.state.mk = ctx.marker(dz, 'DZ', 'wp', W.HUDCOL.AMBER);
        ctx.state.drops = 0;
        ctx.o1 = ctx.obj('Drop the load on the DZ (2 passes)', 70);
        ctx.o2 = ctx.obj('Return to base and land', 30);
        ctx.lowFloor = ftm(500);
        ctx.onDrop = () => {
          const P = ctx.plane, S = ctx.state;
          if (S.drops >= 2) return;
          const agl = ctx.agl();
          const land = P.pos.clone().addScaledVector(P.vel, 6); land.y = W.terrainHeight(land.x, land.z);
          const err = Math.hypot(land.x - S.dz.x, land.z - S.dz.z);
          const spdOk = P.V < ac.vs * 1.6, altOk = agl > ftm(700) && agl < ftm(1400);
          S.drops++;
          const v = clamp(100 - err / 6, 0, 100) * (spdOk ? 1 : 0.7) * (altOk ? 1 : 0.7);
          ctx.prec(v, 2); ctx.objScore += 35 * v / 100;
          ctx.world.puff(P.pos.clone().add(new T.Vector3(0, -10, 0)), 0xd8c49a, 8, 6);
          ctx.note('Drop ' + S.drops + ': ' + Math.round(err) + ' m from the DZ' + (spdOk ? '' : ', too fast') + (altOk ? '' : ', wrong height'));
          ctx.f.hud.message('Load released: ' + Math.round(err) + ' m from the point of impact', W.HUDCOL.CYAN, 4);
          if (S.drops >= 2) { ctx.o1.done = true; ctx.unmark(S.mk); ctx.canEndEarly = true; ctx.say('Drops complete. RTB.'); }
        };
      },
      update(ctx, dt) { if (ctx.o1.done && recovery(ctx, null, dt)) { ctx.done(ctx.o2); ctx.complete('Airdrop complete'); } if (ctx.time > 3600) ctx.fail('Mission time expired'); },
      onTouchdown(ctx, td) { if (ctx.o1.done) { const g = ctx.gradeLanding(td); ctx.prec(g.v, 3); ctx.note('Landing: ' + g.text); } }
    });
  };

  // Orbit / AEW / EW / ISR
  GEN.orbit = function (ac, lvl) {
    const drone = ac.role === 'drone';
    return missionBase({
      kind: 'orbit', name: drone ? 'ISR overwatch and strike' : (ac.role === 'ew' ? 'Electronic attack support' : 'Airborne early warning orbit'),
      brief: drone ? 'Hold an orbit over the target area between 10,000 and 16,000 ft for 3 minutes, then strike the target when cleared.' : 'Hold the orbit station for 4 minutes, staying outside the SAM rings, then return.',
      tips: ['A gentle, constant-bank turn keeps you on station.', drone ? 'When cleared hot, designate with T and release with X.' : 'Time compression is fine on station.'],
      carrier: ac.carrier, start: ac.carrier ? 'carrier' : 'runway',
      setup(ctx) {
        ctx.title = this.name; ctx.mapRange = 40000;
        const base = ctx.carrier ? ctx.carrier.pos.clone() : new T.Vector3();
        const c = ctx.state.c = base.clone().add(new T.Vector3(SX(-18000), drone ? ftm(13000) : 8000, -25000));
        ctx.marker(c, 'STATION', 'wp');
        ctx.state.inT = 0;
        if (!drone) { ctx.threat(c.x - SX(26000), c.z - 15000, 16000, { marker: false }); }
        else { ctx.state.tgt = ctx.target('truck', c.x + 400, c.z + 300, { label: 'HVT', health: 30 }); ctx.state.tgt.hostile = false; ctx.f.ammo.bombs = Math.max(2, ac.bombs); ctx.f.weaponSel = 'bomb'; }
        ctx.o1 = ctx.obj('Hold station (0:00 / ' + (drone ? '3:00' : '4:00') + ')', drone ? 40 : 80);
        if (drone) ctx.o3 = ctx.obj('Strike the target when cleared', 40);
        ctx.o2 = ctx.obj(ac.carrier ? 'Recover aboard the ship' : 'Return to base and land', 20);
        ctx.lowFloor = 0;
      },
      update(ctx, dt) {
        ctx.updateThreats(dt);
        const S = ctx.state, P = ctx.plane, need = drone ? 180 : 240;
        const d = Math.hypot(P.pos.x - S.c.x, P.pos.z - S.c.z);
        if (!ctx.o1.done) {
          if (d < 8000 && Math.abs(P.pos.y - S.c.y) < 1500) { S.inT += dt; altHold(ctx, S.c.y, 400, dt, 0.1); }
          ctx.o1.text = 'Hold station (' + Math.floor(S.inT / 60) + ':' + String(Math.floor(S.inT % 60)).padStart(2, '0') + ' / ' + (drone ? '3:00' : '4:00') + ')';
          if (S.inT >= need) { ctx.done(ctx.o1); if (drone) { S.tgt.hostile = true; ctx.say('Cleared hot on the high-value target.'); } else { ctx.canEndEarly = true; ctx.say('Relieved on station. RTB.'); } }
        }
        const primDone = drone ? (ctx.o3 && ctx.o3.done) : ctx.o1.done;
        if (primDone && recovery(ctx, null, dt)) { ctx.done(ctx.o2); ctx.complete('Mission complete'); }
        if (ctx.time > 4000) ctx.fail('Mission time expired');
      },
      onKill(ctx, t) { if (ctx.o3 && t === ctx.state.tgt) { if (!ctx.o1.done) { ctx.note('Struck before clearance: rules of engagement violation'); ctx.prec(0, 3); } ctx.done(ctx.o3); ctx.canEndEarly = true; ctx.say('Target destroyed. RTB.'); } },
      onTouchdown(ctx, td) { const g = ctx.gradeLanding(td); ctx.prec(g.v, 2); ctx.note('Landing: ' + g.text); }
    });
  };

  // Maritime patrol / anti-submarine
  GEN.asw = function (ac, lvl) {
    return missionBase({
      kind: 'asw', name: 'Anti-submarine patrol',
      brief: 'Three surface contacts have been reported at sea. Fly over each below 1,000 ft and press J to drop a sonobuoy and classify it. One of them is a submarine at periscope depth: attack it with a torpedo (X) when found.',
      tips: ['Classify from below 1,000 ft, within 800 m of the contact.', 'The torpedo must be released within 1 km of the submarine.'],
      setup(ctx) {
        ctx.title = 'ASW patrol'; ctx.mapRange = 50000; ctx.lowFloor = 0;
        const S = ctx.state; S.contacts = [];
        const subIdx = Math.floor(Math.random() * 3);
        for (let i = 0; i < 3; i++) {
          const x = SX(30000 + rnd(5000, 25000)), z = -20000 + i * 18000 + rnd(-4000, 4000);
          const t = ctx.target(i === subIdx ? 'sub' : 'ship', x, z, { marker: false, hostile: false, label: 'CONTACT' });
          t.isSub = i === subIdx; t.classified = false;
          t.mk = ctx.marker(t.pos, 'CONTACT ' + String.fromCharCode(65 + i), 'wp', W.HUDCOL.AMBER);
          S.contacts.push(t);
        }
        ctx.f.ammo.bombs = Math.max(2, ac.bombs); ctx.f.weaponSel = 'bomb';
        ctx.o1 = ctx.obj('Classify 3 contacts (0/3)', 45);
        ctx.o2 = ctx.obj('Attack the submarine', 35);
        ctx.o3 = ctx.obj('Return to base and land', 20);
        ctx.onDrop = () => {
          const P = ctx.plane;
          ctx.world.puff(P.pos.clone().add(new T.Vector3(0, -5, 0)), 0xffffff, 2, 3);
          S.contacts.forEach(t => {
            if (t.classified) return;
            const d = Math.hypot(P.pos.x - t.pos.x, P.pos.z - t.pos.z);
            if (d < 800 && P.pos.y < ftm(1000)) {
              t.classified = true; ctx.objScore += 15; ctx.prec(100 - d / 10, 1);
              const k = S.contacts.filter(c => c.classified).length;
              ctx.o1.text = 'Classify 3 contacts (' + k + '/3)';
              if (t.isSub) { t.hostile = true; t.marker = t.mk; t.mk.label = 'SUBMARINE'; t.mk.color = W.HUDCOL.RED; t.mk.kind = 'target'; ctx.say('Sonobuoy contact! Submarine confirmed. Cleared to attack.'); }
              else { t.mk.hidden = true; ctx.say('Contact classified: merchant vessel.'); }
              if (k >= 3) ctx.o1.done = true;
            }
          });
        };
      },
      update(ctx, dt) { if (ctx.o2.done && recovery(ctx, null, dt)) { ctx.done(ctx.o3); ctx.complete('Patrol complete'); } if (ctx.time > 4500) ctx.fail('Mission time expired'); },
      onBomb(ctx, guided, tgt) {
        const sub = ctx.state.contacts.find(c => c.isSub && c.classified);
        if (!sub) { ctx.note('Weapon released without a confirmed submarine'); ctx.prec(30, 1); return; }
        const P = ctx.plane, d = Math.hypot(P.pos.x - sub.pos.x, P.pos.z - sub.pos.z);
        if (d < 1000) { ctx.done(ctx.o2); sub.alive = false; ctx.world.explosion(sub.pos.clone(), 1.5); ctx.prec(100 - d / 12, 2); ctx.canEndEarly = true; ctx.say('Torpedo hit. Submarine neutralised. RTB.'); if (sub.mk) sub.mk.hidden = true; }
        else ctx.f.hud.message('Torpedo released too far away (' + Math.round(d) + ' m)', W.HUDCOL.AMBER, 3);
      },
      onTouchdown(ctx, td) { if (ctx.o2.done) { const g = ctx.gradeLanding(td); ctx.prec(g.v, 2); ctx.note('Landing: ' + g.text); } }
    });
  };

  // Logistics run
  GEN.logistics = function (ac, lvl) {
    return missionBase({
      kind: 'logistics', name: 'Logistics flight',
      brief: 'Fly cargo and passengers around the two-point route and land back at base. Passengers notice every bump: fly smoothly and land gently.',
      tips: ['Smooth control inputs and a gentle touchdown score best.', 'Time compression is available on the long legs.'],
      setup(ctx) {
        ctx.title = 'Logistics'; ctx.mapRange = 60000;
        const a = ftm(18000);
        ctx.state.wp = wpSeq(ctx, [new T.Vector3(SX(-25000), a, -40000), new T.Vector3(SX(-45000), a, 0)], { radius: 2500, prefix: 'POINT ' });
        ctx.o1 = ctx.obj('Fly the route', 40); ctx.o2 = ctx.obj('Land smoothly at base', 60);
      },
      update(ctx, dt) {
        const S = ctx.state;
        if (!ctx.o1.done && wpUpdate(ctx, S.wp)) { ctx.done(ctx.o1); ctx.say('Route complete. Return to base.'); }
        if (ctx.o1.done && ctx.landingPhase()) { ctx.done(ctx.o2); ctx.complete('Cargo delivered'); }
        if (ctx.time > 4500) ctx.fail('Mission time expired');
      },
      onTouchdown(ctx, td) { if (ctx.o1.done) { const g = ctx.gradeLanding(td); ctx.prec(g.v, 3); ctx.prec(clamp(100 - td.sink * 25, 0, 100), 2); ctx.note('Landing: ' + g.text); } }
    });
  };

  // Instructor sortie: chase a student through a ring course
  GEN.instructor = function (ac, lvl) {
    return missionBase({
      kind: 'instructor', name: 'Instructor sortie: student chase',
      brief: 'You are now the instructor. Fly chase on your student (300 m behind, slightly high) while the student flies a training route, then land.',
      tips: ['Stay close enough to see the student, never closer than 100 m.'],
      setup(ctx) {
        ctx.title = 'Student chase';
        const P = ctx.plane;
        ctx.state.st = ctx.ai(ac.id, { pos: new T.Vector3(0, 1500, -6000), hdg: 0, speed: trainerSpeed(ac), label: 'STUDENT', turn: 6 });
        ctx.state.inT = 0; ctx.state.tot = 0; ctx.state.legT = 0; ctx.state.h = 0;
        ctx.o1 = ctx.obj('Chase the student for 4:00 (0:00)', 70); ctx.o2 = ctx.obj('Land at base', 30);
      },
      update(ctx, dt) {
        const S = ctx.state, P = ctx.plane, st = S.st;
        if (!ctx.o1.done) {
          S.legT += dt; if (S.legT > 30) { S.legT = 0; S.h = (S.h + rnd(-70, 90) + 360) % 360; }
          st.flyToward(st.pos.clone().add(new T.Vector3(Math.sin(S.h * D2R) * 4000, rnd(-50, 50), -Math.cos(S.h * D2R) * 4000)).setY(clamp(st.pos.y, 1200, 1800)), trainerSpeed(ac), dt, 6);
          if (Math.random() < dt * 0.05) { S.h = (S.h + 120) % 360; ctx.say('Student: unusual attitude! Watch him.'); }
          const d = P.pos.distanceTo(st.pos); S.tot += dt;
          if (d > 120 && d < 700) S.inT += dt;
          if (d < 60) P.crash('Mid-air collision with the student');
          ctx.o1.text = 'Chase the student for 4:00 (' + Math.floor(S.inT / 60) + ':' + String(Math.floor(S.inT % 60)).padStart(2, '0') + ')';
          if (S.inT >= 240) { ctx.done(ctx.o1); ctx.prec(100 * S.inT / S.tot, 3); ctx.say('Student: knock it off, returning to base.'); }
        }
        if (ctx.o1.done && ctx.landingPhase()) { ctx.done(ctx.o2); ctx.complete('Instructional sortie complete'); }
        if (ctx.time > 2400) ctx.fail('Mission time expired');
      },
      onTouchdown(ctx, td) { if (ctx.o1.done) { const g = ctx.gradeLanding(td); ctx.prec(g.v, 2); ctx.note('Landing: ' + g.text); } }
    });
  };

  // Escort / intercept for EW or interceptors handled by cap; choose generator by role
  W.missionsForAircraft = function (ac) {
    const r = ac.role;
    if (r === 'fighter') return ac.bombs ? ['cap', 'strike', 'cap'] : ['cap'];
    if (r === 'interceptor') return ['cap', 'recon'];
    if (r === 'strike' || r === 'attack') return ['strike', 'strike', 'cap'];
    if (r === 'bomber') return ['strike', 'strikeNight'];
    if (r === 'stealth') return ['strikeNight', 'strike'];
    if (r === 'recon') return ['recon', 'logistics'];
    if (r === 'tanker') return ['tanker', 'logistics'];
    if (r === 'transport') return ['airdrop', 'logistics'];
    if (r === 'awacs' || r === 'ew') return ac.id === 'EA18G' ? ['cap', 'orbit'] : ['orbit'];
    if (r === 'maritime') return ['asw'];
    if (r === 'drone') return ['orbit'];
    if (r === 'trainer') return ['instructor', 'logistics'];
    return ['logistics'];
  };
  W.makeMission = function (kind, ac, lvl) {
    if (kind === 'strikeNight') return GEN.strike(ac, lvl, { night: true });
    const m = GEN[kind](ac, lvl);
    if (m.start === 'carrier') m.start = null; // resolved at spawn
    return m;
  };
  W.resolveStart = function (mission, ac, branch) {
    if (mission.carrier && branch.carrier && ac.carrier) { mission.carrier = true; return branch.carrier.type === 'catobar' ? 'cat' : 'deckRun'; }
    mission.carrier = false;
    return mission.start || 'runway';
  };

  // Free roam: no objectives, no grading that counts, unlimited fuel
  W.freeRoamMission = function (start, ac, branch) {
    const e = R().elev;
    let st = 'runway', so = {};
    if (start.indexOf('field') === 0) { const A = (W.AIRFIELDS || [])[+start.slice(5)]; if (A) so = { x: A.x, z: A.south - 80, elev: A.elev }; }
    else if (start === 'air') { st = 'air'; so = { x: 0, z: R().south + 6000, alt: e + 1500, hdg: 0 }; }
    else if (start === 'high') { st = 'air'; so = { x: 0, z: 8000, alt: 9000, hdg: 0, speed: Math.min(ac.vmax * 0.7, 230) }; }
    else if (start === 'low') {
      // over the roughest ground near the field
      let best = { x: -12000, z: -10000, h: -1 };
      for (let i = 0; i < 64; i++) { const x = -30000 + (i % 8) * 6000, z = -30000 + Math.floor(i / 8) * 6000, h = W.terrainHeight(x, z); if (h > best.h) best = { x, z, h }; }
      st = 'air'; so = { x: best.x, z: best.z + 5000, alt: Math.max(best.h, W.terrainHeight(best.x, best.z + 5000)) + 350, hdg: 0 };
    }
    const m = missionBase({
      id: 'FREE', name: 'Free roam', brief: 'Fly anywhere.', tips: [], start: st, startOpts: so, fuelScale: 0.001,
      carrier: start === 'carrier',
      setup(ctx) {
        ctx.title = 'Free roam'; ctx.canEndEarly = true; ctx.earlyPenalty = 0; ctx.lowFloor = undefined; ctx.mapRange = 60000;
        ctx.hint = 'Free roam · K or the pause menu ends the flight';
        ctx.obj('Free flight', 0);
      },
      update() {},
      onTouchdown(ctx, td) { const g = ctx.gradeLanding(td); ctx.f.hud.message('Touchdown: ' + g.text, W.HUDCOL.CYAN, 3); }
    });
    if (start === 'carrier') m.start = W.resolveStart(m, ac, branch);
    return m;
  };
})();

// Input: keyboard, mouse, standard gamepads and HOTAS / flight sticks.
'use strict';
(function () {
  const W = window.WOS;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

  const DEFAULT_SETTINGS = {
    invertPitch: false, mouseSteer: false, mouseSens: 1.0, kbSens: 1.0, deadzone: 0.08,
    joy: { roll: 0, pitch: 1, throttle: 2, yaw: 5, invRoll: false, invPitch: false, invThrottle: true, invYaw: false, fire: 0, weapon: 1, gear: 2, flaps: 3, brake: 4, hook: 5 },
    pad: { fire: 0, weapon: 1, flaps: 2, gear: 3, brake: 4, hook: 5, camera: 8, pause: 9, weaponCycle: 10, wingCycle: 11, launch: 12, nozzle: 13, target: 14, drop: 15, lights: -1, psm: -1, nvg: -1, tgp: -1, startup: -1, antiIce: -1 },
    rumble: true, invertPadPitch: false, padLook: 'auto', lookReturn: true,
    mouseCapture: true, volume: 1.0, voice: true, warnVoice: true, chatter: true, flightModel: 'arcade', gloc: true, quality: 'medium', godRays: 'low', resolution: 'auto', showFps: false, timeOfDay: 'auto', weather: 'auto', units: 'imperial', hudStyle: 'clean', season: 'calendar', markings: 'auto', cockpitView: true, guide: 'early', atc: true, atcTraffic: true, difficulty: 'standard', fov: 65, coldStart: false, turbulence: true, approachControl: 'weather', aiPhysics: true
  };
  W.DEFAULT_SETTINGS = DEFAULT_SETTINGS;

  class Input {
    constructor() {
      this.keys = new Set(); this.pressed = new Set();
      this.mouse = { x: 0, y: 0, left: false, right: false, inside: false };
      this.state = { pitch: 0, roll: 0, yaw: 0, throttle: null, throttleDelta: 0, fire: false, weapon: false };
      this.kb = { pitch: 0, roll: 0, yaw: 0 };
      this.padPrev = {}; this.device = 'keyboard';
      this.settings = JSON.parse(JSON.stringify(DEFAULT_SETTINGS));
      window.addEventListener('keydown', e => {
        if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'SELECT' || e.target.tagName === 'TEXTAREA')) return;
        if (!this.keys.has(e.code)) this.pressed.add(e.code);
        this.keys.add(e.code); this.device = 'keyboard';
        if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Tab', 'F1', 'F2', 'F3', 'F4'].includes(e.code) && this.active) e.preventDefault();
      });
      window.addEventListener('keyup', e => this.keys.delete(e.code));
      window.addEventListener('blur', () => this.keys.clear());
      this.mouse.dx = 0; this.mouse.dy = 0;
      window.addEventListener('mousemove', e => {
        this.mouse.x = (e.clientX / window.innerWidth) * 2 - 1; this.mouse.y = (e.clientY / window.innerHeight) * 2 - 1;
        if (this.locked) { this.mouse.lx = (this.mouse.lx || 0) + (e.movementX || 0); this.mouse.ly = (this.mouse.ly || 0) + (e.movementY || 0); this.mouse.lastMove = performance.now(); return; }
        if (this.mouse.right) { this.mouse.dx += e.movementX || 0; this.mouse.dy += e.movementY || 0; this.mouse.rMoved += Math.abs(e.movementX || 0) + Math.abs(e.movementY || 0); }
      });
      window.addEventListener('mousedown', e => { if (!this.active) return; if (this.wantLock && !this.locked && e.button === 0 && !(W.app && W.app.flight && W.app.flight.paused)) { this.capture(); return; } if (e.button === 0) { this.mouse.left = true; this.pressed.add('Mouse0'); } if (e.button === 2) { this.mouse.right = true; this.mouse.rDown = performance.now(); this.mouse.rMoved = 0; this.mouse.dx = 0; this.mouse.dy = 0; } });
      window.addEventListener('mouseup', e => {
        if (e.button === 0) this.mouse.left = false;
        // a quick right click (no drag) still changes weapon; holding and dragging looks around
        if (e.button === 2) { this.mouse.right = false; if (this.active && performance.now() - (this.mouse.rDown || 0) < 260 && (this.mouse.rMoved || 0) < 10) this.pressed.add('Mouse2'); }
      });
      window.addEventListener('contextmenu', e => { if (this.active) e.preventDefault(); });
      document.addEventListener('pointerlockchange', () => {
        const was = this.locked; this.locked = !!document.pointerLockElement;
        this.mouse.lx = 0; this.mouse.ly = 0;
        // Esc releases the pointer in the browser: treat losing it during flight as a pause
        if (was && !this.locked && !this.releasing && this.onLockLost) setTimeout(() => this.onLockLost(), 60);
        this.releasing = false;
      });
      window.addEventListener('wheel', e => { if (this.active) this.wheel = (this.wheel || 0) - Math.sign(e.deltaY); });
      window.addEventListener('gamepadconnected', e => { W.toast && W.toast((e.gamepad.mapping === 'standard' ? 'Gamepad' : 'Flight stick') + ' connected: ' + e.gamepad.id.slice(0, 40)); });
    }
    // Captured mouse (pointer lock): the cursor disappears and mouse movement swings the camera
    // around the aircraft, like an orbiting third-person camera; it drifts back behind the
    // aircraft a moment after the mouse stops moving
    capture(el) {
      this.wantLock = true; this.lockEl = el || this.lockEl || document.body;
      try { const r = this.lockEl.requestPointerLock && this.lockEl.requestPointerLock({ unadjustedMovement: true }); if (r && r.catch) r.catch(() => { try { this.lockEl.requestPointerLock(); } catch (e) { /* needs a click */ } }); } catch (e) { /* needs a click */ }
    }
    release() { this.wantLock = false; if (document.pointerLockElement) { this.releasing = true; document.exitPointerLock(); } }
    down(code) { return this.keys.has(code); }
    hit(code) { return this.pressed.has(code); }
    // edge-triggered action names, combining keyboard and pad buttons
    action(name) { return this.actions && this.actions.has(name); }
    pads() { const list = navigator.getGamepads ? Array.from(navigator.getGamepads()).filter(Boolean) : []; return list; }
    dz(v) { const d = this.settings.deadzone; return Math.abs(v) < d ? 0 : Math.sign(v) * (Math.abs(v) - d) / (1 - d); }
    poll(dt) {
      const s = this.settings, st = this.state, k = this.keys;
      const actions = new Set();
      const mapKey = { KeyG: 'gear', KeyF: 'flaps', KeyH: 'hook', KeyB: 'brake', KeyV: 'camera', KeyT: 'target', KeyN: 'nozzle', Escape: 'pause', KeyP: 'pause', Enter: 'launch', NumpadEnter: 'launch', KeyC: 'launch', BracketRight: 'timeUp', BracketLeft: 'timeDown', KeyX: 'weapon', KeyR: 'weaponCycle', KeyJ: 'drop', KeyM: 'map', KeyL: 'sweep', Backspace: 'lights', KeyK: 'endMission', Comma: 'clockBack', Period: 'clockFwd', KeyU: 'weatherCycle', F1: 'wingAttack', F2: 'wingEngage', F3: 'wingForm', F4: 'wingCover', Tab: 'comms', KeyO: 'chaff', KeyI: 'radar', KeyY: 'fireHandle', Backslash: 'psm', IntlBackslash: 'psm', Home: 'startup', Quote: 'antiIce', Semicolon: 'nvg', Slash: 'tgp' };
      this.pressed.forEach(c => { if (mapKey[c]) actions.add(mapKey[c]); });
      if (this.pressed.has('Mouse2')) actions.add('weapon');
      // keyboard axes with smoothing
      const sens = s.kbSens;
      const tp = (k.has('KeyS') || k.has('ArrowDown') ? 1 : 0) - (k.has('KeyW') || k.has('ArrowUp') ? 1 : 0);
      const tr = (k.has('KeyD') || k.has('ArrowRight') ? 1 : 0) - (k.has('KeyA') || k.has('ArrowLeft') ? 1 : 0);
      const ty = (k.has('KeyE') || k.has('Period') ? 1 : 0) - (k.has('KeyQ') || k.has('Comma') ? 1 : 0);
      const rate = 3.5 * dt;
      this.kb.pitch += clamp(tp * sens - this.kb.pitch, -rate, rate);
      this.kb.roll += clamp(tr * sens - this.kb.roll, -rate * 1.4, rate * 1.4);
      this.kb.yaw += clamp(ty - this.kb.yaw, -rate, rate);
      let pitch = this.kb.pitch, roll = this.kb.roll, yaw = this.kb.yaw;
      let thrDelta = 0, thrAbs = null;
      if (k.has('ShiftLeft') || k.has('ShiftRight') || k.has('Equal') || k.has('NumpadAdd')) thrDelta += 0.5;
      if (k.has('ControlLeft') || k.has('ControlRight') || k.has('Minus') || k.has('NumpadSubtract')) thrDelta -= 0.5;
      for (let i = 0; i <= 9; i++) if (this.pressed.has('Digit' + i)) actions.add('d' + (i || 10));
      if (!this.digitsCaptured) {
        for (let i = 1; i <= 9; i++) if (this.pressed.has('Digit' + i)) thrAbs = i / 10;
        if (this.pressed.has('Digit0')) thrAbs = 1;
      }
      if (this.pressed.has('Backquote')) thrAbs = 0;
      if (this.wheel) { thrDelta += this.wheel * 3; this.wheel = 0; }
      let fire = k.has('Space') || this.mouse.left;
      // mouse virtual stick
      if (s.mouseSteer && this.active) {
        const mx = clamp(this.mouse.x * 1.6 * s.mouseSens, -1, 1), my = clamp(this.mouse.y * 1.6 * s.mouseSens, -1, 1);
        if (Math.abs(mx) > 0.04) roll = clamp(roll + mx, -1, 1);
        if (Math.abs(my) > 0.04) pitch = clamp(pitch + my, -1, 1);
      }
      // gamepads and sticks
      let padLook = null;
      for (const p of this.pads()) {
        const prev = this.padPrev[p.index] || [];
        const btn = i => p.buttons[i] && p.buttons[i].pressed;
        const edge = i => btn(i) && !prev[i];
        let used = false;
        if (p.mapping === 'standard') {
          const lx = this.dz(p.axes[0] || 0), ly = this.dz(p.axes[1] || 0), rx = this.dz(p.axes[2] || 0), ry = this.dz(p.axes[3] || 0);
          if (lx || ly || rx || ry) used = true;
          const pl = s.padLook || 'auto', stickLook = pl === 'look' || (pl === 'auto' && this.cockpit);
          roll = clamp(roll + lx, -1, 1); pitch = clamp(pitch + ly, -1, 1);
          if (stickLook) { if (Math.abs(rx) > 0.05 || Math.abs(ry) > 0.05) { padLook = { yaw: -rx * 2.6, pitch: -ry * 1.2 }; } }
          else yaw = clamp(yaw + rx, -1, 1);
          const rt = p.buttons[7] ? p.buttons[7].value : 0, lt = p.buttons[6] ? p.buttons[6].value : 0;
          if (rt > 0.05 || lt > 0.05) { thrDelta += (rt - lt) * 0.6; used = true; }
          const PB = Object.assign({}, DEFAULT_SETTINGS.pad, s.pad || {});
          if (PB.fire >= 0 && btn(PB.fire)) { fire = true; used = true; }
          Object.keys(PB).forEach(a => { if (a !== 'fire' && PB[a] >= 0 && edge(PB[a])) { actions.add(a); used = true; } });
          if (s.invertPadPitch) pitch = clamp(pitch - 2 * ly, -1, 1);
        } else {
          const J = s.joy;
          const ax = i => (i >= 0 && p.axes[i] !== undefined) ? p.axes[i] : 0;
          const r = this.dz(ax(J.roll)) * (J.invRoll ? -1 : 1), pi = this.dz(ax(J.pitch)) * (J.invPitch ? -1 : 1), y = this.dz(ax(J.yaw)) * (J.invYaw ? -1 : 1);
          if (r || pi || y) used = true;
          roll = clamp(roll + r, -1, 1); pitch = clamp(pitch + pi, -1, 1); yaw = clamp(yaw + y, -1, 1);
          if (J.throttle >= 0 && p.axes[J.throttle] !== undefined) {
            const raw = p.axes[J.throttle] * (J.invThrottle ? -1 : 1);
            const t = (raw + 1) / 2;
            if (this.lastJoyThr === undefined || Math.abs(t - this.lastJoyThr) > 0.01) { thrAbs = clamp(t, 0, 1); this.lastJoyThr = t; }
          }
          if (btn(J.fire)) { fire = true; used = true; }
          if (edge(J.weapon)) actions.add('weapon');
          if (edge(J.gear)) actions.add('gear');
          if (edge(J.flaps)) actions.add('flaps');
          if (edge(J.brake)) actions.add('brake');
          if (edge(J.hook)) actions.add('hook');
          if (edge(6)) actions.add('target');
          if (edge(7)) actions.add('launch');
          if (edge(8)) actions.add('nozzle');
          if (edge(9)) actions.add('pause');
          if (edge(10)) actions.add('camera');
          if (edge(11)) actions.add('drop');
        }
        if (used) this.device = p.mapping === 'standard' ? 'gamepad' : 'joystick';
        this.padPrev[p.index] = p.buttons.map(b => b.pressed);
      }
      if (s.invertPitch) pitch = -pitch;
      // pitch convention: positive = nose up (stick back)
      st.pitch = clamp(pitch, -1, 1); st.roll = clamp(roll, -1, 1); st.yaw = clamp(yaw, -1, 1);
      st.throttleDelta = thrDelta; st.throttle = thrAbs; st.fire = fire;
      this.updateLook(dt, padLook);
      this.actions = actions;
      this.pressed.clear();
      return st;
    }
    // Free look: right mouse drag, gamepad right stick (cockpit view by default), glance keys.
    // Yaw positive = left, pitch positive = up, in radians, relative to the aircraft.
    updateLook(dt, padLook) {
      const L = this.look = this.look || { yaw: 0, pitch: 0 }, k = this.keys, s = this.settings;
      const lim = v => ({ yaw: clamp(v.yaw, -2.7, 2.7), pitch: clamp(v.pitch, -0.6, 1.35) });
      if (this.locked && this.active) {
        const sens = 0.0032 * (s.mouseSens || 1);
        const t = lim({ yaw: L.yaw - (this.mouse.lx || 0) * sens, pitch: L.pitch - (this.mouse.ly || 0) * sens * (s.invertLook ? -1 : 1) });
        const moved = (this.mouse.lx || 0) || (this.mouse.ly || 0);
        this.mouse.lx = 0; this.mouse.ly = 0;
        const idle = performance.now() - (this.mouse.lastMove || 0);
        if (moved || idle < 1600 || s.lookReturn === false || k.has('KeyZ') || k.has('KeyC') || padLook) {
          if (!moved && (k.has('KeyZ') || k.has('KeyC') || padLook)) { /* glance keys / pad below */ }
          else { L.yaw = t.yaw; L.pitch = t.pitch; L.held = true; return L; }
        } else {
          // re-centre smoothly behind the aircraft after the mouse rests
          const a = 1 - Math.exp(-dt * 2.2); L.yaw += -L.yaw * a; L.pitch += -L.pitch * a; L.held = false;
          if (Math.abs(L.yaw) < 1e-3) L.yaw = 0; if (Math.abs(L.pitch) < 1e-3) L.pitch = 0;
          return L;
        }
      }
      if (this.mouse.right && this.active) {
        const sens = 0.0042 * (s.mouseSens || 1);
        const t = lim({ yaw: L.yaw - this.mouse.dx * sens, pitch: L.pitch - this.mouse.dy * sens });
        L.yaw = t.yaw; L.pitch = t.pitch; this.mouse.dx = 0; this.mouse.dy = 0; L.held = true; return L;
      }
      let tgt = null;
      const gl = k.has('KeyZ') || k.has('Numpad4'), gr = k.has('KeyC') || k.has('Numpad6'), gu = k.has('Numpad8'), gb = k.has('Numpad2');
      if (gl && gr || gb) tgt = { yaw: 2.6, pitch: 0.25 };
      else if (gl) tgt = { yaw: 1.45, pitch: -0.05 };
      else if (gr) tgt = { yaw: -1.45, pitch: -0.05 };
      else if (gu) tgt = { yaw: 0, pitch: 0.9 };
      else if (padLook) tgt = lim(padLook);
      else if (L.held && s.lookReturn === false && !k.has('Numpad5')) tgt = { yaw: L.yaw, pitch: L.pitch };
      else tgt = { yaw: 0, pitch: 0 };
      if (k.has('Numpad5')) L.held = false;
      if (!this.mouse.right && s.lookReturn !== false) L.held = false;
      const a = 1 - Math.exp(-dt * 9);
      L.yaw += (tgt.yaw - L.yaw) * a; L.pitch += (tgt.pitch - L.pitch) * a;
      if (Math.abs(L.yaw) < 1e-4) L.yaw = 0; if (Math.abs(L.pitch) < 1e-4) L.pitch = 0;
      return L;
    }
    // Controller vibration (standard gamepads that support it)
    rumble(strength, ms) {
      if (!this.settings.rumble) return;
      for (const p of this.pads()) {
        const a = p.vibrationActuator;
        if (a && a.playEffect) { try { a.playEffect('dual-rumble', { startDelay: 0, duration: ms || 120, strongMagnitude: Math.min(1, strength), weakMagnitude: Math.min(1, strength * 0.7) }); } catch (e) { /* not supported */ } }
      }
    }
    // Wait for the next pressed pad button (for remapping). Resolves with its index or -1 after a timeout.
    // Wait for a new button press on any controller (flight sticks first when stickFirst).
    // Resolves with the button index, or -1 on timeout / Esc.
    listenButton(ms, stickFirst) {
      return new Promise(res => {
        const start = performance.now(), base = {};
        this.pads().forEach(p => { base[p.index] = p.buttons.map(b => b.pressed); });
        let esc = false; const onKey = e => { if (e.key === 'Escape') { esc = true; e.stopPropagation(); e.preventDefault(); } }; window.addEventListener('keydown', onKey, true);
        const done = v => { window.removeEventListener('keydown', onKey, true); res(v); };
        const tick = () => {
          if (esc) return done(-1);
          const ps = this.pads().slice().sort((a, b) => stickFirst ? (a.mapping === 'standard') - (b.mapping === 'standard') : 0);
          for (const p of ps) { const b0 = base[p.index] || (base[p.index] = p.buttons.map(b => b.pressed)); for (let k = 0; k < p.buttons.length; k++) if (p.buttons[k].pressed && !b0[k]) return done(k); }
          if (performance.now() - start > (ms || 6000)) return done(-1);
          setTimeout(tick, 16);
        };
        tick();
      });
    }
    // Wait for an axis to be moved well away from where it rested. Resolves with
    // { axis, dir } (dir = sign of the movement) or null on timeout / Esc.
    listenAxis(ms) {
      return new Promise(res => {
        const start = performance.now(), base = {};
        this.pads().forEach(p => { base[p.index] = p.axes.slice(); });
        let esc = false; const onKey = e => { if (e.key === 'Escape') { esc = true; e.stopPropagation(); e.preventDefault(); } }; window.addEventListener('keydown', onKey, true);
        const done = v => { window.removeEventListener('keydown', onKey, true); res(v); };
        const tick = () => {
          if (esc) return done(null);
          let best = null;
          for (const p of this.pads()) {
            const b0 = base[p.index] || (base[p.index] = p.axes.slice());
            for (let i = 0; i < p.axes.length; i++) {
              const d = p.axes[i] - b0[i];
              // a standard gamepad's sticks count too, but a flight stick wins a tie
              const score = Math.abs(d) + (p.mapping === 'standard' ? 0 : 0.01);
              if (Math.abs(d) > 0.5 && (!best || score > best.score)) best = { axis: i, dir: Math.sign(d), score };
            }
          }
          if (best) return done({ axis: best.axis, dir: best.dir });
          if (performance.now() - start > (ms || 8000)) return done(null);
          setTimeout(tick, 16);
        };
        tick();
      });
    }
    // Live readout for the joystick mapping screen
    rawPad() {
      const p = this.pads()[0];
      if (!p) return null;
      return { id: p.id, mapping: p.mapping, axes: p.axes.map(a => a.toFixed(2)), buttons: p.buttons.map(b => b.pressed ? 1 : 0) };
    }
  }
  W.Input = Input;
  // Name of the control for an action, matching the device the player is using
  W.keyName = function (action) {
    const pad = W.app && W.app.input && W.app.input.device === 'gamepad';
    const K = { launch: 'C', target: 'T', end: 'K', flares: 'N', chaff: 'O', radar: 'I', fireHandle: 'Y', comms: 'Tab', gear: 'G', hook: 'H', nozzle: 'N', drop: 'J', weapon: 'X', startup: 'Home', antiIce: "'", nvg: ';', tgp: '/', psm: '\\', sweep: 'L' };
    const P = { launch: 'D-pad up', target: 'D-pad left', end: 'Menu, End sortie', flares: 'D-pad down', chaff: 'D-pad down', radar: 'comms menu (R-stick click)', fireHandle: 'comms menu (R-stick click)', comms: 'R-stick click', gear: 'Y', hook: 'RB', nozzle: 'D-pad down', drop: 'D-pad right', weapon: 'B' };
    return (pad ? P : K)[action] || K[action] || action;
  };
})();

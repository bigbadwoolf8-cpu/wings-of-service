// After an ejection the pilot survived: a rescue helicopter flies in, hovers, winches the pilot up and
// heads home (a 3D cutscene), then a debrief in the squadron briefing room: the flight surgeon, the
// pilot's account and the instructor's or commanding officer's verdict, with the sortie track on the
// screen. Enter or Space moves on, Esc skips the rest.
'use strict';
(function () {
  const W = window.WOS;
  const T = THREE;
  const clamp01 = t => t < 0 ? 0 : t > 1 ? 1 : t;
  const ease = t => { t = clamp01(t); return t * t * (3 - 2 * t); };
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  const natCode = f => { const n = f.opts && f.opts.nation; return Object.keys(W.NATIONS).find(k => W.NATIONS[k] === n) || 'US'; };
  // the people in the room, by service (fictional)
  const STAFF = {
    US: { cfi: 'Lt Col R. Hale', co: 'Col D. Whitcombe', doc: 'Maj L. Ortega', sar: 'Rescue 1-1' },
    IN: { cfi: 'Wg Cdr A. Rao', co: 'Gp Capt V. Menon', doc: 'Sqn Ldr P. Iyer', sar: 'Rescue 1-1' },
    UK: { cfi: 'Wg Cdr J. Ashdown', co: 'Gp Capt H. Carrow', doc: 'Flt Lt S. Pryce', sar: 'Rescue 1-1' },
    RU: { cfi: 'Col I. Vetrov', co: 'Col A. Sorokin', doc: 'Maj N. Belova', sar: 'Rescue 1-1' }
  };

  function mat(c, o) { return new T.MeshStandardMaterial(Object.assign({ color: c, roughness: 0.8, metalness: 0.05 }, o || {})); }
  // the pilot standing (or sitting in a life raft) and waving
  function survivor(sea) {
    const g = new T.Group(), olive = mat(0x7d845c), white = mat(0xe8e8e2, { roughness: 0.4 }), black = mat(0x1a1b1d), vest = mat(0x3d4a3a);
    const body = new T.Group(); g.add(body);
    if (sea) {
      const raft = new T.Mesh(new T.CylinderGeometry(1.0, 1.1, 0.32, 20), mat(0xf2a014, { roughness: 0.6 })); raft.position.y = 0.05; g.add(raft);
      body.position.y = -0.55;
    }
    [-1, 1].forEach(s => { const leg = new T.Mesh(new T.BoxGeometry(0.16, 0.86, 0.18), olive); leg.position.set(s * 0.11, 0.43, 0); body.add(leg); });
    const torso = new T.Mesh(new T.BoxGeometry(0.46, 0.62, 0.28), olive); torso.position.y = 1.17; body.add(torso);
    const vst = new T.Mesh(new T.BoxGeometry(0.48, 0.36, 0.3), vest); vst.position.y = 1.26; body.add(vst);
    const helm = new T.Mesh(new T.SphereGeometry(0.15, 14, 10), white); helm.position.y = 1.64; body.add(helm);
    const visor = new T.Mesh(new T.SphereGeometry(0.152, 14, 10, -1.1, 2.2, 1.0, 0.9), black); visor.position.copy(helm.position); visor.rotation.y = Math.PI; body.add(visor);
    const armL = new T.Mesh(new T.BoxGeometry(0.11, 0.55, 0.11), olive); armL.position.set(-0.3, 1.18, 0); body.add(armL);
    const sh = new T.Group(); sh.position.set(0.3, 1.44, 0); body.add(sh);
    const armR = new T.Mesh(new T.BoxGeometry(0.11, 0.55, 0.11), olive); armR.position.y = -0.27; sh.add(armR);
    g.traverse(o => { if (o.isMesh) o.castShadow = true; });
    g.userData = { sh, body };
    return g;
  }
  // rotor noise: filtered noise pulsed at the blade-pass rate, louder as the helicopter comes close
  function rotorSound() {
    const A = W.audio; if (!A || !A.ctx || !A.noiseBuf) return null;
    const c = A.ctx, n = c.createBufferSource(); n.buffer = A.noiseBuf; n.loop = true;
    const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 520;
    const pulse = c.createGain(); pulse.gain.value = 0.55;
    const lfo = c.createOscillator(); lfo.type = 'square'; lfo.frequency.value = 17; const lg = c.createGain(); lg.gain.value = 0.45; lfo.connect(lg); lg.connect(pulse.gain);
    const out = c.createGain(); out.gain.value = 0;
    n.connect(lp); lp.connect(pulse); pulse.connect(out); out.connect(A.master); n.start(); lfo.start();
    return { set(v) { out.gain.setTargetAtTime(v, c.currentTime, 0.2); }, stop() { try { out.gain.setTargetAtTime(0, c.currentTime, 0.3); setTimeout(() => { try { n.stop(); lfo.stop(); out.disconnect(); } catch (e) { /* gone */ } }, 900); } catch (e) { /* gone */ } } };
  }

  // ---------------- overlay: letterbox bars, subtitles, fades ----------------
  function overlay() {
    let d = document.getElementById('cutscene');
    if (d) d.remove();
    d = document.createElement('div'); d.id = 'cutscene';
    d.innerHTML = '<div class="cs-bar cs-top"></div><div class="cs-bar cs-bot"></div><div class="cs-fade"></div><div class="cs-card"></div>' +
      '<div class="cs-sub"><div class="cs-who"></div><div class="cs-line"></div></div><div class="cs-skip">Enter: next &nbsp; Esc: skip</div>';
    document.body.appendChild(d);
    if (!document.getElementById('cutscene-css')) {
      const st = document.createElement('style'); st.id = 'cutscene-css';
      st.textContent = `#cutscene{position:fixed;inset:0;z-index:60;pointer-events:none;font-family:"Barlow Semi Condensed",Bahnschrift,Arial,sans-serif}
#cutscene .cs-bar{position:absolute;left:0;right:0;height:0;background:#000;transition:height 1.2s ease}
#cutscene .cs-top{top:0}#cutscene .cs-bot{bottom:0}
#cutscene.on .cs-bar{height:11vh}
#cutscene .cs-fade{position:absolute;inset:0;background:#000;opacity:0;transition:opacity 1s ease}
#cutscene .cs-card{position:absolute;left:0;right:0;top:44%;text-align:center;color:#e8e4d8;font-size:30px;letter-spacing:6px;text-transform:uppercase;opacity:0;transition:opacity .8s ease}
#cutscene .cs-sub{position:absolute;left:12%;right:12%;bottom:calc(11vh + 18px);text-align:center;color:#f1efe8;text-shadow:0 1px 3px #000,0 0 8px rgba(0,0,0,.8)}
#cutscene .cs-who{font-size:14px;letter-spacing:2px;text-transform:uppercase;color:#f2c14e;margin-bottom:3px;min-height:17px}
#cutscene .cs-line{font-size:21px;line-height:1.35;min-height:28px}
#cutscene .cs-skip{position:absolute;right:18px;bottom:12px;color:#8c8a84;font-size:12px;letter-spacing:1px}
#cutscene .cs-room{position:absolute;inset:0;opacity:0;transition:opacity 1s ease}
#cutscene .cs-room canvas{width:100%;height:100%;display:block}
#cutscene .cs-room.on{opacity:1}`;
      document.head.appendChild(st);
    }
    const q = s => d.querySelector(s);
    return {
      el: d,
      bars(on) { d.classList.toggle('on', !!on); },
      fade(v) { q('.cs-fade').style.opacity = v; },
      card(text) { const c = q('.cs-card'); if (text) c.textContent = text; c.style.opacity = text ? 1 : 0; },
      line(who, text) { q('.cs-who').textContent = who || ''; q('.cs-line').textContent = text || ''; },
      remove() { d.remove(); }
    };
  }

  const R = W.Rescue = {
    // start the rescue, then the debrief; done() is called at the end (or when skipped)
    play(f, done) {
      const e = f.eject, w = f.world, sc = w.scene;
      const code = natCode(f), staff = STAFF[code] || STAFF.US;
      const ov = overlay(); ov.bars(true);
      const gh0 = w.groundHeight(e.pos.x, e.pos.z), sea = gh0 <= 0.5;
      const c = f.cut = { t: 0, f, e, ov, done, staff, code, sea, subs: [], said: {}, skip: false, stage: 'rescue' };
      f.hudHidden = true;
      // still hanging under the canopy high up: cut to the pilot on the ground a while later
      c.pre = e.phase !== 'down' ? 2.2 : 0;
      if (c.pre) { ov.fade(1); ov.card('Twenty minutes later'); }
      c.setup = () => {
        const gh = Math.max(0, w.groundHeight(e.pos.x, e.pos.z));
        if (e.phase !== 'down') { e.phase = 'down'; e.pos.y = gh + 0.9; e.landT = e.t; }
        // the figure on the ground replaces the seated pilot; the canopy lies collapsed next to it
        const P0 = c.P0 = new T.Vector3(e.pos.x, sea ? 0 : gh, e.pos.z);
        if (e.seat) { e.seat.userData.pilot.visible = false; e.seat.position.set(P0.x, P0.y + 0.9, P0.z); e.seat.rotation.set(0, 0, 0); }
        const sv = c.sv = survivor(sea); sv.position.copy(P0); sc.add(sv);
        // the rescue helicopter comes in from upwind-ish, a random side
        // from the side away from the sun, so the shots looking at it from the pilot have the light behind them
        const sd = W.ATM && W.ATM.U && W.ATM.U.uRealSunDir ? W.ATM.U.uRealSunDir.value : null;
        const az = (sd && Math.hypot(sd.x, sd.z) > 0.05 ? Math.atan2(-sd.z, -sd.x) : Math.random() * Math.PI * 2) + (Math.random() - 0.5) * 1.2, dir = c.dir = new T.Vector3(Math.cos(az), 0, Math.sin(az));
        sv.rotation.y = Math.atan2(-dir.x, -dir.z);
        // the canopy lies off to one side, clear of the camera's view of the pilot
        if (e.chute) { const sd = new T.Vector3(-dir.z, 0, dir.x); e.chute.userData.can.rotation.z = 1.35; e.chute.scale.setScalar(0.8); const off = sd.clone().multiplyScalar(-5).addScaledVector(dir, 11); e.chute.position.set(off.x, -6.2, off.z); e.chute.rotation.set(0, Math.atan2(sd.x, sd.z), 0); }
        const id = code === 'IN' || code === 'RU' ? 'MI17' : 'UH60M';
        const h = c.helo = W.buildHelo(W.AC[id], (f.opts.nation || W.NATIONS.US).insignia); sc.add(h);
        c.hL = h.userData.length || 18;
        c.S = P0.clone().addScaledVector(dir, 1500); c.S.y = Math.max(P0.y, w.groundHeight(c.S.x, c.S.z)) + 140;
        c.H = P0.clone().addScaledVector(dir, 1.25); c.H.y = P0.y + 24;
        c.door = new T.Vector3(1.25, 0.9, -0.6); // the cabin door on the right side, helicopter frame
        const cm = new T.LineBasicMaterial({ color: 0x222222 });
        c.cable = new T.Line(new T.BufferGeometry().setFromPoints([new T.Vector3(), new T.Vector3()]), cm); c.cable.frustumCulled = false; c.cable.visible = false; sc.add(c.cable);
        c.hook = new T.Mesh(new T.SphereGeometry(0.16, 10, 8), mat(0xd9b21c)); c.hook.visible = false; sc.add(c.hook);
        c.snd = rotorSound();
        c.prev = c.S.clone(); h.position.copy(c.S);
        c.tA = 20; // approach, seconds
        c.ready = true;
      };
      if (!c.pre) c.setup();
      // keys: Enter or Space moves on, Esc skips everything
      c.key = ev => {
        if (!f.cut) return;
        if (ev.key === 'Escape') { R.finish(f, true); }
        else if (ev.key === 'Enter' || ev.key === ' ') { if (c.stage === 'debrief' && c.next) c.next(); else if (c.stage === 'rescue' && c.ready) c.t = Math.max(c.t, c.T1 || 0); }
        else return;
        ev.stopPropagation(); ev.preventDefault();
      };
      window.addEventListener('keydown', c.key, true);
    },
    say(c, key, who, text, kind) {
      if (c.said[key]) return; c.said[key] = true;
      c.ov.line(who, text);
      if (W.audio && W.audio.say) W.audio.say(text, true, kind || 'tower', 3);
      clearTimeout(c.lineT); c.lineT = setTimeout(() => { if (c.ov) c.ov.line('', ''); }, 4200 + text.length * 35);
    },
    update(f, dt) {
      const c = f.cut; if (!c || c.stage !== 'rescue') return;
      c.t += dt;
      if (c.pre) {
        if (c.t > c.pre && !c.ready) { c.setup(); c.ov.card(''); c.ov.fade(0); c.t = 0; c.pre = 0; }
        if (!c.ready) return;
      }
      const e = c.e, h = c.helo, t = c.t, w = f.world;
      const pilotName = (f.plane && f.plane.callsign) || (f.opts.pilot && f.opts.pilot.callsign) || 'Survivor';
      // ---- the helicopter's path: approach with a flare, hover, winch, depart
      const tA = c.tA, tHov = tA + 2.5, tHook = tHov + 4, tLift = tHook + 6.5, tDep = tLift + 1.5, tEnd = tDep + 9;
      c.T1 = tA - 4; // Enter jumps here from the early part of the approach
      let pos;
      if (t < tA) {
        const k = ease(t / tA), k2 = 1 - Math.pow(1 - clamp01(t / tA), 2.2);
        pos = c.S.clone().lerp(c.H, k2); pos.y = c.S.y + (c.H.y - c.S.y) * k + Math.sin(k * Math.PI) * 12;
      } else if (t < tDep) {
        pos = c.H.clone().add(new T.Vector3(Math.sin(t * 0.7) * 0.6, Math.sin(t * 1.1) * 0.35, Math.cos(t * 0.5) * 0.5));
      } else {
        const u = t - tDep;
        pos = c.H.clone().addScaledVector(c.dir, -(2.5 * u * u + 2 * u)); pos.y += 1.6 * u * u + 2 * u;
      }
      const vel = pos.clone().sub(c.prev).multiplyScalar(1 / Math.max(dt, 1e-3)); c.prev.copy(pos);
      c.acc = c.acc ? c.acc.lerp(vel.clone().sub(c.vPrev || vel).multiplyScalar(1 / Math.max(dt, 1e-3)), Math.min(1, dt * 2)) : new T.Vector3();
      c.vPrev = vel.clone();
      h.position.copy(pos);
      // heading: along the track while moving, turned to put the door over the pilot in the hover
      const hv = new T.Vector3(vel.x, 0, vel.z), yawMove = hv.lengthSq() > 4 ? Math.atan2(-hv.x, -hv.z) : null;
      const yawHover = Math.atan2(c.dir.z, -c.dir.x); // nose across the line to the pilot, the right-hand door toward them
      c.yaw = c.yaw === undefined ? (yawMove !== null ? yawMove : yawHover) : c.yaw;
      const want = t > tA - 3 && t < tDep ? yawHover : (yawMove !== null ? yawMove : c.yaw);
      let dy = want - c.yaw; while (dy > Math.PI) dy -= Math.PI * 2; while (dy < -Math.PI) dy += Math.PI * 2; c.yaw += dy * Math.min(1, dt * 1.2);
      // pitch from the along-track acceleration: nose up to slow down, nose down to speed up
      const fwd = new T.Vector3(-Math.sin(c.yaw), 0, -Math.cos(c.yaw));
      const pitch = T.MathUtils.clamp(-c.acc.dot(fwd) * 0.035, -0.28, 0.32);
      h.rotation.set(0, 0, 0); h.rotateY(c.yaw); h.rotateX(pitch);
      (h.userData.rotors || []).forEach(r => { r.m.rotation[r.axis] += r.s * (r.axis === 'y' ? 27 : 120) * dt; });
      // downwash: spray round the pilot while the helicopter is low and close
      const d = h.position.distanceTo(c.P0);
      if (d < 70 && w.puff && c.sea) { c.pf = (c.pf || 0) + dt; if (c.pf > 0.14) { c.pf = 0; const a = Math.random() * 6.283, r = 4 + Math.random() * 14; w.puff(new T.Vector3(c.P0.x + Math.cos(a) * r, c.P0.y + 0.5, c.P0.z + Math.sin(a) * r), c.sea ? 0xf4f8fa : 0xf2f0ea, 3 + Math.random() * 3, 1.8); } }
      if (c.snd) c.snd.set(Math.min(0.9, 60 / Math.max(25, f.camera.position.distanceTo(h.position))) * 0.6);
      // the pilot waves until the hook arrives
      if (t < tHook) c.sv.userData.sh.rotation.z = 2.6 + Math.sin(t * 7) * 0.45;
      else c.sv.userData.sh.rotation.z = T.MathUtils.lerp(c.sv.userData.sh.rotation.z, 2.9, Math.min(1, dt * 3));
      // ---- winch: the hook comes down, the pilot goes up
      h.updateMatrixWorld(true);
      const doorW = c.door.clone().applyMatrix4(h.matrixWorld);
      const top = c.P0.clone().add(new T.Vector3(0, c.sea ? 1.2 : 1.75, 0));
      let hookP = null;
      if (t > tHov && t < tDep) {
        if (t < tHook) hookP = doorW.clone().lerp(top, ease((t - tHov) / (tHook - tHov)));
        else if (t < tLift) {
          const k = ease((t - tHook - 0.8) / (tLift - tHook - 0.8));
          hookP = top.clone().lerp(doorW, k);
          c.sv.position.copy(hookP).add(new T.Vector3(0, c.sea ? -1.2 : -1.75, 0));
          c.sv.rotation.y += dt * 0.5;
        } else { hookP = doorW.clone(); c.sv.visible = false; }
      }
      c.cable.visible = c.hook.visible = !!hookP;
      if (hookP) { c.hook.position.copy(hookP); const p = c.cable.geometry.attributes.position; p.setXYZ(0, doorW.x, doorW.y, doorW.z); p.setXYZ(1, hookP.x, hookP.y, hookP.z); p.needsUpdate = true; }
      // ---- radio
      const S = c.staff;
      if (t > 0.8) R.say(c, 'r1', S.sar, pilotName + ', ' + S.sar + '. We have your beacon. Two minutes out, pop smoke when you hear us.', 'tower');
      if (t > 8.5) R.say(c, 'r2', pilotName, S.sar + ', I have you in sight. ' + (e.hurt ? 'I am hurt, it is my leg, but I can take the hook.' : c.sea ? 'I am in the raft and I am fine.' : 'I am uninjured.'), 'chat');
      if (t > tA - 2.5) R.say(c, 'r3', S.sar, 'Visual on the survivor. Coming into the hover, hook going down.', 'tower');
      if (t > tHook + 0.5) R.say(c, 'r4', 'Crew chief', 'Survivor is on the hook. Bringing them up, steady, steady.', 'wing');
      if (t > tLift + 0.6) R.say(c, 'r5', S.sar, 'Survivor aboard. Heading for base, twenty minutes.', 'tower');
      if (t > tEnd - 1.2 && !c.fading) { c.fading = true; c.ov.fade(1); }
      if (t > tEnd) R.toDebrief(f);
    },
    // trees near the pilot, as spheres, for keeping the camera's view clear
    nearTrees(f, P0) {
      const out = [], m4 = new T.Matrix4(), v = new T.Vector3(), sc = new T.Vector3(), q = new T.Quaternion();
      f.world.scene.traverse(o => {
        if (!o.isInstancedMesh || !o.count || !o.visible) return;
        const g = o.geometry; if (!g.boundingSphere) g.computeBoundingSphere();
        const bs = g.boundingSphere; o.updateMatrixWorld();
        for (let i = 0; i < o.count; i++) {
          o.getMatrixAt(i, m4); m4.premultiply(o.matrixWorld); m4.decompose(v, q, sc);
          const c = bs.center.clone().multiply(sc).add(v);
          if (Math.abs(c.x - P0.x) > 160 || Math.abs(c.z - P0.z) > 160) continue;
          out.push({ c, r: bs.radius * Math.max(sc.x, sc.y, sc.z) * 0.85 });
        }
      });
      return out;
    },
    clear(f, c, a, b) {
      const ab = b.clone().sub(a), L = ab.length(); if (L < 1e-3) return true; ab.multiplyScalar(1 / L);
      for (const t of c.trees) { const w = t.c.clone().sub(a), k = Math.max(0, Math.min(L, w.dot(ab))); if (a.clone().addScaledVector(ab, k).distanceTo(t.c) < t.r) return false; }
      for (let i = 1; i < 12; i++) { const p = a.clone().addScaledVector(ab, L * i / 12); if (p.y < f.world.groundHeight(p.x, p.z) + 0.3) return false; }
      return true;
    },
    camera(f, dt) {
      const c = f.cut; if (!c) return false;
      if (c.stage !== 'rescue' || !c.ready) return true; // the camera stays where it is behind the fade
      const cam = f.camera, t = c.t, h = c.helo, P0 = c.P0, dir = c.dir, side = new T.Vector3(-dir.z, 0, dir.x), Y = new T.Vector3(0, 1, 0);
      const tA = c.tA, tHook = tA + 6.5, tDep = tHook + 8;
      const shot = t < tA * 0.62 ? 0 : t < tHook ? 1 : t < tDep ? 2 : 3;
      const up = y => new T.Vector3(0, y, 0);
      // each shot: where the camera sits (before turning it round the pilot) and what it must see
      const SH = [
        { off: dir.clone().multiplyScalar(-7).addScaledVector(side, 1.8).add(up(1.9)), see: [P0.clone().add(up(1.4)), P0.clone().addScaledVector(dir, 250).add(up(45))] },
        { off: side.clone().multiplyScalar(38).addScaledVector(dir, 6).add(up(7)), see: [P0.clone().add(up(1)), c.H.clone()] },
        { off: side.clone().multiplyScalar(-9).addScaledVector(dir, -5).add(up(1.2)), see: [P0.clone().add(up(1.5)), c.H.clone()] },
        { off: side.clone().multiplyScalar(24).addScaledVector(dir, 14).add(up(12)), see: [c.H.clone(), c.H.clone().addScaledVector(dir, -160).add(up(60))] }
      ][shot];
      if (c.shot !== shot) {
        c.shot = shot;
        if (!c.trees) { c.trees = R.nearTrees(f, P0); if (c.e.chute) { const cp = new T.Vector3(); c.e.chute.userData.can.getWorldPosition(cp); c.trees.push({ c: cp, r: 5 }); } }
        // turn the camera round the pilot (and lift it) until nothing stands in the way
        let pick = null;
        for (const lift of [0, 5, 12]) {
          for (const ang of [0, 0.35, -0.35, 0.7, -0.7, 1.05, -1.05, 1.4, -1.4, 1.9, -1.9, 2.5, -2.5, 3.14]) {
            const p = P0.clone().add(SH.off.clone().applyAxisAngle(Y, ang)).add(up(lift));
            const g = f.world.groundHeight(p.x, p.z) + 1; if (p.y < g) p.y = g;
            if (SH.see.every(s => R.clear(f, c, p, s))) { pick = { ang, lift }; break; }
          }
          if (pick) break;
        }
        c.pick = pick || { ang: 0, lift: 0 };
        c.camP = null; if (f.post && f.post.cut) f.post.cut();
      }
      const pos = P0.clone().add(SH.off.clone().applyAxisAngle(Y, c.pick.ang)).add(up(c.pick.lift));
      const gh = f.world.groundHeight(pos.x, pos.z) + 1; if (pos.y < gh) pos.y = gh;
      let look;
      if (shot === 0) look = P0.clone().add(up(1.4)).lerp(h.position, 0.75);
      else if (shot === 1) look = P0.clone().lerp(h.position, 0.5);
      else if (shot === 2) look = c.hook.visible ? c.hook.position.clone().lerp(h.position, 0.35) : h.position.clone();
      else look = h.position.clone();
      if (!c.camP) { c.camP = pos.clone(); c.camL = look.clone(); }
      c.camP.lerp(pos, Math.min(1, dt * 2)); c.camL.lerp(look, Math.min(1, dt * 4));
      cam.position.copy(c.camP); cam.up.set(0, 1, 0); cam.lookAt(c.camL);
      return true;
    },

    // ---------------- the debrief ----------------
    lines(f) {
      const c = f.cut, e = c.e, S = c.staff, info = e.info || {}, training = !!f.opts.training;
      const s = f.opts.pilot, C = W.Career;
      const name = s && C && C.displayName ? C.displayName(s) : (training ? 'Cadet' : 'Pilot');
      const short = s ? (s.callsign || s.name.split(' ').slice(-1)[0]) : (training ? 'Cadet' : 'Pilot');
      const boss = training ? S.cfi : S.co, bossRole = training ? 'Chief Flying Instructor' : 'Commanding Officer';
      const ft = Math.round((info.agl || 0) * 3.281 / 50) * 50, kt = Math.round(info.kt || 0);
      const days = e.hurt ? 21 : 3;
      const L = [];
      L.push({ who: S.doc, role: 'Flight Surgeon', kind: 'betty', text: e.hurt
        ? 'You came down hard. A sprained ankle and some compression in the lower spine: we will scan it again tomorrow. You are off flying for three weeks.'
        : c.sea ? 'Cold, wet and a few harness bruises. Nothing broken. After any ejection you are grounded for three days, that is routine.'
          : 'Harness bruising and a stiff neck, nothing broken. After any ejection you are grounded for three days, that is routine.' });
      L.push({ who: boss, role: bossRole, kind: 'cmdr', text: training
        ? 'Sit down, ' + name + '. Nobody is shouting at you today. Take me through it, from the moment it started to go wrong.'
        : 'Take a seat, ' + short + '. First things first: you walked away from it. Now tell me what happened.' });
      // the pilot's account and the verdict, from the state of the aircraft when the seat fired
      let acct, verdict;
      if (info.onGround || (info.agl || 0) < 15) {
        acct = 'I was still on the ground at ' + kt + ' knots and I could not stop it, so I pulled the handle.';
        verdict = 'A zero-zero ejection. If the aircraft was leaving the runway, that was the right call. The board will look at the brakes and the tapes.';
      } else if ((info.health || 100) < 50 || info.engineOut) {
        acct = (info.engineOut ? 'The engine quit' : 'The aircraft was badly damaged') + ' and stopped answering the controls. I went at ' + ft.toLocaleString() + ' feet and ' + kt + ' knots.';
        verdict = 'Good decision. The aircraft was finished and you gave the seat height and time to work. That is exactly what we teach.';
      } else if ((info.fuel || 1) <= 0.001) {
        acct = 'I ran out of fuel short of the field. When the engine stopped I ejected at ' + ft.toLocaleString() + ' feet.';
        verdict = 'Running the tanks dry is a planning failure, and that part is on you. Ejecting once the engine quit was correct.';
      } else if ((info.agl || 0) < 300 && (info.vs || 0) < -40) {
        acct = 'I was low and sinking fast, about ' + ft.toLocaleString() + ' feet. I did not think I could pull out in time.';
        verdict = 'You left it very late. At that height and that sink rate the seat had a couple of seconds. Decide early: the decision height comes first, pride second.';
      } else {
        acct = 'I lost control of it at ' + ft.toLocaleString() + ' feet and ' + kt + ' knots and I did not think I could recover.';
        verdict = 'The aircraft was still flying when you left it. The board of inquiry will want to know why, so be ready to walk them through every second.';
      }
      L.push({ who: name, role: 'You', kind: 'chat', text: acct });
      L.push({ who: boss, role: bossRole, kind: 'cmdr', text: verdict });
      L.push({ who: boss, role: bossRole, kind: 'cmdr', text: training
        ? 'We have lost an aircraft, and the inquiry will decide what goes on your record. You are off the programme for ' + days + ' days, then you fly again.'
        : 'Expect a board of inquiry. Until the flight surgeon clears you, in ' + days + ' days, you are off the flying roster.' });
      L.push({ who: boss, role: bossRole, kind: 'cmdr', text: 'Get some rest. Dismissed.' });
      return L;
    },
    toDebrief(f) {
      const c = f.cut; if (!c || c.stage !== 'rescue') return;
      c.stage = 'debrief';
      R.cleanScene(f);
      const ov = c.ov; ov.line('', ''); ov.fade(1);
      // the room: drawn once on a canvas, with the sortie track on the projector screen
      const room = document.createElement('div'); room.className = 'cs-room';
      const cv = document.createElement('canvas'); cv.width = 1600; cv.height = 900; room.appendChild(cv);
      ov.el.insertBefore(room, ov.el.querySelector('.cs-bar'));
      R.drawRoom(cv, f);
      setTimeout(() => ov.card('Debrief'), 500);
      setTimeout(() => { ov.card(''); room.classList.add('on'); ov.fade(0); }, 2300);
      const lines = R.lines(f); let i = -1, timer = null;
      const next = c.next = () => {
        clearTimeout(timer); i++;
        if (i >= lines.length) { ov.line('', ''); ov.fade(1); setTimeout(() => R.finish(f), 1100); c.next = null; return; }
        const l = lines[i]; ov.line(l.who + (l.role ? '  ·  ' + l.role : ''), l.text);
        if (W.audio && W.audio.say) W.audio.say(l.text, true, l.kind === 'betty' ? 'room-f' : l.kind === 'chat' ? 'room-p' : 'room', 3);
        timer = setTimeout(next, 2600 + l.text.length * 58);
      };
      setTimeout(() => { if (f.cut === c) next(); }, 3400);
    },
    drawRoom(cv, f) {
      const x = cv.getContext('2d'), Wd = cv.width, Hd = cv.height, c = f.cut, e = c.e, info = e.info || {};
      // wall, floor, table
      let g = x.createLinearGradient(0, 0, 0, Hd); g.addColorStop(0, '#2c3742'); g.addColorStop(0.72, '#1c242c'); g.addColorStop(0.72, '#3a3026'); g.addColorStop(1, '#221c16');
      x.fillStyle = g; x.fillRect(0, 0, Wd, Hd);
      for (let i = 0; i < 9; i++) { x.fillStyle = 'rgba(255,255,255,0.025)'; x.fillRect(i * 190 + 40, 0, 2, Hd * 0.72); }
      // the projector screen
      const sx = 430, sy = 110, sw = 760, sh = 430;
      const sg = x.createRadialGradient(sx + sw / 2, sy + sh / 2, 50, sx + sw / 2, sy + sh / 2, sw * 0.8); sg.addColorStop(0, 'rgba(160,200,235,0.25)'); sg.addColorStop(1, 'rgba(160,200,235,0)');
      x.fillStyle = sg; x.fillRect(sx - 200, sy - 120, sw + 400, sh + 260);
      x.fillStyle = '#0f1a24'; x.fillRect(sx, sy, sw, sh); x.strokeStyle = '#6b7a88'; x.lineWidth = 3; x.strokeRect(sx, sy, sw, sh);
      x.fillStyle = '#f2c14e'; x.font = '600 26px Bahnschrift, Arial'; x.textAlign = 'left'; x.fillText('SORTIE DEBRIEF', sx + 28, sy + 44);
      const mname = f.opts.mission && f.opts.mission.name ? f.opts.mission.name : 'Sortie';
      x.fillStyle = '#d8dde2'; x.font = '20px Bahnschrift, Arial';
      x.fillText(mname + '  ·  ' + (f.plane ? f.plane.ac.name : ''), sx + 28, sy + 76);
      // the ground track, with the ejection point
      const fr = f.rec && f.rec.frames ? f.rec.frames : [];
      const px = sx + 28, py = sy + 100, pw = 440, ph = 300;
      x.strokeStyle = 'rgba(120,150,175,0.35)'; x.lineWidth = 1; x.strokeRect(px, py, pw, ph);
      for (let i = 1; i < 6; i++) { x.beginPath(); x.moveTo(px + pw * i / 6, py); x.lineTo(px + pw * i / 6, py + ph); x.moveTo(px, py + ph * i / 6); x.lineTo(px + pw, py + ph * i / 6); x.stroke(); }
      if (fr.length > 2) {
        let a = 1e9, b = -1e9, cz = 1e9, d = -1e9; const pts = fr.filter((_, i) => i % 3 === 0).map(q => [q.p[0], q.p[2]]);
        if (info.at) pts.push([info.at.x, info.at.z]);
        pts.forEach(([X, Z]) => { a = Math.min(a, X); b = Math.max(b, X); cz = Math.min(cz, Z); d = Math.max(d, Z); });
        const sc = Math.min((pw - 40) / Math.max(1, b - a), (ph - 40) / Math.max(1, d - cz)), ox = px + pw / 2 - (a + b) / 2 * sc, oz = py + ph / 2 - (cz + d) / 2 * sc;
        x.strokeStyle = '#5fc3ff'; x.lineWidth = 2.5; x.beginPath(); pts.forEach(([X, Z], i) => { const u = ox + X * sc, v = oz + Z * sc; if (i) x.lineTo(u, v); else x.moveTo(u, v); }); x.stroke();
        if (info.at) { const u = ox + info.at.x * sc, v = oz + info.at.z * sc; x.strokeStyle = '#ff5a4a'; x.lineWidth = 3; x.beginPath(); x.moveTo(u - 9, v - 9); x.lineTo(u + 9, v + 9); x.moveTo(u + 9, v - 9); x.lineTo(u - 9, v + 9); x.stroke(); x.fillStyle = '#ff8a7a'; x.font = '15px Bahnschrift, Arial'; x.fillText('EJECTION', u + 12, v - 8); }
      }
      const ft = Math.round((info.agl || 0) * 3.281), kt = Math.round(info.kt || 0);
      const rows = [['Ejection height', ft.toLocaleString() + ' ft AGL'], ['Airspeed', kt + ' kt'], ['Aircraft', 'Lost'], ['Pilot', e.hurt ? 'Injured: 21 days off flying' : 'Fit: 3 days off flying'], ['Recovered by', c.staff.sar + (c.sea ? ', from the sea' : '')]];
      x.font = '18px Bahnschrift, Arial';
      rows.forEach(([k, v], i) => { x.fillStyle = '#8fa2b3'; x.fillText(k, px + pw + 28, py + 24 + i * 52); x.fillStyle = '#eef1f3'; x.fillText(v, px + pw + 28, py + 48 + i * 52); });
      // the instructor beside the screen, in silhouette against its light
      const fig = (cx, base, s) => {
        x.fillStyle = '#0b0f13';
        x.beginPath(); x.ellipse(cx, base - 330 * s, 38 * s, 46 * s, 0, 0, Math.PI * 2); x.fill();
        x.beginPath(); x.moveTo(cx - 110 * s, base); x.quadraticCurveTo(cx - 118 * s, base - 250 * s, cx - 60 * s, base - 272 * s); x.lineTo(cx + 60 * s, base - 272 * s); x.quadraticCurveTo(cx + 118 * s, base - 250 * s, cx + 110 * s, base); x.closePath(); x.fill();
        x.strokeStyle = 'rgba(150,190,225,0.35)'; x.lineWidth = 2; x.beginPath(); x.ellipse(cx, base - 330 * s, 38 * s, 46 * s, 0, -2.2, -0.6); x.stroke();
      };
      fig(1300, 660, 1.05);
      // the table in front, and the backs of two chairs
      g = x.createLinearGradient(0, 640, 0, Hd); g.addColorStop(0, '#5a4633'); g.addColorStop(1, '#2d2218');
      x.fillStyle = g; x.beginPath(); x.moveTo(120, 660); x.lineTo(1480, 660); x.lineTo(1600, Hd); x.lineTo(0, Hd); x.closePath(); x.fill();
      x.fillStyle = '#15191d'; [[560, 900], [1040, 900]].forEach(([cx, by]) => { x.beginPath(); x.moveTo(cx - 120, by); x.lineTo(cx - 105, by - 190); x.quadraticCurveTo(cx, by - 215, cx + 105, by - 190); x.lineTo(cx + 120, by); x.closePath(); x.fill(); });
      // the crest on the wall
      const ins = f.opts.nation && f.opts.nation.name ? f.opts.nation.name : '';
      x.fillStyle = 'rgba(230,225,210,0.55)'; x.font = '600 16px Bahnschrift, Arial'; x.textAlign = 'center'; x.fillText(ins.toUpperCase(), 215, 170); x.textAlign = 'left';
      x.strokeStyle = 'rgba(230,225,210,0.4)'; x.lineWidth = 3; x.beginPath(); x.arc(215, 250, 52, 0, Math.PI * 2); x.stroke(); x.beginPath(); x.moveTo(170, 262); x.lineTo(215, 222); x.lineTo(260, 262); x.stroke();
    },
    cleanScene(f) {
      const c = f.cut; if (!c) return;
      const sc = f.world.scene;
      [c.helo, c.sv, c.cable, c.hook].forEach(o => { if (o && o.parent) o.parent.remove(o); });
      if (c.snd) { c.snd.stop(); c.snd = null; }
    },
    finish(f, skipped) {
      const c = f.cut; if (!c) return;
      R.cleanScene(f);
      window.removeEventListener('keydown', c.key, true);
      clearTimeout(c.lineT);
      if (W.audio && skipped && window.speechSynthesis) { try { speechSynthesis.cancel(); W.audio.queue = []; W.audio.speaking = false; } catch (x) { /* none */ } }
      c.ov.remove(); f.cut = null; f.hudHidden = false;
      const d = c.done; c.done = null; if (d) d();
    }
  };
})();

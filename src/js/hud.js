// Head-up display drawn on a 2D canvas over the 3D view.
'use strict';
(function () {
  const W = window.WOS;
  const T = THREE;
  const R2D = 180 / Math.PI;
  let FT = 'Bahnschrift, Arial', FM = FT;
  const PALE = '#f3f7f8', GREEN = '#7dff9a', AMBER = '#ffc04d', RED = '#ff5050', CYAN = '#6fd6ff', WHITE = '#e9f1f7';

  class HUD {
    setFps(f, k) { const now = performance.now(); if (this._ft && now - this._ft < 500) return; this._ft = now; let e = document.getElementById('fps'); if (!e) { e = document.createElement('div'); e.id = 'fps'; e.style.cssText = 'position:fixed;left:8px;top:6px;font:12px monospace;color:#9f9;z-index:50;pointer-events:none;text-shadow:0 0 3px #000'; document.body.appendChild(e); } e.textContent = Math.round(f) + ' fps · ' + Math.round(k * 100) + '% res'; e.style.display = ''; }
    constructor(canvas) { this.c = canvas; this.x = canvas.getContext('2d'); this.msgs = []; this.resize(); window.addEventListener('resize', () => this.resize()); }
    resize() { this.c.width = window.innerWidth; this.c.height = window.innerHeight; }
    message(text, color, dur) { this.msgs.push({ text, color: color || WHITE, t: dur || 5 }); if (this.msgs.length > 5) this.msgs.shift(); }
    project(cam, p) {
      const v = p.clone().project(cam);
      const behind = p.clone().applyMatrix4(cam.matrixWorldInverse).z > 0;
      return { x: (v.x + 1) / 2 * this.c.width, y: (1 - v.y) / 2 * this.c.height, behind, on: !behind && Math.abs(v.x) <= 1 && Math.abs(v.y) <= 1 };
    }
    draw(g, dt) {
      if (g.hudHidden) { this.x.clearRect(0, 0, this.c.width, this.c.height); return; }
      // out of the aircraft after an ejection: only the radio and status lines
      if (g.eject) {
        const x = this.x, w = this.c.width; x.clearRect(0, 0, w, this.c.height);
        x.textAlign = 'center'; x.textBaseline = 'middle'; x.font = '600 17px "Barlow Semi Condensed", Bahnschrift, Arial'; x.shadowColor = 'rgba(10,20,30,0.55)'; x.shadowBlur = 4;
        this.msgs = this.msgs.filter(m => (m.t -= dt) > 0);
        this.msgs.forEach((m, i) => { x.globalAlpha = Math.min(1, m.t); x.fillStyle = m.color; x.fillText(m.text, w / 2, 92 + i * 24); });
        x.globalAlpha = 1; return;
      }
      const x = this.x, w = this.c.width, h = this.c.height, P = g.plane, cam = g.camera, S = g.settings;
      x.clearRect(0, 0, w, h);
      if (!P) return;
      const imp = S.units !== 'metric';
      const spd = imp ? P.V * 1.94384 : P.V * 3.6, spdU = imp ? 'KT' : 'KM/H';
      const altM = P.pos.y, alt = imp ? altM * 3.28084 : altM, altU = imp ? 'FT' : 'M';
      const agl = altM - Math.max(0, g.world.groundHeight(P.pos.x, P.pos.z));
      const vsi = imp ? P.vel.y * 196.85 : P.vel.y;
      const clean = S.hudStyle !== 'classic';
      FT = clean ? '"Barlow Semi Condensed", Bahnschrift, Arial' : 'Bahnschrift, Arial'; FM = clean ? '"IBM Plex Mono", Consolas, monospace' : FT; W.HUDFONT = FT; W.HUDRGB = clean ? '243,247,248' : '125,255,154'; W.HUDCOL.GREEN = clean ? PALE : GREEN;
      x.lineWidth = clean ? 1.5 : 2; x.font = '600 15px ' + FT; x.textBaseline = 'middle';
      x.shadowColor = clean ? 'rgba(10,20,30,0.55)' : 'rgba(0,0,0,0.8)'; x.shadowBlur = clean ? 4 : 3;
      const cx = w / 2, cy = h * 0.48;
      const col = clean ? PALE : GREEN;
      x.strokeStyle = col; x.fillStyle = col;

      // pitch ladder
      const roll = P.rollDeg() * Math.PI / 180, pitch = P.pitchDeg();
      const pxPerDeg = h / (S.fov || 65);
      x.save(); x.translate(cx, cy); x.rotate(-roll);
      x.beginPath(); x.rect(-w * 0.18, -h * 0.3, w * 0.36, h * 0.6); x.clip();
      for (let d = -90; d <= 90; d += 10) {
        const y = (pitch - d) * pxPerDeg;
        if (Math.abs(y) > h * 0.3) continue;
        const half = d === 0 ? w * 0.16 : 70;
        x.setLineDash(d < 0 ? [8, 6] : []);
        x.beginPath(); x.moveTo(-half, y); x.lineTo(-28, y); x.moveTo(28, y); x.lineTo(half, y); x.stroke();
        if (d !== 0) { x.setLineDash([]); x.font = '13px ' + FT; x.fillText(String(Math.abs(d)), half + 6, y); x.fillText(String(Math.abs(d)), -half - 22, y); }
      }
      x.setLineDash([]); x.restore();
      // boresight
      x.beginPath(); x.moveTo(cx - 14, cy); x.lineTo(cx - 5, cy); x.moveTo(cx + 5, cy); x.lineTo(cx + 14, cy); x.moveTo(cx, cy - 5); x.lineTo(cx, cy - 12); x.stroke();
      // flight path marker
      if (P.V > 15) {
        const fpm = this.project(cam, P.pos.clone().addScaledVector(P.vel.clone().normalize(), 1000));
        if (!fpm.behind) { x.beginPath(); x.arc(fpm.x, fpm.y, 8, 0, Math.PI * 2); x.moveTo(fpm.x - 20, fpm.y); x.lineTo(fpm.x - 8, fpm.y); x.moveTo(fpm.x + 8, fpm.y); x.lineTo(fpm.x + 20, fpm.y); x.moveTo(fpm.x, fpm.y - 8); x.lineTo(fpm.x, fpm.y - 16); x.stroke(); }
      }
      // speed and altitude boxes
      x.font = '600 20px ' + FT;
      const box = (bx, by, txt, sub, c2) => { x.strokeStyle = c2 || col; x.fillStyle = c2 || col; x.strokeRect(bx - 55, by - 16, 110, 32); x.textAlign = 'center'; x.fillText(txt, bx, by); x.font = '13px ' + FT; x.fillText(sub, bx, by + 30); x.font = '600 20px ' + FT; };
      if (clean) {
        // one quiet row of numbers along the bottom: speed, height, G and the clock
        const tt = g.missionTime || 0, cw = 150, by = h - 62;
        const cells = [
          [spdU, Math.round(spd).toString(), 'M ' + P.mach.toFixed(2), col],
          [altU, Math.round(alt).toLocaleString('en-US'), agl < 760 ? 'R ' + Math.round(imp ? agl * 3.28 : agl) : 'VS ' + (vsi >= 0 ? '+' : '') + Math.round(vsi), agl < 60 && !P.onGround ? AMBER : col],
          ['G', P.gLoad.toFixed(1), 'AOA ' + (P.onGround || P.V < 20 ? 0 : P.alpha * R2D).toFixed(0) + '°', P.gLoad > P.ac.g ? RED : col],
          ['TIME', Math.floor(tt / 60) + ':' + String(Math.floor(tt % 60)).padStart(2, '0'), g.timeScale > 1 ? 'x' + g.timeScale : '', col]];
        const x0 = cx - cw * cells.length / 2;
        x.shadowBlur = 0; x.fillStyle = 'rgba(12,22,32,0.22)'; x.fillRect(x0 - 10, by - 30, cw * cells.length + 20, 74); x.shadowBlur = 4;
        cells.forEach(([lab, val, sub, c2], i) => {
          const bx = x0 + cw * i + cw / 2; x.textAlign = 'center';
          x.fillStyle = 'rgba(243,247,248,0.62)'; x.font = '600 12px ' + FT; x.letterSpacing = '2px'; x.fillText(lab, bx, by - 16); x.letterSpacing = '0px';
          x.fillStyle = c2; x.font = '500 28px ' + FM; x.fillText(val, bx, by + 8);
          x.fillStyle = 'rgba(243,247,248,0.55)'; x.font = '12px ' + FM; x.fillText(sub, bx, by + 32);
          if (i) { x.strokeStyle = 'rgba(243,247,248,0.22)'; x.beginPath(); x.moveTo(x0 + cw * i, by - 24); x.lineTo(x0 + cw * i, by + 36); x.stroke(); }
        });
        x.strokeStyle = col; x.fillStyle = col;
      } else {
        box(cx - w * 0.22, cy, Math.round(spd).toString(), spdU + '  M ' + P.mach.toFixed(2));
        box(cx + w * 0.22, cy, Math.round(alt).toString(), altU + '  VS ' + Math.round(vsi));
        x.font = '14px ' + FT; x.textAlign = 'center';
        x.fillText('G ' + P.gLoad.toFixed(1) + '   AOA ' + (P.onGround || P.V < 20 ? 0 : P.alpha * R2D).toFixed(0) + '°', cx - w * 0.22, cy + 54);
        if (agl < 760) { x.fillStyle = agl < 60 ? AMBER : col; x.fillText('R ' + Math.round(imp ? agl * 3.28 : agl), cx + w * 0.22, cy + 54); x.fillStyle = col; }
      }
      // heading tape
      const hdg = P.heading();
      x.save(); x.beginPath(); x.rect(cx - 160, 12, 320, 40); x.clip();
      for (let d = -40; d <= 40; d += 5) {
        const hh = Math.round((hdg + d) / 5) * 5, off = (hh - hdg) * 4;
        const v = ((hh % 360) + 360) % 360;
        x.beginPath(); x.moveTo(cx + off, 40); x.lineTo(cx + off, v % 10 === 0 ? 30 : 35); x.stroke();
        if (v % 30 === 0) { x.font = '13px ' + FT; x.fillText(v === 0 ? 'N' : v === 90 ? 'E' : v === 180 ? 'S' : v === 270 ? 'W' : String(v / 10), cx + off, 22); }
      }
      x.restore();
      x.font = '600 15px ' + FT; x.strokeRect(cx - 24, 44, 48, 22); x.fillText(String(Math.round(hdg) % 360).padStart(3, '0'), cx, 55);

      // markers
      const drawnLabels = [];
      (g.markers || []).forEach(m => {
        if (m.hidden) return;
        const pos = typeof m.pos === 'function' ? m.pos() : m.pos;
        if (!pos) return;
        const pr = this.project(cam, pos);
        const d = P.pos.distanceTo(pos);
        const c2 = m.color || CYAN;
        x.strokeStyle = c2; x.fillStyle = c2;
        const dtxt = d > 1852 ? (d / 1852).toFixed(1) + ' NM' : Math.round(imp ? d * 3.28 : d) + (imp ? ' FT' : ' M');
        if (pr.on) {
          if (m.kind === 'bandit' || m.kind === 'target') { x.strokeRect(pr.x - 14, pr.y - 14, 28, 28); }
          else if (m.kind === 'friend') { x.beginPath(); x.arc(pr.x, pr.y, 14, 0, Math.PI * 2); x.stroke(); }
          else { x.beginPath(); x.moveTo(pr.x, pr.y - 14); x.lineTo(pr.x + 12, pr.y); x.lineTo(pr.x, pr.y + 14); x.lineTo(pr.x - 12, pr.y); x.closePath(); x.stroke(); }
          if (m.locked) { x.beginPath(); x.arc(pr.x, pr.y, 22, 0, Math.PI * 2); x.stroke(); }
          x.font = '13px ' + FT; x.textAlign = 'center';
          if (!drawnLabels.some(p => Math.abs(p[0] - pr.x) < 70 && Math.abs(p[1] - pr.y) < 22)) { x.fillText((m.label || '') + ' ' + dtxt, pr.x, pr.y + 26); drawnLabels.push([pr.x, pr.y]); }
        } else if (m.primary !== false) {
          let dx = pr.x - cx, dy = pr.y - cy; if (pr.behind) { dx = -dx; dy = -dy; if (Math.abs(dx) < 1 && Math.abs(dy) < 1) dy = 1; }
          const a = Math.atan2(dy, dx), rx = Math.min(w * 0.42, h * 0.4);
          const ex = cx + Math.cos(a) * rx, ey = cy + Math.sin(a) * rx;
          x.save(); x.translate(ex, ey); x.rotate(a); x.beginPath(); x.moveTo(14, 0); x.lineTo(-6, -9); x.lineTo(-6, 9); x.closePath(); x.fill(); x.restore();
          x.font = '12px ' + FT; x.textAlign = 'center'; x.fillText((m.label || '') + ' ' + dtxt, ex, ey + 20);
        }
      });
      x.strokeStyle = col; x.fillStyle = col;

      // CCIP pipper
      if (g.ccip) { const pr = this.project(cam, g.ccip); if (pr.on) { x.strokeStyle = AMBER; x.beginPath(); x.arc(pr.x, pr.y, 10, 0, Math.PI * 2); x.moveTo(pr.x - 3, pr.y); x.lineTo(pr.x + 3, pr.y); x.stroke(); x.strokeStyle = col; } }
      // gun funnel cue
      if (g.gunCue) { const pr = this.project(cam, g.gunCue); if (pr.on) { x.strokeStyle = AMBER; x.beginPath(); x.arc(pr.x, pr.y, 18, 0, Math.PI * 2); x.stroke(); x.strokeStyle = col; } }

      // carrier ball / glideslope indicator
      if (g.ball) {
        const bx = w - 120, by = h * 0.48;
        x.strokeStyle = WHITE; x.strokeRect(bx - 30, by - 90, 60, 180);
        x.fillStyle = '#2bd34a'; x.fillRect(bx - 48, by - 3, 16, 6); x.fillRect(bx + 32, by - 3, 16, 6);
        const yy = W.clamp(-g.ball.dev * 60, -84, 84);
        x.fillStyle = Math.abs(g.ball.dev) > 1.2 ? RED : AMBER; x.beginPath(); x.arc(bx, by + yy, 9, 0, Math.PI * 2); x.fill();
        x.fillStyle = WHITE; x.font = '13px ' + FT; x.textAlign = 'center';
        x.fillText(g.ball.label || 'BALL', bx, by + 106);
        const lu = W.clamp(g.ball.lineup * 4, -60, 60);
        x.strokeStyle = Math.abs(g.ball.lineup) > 4 ? AMBER : '#2bd34a'; x.beginPath(); x.moveTo(bx + lu, by + 120); x.lineTo(bx + lu, by + 140); x.stroke();
        x.strokeStyle = WHITE; x.beginPath(); x.moveTo(bx - 40, by + 130); x.lineTo(bx + 40, by + 130); x.stroke();
        x.fillText('LINE UP', bx, by + 152);
      }
      // formation / refuel station indicator
      if (g.station) {
        const s = g.station, bx = cx, by = h * 0.8;
        x.strokeStyle = WHITE; x.strokeRect(bx - 60, by - 40, 120, 80);
        x.strokeStyle = s.ok ? '#2bd34a' : AMBER; x.strokeRect(bx - 18, by - 12, 36, 24);
        const px = W.clamp(s.dx * 3, -58, 58), py = W.clamp(-s.dy * 3, -38, 38);
        x.fillStyle = s.ok ? '#2bd34a' : AMBER; x.beginPath(); x.arc(bx + px, by + py, 6, 0, Math.PI * 2); x.fill();
        x.fillStyle = WHITE; x.font = '13px ' + FT; x.textAlign = 'center';
        const dz = s.dz; x.fillText((s.label || 'STATION') + '  ' + (dz > 0 ? 'FWD ' : 'AFT ') + Math.abs(dz).toFixed(0) + ' m', bx, by + 54);
        if (s.extra) x.fillText(s.extra, bx, by - 52);
      }

      // left status block
      x.textAlign = 'left'; x.font = clean ? '13px ' + FM : '14px ' + FT; x.fillStyle = col;
      const lx = 24; let ly = h - 150;
      const thr = Math.round(P.throttle * 100);
      x.strokeRect(lx, ly, 18, 110); x.fillRect(lx, ly + 110 - P.throttle * 110, 18, P.throttle * 110);
      if (P.ac.ab) { x.strokeStyle = AMBER; x.beginPath(); x.moveTo(lx - 4, ly + 110 * 0.15); x.lineTo(lx + 22, ly + 110 * 0.15); x.stroke(); x.strokeStyle = col; }
      const flag = (on, txt, c2) => { x.fillStyle = on ? (c2 || col) : 'rgba(' + W.HUDRGB + ',' + (clean ? 0.28 : 0.25) + ')'; x.fillText(txt, lx + 30, ly); ly += 18; };
      x.fillText('THR ' + thr + '%' + (P.ac.ab && P.throttle > 0.85 ? ' AB' : ''), lx + 30, ly); ly += 18;
      x.fillStyle = P.fuel < 0.12 ? RED : col; x.fillText('FUEL ' + Math.round(P.fuel * 100) + '%', lx + 30, ly); ly += 18;
      flag(P.gear, P.gear ? 'GEAR DOWN' : 'GEAR UP', P.gear ? '#2bd34a' : col);
      flag(P.flaps > 0, 'FLAPS ' + Math.round(P.flaps * 100) + '%');
      flag(P.onGround && P.brake, 'BRAKE');
      flag(P.speedBrake > 0.05, P.speedBrake > 0.95 || P.speedBrake <= 0.05 ? 'SPD BRK' : 'SPD BRK ' + Math.round(P.speedBrake * 100) + '%', '#ffb020');
      if (P.tvc) flag(P.psm, 'PSM · TVC', '#3fd7ff');
      if (P.sweep !== undefined && P.model && P.model.userData.wings) flag(true, 'WING ' + Math.round(P.sweep) + '° ' + (P.sweepMode === 'fwd' ? 'FWD' : P.sweepMode === 'aft' ? 'AFT' : 'AUTO'), P.sweepMode && P.sweepMode !== 'auto' ? '#3fd7ff' : null);
      if (P.ac.hook) flag(P.hook, 'HOOK');
      if (P.ac.stovl) flag(P.nozzle > 0.05, 'NOZZLE ' + Math.round(P.nozzle * 90) + '°');
      x.fillStyle = P.health < 50 ? RED : col; x.fillText('DMG ' + Math.round(100 - P.health) + '%', lx + 30, ly);

      // weapons
      if (g.weaponText) { x.textAlign = 'right'; x.fillStyle = col; x.font = '15px ' + FT; g.weaponText.forEach((t, i) => x.fillText(t, w - 24, h - 120 + i * 20)); }

      // objectives
      x.textAlign = 'left'; x.font = '15px ' + FT;
      x.shadowBlur = 0; x.fillStyle = 'rgba(5,12,20,0.55)'; const objs = g.objectives || [];
      x.fillRect(12, 80, 380, 30 + objs.length * 22); x.shadowBlur = 3;
      { const lv = g.opts && W.LIVERY && W.LIVERY[g.opts.insignia]; x.fillStyle = clean && lv && lv.ui ? lv.ui.hud : AMBER; } x.fillText(g.missionTitle || '', 22, 96);
      objs.forEach((o, i) => { x.fillStyle = o.done ? '#2bd34a' : (o.failed ? RED : WHITE); x.fillText((o.done ? '✓ ' : o.failed ? '✗ ' : '• ') + o.text, 22, 120 + i * 22); });
      // timer & time scale
      x.textAlign = 'right'; x.fillStyle = WHITE;
      const tt = g.missionTime || 0; if (!clean) x.fillText(Math.floor(tt / 60) + ':' + String(Math.floor(tt % 60)).padStart(2, '0') + (g.timeScale > 1 ? '   x' + g.timeScale : ''), w - 24, 96);
      if (g.controlsHint) { x.font = '13px ' + FT; x.fillStyle = 'rgba(233,241,247,0.7)'; x.fillText(g.controlsHint, w - 24, 118); }

      // messages
      x.textAlign = 'center'; x.font = '600 17px ' + FT;
      this.msgs = this.msgs.filter(m => (m.t -= dt) > 0);
      this.msgs.forEach((m, i) => { x.globalAlpha = Math.min(1, m.t); x.fillStyle = m.color; x.fillText(m.text, cx, 92 + i * 24); });
      x.globalAlpha = 1;

      // warnings
      const warns = [];
      if (P.stalled && !P.onGround) warns.push(P.psm ? ['POST-STALL', '#3fd7ff'] : ['STALL', RED]);
      if (!P.onGround && agl < 150 && P.vel.y < -12 && agl / -P.vel.y < 4) warns.push(['PULL UP', RED]);
      if (P.fuel < 0.12 && P.fuel > 0) warns.push(['BINGO FUEL', AMBER]);
      if (P.fuel <= 0) warns.push(['FLAMEOUT', RED]);
      if (P.gLoad > P.ac.g) warns.push(['OVER-G', RED]);
      if (g.samWarning) warns.push([g.samWarning, RED]);
      x.font = '700 26px ' + FT;
      warns.forEach((wn, i) => { x.fillStyle = wn[1]; x.fillText(wn[0], cx, h * 0.68 + i * 32); });

      if (W.Realism) { W.Realism.hud(x, g, w, h); W.Realism.tgpLabels(x, g); }
      if (W.CombatHUD) W.CombatHUD.draw(x, g, w, h);
      // minimap (heading up)
      this.minimap(g, w - 110, h - 260, 85);
      x.shadowBlur = 0;
    }
    minimap(g, mx, my, r) {
      const x = this.x, P = g.plane, hd = P.heading() * Math.PI / 180, scale = r / (g.mapRange || 20000);
      x.fillStyle = 'rgba(5,12,20,0.55)'; x.beginPath(); x.arc(mx, my, r, 0, Math.PI * 2); x.fill();
      x.strokeStyle = 'rgba(' + (W.HUDRGB || '125,255,154') + ',0.6)'; x.stroke();
      const toMap = p => { const dx = p.x - P.pos.x, dz = p.z - P.pos.z; const rx = dx * Math.cos(hd) + dz * Math.sin(hd), ry = -dx * Math.sin(hd) + dz * Math.cos(hd); return [mx + rx * scale, my + ry * scale]; };
      x.save(); x.beginPath(); x.arc(mx, my, r, 0, Math.PI * 2); x.clip();
      // runway
      const a = toMap({ x: 0, z: 1500 }), b = toMap({ x: 0, z: -1500 }); x.strokeStyle = WHITE; x.lineWidth = 3; x.beginPath(); x.moveTo(a[0], a[1]); x.lineTo(b[0], b[1]); x.stroke(); x.lineWidth = 2;
      if (g.world.carrier) { const c = toMap(g.world.carrier.pos); x.fillStyle = WHITE; x.fillRect(c[0] - 3, c[1] - 5, 6, 10); }
      (g.threats || []).forEach(t => { const c = toMap(t.pos); x.strokeStyle = 'rgba(255,80,80,0.8)'; x.beginPath(); x.arc(c[0], c[1], t.radius * scale * (g.stealthFactor || 1), 0, Math.PI * 2); x.stroke(); });
      (g.markers || []).forEach(m => { if (m.hidden) return; const p = typeof m.pos === 'function' ? m.pos() : m.pos; if (!p) return; const c = toMap(p); x.fillStyle = m.color || CYAN; x.fillRect(c[0] - 3, c[1] - 3, 6, 6); });
      x.restore();
      x.fillStyle = GREEN; x.beginPath(); x.moveTo(mx, my - 7); x.lineTo(mx + 5, my + 5); x.lineTo(mx - 5, my + 5); x.closePath(); x.fill();
      x.font = '12px ' + FT; x.textAlign = 'center'; x.fillText(Math.round((g.mapRange || 20000) / 1852) + ' NM', mx, my + r + 14);
    }
  }
  W.HUD = HUD;
  W.HUDCOL = { GREEN, AMBER, RED, CYAN, WHITE };
})();

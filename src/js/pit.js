// Interactive generic cockpits: live multi-function displays (radar, RWR, threat map, stores,
// systems) and switches that can be clicked with the mouse in the cockpit view.
'use strict';
(function () {
  const W = window.WOS, T = THREE;
  const D2R = Math.PI / 180, R2D = 180 / Math.PI;
  const PAGES = ['RADAR', 'RWR', 'MAP', 'SMS', 'SYS', 'FUEL', 'ENG', 'TGP'];
  // MFD rectangles on the 1024 x 512 panel texture, per cockpit kind
  const RECTS = { jet: [[40, 120, 260, 230], [382, 140, 260, 250], [724, 120, 260, 230]], heavy: [[60, 110, 190, 190], [270, 110, 190, 190], [560, 110, 190, 190], [770, 110, 190, 190]], trainer: [] };
  const START = { jet: [0, 2, 5], heavy: [2, 5, 6, 4], trainer: [] };
  // switch rows: [label, action, x, y] in panel-mesh coordinates
  const SW = {
    jet: { y: -0.15, xs: [-0.34, -0.24, -0.14, 0.14, 0.24, 0.34] },
    heavy: { y: -0.215, xs: [-0.5, -0.36, -0.22, 0.22, 0.36, 0.5] },
    trainer: { y: -0.175, xs: [-0.3, -0.2, -0.1, 0.1, 0.2, 0.3] }
  };
  const SWITCHES = [['GEAR', 'gear'], ['FLAPS', 'flaps'], ['HOOK', 'hook'], ['RADAR', 'radar'], ['CMDS', 'cm'], ['FIRE', 'fire']];

  function label(txt, on, red) {
    const c = document.createElement('canvas'); c.width = 96; c.height = 48; const g = c.getContext('2d');
    g.fillStyle = red ? '#5a1010' : '#1c1f22'; g.fillRect(0, 0, 96, 48);
    g.fillStyle = on ? (red ? '#ff5050' : '#3cff7a') : '#555'; g.fillRect(8, 6, 80, 8);
    g.fillStyle = '#ddd'; g.font = 'bold 20px sans-serif'; g.textAlign = 'center'; g.fillText(txt, 48, 38);
    return c;
  }
  function addSwitches(grp, ac) {
    const kind = grp.userData.kind, cfg = SW[kind]; if (!cfg) return;
    let pan = null, screenMat = null;
    grp.traverse(o => { if (o.isMesh && Array.isArray(o.material) && o.material[4] && o.material[4].map && o.material[4].emissiveMap) { pan = o; screenMat = o.material[4]; } });
    if (!pan) return;
    const sw = [];
    SWITCHES.forEach((d, i) => {
      if (d[1] === 'hook' && !ac.hook) return;
      const c = label(d[0], false, d[1] === 'fire'), tex = new T.CanvasTexture(c);
      const mat = new T.MeshBasicMaterial({ map: tex, depthTest: false, depthWrite: false });
      const m = new T.Mesh(new T.BoxGeometry(0.075, 0.038, 0.012), [mat, mat, mat, mat, mat, mat]);
      m.position.set(cfg.xs[i], cfg.y, 0.035); m.renderOrder = 1990 + i; m.frustumCulled = false;
      m.userData.sw = { label: d[0], act: d[1], canvas: c, tex, state: null };
      pan.add(m); sw.push(m);
    });
    // live screen: a copy of the panel texture redrawn a few times a second
    const base = screenMat.map.image, cv = document.createElement('canvas'); cv.width = base.width; cv.height = base.height;
    cv.getContext('2d').drawImage(base, 0, 0);
    const live = new T.CanvasTexture(cv); live.colorSpace = screenMat.map.colorSpace;
    const nm = screenMat.clone(); nm.map = live; nm.emissiveMap = live;
    const mats = pan.material.slice(); mats[4] = nm; pan.material = mats;
    grp.userData.pit = { pan, sw, cv, base, live, kind, pages: START[kind].slice(), t: 0 };
  }
  {
    const orig = W.buildGenericCockpit;
    W.buildGenericCockpit = function (ac) { const g = orig(ac); try { addSwitches(g, ac); } catch (e) { console.error(e); } return g; };
  }

  // ---------- MFD pages ----------
  function frame(g, x, y, w, h, title) {
    g.fillStyle = '#020604'; g.fillRect(x, y, w, h);
    g.strokeStyle = '#3cff7a'; g.fillStyle = '#3cff7a'; g.lineWidth = 2; g.font = '13px monospace'; g.textAlign = 'left';
    g.fillText(title, x + 6, y + 15); g.textAlign = 'right'; g.fillText('◀ ▶', x + w - 6, y + 15); g.textAlign = 'left';
  }
  const PAGE = {
    RADAR(g, f, x, y, w, h) {
      const P = f.plane, R = 40000;
      frame(g, x, y, w, h, f.radarOn ? 'RDR  40 KM' : (f.hasRadar ? 'RDR  SILENT' : 'RDR  NONE'));
      const ox = x + w / 2, oy = y + h - 8, sc = (h - 30) / R;
      g.strokeStyle = '#1e7a3e'; for (let i = 1; i <= 4; i++) { g.beginPath(); g.arc(ox, oy, (h - 30) * i / 4, -Math.PI * 0.8, -Math.PI * 0.2); g.stroke(); }
      if (!f.radarOn) return;
      const hd = P.heading() * D2R;
      f.ais.forEach(a => {
        if (!a.alive) return;
        const dx = a.pos.x - P.pos.x, dz = a.pos.z - P.pos.z, d = Math.hypot(dx, dz); if (d > R) return;
        const rx = dx * Math.cos(hd) + dz * Math.sin(hd), ry = -(-dx * Math.sin(hd) + dz * Math.cos(hd));
        if (ry < 0 || Math.abs(Math.atan2(rx, ry)) > 1.05) return;
        g.fillStyle = a.hostile ? '#ff5050' : '#6fd6ff'; g.fillRect(ox + rx * sc - 4, oy - ry * sc - 4, 8, 8);
        if (f.lockTarget === a) { g.strokeStyle = '#ffc04d'; g.strokeRect(ox + rx * sc - 8, oy - ry * sc - 8, 16, 16); }
      });
    },
    RWR(g, f, x, y, w, h) {
      frame(g, x, y, w, h, 'RWR');
      const cx = x + w / 2, cy = y + h / 2 + 8, r = Math.min(w, h) / 2 - 22;
      g.strokeStyle = '#1e7a3e'; g.beginPath(); g.arc(cx, cy, r, 0, Math.PI * 2); g.stroke(); g.beginPath(); g.arc(cx, cy, r / 2, 0, Math.PI * 2); g.stroke();
      g.font = 'bold 16px monospace'; g.textAlign = 'center';
      (f.rwr || []).forEach(c => { const rr = c.st === 'launch' ? r * 0.35 : c.st === 'lock' ? r * 0.62 : r * 0.88; g.fillStyle = c.st === 'search' ? '#3cff7a' : c.st === 'lock' ? '#ffc04d' : '#ff5050'; g.fillText(c.sym, cx + Math.sin(c.b * D2R) * rr, cy - Math.cos(c.b * D2R) * rr + 5); });
      g.textAlign = 'left';
    },
    MAP(g, f, x, y, w, h) {
      const P = f.plane, R = (f.mapRange || 30000), hd = P.heading() * D2R;
      frame(g, x, y, w, h, 'MAP  ' + Math.round(R / 1852) + ' NM');
      const cx = x + w / 2, cy = y + h / 2 + 8, sc = (Math.min(w, h) / 2 - 12) / R;
      const to = p => { const dx = p.x - P.pos.x, dz = p.z - P.pos.z; return [cx + (dx * Math.cos(hd) + dz * Math.sin(hd)) * sc, cy + (-dx * Math.sin(hd) + dz * Math.cos(hd)) * sc]; };
      g.save(); g.beginPath(); g.rect(x, y + 20, w, h - 20); g.clip();
      (f.threats || []).forEach(t => { if (!t.site.alive) return; const c = to(t.pos); g.strokeStyle = '#ff5050'; g.beginPath(); g.arc(c[0], c[1], t.radius * sc, 0, Math.PI * 2); g.stroke(); });
      (f.markers || []).forEach(m => { if (m.hidden) return; const p = typeof m.pos === 'function' ? m.pos() : m.pos; if (!p) return; const c = to(p); g.fillStyle = m.kind === 'bandit' || m.kind === 'target' ? '#ff5050' : '#6fd6ff'; g.fillRect(c[0] - 3, c[1] - 3, 6, 6); });
      g.restore();
      g.fillStyle = '#3cff7a'; g.beginPath(); g.moveTo(cx, cy - 8); g.lineTo(cx + 6, cy + 6); g.lineTo(cx - 6, cy + 6); g.closePath(); g.fill();
    },
    SMS(g, f, x, y, w, h) {
      frame(g, x, y, w, h, 'SMS');
      const A = f.ammo, sel = f.weaponSel === 'aam' ? f.aamKind : f.weaponSel;
      [['GUN', A.gun, 'gun'], ['IR MSL', A.srm, 'srm'], ['RDR MSL', A.mrm, 'mrm'], ['BOMB', A.bombs, 'bomb'], ['FLARE', f.cm ? f.cm.flares : 0], ['CHAFF', f.cm ? f.cm.chaff : 0]].forEach((r, i) => {
        g.fillStyle = r[2] === sel ? '#ffffff' : '#3cff7a'; g.fillText((r[2] === sel ? '▶ ' : '  ') + r[0], x + 10, y + 42 + i * 22); g.textAlign = 'right'; g.fillText(String(Math.max(0, r[1] || 0)), x + w - 12, y + 42 + i * 22); g.textAlign = 'left';
      });
    },
    SYS(g, f, x, y, w, h) {
      frame(g, x, y, w, h, 'SYS');
      const P = f.plane, S = P.sys || {};
      const bars = [['ENG', S.engines ? 1 - S.engOut / S.engines : 1], ['FUEL', Math.min(1, P.fuel)], ['HYD', S.hyd === undefined ? 1 : S.hyd], ['HP', Math.max(0, P.health / 100)]];
      bars.forEach((b, i) => { g.fillStyle = '#3cff7a'; g.fillText(b[0], x + 8, y + 42 + i * 24); g.strokeStyle = '#3cff7a'; g.strokeRect(x + 58, y + 31 + i * 24, w - 72, 13); g.fillStyle = b[1] < 0.35 ? '#ff5050' : b[1] < 0.7 ? '#ffc04d' : '#3cff7a'; g.fillRect(x + 58, y + 31 + i * 24, (w - 72) * Math.max(0, Math.min(1, b[1])), 13); });
      const cs = W.Damage ? W.Damage.cautions(P) : [];
      cs.slice(0, 4).forEach((c, i) => { g.fillStyle = c[1] === 'red' ? '#ff5050' : '#ffc04d'; g.fillText(c[0], x + 8, y + 140 + i * 18); });
    }
  };

  Object.assign(PAGE, {
    FUEL(g, f, x, y, w, h) {
      frame(g, x, y, w, h, 'FUEL');
      const P = f.plane, kg = Math.round((P.ac.fuelKg || Math.max(800, (P.ac.mass || 15000) * 0.3)) * P.fuel), S = P.sys || {};
      const burn = Math.max(1e-6, (P._fuelRate || 0)), endur = P.fuel / Math.max(1e-6, burn) / 60;
      const bingo = P.fuel < 0.25;
      g.fillStyle = bingo ? '#ffc04d' : '#3cff7a'; g.font = 'bold 22px monospace'; g.fillText(kg.toLocaleString('en-US') + ' KG', x + 12, y + 50);
      g.font = '13px monospace'; g.fillStyle = '#3cff7a';
      g.fillText('TOTAL ' + Math.round(P.fuel * 100) + '%', x + 12, y + 74);
      g.fillText('ENDUR ' + (isFinite(endur) && endur < 600 ? Math.floor(endur / 60) + ':' + String(Math.floor(endur % 60)).padStart(2, '0') : '--:--'), x + 12, y + 94);
      g.fillText('BINGO 25%' + (bingo ? '  RTB' : ''), x + 12, y + 114);
      if (S.leak) { g.fillStyle = '#ff5050'; g.fillText('FUEL LEAK', x + 12, y + 134); }
      // tank picture: fill level
      const tx = x + w - 60, ty = y + 34, th = h - 50; g.strokeStyle = '#3cff7a'; g.strokeRect(tx, ty, 40, th);
      g.fillStyle = bingo ? '#ffc04d' : '#1e7a3e'; g.fillRect(tx + 2, ty + th - th * P.fuel, 36, th * P.fuel);
    },
    ENG(g, f, x, y, w, h) {
      frame(g, x, y, w, h, 'ENG');
      const P = f.plane, S = P.sys || {}, n = S.engines || P.ac.engines || 1, sp = P.spool === undefined ? P.throttle : P.spool;
      const cols = Math.min(4, n), cw = (w - 20) / cols;
      for (let i = 0; i < cols; i++) {
        const out = i < (S.engOut || 0), fire = S.fire && i === 0;
        const rpm = out ? 0.12 : 0.62 + 0.4 * sp, egt = out ? 0.1 : 0.35 + 0.55 * sp + (fire ? 0.4 : 0);
        const cx = x + 10 + cw * i + cw / 2, cy = y + 74, r = Math.min(cw * 0.38, 34);
        [[rpm, 'RPM', cy], [egt, 'EGT', cy + r * 2 + 18]].forEach(([v, lab, yy]) => {
          g.strokeStyle = '#1e7a3e'; g.beginPath(); g.arc(cx, yy, r, Math.PI * 0.75, Math.PI * 2.25); g.stroke();
          g.strokeStyle = v > 1 ? '#ff5050' : v > 0.92 ? '#ffc04d' : '#3cff7a'; g.lineWidth = 4; g.beginPath(); g.arc(cx, yy, r, Math.PI * 0.75, Math.PI * (0.75 + 1.5 * Math.min(1.05, v))); g.stroke(); g.lineWidth = 2;
          g.fillStyle = '#3cff7a'; g.textAlign = 'center'; g.font = '12px monospace'; g.fillText(lab + ' ' + Math.round(v * 100), cx, yy + 5); g.textAlign = 'left';
        });
        if (out || fire) { g.fillStyle = '#ff5050'; g.textAlign = 'center'; g.fillText(fire ? 'FIRE' : 'OUT', cx, y + h - 10); g.textAlign = 'left'; }
      }
      if (P.ac.ab && sp > 0.98 && P.throttle > 0.97) { g.fillStyle = '#ffc04d'; g.fillText('A/B', x + w - 40, y + 32); }
    },
    TGP(g, f, x, y, w, h) {
      frame(g, x, y, w, h, 'TGP' + (f.lockTarget ? '  TRACK' : '  BORESIGHT'));
      if (!P_HAS_TGP(f)) { g.fillText('NO POD', x + 12, y + 50); return; }
      f.tgpMfdUntil = performance.now() + 450;
      const R = W.Realism;
      if (R && R.tgpPix) {
        const id = this._id || (this._id = g.createImageData(192, 144)), src = R.tgpPix;
        for (let row = 0; row < 144; row++) id.data.set(src.subarray((143 - row) * 192 * 4, (144 - row) * 192 * 4), row * 192 * 4);
        const c = this._c || (this._c = document.createElement('canvas')); c.width = 192; c.height = 144; c.getContext('2d').putImageData(id, 0, 0);
        const ww = w - 8, hh = Math.min(h - 24, ww * 0.75); g.drawImage(c, x + 4, y + 20, ww, hh);
        g.strokeStyle = '#ffffff'; const cx = x + 4 + ww / 2, cy = y + 20 + hh / 2; g.strokeRect(cx - 10, cy - 10, 20, 20); g.beginPath(); g.moveTo(cx - 30, cy); g.lineTo(cx - 12, cy); g.moveTo(cx + 12, cy); g.lineTo(cx + 30, cy); g.stroke();
        if (f.lockTarget) { g.fillStyle = '#ffffff'; g.fillText((f.lockTarget.pos.distanceTo(f.plane.pos) / 1852).toFixed(1) + ' NM', x + 8, y + h - 8); }
      } else g.fillText('WARMING UP', x + 12, y + 50);
    }
  });
  // ---------- live round instruments ----------
  function liveGauge(g, x, y, r, label, v, txt) {
    g.fillStyle = '#111'; g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill();
    g.strokeStyle = '#555'; g.lineWidth = r * 0.08; g.stroke();
    g.strokeStyle = '#ddd'; g.lineWidth = Math.max(1, r * 0.03);
    for (let i = 0; i < 12; i++) { const a = -Math.PI * 1.25 + i / 11 * Math.PI * 1.5; g.beginPath(); g.moveTo(x + Math.cos(a) * r * 0.78, y + Math.sin(a) * r * 0.78); g.lineTo(x + Math.cos(a) * r * 0.92, y + Math.sin(a) * r * 0.92); g.stroke(); }
    const a = -Math.PI * 1.25 + Math.max(0, Math.min(1, v)) * Math.PI * 1.5;
    g.strokeStyle = '#f2f2f2'; g.lineWidth = r * 0.06; g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * r * 0.75, y + Math.sin(a) * r * 0.75); g.stroke();
    g.fillStyle = '#bbb'; g.font = Math.round(r * 0.2) + 'px sans-serif'; g.textAlign = 'center'; g.fillText(label, x, y + r * 0.42);
    if (txt) { g.fillStyle = '#e8e8e8'; g.font = Math.round(r * 0.24) + 'px monospace'; g.fillText(txt, x, y + r * 0.72); }
    g.textAlign = 'left';
  }
  function liveADI(g, x, y, r, pitch, roll) {
    g.save(); g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.clip();
    g.translate(x, y); g.rotate(-roll); const py = pitch * R2D * r * 0.03;
    g.fillStyle = '#2d6fb0'; g.fillRect(-r * 2, -r * 2 + py, r * 4, r * 2); g.fillStyle = '#7a4a22'; g.fillRect(-r * 2, py, r * 4, r * 2);
    g.strokeStyle = '#fff'; g.lineWidth = r * 0.035; g.beginPath(); g.moveTo(-r * 2, py); g.lineTo(r * 2, py); g.stroke();
    for (let i = -3; i <= 3; i++) { if (!i) continue; const yy = py - i * 10 * r * 0.03; g.beginPath(); g.moveTo(-r * 0.22, yy); g.lineTo(r * 0.22, yy); g.stroke(); }
    g.restore();
    g.strokeStyle = '#f0c020'; g.lineWidth = r * 0.07; g.beginPath(); g.moveTo(x - r * 0.55, y); g.lineTo(x - r * 0.15, y); g.lineTo(x, y + r * 0.12); g.lineTo(x + r * 0.15, y); g.lineTo(x + r * 0.55, y); g.stroke();
    g.strokeStyle = '#444'; g.lineWidth = r * 0.1; g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.stroke();
  }
  function instruments(g, f, kind) {
    const P = f.plane, kt = P.V * 1.944, ft = P.pos.y * 3.281, vs = P.vel.y * 196.85, sp = P.spool === undefined ? P.throttle : P.spool;
    const pitch = Math.asin(Math.max(-1, Math.min(1, P.fwd.y))), roll = Math.atan2(P.right.y, P.up.y) * -1;
    if (kind === 'trainer') {
      liveADI(g, 512, 170, 95, pitch, roll);
      liveGauge(g, 330, 170, 75, 'KIAS', kt / 350, Math.round(kt) + '');
      liveGauge(g, 694, 170, 75, 'ALT', (ft % 10000) / 10000, Math.round(ft) + '');
      liveGauge(g, 330, 365, 70, 'VSI', 0.5 + Math.max(-0.5, Math.min(0.5, vs / 8000)), (vs >= 0 ? '+' : '') + Math.round(vs / 100) * 100);
      liveGauge(g, 694, 365, 70, P.ac.prop ? 'TRQ' : 'N1', sp, Math.round(sp * 100) + '%');
      liveGauge(g, 512, 380, 78, 'HDG', (P.heading() % 360) / 360, String(Math.round(P.heading()) % 360).padStart(3, '0'));
      liveGauge(g, 140, 140, 60, 'RPM', 0.6 + 0.4 * sp); liveGauge(g, 140, 300, 60, 'ITT', 0.35 + 0.55 * sp);
      liveGauge(g, 884, 140, 60, 'FUEL', P.fuel, Math.round(P.fuel * 100) + '%'); liveGauge(g, 884, 300, 60, 'OIL', 0.5 + 0.1 * sp);
    } else if (kind === 'jet') {
      liveADI(g, 512, 455, 48, pitch, roll);
      g.fillStyle = '#000'; g.fillRect(380, 30, 264, 80); g.fillStyle = '#3cff7a'; g.font = '22px monospace'; g.textAlign = 'left';
      g.fillText(String(Math.round(kt)).padStart(4, ' ') + ' KT  ' + String(Math.round(ft)).padStart(6, ' '), 392, 66); g.font = '16px monospace'; g.fillText('HDG ' + String(Math.round(P.heading()) % 360).padStart(3, '0') + '   G ' + P.gLoad.toFixed(1), 392, 94);
    } else if (kind === 'heavy') {
      liveADI(g, 155, 410, 55, pitch, roll); liveADI(g, 865, 410, 55, pitch, roll);
      const S = P.sys || {}, n = Math.min(4, S.engines || P.ac.engines || 2);
      g.fillStyle = '#000'; g.fillRect(420, 330, 184, 140); g.fillStyle = '#3cff7a'; g.font = '16px monospace';
      for (let i = 0; i < n; i++) { const out = i < (S.engOut || 0); g.fillStyle = out ? '#ff5050' : '#3cff7a'; g.fillText('N1 ' + (i + 1) + '  ' + (out ? ' OUT' : (60 + 40 * sp).toFixed(1)), 430, 352 + i * 22); }
      g.fillStyle = '#3cff7a'; g.fillText('FF ' + ((P._fuelRate || 0) * 3600 * 100).toFixed(1) + ' %/H', 430, 352 + n * 22);
    }
  }
  function P_HAS_TGP(f) { const r = f.plane.ac.role; return f.plane.ac.tgp !== false && /fighter|attack|strike|bomber|stealth|drone/.test(r); }

  // ---------- per-frame update and clicks ----------
  W.Pit = {
    current(f) { const ud = f.plane && f.plane.model.userData; return f.camMode === 1 && ud && ud.genPit && ud.genPit.visible ? ud.genPit.userData.pit : null; },
    update(f, dt) {
      const pit = this.current(f); if (!pit) return;
      pit.t -= dt; if (pit.t > 0) return; pit.t = 0.2;
      const g = pit.cv.getContext('2d');
      RECTS[pit.kind].forEach((r, i) => { try { PAGE[PAGES[pit.pages[i]]](g, f, r[0], r[1], r[2], r[3]); } catch (e) { /* page not drawable yet */ } });
      try { instruments(g, f, pit.kind); } catch (e) { /* not ready */ }
      pit.live.needsUpdate = true;
      const P = f.plane, S = P.sys || {};
      pit.sw.forEach(m => {
        const d = m.userData.sw, st = d.act === 'gear' ? P.gear : d.act === 'flaps' ? P.flaps > 0 : d.act === 'hook' ? P.hook : d.act === 'radar' ? !!f.radarOn : d.act === 'fire' ? !!S.fire : d.act === 'cm' ? (f.cm && (f.cm.flares > 0 || f.cm.chaff > 0)) : false;
        if (st !== d.state) { d.state = st; const c = label(d.label, st, d.act === 'fire'); d.canvas.getContext('2d').drawImage(c, 0, 0); d.tex.needsUpdate = true; }
      });
    },
    click(f, nx, ny) {
      const pit = this.current(f); if (!pit) return false;
      const rc = this._rc || (this._rc = new T.Raycaster());
      rc.setFromCamera(new T.Vector2(nx, ny), f.camera);
      f.plane.model.updateMatrixWorld(true);
      const hit = rc.intersectObjects(pit.sw.concat([pit.pan]), false)[0];
      if (!hit) return false;
      const sw = hit.object.userData.sw, I = f.app.input;
      if (sw) {
        W.audio.clunk();
        if (sw.act === 'radar') W.EW.toggleRadar(f);
        else if (sw.act === 'fire') W.Damage.fireHandle(f);
        else if (sw.act === 'cm') W.EW.dropDecoys(f, f.plane, 'both');
        else { I.actions = I.actions || new Set(); f.pendingAct = sw.act; }
        return true;
      }
      if (hit.uv) {
        const px = hit.uv.x * 1024, py = (1 - hit.uv.y) * 512;
        const i = RECTS[pit.kind].findIndex(r => px >= r[0] - 10 && px <= r[0] + r[2] + 10 && py >= r[1] - 10 && py <= r[1] + r[3] + 10);
        if (i >= 0) { const r = RECTS[pit.kind][i]; pit.pages[i] = (pit.pages[i] + (px < r[0] + r[2] / 2 ? PAGES.length - 1 : 1)) % PAGES.length; pit.t = 0; W.audio.blip(1500, 0.03, 0.06); return true; }
      }
      return false;
    }
  };
  // a left click in the cockpit view on a switch or display works it instead of firing the gun
  window.addEventListener('mousedown', e => {
    const f = W.app && W.app.flight; if (!f || !f.running || f.paused || e.button !== 0) return;
    const L = !!document.pointerLockElement; // captured mouse: click what is in the middle of the view
    if (W.Pit.click(f, L ? 0 : (e.clientX / window.innerWidth) * 2 - 1, L ? 0 : -(e.clientY / window.innerHeight) * 2 + 1)) { e.stopImmediatePropagation(); }
  }, true);
})();

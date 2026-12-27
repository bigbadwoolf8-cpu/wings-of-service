// Interactive generic cockpits: live multi-function displays (radar, RWR, threat map, stores,
// systems) and switches that can be clicked with the mouse in the cockpit view.
'use strict';
(function () {
  const W = window.WOS, T = THREE;
  const D2R = Math.PI / 180, R2D = 180 / Math.PI;
  const PAGES = ['RADAR', 'RWR', 'MAP', 'SMS', 'SYS'];
  // MFD rectangles on the 1024 x 512 panel texture, per cockpit kind
  const RECTS = { jet: [[40, 120, 260, 230], [382, 140, 260, 250], [724, 120, 260, 230]], heavy: [[60, 110, 190, 190], [270, 110, 190, 190], [560, 110, 190, 190], [770, 110, 190, 190]], trainer: [] };
  const START = { jet: [0, 2, 4], heavy: [2, 0, 4, 3], trainer: [] };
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

  // ---------- per-frame update and clicks ----------
  W.Pit = {
    current(f) { const ud = f.plane && f.plane.model.userData; return f.camMode === 1 && ud && ud.genPit && ud.genPit.visible ? ud.genPit.userData.pit : null; },
    update(f, dt) {
      const pit = this.current(f); if (!pit) return;
      pit.t -= dt; if (pit.t > 0) return; pit.t = 0.2;
      const g = pit.cv.getContext('2d');
      RECTS[pit.kind].forEach((r, i) => { try { PAGE[PAGES[pit.pages[i]]](g, f, r[0], r[1], r[2], r[3]); } catch (e) { /* page not drawable yet */ } });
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

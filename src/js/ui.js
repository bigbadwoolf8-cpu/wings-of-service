// Menus and career screens.
'use strict';
(function () {
  const W = window.WOS;
  const T = THREE;
  const C = () => W.Career;
  const esc = s => String(s === undefined || s === null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const fmtDate = t => new Date(t).toLocaleString(undefined, { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
  const bar = (label, v, cls) => '<div class="bar"><span>' + label + '</span><div class="track"><div class="fill ' + (cls || '') + '" style="width:' + Math.max(0, Math.min(100, v)) + '%"></div></div><b>' + Math.round(v) + '</b></div>';
  // flags of the fictional nations
  const FLAGS = {
    US: '<svg viewBox="0 0 30 20"><rect width="30" height="20" fill="#FFFFFF"/><rect width="30" height="6.7" fill="#1B2A4A"/><rect y="6.7" width="30" height="6.6" fill="#D4AF37"/><polygon points="4,1.2 4.7,3.2 6.8,3.2 5.1,4.4 5.8,6.4 4,5.2 2.2,6.4 2.9,4.4 1.2,3.2 3.3,3.2" fill="#D4AF37"/><circle cx="15" cy="10" r="3.2" fill="#D4AF37"/><circle cx="15" cy="10" r="5.4" fill="none" stroke="#D4AF37" stroke-width="0.6"/></svg>',
    IN: '<svg viewBox="0 0 30 20"><rect width="30" height="20" fill="#0F4C3A"/><polygon points="30,0 30,20 0,20" fill="#008080"/><line x1="-1" y1="21" x2="31" y2="-1" stroke="#FFFFFF" stroke-width="3"/><circle cx="15" cy="10" r="3.4" fill="#FFFFFF"/><polygon points="15,7.6 17.6,11.6 15,10.6 12.4,11.6" fill="#E5A93C"/></svg>',
    UK: '<svg viewBox="0 0 30 20"><rect width="30" height="20" fill="#8B0000"/><rect x="8" width="6" height="20" fill="#D4AF37"/><rect y="7" width="30" height="6" fill="#D4AF37"/><rect x="9" width="4" height="20" fill="#111111"/><rect y="8" width="30" height="4" fill="#111111"/></svg>',
    RU: '<svg viewBox="0 0 30 20"><rect width="30" height="20" fill="#990000"/><rect y="13.3" width="30" height="6.7" fill="#22252A"/><polygon points="6,2 7,5 10,5 7.6,6.8 8.5,9.8 6,8 3.5,9.8 4.4,6.8 2,5 5,5" fill="#E5B22E"/></svg>'
  };
  const flag = n => '<span class="flag">' + FLAGS[n.id] + '</span>';
  const statusBadge = a => a.status === 'retired' ? '<span class="tag ret">retired type</span>' : a.status === 'retiring' ? '<span class="tag">retiring</span>' : a.status === 'arriving' ? '<span class="tag new">entering service</span>' : '';
  const QUIRK_TXT = { lowFly: 'flew below the floor', bingo: 'landed below bingo fuel', overG: 'over-stressed the airframe', stall: 'stalled', hardLand: 'hard landing', bolter: 'bolters / wave-offs', overspeed: 'exceeded the speed limit', crash: 'crashed' };
  const ROLE_TXT = { fighter: 'Fighter', strike: 'Strike', attack: 'Ground attack', bomber: 'Bomber', stealth: 'Stealth strike', recon: 'Reconnaissance', tanker: 'Tanker', transport: 'Airlift', awacs: 'Airborne early warning', ew: 'Electronic warfare', maritime: 'Maritime patrol', drone: 'Remotely piloted aircraft', trainer: 'Instructor', interceptor: 'Interceptor' };
  W.ROLE_TXT = ROLE_TXT;

  class Preview {
    constructor(host, ac, insignia) {
      this.canvas = document.createElement('canvas'); this.canvas.className = 'preview'; host.appendChild(this.canvas);
      this.r = new T.WebGLRenderer({ canvas: this.canvas, antialias: true, alpha: true });
      this.r.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
      this.scene = new T.Scene(); this.scene.environment = W.makeEnv(this.r, false);
      this.scene.add(new T.HemisphereLight(0xdde8ff, 0x445566, 1.0));
      const d = new T.DirectionalLight(0xffffff, 1.1); d.position.set(3, 5, 2); this.scene.add(d);
      if (W.Livery) { W.Livery.low = false; W.Livery.next = Object.assign({ slot: 1 }, W.paintFor ? W.paintFor() : {}); }
      this.model = W.buildAircraft(ac, insignia);
      if (this.model.userData.gear) this.model.userData.gear.visible = true;
      this.scene.add(this.model);
      const L = this.model.userData.length || 15;
      this.cam = new T.PerspectiveCamera(30, 2, 0.5, 2000);
      this.cam.position.set(L * 1.25, L * 0.45, L * 1.25); this.cam.lookAt(0, 0, 0);
      this.alive = true; this.t = 0;
      { let drag = null; this.canvas.addEventListener('pointerdown', e => { drag = e.clientX; this.spin = false; }); window.addEventListener('pointerup', () => { drag = null; }); this.canvas.addEventListener('pointermove', e => { if (drag !== null) { this.t += (e.clientX - drag) * 0.01; drag = e.clientX; } }); }
      const loop = () => { if (!this.alive) return; requestAnimationFrame(loop); const w = this.canvas.clientWidth, h = this.canvas.clientHeight; if (w && (this.canvas.width !== w || this.canvas.height !== h)) { this.r.setSize(w, h, false); this.cam.aspect = w / h; this.cam.updateProjectionMatrix(); } if (this.spin !== false) this.t += 0.008; this.model.rotation.y = this.t; this.r.render(this.scene, this.cam); };
      loop();
    }
    dispose() { this.alive = false; this.r.dispose(); this.r.forceContextLoss && this.r.forceContextLoss(); }
  }


  // ---------------- gamepad menu navigation ----------------
  // D-pad / left stick move between buttons, A selects, B goes back, right stick scrolls, LB/RB change sliders and lists.
  class PadNav {
    constructor(app) { this.app = app; this.prev = []; this.rep = 0; this.dir = null; this.focus = null; this.loop = this.loop.bind(this); requestAnimationFrame(this.loop); }
    container() {
      const pause = document.getElementById('pause');
      if (!pause.classList.contains('hidden')) return pause;
      const sc = document.getElementById('screens');
      if (!sc.classList.contains('hidden')) return sc;
      return null;
    }
    items(root) {
      return Array.from(root.querySelectorAll('button:not([disabled]), select, input, .pick, .card.check, .card.pylon, [data-brief], [data-m]')).filter(e => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0 && getComputedStyle(e).visibility !== 'hidden'; });
    }
    setFocus(el) {
      if (this.focus) this.focus.classList.remove('padfocus');
      this.focus = el;
      if (el) { el.classList.add('padfocus'); if (el.focus && el.tagName !== 'INPUT') el.focus({ preventScroll: true }); el.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); }
    }
    move(dx, dy) {
      const root = this.container(); if (!root) return;
      const list = this.items(root); if (!list.length) return;
      if (!this.focus || !root.contains(this.focus) || list.indexOf(this.focus) < 0) { this.setFocus(list.find(e => e.classList.contains('primary')) || list[0]); return; }
      const f = this.focus;
      if (f.type === 'range' && dx) { f.value = +f.value + dx * (+f.step || 1) * 2; f.dispatchEvent(new Event('input', { bubbles: true })); return; }
      const a = f.getBoundingClientRect(), ax = a.left + a.width / 2, ay = a.top + a.height / 2;
      let best = null, bs = 1e9;
      list.forEach(e => {
        if (e === f) return;
        const r = e.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2;
        const px = (x - ax) * dx + (y - ay) * dy; if (px <= 2) return;
        const ortho = Math.abs(dx ? y - ay : x - ax);
        const sc = px + ortho * 2.5; if (sc < bs) { bs = sc; best = e; }
      });
      if (best) this.setFocus(best);
    }
    activate() {
      const f = this.focus; if (!f || !document.body.contains(f)) { this.move(0, 1); return; }
      if (f.tagName === 'SELECT') { f.selectedIndex = (f.selectedIndex + 1) % f.options.length; f.dispatchEvent(new Event('change', { bubbles: true })); return; }
      if (f.tagName === 'INPUT' && f.type === 'text') { f.focus(); W.toast('Type with the keyboard, then press Down on the pad'); return; }
      if (f.tagName === 'INPUT' && f.type === 'range') return;
      f.click();
      W.audio.blip(900, 0.05, 0.06);
      setTimeout(() => { if (!document.body.contains(this.focus)) { this.focus = null; this.move(0, 1); } }, 80);
    }
    back() {
      const root = this.container(); if (!root) return;
      const b = root.querySelector('#back, #leave, #p-res, #save') || Array.from(root.querySelectorAll('button')).find(x => /^back$/i.test(x.textContent.trim()));
      if (b) { b.click(); setTimeout(() => { this.focus = null; this.move(0, 1); }, 80); }
    }
    loop() {
      requestAnimationFrame(this.loop);
      const pads = this.app.input.pads().filter(p => p.mapping === 'standard');
      const root = this.container();
      const p = pads[0];
      if (!p || !root) { this.prev = []; return; }
      // while a control is being bound, presses belong to the binding, not to menu navigation
      if (W.bindingInput) { this.prev = p.buttons.map(b => b.pressed); this.dir = null; return; }
      const flight = this.app.flight;
      const inMenu = !(flight && flight.running && !flight.paused && document.getElementById('pause').classList.contains('hidden'));
      if (!inMenu) { this.prev = p.buttons.map(b => b.pressed); return; }
      const btn = i => p.buttons[i] && p.buttons[i].pressed, edge = i => btn(i) && !this.prev[i];
      const ax = p.axes[0] || 0, ay = p.axes[1] || 0;
      let dx = btn(15) || ax > 0.6 ? 1 : btn(14) || ax < -0.6 ? -1 : 0, dy = btn(13) || ay > 0.6 ? 1 : btn(12) || ay < -0.6 ? -1 : 0;
      const d = dx + ',' + dy, now = performance.now();
      if ((dx || dy) && (d !== this.dir || now > this.rep)) { this.move(dx, dx ? 0 : dy); this.rep = now + (d !== this.dir ? 380 : 140); document.body.classList.add('padmode'); }
      this.dir = (dx || dy) ? d : null;
      if (edge(0)) this.activate();
      if (edge(1)) this.back();
      if (edge(4) || edge(5)) { const f = this.focus; if (f && (f.tagName === 'SELECT' || f.type === 'range')) { if (f.tagName === 'SELECT') { f.selectedIndex = (f.selectedIndex + (edge(5) ? 1 : f.options.length - 1)) % f.options.length; f.dispatchEvent(new Event('change', { bubbles: true })); } else { f.value = +f.value + (edge(5) ? 1 : -1) * (+f.step || 1) * 2; f.dispatchEvent(new Event('input', { bubbles: true })); } } }
      const ry = p.axes[3] || 0; if (Math.abs(ry) > 0.2) { const sc = document.getElementById('screens'); sc.scrollTop += ry * 18; }
      this.prev = p.buttons.map(b => b.pressed);
    }
  }
  W.PadNav = PadNav;
  window.addEventListener('mousemove', () => document.body.classList.remove('padmode'));

  // the game's logo: metallic lettering with wings either side of "OF"
  W.logoHTML = () => '<div class="logo"><span class="w1">WINGS</span><span class="w2"><i></i>OF<i class="r"></i></span><span class="w3">SERVICE</span></div>';
  // short drop-down lists become rows of buttons (the select stays, hidden, so the settings code is unchanged)
  function segmentize(root) {
    root.querySelectorAll('select').forEach(sel => {
      if (sel.dataset.noseg !== undefined || sel.closest('.joygrid') || sel.options.length < 2 || sel.options.length > 4) return;
      const opts = Array.from(sel.options); if (opts.some(o => o.textContent.length > 18)) return;
      const seg = document.createElement('div'); seg.className = 'seg';
      opts.forEach(o => { const b = document.createElement('button'); b.type = 'button'; b.textContent = o.dataset.short || o.textContent; b.dataset.v = o.value; b.onclick = () => { sel.value = o.value; sel.dispatchEvent(new Event('change', { bubbles: true })); sync(); }; seg.appendChild(b); });
      const sync = () => seg.querySelectorAll('button').forEach(b => b.classList.toggle('on', b.dataset.v === sel.value));
      sel.addEventListener('change', sync); sel.style.display = 'none'; sel.after(seg); sync();
      // values set by code after the screen is built
      let last = sel.value; const iv = setInterval(() => { if (!sel.isConnected) return clearInterval(iv); if (sel.value !== last) { last = sel.value; sync(); } }, 200);
    });
  }
  class UI {
    constructor(app) { this.app = app; this.root = document.getElementById('screens'); this.previews = []; }
    show(html) {
      setTimeout(() => { const tm = this.root && this.root.querySelector('canvas[data-theatre]'); const st = this.app.state; if (tm && W.drawTheatreMap && st && st.squadron && st.squadron.campaign) W.drawTheatreMap(tm, st.squadron.campaign); }, 0);
      this.previews.forEach(p => p.dispose()); this.previews = [];
      this.root.classList.remove('hidden');
      this.root.innerHTML = '<div class="screen">' + html + '</div>';
      this.root.scrollTop = 0;
      if (this.bg) this.root.dataset.bg = this.bg; else delete this.root.dataset.bg;
      this.bg = null;
      segmentize(this.root);
      return this.root.firstChild;
    }
    hide() { this.previews.forEach(p => p.dispose()); this.previews = []; this.root.classList.add('hidden'); this.root.innerHTML = ''; }
    on(sel, fn) { this.root.querySelectorAll(sel).forEach(e => e.addEventListener('click', ev => fn(ev, e))); }
    preview(sel, ac) { const host = this.root.querySelector(sel); if (host) this.previews.push(new Preview(host, ac, this.app.state ? W.NATIONS[this.app.state.nation].insignia : null)); }

    // ---------------- title ----------------
    async title() {
      const saves = await Promise.all([1, 2, 3].map(i => W.Saves.load(i)));
      const latest = saves.filter(Boolean).sort((a, b) => b.saved - a.saved)[0];
      const ver = 'Version 4.4';
      let pilot = '';
      if (latest) {
        const n = W.NATIONS[latest.nation], br = n && n.branches[latest.branch];
        const where = latest.status === 'squadron' && latest.assignment ? latest.assignment.squadron : latest.status === 'ground' ? 'Ground duty' : 'Flight training';
        pilot = '<div class="pilotcard"><b>Pilot: ' + esc(C().displayName(latest)) + '</b>' + esc(br ? br.name : '') + '<br>' + esc(where) + (latest.callsign ? ' · call sign ' + esc(latest.callsign) : '') + '<br>Flight hours ' + (latest.hours || 0).toFixed(1) + ' · sorties ' + (latest.sorties || 0) + '</div>';
      }
      this.bg = 'title';
      this.show(`
        <div class="title2"><div>
          <div class="head">${W.logoHTML()}<div class="logo-sub">A military pilot career</div><div class="logo-ver">${ver} // Windows PC</div></div>
          <div class="menu2">
            ${latest ? '<button class="btn main" id="cont">Continue career<small>' + esc(C().displayName(latest)) + '</small></button>' : ''}
            <button class="btn" id="new">New career<small>Enlist, train, earn your wings</small></button>
            <button class="btn" id="load">Load career</button>
            <button class="btn" id="free">Free roam<small>Any aircraft, no objectives</small></button>
            <button class="btn" id="mp">Multiplayer<small>LAN co-op and dogfights</small></button>
            <div class="split"><button class="btn" id="settings">Settings</button><button class="btn" id="controls">Controls</button></div>
            <div class="split"><button class="btn" id="ach">Achievements<small>${W.Achv ? W.Achv.count() + ' of ' + W.Achv.list.length : ''}</small></button><button class="btn" id="credits">Credits</button></div>
            <div class="split"><button class="btn" id="dev">Developer mode</button><button class="btn" id="quit">Quit to desktop</button></div>
          </div></div>
          ${pilot}
          <div id="updbox"></div>
        </div>
        <div class="titlefoot"><span class="hint">Keyboard, mouse, gamepad and flight stick · F11 full screen</span><br>A work of fiction: its nations and services are invented and not affiliated with or endorsed by any real country or armed force.</div>`);
      this.on('#cont', () => this.app.open(latest));
      this.on('#new', () => this.slots(true));
      this.on('#load', () => this.slots(false));
      this.on('#settings', () => this.settings(() => this.title()));
      this.on('#controls', () => this.controls(() => this.title()));
      this.on('#free', () => this.freeRoam());
      this.on('#credits', () => this.credits());
      this.on('#dev', () => this.devMode());
      this.on('#ach', () => this.achievements(() => this.title()));
      this.on('#mp', () => W.Net ? W.Net.lobby(this) : W.toast('Multiplayer is not available'));
      this.updateBox();
      this.on('#quit', () => { if (window.wosAPI) window.wosAPI.quit(); else window.close(); });
    }
    achievements(back) {
      this.bg = 'brief';
      this.show('<div class="topbar"><h2>Achievements <span class="muted small">' + W.Achv.count() + ' of ' + W.Achv.list.length + '</span></h2><div class="row"><button class="btn ghost sm" id="back">Back</button></div></div>' + W.Achv.html(esc) + '<p class="small muted">Aircraft shot down in all careers: ' + (W.Achv.stats.airKills || 0) + '</p>');
      this.on('#back', back);
    }
    // a newer release on GitHub: offer to download and install it
    async updateBox() {
      const box = this.root.querySelector('#updbox'); const S = this.app.settings;
      if (!box || !window.wosAPI || !window.wosAPI.updateCheck || S.updates === 'off') return;
      if (!W._upd) { try { W._upd = await window.wosAPI.updateCheck(); } catch (e) { W._upd = { error: String(e) }; } }
      const u = W._upd; if (!u || !u.newer || !this.root.querySelector('#updbox')) return;
      box.innerHTML = '<div class="pilotcard"><b>Update available: ' + esc(u.latest) + '</b>You have ' + esc(u.current) + '.' + (u.size ? ' Download ' + Math.round(u.size / 1048576) + ' MB.' : '') + '<br><button class="btn primary sm" id="upd-go">Download and install</button> <button class="btn ghost sm" id="upd-notes">What is new</button><div class="small muted" id="upd-p"></div></div>';
      box.querySelector('#upd-notes').onclick = () => window.wosAPI.open(u.page);
      box.querySelector('#upd-go').onclick = async () => {
        const pp = box.querySelector('#upd-p'); pp.textContent = 'Downloading…';
        window.wosAPI.onUpdateProgress(k => { pp.textContent = 'Downloading… ' + Math.round(k * 100) + '%'; });
        const file = await window.wosAPI.updateGet(u.url);
        if (!file) { pp.textContent = 'The download failed. Try again later.'; return; }
        pp.textContent = 'Starting the installer. The game will close; your careers and settings are kept.';
        setTimeout(() => window.wosAPI.updateRun(file), 1200);
      };
    }
    async slots(isNew) {
      const saves = await Promise.all([1, 2, 3].map(i => W.Saves.load(i)));
      const card = (s, i) => {
        if (!s) return '<div class="card slot"><h3>Slot ' + i + '</h3><p class="muted">Empty</p><button class="btn primary" data-new="' + i + '">Start a career here</button></div>';
        const n = W.NATIONS[s.nation], b = n.branches[s.branch];
        const status = s.status === 'training' ? 'In flight training · ' + s.syllabus.filter(e => e.passed).length + '/' + s.syllabus.length + ' sorties passed' : s.status === 'ground' ? 'Ground duty: ' + esc(s.ground.role) : 'Flying the ' + esc(W.AC[s.assignment.acId].name);
        return '<div class="card slot"><h3>Slot ' + i + '</h3><p>' + flag(n) + ' <b>' + esc(C().displayName(s)) + '</b></p><p class="muted">' + esc(b.name) + '<br>' + status + '<br>Saved ' + fmtDate(s.saved) + '</p><div class="row"><button class="btn primary" data-play="' + i + '">Play</button>' + (isNew ? '<button class="btn" data-over="' + i + '">Overwrite</button>' : '') + '<button class="btn ghost danger" data-del="' + i + '">Delete</button></div></div>';
      };
      this.show('<h2>' + (isNew ? 'New career: choose a save slot' : 'Load career') + '</h2><div class="grid3">' + saves.map((s, i) => card(s, i + 1)).join('') + '</div><div class="row"><button class="btn ghost" id="back">Back</button></div>');
      this.on('#back', () => this.title());
      this.on('[data-new]', (e, b) => this.enlist(+b.dataset.new));
      this.on('[data-over]', (e, b) => { if (confirm('Overwrite this career? It cannot be undone.')) this.enlist(+b.dataset.over); });
      this.on('[data-play]', (e, b) => this.app.open(saves[+b.dataset.play - 1]));
      this.on('[data-del]', async (e, b) => { if (confirm('Delete this career permanently?')) { await W.Saves.remove(+b.dataset.del); this.slots(isNew); } });
    }

    // ---------------- enlistment ----------------
    enlist(slot) {
      const sel = { nation: 'US', branch: 'airforce', name: '', diff: this.app.settings.difficulty || 'standard', jetOnly: false, t7: true };
      const render = () => {
        const n = W.NATIONS[sel.nation];
        const br = id => {
          const b = n.branches[id];
          const ac = b.aircraft.map(x => W.AC[x]);
          return '<div class="card pick ' + (sel.branch === id ? 'sel' : '') + '" data-branch="' + id + '"><h3>' + (id === 'navy' ? '⚓ ' : '✈ ') + esc(b.name) + '</h3>' +
            '<p class="muted">Pipeline: ' + b.phases.map(p => esc(p.name) + ' (' + esc(W.AC[p.trainer].name) + ')').join(' → ') + (b.carrier ? ' → carrier qualification aboard ' + esc(b.carrier.name) : '') + '</p>' +
            '<p class="small">Possible assignments: ' + ac.map(a => esc(a.name) + (a.status === 'retired' ? '*' : '')).join(', ') + '</p>' +
            (ac.some(a => a.status === 'retired') ? '<p class="small muted">* retired type kept as a rare special-selection slot</p>' : '') + '</div>';
        };
        this.show(`
          <h2>Enlistment</h2>
          <div class="form">
            <label>Your name (as it will appear in game)<input id="nm" maxlength="24" value="${esc(sel.name)}" placeholder="e.g. Salil Bhat"></label>
          </div>
          <h3>Choose your nation</h3>
          <div class="grid4">${Object.values(W.NATIONS).map(x => '<div class="card pick ' + (sel.nation === x.id ? 'sel' : '') + '" data-nation="' + x.id + '"' + ((W.LIVERY && W.LIVERY[x.insignia] && W.LIVERY[x.insignia].ui) ? ' style="border-top:3px solid ' + W.LIVERY[x.insignia].ui.accent + ';background:linear-gradient(180deg,' + W.LIVERY[x.insignia].ui.bg + 'cc,transparent 70%)"' : '') + '>' + flag(x) + '<h3>' + esc(x.name) + '</h3><p class="muted small">' + esc(x.branches.navy.name) + '<br>' + esc(x.branches.airforce.name) + '</p>' + ((W.LIVERY && W.LIVERY[x.insignia]) ? '<p class="small" style="font-style:italic;opacity:.85">' + esc(W.LIVERY[x.insignia].lore) + '</p>' : '') + '</div>').join('')}</div>
          <h3>Choose your service</h3>
          <div class="grid2">${br('navy')}${br('airforce')}</div>
          <div class="form row">
            <label class="chk"><input type="checkbox" id="jetonly" ${sel.jetOnly ? 'checked' : ''}> Jet-only training: fly every stage in the advanced jet trainer</label>
            ${sel.nation === 'US' && sel.branch === 'airforce' ? '<label class="chk"><input type="checkbox" id="t7" ' + (sel.t7 ? 'checked' : '') + '> Advanced stage in the T-7A Red Hawk (replacing the T-38C)</label>' : ''}
            <label>Difficulty <select id="diff"><option value="standard" ${sel.diff === 'standard' ? 'selected' : ''}>Standard (pass mark 60)</option><option value="realistic" ${sel.diff === 'realistic' ? 'selected' : ''}>Realistic (pass mark 66)</option></select></label>
          </div>
          <div class="note">Training is graded on every sortie. Four downs, three failures of the same sortie or three crashes send you to a Progress Review Board, and you will be moved to ground duties. Good work on the ground can earn a second chance.</div>
          <div class="row"><button class="btn ghost" id="back">Back</button><button class="btn primary" id="go">Report for training</button></div>`);
        const nm = this.root.querySelector('#nm');
        nm.addEventListener('input', () => { sel.name = nm.value; });
        this.root.querySelector('#diff').addEventListener('change', e => { sel.diff = e.target.value; });
        this.root.querySelector('#jetonly').addEventListener('change', e => { sel.jetOnly = e.target.checked; });
        const t7 = this.root.querySelector('#t7'); if (t7) t7.addEventListener('change', e => { sel.t7 = e.target.checked; });
        this.on('[data-nation]', (e, el) => { sel.name = nm.value; sel.nation = el.dataset.nation; render(); });
        this.on('[data-branch]', (e, el) => { sel.name = nm.value; sel.branch = el.dataset.branch; render(); });
        this.on('#back', () => this.slots(true));
        this.on('#go', async () => {
          const name = (nm.value || '').trim().replace(/\s+/g, ' ');
          if (name.length < 2) { W.toast('Enter a name of at least 2 characters'); nm.focus(); return; }
          const s = C().create(slot, name, sel.nation, sel.branch, sel.diff);
          s.jetOnly = sel.jetOnly; s.t7 = sel.nation === 'US' && sel.branch === 'airforce' && sel.t7;
          this.app.settings.difficulty = sel.diff;
          await W.Saves.save(s);
          this.app.open(s);
        });
      };
      render();
    }

    profileCard(s) {
      const n = W.NATIONS[s.nation], b = n.branches[s.branch], t = C().traits(s);
      return '<div class="card profile">' + flag(n) + '<h2>' + esc(C().displayName(s)) + '</h2><p class="muted">' + esc(b.name) + '</p>' +
        '<div class="stats"><div><b>' + s.sorties + '</b><span>sorties</span></div><div><b>' + s.hours.toFixed(1) + '</b><span>flight hours</span></div><div><b>' + s.downs + '</b><span>downs</span></div><div><b>' + s.crashes + '</b><span>crashes</span></div></div>' +
        (s.sorties ? bar('Precision', t.precision) + bar('Smoothness', t.smoothness) + bar('Aggression', t.aggression, 'amber') + bar('Safety', t.safety) : '<p class="muted small">Your flying style will be measured from your first sortie.</p>') + '</div>';
    }
    logCard(s) { return '<div class="card log"><h3>Logbook</h3>' + s.log.slice(0, 12).map(l => '<p class="small"><span class="muted">' + fmtDate(l.t) + '</span><br>' + esc(l.text) + '</p>').join('') + '</div>'; }

    // ---------------- training hub ----------------
    trainingHub(s) {
      const b = C().branch(s), next = C().nextExercise(s);
      const limit = s.retestUsed ? 2 : 4;
      const phases = b.phases.map(p => {
        const rows = s.syllabus.filter(e => e.phase === p.key).map(e => {
          const d = W.SYLLABUS.find(x => x.id === e.id);
          const isNext = next && next.id === e.id;
          const ac = W.AC[W.exerciseAircraft(e.id, b, W.NATIONS[s.nation], s)];
          return '<div class="ex ' + (e.passed ? 'passed' : isNext ? 'next' : 'locked') + '"><span class="ico">' + (e.passed ? '✓' : isNext ? '▶' : '·') + '</span><div class="grow"><b>' + esc(d.name) + '</b><br><span class="muted small">' + esc(ac.name) + (e.attempts ? ' · ' + e.attempts + ' attempt' + (e.attempts > 1 ? 's' : '') : '') + (e.fails ? ' · ' + e.fails + ' down' + (e.fails > 1 ? 's' : '') : '') + '</span></div><span class="score">' + (e.best !== null ? e.best : '') + '</span>' + (isNext ? '<button class="btn primary sm" data-brief="' + e.id + '">Brief</button>' : e.passed ? '<button class="btn sm ghost" data-brief="' + e.id + '">Re-fly</button>' : '') + '</div>';
        }).join('');
        return rows ? '<div class="phase"><h3>' + esc(p.name) + ' <span class="muted small">· ' + esc(p.base) + '</span></h3>' + rows + '</div>' : '';
      }).join('');
      this.bg = 'training';
      this.show(`
        <div class="topbar"><h2>Flight training</h2><div class="row"><button class="btn ghost sm" id="settings">Settings</button><button class="btn ghost sm" id="paint">Paint shop</button><button class="btn ghost sm" id="controls">Controls</button><button class="btn ghost sm" id="quit">Save and exit to title</button></div></div>
        <div class="cols"><div class="col-l">${this.profileCard(s)}
          <div class="card"><h3>Standing</h3><p>Downs: <b class="${s.downs >= limit - 1 ? 'warn' : ''}">${s.downs} / ${limit}</b> before a review board.</p><p>Current training score: <b>${C().trainingScore(s)}</b></p>${s.retestUsed ? '<p class="warn small">Second chance: one more board ends your flying career.</p>' : ''}</div>
          ${this.logCard(s)}</div>
        <div class="col-r"><div class="card syllabus"><h3>Syllabus</h3>${phases}</div></div></div>`);
      this.on('[data-brief]', (e, el) => this.briefExercise(s, el.dataset.brief));
      this.on('#settings', () => this.settings(() => this.trainingHub(s)));
      this.on('#controls', () => this.controls(() => this.trainingHub(s)));
      this.on('#quit', async () => { await W.Saves.save(s); this.app.state = null; this.title(); });
    }
    briefExercise(s, exId) {
      const b = C().branch(s), n = W.NATIONS[s.nation];
      const d = W.SYLLABUS.find(x => x.id === exId), ac = W.AC[W.exerciseAircraft(exId, b, n, s)];
      const ph = b.phases.find(p => p.key === s.syllabus.find(e => e.id === exId).phase) || b.phases[b.phases.length - 1];
      this.bg = 'training';
      this.show(`
        <div class="brief">
          <p class="muted">${esc(ph.base)} · ${esc(ph.name)}</p>
          <h2>${esc(d.name)}</h2>
          <div class="cols"><div class="col-l">
            <div class="card"><h3>Mission</h3><p>${esc(d.brief)}</p><h3>Instructor's notes</h3><ul>${d.tips.map(t => '<li>' + esc(t) + '</li>').join('')}</ul>
            ${d.carrier ? '<p class="muted small">Ship: ' + esc(b.carrier.name) + ' (' + ({ catobar: 'catapult launch, arrested recovery', stobar: 'ski-jump launch, arrested recovery', stovl: 'ski-jump launch, vertical landing' }[b.carrier.type]) + ')</p>' : ''}
            ${d.night ? '<p class="warn small">Night sortie.</p>' : ''}</div>
            ${this.keyCard()}
          </div><div class="col-r"><div class="card"><h3>Aircraft</h3><div class="pv" id="pv"></div><p><b>${esc(ac.name)}</b></p><p class="muted small">Stall ≈ ${Math.round(ac.vs * 1.94)} kt clean · max ≈ ${Math.round(ac.vmax * 1.94)} kt at sea level · ${ac.g} G limit${ac.ab ? ' · afterburner' : ''}${ac.stovl ? ' · STOVL' : ''}</p></div></div></div>
          <div class="row"><button class="btn ghost" id="back">Back</button><button class="btn primary big" id="fly">Fly the sortie</button></div>
        </div>`);
      this.preview('#pv', ac);
      this.on('#back', () => this.trainingHub(s));
      this.on('#fly', () => this.app.flyExercise(s, exId));
    }
    keyCard() {
      const pad = this.app.input.device === 'gamepad' || this.app.input.pads().some(p => p.mapping === 'standard');
      const rows = pad ? [
        ['Pitch / roll', 'Left stick'], ['Rudder', 'Right stick'], ['Throttle', 'RT / LT'], ['Gun · weapon', 'A · B'], ['Flaps · gear', 'X · Y'], ['Brakes · hook', 'LB · RB'],
        ['Launch / release brakes', 'D-pad up'], ['Nozzles (STOVL) / flares and chaff', 'D-pad down'], ['Target · drop load', 'D-pad left · right'], ['Change weapon · comms menu (wingmen, radar, fire handle)', 'L-stick click · R-stick click'], ['Camera · pause', 'View · Menu'], ['Look around (cockpit view)', 'Right stick']
      ] : [
        ['Pitch / roll', 'W S / A D or arrows'], ['Rudder', 'Q / E'], ['Throttle', 'Shift / Ctrl, 1–0, mouse wheel'],
        ['Gear · flaps', 'G · F'], ['Wheel brakes (ground) · speed brake (air)', 'B'], ['Thrust vectoring PSM mode (Su-57, Su-30, Su-35, F-22)', '\\'], ['Night-vision goggles · targeting pod', '; · /'], ['Anti-ice · cold start next step', "' · Home"], ['Swing wings: auto · forward · back (F-14, Tornado, Su-24, Tu-22M3, B-1B, Tu-160)', 'L'], ['Hook · nozzles', 'H · N'], ['Gun · weapon', 'Space / left click · X / right click'], ['Change weapon · target', 'R · T'],
        ['Launch / release brakes', 'C or Enter'], ['Drop load / sonobuoy / photo', 'J'], ['Flares · chaff', 'N (Backspace in STOVL jets) · O'], ['Radar on / silent · fire handle', 'I · Y'], ['Comms menu: wingmen orders, AWACS', 'Tab, then 1–0'], ['Wingmen: attack · engage · rejoin · cover', 'F1 · F2 · F3 · F4'], ['Camera · time compression', 'V · ] and ['], ['Look around · glance left / right', 'Move the mouse (captive mouse) or hold right mouse and drag · Z / C (both: look back)'], ['Clock back / forward 30 min · change weather', ', and . · U'], ['Eject', 'End twice (gamepad: hold Back + Start)'], ['End sortie early (when allowed) · pause', 'K · Esc']
      ];
      return '<div class="card keys"><h3>Controls' + (pad ? ' (gamepad)' : '') + '</h3><table>' + rows.map(r => '<tr><td>' + r[0] + '</td><td>' + r[1] + '</td></tr>').join('') + '</table></div>';
    }

    // ---------------- flight overlays ----------------
    pauseMenu(on, flight) {
      const el = document.getElementById('pause');
      if (!on) { el.classList.add('hidden'); el.innerHTML = ''; return; }
      el.classList.remove('hidden');
      el.innerHTML = '<div class="panel"><h2>Paused</h2><button class="btn primary" id="p-res">Resume</button><button class="btn" id="p-keys">Controls</button><label class="small">Volume <input type="range" id="p-vol" min="0" max="1" step="0.05" value="' + this.app.settings.volume + '"></label>' + (flight.ctx && flight.ctx.canEndEarly && !flight.ended ? '<button class="btn" id="p-end">End sortie now (auto RTB)</button>' : '') + '<button class="btn danger" id="p-abort">Abort sortie (counts as incomplete)</button><div id="p-extra"></div></div>';
      el.querySelector('#p-res').onclick = () => flight.togglePause();
      if (this.app.settings.vr === 'on' && W.XR && !flight.vr) W.XR.supported().then(ok => { const pr = el.querySelector('#p-res'); if (!ok || !pr || el.querySelector('#p-vr')) return; const b = document.createElement('button'); b.className = 'btn'; b.id = 'p-vr'; b.textContent = 'Enter VR'; pr.after(b); b.onclick = () => W.XR.enter(flight); });
      if (flight.vr) { const pr = el.querySelector('#p-res'); const b = document.createElement('button'); b.className = 'btn'; b.textContent = 'Leave VR'; pr.after(b); b.onclick = () => W.XR.exit(flight); }
      el.querySelector('#p-keys').onclick = () => { el.querySelector('#p-extra').innerHTML = this.keyCard(); };
      el.querySelector('#p-vol').oninput = e => { this.app.settings.volume = +e.target.value; W.audio.setVolume(+e.target.value); };
      const pe = el.querySelector('#p-end'); if (pe) pe.onclick = () => { flight.togglePause(); flight.ctx.endEarly(); };
      el.querySelector('#p-abort').onclick = () => { el.classList.add('hidden'); el.innerHTML = ''; flight.paused = false; flight.abort(); };
    }
    flightEnd(r, cont) {
      const el = document.getElementById('pause');
      el.classList.remove('hidden');
      el.innerHTML = '<div class="panel"><h2 class="' + (r.passed ? 'ok' : 'bad') + '">' + (r.passed ? 'SORTIE COMPLETE' : r.crashed ? 'AIRCRAFT LOST' : 'SORTIE FAILED') + '</h2><p>' + esc(r.reason || '') + '</p><p class="bigscore">' + r.score + '</p><button class="btn primary" id="p-cont">Debrief</button>' + (W.Replay && W.app.flight && W.Replay.has(W.app.flight) ? ' <button class="btn" id="p-replay">Watch replay</button>' : '') + '</div>';
      const go = () => { window.removeEventListener('keydown', k); el.classList.add('hidden'); el.innerHTML = ''; cont(); };
      const k = e => { if (e.code === 'Enter' || e.code === 'Space') go(); };
      setTimeout(() => window.addEventListener('keydown', k), 600);
      el.querySelector('#p-cont').onclick = go;
      const rb = el.querySelector('#p-replay');
      if (rb) rb.onclick = () => { window.removeEventListener('keydown', k); el.classList.add('hidden'); el.innerHTML = ''; W.Replay.start(W.app.flight); };
    }

    debrief(s, r, title, msg, next) {
      const q = Object.keys(r.quirks).filter(k => r.quirks[k] > 0).map(k => QUIRK_TXT[k] + (r.quirks[k] > 1 ? ' ×' + r.quirks[k] : ''));
      this.show(`
        <div class="brief">
          <p class="muted">Debrief</p><h2>${esc(title)}</h2>
          <div class="cols"><div class="col-l"><div class="card">
            <p class="bigscore ${r.passed ? 'ok' : 'bad'}">${r.aborted ? '—' : r.score}</p>
            <p class="center">${r.aborted ? 'Incomplete' : r.passed ? 'PASS (pass mark ' + r.passMark + ')' : 'UNSATISFACTORY (pass mark ' + r.passMark + ')'}</p>
            <p class="center muted">${esc(r.reason || '')}</p>
          </div>
          <div class="card"><h3>Grade sheet</h3>${bar('Objectives', r.objective)}${bar('Precision', r.precision)}${bar('Smoothness', r.smoothness)}${bar('Aggression', r.aggression, 'amber')}${bar('Safety', r.safety)}
            <p class="small muted">Score = 45% objectives + 35% precision + 20% safety. Smoothness and aggression shape your call sign.</p></div></div>
          <div class="col-r"><div class="card"><h3>Instructor comments</h3>
            ${r.notes.length ? '<ul>' + r.notes.map(n => '<li>' + esc(n) + '</li>').join('') + '</ul>' : '<p class="muted">No specific comments.</p>'}
            ${q.length ? '<p class="warn">Noted: ' + esc(q.join(', ')) + '.</p>' : '<p class="ok">No safety items noted.</p>'}
            <p>Flight time ${(r.flightTime / 60).toFixed(1)} min${r.shots ? ' · ' + r.hits + ' hits from ' + r.shots + ' rounds/weapons' : ''}${r.kills ? ' · ' + r.kills + ' kills' : ''}</p>
            ${msg ? '<div class="note">' + msg + '</div>' : ''}
          </div></div></div>
          <div class="row"><button class="btn primary big" id="next">Continue</button></div>
        </div>`);
      this.on('#next', next);
    }

    board(s, why, done) {
      const g = s.ground;
      this.show(`
        <div class="brief narrow">
          <p class="muted">Progress Review Board</p>
          <h2>Removed from flight training</h2>
          <div class="card"><p>The board reviewed your record: <b>${esc(why)}</b>.</p>
          <p>Decision: you are removed from the pilot training pipeline${g.permanent ? ' permanently. This was your second board.' : '.'}</p>
          <p>You are reassigned to <b>${esc(g.role)}</b>. The squadrons still need you: you will prepare aircraft and pilots for flight, and represent the base to the public.</p>
          ${g.permanent ? '' : '<p class="note">Strong work on the ground (five or more jobs across at least three duties, averaging 70+) can earn a recommendation from the commanding officer for one more attempt at flight training.</p>'}</div>
          <div class="row"><button class="btn primary" id="ok">Report for ground duty</button></div>
        </div>`);
      this.on('#ok', done);
    }

    // ---------------- ground hub ----------------
    groundHub(s) {
      const g = s.ground, n = W.NATIONS[s.nation], b = n.branches[s.branch];
      const avg = g.scores.length ? Math.round(g.scores.reduce((a, c) => a + c, 0) / g.scores.length) : 0;
      const jobs = Object.keys(W.GROUND_JOBS).map(k => { const j = W.GROUND_JOBS[k]; return '<div class="card job-card"><h3>' + esc(j.name) + '</h3><p class="muted small">' + esc(j.who) + (g.typeCounts[k] ? ' · done ' + g.typeCounts[k] + '×' : '') + '</p><p class="small">' + esc(j.desc) + '</p><button class="btn primary sm" data-job="' + k + '">Start</button></div>'; }).join('');
      this.show(`
        <div class="topbar"><h2>Ground duty · ${esc(g.role)}</h2><div class="row"><button class="btn ghost sm" id="settings">Settings</button><button class="btn ghost sm" id="quit">Save and exit to title</button></div></div>
        ${g.retestOffered && s.status === 'ground' ? '<div class="banner">The commanding officer has recommended you for another attempt at flight training. <button class="btn primary sm" id="retest">Accept and return to training</button></div>' : ''}
        <div class="cols"><div class="col-l">${this.profileCard(s)}
          <div class="card"><h3>Duty record</h3><p>Jobs completed: <b>${g.jobs}</b> · average <b>${avg}</b></p><p class="small muted">${g.permanent ? 'Flight training is closed to you after a second board. You can keep rising through the ground branch.' : 'Recommendation for retraining: five jobs, three or more duty types, recent average 70+.'}</p></div>
          ${this.logCard(s)}</div>
        <div class="col-r"><div class="grid2">${jobs}</div></div></div>`);
      this.on('[data-job]', (e, el) => this.groundJob(s, el.dataset.job));
      this.on('#retest', async () => { C().acceptRetest(s); await W.Saves.save(s); this.trainingHub(s); });
      this.on('#settings', () => this.settings(() => this.groundHub(s)));
      this.on('#quit', async () => { await W.Saves.save(s); this.app.state = null; this.title(); });
    }
    groundJob(s, type) {
      const b = C().branch(s);
      const manned = b.aircraft.filter(id => W.AC[id].role !== 'drone');
      const ac = W.AC[manned[Math.floor(Math.random() * Math.min(5, manned.length))]];
      const weapons = ac.aam ? ['AAM', 'Fuel tank', 'Targeting pod', 'Empty'] : ac.bombs ? ['Guided bomb', 'Fuel tank', 'Empty'] : ['Fuel tank', 'Cargo pod', 'Empty'];
      const host = this.show('<div id="jobhost"></div><div class="row"><button class="btn ghost" id="leave">Leave the job</button></div>');
      this.on('#leave', () => this.groundHub(s));
      W.runGroundJob(type, this.root.querySelector('#jobhost'), { acName: ac.name, base: b.phases[b.phases.length - 1].base, weapons }, async (score, summary) => {
        const res = C().groundJob(s, type, score);
        C().addLog(s, W.GROUND_JOBS[type].name + ': ' + score + '.');
        await W.Saves.save(s);
        this.show('<div class="brief narrow"><p class="muted">Duty report</p><h2>' + esc(W.GROUND_JOBS[type].name) + '</h2><div class="card"><p class="bigscore ' + (score >= 70 ? 'ok' : score >= 50 ? '' : 'bad') + '">' + score + '</p><p>' + esc(summary) + '</p><p class="muted">Duty average: ' + res.avg + '</p>' + (res.offer ? '<div class="banner">Your commanding officer has recommended you for another attempt at flight training.</div>' : '') + '</div><div class="row"><button class="btn primary" id="ok">Back to duty roster</button></div></div>');
        this.on('#ok', () => this.groundHub(s));
      });
    }

    // ---------------- graduation ----------------
    graduation(s) {
      const b = C().branch(s), n = W.NATIONS[s.nation];
      const score = C().trainingScore(s);
      const all = s.classmates.map(c => ({ name: c.name, score: c.score })).concat([{ name: s.name, score, me: true }]).sort((x, y) => y.score - x.score);
      const myRank = all.findIndex(x => x.me) + 1;
      this.show(`
        <div class="brief narrow"><p class="muted">${esc(b.phases[b.phases.length - 1].base)}</p><h2>Graduation day</h2>
        <div class="card"><p>You have completed every sortie in the syllabus. Final class standings:</p>
        <table class="rank">${all.map((c, i) => '<tr class="' + (c.me ? 'me' : '') + '"><td>' + (i + 1) + '</td><td>' + esc(c.name) + '</td><td>' + c.score + '</td></tr>').join('')}</table>
        <p>You finished <b>${W.ord(myRank)} of ${all.length}</b> with a training score of <b>${score}</b>.</p></div>
        <div class="row"><button class="btn primary" id="next">Call sign ceremony</button></div></div>`);
      this.on('#next', () => this.callsignCeremony(s));
    }
    callsignCeremony(s) {
      if (!s.callsign) C().assignCallsign(s);
      const t = C().traits(s);
      this.show(`
        <div class="brief narrow center"><p class="muted">The class has voted. The instructors have spoken.</p>
        <div class="callsign-reveal">"${esc(s.callsign)}"</div>
        <p>${esc(s.name)}, from now on you are <b>${esc(s.callsign)}</b>, because you ${esc(s.callsignWhy)}.</p>
        <div class="card">${bar('Precision', t.precision)}${bar('Smoothness', t.smoothness)}${bar('Aggression', t.aggression, 'amber')}${bar('Safety', t.safety)}</div>
        <div class="row center"><button class="btn primary" id="next">Aircraft selection</button></div></div>`);
      W.audio.init(); W.audio.say('From now on, you are ' + s.callsign, true);
      this.on('#next', () => this.preferences(s));
    }
    preferences(s) {
      const b = C().branch(s);
      if (!s.gradSlots) s.gradSlots = C().makeSlots(s);
      const slots = s.gradSlots, score = C().trainingScore(s), t = C().traits(s);
      const rows = b.aircraft.map(id => { const a = W.AC[id]; const ok = C().meetsReq(a, score, t); return '<tr class="' + (slots[id] ? '' : 'dim') + '"><td><b>' + esc(a.name) + '</b> ' + statusBadge(a) + '<br><span class="muted small">' + esc(ROLE_TXT[a.role]) + ' · ' + esc(a.bases.join(' / ')) + (a.note ? ' · ' + esc(a.note) : '') + '</span></td><td>' + slots[id] + '</td><td class="' + (ok ? 'ok' : 'warn') + '">' + a.minScore + (a.req ? '+' : '') + '</td></tr>'; }).join('');
      const opt = b.aircraft.map(id => '<option value="' + id + '">' + esc(W.AC[id].name) + ' (' + slots[id] + ' slot' + (slots[id] === 1 ? '' : 's') + ')</option>').join('');
      this.show(`
        <div class="brief"><p class="muted">Selection board</p><h2>Rank your preferences</h2>
        <div class="cols"><div class="col-l"><div class="card"><p>Slots available to this class. Students choose in order of class rank. Fighters and special types go to the top of the class, and some types have no slot at all this time.</p>
        <table class="slots"><tr><th>Aircraft</th><th>Slots</th><th>Standard</th></tr>${rows}</table>
        <p class="small muted">Your training score: <b>${score}</b>. "+" means extra requirements on precision or smoothness.</p></div></div>
        <div class="col-r"><div class="card"><h3>Your dream sheet</h3>
          <label>1st choice <select id="p1">${opt}</select></label>
          <label>2nd choice <select id="p2">${opt}</select></label>
          <label>3rd choice <select id="p3">${opt}</select></label>
          <button class="btn primary big" id="go">Submit to the selection board</button></div></div></div></div>`);
      const pref = b.aircraft.slice().sort((x, y) => W.AC[y].pop - W.AC[x].pop);
      ['#p1', '#p2', '#p3'].forEach((q, i) => { this.root.querySelector(q).value = pref[i]; });
      this.on('#go', () => {
        const prefs = ['#p1', '#p2', '#p3'].map(q => this.root.querySelector(q).value).filter((v, i, a) => a.indexOf(v) === i);
        const res = C().draft(s, prefs, slots);
        C().graduate(s, res);
        delete s.gradSlots;
        W.Saves.save(s);
        this.assignment(s, res, prefs);
      });
    }
    assignment(s, res, prefs) {
      const a = W.AC[s.assignment.acId], b = C().branch(s);
      const first = prefs[0] === a.id;
      this.show(`
        <div class="brief"><p class="muted">Winging ceremony</p><h2>${esc(b.wings)} pinned</h2>
        <div class="cols"><div class="col-l"><div class="card"><div class="pv big" id="pv"></div></div></div>
        <div class="col-r"><div class="card"><p class="muted">${esc(C().displayName(s))}, you are assigned to:</p>
          <h2 class="assign">${esc(a.name)}</h2><p>${esc(ROLE_TXT[a.role])} · <b>${esc(s.assignment.squadron)}</b><br>${esc(s.assignment.base)}</p>
          ${statusBadge(a)} ${a.note ? '<p class="small muted">' + esc(a.note) + '</p>' : ''}
          <p>${first ? 'You got your first choice.' : 'Not your first choice. How the board decided:'}</p>
          ${first ? '' : '<ul>' + res.story.map(x => '<li class="small">' + esc(x) + '</li>').join('') + '</ul>'}
          <p class="small">Class rank ${res.mine.rank} of ${res.order.length}. Classmates: ${res.order.filter(p => !p.player).slice(0, 6).map(p => esc(p.name.split(' ')[1]) + ' → ' + esc(W.AC[p.assigned].name)).join(', ')}…</p>
          <p>Commissioned as <b>${esc(C().rankTitle(s))}</b>.</p>
        </div></div></div>
        <div class="row"><button class="btn primary big" id="go">Report to the squadron</button></div></div>`);
      this.preview('#pv', a);
      W.audio.say('Congratulations. You are assigned to the ' + a.name.split('(')[0], true);
      this.on('#go', () => this.squadronHub(s));
    }

    // ---------------- squadron ----------------
    squadronHub(s) {
      const a = W.AC[s.assignment.acId], q = s.squadron;
      if (!q.board) { q.board = C().missionBoard(s); W.Saves.save(s); }
      const trans = C().transitionOptions(s);
      this.bg = 'squadron';
      this.show(`
        <div class="topbar"><h2>${esc(s.assignment.squadron)} <span class="muted small">· ${esc(s.assignment.base)}</span></h2><div class="row"><button class="btn ghost sm" id="settings">Settings</button><button class="btn ghost sm" id="controls">Controls</button><button class="btn ghost sm" id="quit">Save and exit to title</button></div></div>
        <div class="cols"><div class="col-l">${this.profileCard(s)}
          <div class="card"><h3>Service record</h3><p>Missions: <b>${q.missions}</b> · recent average <b>${C().squadAvg(s)}</b></p>
          <p>Medals: ${q.medals.length ? q.medals.map(m => '<span class="tag medal">' + esc(m) + '</span>').join(' ') : '<span class="muted">none yet</span>'}</p></div>
          ${this.theatreCard(s)}${this.logCard(s)}</div>
        <div class="col-r"><div class="card"><div class="pv" id="pv"></div><h3>${esc(a.name)}</h3><p class="muted small">${esc(ROLE_TXT[a.role])} ${statusBadge(a)}</p></div>
          <div class="card"><h3>Mission board</h3>${q.board.map((m, i) => '<div class="mission"><div class="grow"><b>' + esc(m.name) + '</b><p class="small">' + esc(m.brief) + '</p></div><button class="btn primary sm" data-m="' + i + '">Brief</button></div>').join('')}</div>
          ${trans.length ? '<div class="card"><h3>Transition opportunity</h3><p class="small">Your record qualifies you to apply for a different airframe.</p><select id="tr">' + trans.map(id => '<option value="' + id + '">' + esc(W.AC[id].name) + '</option>').join('') + '</select> <button class="btn sm" id="trgo">Apply</button></div>' : ''}
        </div></div>`);
      this.preview('#pv', a);
      this.on('[data-m]', (e, el) => this.briefMission(s, q.board[+el.dataset.m]));
      this.on('#trgo', async () => { const id = this.root.querySelector('#tr').value; if (Math.random() < 0.6) { C().transition(s, id); W.toast('Transition approved: ' + W.AC[id].name); } else { C().addLog(s, 'Transition application to the ' + W.AC[id].name + ' was turned down this cycle.'); s.squadron.missions -= 0; W.toast('Application turned down this cycle'); s.squadron.board = null; } await W.Saves.save(s); this.squadronHub(s); });
      this.on('#settings', () => this.settings(() => this.squadronHub(s)));
      this.on('#paint', () => this.paintShop(() => this.squadronHub(s), s.assignment.acId));
      if (W.Achv) W.Achv.career(s);
      this.on('#controls', () => this.controls(() => this.squadronHub(s)));
      this.on('#quit', async () => { await W.Saves.save(s); this.app.state = null; this.title(); });
    }
    briefMission(s, entry) {
      const a = W.AC[s.assignment.acId], b = C().branch(s);
      W.CAMPAIGN = W.Campaign.ensure(s); const loId = W.defaultLoadoutId(a, entry.kind);
      const los = W.loadoutsFor(a, entry.kind);
      const m = W.makeMission(entry.kind, a, entry.lvl);
      const start = W.resolveStart(m, a, b);
      this.bg = 'brief';
      this.show(`
        <div class="brief mbrief"><p class="muted">${esc(s.assignment.squadron)} · ${esc(a.name)}</p><h2>${esc(m.name)}</h2>
        <div class="cols"><div class="col-l"><div class="card"><h3>Mission</h3><p>${esc(m.brief)}</p><ul>${m.tips.map(t => '<li>' + esc(t) + '</li>').join('')}</ul>
          <p class="muted small">Departure: ${start === 'cat' ? 'catapult from ' + esc(b.carrier.name) : start === 'deckRun' ? 'ski-jump from ' + esc(b.carrier.name) : esc(s.assignment.base) + ', runway 36'}${m.night ? ' · night' : ''}</p></div>
          ${m.plan ? '<div class="card"><h3>Briefing map</h3><canvas id="bmap" width="520" height="340" style="width:100%;border-radius:6px"></canvas><p class="small muted">Red rings: SAM coverage. Dashed line: planned route.</p></div>' : ''}
          ${this.keyCard()}</div>
        <div class="col-r"><div class="card"><div class="pv" id="pv"></div><p><b>${esc(a.name)}</b></p><p class="small muted">Weapons: ${a.guns ? 'gun · ' : ''}${a.aam ? a.aam + ' AAM · ' : ''}${a.bombs ? a.bombs + (a.guided ? ' guided' : '') + ' bombs' : ''}${!a.guns && !a.aam && !a.bombs ? 'none' : ''}</p></div>
          ${los.length ? '<div class="card"><h3>Loadout</h3><select id="lo">' + los.map(l => '<option value="' + l.id + '"' + (l.id === loId ? ' selected' : '') + '>' + esc(l.name) + '</option>').join('') + '</select>' + (W.canCarryTanks(a) ? '<label class="chk"><input type="checkbox" id="tanks"> External fuel tanks</label>' : '') + '<p class="small" id="lodesc"></p></div>' : ''}
          <div class="card"><h3>Flight model</h3><select id="fmb"><option value="arcade">Arcade</option><option value="sim">Full simulation</option></select><p class="small muted">Full simulation adds G-LOC, wing drop in the stall and full damage effects.</p></div>
          ${this.theatreCard(s)}</div></div>
        <div class="row"><button class="btn ghost" id="back">Back</button><button class="btn primary big" id="fly">Fly the mission</button></div></div>`);
      this.preview('#pv', a);
      this.on('#back', () => this.squadronHub(s));
      const rd = () => {
        const sel = this.root.querySelector('#lo'); if (!sel) { m.loadout = null; return; }
        const tk = this.root.querySelector('#tanks');
        const l = m.loadout = W.buildLoadout(a, entry.kind, sel.value, tk && tk.checked);
        const st = [l.srm ? l.srm + ' IR missiles' : '', l.mrm ? l.mrm + ' radar missiles' : '', l.bombs ? l.bombs + (a.guided ? ' guided' : '') + ' bombs' : '', l.tanks ? '2 fuel tanks' : ''].filter(Boolean).join(', ');
        this.root.querySelector('#lodesc').textContent = (l.desc || '') + ' ' + st + '. Weight +' + Math.round((l.massK - 1) * 100) + '%, drag +' + Math.round(l.dragK * 100) + '%, radar signature ' + (l.rcs > 1.3 ? 'large' : l.rcs > 1.1 ? 'medium' : 'small') + (l.tanks ? ', fuel 135%' : '') + '.';
      };
      rd();
      ['#lo', '#tanks'].forEach(q => { const e = this.root.querySelector(q); if (e) e.addEventListener('change', rd); });
      const fmb = this.root.querySelector('#fmb'); fmb.value = this.app.settings.flightModel === 'sim' ? 'sim' : 'arcade';
      fmb.addEventListener('change', () => { this.app.settings.flightModel = fmb.value; W.Saves.saveSettings(this.app.settings); });
      if (m.plan) { try { W.drawPlanMap(this.root.querySelector('#bmap'), m, start); } catch (e) { console.error(e); } }
      this.on('#fly', () => { m.start = start; rd(); this.app.flyMission(s, entry, m); });
    }
    theatreCard(s) {
      const c = W.Campaign && W.Campaign.ensure(s); if (!c) return '';
      const bar = (lbl, v) => '<div class="small">' + lbl + ' <span style="display:inline-block;width:120px;height:8px;background:#233;border-radius:4px;vertical-align:middle;margin-left:6px"><span style="display:block;height:8px;width:' + Math.round(Math.min(100, Math.max(0, v))) + '%;background:' + (v > 70 ? '#ff6a5a' : v > 40 ? '#ffc04d' : '#7dff9a') + ';border-radius:4px"></span></span> ' + Math.round(v) + '</div>';
      if (W.theatreHTML) { const h = W.theatreHTML(s, esc); return h.replace('<div style="margin-top:8px">', bar('Enemy air', c.air) + bar('Air defences', c.sam) + bar('Ground forces', c.ground) + '<div style="margin-top:8px">'); }
      return '<div class="card"><h3>Theatre: Operation ' + esc(c.op) + '</h3><p class="small muted">Day ' + c.day + (c.phase > 1 ? ' · phase ' + c.phase : '') + (c.intel ? ' · fresh intelligence' : '') + '</p>' + bar('Enemy air', c.air) + bar('Air defences', c.sam) + bar('Ground forces', c.ground) + '<p class="small">' + esc(W.Campaign.frontText(c)) + '</p></div>';
    }

    credits() {
      const L = { 'CC0-1.0': 'CC0 (public domain)', 'CC-BY-4.0': 'CC BY 4.0', 'CC-BY-NC-SA-4.0': 'CC BY-NC-SA 4.0 (non-commercial)' };
      const rows = (W.MODEL_CREDITS || []).slice().sort((a, b) => a.title.localeCompare(b.title)).map(c => {
        const lic = c.license || ''; const key = /CC0/i.test(lic) ? 'CC0-1.0' : /NC-SA|BY-NC-SA/i.test(lic) ? 'CC-BY-NC-SA-4.0' : /BY/i.test(lic) ? 'CC-BY-4.0' : '';
        return '<tr><td>' + esc(c.title) + '</td><td>' + esc(String(c.author).replace(/\s*\(https?:[^)]*\)/, '')) + '</td><td>' + esc(L[key] || lic.replace(/\s*\(https?:[^)]*\)/, '') || 'see source') + '</td><td class="small muted">' + esc(c.source || '') + '</td></tr>';
      }).join('');
      this.show(`
        <div class="brief"><h2>Credits</h2>
        <div class="card"><h3>3D aircraft models</h3><p class="small muted">Models downloaded from Sketchfab and used under their authors' licences. Liveries are the authors' own. Aircraft without a model here use the game's built-in shapes.</p>
        <table class="credits"><tr><th>Model</th><th>Author</th><th>Licence</th><th>Source</th></tr>${rows}</table></div>
        <div class="card"><h3>Terrain</h3><p class="small">Real terrain from the Copernicus GLO-30 Digital Elevation Model (via OpenTopography): © DLR e.V. 2010-2014 and © Airbus Defence and Space GmbH 2014-2018, provided under COPERNICUS by the European Union and ESA; all rights reserved.</p></div>
        <div class="card"><h3>Sounds</h3><p class="small">Engine recordings from freesound.org: "F16 fighter and Hercules C-130H" by klankbeeld (#703104), "Airplane turboprop outside perspective 2" by saladsounds (#828952), "Bombardier Dash 8-300 landing" by pack489 (#399372), each under the licence shown on its freesound page.</p></div>
        <div class="card"><h3>Disclaimer</h3><p class="small">${esc(W.DISCLAIMER)}</p></div>
        <div class="card"><h3>Software</h3><p class="small">Three.js (MIT) · Electron (MIT) · glTF-Transform (MIT) · meshoptimizer (MIT)</p></div>
        <div class="row"><button class="btn primary" id="back">Back</button></div></div>`);
      this.on('#back', () => this.title());
    }

    // ---------------- free roam and developer mode (no career progress) ----------------
    acOptions(sel) {
      const skip = { BANDIT: 1, AGGRESSOR: 1, TDRONE: 1 };
      const groups = {};
      Object.values(W.AC).forEach(a => { if (skip[a.id] || !a.name) return; (groups[a.role] = groups[a.role] || []).push(a); });
      return Object.keys(groups).map(r => '<optgroup label="' + esc(ROLE_TXT[r] || r) + '">' + groups[r].sort((a, b) => a.name.localeCompare(b.name)).map(a => '<option value="' + a.id + '" ' + (a.id === sel ? 'selected' : '') + '>' + esc(a.name) + (W.hasGltf && W.hasGltf(a.id) ? ' ★' : '') + '</option>').join('') + '</optgroup>').join('');
    }
    // ---------------- paint shop: squadron badge, nose art, shark mouth, commander markings, serial ----------------
    paintShop(back, acId, nation) {
      const S = this.app.settings, st = this.app.state;
      const P = S.paint = S.paint || {};
      P.badge = P.badge || { shape: 'shield', symbol: 'bolt', c1: '#1B2A4A', c2: '#D4AF37' };
      const ac = W.AC[acId || (st && st.assignment && st.assignment.acId) || (this.freeSel && this.freeSel.ac) || 'F16'] || W.AC.F16;
      const rank = st && st.squadron ? st.squadron.rank : 9;
      const canCmd = !st || rank >= 3;
      if (!canCmd) P.commander = false;
      const opt = (list, v, lbl) => list.map(o => '<option value="' + o + '" ' + (o === v ? 'selected' : '') + '>' + (lbl ? lbl(o) : o) + '</option>').join('');
      const cap = t => t.charAt(0).toUpperCase() + t.slice(1);
      this.bg = 'brief';
      this.show(`
        <div class="topbar"><h2>Paint shop <span class="muted small">· ${esc(ac.name)}</span></h2><div class="row"><button class="btn ghost sm" id="ps-back">Done</button></div></div>
        <div class="cols"><div class="col-l"><div class="card form">
          <h3>Squadron badge</h3>
          <canvas id="ps-badge" width="128" height="128" style="width:96px;height:96px;display:block;margin:4px 0 8px"></canvas>
          <label>Shape <select id="ps-shape">${opt(W.PAINT_SHAPES, P.badge.shape, cap)}</select></label>
          <label>Symbol <select id="ps-sym">${opt(W.PAINT_SYMBOLS, P.badge.symbol, cap)}</select></label>
          <label>Field colour <input type="color" id="ps-c1" value="${P.badge.c1}" style="width:64px;height:30px;padding:0;background:${P.badge.c1}"></label>
          <label>Symbol colour <input type="color" id="ps-c2" value="${P.badge.c2}" style="width:64px;height:30px;padding:0;background:${P.badge.c2}"></label>
          <label class="chk">Show the badge on the nose <input type="checkbox" id="ps-showb" ${P.showBadge !== false ? 'checked' : ''}></label>
          <h3>Nose art and markings</h3>
          <label>Name on the nose (left side) <input type="text" id="ps-art" maxlength="18" value="${esc(P.art || '')}" placeholder="Leave empty for none"></label>
          <label>Lettering colour <input type="color" id="ps-artc" value="${P.artColor || '#f0f0f0'}" style="width:64px;height:30px;padding:0;background:${P.artColor || '#f0f0f0'}"></label>
          <label class="chk">Shark mouth (fighters) <input type="checkbox" id="ps-shark" ${P.shark ? 'checked' : ''}></label>
          <label class="chk">Commander's aircraft: crest on the nose and gold fin tips ${canCmd ? '' : '<span class="muted small">(needs squadron rank 4)</span>'} <input type="checkbox" id="ps-cmd" ${P.commander ? 'checked' : ''} ${canCmd ? '' : 'disabled'}></label>
          <h3>Serial and camouflage</h3>
          <label>Serial number (last two digits) <input type="number" id="ps-ser" min="0" max="99" value="${P.slot !== undefined && P.slot !== '' ? P.slot : ''}" placeholder="From your callsign"></label>
          <label>Camouflage pattern variation <input type="range" id="ps-seed" min="0" max="60" value="${P.seed !== undefined ? P.seed : 0}"></label>
          <label class="chk">Use the factory default for the pattern <input type="checkbox" id="ps-seedauto" ${P.seed === undefined ? 'checked' : ''}></label>
          <p class="small muted">Your paint goes on your own aircraft only. Wingmen and the rest of the squadron keep the standard markings.</p>
          <div class="row"><button class="btn sm" id="ps-reset">Back to standard markings</button></div>
        </div></div>
        <div class="col-r"><div class="card"><div class="pv" id="pv" style="height:380px"></div><p class="small muted">Drag the aircraft to turn it. Nose art goes on the left side, the badge on both. The serial shown is the one painted on the fin.</p><p id="ps-serial" class="small"></p></div></div></div>`);
      const r = this.root;
      const drawBadge = () => { const c = r.querySelector('#ps-badge'); if (c && W.drawBadge) W.drawBadge(c, P.badge); };
      let tm = null;
      const rebuild = () => {
        this.previews.forEach(p => p.dispose && p.dispose()); this.previews = []; r.querySelector('#pv').innerHTML = '';
        const ins = nation ? W.NATIONS[nation].insignia : null;
        const host = r.querySelector('#pv'); const pv = new (W.UIPreview)(host, ac, ins || (st ? W.NATIONS[st.nation].insignia : null)); this.previews.push(pv); pv.cam.position.multiplyScalar(0.62); pv.cam.lookAt(0, 0, 0); if (this.psT !== undefined) { pv.t = this.psT; pv.spin = this.psSpin; } const sv = pv.dispose.bind(pv); pv.dispose = () => { this.psT = pv.t; this.psSpin = pv.spin; sv(); };
        const sr = pv.model && pv.model.userData.serial; r.querySelector('#ps-serial').textContent = sr ? 'Serial: ' + sr : '';
      };
      const read = () => {
        P.badge = { shape: r.querySelector('#ps-shape').value, symbol: r.querySelector('#ps-sym').value, c1: r.querySelector('#ps-c1').value, c2: r.querySelector('#ps-c2').value };
        P.showBadge = r.querySelector('#ps-showb').checked;
        P.art = r.querySelector('#ps-art').value.trim(); P.artColor = r.querySelector('#ps-artc').value;
        P.shark = r.querySelector('#ps-shark').checked; P.commander = canCmd && r.querySelector('#ps-cmd').checked;
        const sv = r.querySelector('#ps-ser').value; P.slot = sv === '' ? undefined : Math.max(0, Math.min(99, Math.round(+sv)));
        P.seed = r.querySelector('#ps-seedauto').checked ? undefined : +r.querySelector('#ps-seed').value;
        r.querySelectorAll('input[type=color]').forEach(e => { e.style.background = e.value; });
        drawBadge(); clearTimeout(tm); tm = setTimeout(rebuild, 250);
      };
      r.querySelectorAll('input, select').forEach(e => e.addEventListener(e.type === 'text' || e.type === 'range' ? 'input' : 'change', read));
      r.querySelector('#ps-seed').addEventListener('input', () => { r.querySelector('#ps-seedauto').checked = false; read(); });
      this.on('#ps-reset', () => { S.paint = null; W.Saves.saveSettings(S); this.paintShop(back, acId, nation); });
      this.on('#ps-back', async () => { clearTimeout(tm); await W.Saves.saveSettings(S); if (S.paint && W.Achv && (S.paint.art || S.paint.shark || S.paint.commander || S.paint.slot !== undefined)) W.Achv.unlock('painter'); back(); });
      drawBadge(); rebuild();
    }
    nationOptions(sel) { return Object.values(W.NATIONS).map(n => '<option value="' + n.id + '" ' + (n.id === sel ? 'selected' : '') + '>' + esc(n.name) + '</option>').join(''); }
    pickBranch(n, ac) {
      const bs = Object.values(n.branches);
      return (ac.carrier && bs.find(b => b.carrier)) || bs.find(b => !b.carrier) || bs[0];
    }
    envSelects(o) {
      return '<label>Time of day <select id="e-tod"><option value="auto">Random</option><option value="dawn">Dawn</option><option value="morning">Morning</option><option value="noon">Midday</option><option value="afternoon">Afternoon</option><option value="dusk">Dusk</option><option value="night">Night</option></select></label>' +
        '<label>Weather <select id="e-wx"><option value="auto">Random</option><option value="clear">Clear</option><option value="hazy">Hazy</option><option value="humid">Humid</option><option value="cloudy">Broken cloud</option><option value="rain">Rain</option><option value="storm">Thunderstorm</option></select></label>';
    }
    freeRoam() {
      const F = this.freeSel = this.freeSel || { ac: 'T6A', nation: 'US', start: 'runway', tod: 'auto', wx: 'auto' };
      this.show(`
        <div class="brief"><p class="muted">No objectives · does not affect any career</p><h2>Free roam</h2>
        <div class="cols"><div class="col-l"><div class="card form">
          <label>Aircraft <select id="f-ac">${this.acOptions(F.ac)}</select></label>
          <p class="small muted">★ marks aircraft with a detailed 3D model (first person in the modelled cockpit where it has one).</p>
          <label>Markings <select id="f-nat">${this.nationOptions(F.nation)}</select></label>
          <label>Start <select id="f-start"><option value="runway">On the runway</option><option value="air">Airborne over the field, 1,500 m</option><option value="low">Airborne low over the hills</option><option value="high">Airborne high, 9,000 m</option><option value="carrier">On the carrier (carrier aircraft)</option>${(W.AIRFIELDS || []).map((A, i) => '<option value="field' + i + '">On the runway at ' + esc(A.name) + ' (' + Math.round(Math.hypot(A.x, A.z) / 1000) + ' km ' + W.compass(A.x, A.z) + ')</option>').join('')}</select></label>
          ${this.envSelects()}
          <p class="small muted">Fuel is unlimited. End the flight from the pause menu (Esc) or with K. The guide hoops are off unless set to "every sortie".</p>
        </div>${this.keyCard()}</div>
        <div class="col-r"><div class="card"><div class="pv" id="pv"></div><p id="f-info" class="small muted"></p></div></div></div>
        <div class="row"><button class="btn ghost" id="back">Back</button><button class="btn" id="f-paint">Paint shop</button><button class="btn primary big" id="fly">Fly</button></div></div>`);
      const r = this.root;
      r.querySelector('#f-start').value = F.start; r.querySelector('#e-tod').value = F.tod; r.querySelector('#e-wx').value = F.wx;
      const info = () => { const a = W.AC[r.querySelector('#f-ac').value]; r.querySelector('#f-info').textContent = (ROLE_TXT[a.role] || '') + (a.carrier ? ' · carrier capable' : '') + (a.prop ? ' · propeller' : ''); };
      const pv = () => { this.previews.forEach(p => p.dispose && p.dispose()); this.previews = []; const host = r.querySelector('#pv'); host.innerHTML = ''; this.preview('#pv', W.AC[r.querySelector('#f-ac').value]); info(); };
      pv(); r.querySelector('#f-ac').addEventListener('change', pv);
      this.on('#back', () => this.title());
      this.on('#f-paint', () => { F.ac = r.querySelector('#f-ac').value; F.nation = r.querySelector('#f-nat').value; this.paintShop(() => this.freeRoam(), F.ac, F.nation); });
      this.on('#fly', () => {
        F.ac = r.querySelector('#f-ac').value; F.nation = r.querySelector('#f-nat').value; F.start = r.querySelector('#f-start').value; F.tod = r.querySelector('#e-tod').value; F.wx = r.querySelector('#e-wx').value;
        const ac = W.AC[F.ac], n = W.NATIONS[F.nation], b = this.pickBranch(n, ac);
        const m = W.freeRoamMission(F.start, ac, b);
        this.hide();
        this.app.flight.start({ ac, insignia: n.insignia, mission: m, nation: n, branch: b, env: { tod: F.tod, weather: F.wx }, free: true,
          onEnd: r2 => { W.toast('Free roam ended · ' + (r2.flightTime / 60).toFixed(1) + ' min flown'); this.freeRoam(); } });
      });
    }
    devMode() {
      const D = this.devSel = this.devSel || { ac: 'F22', nation: 'US', mission: 'S:FAM1', lvl: 3, tod: 'auto', wx: 'auto' };
      const opts = '<optgroup label="Training syllabus">' + W.SYLLABUS.map(x => '<option value="S:' + x.id + '">' + esc(x.name) + (x.branch ? ' (' + x.branch + ')' : '') + '</option>').join('') + '</optgroup>' +
        '<optgroup label="Operational missions">' + Object.keys(W.MISSION_GEN).concat(['strikeNight']).map(k => '<option value="G:' + k + '">' + esc({ cap: 'Combat air patrol', strike: 'Strike', strikeNight: 'Night strike', recon: 'Reconnaissance', tanker: 'Tanker support', airdrop: 'Airdrop', orbit: 'Surveillance orbit', asw: 'Anti-submarine patrol', logistics: 'Logistics flight', instructor: 'Instructor sortie', deep: 'Deep strike', sead: 'SEAD' }[k] || k) + '</option>').join('') + '</optgroup>';
      this.show(`
        <div class="brief"><p class="muted">Testing · results are not saved</p><h2>Developer mode</h2>
        <div class="cols"><div class="col-l"><div class="card form">
          <label>Aircraft <select id="d-ac">${this.acOptions(D.ac)}</select></label>
          <label>Markings / service <select id="d-nat">${this.nationOptions(D.nation)}</select></label>
          <label>Mission <select id="d-m">${opts}</select></label>
          <label>Mission level (operational) <input type="range" id="d-lvl" min="1" max="8" step="1" value="${D.lvl}"></label>
          ${this.envSelects()}
          <p class="small muted">Any aircraft in any mission. Carrier sorties need a carrier-capable aircraft; otherwise they start from the runway. Some pairings will be odd on purpose (a tanker in a dogfight).</p>
        </div></div>
        <div class="col-r"><div class="card"><div class="pv" id="pv"></div></div></div></div>
        <div class="row"><button class="btn ghost" id="back">Back</button><button class="btn primary big" id="fly">Fly</button></div></div>`);
      const r = this.root;
      r.querySelector('#d-m').value = D.mission; r.querySelector('#e-tod').value = D.tod; r.querySelector('#e-wx').value = D.wx;
      const pv = () => { this.previews.forEach(p => p.dispose && p.dispose()); this.previews = []; r.querySelector('#pv').innerHTML = ''; this.preview('#pv', W.AC[r.querySelector('#d-ac').value]); };
      pv(); r.querySelector('#d-ac').addEventListener('change', pv);
      this.on('#back', () => this.title());
      this.on('#fly', () => {
        D.ac = r.querySelector('#d-ac').value; D.nation = r.querySelector('#d-nat').value; D.mission = r.querySelector('#d-m').value; D.lvl = +r.querySelector('#d-lvl').value; D.tod = r.querySelector('#e-tod').value; D.wx = r.querySelector('#e-wx').value;
        const ac = W.AC[D.ac], n = W.NATIONS[D.nation];
        let b = this.pickBranch(n, ac), m, training = false;
        if (D.mission[0] === 'S') {
          m = W.SYLLABUS.find(x => x.id === D.mission.slice(2)); training = true;
          if (m.branch) b = n.branches[m.branch] || b;
          if (m.carrier && !(b.carrier && ac.carrier)) { W.toast('This exercise needs a carrier aircraft and a navy with a carrier'); return; }
        } else {
          W.CAMPAIGN = null;
          m = W.makeMission(D.mission.slice(2), ac, D.lvl);
          m.start = W.resolveStart(m, ac, b);
          { const k = D.mission.slice(2), id = W.defaultLoadoutId(ac, k); if (id) m.loadout = W.buildLoadout(ac, k, id); }
        }
        const title = m.name;
        this.hide();
        this.app.flight.start({ ac, insignia: n.insignia, mission: m, nation: n, branch: b, training, dev: true, env: { tod: D.tod, weather: D.wx },
          onEnd: r2 => this.debrief(null, r2, title + ' · developer mode', 'Developer mode: nothing was saved.', () => this.devMode()) });
      });
    }

    // ---------------- settings & controls ----------------
    settings(back) {
      const S = this.app.settings, J = S.joy;
      // press-to-bind: click the box, then move the control or press the button on the controller
      const axHint = { roll: 'Move the stick to the right', pitch: 'Pull the stick back', throttle: 'Push the throttle forward', yaw: 'Push the right rudder pedal' };
      const bindTxt = (v, kind) => v < 0 || v === undefined ? 'Not set' : (kind === 'axis' ? 'Axis ' : 'Button ') + v;
      const bindBox = (attr, k, v, kind) => '<div class="bindrow"><button class="bind" data-' + attr + '="' + k + '" data-val="' + (v === undefined ? -1 : v) + '" data-kind="' + kind + '">' + bindTxt(v, kind) + '</button><button class="bindclr" data-clr="' + k + '" title="Clear">×</button></div>';
      const axSel = k => bindBox('joy', k, J[k], 'axis');
      const btnSel = k => bindBox('joyb', k, J[k], 'button');
      const inv = k => '<label class="chk"><input type="checkbox" data-inv="' + k + '" ' + (J[k] ? 'checked' : '') + '> invert</label>';
      const padNames = { fire: 'Gun', weapon: 'Weapon', flaps: 'Flaps', gear: 'Gear', brake: 'Brakes', hook: 'Hook', camera: 'Camera', pause: 'Pause', weaponCycle: 'Change weapon', wingCycle: 'Comms menu', launch: 'Launch', nozzle: 'Nozzles / flares', target: 'Target', drop: 'Drop', lights: 'Flares (extra)', psm: 'Thrust vectoring (PSM)', nvg: 'Night-vision goggles', tgp: 'Targeting pod', startup: 'Start-up next step', antiIce: 'Anti-ice' };
      const tab = this.setTab || 'flight';
      this.bg = 'brief';
      this.show(`
        <div class="topbar"><h2>Wings of Service <span class="muted small" style="text-transform:uppercase">Settings &amp; options</span></h2><div class="small muted" style="text-align:right;text-transform:uppercase">Version 4.4</div></div>
        <div class="tabs">${[['controls', 'Controls'], ['flight', 'Flight model & realism'], ['graphics', 'Graphics'], ['audio', 'Audio'], ['gameplay', 'Gameplay']].map(t => '<button data-tab="' + t[0] + '" class="' + (t[0] === tab ? 'on' : '') + '">' + t[1] + '</button>').join('')}</div>

        <div class="tabpane" data-pane="flight"><h2 style="color:var(--gold)">Flight model &amp; realism settings</h2><div class="setgrid"><div>
          <div class="card sec"><h3>Flight physics &amp; handling</h3><div class="form">
            <label>Flight model mode <select id="fm"><option value="arcade">Arcade</option><option value="sim">Full simulation</option></select></label>
            <label class="chk">Blackout, redout and G-LOC (full simulation) <input type="checkbox" id="gloc" ${S.gloc !== false ? 'checked' : ''}></label>
            <label>Turbulence, wind shear and wake <select id="turb"><option value="on">Normal</option><option value="strong">Strong</option><option value="off">Off</option></select></label>
            <label class="chk">Cold start: battery, APU and engine start before taxi <input type="checkbox" id="coldstart" ${S.coldStart ? 'checked' : ''}></label>
            <label class="chk">Enemy fighters fly on the full flight model (energy and BFM tactics) <input type="checkbox" id="aiphys" ${S.aiPhysics !== false ? 'checked' : ''}></label>
          </div></div>
          <div class="card sec"><h3>Instruments &amp; guidance</h3><div class="form">
            <label>Approach controller on the ILS <select id="appctl"><option value="weather">In bad weather and at night</option><option value="always">Every approach</option><option value="off">Off</option></select></label>
            <label>Flight-path guide hoops <select id="guide"><option value="early">First sorties</option><option value="always">Every sortie</option><option value="off">Off</option></select></label>
            <label>Aircraft markings <select id="markings"><option value="auto">Auto (low-vis at night and on EW)</option><option value="full">Full colour</option><option value="lowvis">Low-visibility</option></select></label>
            <label>Season <select id="season"><option value="calendar">By the calendar (career date, or today)</option><option value="winter">Always winter</option><option value="summer">Always summer</option></select></label>
            <label>HUD style <select id="hudstyle"><option value="clean">Clean (minimal readout)</option><option value="classic">Classic (green boxes)</option></select></label>
            <label>Flight data units <select id="units"><option value="metric">Metric</option><option value="imperial">Imperial (kt/ft)</option></select></label>
            <label class="chk">First person inside the modelled cockpit <input type="checkbox" id="pitview"></label>
          </div></div>
        </div><div class="card"><h3>Realism</h3>
          <div class="realism" id="rtxt"></div><div class="rbar"><i id="rbar"></i></div>
          <div class="rnote" id="rnote"></div>
        </div></div></div>

        <div class="tabpane" data-pane="controls"><h2 style="color:var(--gold)">Controls</h2><div class="setgrid"><div>
          <div class="card sec"><h3>Mouse &amp; keyboard</h3><div class="form">
            <label class="chk">Captive mouse: moving the mouse swings the camera (Esc frees it and pauses) <input type="checkbox" id="mcap" ${S.mouseCapture !== false ? 'checked' : ''}></label>
            <label class="chk">Invert mouse look up and down <input type="checkbox" id="invlook" ${S.invertLook ? 'checked' : ''}></label>
            <label class="chk">Mouse steering (mouse position acts as the stick) <input type="checkbox" id="ms" ${S.mouseSteer ? 'checked' : ''}></label>
            <label class="chk">Invert pitch <input type="checkbox" id="inv" ${S.invertPitch ? 'checked' : ''}></label>
            <label>Mouse sensitivity <input type="range" id="msens" min="0.3" max="2" step="0.05" value="${S.mouseSens}"></label>
            <label>Keyboard sensitivity <input type="range" id="ksens" min="0.3" max="1" step="0.05" value="${S.kbSens}"></label>
            <label>Stick dead zone <input type="range" id="dz" min="0" max="0.3" step="0.01" value="${S.deadzone}"></label>
          </div></div>
          <div class="card sec"><h3>Flight stick / HOTAS mapping</h3>
            <p class="small muted">Standard gamepads (Xbox, PlayStation) are mapped automatically. For a flight stick, click a box and then move that control or press that button. Esc cancels.</p>
            <div class="joygrid"><span>Roll</span>${axSel('roll')}${inv('invRoll')}<span>Pitch</span>${axSel('pitch')}${inv('invPitch')}<span>Throttle</span>${axSel('throttle')}${inv('invThrottle')}<span>Rudder</span>${axSel('yaw')}${inv('invYaw')}</div>
            <div class="joygrid"><span>Fire</span>${btnSel('fire')}<span></span><span>Weapon</span>${btnSel('weapon')}<span></span><span>Gear</span>${btnSel('gear')}<span></span><span>Flaps</span>${btnSel('flaps')}<span></span><span>Brakes</span>${btnSel('brake')}<span></span><span>Hook</span>${btnSel('hook')}<span></span></div>
          </div>
          <div class="card sec"><h3>Gamepad</h3><div class="form">
            <label class="chk">Vibration <input type="checkbox" id="rumble" ${S.rumble !== false ? 'checked' : ''}></label>
            <label class="chk">Invert gamepad pitch <input type="checkbox" id="padinv" ${S.invertPadPitch ? 'checked' : ''}></label>
            <label>Right stick <select id="padlook"><option value="auto" ${(S.padLook || 'auto') === 'auto' ? 'selected' : ''}>Cockpit look</option><option value="look" ${S.padLook === 'look' ? 'selected' : ''}>Always look</option><option value="rudder" ${S.padLook === 'rudder' ? 'selected' : ''}>Always rudder</option></select></label></div>
            <div class="joygrid">${Object.keys(W.DEFAULT_SETTINGS.pad).map(k => '<span>' + padNames[k] + '</span>' + bindBox('padb', k, (S.pad || W.DEFAULT_SETTINGS.pad)[k], 'button') + '<span></span>').join('')}</div>
          </div>
        </div><div class="card"><h3>Flight hardware detected</h3><div class="hwlist" id="hw"></div><pre id="padread" class="padread">No controller detected. Press a button on it to wake it up.</pre></div></div></div>

        <div class="tabpane" data-pane="graphics"><h2 style="color:var(--gold)">Graphics</h2><div class="setgrid"><div>
          <div class="card sec"><h3>Display</h3><div class="form">
            <label>Graphics quality <select id="quality"><option value="laptop">Laptop (lowest, for integrated graphics)</option><option value="low">Low</option><option value="medium">Medium</option><option value="high">High</option></select></label>
            <label>Resolution <select id="resmode" data-noseg><option value="auto">Auto (holds the frame rate)</option><option value="100">100%</option><option value="85">85%</option><option value="70">70%</option><option value="55">55%</option></select></label>
            <label>Crepuscular rays <select id="godrays"><option value="off">Off</option><option value="low">Low</option><option value="high">High</option></select></label>
            <label>Field of view <input type="range" id="fov" min="50" max="90" step="1" value="${S.fov}"></label>
            <label>Volumetric clouds <select id="vclouds"><option value="auto">With High</option><option value="on">On</option><option value="off">Off</option></select></label>
            <label class="chk">Bloom on bright lights and fire <input type="checkbox" id="bloom" ${S.bloom !== false ? 'checked' : ''}></label>
            <label class="chk">Motion blur at high speed <input type="checkbox" id="mblur" ${S.motionBlur !== false ? 'checked' : ''}></label>
            <label class="chk">Sea reflections (High only) <input type="checkbox" id="refl" ${S.reflections !== false ? 'checked' : ''}></label>
            <label class="chk">Valley mist and height fog <input type="checkbox" id="fogc" ${S.fog !== false ? 'checked' : ''}></label>
            <label class="chk">Show frame rate <input type="checkbox" id="showfps"></label>
            <label>Full screen <button class="btn" id="fs">Toggle (F11)</button></label>
          </div></div>
        </div><div class="card"><h3>Tip</h3><p class="small">On a laptop without a separate graphics card, Medium quality with Auto resolution keeps the frame rate steady. High adds volumetric clouds, sea reflections, terrain shadows and more detail at range. Volumetric clouds cost the most; turn them off first if the frame rate drops.</p></div></div></div>

        <div class="tabpane" data-pane="audio"><h2 style="color:var(--gold)">Audio</h2><div class="setgrid"><div>
          <div class="card sec"><h3>Sound &amp; radio</h3><div class="form">
            <label>Master volume <input type="range" id="vol" min="0" max="1" step="0.05" value="${S.volume}"></label>
            <label class="chk">Instructor voice (text-to-speech) <input type="checkbox" id="voice" ${S.voice ? 'checked' : ''}></label>
            <label class="chk">Warning voice ("pull up", "missile") <input type="checkbox" id="warnvoice" ${S.warnVoice !== false ? 'checked' : ''}></label>
            <label class="chk">Background radio chatter <input type="checkbox" id="chatter" ${S.chatter !== false ? 'checked' : ''}></label>
            <label class="chk">Air traffic control on the radio <input type="checkbox" id="atc"></label>
          </div></div>
        </div><div></div></div></div>

        <div class="tabpane" data-pane="gameplay"><h2 style="color:var(--gold)">Gameplay</h2><div class="setgrid"><div>
          <div class="card sec"><h3>World</h3><div class="form">
            <label>Time of day <select id="tod"><option value="auto">Varies by sortie</option><option value="dawn">Dawn</option><option value="morning">Morning</option><option value="noon">Midday</option><option value="afternoon">Afternoon</option><option value="dusk">Dusk</option></select></label>
            <label>Weather <select id="wx"><option value="auto">Varies by sortie</option><option value="clear">Clear</option><option value="hazy">Hazy</option><option value="humid">Humid</option><option value="cloudy">Broken cloud</option><option value="rain">Rain</option><option value="storm">Thunderstorm</option></select></label>
            <label class="chk">Circuit traffic at the home base <input type="checkbox" id="atctr"></label>
          </div></div>
          <div class="card sec"><h3>Camera</h3><div class="form">
            <label>Free look after you let go <select id="lookret"><option value="1">Re-centres</option><option value="0">Stays put</option></select></label>
            <label>Head tracking <select id="headtrk"><option value="off">Off</option><option value="opentrack">opentrack (UDP, port 4242)</option></select></label>
            <p class="small muted">In opentrack set the output to "UDP over network", address 127.0.0.1, port 4242. TrackIR, webcams and phones all work through opentrack. F12 re-centres.</p>
            <label>Virtual reality <select id="vrmode"><option value="off">Off</option><option value="on">Offer VR from the pause menu</option></select></label>
            <p class="small muted" id="vrnote">Needs a headset with an OpenXR runtime (SteamVR, Oculus or Windows Mixed Reality) set as the active runtime.</p>
          </div></div>
          <div class="card sec"><h3>Updates and saves</h3><div class="form">
            <label>Check for updates at start <select id="updates"><option value="on">Yes</option><option value="off">No</option></select></label>
            <div class="row"><button class="btn sm" id="updnow">Check now</button> <span class="small muted" id="updres"></span></div>
            <p class="small muted" id="savedir"></p>
          </div></div>
        </div><div class="card"><h3>In flight</h3><p class="small">Comma and full stop move the clock by 30 minutes, U changes the weather. Numpad 5 re-centres the view.</p></div></div></div>

        <div class="setfoot"><button class="btn" id="defaults">Default settings</button><div class="row" style="margin:0"><button class="btn" id="cancel">Cancel / discard</button><button class="btn primary" id="save">Apply &amp; save changes</button></div></div>`);
      const r = this.root;
      r.querySelector('#quality').value = S.laptop ? 'laptop' : S.quality; r.querySelector('#turb').value = S.turbulence === false ? 'off' : S.turbulence === 'strong' ? 'strong' : 'on'; r.querySelector('#appctl').value = S.approachControl || 'weather'; r.querySelector('#vclouds').value = S.volClouds || 'auto'; r.querySelector('#fm').value = S.flightModel === 'sim' ? 'sim' : 'arcade'; r.querySelector('#godrays').value = S.godRays || 'low'; r.querySelector('#resmode').value = S.resolution || 'auto'; r.querySelector('#showfps').checked = !!S.showFps; r.querySelector('#tod').value = S.timeOfDay || 'auto'; r.querySelector('#wx').value = S.weather || 'auto'; r.querySelector('#units').value = S.units; r.querySelector('#hudstyle').value = S.hudStyle || 'clean'; r.querySelector('#season').value = S.season || 'calendar'; r.querySelector('#markings').value = S.markings || 'auto'; r.querySelector('#pitview').checked = S.cockpitView !== false; r.querySelector('#guide').value = S.guide || 'early'; r.querySelector('#atc').checked = S.atc !== false; r.querySelector('#atctr').checked = S.atcTraffic !== false; r.querySelector('#lookret').value = S.lookReturn === false ? '0' : '1'; r.querySelector('#headtrk').value = S.headTrack || 'off'; r.querySelector('#vrmode').value = S.vr || 'off'; r.querySelector('#updates').value = S.updates || 'on';
      if (window.wosAPI && window.wosAPI.saveDir) window.wosAPI.saveDir().then(d => { const e = r.querySelector('#savedir'); if (e) e.textContent = 'Careers and settings are saved in ' + d + '. For Steam Cloud this folder is the Auto-Cloud root.'; });
      if (navigator.xr && navigator.xr.isSessionSupported) navigator.xr.isSessionSupported('immersive-vr').then(ok => { const e = r.querySelector('#vrnote'); if (e) e.textContent = ok ? 'A headset is connected and ready.' : 'No headset found. ' + e.textContent; }).catch(() => { });
      this.on('#updnow', async () => { const e = r.querySelector('#updres'); e.textContent = 'Checking…'; W._upd = window.wosAPI && window.wosAPI.updateCheck ? await window.wosAPI.updateCheck() : null; const u = W._upd; e.textContent = !u ? 'Not available here.' : u.error ? 'Could not reach the update server.' : u.newer ? 'Version ' + u.latest + ' is available: it is offered on the title screen.' : 'You have the newest version (' + u.current + ').'; });
      const panes = () => { const t = this.setTab || 'flight'; r.querySelectorAll('.tabpane').forEach(p => p.classList.toggle('on', p.dataset.pane === t)); r.querySelectorAll('.tabs button').forEach(b => b.classList.toggle('on', b.dataset.tab === t)); };
      r.querySelectorAll('.tabs button').forEach(b => b.addEventListener('click', () => { this.setTab = b.dataset.tab; panes(); }));
      panes();
      const realism = () => {
        const sim = r.querySelector('#fm').value === 'sim', gl = r.querySelector('#gloc').checked, gd = r.querySelector('#guide').value;
        const v = (sim ? 70 : 35) + (sim && gl ? 15 : 0) + (gd === 'off' ? 10 : gd === 'early' ? 5 : 0);
        r.querySelector('#rtxt').textContent = 'Realism: ' + v + '% (' + (sim ? 'full simulation' : 'arcade') + ')';
        r.querySelector('#rbar').style.width = v + '%';
        r.querySelector('#rnote').textContent = sim ? 'Full simulation: no g limiter on older jets, a wing drops in the stall, damage takes full effect on controls, hydraulics and engines' + (gl ? ', and pulling too hard greys out your vision and can knock you unconscious.' : '. Blackout and G-LOC are switched off.') : 'Arcade: every aircraft has a g limiter, stalls recover by themselves, and damage is lighter. Engine failures, hydraulics and countermeasures still work.';
      };
      ['#fm', '#gloc', '#guide'].forEach(q => r.querySelector(q).addEventListener('change', realism)); realism();
      const hw = () => { const el = r.querySelector('#hw'); if (!el) return; const ps = this.app.input.pads(); el.innerHTML = '• Keyboard and mouse: detected' + (ps.length ? ps.map(p => '<br>• ' + (p.mapping === 'standard' ? 'Gamepad' : 'Flight stick') + ': ' + esc(p.id.slice(0, 40))).join('') : '<br>• No gamepad or flight stick (press a button to wake it)'); };
      hw();
      this.on('#cancel', () => { clearInterval(id); back(); });
      this.on('#defaults', () => { if (!confirm('Reset every setting to its default?')) return; clearInterval(id); const D = JSON.parse(JSON.stringify(W.DEFAULT_SETTINGS)); Object.keys(S).forEach(k => delete S[k]); Object.assign(S, D); this.settings(back); });
      const id = setInterval(() => { hw(); const p = this.app.input.rawPad(); const el = r.querySelector('#padread'); if (!el) { clearInterval(id); return; } if (p) el.textContent = p.id.slice(0, 60) + '\nmapping: ' + (p.mapping || 'none (flight stick)') + '\naxes: ' + p.axes.map((a, i) => i + ':' + a).join('  ') + '\nbuttons pressed: ' + p.buttons.map((b, i) => b ? i : null).filter(x => x !== null).join(', '); }, 150);
      let binding = false;
      r.querySelectorAll('button.bind').forEach(b => b.addEventListener('click', async () => {
        if (binding) return; binding = true; W.bindingInput = true;
        const kind = b.dataset.kind, key = b.dataset.joy || b.dataset.joyb || b.dataset.padb, old = b.textContent;
        b.classList.add('listening');
        if (kind === 'axis') {
          b.textContent = (axHint[key] || 'Move the control') + '…';
          const a = await this.app.input.listenAxis(8000);
          if (a) {
            b.dataset.val = a.axis; b.textContent = bindTxt(a.axis, 'axis');
            // the direction it moved sets the invert switch: right, back, forward and right pedal are positive
            const invKey = { roll: 'invRoll', pitch: 'invPitch', throttle: 'invThrottle', yaw: 'invYaw' }[key];
            const cb = r.querySelector('[data-inv="' + invKey + '"]'); if (cb) cb.checked = a.dir < 0;
          } else b.textContent = old;
        } else {
          b.textContent = 'Press a button…';
          const k = await this.app.input.listenButton(6000, !!b.dataset.joyb);
          if (k >= 0) { b.dataset.val = k; b.textContent = bindTxt(k, 'button'); } else b.textContent = old;
        }
        b.classList.remove('listening'); binding = false; setTimeout(() => { W.bindingInput = false; }, 250);
      }));
      r.querySelectorAll('button.bindclr').forEach(c => c.addEventListener('click', () => { const b = c.previousElementSibling; b.dataset.val = -1; b.textContent = bindTxt(-1); }));
      this.on('#fs', () => { if (window.wosAPI) window.wosAPI.toggleFullscreen(); else if (document.fullscreenElement) document.exitFullscreen(); else document.documentElement.requestFullscreen(); });
      this.on('#save', async () => {
        clearInterval(id);
        S.volClouds = r.querySelector('#vclouds').value; S.bloom = r.querySelector('#bloom').checked; S.motionBlur = r.querySelector('#mblur').checked; S.reflections = r.querySelector('#refl').checked; S.fog = r.querySelector('#fogc').checked;
        S.flightModel = r.querySelector('#fm').value; S.gloc = r.querySelector('#gloc').checked; { const tv = r.querySelector('#turb').value; S.turbulence = tv === 'off' ? false : tv === 'strong' ? 'strong' : true; } S.coldStart = r.querySelector('#coldstart').checked; S.aiPhysics = r.querySelector('#aiphys').checked; S.approachControl = r.querySelector('#appctl').value; S.warnVoice = r.querySelector('#warnvoice').checked; S.chatter = r.querySelector('#chatter').checked;
        S.volume = +r.querySelector('#vol').value; S.voice = r.querySelector('#voice').checked; S.quality = r.querySelector('#quality').value; S.laptop = S.quality === 'laptop'; if (S.laptop) S.quality = 'low'; S.godRays = r.querySelector('#godrays').value; S.resolution = r.querySelector('#resmode').value; S.showFps = r.querySelector('#showfps').checked; { const e = document.getElementById('fps'); if (e && !S.showFps) e.style.display = 'none'; } S.timeOfDay = r.querySelector('#tod').value; S.weather = r.querySelector('#wx').value; S.fov = +r.querySelector('#fov').value; S.units = r.querySelector('#units').value; S.hudStyle = r.querySelector('#hudstyle').value; S.season = r.querySelector('#season').value; S.markings = r.querySelector('#markings').value; S.cockpitView = r.querySelector('#pitview').checked; S.guide = r.querySelector('#guide').value; S.atc = r.querySelector('#atc').checked; S.atcTraffic = r.querySelector('#atctr').checked; S.lookReturn = r.querySelector('#lookret').value === '1'; S.headTrack = r.querySelector('#headtrk').value; S.vr = r.querySelector('#vrmode').value; S.updates = r.querySelector('#updates').value; if (W.XR) W.XR.headSetting(S);
        S.invertPitch = r.querySelector('#inv').checked; S.mouseSteer = r.querySelector('#ms').checked; S.mouseCapture = r.querySelector('#mcap').checked; S.invertLook = r.querySelector('#invlook').checked; S.mouseSens = +r.querySelector('#msens').value; S.kbSens = +r.querySelector('#ksens').value; S.deadzone = +r.querySelector('#dz').value;
        r.querySelectorAll('[data-joy]').forEach(e => { J[e.dataset.joy] = +e.dataset.val; });
        r.querySelectorAll('[data-joyb]').forEach(e => { J[e.dataset.joyb] = +e.dataset.val; });
        r.querySelectorAll('[data-inv]').forEach(e => { J[e.dataset.inv] = e.checked; });
        S.pad = S.pad || Object.assign({}, W.DEFAULT_SETTINGS.pad);
        r.querySelectorAll('[data-padb]').forEach(e => { S.pad[e.dataset.padb] = +e.dataset.val; });
        S.rumble = r.querySelector('#rumble').checked; S.invertPadPitch = r.querySelector('#padinv').checked; S.padLook = r.querySelector('#padlook').value;
        this.app.input.settings = S; W.audio.setVolume(S.volume); W.audio.voiceOn = S.voice;
        await W.Saves.saveSettings(S);
        back();
      });
    }
    controls(back) {
      this.show(`<h2>Controls</h2><div class="grid2">${this.keyCard()}
        <div class="card keys"><h3>Gamepad (standard layout)</h3><table>
        <tr><td>Left stick</td><td>Pitch and roll</td></tr><tr><td>Right stick (horizontal)</td><td>Rudder</td></tr><tr><td>RT / LT</td><td>Throttle up / down</td></tr>
        <tr><td>A</td><td>Gun</td></tr><tr><td>B</td><td>Fire selected weapon</td></tr><tr><td>X / Y</td><td>Flaps / gear</td></tr><tr><td>LB / RB</td><td>Brakes (speed brake in the air) / hook</td></tr>
        <tr><td>D-pad up / down</td><td>Launch / nozzles</td></tr><tr><td>D-pad left / right</td><td>Target / drop</td></tr><tr><td>Left stick click</td><td>Change weapon</td></tr><tr><td>View / Menu</td><td>Camera / pause</td></tr></table>
        <h3>Flight stick</h3><p class="small">Axes and main buttons are set in Settings. Extra buttons: 6 target, 7 launch, 8 nozzles, 9 pause, 10 camera, 11 drop.</p>
        <h3>Flying tips</h3><ul class="small"><li>Pull back (S, Down arrow, stick back) to raise the nose.</li><li>Rotate for take-off at about the stall speed shown in the briefing.</li><li>On approach, fly about 1.3× the stall speed with gear and full flaps.</li><li>The circle on the HUD is where the aircraft is actually going.</li></ul></div></div>
        <div class="row"><button class="btn primary" id="back">Back</button></div>`);
      this.on('#back', back);
    }
  }
  W.UI = UI; W.UIPreview = Preview;
})();

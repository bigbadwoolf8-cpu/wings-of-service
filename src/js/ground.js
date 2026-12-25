// Ground-duty mini-jobs for trainees removed from flight training.
'use strict';
(function () {
  const W = window.WOS;
  const shuffle = a => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const el = (html) => { const d = document.createElement('div'); d.innerHTML = html.trim(); return d.firstChild; };

  const JOBS = {
    preflight: { name: 'Pre-flight inspection', who: 'Maintenance', desc: 'Walk around the jet before the pilot steps. Read each check and decide: serviceable, or write it up and ground the aircraft.' },
    suitup: { name: 'Suit up the pilot', who: 'Aircrew flight equipment', desc: 'Dress the pilot in the right order. You see the checklist for a few seconds, then it is from memory.' },
    loadout: { name: 'Fuel and arm', who: 'Load crew', desc: 'Stop the fuel truck in the planned band, then load each pylon as shown on the load card.' },
    marshal: { name: 'Marshal the jet', who: 'Flight line', desc: 'Guide a taxiing aircraft into its parking box with hand signals: left, right, slow, stop.' },
    press: { name: 'Press briefing', who: 'Public affairs', desc: 'Answer questions from reporters at the base. Be clear and honest, but never give away operational details.' },
  };
  W.GROUND_JOBS = JOBS;

  const CHECKS = [
    ['Pitot tube', 'Cover removed, tube clear', 'Red "REMOVE BEFORE FLIGHT" cover still fitted'],
    ['Nose tyre', 'Pressure 150 psi (limits 140–160), tread good', 'Pressure 118 psi (limits 140–160)'],
    ['Left main tyre', 'Pressure 205 psi (limits 190–215), tread good', 'Cord showing through the tread'],
    ['Right main tyre', 'Pressure 198 psi (limits 190–215), tread good', 'Pressure 232 psi (limits 190–215)'],
    ['Engine intake', 'Clear, no foreign objects', 'Loose rag inside the intake lip'],
    ['Main gear bay hydraulics', 'Lines dry, no leaks', 'Hydraulic fluid dripping, one drop every 3 s'],
    ['Left aileron', 'Full free movement, hinge pins secure', 'Hinge pin safety wire missing'],
    ['Right flap', 'Flush, no damage', 'Dent 4 cm deep on the trailing edge'],
    ['Ejection seat', 'Ground safety pins fitted, streamers visible', 'Seat cartridge inspection date expired'],
    ['Oxygen system', 'Pressure 1,800 psi (minimum 1,500)', 'Pressure 900 psi (minimum 1,500)'],
    ['Fuel panel', 'Cap latched, no seepage', 'Cap unlatched, fuel smell'],
    ['Static ports', 'Clear', 'Tape still over the port after washing'],
    ['Navigation lights', 'All working', 'Right wingtip light not working'],
    ['Canopy', 'Clean, seal intact', 'Crack 6 cm long at the frame'],
  ];

  function frame(c, title, sub) {
    c.innerHTML = '';
    const f = el('<div class="job"><div class="job-head"><h2>' + title + '</h2><div class="job-timer"></div></div><p class="muted">' + sub + '</p><div class="job-body"></div></div>');
    c.appendChild(f);
    return { body: f.querySelector('.job-body'), timer: f.querySelector('.job-timer') };
  }
  function countdown(timerEl, secs, onEnd) {
    const end = performance.now() + secs * 1000;
    const id = setInterval(() => {
      const left = Math.max(0, (end - performance.now()) / 1000);
      timerEl.textContent = Math.ceil(left) + ' s';
      if (left <= 0) { clearInterval(id); onEnd(); }
    }, 200);
    return { stop: () => clearInterval(id), left: () => Math.max(0, (end - performance.now()) / 1000) };
  }

  W.runGroundJob = function (type, c, ctx, done) {
    const fn = { preflight, suitup, loadout, marshal, press }[type];
    fn(c, ctx, done);
  };

  function preflight(c, ctx, done) {
    const ui = frame(c, 'Pre-flight inspection: ' + ctx.acName, JOBS.preflight.desc);
    const items = shuffle(CHECKS).slice(0, 10).map(x => ({ name: x[0], ok: x[1], bad: x[2], fault: false, judged: null }));
    const nf = 2 + Math.floor(Math.random() * 3);
    shuffle(items.map((_, i) => i)).slice(0, nf).forEach(i => { items[i].fault = true; });
    const grid = el('<div class="grid5"></div>'); ui.body.appendChild(grid);
    const finish = el('<button class="btn primary" disabled>Sign the aircraft off</button>'); ui.body.appendChild(finish);
    let ended = false;
    const end = () => {
      if (ended) return; ended = true; timer.stop();
      let sc = 0, missed = 0, falseCalls = 0;
      items.forEach(it => { if (it.judged === null) { missed += it.fault ? 1 : 0; return; } if ((it.judged === 'bad') === it.fault) sc += 10; else if (it.fault) { missed++; } else falseCalls++; });
      sc = Math.max(0, sc - missed * 10);
      done(sc, missed ? missed + ' fault' + (missed > 1 ? 's' : '') + ' missed. The jet would have flown with a defect.' : falseCalls ? falseCalls + ' good item' + (falseCalls > 1 ? 's' : '') + ' written up unnecessarily, which delays the sortie.' : 'Every check called correctly.');
    };
    const timer = countdown(ui.timer, 100, end);
    items.forEach(it => {
      const card = el('<div class="card check"><b>' + it.name + '</b><div class="reading muted">Click to inspect</div><div class="row hidden"><button class="btn sm good">Serviceable</button><button class="btn sm bad">Write it up</button></div></div>');
      card.addEventListener('click', e => {
        if (card.dataset.open) return; card.dataset.open = 1;
        card.querySelector('.reading').textContent = 'Inspecting...';
        setTimeout(() => { card.querySelector('.reading').textContent = it.fault ? it.bad : it.ok; card.querySelector('.row').classList.remove('hidden'); }, 450);
      });
      card.querySelector('.good').onclick = ev => { ev.stopPropagation(); it.judged = 'ok'; card.classList.add('judged-ok'); card.classList.remove('judged-bad'); check(); };
      card.querySelector('.bad').onclick = ev => { ev.stopPropagation(); it.judged = 'bad'; card.classList.add('judged-bad'); card.classList.remove('judged-ok'); check(); };
      grid.appendChild(card);
    });
    function check() { finish.disabled = items.some(i => i.judged === null); }
    finish.onclick = end;
  }

  function suitup(c, ctx, done) {
    const ui = frame(c, 'Suit up the pilot', JOBS.suitup.desc);
    const order = ['Anti-G trousers', 'Torso harness', 'Survival vest', 'Helmet', 'Oxygen mask: connect and flow check', 'Strap in and remove seat pins'];
    const list = el('<ol class="checklist">' + order.map(o => '<li>' + o + '</li>').join('') + '</ol>');
    ui.body.appendChild(list);
    let mistakes = 0, idx = 0, t0;
    const cd = countdown(ui.timer, 6, () => {
      list.remove();
      const p = el('<p>Dress the pilot. Click the items in order.</p>'); ui.body.appendChild(p);
      const wrap = el('<div class="grid3"></div>'); ui.body.appendChild(wrap);
      const prog = el('<div class="progress"></div>'); ui.body.appendChild(prog);
      t0 = performance.now();
      shuffle(order).forEach(o => {
        const b = el('<button class="btn big">' + o + '</button>');
        b.onclick = () => {
          if (o === order[idx]) { b.disabled = true; b.classList.add('good'); idx++; prog.textContent = idx + ' / ' + order.length; W.audio.blip(700, 0.08, 0.1); if (idx === order.length) fin(); }
          else { mistakes++; b.classList.add('shake'); setTimeout(() => b.classList.remove('shake'), 400); W.audio.blip(200, 0.15, 0.12); }
        };
        wrap.appendChild(b);
      });
      ui.timer.textContent = '';
    });
    function fin() {
      const secs = (performance.now() - t0) / 1000;
      const sc = Math.max(0, Math.round(100 - mistakes * 14 - Math.max(0, secs - 10) * 2));
      done(sc, mistakes ? mistakes + ' step' + (mistakes > 1 ? 's' : '') + ' out of order. The pilot had to wait.' : 'Pilot dressed correctly in ' + secs.toFixed(0) + ' s.');
    }
  }

  function loadout(c, ctx, done) {
    const ui = frame(c, 'Fuel and arm: ' + ctx.acName, JOBS.loadout.desc);
    const target = 55 + Math.floor(Math.random() * 30);
    ui.body.appendChild(el('<p>Load card: fuel <b>' + target + '%</b> (±3%).</p>'));
    const gauge = el('<div class="gauge"><div class="band"></div><div class="needle"></div></div>'); ui.body.appendChild(gauge);
    gauge.querySelector('.band').style.left = (target - 3) + '%'; gauge.querySelector('.band').style.width = '6%';
    const stopB = el('<button class="btn primary">Stop fuel flow</button>'); ui.body.appendChild(stopB);
    let v = 0, running = true, fuelScore = 0;
    const tick = () => { if (!running) return; v += 0.35 + v * 0.004; if (v > 100) v = 100; gauge.querySelector('.needle').style.left = v + '%'; if (v >= 100) stop(); else requestAnimationFrame(tick); };
    requestAnimationFrame(tick);
    function stop() { running = false; stopB.disabled = true; const err = Math.abs(v - target); fuelScore = err <= 3 ? 50 : Math.max(0, 50 - (err - 3) * 6); ui.body.appendChild(el('<p>Fuel stopped at ' + v.toFixed(0) + '% (target ' + target + '%).</p>')); pylons(); }
    stopB.onclick = stop;
    function pylons() {
      const weapons = ctx.weapons.length ? ctx.weapons : ['Practice bomb', 'Fuel tank', 'Empty'];
      const card = [0, 1, 2, 3, 4].map(() => weapons[Math.floor(Math.random() * weapons.length)]);
      ui.body.appendChild(el('<p>Load card: ' + card.map((w, i) => 'Pylon ' + (i + 1) + ': <b>' + w + '</b>').join(' · ') + '</p>'));
      const row = el('<div class="grid5"></div>'); ui.body.appendChild(row);
      const loaded = [null, null, null, null, null];
      let sel = null;
      const pyl = card.map((_, i) => { const p = el('<div class="card pylon">Pylon ' + (i + 1) + '<div class="muted">empty</div></div>'); p.onclick = () => { sel = i; pyl.forEach(x => x.classList.remove('sel')); p.classList.add('sel'); }; row.appendChild(p); return p; });
      const wrow = el('<div class="row"></div>'); ui.body.appendChild(wrow);
      Array.from(new Set(weapons.concat(['Empty']))).forEach(w => { const b = el('<button class="btn sm">' + w + '</button>'); b.onclick = () => { if (sel === null) return; loaded[sel] = w; pyl[sel].querySelector('.muted').textContent = w; }; wrow.appendChild(b); });
      const fin = el('<button class="btn primary">Report the jet ready</button>'); ui.body.appendChild(fin);
      fin.onclick = () => {
        let ok = 0; loaded.forEach((w, i) => { if (w === card[i] || (!w && card[i] === 'Empty')) ok++; });
        const sc = Math.round(fuelScore + ok * 10);
        done(sc, ok + ' of 5 pylons loaded to the card. Fuel ' + (fuelScore >= 50 ? 'on target.' : 'off target.'));
      };
    }
  }

  function marshal(c, ctx, done) {
    const ui = frame(c, 'Marshal the jet', JOBS.marshal.desc + ' Keys: ← → to turn, ↓ to slow, Space to stop (or use the buttons).');
    const cv = el('<canvas width="760" height="440" class="marshal"></canvas>'); ui.body.appendChild(cv);
    const btns = el('<div class="row"><button class="btn" data-k="L">◀ Turn left</button><button class="btn" data-k="S">▼ Slow</button><button class="btn danger" data-k="X">■ Stop</button><button class="btn" data-k="R">Turn right ▶</button></div>');
    ui.body.appendChild(btns);
    const x = cv.getContext('2d');
    const box = { x: 380 + (Math.random() - 0.5) * 300, y: 70 };
    const a = { x: 120 + Math.random() * 500, y: 420, h: -Math.PI / 2 + (Math.random() - 0.5) * 0.6, v: 26, turn: 0 };
    let cmd = null, stopped = false, t = 0, last = performance.now(), crashed = false;
    const key = e => { if (e.code === 'ArrowLeft') cmd = 'L'; if (e.code === 'ArrowRight') cmd = 'R'; if (e.code === 'ArrowDown') cmd = 'S'; if (e.code === 'Space') { cmd = 'X'; e.preventDefault(); } };
    window.addEventListener('keydown', key);
    btns.querySelectorAll('button').forEach(b => b.onclick = () => { cmd = b.dataset.k; });
    const cones = [[box.x - 70, box.y], [box.x + 70, box.y], [box.x - 70, box.y + 90], [box.x + 70, box.y + 90]];
    function loop(now) {
      const dt = Math.min(0.05, (now - last) / 1000); last = now; t += dt;
      if (!stopped) {
        if (cmd === 'L') a.turn = -0.7; else if (cmd === 'R') a.turn = 0.7; else a.turn *= 0.9;
        if (cmd === 'S') a.v = Math.max(6, a.v - 20 * dt);
        if (cmd === 'X') { a.v = Math.max(0, a.v - 40 * dt); if (a.v <= 0) { stopped = true; } }
        if (cmd === 'L' || cmd === 'R') cmd = null;
        a.h += a.turn * dt + (Math.random() - 0.5) * 0.15 * dt;
        a.x += Math.cos(a.h) * a.v * dt; a.y += Math.sin(a.h) * a.v * dt;
        cones.forEach(cn => { if (Math.hypot(a.x - cn[0], a.y - cn[1]) < 16) { crashed = true; stopped = true; } });
        if (a.y < 0 || a.x < 0 || a.x > 760) { stopped = true; }
      }
      // draw
      x.fillStyle = '#3b3f43'; x.fillRect(0, 0, 760, 440);
      x.strokeStyle = '#f2c22e'; x.lineWidth = 3; x.setLineDash([10, 8]); x.strokeRect(box.x - 55, box.y, 110, 90); x.setLineDash([]);
      x.beginPath(); x.moveTo(box.x, box.y + 90); x.lineTo(box.x, 440); x.stroke();
      cones.forEach(cn => { x.fillStyle = '#ff7a1a'; x.beginPath(); x.arc(cn[0], cn[1], 7, 0, 7); x.fill(); });
      x.save(); x.translate(a.x, a.y); x.rotate(a.h + Math.PI / 2);
      x.fillStyle = '#cfd6dc'; x.beginPath(); x.moveTo(0, -28); x.lineTo(5, -8); x.lineTo(30, 8); x.lineTo(30, 13); x.lineTo(5, 8); x.lineTo(4, 20); x.lineTo(12, 26); x.lineTo(-12, 26); x.lineTo(-4, 20); x.lineTo(-5, 8); x.lineTo(-30, 13); x.lineTo(-30, 8); x.lineTo(-5, -8); x.closePath(); x.fill();
      x.restore();
      // marshaller
      x.fillStyle = '#ffd400'; x.beginPath(); x.arc(box.x, box.y - 22, 9, 0, 7); x.fill();
      x.fillStyle = '#fff'; x.font = '14px Bahnschrift, Arial'; x.fillText('You', box.x - 12, box.y - 38);
      if (stopped) {
        window.removeEventListener('keydown', key);
        const cx = box.x, cy = box.y + 45;
        const d = Math.hypot(a.x - cx, a.y - cy), hd = a.h + Math.PI / 2, hErr = Math.abs(Math.atan2(Math.sin(hd), Math.cos(hd)));
        const sc = crashed ? 0 : Math.max(0, Math.round(100 - d * 1.2 - hErr * 40));
        setTimeout(() => done(sc, crashed ? 'The jet hit a cone: wingtip damage, aircraft grounded.' : 'Stopped ' + Math.round(d / 2) + ' m from the parking mark, ' + Math.round(hErr * 57) + '° off the line.'), 600);
        return;
      }
      requestAnimationFrame(loop);
    }
    requestAnimationFrame(loop);
  }

  function press(c, ctx, done) {
    const ui = frame(c, 'Press briefing at ' + ctx.base, JOBS.press.desc);
    const Q = [
      ['A local reporter asks: "Why are jets flying so low over the town at night?"', ['"Night training is part of keeping crews current. We publish the schedule, and residents can call our community line with concerns."', 1], ['"The low-level routes are at 250 ft between 2300 and 0100 on Tuesdays, heading to the north range."', 0], ['"No comment. Next question."', 0.4]],
      ['"How many aircraft are deploying overseas next month?"', ['"We do not discuss future deployments, but our crews train to be ready when called."', 1], ['"Twelve, leaving on the 14th from runway 36."', 0], ['"That\'s classified, obviously. Why would you even ask?"', 0.3]],
      ['"There were reports of an emergency landing last week. What happened?"', ['"An aircraft returned with a technical warning and landed safely. The crew are fine and an investigation is under way, as is normal."', 1], ['"The left engine fuel pump failed. That fleet has had the same fault on four jets."', 0], ['"Nothing happened."', 0.2]],
      ['"A student asks: what does it take to become a pilot here?"', ['"Fitness, good grades in maths and physics, and a lot of hard work. Our recruiting office runs open days."', 1], ['"Mostly luck, honestly."', 0.3], ['"You need to pass a medical board, the pilot aptitude test, and then our instructors fail about a third of each course."', 0.7]],
      ['"Is it true the base will close?"', ['"I have not seen any decision on that. If something changes, the official announcement will come from headquarters."', 1], ['"Between us, the budget papers say it closes in two years."', 0], ['"Ask somebody else."', 0.2]],
      ['"What is that new antenna on the hangar roof for?"', ['"It is part of normal base communications upgrades. I can\'t go into technical details."', 1], ['"It is the new secure datalink for the ' + ctx.acName + ' squadron, range about 300 km."', 0], ['"What antenna?"', 0.4]],
      ['"How do you keep noise down for the school near the runway?"', ['"We avoid flying over the school during class hours where we can, and we use quieter departure procedures."', 1], ['"We don\'t. Jets are loud."', 0.2], ['"We fly the arrivals over the river instead, usually at 1,200 ft from 0900."', 0.5]],
    ];
    const qs = shuffle(Q).slice(0, 5);
    let i = 0, total = 0, leaks = 0;
    const box = el('<div></div>'); ui.body.appendChild(box);
    function next() {
      if (i >= qs.length) { done(Math.round(total / qs.length * 100), leaks ? leaks + ' answer' + (leaks > 1 ? 's' : '') + ' gave away operational details. The commander was not pleased.' : 'Clear, honest answers without giving anything away.'); return; }
      const q = qs[i];
      box.innerHTML = '<h3>Question ' + (i + 1) + ' of ' + qs.length + '</h3><p class="quote">' + q[0] + '</p>';
      shuffle(q.slice(1)).forEach(a => {
        const b = el('<button class="btn answer">' + a[0] + '</button>');
        b.onclick = () => { total += a[1]; if (a[1] === 0) leaks++; i++; W.audio.blip(a[1] >= 1 ? 800 : a[1] === 0 ? 180 : 450, 0.12, 0.1); next(); };
        box.appendChild(b);
      });
    }
    next();
  }
})();

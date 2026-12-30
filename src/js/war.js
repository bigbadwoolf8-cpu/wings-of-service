// A living war for the dynamic campaign: named sectors along a front that moves, forward airbases that
// fall and are retaken, an enemy supply line that convoy strikes can cut, and a story told from the
// point of view of the nation the player serves.
'use strict';
(function () {
  const W = window.WOS;
  const clamp = W.clamp;
  const pick = a => a[Math.floor(Math.random() * a.length)];
  const C = W.Campaign;
  if (!C) return;

  const PLACES = ['Harrow Ridge', 'Kessel Ford', 'Valen Pass', 'Orrin Gap', 'Marsh Point', 'Tollbridge', 'Caldera Heights', 'Ashby Junction', 'Greywater', 'Linden Crossing', 'Fennick Hills', 'Stoneport', 'Dunmore Flats', 'Corve Bridge', 'Ellis Narrows', 'Brandt Woods'];
  const NS = 7;          // sectors, from our rear (0) to the enemy rear (6)
  const OUR_BASE = 2, THEIR_BASE = 4;
  // the power each nation fights in its campaigns, and how its commanders talk about the war
  const STORY = {
    US: {
      enemy: 'the Karsk Directorate', foe: 'Karsk',
      open: ['The Karsk Directorate has crossed the coastal border at dawn. The Republic calls its Air Corps to defend a thousand harbours.', 'Karsk armour is massing again behind the hills. Command wants the coast held and the air above it ours.', 'A new Karsk offensive is under way. The Republic will not give up a single harbour.'],
      gain: 'Aurelian troops have pushed into %s. The coast road is open again.',
      loss: 'Karsk forces have taken %s. Refugees are moving toward the harbours.',
      baseLost: 'Our forward field at %s is under artillery fire and has been abandoned. The squadron falls back to %s.',
      baseBack: '%s is back in Aurelian hands. The squadron returns to its forward field.',
      theirBase: 'Karsk fighters have lost their forward airfield at %s.',
      cut: 'The Karsk supply road is cut. Their front-line units are running short of fuel and shells.',
      win: 'The Directorate has asked for a ceasefire. Virtus, Libertas, Unitas.',
      lose: 'The line has broken. The Republic pulls its squadrons back to regroup for the next round.'
    },
    IN: {
      enemy: 'the Velan Khaganate', foe: 'Velan',
      open: ['Velan columns have crossed into the eastern provinces. The Federation answers as one.', 'The Khaganate is probing the mountain passes again. Hold the provinces, keep the federation whole.', 'Velan forces have opened a new front in the north. Out of many, one sky.'],
      gain: 'Federal troops have liberated %s. The provincial council sends its thanks.',
      loss: 'Velan forces now hold %s. The province asks when the Air Force will come.',
      baseLost: 'The field at %s has been overrun. The squadron moves back to %s.',
      baseBack: '%s has been liberated. The squadron moves forward again.',
      theirBase: 'The Velan forward airbase at %s has fallen to federal troops.',
      cut: 'The Velan supply line through the passes is cut. Their divisions are starving for supplies.',
      win: 'The Khaganate has withdrawn behind the old border. Harmony returns to the provinces.',
      lose: 'The eastern provinces cannot be held. The Federation regroups for a new campaign.'
    },
    UK: {
      enemy: 'the Ostrava Pact', foe: 'Ostravan',
      open: ['The Ostrava Pact has landed troops on the northern coast. For king and country, the Royal squadrons fly.', 'Pact armour is moving on the old border forts. The crown asks its pilots to hold the north.', 'The Pact has begun a new offensive in the highlands. Wessmark stands.'],
      gain: 'Royal troops have retaken %s. The banners fly over it again.',
      loss: 'Ostravan forces have taken %s. The town\'s garrison has withdrawn.',
      baseLost: 'The forward station at %s has been lost. The squadron withdraws to %s.',
      baseBack: '%s is held by the crown once more. The squadron returns.',
      theirBase: 'The Ostravan forward airfield at %s has been captured.',
      cut: 'The Pact\'s supply columns are cut. Their forward troops are on half rations.',
      win: 'The Ostrava Pact has sued for peace. Pro Rege et Patria.',
      lose: 'The northern line has fallen. The crown withdraws its squadrons to fight another day.'
    },
    RU: {
      enemy: 'the Seren League', foe: 'Seren',
      open: ['The Seren League has attacked the frontier foundry towns. The Union defends what it has built.', 'League forces are gathering at the river crossings. Work, unity, defence.', 'A new League offensive has begun across the steppe. The Union answers.'],
      gain: 'Union forces have retaken %s. The foundries there will work again.',
      loss: 'League troops have occupied %s. The foundry workers have been evacuated.',
      baseLost: 'The forward base at %s is lost. The regiment moves to %s.',
      baseBack: '%s has been recaptured. The regiment moves forward.',
      theirBase: 'The League\'s forward airfield at %s is in Union hands.',
      cut: 'The League\'s railway and road supply are cut. Their front is short of everything.',
      win: 'The Seren League has signed an armistice. Labor, Unitas, Defensio.',
      lose: 'The front has given way. The Union pulls back its regiments to rebuild.'
    }
  };
  const storyFor = s => STORY[s && s.nation] || STORY.US;
  W.WAR_STORY = STORY;

  function owner(c, i) {
    const th = (i - (NS - 1) / 2) * 26;
    return c.front >= th + 9 ? 'ours' : c.front <= th - 9 ? 'theirs' : 'contested';
  }
  function setup(c, s) {
    if (c.sectors) return c;
    const names = PLACES.slice().sort(() => Math.random() - 0.5).slice(0, NS);
    c.sectors = names.map((n, i) => ({ name: n, own: null }));
    c.sectors.forEach((x, i) => { x.own = owner(c, i); });
    c.supply = c.supply === undefined ? 70 : c.supply;
    c.ourBase = { name: c.sectors[OUR_BASE].name, lost: false };
    c.theirBase = { name: c.sectors[THEIR_BASE].name, lost: false };
    c.news = c.news || [];
    const st = storyFor(s);
    c.enemy = st.enemy;
    c.news.unshift(pick(st.open));
    return c;
  }
  C.depth = function (c) { c = c || W.CAMPAIGN; return c ? clamp(1 + (c.front || 0) / 350, 0.8, 1.3) : 1; };
  C.supplyText = function (c) { const v = c.supply; return v < 25 ? 'cut' : v < 50 ? 'strained' : v < 80 ? 'flowing' : 'strong'; };

  const ensure = C.ensure.bind(C);
  C.ensure = function (s) { const c = ensure(s); if (c) setup(c, s); return c; };
  const fresh = C.fresh.bind(C);
  C.fresh = function (phase) { const c = fresh(phase); c.supply = 70; return c; };
  const prio = C.priorities.bind(C);
  C.priorities = function (c, kinds) {
    // a strong enemy supply line makes interdiction the priority; a strong enemy fleet calls for maritime strike
    const out = prio(c, kinds);
    if (kinds.includes('interdict') && (c.supply || 0) > 60 && Math.random() < 0.7) { out.splice(out.indexOf('interdict'), 1); out.unshift('interdict'); }
    return out;
  };

  const apply = C.apply.bind(C);
  C.apply = function (s, kind, r) {
    const c0 = this.ensure(s); if (!c0 || r.aborted) return apply(s, kind, r);
    const op = c0.op, st = storyFor(s), prevSupply = c0.supply;
    const ok = r.passed, ex = r.extra || {};
    // supply line: convoy strikes cut it, strikes on depots dent it, failures let it recover
    if (kind === 'interdict') c0.supply += ok ? -22 : 8;
    else if ((kind === 'strike' || kind === 'deep' || kind === 'strikeNight') && ok) c0.supply -= 6;
    if (kind === 'antiship') { if (ok) { c0.supply -= 10; c0.front += 4; } else c0.front -= 3; }
    if (ex.heloKills) c0.ground -= ex.heloKills * 2;
    // the enemy rebuilds faster with full supply lines, and starves when they are cut
    const extra = (c0.supply - 50) / 35;
    let msg = apply(s, kind, r);
    const c = s.squadron.campaign;
    if (c !== c0) {
      // the operation ended: close the story and open the next one
      setup(c, s);
      c.news.unshift((c0.front >= 100 || (c0.air < 15 && c0.sam < 15)) ? st.win : st.lose);
      return msg + ' ' + c.news[0];
    }
    c.air = clamp(c.air + extra, 0, 120); c.sam = clamp(c.sam + extra, 0, 120); c.ground = clamp(c.ground + extra * 1.5, 0, 120);
    c.supply = clamp(c.supply + 3, 0, 100);
    const news = [];
    if (prevSupply >= 25 && c.supply < 25) news.push(st.cut);
    // sectors change hands as the front moves
    c.sectors.forEach((x, i) => {
      const o = owner(c, i);
      if (o === x.own) return;
      const was = x.own; x.own = o;
      if (o === 'ours' && was !== 'ours') news.push(st.gain.replace('%s', x.name));
      if (o === 'theirs' && was !== 'theirs') news.push(st.loss.replace('%s', x.name));
    });
    // forward airbases
    const ourB = c.sectors[OUR_BASE], thB = c.sectors[THEIR_BASE];
    if (!c.ourBase.lost && ourB.own === 'theirs') {
      c.ourBase.lost = true; c.ourBase.home = s.assignment.base;
      const rear = c.sectors[0].name + ' rear field';
      news.push(st.baseLost.replace('%s', ourB.name).replace('%s', rear));
      c.air += 6;
      W.Career.addLog(s, 'The squadron fell back from ' + ourB.name + ' to ' + rear + '.');
    } else if (c.ourBase.lost && ourB.own === 'ours') {
      c.ourBase.lost = false; news.push(st.baseBack.replace('%s', ourB.name));
      W.Career.addLog(s, 'The squadron returned to its forward field at ' + ourB.name + '.');
    }
    if (!c.theirBase.lost && thB.own === 'ours') {
      c.theirBase.lost = true; c.air = clamp(c.air - 15, 0, 120); news.push(st.theirBase.replace('%s', thB.name));
      W.Career.addLog(s, 'The enemy forward airbase at ' + thB.name + ' was captured.');
    } else if (c.theirBase.lost && thB.own !== 'ours') c.theirBase.lost = false;
    if (news.length) { c.news = news.concat(c.news).slice(0, 12); msg += ' ' + news.join(' '); }
    return msg;
  };
  C.homeBase = function (s) { const c = s.squadron && s.squadron.campaign; return c && c.ourBase && c.ourBase.lost ? c.sectors[0].name + ' rear field' : s.assignment.base; };

  // ---------------- theatre map: the real ground with the sectors, the front line, bases and supply road ----------------
  W.drawTheatreMap = function (cv, c) {
    if (!cv || !c || !c.sectors) return;
    const T = THREE, g = cv.getContext('2d'), w = cv.width, h = cv.height;
    const SXv = W.SEA || 1;
    const dir = new T.Vector3(-0.55 * SXv, 0, -0.83).normalize(), side = new T.Vector3(-dir.z, 0, dir.x);
    const D0 = 6000, D1 = 110000, span = 70000;
    // map frame: along the front axis (up on the map) and across it
    const at = (a, b) => ({ x: dir.x * a + side.x * b, z: dir.z * a + side.z * b });
    const sx = w / span, sy = h / (D1 - D0);
    const X = b => w / 2 + b * sx, Y = a => h - (a - D0) * sy;
    const img = g.createImageData(w, h), N = 3;
    for (let j = 0; j < h; j += N) for (let i = 0; i < w; i += N) {
      const a = D0 + (h - j) / sy, b = (i - w / 2) / sx, p = at(a, b);
      const e = W.terrainHeight ? W.terrainHeight(p.x, p.z) : 0;
      let r, gg, bb;
      if (e <= 0.5) { r = 28; gg = 52; bb = 78; } else { const k = Math.min(1, e / 1400); r = 58 + k * 110; gg = 74 + k * 80; bb = 52 + k * 60; }
      for (let dj = 0; dj < N && j + dj < h; dj++) for (let di = 0; di < N && i + di < w; di++) { const o = ((j + dj) * w + i + di) * 4; img.data[o] = r; img.data[o + 1] = gg; img.data[o + 2] = bb; img.data[o + 3] = 255; }
    }
    g.putImageData(img, 0, 0);
    const n = c.sectors.length, band = (D1 - D0 - 10000) / n;
    const col = { ours: 'rgba(62,143,98,0.30)', theirs: 'rgba(163,67,59,0.30)', contested: 'rgba(184,137,47,0.30)' };
    c.sectors.forEach((x, i) => { const a0 = D0 + 5000 + i * band; g.fillStyle = col[x.own]; g.fillRect(0, Y(a0 + band), w, band * sy); });
    // the front line: where ownership changes, drawn as a ragged line
    const fa = D0 + 5000 + band * (n / 2) + (c.front / 26) * band;
    g.strokeStyle = '#ff5a4a'; g.lineWidth = 3; g.beginPath();
    for (let i = 0; i <= 40; i++) { const xx = i / 40 * w, yy = Y(fa) + Math.sin(i * 1.7 + c.day) * 6 + Math.sin(i * 0.6) * 9; i ? g.lineTo(xx, yy) : g.moveTo(xx, yy); }
    g.stroke();
    g.font = '600 12px "Barlow Semi Condensed", Arial'; g.textAlign = 'left';
    c.sectors.forEach((x, i) => { const a = D0 + 5000 + (i + 0.5) * band; g.fillStyle = 'rgba(8,14,22,0.75)'; const tw = g.measureText(x.name).width; g.fillRect(8, Y(a) - 9, tw + 10, 17); g.fillStyle = '#f3f7f8'; g.fillText(x.name, 13, Y(a) + 4); });
    // airfields
    const field = (a, b, label, cl) => { const px = X(b), py = Y(a); g.fillStyle = cl; g.beginPath(); g.moveTo(px, py - 8); g.lineTo(px + 7, py + 6); g.lineTo(px - 7, py + 6); g.closePath(); g.fill(); g.fillStyle = '#f3f7f8'; g.textAlign = 'center'; g.fillText(label, px, py + 20); g.textAlign = 'left'; };
    field(D0 + 1000, 0, 'HOME', '#7dff9a');
    field(D0 + 5000 + 2.5 * band, -9000, c.ourBase.lost ? 'FWD (lost)' : 'FWD FIELD', c.ourBase.lost ? '#888' : '#7dff9a');
    field(D0 + 5000 + 4.5 * band, 11000, c.theirBase.lost ? 'ENEMY (taken)' : 'ENEMY FIELD', c.theirBase.lost ? '#7dff9a' : '#ff6060');
    // the enemy supply road from their rear to the front; crosses where it is cut
    g.strokeStyle = c.supply < 25 ? 'rgba(255,200,80,0.5)' : 'rgba(255,200,80,0.95)'; g.setLineDash([8, 6]); g.lineWidth = 2.5; g.beginPath();
    const sa = D1 - 6000, ea = fa + band * 0.5;
    for (let i = 0; i <= 12; i++) { const k = i / 12, a = sa + (ea - sa) * k, b = 14000 + Math.sin(k * 6) * 5000; i ? g.lineTo(X(b), Y(a)) : g.moveTo(X(b), Y(a)); }
    g.stroke(); g.setLineDash([]);
    if (c.supply < 50) { const cuts = c.supply < 25 ? 3 : 1; for (let i = 0; i < cuts; i++) { const k = 0.3 + i * 0.22, a = sa + (ea - sa) * k, b = 14000 + Math.sin(k * 6) * 5000, px = X(b), py = Y(a); g.strokeStyle = '#ffcf5a'; g.lineWidth = 3; g.beginPath(); g.moveTo(px - 6, py - 6); g.lineTo(px + 6, py + 6); g.moveTo(px + 6, py - 6); g.lineTo(px - 6, py + 6); g.stroke(); } }
    g.fillStyle = '#ffcf5a'; g.textAlign = 'right'; g.fillText('Supply road · ' + C.supplyText(c), w - 8, 16);
    g.textAlign = 'left'; g.fillStyle = '#ff8a7a'; g.fillText('Front, day ' + c.day, 10, Math.max(14, Y(fa) - 10));
  };

  // ---------------- theatre card: front strip, supply line, latest news ----------------
  W.theatreHTML = function (s, esc) {
    const c = C.ensure(s); if (!c) return '';
    const st = storyFor(s);
    const col = { ours: '#3e8f62', theirs: '#a3433b', contested: '#b8892f' };
    const strip = '<div style="display:flex;gap:3px;margin:8px 0 4px">' + c.sectors.map((x, i) => {
      const mark = i === OUR_BASE ? (c.ourBase.lost ? ' ✈︎ lost' : ' ✈︎') : i === THEIR_BASE ? (c.theirBase.lost ? ' ✈︎ taken' : ' ✈︎') : '';
      return '<div title="' + esc(x.name) + '" style="flex:1;min-width:0;padding:5px 4px;border-radius:3px;background:' + col[x.own] + ';color:#f3f7f8;font-size:11px;line-height:1.2;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">' + esc(x.name) + mark + '</div>';
    }).join('') + '</div><div class="small muted" style="display:flex;justify-content:space-between"><span>Our rear</span><span>Enemy rear</span></div>';
    const sup = Math.round(c.supply);
    const supBar = '<div class="small" style="margin-top:6px">Enemy supply line <span style="display:inline-block;width:120px;height:8px;background:#233;border-radius:4px;vertical-align:middle;margin-left:6px"><span style="display:block;height:8px;width:' + sup + '%;background:' + (sup > 70 ? '#ff6a5a' : sup > 40 ? '#ffc04d' : '#7dff9a') + ';border-radius:4px"></span></span> ' + C.supplyText(c) + '</div>';
    const news = (c.news || []).slice(0, 3).map((n, i) => '<p class="small' + (i ? ' muted' : '') + '">' + esc(n) + '</p>').join('');
    return '<div class="card"><h3>Operation ' + esc(c.op) + ' <span class="muted small">against ' + esc(st.enemy) + '</span></h3><canvas data-theatre width="560" height="320" style="width:100%;border-radius:4px;margin:6px 0"></canvas>' + strip + supBar + '<div style="margin-top:8px">' + news + '</div><p class="small muted">Squadron base: ' + esc(C.homeBase(s)) + '</p></div>';
  };
})();

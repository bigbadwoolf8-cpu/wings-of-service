// Career state: training progress, washout board, call signs, graduation draft, squadron and ground careers.
'use strict';
(function () {
  const W = window.WOS;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const rnd = (a, b) => a + Math.random() * (b - a);
  const hashStr = s => { let h = 0; for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0; return Math.abs(h); };

  const NAMES = {
    US: { f: ['James', 'Maria', 'Tyler', 'Ashley', 'Marcus', 'Emily', 'Diego', 'Hannah', 'Kevin', 'Jasmine', 'Ryan', 'Megan', 'Andre', 'Lauren', 'Brandon', 'Sofia'], l: ['Miller', 'Garcia', 'Johnson', 'Nguyen', 'Brooks', 'Patel', 'Reyes', 'Walker', 'Kim', 'Thompson', 'Hughes', 'Ramirez', 'Foster', 'Bennett', 'Cole', 'Ortiz'] },
    IN: { f: ['Arjun', 'Priya', 'Rohan', 'Ananya', 'Vikram', 'Sneha', 'Karan', 'Aditi', 'Siddharth', 'Kavya', 'Rahul', 'Ishita', 'Aman', 'Neha', 'Harsh', 'Shruti'], l: ['Sharma', 'Iyer', 'Deshmukh', 'Singh', 'Nair', 'Kulkarni', 'Reddy', 'Chauhan', 'Menon', 'Joshi', 'Gill', 'Rao', 'Patil', 'Bose', 'Thakur', 'Pillai'] },
    UK: { f: ['Oliver', 'Amelia', 'Harry', 'Isla', 'George', 'Freya', 'Jack', 'Poppy', 'Thomas', 'Grace', 'William', 'Ella', 'Callum', 'Rosie', 'Rhys', 'Imogen'], l: ['Smith', 'Taylor', 'Davies', 'Evans', 'Wright', 'Hughes', 'Clarke', 'Murray', 'Campbell', 'Walsh', 'Turner', 'Fraser', 'Lloyd', 'Hart', 'Shaw', 'Patel'] },
    RU: { f: ['Alexei', 'Dmitri', 'Ivan', 'Anna', 'Sergei', 'Yelena', 'Nikolai', 'Olga', 'Pavel', 'Maria', 'Andrei', 'Irina', 'Mikhail', 'Daria', 'Artyom', 'Svetlana'], l: ['Ivanov', 'Smirnov', 'Kuznetsov', 'Popov', 'Sokolov', 'Lebedev', 'Kozlov', 'Novikov', 'Morozov', 'Volkov', 'Pavlov', 'Orlov', 'Belov', 'Zaitsev', 'Fedorov', 'Kiselev'] },
  };
  // fictional decorations
  const MED = { navy: ['Fleet Commendation', 'Sea Service Air Medal', 'Cross of Flight'], airforce: ['Command Commendation', 'Air Service Medal', 'Cross of Flight'] };
  const MEDALS = { US: MED, IN: MED, UK: MED, RU: MED };
  const PROMO_AT = [0, 3, 8, 15, 24, 36];

  W.Career = {
    create(slot, name, nationId, branchId, difficulty) {
      const nation = W.NATIONS[nationId], branch = nation.branches[branchId];
      const syl = W.syllabusFor(branch).map(e => ({ id: e.id, phase: e.phase, best: null, attempts: 0, fails: 0, passed: false, history: [] }));
      const N = NAMES[nationId], used = new Set([name]);
      const classmates = [];
      while (classmates.length < 11) {
        const n = N.f[Math.floor(Math.random() * N.f.length)] + ' ' + N.l[Math.floor(Math.random() * N.l.length)];
        if (used.has(n)) continue; used.add(n);
        classmates.push({ name: n, score: Math.round(clamp(76 + (Math.random() + Math.random() + Math.random() - 1.5) * 15, 58, 96)) });
      }
      return {
        version: 1, slot, name, nation: nationId, branch: branchId, difficulty: difficulty || 'standard', created: Date.now(), saved: Date.now(),
        status: 'training', syllabus: syl, downs: 0, crashes: 0, aborts: 0, washouts: 0,
        tr: { prec: { s: 0, n: 0 }, smooth: { s: 0, n: 0 }, aggr: { s: 0, n: 0 }, safety: { s: 0, n: 0 } },
        quirks: { lowFly: 0, bingo: 0, overG: 0, stall: 0, hardLand: 0, bolter: 0, overspeed: 0, crash: 0 },
        sorties: 0, hours: 0, callsign: null, callsignWhy: '', classmates, assignment: null, grad: null,
        squadron: null, ground: null, log: [{ t: Date.now(), text: 'Reported for flight training at ' + branch.phases[0].base + '.' }]
      };
    },
    nation(s) { return W.NATIONS[s.nation]; },
    branch(s) { return W.NATIONS[s.nation].branches[s.branch]; },
    rankTitle(s) {
      const b = this.branch(s), ranks = W.RANKS[b.rankKey];
      if (s.status === 'training' && !s.assignment) return W.CADET[b.rankKey];
      const idx = s.status === 'ground' ? (s.ground ? s.ground.rank : 0) : (s.squadron ? s.squadron.rank : 0);
      return ranks[clamp(idx, 0, ranks.length - 1)];
    },
    displayName(s) { return this.rankTitle(s) + ' ' + s.name + (s.callsign ? ' "' + s.callsign + '"' : ''); },
    nextExercise(s) {
      // careers started before the handling lessons existed get them, if FAM-1 is not yet flown
      if (s.status === 'training' && s.syllabus && !s.syllabus.some(e => e.id === 'LTO')) {
        const fam = s.syllabus.find(e => e.id === 'FAM1');
        if (fam && !fam.passed) {
          const add = ['BASIC', 'LCLIMB', 'LTO', 'LLAND'].filter(id => !s.syllabus.some(e => e.id === id)).map(id => ({ id, phase: 'primary', best: null, attempts: 0, fails: 0, passed: false, history: [] }));
          s.syllabus.splice(s.syllabus.indexOf(fam), 0, ...add);
        }
      }
      return s.syllabus.find(e => !e.passed) || null;
    },
    trait(s, k) { const t = s.tr[k]; return t.n ? t.s / t.n : 0; },
    traits(s) { return { precision: Math.round(this.trait(s, 'prec')), smoothness: Math.round(this.trait(s, 'smooth')), aggression: Math.round(this.trait(s, 'aggr')), safety: Math.round(this.trait(s, 'safety')) }; },
    trainingScore(s) {
      const best = s.syllabus.filter(e => e.best !== null);
      if (!best.length) return 0;
      let sum = 0, w = 0;
      best.forEach(e => { const k = /CHK|FINAL|CQ/.test(e.id) ? 1.5 : 1; sum += e.best * k; w += k; });
      return Math.round(clamp(sum / w - s.downs * 2 - s.crashes * 2, 0, 100));
    },
    // what happened to the pilot when the aircraft was lost: a clean ejection costs a few days of
    // checks, a hard one some weeks, and staying with a crashing aircraft (or ejecting too late) a long
    // stay in hospital
    pilotFate(s, r) {
      const day = 86400000; let days, text;
      if (r.ejected && !r.pilotHurt && !r.pilotFatal) { days = 3; text = 'You ejected safely and are back on flying status after a medical check.'; }
      else if (r.ejected && r.pilotHurt) { days = 21; text = 'You ejected but landed hard: three weeks off flying.'; }
      else { days = 60; text = r.pilotFatal ? 'The seat fired too late: you survived, barely. Two months in hospital.' : 'You stayed with the aircraft and were badly hurt in the crash. Two months in hospital. Eject next time (End twice).'; }
      s.date = (s.date || Date.now()) + days * day;
      this.addLog(s, text);
      return text;
    },
    addLog(s, text) { s.log.unshift({ t: Date.now(), text }); if (s.log.length > 80) s.log.length = 80; },
    absorb(s, r) {
      if (!r.aborted) {
        [['prec', r.precision], ['smooth', r.smoothness], ['aggr', r.aggression], ['safety', r.safety]].forEach(([k, v]) => { s.tr[k].s += v; s.tr[k].n++; });
      }
      Object.keys(r.quirks).forEach(k => { s.quirks[k] = (s.quirks[k] || 0) + r.quirks[k]; });
      s.sorties++; s.hours += r.flightTime / 3600;
      s.date = (s.date || Date.now()) + (1 + Math.round(Math.random() * 2)) * 86400000; // the calendar moves on between sorties
    },
    // Apply a training sortie result. Returns { washout: bool, msg }
    trainingResult(s, exId, r) {
      const e = s.syllabus.find(x => x.id === exId);
      const def = W.SYLLABUS.find(x => x.id === exId);
      this.absorb(s, r);
      e.attempts++;
      let msg = '';
      if (r.aborted) {
        s.aborts++;
        msg = 'Sortie aborted: marked incomplete.';
        if (s.aborts % 3 === 0) { s.downs++; msg += ' Third incomplete: the flight commander counts it as a down.'; }
      } else {
        e.history.push(r.score);
        if (r.passed) { e.passed = true; e.best = Math.max(e.best || 0, r.score); msg = def.name + ': passed with ' + r.score + '.'; this.addLog(s, 'Passed ' + def.name + ' (' + r.score + ').'); }
        else { s.downs++; e.fails++; if (e.best === null) e.best = null; msg = def.name + ': unsatisfactory (' + r.score + '). That is a down.'; this.addLog(s, 'Down on ' + def.name + ' (' + r.score + ').'); }
        if (r.crashed) { s.crashes++; this.addLog(s, (r.ejected ? 'Ejected during ' : 'Crashed during ') + def.name + ': ' + (r.reason || '')); }
        if (r.crashed) msg += ' ' + this.pilotFate(s, r);
      }
      const limit = s.retestUsed ? 2 : 4;
      const board = s.downs >= limit || e.fails >= 3 || s.crashes >= 3;
      if (board) return { washout: true, msg, why: s.crashes >= 3 ? 'three crashes' : e.fails >= 3 ? 'three downs on ' + def.name : s.downs + ' downs' };
      return { washout: false, msg };
    },
    washout(s, why) {
      s.washouts++;
      const b = this.branch(s), t = this.traits(s);
      const roles = b.ground.split(' / ');
      const role = t.precision >= t.aggression ? roles[0] : roles[1] || roles[0];
      s.status = 'ground';
      s.ground = s.ground || { role, jobs: 0, scores: [], rank: 0, retestOffered: false, permanent: false, typeCounts: {} };
      s.ground.role = role;
      if (s.washouts >= 2) s.ground.permanent = true;
      s.ground.retestOffered = false;
      s.ground.why = why;
      this.addLog(s, 'Progress Review Board: removed from flight training (' + why + '). Assigned to ' + role + '.');
    },
    groundJob(s, type, score) {
      const g = s.ground;
      g.jobs++; g.scores.push(score); g.typeCounts[type] = (g.typeCounts[type] || 0) + 1;
      if (g.scores.length > 30) g.scores.shift();
      const avg = g.scores.reduce((a, b) => a + b, 0) / g.scores.length;
      if (g.jobs >= [0, 4, 10, 18, 28, 40][Math.min(5, g.rank + 1)] && avg >= 60 && g.rank < 4) { g.rank++; this.addLog(s, 'Promoted to ' + this.rankTitle(s) + '.'); }
      let offer = false;
      const recent = g.scores.slice(-5);
      const rAvg = recent.reduce((a, b) => a + b, 0) / Math.max(1, recent.length);
      if (!g.permanent && !g.retestOffered && g.jobs >= 5 && rAvg >= 70 && Object.keys(g.typeCounts).length >= 3) { g.retestOffered = true; offer = true; this.addLog(s, 'The commanding officer recommended you for a second chance at flight training.'); }
      return { avg: Math.round(avg), offer };
    },
    acceptRetest(s) {
      s.status = 'training'; s.retestUsed = true; s.downs = 0; s.crashes = Math.min(s.crashes, 1);
      s.syllabus.forEach(e => { if (!e.passed) e.fails = 0; });
      this.addLog(s, 'Returned to flight training. One more board means a permanent ground career.');
    },

    // ---------- call sign ----------
    assignCallsign(s) {
      const q = s.quirks, n = Math.max(1, s.sorties), t = this.traits(s);
      const quirkScore = { crash: q.crash * 3, lowFly: q.lowFly / 3, bingo: q.bingo / 2, overG: q.overG / 2, stall: q.stall / 3, hardLand: q.hardLand / 3, bolter: q.bolter / 3, overspeed: q.overspeed / 4 };
      let best = null, bv = 1;
      Object.keys(quirkScore).forEach(k => { if (quirkScore[k] >= bv) { bv = quirkScore[k]; best = k; } });
      const C = W.CALLSIGNS;
      let list, basis;
      if (best) { list = C.quirk[best]; basis = 'quirk:' + best; }
      else if (t.smoothness >= 82) { list = C.smooth; basis = 'smooth'; }
      else if (t.smoothness < 45) { list = C.rough; basis = 'rough'; }
      else if (t.aggression >= 50) { list = t.precision >= 72 ? C.aggrPrec : C.aggrImprec; basis = 'aggressive'; }
      else { list = t.precision >= 72 ? C.cautPrec : C.cautImprec; basis = 'cautious'; }
      const pick = list[hashStr(s.name + s.created) % list.length];
      s.callsign = pick[0]; s.callsignWhy = pick[1]; s.callsignBasis = basis;
      return pick;
    },

    // ---------- graduation draft ----------
    makeSlots(s) {
      const b = this.branch(s);
      const slots = {};
      b.aircraft.forEach(id => {
        const a = W.AC[id];
        let n = Math.round(rnd(a.slots[0], a.slots[1] + 0.49));
        if (a.status === 'retired') n = Math.random() < 0.4 ? 1 : 0;
        slots[id] = n;
      });
      let total = Object.values(slots).reduce((x, y) => x + y, 0);
      const cheap = b.aircraft.slice().sort((x, y) => W.AC[x].minScore - W.AC[y].minScore);
      let i = 0;
      while (total < 13) { slots[cheap[i % 3]]++; total++; i++; }
      return slots;
    },
    meetsReq(a, score, traits) {
      if (score < a.minScore) return false;
      if (a.req) { for (const k in a.req) if ((traits[k] || 0) < a.req[k]) return false; }
      return true;
    },
    draft(s, prefs, slots) {
      const b = this.branch(s);
      const score = this.trainingScore(s), traits = this.traits(s);
      const all = s.classmates.map(c => ({ name: c.name, score: c.score, player: false })).concat([{ name: s.name, score, player: true }]);
      all.sort((x, y) => y.score - x.score);
      const left = Object.assign({}, slots), taken = {};
      let mine = null, story = [];
      all.forEach((p, rank) => {
        let choice = null;
        if (p.player) {
          for (const id of prefs) {
            const a = W.AC[id];
            if (left[id] > 0 && this.meetsReq(a, p.score, traits)) { choice = id; break; }
            if (left[id] <= 0) story.push(a.name + ': ' + (slots[id] ? 'all ' + slots[id] + ' slot' + (slots[id] > 1 ? 's' : '') + ' taken by higher-ranked students (' + (taken[id] || []).join(', ') + ')' : 'no slots this class'));
            else story.push(a.name + ': your score (' + p.score + ') is below the selection standard (' + a.minScore + (a.req ? ', plus ' + Object.keys(a.req).map(k => k + ' ' + a.req[k]).join(', ') : '') + ')');
          }
          if (!choice) {
            const feas = b.aircraft.filter(id => left[id] > 0 && this.meetsReq(W.AC[id], p.score, traits));
            const pool = feas.length ? feas : b.aircraft.filter(id => left[id] > 0).sort((x, y) => W.AC[x].minScore - W.AC[y].minScore).slice(0, 1);
            choice = pool[Math.floor(Math.random() * pool.length)];
            story.push('Assigned by the needs of the service.');
          }
        } else {
          const opts = b.aircraft.filter(id => left[id] > 0 && W.AC[id].minScore <= p.score && !W.AC[id].req);
          if (opts.length) {
            const weights = opts.map(id => W.AC[id].pop + Math.random() * 3);
            choice = opts[weights.indexOf(Math.max(...weights))];
          } else choice = b.aircraft.filter(id => left[id] > 0)[0];
        }
        if (choice) { left[choice]--; (taken[choice] = taken[choice] || []).push(p.player ? 'you' : p.name.split(' ')[1]); }
        p.assigned = choice;
        if (p.player) mine = { id: choice, rank: rank + 1 };
      });
      return { mine, order: all, story, score };
    },
    graduate(s, draftRes) {
      const b = this.branch(s), a = W.AC[draftRes.mine.id];
      const num = 10 + (hashStr(s.name + a.id) % 140);
      const base = a.bases[hashStr(s.name) % a.bases.length];
      s.assignment = { acId: a.id, squadron: b.squadronFmt(a.id, num), base };
      s.grad = { rank: draftRes.mine.rank, of: draftRes.order.length, score: draftRes.score, story: draftRes.story, date: Date.now() };
      s.status = 'squadron';
      s.squadron = { missions: 0, xp: 0, rank: 0, scores: [], medals: [], board: null, history: [], transitions: 0 };
      this.addLog(s, 'Graduated ' + W.ord(draftRes.mine.rank) + ' of ' + draftRes.order.length + '. Call sign "' + s.callsign + '". Assigned to the ' + a.name + ', ' + s.assignment.squadron + ', ' + base + '.');
    },
    // ---------- squadron ----------
    missionBoard(s) {
      const a = W.AC[s.assignment.acId];
      const kinds = W.missionsForAircraft(a);
      const lvl = s.squadron.missions;
      const board = [];
      const used = new Set();
      for (let i = 0; i < 3; i++) {
        let k = kinds[(lvl + i) % kinds.length];
        if (used.has(k) && kinds.length > 1) k = kinds[(lvl + i + 1) % kinds.length];
        used.add(k);
        const m = W.makeMission(k, a, lvl);
        board.push({ kind: k, name: m.name, brief: m.brief, lvl });
      }
      // de-duplicate identical entries
      return board.filter((b, i) => board.findIndex(x => x.kind === b.kind) === i);
    },
    squadronResult(s, r, kind) {
      this.absorb(s, r);
      const q = s.squadron;
      const out = { promoted: false, medal: null, msg: '' };
      if (r.aborted) { out.msg = 'Mission aborted.'; return out; }
      q.missions++; q.scores.push(r.score); q.xp += r.score; q.history.unshift({ kind, score: r.score, t: Date.now(), passed: r.passed });
      if (q.history.length > 40) q.history.length = 40;
      if (r.crashed) { s.crashes++; out.msg = 'You lost the aircraft. A safety investigation will follow. ' + this.pilotFate(s, r); this.addLog(s, 'Lost an aircraft on a ' + kind + ' mission' + (r.ejected ? ' (ejected).' : '.')); }
      const avg = this.squadAvg(s);
      if (q.rank < PROMO_AT.length - 1 && q.missions >= PROMO_AT[q.rank + 1] && avg >= 62) { q.rank++; out.promoted = true; this.addLog(s, 'Promoted to ' + this.rankTitle(s) + '.'); }
      const med = MEDALS[s.nation][s.branch];
      const has = m => q.medals.indexOf(m) >= 0;
      if (q.missions >= 5 && avg >= 75 && !has(med[0])) { q.medals.push(med[0]); out.medal = med[0]; }
      else if (q.missions >= 12 && avg >= 82 && !has(med[1])) { q.medals.push(med[1]); out.medal = med[1]; }
      else if (r.score >= 95 && (kind === 'cap' || kind === 'strike' || kind === 'strikeNight' || kind === 'asw') && !has(med[2])) { q.medals.push(med[2]); out.medal = med[2]; }
      if (out.medal) this.addLog(s, 'Awarded the ' + out.medal + '.');
      this.addLog(s, (r.passed ? 'Completed' : 'Failed') + ' a ' + kind + ' mission (' + r.score + ').');
      q.board = null;
      return out;
    },
    squadAvg(s) { const q = s.squadron; if (!q || !q.scores.length) return 0; const r = q.scores.slice(-10); return Math.round(r.reduce((a, b) => a + b, 0) / r.length); },
    transitionOptions(s) {
      const q = s.squadron; if (!q || q.missions < 6) return [];
      const avg = this.squadAvg(s), b = this.branch(s), t = this.traits(s);
      if (avg < 78) return [];
      return b.aircraft.filter(id => id !== s.assignment.acId && this.meetsReq(W.AC[id], avg + 4, t));
    },
    transition(s, id) {
      const b = this.branch(s), a = W.AC[id];
      const num = 10 + (hashStr(s.name + a.id) % 140);
      s.assignment = { acId: id, squadron: b.squadronFmt(id, num), base: a.bases[hashStr(s.name + id) % a.bases.length] };
      s.squadron.transitions++; s.squadron.board = null;
      this.addLog(s, 'Selected for transition to the ' + a.name + ' (' + s.assignment.squadron + ').');
    }
  };

  // ---------- saves ----------
  W.Saves = {
    async load(slot) {
      try { if (window.wosAPI) { const t = await window.wosAPI.load('slot' + slot); return t ? JSON.parse(t) : null; } const t = localStorage.getItem('wos_slot' + slot); return t ? JSON.parse(t) : null; } catch (e) { return null; }
    },
    async save(state) {
      state.saved = Date.now();
      const txt = JSON.stringify(state);
      try { if (window.wosAPI) await window.wosAPI.save('slot' + state.slot, txt); else localStorage.setItem('wos_slot' + state.slot, txt); } catch (e) { console.error(e); }
    },
    async remove(slot) { try { if (window.wosAPI) await window.wosAPI.remove('slot' + slot); else localStorage.removeItem('wos_slot' + slot); } catch (e) { /* ignore */ } },
    async loadSettings() { try { const t = window.wosAPI ? await window.wosAPI.load('settings') : localStorage.getItem('wos_settings'); return t ? JSON.parse(t) : null; } catch (e) { return null; } },
    async saveSettings(s) { const t = JSON.stringify(s); try { if (window.wosAPI) await window.wosAPI.save('settings', t); else localStorage.setItem('wos_settings', t); } catch (e) { /* ignore */ } }
  };
})();

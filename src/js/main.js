// App bootstrap and routing between career screens and flights.
'use strict';
(function () {
  const W = window.WOS;
  const C = () => W.Career;

  W.toast = function (msg) {
    const t = document.createElement('div'); t.className = 'toast'; t.textContent = msg;
    document.body.appendChild(t); setTimeout(() => t.classList.add('show'), 10);
    setTimeout(() => { t.classList.remove('show'); setTimeout(() => t.remove(), 400); }, 3200);
  };

  class App {
    constructor() {
      this.input = new W.Input();
      this.ui = new W.UI(this);
      this.flight = null;
      this.state = null;
    }
    async boot() {
      const saved = await W.Saves.loadSettings();
      this.settings = Object.assign(JSON.parse(JSON.stringify(W.DEFAULT_SETTINGS)), saved || {});
      this.settings.joy = Object.assign({}, W.DEFAULT_SETTINGS.joy, (saved && saved.joy) || {});
      this.input.settings = this.settings;
      W.audio.vol = this.settings.volume; W.audio.voiceOn = this.settings.voice;
      document.addEventListener('click', () => W.audio.init(), { once: true });
      try { const l = document.getElementById('loadmsg'), bar = document.querySelector('#loadbar i'); const set = (t, k) => { if (l) l.textContent = t; if (bar) bar.style.width = Math.round(k * 100) + '%'; }; set('Loading terrain…', 0.05); await W.loadTerrain(); set('Loading aircraft…', 0.4); W.modelsDone = false; { const saves = await Promise.all([1, 2, 3].map(i => W.Saves.load(i).catch(() => null))); const latest = saves.filter(Boolean).sort((a, b) => b.saved - a.saved)[0]; const ids = []; if (latest) { const n = W.NATIONS[latest.nation], b = n && n.branches[latest.branch]; if (latest.assignment) ids.push(latest.assignment.acId); if (b) ids.push(...(b.aircraft || [])); } ['T6A', 'T7A', 'F16', 'SU30SM', 'KC135R'].forEach(x => ids.push(x)); const first = W.modelKeysFor ? W.modelKeysFor(ids) : null; await W.loadModels((i, n) => set('Loading aircraft ' + (i + 1) + ' / ' + n, 0.4 + 0.55 * (i + 1) / n), first); } set('Loading trees…', 0.96); if (W.TreeLib) await W.TreeLib.load(); set('Loading cities…', 0.98); if (W.CityLib) await W.CityLib.load(); } catch (e) { console.error(e); alert('Could not load the terrain data: ' + e.message); }
      try { this.flight = new W.Flight(this); } catch (e) { console.error(e); alert('Could not start 3D graphics (WebGL). Update your graphics driver and try again.\n\n' + e.message); }
      document.getElementById('loading').remove();
      // the rest of the aircraft load in the background while the menus are open
      W.loadModels((i, n) => { W.modelsProgress = [i + 1, n]; }).then(() => { W.modelsDone = true; }).catch(() => { W.modelsDone = true; });
      this.ui.title();
      this.padNav = new W.PadNav(this);
    }
    open(s) {
      this.state = s;
      if (s.difficulty) this.settings.difficulty = s.difficulty;
      if (s.status === 'training') {
        if (!C().nextExercise(s)) return this.ui.graduation(s);
        return this.ui.trainingHub(s);
      }
      if (s.status === 'ground') return this.ui.groundHub(s);
      return this.ui.squadronHub(s);
    }
    flyExercise(s, exId) {
      const n = W.NATIONS[s.nation], b = n.branches[s.branch];
      const def = W.SYLLABUS.find(x => x.id === exId);
      const ac = W.AC[W.exerciseAircraft(exId, b, n, s)];
      const entry = s.syllabus.find(e => e.id === exId);
      const practice = entry.passed;
      this.ui.hide();
      this.flight.start({
        ac, insignia: n.insignia, mission: def, nation: n, branch: b, training: true, pilot: s,
        onEnd: async r => {
          let msg = '', wo = null;
          if (practice) {
            C().absorb(s, r);
            if (r.passed && r.score > (entry.best || 0)) { entry.best = r.score; msg = 'Practice sortie: new best score on this exercise.'; }
            else msg = 'Practice sortie: it does not count towards downs.';
            if (!r.aborted) entry.history.push(r.score);
          } else {
            wo = C().trainingResult(s, exId, r);
            msg = wo.msg;
            if (wo.washout) msg += ' You will face a Progress Review Board.';
          }
          await W.Saves.save(s);
          this.ui.debrief(s, r, def.name, msg, async () => {
            if (wo && wo.washout) { C().washout(s, wo.why); await W.Saves.save(s); this.ui.board(s, wo.why, () => this.ui.groundHub(s)); }
            else this.open(s);
          });
        }
      });
    }
    flyMission(s, entry, m) {
      const n = W.NATIONS[s.nation], b = n.branches[s.branch];
      const ac = W.AC[s.assignment.acId];
      this.ui.hide();
      this.flight.start({
        ac, insignia: n.insignia, mission: m, nation: n, branch: b, pilot: s,
        onEnd: async r => {
          const out = C().squadronResult(s, r, entry.kind);
          await W.Saves.save(s);
          let msg = out.msg || '';
          if (out.promoted) msg += ' Promoted to ' + C().rankTitle(s) + '.';
          if (out.medal) msg += ' Awarded the ' + out.medal + '.';
          this.ui.debrief(s, r, m.name, msg.trim(), () => this.ui.squadronHub(s));
        }
      });
    }
  }
  window.addEventListener('DOMContentLoaded', () => { W.app = new App(); W.app.boot(); });
  window.addEventListener('error', e => { console.error(e.error || e.message); });
})();

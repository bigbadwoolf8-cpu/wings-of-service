// Achievements: kept in their own save file, shown in the service record, and passed on to Steam when the
// game runs through Steam (the ids match the Steamworks achievement API names, upper case).
'use strict';
(function () {
  const W = window.WOS;
  const LIST = [
    ['first_sortie', 'First sortie', 'Complete any sortie.'],
    ['wings', 'Wings', 'Finish flight training and join a squadron.'],
    ['first_kill', 'Splash one', 'Shoot down an enemy aircraft.'],
    ['ace', 'Ace', 'Shoot down 5 enemy aircraft in total.'],
    ['double_ace', 'Double ace', 'Shoot down 10 enemy aircraft in total.'],
    ['helo_hunter', 'Rotor down', 'Shoot down an attack helicopter.'],
    ['trap', 'Trap', 'Land on a carrier and catch a wire.'],
    ['night_trap', 'Night trap', 'Catch a wire on a carrier at night.'],
    ['ok_three', 'OK three-wire', 'Catch the target wire on a carrier.'],
    ['supersonic', 'Through the barrier', 'Fly faster than sound.'],
    ['mach2', 'Mach 2', 'Fly at twice the speed of sound.'],
    ['low_fast', 'Below the radar', 'Fly below 30 m above the ground at over 900 km/h for 10 seconds.'],
    ['convoy', 'Road closed', 'Stop a convoy on an interdiction mission.'],
    ['sinker', 'Sink them', 'Complete a maritime strike.'],
    ['sead', 'Wild Weasel', 'Complete a SEAD mission.'],
    ['deep', 'Deep strike', 'Complete a deep strike.'],
    ['survivor', 'Brought her home', 'Complete a sortie with more than half the aircraft damaged.'],
    ['op_won', 'Ceasefire', 'Win an operation in the dynamic campaign.'],
    ['centurion', 'Centurion', 'Fly 100 squadron missions in one career.'],
    ['painter', 'Nose art', 'Paint your own aircraft in the paint shop.'],
    ['photographer', 'Say cheese', 'Save a picture in photo mode.'],
    ['replay', 'Debrief tape', 'Watch the replay of a sortie.'],
    ['all_nations', 'Four flags', 'Fly for each of the four nations.'],
    ['lan', 'Wingman wanted', 'Fly a multiplayer sortie on the network.']
  ];
  const A = W.Achv = {
    list: LIST, got: {}, stats: { airKills: 0, nations: {} }, loaded: false,
    async load() {
      try { const t = window.wosAPI ? await window.wosAPI.load('achievements') : localStorage.getItem('wos_achievements'); if (t) { const o = JSON.parse(t); this.got = o.got || {}; this.stats = Object.assign(this.stats, o.stats || {}); } } catch (e) { /* fresh */ }
      this.loaded = true;
    },
    save() { const t = JSON.stringify({ got: this.got, stats: this.stats }); try { if (window.wosAPI) window.wosAPI.save('achievements', t); else localStorage.setItem('wos_achievements', t); } catch (e) { /* ignore */ } },
    unlock(id) {
      if (this.got[id] || !LIST.find(l => l[0] === id)) return;
      this.got[id] = Date.now(); this.save();
      const l = LIST.find(x => x[0] === id);
      if (W.toast) W.toast('Achievement: ' + l[1] + ' · ' + l[2]);
      const f = W.app && W.app.flight; if (f && f.running && f.hud) f.hud.message('ACHIEVEMENT: ' + l[1].toUpperCase(), W.HUDCOL.AMBER, 4);
      if (window.wosAPI && window.wosAPI.achievement) window.wosAPI.achievement(id.toUpperCase()).catch(() => { });
    },
    count() { return Object.keys(this.got).length; },
    // checked every frame in flight (cheap)
    update(f, dt) {
      const P = f.plane; if (!P || P.crashed || f.ended) return;
      const M = P.mach || (P.V / Math.max(250, 340 - 0.0041 * P.pos.y));
      if (M > 1.0) this.unlock('supersonic'); if (M > 2.0) this.unlock('mach2');
      const agl = P.pos.y - f.world.groundHeight(P.pos.x, P.pos.z);
      this._low = agl < 30 && P.V * 3.6 > 900 && !P.onGround ? (this._low || 0) + dt : 0;
      if (this._low > 10) this.unlock('low_fast');
    },
    // after a sortie
    sortie(f, r) {
      if (!r || r.aborted) return;
      const ctx = f.ctx || {}, ex = ctx.extra || {}, kind = f.opts.mission && f.opts.mission.kind;
      if (r.passed) this.unlock('first_sortie');
      const kills = (f.metrics && f.metrics.kills) || 0;
      const air = (f.ais || []).filter(a => !a.alive && a.hostile).length;
      if (air > 0 && kills > 0) { this.stats.airKills += Math.min(kills, air); this.unlock('first_kill'); }
      if (this.stats.airKills >= 5) this.unlock('ace'); if (this.stats.airKills >= 10) this.unlock('double_ace');
      if (ex.heloKills) this.unlock('helo_hunter');
      if (r.passed && kind === 'interdict') this.unlock('convoy');
      if (r.passed && kind === 'antiship') this.unlock('sinker');
      if (r.passed && kind === 'sead') this.unlock('sead');
      if (r.passed && kind === 'deep') this.unlock('deep');
      if (r.passed && f.plane && f.plane.health < 50) this.unlock('survivor');
      const n = f.opts.nation && f.opts.nation.id; if (n && !f.opts.free) { this.stats.nations[n] = 1; if (Object.keys(this.stats.nations).length >= 4) this.unlock('all_nations'); }
      if (f.net) this.unlock('lan');
      this.save();
    },
    trapped(f, info) {
      this.unlock('trap');
      if (f.world && f.world.night) this.unlock('night_trap');
      const C = f.world && f.world.carrier, n = C && C.landing ? C.landing.wires.length : 4;
      if (info && info.wire === (n >= 4 ? 3 : 2)) this.unlock('ok_three');
    },
    career(s) {
      if (!s) return;
      if (s.assignment) this.unlock('wings');
      if (s.squadron && s.squadron.missions >= 100) this.unlock('centurion');
      if (s.squadron && s.squadron.opsWon) this.unlock('op_won');
    },
    html(esc) {
      return '<div class="achgrid">' + LIST.map(l => { const g = this.got[l[0]]; return '<div class="ach' + (g ? ' got' : '') + '"><b>' + esc(l[1]) + '</b><span class="small">' + esc(l[2]) + '</span>' + (g ? '<span class="small muted">' + new Date(g).toLocaleDateString() + '</span>' : '') + '</div>'; }).join('') + '</div>';
    }
  };
  A.load();
})();

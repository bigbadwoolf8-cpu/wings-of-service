// Engine sound from recorded loops (jet, turboprop, four-engine turboprop, cabin) layered over a
// synthesised bed, the effects, and the radio: instructor / commander / wingman voices.
'use strict';
(function () {
  const W = window.WOS;
  class Audio {
    constructor() { this.ctx = null; this.vol = 1; this.voiceOn = true; this.queue = []; this.speaking = false; this.voices = []; }
    init() {
      if (this.ctx) return;
      try { this.ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { return; }
      const c = this.ctx;
      // master -> compressor keeps it loud without clipping
      this.comp = c.createDynamicsCompressor(); this.comp.threshold.value = -16; this.comp.ratio.value = 5; this.comp.attack.value = 0.005; this.comp.release.value = 0.2;
      this.master = c.createGain(); this.master.gain.value = this.vol * 1.6;
      this.master.connect(this.comp); this.comp.connect(c.destination);
      const buf = c.createBuffer(1, c.sampleRate * 2, c.sampleRate), d = buf.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      this.noiseBuf = buf;
      const loop = (filterType, f, q) => { const n = c.createBufferSource(); n.buffer = buf; n.loop = true; const fl = c.createBiquadFilter(); fl.type = filterType; fl.frequency.value = f; fl.Q.value = q || 0.7; const g = c.createGain(); g.gain.value = 0; n.connect(fl); fl.connect(g); g.connect(this.master); n.start(); return { f: fl, g }; };
      this.eng = loop('bandpass', 300, 0.8);      // turbine roar
      this.whine = c.createOscillator(); this.whine.type = 'sine'; this.whine.frequency.value = 2000; this.whineG = c.createGain(); this.whineG.gain.value = 0; this.whine.connect(this.whineG); this.whineG.connect(this.master); this.whine.start();
      this.rumble = loop('lowpass', 90, 1);       // afterburner / heavy rumble
      this.wind = loop('highpass', 900, 0.5);
      this.osc = c.createOscillator(); this.osc.type = 'sawtooth'; this.osc.frequency.value = 60;
      this.oscG = c.createGain(); this.oscG.gain.value = 0;
      const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 500;
      this.osc.connect(lp); lp.connect(this.oscG); this.oscG.connect(this.master); this.osc.start();
      this.warn = c.createOscillator(); this.warn.type = 'square'; this.warn.frequency.value = 900;
      this.warnG = c.createGain(); this.warnG.gain.value = 0; this.warn.connect(this.warnG); this.warnG.connect(this.master); this.warn.start();
      // radio static bed while someone is talking
      this.stat = loop('bandpass', 2200, 0.6);
      if (window.speechSynthesis) { const lv = () => { this.voices = speechSynthesis.getVoices(); }; lv(); speechSynthesis.onvoiceschanged = lv; }
      // recorded engine loops go through their own bus, muffled when heard from inside the cockpit
      this.engLP = c.createBiquadFilter(); this.engLP.type = 'lowpass'; this.engLP.frequency.value = 18000; this.engLP.Q.value = 0.5;
      this.engBus = c.createGain(); this.engBus.gain.value = 1; this.engBus.connect(this.engLP); this.engLP.connect(this.master);
      this.loops = {};
      this.loadLoops();
    }
    async loadLoops() {
      if (!window.wosAPI || !window.wosAPI.sound) return;
      for (const k of ['jet', 'prop', 'heavyprop', 'cabin']) {
        try {
          const u8 = await window.wosAPI.sound(k + '.ogg'); if (!u8) continue;
          const buf = await this.ctx.decodeAudioData(u8.buffer.slice(u8.byteOffset, u8.byteOffset + u8.byteLength));
          const s = this.ctx.createBufferSource(); s.buffer = buf; s.loop = true;
          const g = this.ctx.createGain(); g.gain.value = 0; s.connect(g); g.connect(this.engBus);
          s.start(0, Math.random() * buf.duration);
          this.loops[k] = { s, g };
        } catch (e) { console.warn('sound ' + k, e); }
      }
    }
    setVolume(v) { this.vol = v; if (this.master) this.master.gain.value = v * 1.6; }
    // info: { heavy: more than one engine, inside: cockpit view }
    engine(throttle, prop, speed, ab, on, info) {
      if (!this.ctx) return;
      info = info || {};
      const t = this.ctx.currentTime, k = 0.12, L = this.loops, rec = !!(L.jet || L.prop);
      const syn = rec ? 0.35 : 1;
      this.eng.g.gain.setTargetAtTime(on ? (0.22 + throttle * 0.45) * syn : 0, t, k);
      this.eng.f.frequency.setTargetAtTime(prop ? 140 + throttle * 260 : 280 + throttle * 1100, t, k);
      this.whineG.gain.setTargetAtTime(on && !prop ? (0.012 + throttle * 0.03) * (rec ? 0.6 : 1) : 0, t, k);
      this.whine.frequency.setTargetAtTime(1800 + throttle * 2600, t, 0.3);
      this.rumble.g.gain.setTargetAtTime(on ? (ab ? 0.9 : (0.15 + throttle * 0.3) * syn) : 0, t, k);
      this.oscG.gain.setTargetAtTime(on ? (prop ? 0.16 + throttle * 0.14 : 0.05) * syn : 0, t, k);
      this.osc.frequency.setTargetAtTime(prop ? 48 + throttle * 60 : 80 + throttle * 150, t, k);
      // wind noise from dynamic pressure (louder and brighter with speed, quieter at altitude), plus
      // airframe buffet at high angle of attack and with the speed brake or gear out in the stream
      {
        const q = info.q !== undefined ? info.q : 0.5 * speed * speed, sq = Math.sqrt(Math.max(0, q));
        const buff = Math.min(1, Math.max(0, (Math.abs(info.alpha || 0) - 0.22) * 3) + (info.sb || 0) * 0.6 + (info.gear ? 0.25 : 0)) * Math.min(1, sq / 120);
        this.wind.g.gain.setTargetAtTime(Math.min(0.42, sq / 850) * (info.inside ? 0.55 : 1), t, 0.2);
        this.wind.f.frequency.setTargetAtTime(500 + Math.min(2500, sq * 6), t, 0.3);
        if (!this.buffet) { const c = this.ctx, n = c.createBufferSource(); n.buffer = this.noiseBuf; n.loop = true; const fl = c.createBiquadFilter(); fl.type = 'lowpass'; fl.frequency.value = 70; const g = c.createGain(); g.gain.value = 0; n.connect(fl); fl.connect(g); g.connect(this.master); n.start(); this.buffet = g; }
        this.buffet.gain.setTargetAtTime(buff * 0.7, t, 0.15);
      }
      if (rec) {
        const set = (key, gain, rate) => { const l = L[key]; if (!l) return; l.g.gain.setTargetAtTime(gain, t, 0.15); if (rate) l.s.playbackRate.setTargetAtTime(rate, t, 0.25); };
        const kind = !prop ? 'jet' : info.heavy ? 'heavyprop' : 'prop';
        const lvl = on ? 0.45 + throttle * 0.85 + (ab ? 0.35 : 0) : 0;
        set('jet', kind === 'jet' ? lvl : 0, 0.78 + throttle * 0.42 + (ab ? 0.08 : 0));
        set('prop', kind === 'prop' ? lvl : 0, 0.82 + throttle * 0.32);
        set('heavyprop', kind === 'heavyprop' ? lvl : 0, 0.85 + throttle * 0.25);
        set('cabin', on && info.inside && (info.heavy || prop) ? 0.35 + throttle * 0.35 : 0, 0.9 + throttle * 0.15);
        this.engLP.frequency.setTargetAtTime(info.inside ? 1400 : 18000, t, 0.1);
        this.engBus.gain.setTargetAtTime(info.inside ? 0.7 : 1, t, 0.1);
      }
    }
    // other aircraft passing the listener: up to three voices on the recorded jet loop (or noise),
    // pitch shifted by the Doppler effect and panned left and right
    flyby(list) {
      if (!this.ctx) return;
      const c = this.ctx, t = c.currentTime;
      if (!this.fly) {
        this.fly = [];
        for (let i = 0; i < 3; i++) {
          const src = c.createBufferSource(); src.buffer = (this.loops.jet && this.loops.jet.s.buffer) || this.noiseBuf; src.loop = true;
          const fl = c.createBiquadFilter(); fl.type = 'lowpass'; fl.frequency.value = 6000;
          const g = c.createGain(); g.gain.value = 0; const pan = c.createStereoPanner ? c.createStereoPanner() : null;
          src.connect(fl); fl.connect(g); if (pan) { g.connect(pan); pan.connect(this.master); } else g.connect(this.master);
          src.start(0, Math.random() * 3); this.fly.push({ src, fl, g, pan });
        }
      }
      this.fly.forEach((v, i) => {
        const e = list[i];
        if (!e) { v.g.gain.setTargetAtTime(0, t, 0.3); return; }
        const vol = Math.min(0.9, Math.pow(260 / Math.max(60, e.d), 1.6)) * (e.inside ? 0.45 : 1);
        v.g.gain.setTargetAtTime(vol, t, 0.12);
        v.src.playbackRate.setTargetAtTime(Math.max(0.45, Math.min(2.2, e.doppler * (e.prop ? 0.85 : 1))), t, 0.08);
        v.fl.frequency.setTargetAtTime(Math.max(600, 9000 - e.d * 3), t, 0.2);
        if (v.pan) v.pan.pan.setTargetAtTime(Math.max(-1, Math.min(1, e.pan)), t, 0.1);
      });
    }
    sonicBoom(delay) {
      if (!this.ctx) return;
      setTimeout(() => { this.burst(0.35, 1.3, 160); setTimeout(() => this.burst(0.3, 1.0, 140), 140); this.burst(0.12, 0.7, 900); }, Math.max(0, delay * 1000));
    }
    warning(kind) {
      if (!this.ctx) return;
      const t = this.ctx.currentTime;
      if (!kind) { this.warnG.gain.setTargetAtTime(0, t, 0.02); return; }
      const f = { stall: 420, pullup: 1100, lock: 1600, tone: 700, fuel: 600, missile: 1900 }[kind] || 800;
      this.warn.frequency.setValueAtTime(f, t);
      const on = Math.floor(t * (kind === 'lock' ? 12 : kind === 'missile' ? 16 : 4)) % 2 === 0;
      this.warnG.gain.setTargetAtTime(on ? (kind === 'tone' ? 0.05 : 0.1) : 0, t, 0.01);
    }
    blip(freq, dur, vol, type) {
      if (!this.ctx) return;
      const c = this.ctx, o = c.createOscillator(), g = c.createGain();
      o.type = type || 'sine'; o.frequency.value = freq; g.gain.value = (vol || 0.15) * 1.5;
      o.connect(g); g.connect(this.master); o.start();
      g.gain.setTargetAtTime(0, c.currentTime + (dur || 0.1) * 0.6, 0.03); o.stop(c.currentTime + (dur || 0.1) + 0.2);
    }
    burst(dur, vol, freq, type) {
      if (!this.ctx) return;
      const c = this.ctx, s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
      s.buffer = this.noiseBuf; f.type = type || 'lowpass'; f.frequency.value = freq || 900; g.gain.value = vol || 0.4;
      s.connect(f); f.connect(g); g.connect(this.master); s.start();
      g.gain.setTargetAtTime(0, c.currentTime + dur * 0.3, dur * 0.4); s.stop(c.currentTime + dur + 0.5);
    }
    gun() { this.burst(0.06, 0.22, 2600); this.burst(0.05, 0.25, 180); }
    boom() { this.burst(2.2, 1.2, 260); this.burst(0.5, 0.7, 1200); }
    thump() { this.burst(0.45, 0.9, 180); }
    screech() { if (!this.ctx) return; this.burst(0.5, 0.25, 3200, 'bandpass'); }
    clunk() { this.burst(0.15, 0.5, 400); }
    squelch(on) { if (!this.ctx) return; this.burst(0.07, 0.25, on ? 3000 : 1800, 'bandpass'); const t = this.ctx.currentTime; this.stat.g.gain.setTargetAtTime(on ? 0.035 : 0, t, 0.03); }

    // ---------- radio ----------
    pickVoice(kind) {
      const v = this.voices || [];
      const en = v.filter(x => /^en/i.test(x.lang));
      const male = en.filter(x => /david|mark|guy|george|ryan|james|male|daniel|alex|fred/i.test(x.name));
      const female = en.filter(x => /zira|hazel|susan|female|samantha|aria|jenny|libby/i.test(x.name));
      if (kind === 'wing') return female[0] || male[1] || en[1] || en[0];
      if (kind === 'room-f') return female[0] || en[1] || en[0];
      if (kind === 'room-p') return male[2] || male[1] || en[3] || en[0];
      if (kind === 'betty') return female[1] || female[0] || en[0];
      if (kind === 'chat') return male[2] || male[1] || en[3] || en[0];
      if (kind === 'tower' || kind === 'awacs') return male[1] || en[2] || en[0];
      return male[0] || en[0];
    }
    // speak over the radio: kind = cmdr (instructor / command), wing, tower. prio: higher interrupts lower.
    say(text, force, kind, prio) {
      if (!this.voiceOn || !window.speechSynthesis) return;
      prio = prio || (force ? 2 : 1);
      if (this.speaking && prio > this.curPrio) { speechSynthesis.cancel(); this.queue = []; this.speaking = false; }
      if (this.queue.length > 2) this.queue = this.queue.filter(q => q.prio >= prio);
      if (this.queue.some(q => q.text === text) || this.curText === text) return;
      this.queue.push({ text, kind: kind || 'cmdr', prio });
      this.pump();
    }
    pump() {
      if (this.speaking || !this.queue.length) return;
      const q = this.queue.shift();
      this.speaking = true; this.curPrio = q.prio; this.curText = q.text;
      // face to face (the debrief room) has no radio squelch
      const radio = !/^room/.test(q.kind);
      if (radio) this.squelch(true);
      try {
        const u = new SpeechSynthesisUtterance(q.text.replace(/[^\w\s.,'!?-]/g, ' '));
        const v = this.pickVoice(q.kind); if (v) u.voice = v;
        u.rate = q.kind === 'cmdr' ? 1.18 : q.kind === 'betty' ? 1.05 : 1.1; u.pitch = q.kind === 'cmdr' ? 0.75 : q.kind === 'wing' ? 1.05 : q.kind === 'betty' ? 1.25 : 0.9; u.volume = q.kind === 'chat' ? 0.55 : 1;
        const done = () => { if (radio) this.squelch(false); this.speaking = false; this.curText = null; setTimeout(() => this.pump(), 150); };
        u.onend = done; u.onerror = done;
        setTimeout(() => speechSynthesis.speak(u), 90);
        // safety: if the engine never reports the end
        setTimeout(() => { if (this.speaking && this.curText === q.text) done(); }, 2500 + q.text.length * 110);
      } catch (e) { this.speaking = false; }
    }
    stopAll() { if (this.ctx) { this.engine(0, false, 0, false, false); this.warning(null); this.stat.g.gain.value = 0; if (this.fly) this.fly.forEach(v => { v.g.gain.value = 0; }); if (this.buffet) this.buffet.gain.value = 0; this.wind.g.gain.value = 0; } this.queue = []; this.speaking = false; if (window.speechSynthesis) speechSynthesis.cancel(); }
  }
  W.audio = new Audio();
})();

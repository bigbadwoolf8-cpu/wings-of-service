// Synthesised audio (no sound files needed) and the radio: instructor / commander / wingman voices.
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
    }
    setVolume(v) { this.vol = v; if (this.master) this.master.gain.value = v * 1.6; }
    engine(throttle, prop, speed, ab, on) {
      if (!this.ctx) return;
      const t = this.ctx.currentTime, k = 0.12;
      this.eng.g.gain.setTargetAtTime(on ? 0.22 + throttle * 0.45 : 0, t, k);
      this.eng.f.frequency.setTargetAtTime(prop ? 140 + throttle * 260 : 280 + throttle * 1100, t, k);
      this.whineG.gain.setTargetAtTime(on && !prop ? 0.012 + throttle * 0.03 : 0, t, k);
      this.whine.frequency.setTargetAtTime(1800 + throttle * 2600, t, 0.3);
      this.rumble.g.gain.setTargetAtTime(on ? (ab ? 0.9 : 0.15 + throttle * 0.3) : 0, t, k);
      this.oscG.gain.setTargetAtTime(on ? (prop ? 0.16 + throttle * 0.14 : 0.05) : 0, t, k);
      this.osc.frequency.setTargetAtTime(prop ? 48 + throttle * 60 : 80 + throttle * 150, t, k);
      this.wind.g.gain.setTargetAtTime(on ? Math.min(0.32, speed / 1300) : 0, t, 0.2);
    }
    warning(kind) {
      if (!this.ctx) return;
      const t = this.ctx.currentTime;
      if (!kind) { this.warnG.gain.setTargetAtTime(0, t, 0.02); return; }
      const f = { stall: 420, pullup: 1100, lock: 1600, tone: 700, fuel: 600 }[kind] || 800;
      this.warn.frequency.setValueAtTime(f, t);
      const on = Math.floor(t * (kind === 'lock' ? 12 : 4)) % 2 === 0;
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
      if (kind === 'tower') return male[1] || en[2] || en[0];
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
      this.squelch(true);
      try {
        const u = new SpeechSynthesisUtterance(q.text.replace(/[^\w\s.,'!?-]/g, ' '));
        const v = this.pickVoice(q.kind); if (v) u.voice = v;
        u.rate = q.kind === 'cmdr' ? 1.18 : 1.1; u.pitch = q.kind === 'cmdr' ? 0.75 : q.kind === 'wing' ? 1.05 : 0.9; u.volume = 1;
        const done = () => { this.squelch(false); this.speaking = false; this.curText = null; setTimeout(() => this.pump(), 150); };
        u.onend = done; u.onerror = done;
        setTimeout(() => speechSynthesis.speak(u), 90);
        // safety: if the engine never reports the end
        setTimeout(() => { if (this.speaking && this.curText === q.text) done(); }, 2500 + q.text.length * 110);
      } catch (e) { this.speaking = false; }
    }
    stopAll() { if (this.ctx) { this.engine(0, false, 0, false, false); this.warning(null); this.stat.g.gain.value = 0; } this.queue = []; this.speaking = false; if (window.speechSynthesis) speechSynthesis.cancel(); }
  }
  W.audio = new Audio();
})();

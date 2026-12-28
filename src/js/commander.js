// The voice in your headset: an instructor in training, the squadron commander on operations.
// Watches the flight every frame and barks coaching, warnings and praise over the radio.
'use strict';
(function () {
  const W = window.WOS;
  const pick = a => a[Math.floor(Math.random() * a.length)];

  const TIPS_TRAINING = [
    'Scan your instruments, cadet. Speed, altitude, heading.',
    'Smooth hands. Fly the aircraft, don\'t fight it.',
    'Where is your next waypoint? Always know where you are going.',
    'Trim your speed with the throttle before the turn, not in it.',
    'Eyes outside, then back inside. Keep that scan moving.',
    'I want to see precision. Hold your altitude.',
    'Think ahead of the aircraft. If you are reacting, you are late.',
    'Check your fuel. Always check your fuel.',
  ];
  const TIPS_OPS = [
    'Command: keep your eyes open, threats reported in the area.',
    'Check fuel state and report when bingo.',
    'Stay on task. The squadron is counting on this one.',
  ];

  class Commander {
    constructor(flight, training) {
      this.f = flight; this.training = training;
      this.cool = {}; this.quiet = 0; this.t = 0; this.started = false;
      this.name = training ? 'INSTRUCTOR' : 'COMMAND';
    }
    say(key, text, cd, prio) {
      const now = this.t;
      if (this.cool[key] && now < this.cool[key]) return false;
      this.cool[key] = now + (cd || 12);
      this.f.hud.message(this.name + ': ' + text, prio >= 3 ? W.HUDCOL.AMBER : W.HUDCOL.WHITE, 5);
      W.audio.say(text, false, 'cmdr', prio || 1);
      this.quiet = 0;
      return true;
    }
    touchdown(td) {
      const tr = this.training;
      if (td.surface === 'deck') return;
      if (td.sink > 3.2) this.say('td', pick(tr ? ['Firm! Were you trying to break my runway?', 'That was a carrier landing, cadet. On a runway.', 'Hard landing. The maintainers will hear about that.'] : ['Firm arrival. Write it up for maintenance.']), 4, 2);
      else if (td.sink < 1.6) this.say('td', pick(['Greaser! Nice landing.', 'Smooth touchdown. That is how it is done.', 'Good landing.']), 4, 2);
      else this.say('td', pick(['Down and safe. Brakes.', 'Acceptable. Keep it on the centreline.']), 4, 2);
    }
    update(dt) {
      const f = this.f, P = f.plane, ac = P.ac, ctx = f.ctx;
      if (!P || P.crashed || f.ended) return;
      this.t += dt; this.quiet += dt;
      const tr = this.training;
      const agl = P.pos.y - f.world.groundHeight(P.pos.x, P.pos.z);
      const vsEff = ac.vs * (1 - 0.22 * P.flaps);
      const carrierOps = !!f.world.carrier;
      const landing = !!(ctx.state && (ctx.state.landInit || ctx.ball)) || /FCLP|CQ|NIGHTAPP/.test(f.opts.mission.id || '') ;
      if (!this.started) {
        this.started = true;
        if (P.onGround && !carrierOps) this.say('start', f.atc ? (tr ? 'Listen for the tower, cadet. When you are cleared, full power and keep it on the centreline.' : 'Good hunting. Tower has your clearance.') : (tr ? pick(['Alright cadet, brakes off, power up and roll. Show me what you have got.', 'Cleared for take-off. Full power, keep it on the centreline.']) : 'You are cleared for departure. Good hunting.'), 30, 2);
        else if (!P.onGround) this.say('start', tr ? 'You have the aircraft. Fly it.' : 'Command: you are on station. Proceed.', 30, 2);
        return;
      }
      // ----- ground -----
      if (P.onGround) {
        if (!carrierOps && this.t > 6 && P.throttle < 0.5 && P.V < 10 && !ctx.landed && !(ctx.state && ctx.state.landInit)) this.say('thr', tr ? 'Throttle up, cadet! We do not have all day!' : 'Power up and roll.', 15, 1);
        if (P.V > vsEff * 0.95 && P.pitchDeg() < 2 && !landing && !P.cat && !ctx.landed) this.say('rot', 'Rotate! Ease the stick back!', 8, 2);
        if (ctx.landed || (P.V < 25 && P.V > 2 && landing && !P.brake && !P.trap)) this.say('brk', 'Brakes, brakes.', 20, 1);
        return;
      }
      // ----- emergencies -----
      if (agl < 150 && P.vel.y < -12 && agl / -P.vel.y < 4) { this.say('pull', 'Pull up! Pull up!', 3, 3); return; }
      if (P.stalled && !P.psm) { this.say('stall', tr ? 'You are stalling! Nose down, power up!' : 'Stall! Unload and power!', 5, 3); return; }
      if (P.gLoad > ac.g + 0.2 && !P.fbw) { this.say('og', tr ? 'Easy on the stick! You are bending my aircraft!' : 'Over-G! Ease off!', 8, 3); return; }
      if (P.fuel < 0.1 && P.fuel > 0) this.say('fuel', tr ? 'Bingo fuel, cadet! Head home now!' : 'You are bingo. Return to base.', 40, 3);
      if (P.health < 60) this.say('dmg', 'You are hit! Check your systems and get out of there!', 20, 3);
      // ----- handling -----
      if (P.V < vsEff * 1.15 && agl > 40 && !landing && !(ac.stovl && P.nozzle > 0.5)) this.say('spd', tr ? 'Airspeed! Watch your airspeed!' : 'Watch your energy.', 10, 2);
      if (Math.abs(P.rollDeg()) > 80 && agl < 400 && !/BFM|AEROS/.test(f.opts.mission.id || '')) this.say('bank', 'Level your wings! You are too low for that!', 8, 3);
      const vlim = ac.vmax * 1.02 * Math.pow(Math.exp(-P.pos.y / 8500), -0.3);
      if (P.V > vlim) this.say('os', 'Throttle back, you are past the limit!', 12, 2);
      if (P.gear && !landing && agl > 200 && P.V > vsEff * 1.6 && this.t > 20) this.say('gear', tr ? 'Gear up, cadet! Are you sightseeing?' : 'Gear is still down.', 15, 2);
      if (P.flaps > 0 && P.V > ac.vs * 2.3 && !landing) this.say('flap', 'Flaps up before you rip them off!', 15, 2);
      if (ctx.state && ctx.state.alt && !ctx.state.landInit && P.pos.y > 0) {
        const dev = P.pos.y - ctx.state.alt;
        if (Math.abs(dev) > 150 && this.t > 30) this.say('alt', (dev > 0 ? 'You are high! ' : 'You are low! ') + 'Get back to your assigned altitude!', 14, 1);
      }
      // ----- approach to runway 36 -----
      const R = W.RUNWAY, dz = P.pos.z - (R.south - 320);
      if (!carrierOps && dz > 200 && dz < 5000 && Math.abs(P.pos.x) < 600 && agl < 450 && P.vel.z < 0) {
        if (!P.gear) this.say('appgear', 'Check gear! Gear down, now!', 6, 3);
        const ang = Math.atan2(P.pos.y - R.elev, dz) * 180 / Math.PI;
        if (dz < 3500) {
          if (ang > 4.3) this.say('high', 'You are high. Reduce power.', 7, 2);
          else if (ang < 1.9) this.say('low', 'Too low! Power, power!', 6, 3);
          else if (Math.abs(P.pos.x) > 40) this.say('lu', 'Line up! Get on the centreline!', 7, 2);
          else this.say('ongp', pick(['On glidepath. Hold it there.', 'Looking good. Stay on speed.']), 25, 1);
        }
        if (P.V > vsEff * 1.6 && dz < 2500) this.say('fast', 'You are fast. Get your speed back!', 8, 2);
      }
      if (agl < 30 && P.vel.y < -5 && P.gear && !carrierOps) this.say('sink', 'Sink rate! Flare!', 4, 3);
      // ----- idle coaching -----
      if (this.quiet > (tr ? 32 : 70) && !f.ended) this.say('tip', pick(tr ? TIPS_TRAINING : TIPS_OPS), 1, 1);
    }
  }
  W.Commander = Commander;
})();

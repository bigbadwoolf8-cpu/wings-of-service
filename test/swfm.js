module.exports = async ({ js, sleep }) => {
  for (let i = 0; i < 240; i++) { if (await js('!!(WOS.app && WOS.app.flight && WOS.TreeLib && WOS.TreeLib.ready)')) break; await sleep(1000); }
  for (const id of (process.env.IDS || 'F14D').split(',')) for (const mode of ['fwd', 'aft', 'auto']) {
    console.log('R', id, mode, await js(`(()=>{ try { const W=WOS, f=W.app.flight, N=W.NATIONS.US, ac=W.AC['${id}']; W.app.ui.hide();
      const run = (alt, v, secs, inp, thr) => { const m=W.makeMission('cap',ac,1); m.start='air'; m.startOpts={x:0,z:0,alt,hdg:0};
        f.start({ac, insignia:N.insignia, mission:m, nation:N, branch:N.branches.airforce, env:{tod:'noon',weather:'clear'}, onEnd:()=>{}}); f.running=false;
        const P=f.plane; P.sweepMode='${mode}'; P.gear=false; P.setAttitude(0,0,0); P.vel.copy(P.fwd).multiplyScalar(v); P.throttle=thr; P.spool=thr;
        for(let i=0;i<secs*30;i++){ const c=inp(P); f.frame(1/30,Object.assign({pitch:0,roll:0,yaw:0,fire:false,throttle:null,throttleDelta:0},c),true); P.throttle=thr; }
        return P; };
      // 1) top speed: level at 9 km, full afterburner for 3 minutes (simple altitude hold)
      let P = run(9000, 250, 180, P => ({ pitch: Math.max(-1, Math.min(1, (9000 - P.pos.y) * 0.004 - P.vel.y * 0.05)) }), 1);
      const top = P.mach;
      P = run(300, 120, 3, P => ({}), 0.5); const vstall = P.vsEff;
      // 3) sustained turn at 3 km starting 230 m/s, full power, full pull, banked 80 deg via roll input then hold
      P = run(3000, 230, 0.1, P => ({}), 1); P.setAttitude(0,0,80); P.vel.copy(P.fwd).multiplyScalar(230);
      let h0=P.heading(); let turned=0, last=h0; for (let i=0;i<20*30;i++){ f.frame(1/30,{pitch:1,roll:0,yaw:0,fire:false,throttle:null,throttleDelta:0},true); P.throttle=1; const h=P.heading(); let d=h-last; if(d>180) d-=360; if(d<-180) d+=360; turned+=Math.abs(d); last=h; }
      return 'sweep '+P.sweep.toFixed(0)+' topMach '+top.toFixed(2)+' stall '+(vstall*1.944).toFixed(0)+'kt turn20s '+turned.toFixed(0)+'deg endV '+P.V.toFixed(0);
    } catch(e) { return 'ERR '+e.message+' '+e.stack; } })()`));
  }
};

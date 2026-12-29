module.exports = async ({ js, sleep }) => {
  for (let i = 0; i < 240; i++) { if (await js('!!(WOS.app && WOS.app.flight && WOS.TreeLib && WOS.TreeLib.ready)')) break; await sleep(1000); }
  for (const id of (process.env.IDS||'SU24M').split(',')) console.log('PR', id, await js(`(()=>{ const W=WOS, f=W.app.flight, N=W.NATIONS.US, ac=W.AC['${id}']; W.app.ui.hide();
      const m=W.makeMission('cap',ac,1); m.start='air'; m.startOpts={x:-200000,z:-140000,alt:11000,hdg:0};
      f.start({ac, insignia:N.insignia, mission:m, nation:N, branch:N.branches.airforce, env:{tod:'noon',weather:'clear'}, onEnd:()=>{}}); f.running=false;
      const P=f.plane; P.pos.set(-200000,11000,-140000); P.sweepMode='aft'; P.gear=false; P.setAttitude(0,0,0); P.vel.copy(P.fwd).multiplyScalar(1.2*295); P.throttle=1; P.spool=1; P.fuel=0.55; P.massK=1; P.dragK=0; P._sf=null;
      const out=[]; for(let i=0;i<40*30;i++){ const pt=Math.max(-1,Math.min(1,(11000-P.pos.y)*0.004-P.vel.y*0.05)); const v0=P.V; f.frame(1/30,{pitch:pt,roll:0,yaw:0,fire:false,throttle:null,throttleDelta:0},true); P.throttle=1; P.fuel=0.55;
        if(i%150==0) out.push([i/30, P.mach.toFixed(3), ((P.V-v0)*30).toFixed(2), (P.alpha*57.3).toFixed(1), P.stalled, (P.beta*57.3).toFixed(1), P.sweep&&P.sweep.toFixed(0), P.swDrag.toFixed(2), P.thrustAccel(Math.exp(-P.pos.y/8500),P.V).toFixed(2), P.pos.y.toFixed(0), (P.vsEff||0).toFixed(0), P.gLoad.toFixed(2)].join(' ')); }
      return out.join(' | '); })()`));
};

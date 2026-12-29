module.exports = async ({ js, sleep }) => {
  for (let i = 0; i < 240; i++) { if (await js('!!(WOS.app && WOS.app.flight && WOS.TreeLib && WOS.TreeLib.ready)')) break; await sleep(1000); }
  console.log('F', await js(`(()=>{ try { const W=WOS, f=W.app.flight, N=W.NATIONS.US, ac=W.AC.F14D; W.app.ui.hide();
    const m=W.makeMission('cap',ac,1); m.start='air'; m.startOpts={x:0,z:0,alt:6000,hdg:0};
    f.start({ac, insignia:N.insignia, mission:m, nation:N, branch:N.branches.airforce, env:{tod:'noon',weather:'clear'}, onEnd:()=>{}}); f.running=false;
    const P=f.plane; const out=[]; for (const v of [110, 200, 280, 380]) { P.vel.copy(P.fwd).multiplyScalar(v); for(let i=0;i<500;i++) f.frame(1/60,{pitch:0,roll:0,yaw:0,fire:false,throttle:null,throttleDelta:0},true); out.push(v+'m/s M'+(P.mach||0).toFixed(2)+' sweep '+(P.sweep||0).toFixed(1)); }
    P.sweepMode='fwd'; for(let i=0;i<600;i++) f.frame(1/60,{pitch:0,roll:0,yaw:0,fire:false,throttle:null,throttleDelta:0},true); out.push('fwd '+P.sweep.toFixed(1));
    return out.join(' | '); } catch(e) { return 'ERR '+e.message+' '+e.stack; } })()`));
};

module.exports = async ({ js, sleep, shot }) => {
  for (let i = 0; i < 240; i++) { if (await js('!!(WOS.app && WOS.app.flight && WOS.TreeLib && WOS.TreeLib.ready)')) break; await sleep(1000); }
  for (const id of (process.env.IDS || 'SU57').split(',')) {
    console.log('START', id, await js(`(()=>{ try { const W=WOS, f=W.app.flight, N=W.NATIONS.US, ac=W.AC['${id}']; W.app.ui.hide(); Object.assign(W.app.settings,{quality:'medium'});
      const m=W.makeMission('cap',ac,1); m.start='air'; m.startOpts={x:3000,z:4000,alt:3000,hdg:90};
      f.start({ac, insignia:N.insignia, mission:m, nation:N, branch:N.branches.airforce, env:{tod:'noon',weather:'clear'}, onEnd:()=>{}}); f.running=false; f.world.setTime(11);
      const P=f.plane; P.setAttitude(90,0,0); P.vel.copy(P.fwd).multiplyScalar(200); P.throttle=0.8; P.spool=0.8; f.camMode=1; f.snapCamera();
      for(let i=0;i<6;i++) { f.frame(1/60,{pitch:0,roll:0,yaw:0,fire:false,throttle:null,throttleDelta:0}); }
      const a=f.world.atm; if(a) a.exposure=a.exposureTarget; f.frame(1/60,{pitch:0,roll:0,yaw:0,fire:false,throttle:null,throttleDelta:0}); const gp=f.plane.model.userData.genPit; return 'inv '+WOS.ATM.U.uInvExp.value.toFixed(2)+' mats '+(gp&&gp.userData.mats? gp.userData.mats.map(q=>q.emissiveIntensity.toFixed(2)).join(','):'-'); } catch(e) { return 'ERR '+e.message+' '+e.stack; } })()`));
    await sleep(500); await shot('pit_' + id);
    if (process.env.EXT) { await js(`(()=>{ const f=WOS.app.flight; f.camMode=0; f.snapCamera(); for(let i=0;i<3;i++) f.frame(1/60,{pitch:0,roll:0,yaw:0,fire:false,throttle:null,throttleDelta:0}); return 1; })()`); await sleep(400); await shot('ext_' + id); }
  }
  console.log('done');
};

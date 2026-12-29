module.exports = async ({ js, sleep, shot }) => {
  for (let i = 0; i < 240; i++) { if (await js('!!(WOS.app && WOS.app.flight && WOS.GLTF && Object.keys(WOS.GLTF).length >= 30)')) break; await sleep(1000); }
  await sleep(2000);
  await js(`(()=>{ const W=WOS, f=W.app.flight, N=W.NATIONS.US, ac=W.AC.F15E; W.app.ui.hide(); Object.assign(W.app.settings,{quality:'medium',godRays:'off'});
    const m=W.makeMission('cap',ac,1); m.start='air'; m.startOpts={x:0,z:0,alt:10500,hdg:0};
    f.start({ac, insignia:N.insignia, mission:m, nation:N, branch:N.branches.airforce, env:{tod:'noon',weather:'clear'}, onEnd:()=>{}}); f.running=false; f.world.setTime(12);
    const P=f.plane; P.setAttitude(0,0,0); P.vel.copy(P.fwd).multiplyScalar(240); P.throttle=0.9; P.spool=0.9; for(let i=0;i<200;i++) f.frame(1/60,{pitch:0.2,roll:0,yaw:0,fire:false,throttle:null,throttleDelta:0},true); f.camMode=0; f.snapCamera(); return 1; })()`);
  const st = async (n, code) => { await js(`(()=>{ const f=WOS.app.flight; ${code}; for(let i=0;i<3;i++) f.frame(1/60,{pitch:0.2,roll:0,yaw:0,fire:false,throttle:null,throttleDelta:0}); return 1; })()`); await sleep(400); await shot(n); };
  await st('h_all', '');
  await st('h_noclouds', "f.settings.volClouds='off'");
  await st('h_nofog', "f.settings.fog=false");
  await st('h_nobloom', "f.settings.bloom=false; f.settings.motionBlur=false");
  console.log('done');
};

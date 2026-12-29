module.exports = async ({ js, sleep, shot }) => {
  for (let i = 0; i < 240; i++) { if (await js('!!(WOS.app && WOS.app.flight && WOS.TreeLib && WOS.TreeLib.ready)')) break; await sleep(1000); }
  console.log('Q', await js(`(()=>{ try { const W=WOS, f=W.app.flight, N=W.NATIONS.US, ac=W.AC.F14D; W.app.ui.hide(); Object.assign(W.app.settings,{quality:'low'});
    const m=W.makeMission('cap',ac,1); m.start='air'; m.startOpts={x:60000,z:128000,alt:1500,hdg:20};
    f.start({ac, insignia:N.insignia, mission:m, nation:N, branch:N.branches.airforce, env:{tod:'morning',weather:'clear'}, onEnd:()=>{}}); f.running=false; f.world.setTime(10);
    const inp={pitch:0,roll:0.2,yaw:0,fire:false,throttle:0.9,throttleDelta:0}; for(let i=0;i<5;i++) f.frame(1/30,inp); return 'ok'; } catch(e) { return 'ERR '+e.message; } })()`));
  await sleep(500); await shot('q_win');
};

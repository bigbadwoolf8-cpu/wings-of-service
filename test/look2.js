module.exports = async ({ js, sleep, shot }) => {
  for (let i = 0; i < 240; i++) { if (await js('!!(WOS.app && WOS.app.flight && WOS.TreeLib && WOS.TreeLib.ready)')) break; await sleep(1000); }
  const pre = process.env.PRE || 'L';
  const fly = async (name, o) => {
    console.log(name, await js(`(()=>{ const W=WOS, f=W.app.flight, N=W.NATIONS.US, ac=W.AC.${o.ac||'FA18E'}; W.app.ui.hide();
      Object.assign(W.app.settings, {quality:'medium', godRays:'low', season:'winter'});
      const m=W.makeMission('cap',ac,1); m.start='air'; m.startOpts={x:${o.x},z:${o.z},alt:${o.alt},hdg:${o.hdg}};
      f.start({ac, insignia:N.insignia, mission:m, nation:N, branch:N.branches.airforce, env:{tod:'morning',weather:'${o.wx||'clear'}'}, onEnd:()=>{}}); f.running=false;
      f.world.setTime(${o.h}); f.world.setWeather('${o.wx||'clear'}');
      const inp={pitch:0,roll:${o.roll||0},yaw:0,fire:false,throttle:0.9,throttleDelta:0};
      for(let i=0;i<${o.frames||40};i++) f.frame(1/30,inp);
      return 'ok'; })()`));
    await sleep(800); await shot(pre + name);
    await js(`WOS.app.flight.stop(null); 1`);
  };
  await fly('_warm', { x: 0, z: 0, alt: 800, hdg: 0, h: 10, frames: 3 });
  await fly('_mtn', { x: 60000, z: 128000, alt: 1500, hdg: 20, h: 9.5, roll: 0.25, frames: 30 });
  await fly('_val', { x: 88000, z: -30000, alt: 1300, hdg: 160, h: 11 });
  console.log('done');
};

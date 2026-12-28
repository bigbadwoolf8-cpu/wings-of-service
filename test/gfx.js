module.exports = async ({ js, sleep, shot }) => {
  for (let i = 0; i < 120; i++) { if (await js('!!(WOS.app && WOS.app.flight)')) break; await sleep(1000); }
  const fly = async (name, o) => {
    console.log(name, await js(`(()=>{ const W=WOS, f=W.app.flight, N=W.NATIONS.US, b=N.branches.navy, ac=W.AC.${o.ac||'F16'}; W.app.ui.hide();
      Object.assign(W.app.settings, {quality:'${o.q||'high'}', godRays:'low'});
      const m=W.makeMission('cap',ac,1); m.start='air'; m.startOpts={x:${o.x||0},z:${o.z||0},alt:${o.alt||600},hdg:${o.hdg||0}};
      f.start({ac, insignia:N.insignia, mission:m, nation:N, branch:${o.carrier?'b':'N.branches.airforce'}, env:{tod:'${o.tod||'morning'}',weather:'${o.wx||'cloudy'}'}, onEnd:()=>{}}); f.running=false;
      f.world.setTime(${o.h||9}); f.world.setWeather('${o.wx||'cloudy'}');
      const inp={pitch:0,roll:0,yaw:0,fire:false,throttle:0.8,throttleDelta:0};
      ${o.pre||''}
      for(let i=0;i<${o.frames||6};i++) f.frame(1/30,inp);
      ${o.post||''}
      for(let i=0;i<4;i++) f.frame(1/30,inp);
      return 'ok post clouds '+f.post.opts.clouds+' refl '+f.world.terrain.shared.uReflOn.value+' parts '+(f.world.gpuParts?f.world.gpuParts.sets[0].head:0)+' batched '+f.world.batchedCount+' dbg '+JSON.stringify(f._gfxDbg); })()`));
    await sleep(500); await shot(name);
    await js(`WOS.app.flight.stop(null); 1`);
  };
  await fly('g_warm', { frames: 3, q: 'low' });
  await fly('g_coast', { x: -26000, z: 0, alt: 300, hdg: 270, h: 8.5, wx: 'cloudy' });
  await fly('g_clouds', { alt: 2600, hdg: 90, h: 15, wx: 'cloudy' });
  await fly('g_boom', { alt: 400, h: 12, wx: 'clear', post: "f.world.explosion(f.plane.pos.clone().addScaledVector(f.plane.fwd,300),1.5); for(let i=0;i<6;i++) f.frame(1/30,inp);" });
  await fly('g_storm', { alt: 500, h: 16, wx: 'storm', post: "f.flash=1; for(let i=0;i<2;i++) f.frame(1/30,inp);" });
  await fly('g_pit', { ac: 'F16', alt: 900, h: 10, wx: 'rain', post: "f.camMode=1; f.snapCamera();" });
  console.log('done');
};

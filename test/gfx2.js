module.exports = async ({ js, sleep, shot }) => {
  for (let i = 0; i < 120; i++) { if (await js('!!(WOS.app && WOS.app.flight)')) break; await sleep(1000); }
  const fly = async (name, o) => {
    console.log(name, await js(`(()=>{ const W=WOS, f=W.app.flight, N=W.NATIONS.US, ac=W.AC.${o.ac||'F16'}; W.app.ui.hide();
      Object.assign(W.app.settings, {quality:'high', godRays:'low'});
      const m=W.makeMission('cap',ac,1); m.start='air'; m.startOpts={x:${o.x||0},z:${o.z||0},alt:${o.alt||600},hdg:${o.hdg||0}};
      f.start({ac, insignia:N.insignia, mission:m, nation:N, branch:N.branches.airforce, env:{tod:'morning',weather:'${o.wx||'cloudy'}'}, onEnd:()=>{}}); f.running=false;
      f.world.setTime(${o.h||9}); f.world.setWeather('${o.wx||'cloudy'}');
      const inp={pitch:0,roll:0,yaw:0,fire:false,throttle:0.8,throttleDelta:0};
      ${o.pre||''}
      for(let i=0;i<6;i++) f.frame(1/30,inp);
      ${o.post||''}
      for(let i=0;i<3;i++) f.frame(1/30,inp);
      return 'ok'; })()`));
    await sleep(500); await shot(name);
    await js(`WOS.app.flight.stop(null); 1`);
  };
  await fly('h_pit', { alt: 900, h: 10, wx: 'rain', post: "f.camMode=1; f.snapCamera(); for(let i=0;i<4;i++) f.frame(1/30,inp);" });
  await fly('h_close', { alt: 1500, h: 17.3, wx: 'clear', post: "f.camMode=0; f.camDist = 9; const c=f.camera; for(let i=0;i<3;i++) f.frame(1/30,inp); c.position.copy(f.plane.pos).addScaledVector(f.plane.right||new THREE.Vector3(1,0,0), 9).add(new THREE.Vector3(0,2,0)); c.lookAt(f.plane.pos); f.draw();" });
  await fly('h_storm', { alt: 600, h: 16, wx: 'storm' });
  await fly('h_coast', { x: -26000, z: 0, alt: 200, hdg: 270, h: 8.5, wx: 'clear' });
  console.log('done');
};

module.exports = async ({ js, sleep, shot }) => {
  for (let i = 0; i < 180; i++) { if (await js('!!(WOS.app && WOS.app.flight) && (!document.getElementById("loading") || document.getElementById("loading").style.display==="none" || document.getElementById("loading").classList.contains("hidden") || !document.getElementById("loading").offsetParent)')) break; await sleep(1000); }
  await sleep(2000);
  const fly = async (name, o) => {
    console.log(name, await js(`(()=>{ const W=WOS, f=W.app.flight, N=W.NATIONS.US, ac=W.AC.${o.ac||'F16'}; W.app.ui.hide();
      Object.assign(W.app.settings, {quality:'high', godRays:'low'});
      const m=W.makeMission('${o.kind||'cap'}',ac,1); m.start='${o.start||'air'}'; m.startOpts={x:${o.x||0},z:${o.z||0},alt:${o.alt||600},hdg:${o.hdg||0}};
      f.start({ac, insignia:N.insignia, mission:m, nation:N, branch:N.branches.${o.branch||'airforce'}, env:{tod:'morning',weather:'${o.wx||'cloudy'}'}, onEnd:()=>{}}); f.running=false;
      f.world.setTime(${o.h||9}); f.world.setWeather('${o.wx||'cloudy'}');
      const inp={pitch:0,roll:0,yaw:0,fire:false,throttle:0.8,throttleDelta:0};
      for(let i=0;i<6;i++) f.frame(1/30,inp);
      ${o.post||''}
      return 'ok ' + (${o.ret||'""'}); })()`));
    await sleep(500); await shot(name);
    await js(`WOS.app.flight.stop(null); 1`);
  };
  await fly('k_pit', { alt: 900, h: 10, wx: 'rain', post: "f.camMode=1; f.snapCamera(); for(let i=0;i<4;i++) f.frame(1/30,inp);" });
  await fly('k_frac', { kind: 'strike', ac: 'F15E', alt: 700, h: 11, wx: 'clear', post: "const t=f.targets.find(x=>x.alive); f.plane.pos.copy(t.pos).add(new THREE.Vector3(0,250,700)); f.plane.quat && 0; for(let i=0;i<2;i++) f.frame(1/30,inp); f.onHit(t,'bomb',f.plane,t.pos); for(let i=0;i<20;i++) f.frame(1/30,inp);", ret: "'debris'" });
  await fly('k_ship', { kind: 'cap', branch: 'navy', ac: 'FA18E', start: 'cat', h: 15, wx: 'cloudy', post: "for(let i=0;i<30;i++) f.frame(1/30,inp);", ret: "'deck '+(f.world.carrier&&f.world.carrier.deckH.toFixed(2))+' pitch '+(f.world.carrier&&f.world.carrier.pitch)" });
  console.log('done');
};

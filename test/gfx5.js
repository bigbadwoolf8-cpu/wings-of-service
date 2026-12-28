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
    if (!o.keep) await js(`WOS.app.flight.stop(null); 1`);
  };
  await fly('w_warm', { alt: 900, h: 10, wx: 'clear' });
  await sleep(40000);
  await fly('p_rain', { alt: 900, h: 10, wx: 'rain', post: "f.camMode=1; f.snapCamera(); for(let i=0;i<4;i++) f.frame(1/30,inp);", keep: true });
  const st = async (n, code) => { console.log(n, await js(`(()=>{ const W=WOS,f=W.app.flight; const inp={pitch:0,roll:0,yaw:0,fire:false,throttle:0.8,throttleDelta:0}; ${code}; for(let i=0;i<4;i++) f.frame(1/30,inp); return 'cam '+f.camMode+' pit '+!!(f.plane&&f.plane.model&&f.plane.model.userData.cockpit)+' gen '+!!(f.plane&&f.plane.model&&f.plane.model.userData.genPit); })()`)); await sleep(300); await shot(n); };
  await st('p_nopart', "f.world._gpuP && 0; f.world.scene.traverse(o=>{ if(o.isPoints) o.visible=false; });"); await st('p_nopost', "f.settings.volClouds='off'; f.settings.bloom=false; f.settings.motionBlur=false; f.settings.fog=false; f.settings.reflections=false;");
  await st('p_clear', "f.world.setWeather('clear');");
  await st('p_ext', "f.camMode=0; f.snapCamera();");
  console.log('done');
};

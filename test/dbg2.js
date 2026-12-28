module.exports = async ({ js, sleep, shot }) => {
  for (let i = 0; i < 180; i++) { if (await js('!!(WOS.app && WOS.app.flight && WOS.TERRAIN_READY !== false)')) break; await sleep(1000); }
  await sleep(25000);
  await js(`(()=>{ const W=WOS, f=W.app.flight, N=W.NATIONS.US, ac=W.AC.FA18E; W.app.ui.hide();
      Object.assign(W.app.settings, {quality:'high', godRays:'low'});
      const m=W.makeMission('cap',ac,1); m.start='cat';
      f.start({ac, insignia:N.insignia, mission:m, nation:N, branch:N.branches.navy, env:{tod:'morning',weather:'cloudy'}, onEnd:()=>{}}); f.running=false;
      f.world.setTime(15); window._inp={pitch:0,roll:0,yaw:0,fire:false,throttle:0.6,throttleDelta:0};
      for(let i=0;i<10;i++) f.frame(1/30,_inp); return 1; })()`);
  const step = async (name, code) => { await js(`(()=>{ const W=WOS,f=W.app.flight; W.app.ui.hide(); ${code}; for(let i=0;i<3;i++) f.frame(1/30,_inp); return 1; })()`); await sleep(300); await shot(name); };
  await step('d_all', '');
  await step('d_noref', "f.settings.reflections=false;");
  await step('d_nopost', "f.settings.reflections=false; f.settings.volClouds='off'; f.settings.bloom=false; f.settings.motionBlur=false; f.settings.fog=false;");
  await step('d_pit', "f.camMode=1; f.snapCamera();");
  console.log(await js(`(()=>{ const s=WOS.app.flight.world.scene; const out=[]; s.traverse(o=>{ if(o.isMesh && o.material && o.material.color && o.material.color.getHex()===0 && o.visible) out.push(o.name+':'+o.type); }); return out.slice(0,20).join(', '); })()`));
  console.log('done');
};

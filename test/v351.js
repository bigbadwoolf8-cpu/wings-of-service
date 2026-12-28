module.exports = async ({ js, sleep, shot }) => {
  for (let i = 0; i < 240; i++) { if (await js('!!(WOS.app && WOS.app.flight && WOS.GLTF && Object.keys(WOS.GLTF).length >= 30)')) break; await sleep(1000); }
  await sleep(3000);
  // settings screen, controls tab, with a simulated "listening" state
  console.log('SET', await js(`(()=>{ try { const u=WOS.app.ui; u.setTab='controls'; u.settings(()=>u.title && u.title()); const b=document.querySelector('button.bind[data-joy="roll"]'); b.click(); return 'binds '+document.querySelectorAll('button.bind').length+' listening '+document.querySelectorAll('.bind.listening').length; } catch(e) { return 'ERR '+e.message; } })()`));
  await sleep(600); await shot('v_bind');
  await js(`document.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true})); window.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape'})); 1`);
  await sleep(500);
  console.log('ESC', await js(`document.querySelectorAll('.bind.listening').length + ' ' + document.querySelector('button.bind[data-joy="roll"]').textContent`));
  const fly = async (name, o) => {
    console.log(name, await js(`(()=>{ try { const W=WOS, f=W.app.flight, N=W.NATIONS.US, ac=W.AC.${o.ac}; W.app.ui.hide();
      Object.assign(W.app.settings, {quality:'high', godRays:'low'});
      const m=W.makeMission('cap',ac,1); m.start='${o.start}'; m.startOpts={x:0,z:0,alt:${o.alt||600},hdg:0};
      f.start({ac, insignia:N.insignia, mission:m, nation:N, branch:N.branches.airforce, env:{tod:'morning',weather:'clear'}, onEnd:()=>{}}); f.running=false;
      f.world.setTime(10);
      const inp={pitch:0,roll:0,yaw:0,fire:false,throttle:0.${o.thr||0},throttleDelta:0};
      for(let i=0;i<${o.n||40};i++) f.frame(1/30,inp);
      ${o.post||''}
      const g=f.plane.model.userData.gear; return 'agl '+(f.plane.pos.y - WOS.terrainHeight(f.plane.pos.x,f.plane.pos.z)).toFixed(2)+' gearH '+f.plane.model.userData.gearH.toFixed(2)+' gear '+(g&&g.visible); } catch(e) { return 'ERR '+e.message; } })()`));
    await sleep(500); await shot(name);
    await js(`WOS.app.flight.stop(null); 1`);
  };
  await fly('v_f35rwy', { ac: 'F35A', start: 'runway', post: "f.camMode=0; f.snapCamera();" });
  await sleep(30000);
  await fly('v_f35air', { ac: 'F35A', start: 'air', alt: 800, thr: 8, n: 200 });
  await fly('v_tejas', { ac: 'TEJAS', start: 'runway' });
  console.log('done');
};

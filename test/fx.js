// Effects check: hard turn (vortices), transonic pass (vapour cone), afterburner side view
module.exports = async ({ js, sleep, shot }) => {
  await sleep(4000);
  await js(`(()=>{ const W=WOS, f=W.app.flight, N=W.NATIONS.US, b=N.branches.airforce; W.app.ui.hide();
    f.start({ac:W.AC.F16, insignia:N.insignia, mission:W.SYLLABUS.find(x=>x.id==='FAM1'), nation:N, branch:b, training:true, onEnd:()=>{}}); f.running=false; f.endShown=true; return 1; })()`);
  const run = async (name, setup, frames, inp, cam) => {
    const r = await js(`(()=>{ const W=WOS, f=W.app.flight, P=f.plane; f.world.setWeather('humid'); f.world.setTime(${process.env.H||15});
      ${setup}; P.onGround=false; P.gear=false; P.flaps=0; P.crashed=false; f.ended=false; f.endShown=true; document.getElementById('pause').classList.add('hidden');
      f.world.prepare(P.pos); f.world.atm.exposure=f.world.atm.exposureTarget; f.camMode=0; f.snapCamera();
      const y0=P.pos.y; const inp=${inp}; for(let i=0;i<${frames};i++) { f.frame(1/30, inp, true); f.updateCamera(1/30); W.FX.update(f, 1/30); }
      ${cam || ''}
      f.draw(); const fx=f.world.fx && f.world.fx.list.get('player');
      return 'dy='+(P.pos.y-y0).toFixed(1)+' fr=${frames} '+' ${name} G='+P.gLoad.toFixed(1)+' M='+P.mach.toFixed(3)+' alt='+P.pos.y.toFixed(0)+' cone='+(fx?fx.cone.i.toFixed(2):'-')+' rib='+(fx?fx.rib.mesh.visible:'-')+' ab='+(P.abStage||0).toFixed(2); })()`);
    console.log(r); await sleep(300); await shot(name);
  };
  if(!process.env.ONLY||process.env.ONLY==='x') await run('warm', `P.pos.set(0,800,3000); P.setAttitude(0,0,0); P.vel.set(0,0,-200)`, 2, `{pitch:0,roll:0,yaw:0,throttle:0.7,throttleDelta:0}`);
  await run('turn', `P.pos.set(3000,1200,6000); P.setAttitude(0,0,80); P.vel.set(0,0,-250); P.throttle=1`, 45, `{pitch:1,roll:0,yaw:0,throttle:1,throttleDelta:0}`);
  await run('vapor', `P.pos.set(3000,300,6000); P.setAttitude(0,0,0); P.vel.set(0,0,-336); P.throttle=1`, 20, `{pitch:0.02,roll:0,yaw:0,throttle:1,throttleDelta:0}`,
    `f.camera.position.copy(P.pos).add(new THREE.Vector3(-22,4,-6)); f.camera.up.set(0,1,0); f.camera.lookAt(P.pos);`);
  await run('ab', `P.pos.set(3000,1500,6000); P.setAttitude(0,0,0); P.vel.set(0,0,-180); P.throttle=1`, 20, `{pitch:0,roll:0,yaw:0,throttle:1,throttleDelta:0}`,
    `f.camera.position.copy(P.pos).add(new THREE.Vector3(14,1.5,12)); f.camera.up.set(0,1,0); f.camera.lookAt(P.pos.clone().add(new THREE.Vector3(0,0,8)));`);
};

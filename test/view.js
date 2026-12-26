// Renders a few views for visual checks. VIEWS env: list of "name:hours:x:alt:z:hdg:pitch:camMode:weather"
module.exports = async ({ js, sleep, shot }) => {
  await sleep(4000);
  const views = ['warm:12:0:300:3000:0:-5:0:clear'].concat((process.env.VIEWS || 'base:9:0:300:3500:0:-5:0:clear').split(','));
  console.log(await js(`(()=>{ const W=WOS, f=W.app.flight, N=W.NATIONS.US, b=N.branches.airforce;
    const m=W.SYLLABUS.find(x=>x.id==='${process.env.MIS||'FAM1'}'); W.app.ui.hide(); W.app.settings.godRays='${process.env.RAYS||'high'}'; W.app.settings.quality='${process.env.Q||'medium'}';
    f.start({ac:W.AC['${process.env.AC||'F16'}'], insignia:N.insignia, mission:m, nation:N, branch:b, training:true, onEnd:()=>{}}); f.running=false; return 'started '+f.world.terrain.nLevels; })()`));
  for (const v of views) {
    const [name, hours, x, alt, z, hdg, pitch, cam, wx] = v.split(':');
    const r = await js(`(()=>{ const W=WOS, f=WOS.app.flight, P=f.plane; const t0=performance.now();
      f.world.setWeather('${wx || 'clear'}'); f.world.setTime(${hours});
      let X=${x.startsWith('T')?0:x}, Z=${x.startsWith('T')?0:z}; ${x.startsWith('T')?`{ const ts=W.townsNear(0,0,20000).sort((a,b)=>Math.hypot(a.x,a.z)-Math.hypot(b.x,b.z)); const tt=ts[${x.slice(1)||0}]; X=tt.x+${z}; Z=tt.z+${z}; }`:''} const gh=Math.max(0,W.terrainHeight(X,Z)); P.pos.set(X, gh+${alt}, Z); P.onGround=false; P.crashed=false; f.ended=false; f.endShown=true; document.getElementById('pause').classList.add('hidden'); P.setAttitude(${hdg}, ${pitch}, 0); P.vel.set(0,0,0).addScaledVector(P.fwd, 200); P.throttle=1;
      f.camMode=${cam || 0}; f.world.prepare(P.pos); f.world.atm.exposure=f.world.atm.exposureTarget; f.snapCamera();
      const inp={pitch:0,roll:0,yaw:0,fire:false,throttle:null,throttleDelta:0};
      for (let i=0;i<3;i++) f.frame(1/30, inp);
      P.pos.set(X, gh+${alt}, Z); P.crashed=false; P.model.visible=true; P.setAttitude(${hdg}, ${pitch}, 0); f.snapCamera(); if (f.guide) { f.guide.sig=''; f.guide.t=0; } f.frame(0.02, inp); P.pos.set(X, gh+${alt}, Z); f.snapCamera(); f.frame(0.0001, inp);
      return '${name} '+(performance.now()-t0).toFixed(0)+'ms exp='+f.world.atm.exposure.toFixed(2)+' sky='+W.ATM.U.uSkyIrr.value.toArray().map(v=>v.toFixed(2)); })()`);
    console.log(r);
    await sleep(300);
    await shot(name);
  }
};

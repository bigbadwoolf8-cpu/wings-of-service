// first-person views for a list of aircraft (ACS env), optional look yaw/pitch (LOOK=yaw,pitch)
module.exports = async ({ js, sleep, shot }) => {
  for (let i = 0; i < 90; i++) { if (await js('!!(WOS.app && WOS.app.flight)')) break; await sleep(1000); }
  await sleep(1000);
  const acs = (process.env.ACS || 'F16,C17').split(',');
  const lk = (process.env.LOOK || '0,0').split(',').map(Number);
  for (const id of ['WARM'].concat(acs)) {
    const r = await js(`(()=>{ const W=WOS, f=W.app.flight, N=W.NATIONS.US; const ac=W.AC['${id}']||W.AC.F16; const b=W.app.ui.pickBranch(N,ac);
      W.app.ui.hide(); const m=W.freeRoamMission('air',ac,b);
      f.start({ac, insignia:N.insignia, mission:m, nation:N, branch:b, env:{tod:'${process.env.TOD||'morning'}',weather:'clear'}, free:true, onEnd:()=>{}}); f.running=false;
      f.world.setTime(${process.env.H||10}); f.camMode=1; W.app.input.look={yaw:${lk[0]},pitch:${lk[1]}};
      const inp={pitch:0,roll:0,yaw:0,fire:false,throttle:null,throttleDelta:0};
      for (let i=0;i<4;i++) { f.frame(1/30, inp); W.app.input.look={yaw:${lk[0]},pitch:${lk[1]}}; f.updateCamera(0.03,true); f.draw(); }
      const u=f.plane.model.userData; return '${id} pit='+!!u.cockpit+' gen='+!!(u.genPit&&u.genPit.visible)+' eye='+(u.genEye||u.eye?(u.genEye||u.eye).toArray().map(v=>v.toFixed(2)):'-')+' kind='+W.cockpitKind(ac); })()`);
    console.log(r); await sleep(400); await shot('p_' + id);
  }
};

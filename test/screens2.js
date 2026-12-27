module.exports = async ({ js, sleep, shot }) => {
  for (let i = 0; i < 120; i++) { if (await js('!!(WOS.app && WOS.app.flight)')) break; await sleep(1000); }
  await js(`WOS.app.ui.title(); 1`); await sleep(1500); await shot('s2_title');
  await js(`WOS.app.ui.enlist(1), 1`); await sleep(1500); await shot('s2_new');
  console.log('V3', await js(`(()=>{ const W=WOS, f=W.app.flight, N=W.NATIONS.UK, ac=W.AC.HAWKT2, b=N.branches.airforce; W.app.ui.hide(); const m=W.freeRoamMission('air',ac,b);
    f.start({ac, insignia:N.insignia, mission:m, nation:N, branch:b, free:true, env:{tod:'morning',weather:'clear'}, onEnd:()=>{}}); f.running=false;
    const P=f.plane; P.pos.set(0,1500,0); P.setAttitude(0,0,0); const inp={pitch:0,roll:0,yaw:0,fire:false,throttle:null,throttleDelta:0}; for(let i=0;i<3;i++) f.frame(1/30,inp);
    f.camera.position.copy(P.pos).add(new THREE.Vector3(9,6,8)); f.camera.lookAt(P.pos); f.draw(); return W.NATIONS.UK.name+' / '+b.name; })()`));
  await sleep(500); await shot('s2_hawk');
};

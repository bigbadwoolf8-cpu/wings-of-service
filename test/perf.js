module.exports = async ({ js, sleep }) => {
  await sleep(3500);
  console.log(await js(`(()=>{ const W=WOS, f=W.app.flight, N=W.NATIONS.US, b=N.branches.airforce;
    const t0=performance.now(); f.start({ac:W.AC.F16, insignia:N.insignia, mission:W.SYLLABUS.find(x=>x.id==='FAM1'), nation:N, branch:b, training:true, onEnd:()=>{}}); f.running=false; const tStart=performance.now()-t0;
    const P=f.plane; P.pos.set(0,800,3000); P.onGround=false; P.gear=false; P.setAttitude(300,0,0); P.vel.set(0,0,-260).applyAxisAngle(new THREE.Vector3(0,1,0), -300*Math.PI/180); P.throttle=0.8;
    const inp={pitch:0,roll:0,yaw:0,fire:false,throttle:0.8,throttleDelta:0}; const ts=[];
    for(let i=0;i<900;i++){ const a=performance.now(); f.frame(1/30, inp, true); f.updateCamera(1/30); W.FX.update(f,1/30); ts.push(performance.now()-a); }
    ts.sort((a,b)=>a-b); const avg=ts.reduce((s,x)=>s+x,0)/ts.length;
    return 'start '+tStart.toFixed(0)+'ms; cpu frame avg '+avg.toFixed(2)+' p50 '+ts[450].toFixed(2)+' p99 '+ts[891].toFixed(1)+' max '+ts[899].toFixed(1)+' ms; towns built '+f.world.towns.built.size+' dist '+P.pos.distanceTo(new THREE.Vector3(0,800,3000)).toFixed(0); })()`));
};

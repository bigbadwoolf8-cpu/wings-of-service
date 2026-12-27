// flies Lesson 1 by setting the controls' results directly and checks it completes
module.exports = async ({ js, sleep, shot }) => {
  for (let i = 0; i < 120; i++) { if (await js('!!(WOS.app && WOS.app.flight)')) break; await sleep(1000); }
  console.log('BASIC', await js(`(()=>{ const W=WOS, f=W.app.flight, N=W.NATIONS.IN, b=N.branches.airforce; const log=[]; let res=null;
    const m=W.SYLLABUS.find(x=>x.id==='BASIC'); W.app.ui.hide();
    f.start({ac:W.AC.PC7, insignia:N.insignia, mission:m, nation:N, branch:b, training:true, onEnd:r=>{res=r;}}); f.running=false;
    const orig=f.hud.message.bind(f.hud); f.hud.message=(t,c,d)=>{ log.push(t); orig(t,c,d); };
    const inp={pitch:0,roll:0,yaw:0,fire:false,throttle:null,throttleDelta:0}; const P=f.plane, S=f.ctx.state;
    const want=[{thr:0.9},{thr:0.5},{thr:0.7},{p:10},{p:0},{r:30},{r:0},{r:-30},{r:0},{h:90},{h:0}];
    for (let i=0;i<6000 && !f.ended;i++) {
      const w=want[Math.min(S.step,want.length-1)];
      if (w.thr!==undefined) P.throttle=w.thr;
      const hd = w.h!==undefined ? w.h : P.heading();
      if (w.h!==undefined && i%30===0) { P.pos.y=S.alt0; }
      P.setAttitude(hd, w.p||0, w.r||0); P.vel.copy(P.fwd).multiplyScalar(80);
      f.frame(1/20,inp,true);
    }
    return 'ended='+f.ended+' step='+S.step+'/'+S.steps.length+' result='+(res&&JSON.stringify({ok:res.ok||res.passed,score:res.score,why:res.why||res.reason}).slice(0,200))+'\\n'+log.slice(0,14).join('\\n'); })()`));
  await sleep(500); await shot('basic');
};

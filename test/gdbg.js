module.exports = async ({ js, sleep }) => {
  await sleep(4000);
  console.log(await js(`(()=>{ const W=WOS, f=W.app.flight, N=W.NATIONS.US, b=N.branches.airforce;
    const m=W.SYLLABUS.find(x=>x.id==='CIRC'); W.app.ui.hide();
    f.start({ac:W.AC.T6A, insignia:N.insignia, mission:m, nation:N, branch:b, training:true, onEnd:()=>{}}); f.running=false;
    const inp={pitch:0,roll:0,yaw:0,fire:false,throttle:null,throttleDelta:0};
    for (let i=0;i<5;i++) f.frame(1/30, inp);
    const g=f.guide; return 'guide '+!!g+' sig='+(g&&g.sig)+' hoops='+(g&&g.hoops.length)+' passed='+(g&&g.passed)+' count='+(g&&g.mesh.count)+' setting='+W.app.settings.guide+' wp='+(f.ctx.state.wp&&f.ctx.state.wp.i);
  })()`));
};

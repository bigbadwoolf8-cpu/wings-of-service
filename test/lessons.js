// drives Lessons 2-4 by forcing each step's condition and checks they complete
module.exports = async ({ js, sleep }) => {
  for (let i = 0; i < 120; i++) { if (await js('!!(WOS.app && WOS.app.flight)')) break; await sleep(1000); }
  for (const id of ['LLAND']) {
    console.log('LESSON', await js(`(()=>{ try { const W=WOS, f=W.app.flight, N=W.NATIONS.IN, b=N.branches.airforce; let done=null;
      const m=W.SYLLABUS.find(x=>x.id==='${id}'); W.app.ui.hide();
      f.start({ac:W.AC.PC7, insignia:N.insignia, mission:m, nation:N, branch:b, training:true, onEnd:r=>{done=r;}}); f.running=false;
      const inp={pitch:0,roll:0,yaw:0,fire:false,throttle:null,throttleDelta:0}; const P=f.plane, S=f.ctx.state, R=W.RUNWAY, e=R.elev; const ac=P.ac;
      let last=-1, log=[];
      for (let i=0;i<8000 && !f.ended;i++) {
        const k=S.step;
        if (k!==last) { last=k; log.push(k); }
        if ('${id}'==='LCLIMB') {
          P.setAttitude(0,0,0); const v=[ac.vs*2.2,ac.vs*2.2,ac.vs*2.2,ac.vs*2.2,ac.vs*1.4,ac.vs*1.4,ac.vs*2.3][k]||80;
          P.vel.set(0,0,-v); P.V=v;
          if (k===0) { P.throttle=1; if (S.base!==undefined) P.pos.y=S.base+320; } if (k===1||k===3) { P.throttle=0.7; }
          if (k===2) { P.throttle=0.4; if (S.base!==undefined) P.pos.y=S.base-320; }
          if (k===4) { P.throttle=0.4; P.flaps=0.5; if (S.base!==undefined) P.pos.y=S.base; } if (k===5) P.gear=true; if (k===6) { P.gear=false; P.flaps=0; P.throttle=0.8; }
        } else if ('${id}'==='LTO') {
          if (k===0) P.throttle=1;
          if (k===1) { P.vel.set(0,0,-ac.vs*1.2); P.V=ac.vs*1.2; P.pos.x=0; }
          if (k===2) { P.onGround=false; P.pos.y=e+40; P.setAttitude(0,8,0); P.vel.set(0,3,-ac.vs*1.4); }
          if (k===3) { P.pos.y=e+80; P.gear=false; } if (k===4) P.flaps=0;
          if (k===5) { P.pos.y=S.tgt; P.setAttitude(0,0,0); P.vel.set(0,0,-ac.vs*2); } if (k===6) { P.throttle=0.7; P.pos.y=S.tgt; P.vel.set(0,0,-ac.vs*2); }
        } else {
          if (k<=1) { P.pos.x=0; P.setAttitude(0,-3,0); if (k===1) { P.pos.z-=60; P.pos.y=e+(P.pos.z-R.south)*0.0524+4; } }
          if (k===2) { P.pos.z=R.south-200; P.pos.y=e+P.gearH+0.3; P.onGround=true; P.vel.set(0,0,-P.ac.vs); }
          if (k===3) { P.vel.set(0,0,0); P.V=0; P.onGround=true; }
        }
        f.frame(1/20,inp,true); if (P.crashed) { return '${id} CRASH '+P.crashReason+' step '+k; }
      }
      return '${id} ended='+f.ended+' step='+S.step+'/'+S.steps.length+' path='+log.join(',')+' objs='+f.ctx.objectives.map(o=>o.done?1:0).join(''); } catch(e) { return 'ERR '+e.stack.slice(0,900); } })()`));
  }
};

// Quaternion attitude: full loop, vertical climb with a roll at the vertical, and a split-S.
module.exports = async ({ js, sleep }) => {
  await sleep(3500);
  console.log(await js(`(()=>{ const W=WOS, f=W.app.flight, N=W.NATIONS.US, b=N.branches.airforce, out=[];
    f.start({ac:W.AC.F16, insignia:N.insignia, mission:W.SYLLABUS.find(x=>x.id==='FAM1'), nation:N, branch:b, training:true, onEnd:()=>{}}); f.running=false;
    const P=f.plane, I=(p,r)=>({pitch:p,roll:r||0,yaw:0,fire:false,throttle:1,throttleDelta:0});
    const reset=(spd)=>{ P.pos.set(2000,3000,0); P.onGround=false; P.crashed=false; f.ended=false; P.gear=false; P.flaps=0; P.setAttitude(0,0,0); P.vel.set(0,0,-spd); P.w.set(0,0,0); P.fuel=1; };
    const chk=(tag)=>{ const n=Math.hypot(P.quat.x,P.quat.y,P.quat.z,P.quat.w); const vals=[P.heading(),P.pitchDeg(),P.rollDeg(),n]; if(vals.some(v=>!isFinite(v))) out.push(tag+' NaN '+vals); return n; };
    // 1. loop: hold full back stick until the nose comes back through level, upright
    reset(260); let t=0, maxP=-99, inverted=false, passedV=false, worstN=0, done=false, hdgs=[];
    while(t<40){ f.frame(1/60, I(1), true); t+=1/60; const n=chk('loop'); worstN=Math.max(worstN, Math.abs(n-1));
      const p=P.pitchDeg(); maxP=Math.max(maxP,p); if(p>80) passedV=true; if(P.up.y<-0.5) inverted=true;
      if(passedV && inverted && P.up.y>0.7 && Math.abs(p)<10){ done=true; break; } if(t%2<1/60) hdgs.push(P.heading().toFixed(0)); }
    out.push('loop: done='+done+' t='+t.toFixed(1)+'s maxPitch='+maxP.toFixed(1)+' inverted='+inverted+' |q|-1 max='+worstN.toExponential(1)+' alt='+P.pos.y.toFixed(0)+' crashed='+P.crashed+' hdgs='+hdgs.join(','));
    // 2. vertical climb: pull to 90 deg, then roll 360 at the vertical, then push over
    reset(300); t=0; let st=0, rollAcc=0, lastR=null, ok=true;
    while(t<30){ let inp=I(0);
      const p=P.pitchDeg();
      if(st===0){ inp=I(1); if(p>86){ st=1; } }
      else if(st===1){ inp=I(0,1); const hv=P.headingVec(); const r=Math.atan2(P.right.x, P.right.z); if(lastR!==null){ let d=r-lastR; if(d>Math.PI)d-=2*Math.PI; if(d<-Math.PI)d+=2*Math.PI; rollAcc+=d; } lastR=r; if(Math.abs(rollAcc)>2*Math.PI) st=2; }
      else if(st===2){ inp=I(-0.6); if(p<5){ st=3; break; } }
      f.frame(1/60, inp, true); t+=1/60; chk('vertical'); if(P.crashed){ ok=false; break; } }
    out.push('vertical: stage='+st+' rolled='+(rollAcc*180/Math.PI).toFixed(0)+'deg t='+t.toFixed(1)+' pitch='+P.pitchDeg().toFixed(1)+' ok='+ok+' crashed='+P.crashed);
    // 3. hold exactly vertical with no input: heading/roll readouts stay finite and the HUD draws
    reset(300); P.setAttitude(90, 89.999, 0); P.vel.set(0,300,0); for(let i=0;i<30;i++) { f.frame(1/60, I(0), true); chk('hold'); }
    try { f.hud.draw(f, 1/60); out.push('hud at vertical ok, hdg='+P.heading().toFixed(1)+' roll='+P.rollDeg().toFixed(1)); } catch(e){ out.push('HUD ERR '+e.message); }
    // 4. split-S: roll inverted and pull through
    reset(220); t=0; st=0;
    while(t<30){ let inp=I(0); if(st===0){ inp=I(0,1); if(Math.abs(P.rollDeg())>175) st=1; } else { inp=I(1); if(st===1 && P.pitchDeg()<-60) st=2; if(st===2 && P.up.y>0.8 && Math.abs(P.pitchDeg())<10) break; }
      f.frame(1/60, inp, true); t+=1/60; chk('splits'); if(P.crashed) break; }
    out.push('split-S: stage='+st+' hdg='+P.heading().toFixed(0)+' (from 000, expect ~180) alt lost='+(3000-P.pos.y).toFixed(0)+'m crashed='+P.crashed);
    f.stop(null); return out.join('\\n'); })()`));
};

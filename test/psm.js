module.exports = async ({ js, sleep, shot }) => {
  for (let i = 0; i < 240; i++) { if (await js('!!(WOS.app && WOS.app.flight && WOS.GLTF && Object.keys(WOS.GLTF).length >= 30)')) break; await sleep(1000); }
  await sleep(2000);
  const start = (ac, kt, alt) => `const W=WOS, f=W.app.flight, N=W.NATIONS.US, ac=W.AC.${ac}; W.app.ui.hide();
      Object.assign(W.app.settings, {quality:'low', godRays:'off', flightModel:'arcade'});
      const m=W.makeMission('cap',ac,1); m.start='air'; m.startOpts={x:0,z:0,alt:${alt},hdg:0};
      f.start({ac, insignia:N.insignia, mission:m, nation:N, branch:N.branches.airforce, env:{tod:'morning',weather:'clear'}, onEnd:()=>{}}); f.running=false; f.world.setTime(11);
      const P=f.plane; P.setAttitude(0,0,0); P.w.set(0,0,0); P.vel.copy(P.fwd).multiplyScalar(${kt}*0.5144); P.gear=false; P.flaps=0; P.throttle=0.8; P.fm='arcade';
      const I=(p,r,y)=>({pitch:p,roll:r,yaw:y,fire:false,throttle:null,throttleDelta:0});
      const run=(n,inp)=>{ for(let i=0;i<n;i++) f.frame(1/60,inp,true); };
      const kt=()=>(P.V/0.5144).toFixed(0);`;
  // speed brake: F-15 at 450 kt, 6 s level with and without
  console.log('SB', await js(`(()=>{ try { ${start('F15E', 450, 3000)}
      run(30,I(0,0,0)); const v0=P.V; run(360,I(0,0,0)); const vNo=P.V;
      P.setAttitude(0,0,0); P.w.set(0,0,0); P.vel.copy(P.fwd).multiplyScalar(450*0.5144); P.sbTarget=1; run(360,I(0,0,0)); const vSb=P.V;
      P.setAttitude(0,0,0); P.w.set(0,0,0); P.vel.copy(P.fwd).multiplyScalar(450*0.5144); P.sbTarget=0; P.speedBrake=0; P.throttle=0; run(360,I(0,0,0)); const vIdle=P.V;
      P.setAttitude(0,0,0); P.w.set(0,0,0); P.vel.copy(P.fwd).multiplyScalar(450*0.5144); P.sbTarget=1; P.throttle=0; run(360,I(0,0,0)); const vIdleSb=P.V; P.throttle=0.8;
      return '80% power: no brake 450->'+(vNo/0.5144).toFixed(0)+', brake 450->'+(vSb/0.5144).toFixed(0)+'; idle: no brake 450->'+(vIdle/0.5144).toFixed(0)+', brake 450->'+(vIdleSb/0.5144).toFixed(0)+' kt in 6 s, sb='+P.speedBrake.toFixed(2)+' parts '+((P.model.userData.sbParts||[]).length); } catch(e) { return 'ERR '+e.message+e.stack; } })()`));
  await js(`(()=>{ const f=WOS.app.flight; f.camMode=0; f.snapCamera(); f.frame(1/60,{pitch:0,roll:0,yaw:0,fire:false,throttle:null,throttleDelta:0}); return 1; })()`);
  await sleep(800); await shot('m_sb_f15');
  await js(`WOS.app.flight.stop(null); 1`);
  // cobra: Su-57, 300 kt, PSM on, pull 1.4 s then let go
  console.log('COBRA', await js(`(()=>{ try { ${start('SU57', 300, 3000)}
      P.psm=true; P.throttle=0.8; run(20,I(0,0,0)); const out=[]; let amax=0, pmax=-99; const v0=kt(); const h0=P.pos.y;
      for (let i=0;i<84;i++) { f.frame(1/60,I(1,0,0),true); amax=Math.max(amax,P.alpha); pmax=Math.max(pmax,P.pitchDeg()); }
      out.push('after pull alpha '+(P.alpha*57.3).toFixed(0)+' pitch '+P.pitchDeg().toFixed(0)+' kt '+kt());
      for (let i=0;i<180;i++) { f.frame(1/60,I(0,0,0),true); amax=Math.max(amax,P.alpha); pmax=Math.max(pmax,P.pitchDeg()); }
      out.push('3s after release alpha '+(P.alpha*57.3).toFixed(0)+' pitch '+P.pitchDeg().toFixed(0)+' kt '+kt());
      return 'start '+v0+' kt; max AoA '+(amax*57.3).toFixed(0)+' max pitch '+pmax.toFixed(0)+'; '+out.join('; ')+'; height change '+(P.pos.y-h0).toFixed(0)+' m'; } catch(e) { return 'ERR '+e.message; } })()`));
  // same pull without PSM for comparison
  console.log('NOPSM', await js(`(()=>{ try { const f=WOS.app.flight, P=f.plane; P.setAttitude(0,0,0); P.w.set(0,0,0); P.vel.copy(P.fwd).multiplyScalar(300*0.5144); P.psm=false;
      let amax=0; for (let i=0;i<84;i++) { f.frame(1/60,{pitch:1,roll:0,yaw:0,fire:false,throttle:null,throttleDelta:0},true); amax=Math.max(amax,P.alpha); } return 'no PSM max AoA '+(amax*57.3).toFixed(0); } catch(e) { return 'ERR '+e.message; } })()`));
  // picture mid-cobra
  await js(`(()=>{ const f=WOS.app.flight, P=f.plane; P.setAttitude(0,0,0); P.w.set(0,0,0); P.vel.copy(P.fwd).multiplyScalar(300*0.5144); P.psm=true; P.throttle=0.95;
      for (let i=0;i<70;i++) f.frame(1/60,{pitch:1,roll:0,yaw:0,fire:false,throttle:null,throttleDelta:0},true); f.camMode=0; f.snapCamera(); f.frame(1/60,{pitch:1,roll:0,yaw:0,fire:false,throttle:null,throttleDelta:0}); return 1; })()`);
  await sleep(800); await shot('m_cobra');
  // flat spin: slow, PSM, full rudder + full aft + full power
  console.log('SPIN', await js(`(()=>{ try { const f=WOS.app.flight, P=f.plane; P.setAttitude(0,0,0); P.w.set(0,0,0); P.pos.y=4000; P.vel.copy(P.fwd).multiplyScalar(180*0.5144); P.psm=true; P.throttle=1;
      const inp={pitch:0,roll:0,yaw:1,fire:false,throttle:null,throttleDelta:0}; let turned=0, last=P.heading();
      for (let i=0;i<60;i++) f.frame(1/60,{pitch:1,roll:0,yaw:1,fire:false,throttle:null,throttleDelta:0},true); last=P.heading();
      for (let i=0;i<600;i++) { f.frame(1/60,inp,true); const h=P.heading(); let d=h-last; if(d>180)d-=360; if(d<-180)d+=360; turned+=d; last=h; }
      return 'after 10 s: turned '+turned.toFixed(0)+' deg, pitch '+P.pitchDeg().toFixed(0)+' AoA '+(P.alpha*57.3).toFixed(0)+' sink '+(-P.vel.y).toFixed(0)+' m/s, kt '+(P.V/0.5144).toFixed(0)+' crashed '+P.crashed; } catch(e) { return 'ERR '+e.message; } })()`));
  await js(`(()=>{ const f=WOS.app.flight; f.camMode=0; f.snapCamera(); f.frame(1/60,{pitch:0,roll:0,yaw:1,fire:false,throttle:null,throttleDelta:0}); return 1; })()`);
  await sleep(800); await shot('m_spin');
  console.log('RECOVER', await js(`(()=>{ try { const f=WOS.app.flight, P=f.plane; P.psm=false; P.throttle=0.9; const inp={pitch:0,roll:0,yaw:0,fire:false,throttle:null,throttleDelta:0};
      for (let i=0;i<480;i++) f.frame(1/60,inp,true); return 'PSM off, hands off 8 s: AoA '+(P.alpha*57.3).toFixed(0)+' kt '+(P.V/0.5144).toFixed(0)+' stalled '+P.stalled+' crashed '+P.crashed; } catch(e) { return 'ERR '+e.message; } })()`));
  console.log('done');
};

module.exports = async ({ js, sleep, shot }) => {
  for (let i = 0; i < 240; i++) { if (await js('!!(WOS.app && WOS.app.flight && WOS.GLTF && Object.keys(WOS.GLTF).length >= 30)')) break; await sleep(1000); }
  await sleep(2000);
  const start = (ac, o) => `const W=WOS, f=W.app.flight, N=W.NATIONS.US, ac=W.AC.${ac}; W.app.ui.hide();
      Object.assign(W.app.settings, {quality:'${o.q || 'low'}', godRays:'off', flightModel:'arcade', coldStart: ${!!o.cold}});
      const m=W.makeMission('${o.kind || 'cap'}',ac,1); m.start='${o.start || 'air'}'; m.startOpts={x:${o.x || 0},z:${o.z || 0},alt:${o.alt || 3000},hdg:${o.hdg || 0}};
      f.start({ac, insignia:N.insignia, mission:m, nation:N, branch:N.branches.airforce, env:{tod:'${o.tod || 'noon'}',weather:'${o.wx || 'clear'}'}, onEnd:()=>{}}); f.running=false; f.world.setTime(${o.hour || 12});
      const P=f.plane; const I=(p,r,y)=>({pitch:p||0,roll:r||0,yaw:y||0,fire:false,throttle:null,throttleDelta:0});
      const run=(n,inp)=>{ for(let i=0;i<n;i++) f.frame(1/60,inp||I(),true); };`;
  const T = async (name, code) => { const r = await js(`(()=>{ try { ${code} } catch(e) { return 'ERR '+e.message+' '+(e.stack||'').split('\\n')[1]; } })()`); console.log(name, r); return r; };
  // 1 spool
  await T('SPOOL', `${start('F16', {})} P.setAttitude(0,0,0); P.vel.copy(P.fwd).multiplyScalar(200); P.throttle=0; run(240); const s0=P.spool; P.throttle=0.85; let t90=null; for(let i=0;i<600;i++){ f.frame(1/60,I(),true); if(t90===null && P.spool>0.85*0.9) t90=i/60; } P.throttle=1; let tab=null; for(let i=0;i<120;i++){ f.frame(1/60,I(),true); if(tab===null && P.spool>0.98) tab=i/60; } return 'idle '+s0.toFixed(2)+', idle->90% of mil in '+t90+' s, mil->AB '+tab+' s'; `);
  // 2 turbulence clear vs storm, and wind shear
  await T('TURB', `const f=WOS.app.flight, R=WOS.Realism; const P=f.plane; let a=0; for(let i=0;i<300;i++){ const e=R.env(f,1/60); a+=e.gust.length(); } f.world.setWeather('storm'); let b=0; for(let i=0;i<300;i++){ const e=R.env(f,1/60); b+=e.gust.length(); } f.world.setWeather('clear'); return 'mean gust clear '+(a/300).toFixed(2)+' m/s, storm '+(b/300).toFixed(2)+' m/s'; `);
  // 3 icing
  await T('ICE', `const f=WOS.app.flight, P=f.plane; P.pos.y=3500; P.ice=0; P.antiIce=false; const v0=P.V; for(let i=0;i<1800;i++){ f.cdPlane=0.7; WOS.Realism.icing(f,1/60); } const ice=P.ice; P.antiIce=true; for(let i=0;i<600;i++){ f.cdPlane=0.7; WOS.Realism.icing(f,1/60); } return 'temp '+WOS.tempAt(f,3500).toFixed(0)+'C, 30 s in cloud: ice '+ice.toFixed(2)+', 10 s anti-ice: '+P.ice.toFixed(2);`);
  // 4 missile vs a crossing target, and DLZ
  await T('MSL', `const f=WOS.app.flight, P=f.plane; P.pos.set(0,6000,20000); P.setAttitude(0,0,0); P.vel.copy(P.fwd).multiplyScalar(250); f.weapons.clear && f.weapons.clear();
      const tgt={ alive:true, pos:new THREE.Vector3(0,6000,20000-4000), vel:new THREE.Vector3(240,0,0), radius:6 }; tgt.fwd=new THREE.Vector3(1,0,0);
      const res=[];
      for (const [kind, d, vx] of [['ir',3500,240],['ir',3500,0],['rad',30000,-250],['rad',30000,250]]) {
        tgt.alive=true; tgt.pos.set(0,6000,20000-d); tgt.vel.set(vx,0,vx<0?250:0); if(kind==='rad') tgt.vel.set(0,0,vx);
        let hit=false; const m=WOS.EW.launch(f,P,tgt,kind,{}); let vmax=0;
        for(let i=0;i<60*50 && m.life>0 && !hit;i++){ tgt.pos.addScaledVector(tgt.vel,1/60); f.weapons.update(1/60,[tgt],(t)=>{hit=true;}); vmax=Math.max(vmax,m.speed); }
        const z=WOS.missileZone(kind, 250, 6000, kind==='rad' ? -vx : 0, 250);
        res.push(kind+' '+d+'m tv='+vx+': '+(hit?'HIT':'miss('+(m.lost||'')+')')+' vmax '+vmax.toFixed(0)+' | zone max '+(z.rmax/1000).toFixed(1)+'km ne '+(z.rne/1000).toFixed(1)+'km');
        f.weapons.clear();
      }
      return res.join(' ; ');`);
  // 5 ILS + approach control, rain
  await T('ILS', `${start('F16', { wx: 'rain', x: 300, z: 10000, alt: 700, hdg: 0 })} P.setAttitude(0,-1,0); P.gear=true; P.flaps=1; P.vel.copy(P.fwd).multiplyScalar(80); P.throttle=0.6; run(60); f.frame(1/60,I()); const il=WOS.Realism.ils; return il ? ('rwy '+il.rwy+' loc '+il.loc.toFixed(2)+' gs '+il.gs.toFixed(2)+' dme '+(il.along/1852).toFixed(1)) : 'none';`);
  await sleep(500); await shot('r_ils');
  await T('APP', `const f=WOS.app.flight; for(let i=0;i<20;i++) f.frame(1/30,{pitch:0,roll:0,yaw:0,fire:false,throttle:null,throttleDelta:0}); return f.hud.msgs.map(m=>m.text).filter(t=>/APPROACH/i.test(t)).join(' // ');`);
  await js(`WOS.app.flight.stop(null); 1`);
  // 6 cold start on the runway
  await T('COLD', `${start('F16', { start: 'runway', cold: true })} const R=WOS.Realism; const st=f.startup; if(!st) return 'no startup'; const out=['engRun '+P.engRun];
      R.startupNext(f); R.startupNext(f); run(600); out.push('apu '+st.apu.toFixed(2)+' step '+st.step); R.startupNext(f); run(60*32); out.push('eng run '+P.engRun+' step '+st.step); R.startupNext(f); out.push('done '+st.done); P.throttle=1; run(300); out.push('spool '+P.spool.toFixed(2)+' speed '+P.V.toFixed(1)); return out.join(', ');`);
  await js(`WOS.app.flight.stop(null); 1`);
  // 7 AI dogfight on physics
  await T('AI', `${start('F16', { alt: 4000 })} P.setAttitude(0,0,0); P.vel.copy(P.fwd).multiplyScalar(220); P.throttle=0.8;
      const b=f.ctx.ai('SU35S',{pos:new THREE.Vector3(800,4200,-6000),hdg:180,speed:230,hostile:true,label:'BANDIT'}); WOS.banditBrain(f.ctx,b,{delay:999,mrm:0,srm:0});
      const modes={}; let minV=1e9, maxG=0;
      for(let i=0;i<60*40;i++){ f.frame(1/60,I(0.4,0.3,0),true); if(b.bfmMode) modes[b.bfmMode]=(modes[b.bfmMode]||0)+1; minV=Math.min(minV,b.speed); maxG=Math.max(maxG,b.gLoad||0); }
      return 'phys '+!!b.phys+' alive '+b.alive+' modes '+JSON.stringify(modes)+' minV '+minV.toFixed(0)+' maxG '+maxG.toFixed(1)+' alt '+b.pos.y.toFixed(0)+' dist '+b.pos.distanceTo(P.pos).toFixed(0);`);
  await js(`(()=>{ const f=WOS.app.flight, a=f.ais.find(x=>x.phys); if(a){ f.camMode=0; } f.frame(1/60,{pitch:0,roll:0,yaw:0,fire:false,throttle:null,throttleDelta:0}); return 1; })()`);
  await sleep(500); await shot('r_ai');
  await js(`WOS.app.flight.stop(null); 1`);
  // 8 contrails at 10 km + DLZ HUD + surfaces
  await T('TRAIL', `${start('F15E', { alt: 10500, q: 'medium' })} P.setAttitude(0,0,0); P.vel.copy(P.fwd).multiplyScalar(240); P.throttle=0.9; P.spool=0.9;
      const tg={alive:true,pos:P.pos.clone().add(new THREE.Vector3(500,0,-22000)),vel:new THREE.Vector3(0,0,200),radius:6,hostile:true}; f.weaponSel='aam'; f.aamKind='mrm'; f.lockTarget=tg; f.ammo.mrm=4;
      const g0=f.world.gpuParts? f.world.gpuParts.sets[0].head:0; run(240, I(0.3,0,0)); const g1=f.world.gpuParts.sets[0].head; f.camMode=0; f.snapCamera(); f.frame(1/60,I(0.3,0,0)); const z=WOS.Realism.dlz; return 'particles emitted '+(g1-g0)+' temp '+WOS.tempAt(f,10500).toFixed(0)+'C dlz '+(z?((z.rmax/1000).toFixed(1)+'/'+(z.rne/1000).toFixed(1)+' d '+(z.d/1000).toFixed(1)):'none');`);
  await sleep(500); await shot('r_trail');
  await js(`WOS.app.flight.stop(null); 1`);
  // 9 night: NVG and TGP with CCRP on a ground target
  await T('NIGHT', `${start('F15E', { alt: 2500, tod: 'night', hour: 23, q: 'medium' })} P.setAttitude(0,-5,0); P.vel.copy(P.fwd).multiplyScalar(200); P.throttle=0.7;
      const gx=P.pos.clone().add(new THREE.Vector3(150,0,-7000)); gx.y=f.world.groundHeight(gx.x,gx.z);
      const tg={alive:true,ground:true,pos:gx,hostile:true,radius:10}; f.targets.push(tg); f.weaponSel='bomb'; f.ammo.bombs=4; f.lockTarget=tg;
      f.nvg=true; f.tgp=true; run(30); const c=WOS.Realism.ccrp(f); f.fireSelected(); const armed=f.ccrpArmed; let rel=null; const b0=f.weapons.bombs.length;
      for(let i=0;i<60*40 && rel===null;i++){ f.frame(1/60,I(),true); if(f.weapons.bombs.length>b0) rel=i/60; }
      f.frame(1/60,I()); return 'ccrp along '+(c?c.along.toFixed(0):'-')+' armed '+armed+' auto-release after '+rel+' s';`);
  await sleep(600); await shot('r_nvg');
  await js(`WOS.app.flight.nvg=false; WOS.app.flight.frame(1/60,{pitch:0,roll:0,yaw:0,fire:false,throttle:null,throttleDelta:0}); 1`);
  await sleep(600); await shot('r_tgp');
  console.log('done');
};

// 4.3: gear retraction frames, control surfaces in flight, ejection end to end
const fs = require('fs');
module.exports = async ({ js, sleep, shot }) => {
  const r = async (n, c) => { const v = await js(`(async()=>{ try { ${c} } catch(e) { return 'ERR '+e.message+' '+(e.stack||'').split('\\n').slice(1,3).join(' | '); } })()`); console.log('T', n, v); return v; };
  // gear: offline renders from the side and below at points through the cycle
  let glist = (process.env.GEAR || 'F16,F14D,C17,B52,SU30MKI,T6A').split(',');
  if (glist[0] === 'ALL') glist = JSON.parse(await js(`JSON.stringify(Object.values(WOS.GLTF_CFG).map(c=>c.ids.find(id=>WOS.AC[id])).filter(Boolean))`));
  for (const id of glist) {
    await r('gear0 ' + id, `const W=WOS,T=THREE; const ac=W.AC['${id}'];
      if(!window._gr){ const c=document.createElement('canvas'); c.width=560; c.height=360; window._gr=new T.WebGLRenderer({canvas:c,antialias:true,preserveDrawingBuffer:true}); window._gr.outputColorSpace=T.SRGBColorSpace; }
      const sc=new T.Scene(); sc.background=new T.Color(0xb8c6d2); sc.add(new T.HemisphereLight(0xffffff,0x667755,1.5)); const dl=new T.DirectionalLight(0xffffff,2.4); dl.position.set(4,10,5); sc.add(dl);
      const g=W.buildAircraft(ac, W.NATIONS.US.insignia); sc.add(g); window._gs={sc,g,frames:[]}; g.userData.gear.snap(true); g.userData.gear.visible=false; window._gt0=performance.now(); return 'legs '+(g.userData.gear.legs||'?');`);
    for (let i = 0; i < (process.env.NF ? +process.env.NF : 5); i++) {
      await r('gearf', `const T=THREE, {sc,g,frames}=window._gs; const tEnd=performance.now()+(${i}===0?20:${process.env.NF?2000:1300}); while(performance.now()<tEnd){ const t1=performance.now()+16; while(performance.now()<t1){} g.userData.gear.visible=false; } const L=g.userData.length||15; const cam=new T.PerspectiveCamera(28,560/360,0.1,2000);
        cam.position.set(L*0.75,-L*0.28,L*0.45); cam.lookAt(0,-L*0.06,0); window._gr.render(sc,cam); frames.push(window._gr.domElement.toDataURL('image/jpeg',0.85)); return 'k '+g.userData.gear.k.toFixed(2)+' t '+((performance.now()-window._gt0)/1000).toFixed(1);`);
    }
    const fr = await js(`window._gs.frames.join('|')`);
    fr.split('|').forEach((u, i) => fs.writeFileSync(__dirname + '/shots/gear_' + id + '_' + i + '.jpg', Buffer.from(u.split('base64,')[1], 'base64')));
  }
  if (process.env.NOEJ) return;
  // ejection in flight
  await r('start', `const W=WOS, f=W.app.flight, N=W.NATIONS.US, a=W.AC.${process.env.AC || 'F16'}; W.app.ui.hide();
    const m=W.makeMission('cap',a,3); m.start='air'; m.startOpts={x:0,z:-9000,alt:2500,hdg:0,throttle:0.7};
    f.start({ac:a, insignia:N.insignia, mission:m, nation:N, branch:N.branches.airforce, env:{tod:'noon',weather:'clear'}, onEnd:()=>{}}); f.running=false;
    const P=f.plane; return 'alt '+P.pos.y.toFixed(0)+' spd '+P.vel.length().toFixed(0)+' surf '+(P.model.userData.surfaces||[]).length;`);
  const inp = `{pitch:0.6,roll:0.3,yaw:0.2,throttle:null,throttleDelta:0}`;
  await r('fly', `const f=WOS.app.flight; for(let i=0;i<20;i++) f.frame(1/30,${inp}); const S=f.plane.model.userData.surfaces||[]; return S.map(s=>s.t+(s.side>0?'R':s.side<0?'L':'')+':'+(s.cur||0).toFixed(2)).join(' ');`);
  await r('cam', `const f=WOS.app.flight; f.camMode=0; f.frame(1/30,${inp}); return 'ok';`); await sleep(700); await shot('v43_surfaces');
  await r('eject', `const W=WOS, f=WOS.app.flight; W.Eject.go(f); f.frame(1/30,{pitch:0,roll:0,yaw:0,throttle:null,throttleDelta:0}); return 'phase '+f.eject.phase+' parts '+f.eject.parts.length;`);
  const steps = [[6, 'rocket'], [40, 'seat'], [80, 'chute'], [400, 'descent']];
  for (const [n, name] of steps) {
    await r('step ' + name, `const f=WOS.app.flight; for(let i=0;i<${n};i++) f.frame(1/30,{pitch:0,roll:0,yaw:0,throttle:null,throttleDelta:0}, i<${n}-1); const e=f.eject; return e? e.phase+' t '+e.t.toFixed(1)+' agl '+(e.pos.y-Math.max(0,f.world.groundHeight(e.pos.x,e.pos.z))).toFixed(0)+' vy '+e.vel.y.toFixed(1)+' ended '+f.ended : 'no eject';`);
    await sleep(600); await shot('v43_ej_' + name);
  }
  // fast-forward to the ground
  await r('down', `const f=WOS.app.flight; let k=0; while(f.eject && f.eject.phase!=='down' && k<20000){ f.frame(1/30,{pitch:0,roll:0,yaw:0,throttle:null,throttleDelta:0}, true); k++; } f.frame(1/30,{pitch:0,roll:0,yaw:0,throttle:null,throttleDelta:0}); const e=f.eject; return e.phase+' after '+k+' t '+e.t.toFixed(0)+' fatal '+e.fatal+' hurt '+e.hurt+' ended '+f.ended;`);
  await sleep(600); await shot('v43_ej_down');
  await r('end', `const f=WOS.app.flight; for(let i=0;i<200;i++) f.frame(1/30,{pitch:0,roll:0,yaw:0,throttle:null,throttleDelta:0}, true); const r=f.result; return r? JSON.stringify({ej:r.ejected, fatal:r.pilotFatal, hurt:r.pilotHurt, passed:r.passed, why:r.reason||r.why}) : 'no result, ended '+f.ended;`);
};

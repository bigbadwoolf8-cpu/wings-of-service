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
  await T('INIT', `${start('F16', {})} return 1;`);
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
  console.log('done');
};

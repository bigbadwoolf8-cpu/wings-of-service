module.exports = async ({ js, sleep }) => {
  for (let i = 0; i < 240; i++) { if (await js('!!(WOS.app && WOS.app.flight && WOS.GLTF && Object.keys(WOS.GLTF).length >= 30)')) break; await sleep(1000); }
  await sleep(1000);
  console.log('D', await js(`(()=>{ try { const W=WOS, f=W.app.flight, N=W.NATIONS.US, ac=W.AC.F16; W.app.ui.hide();
    const m0=W.makeMission('cap',ac,1); m0.start='air'; m0.startOpts={x:0,z:0,alt:6000,hdg:0};
    f.start({ac, insignia:N.insignia, mission:m0, nation:N, branch:N.branches.airforce, env:{tod:'noon',weather:'clear'}, onEnd:()=>{}}); f.running=false;
    const P=f.plane; P.pos.set(0,6000,20000); P.setAttitude(0,0,0); P.vel.copy(P.fwd).multiplyScalar(250);
    const tgt={ alive:true, pos:new THREE.Vector3(0,6000,16500), vel:new THREE.Vector3(0,0,0), radius:6 };
    const m=WOS.EW.launch(f,P,tgt,'ir',{}); const out=[]; let _t=m.target; Object.defineProperty(m,'target',{get(){return _t;}, set(v){ if(!v && _t) out.push('NULLED age '+m.age.toFixed(2)+' '+new Error().stack.split(String.fromCharCode(10)).slice(2,4).join(' ')); _t=v; }}); let dmin=1e9;
    for(let i=0;i<60*8;i++){ f.weapons.update(1/60,[tgt],(t)=>{out.push('HIT at '+i);}); const d=m.pos.distanceTo(tgt.pos); dmin=Math.min(dmin,d); if(i%30===0) out.push(i+': d '+d.toFixed(0)+' v '+m.speed.toFixed(0)+' tgt '+(m.target?'y':'n')+' life '+m.life.toFixed(1)+' pos '+m.pos.toArray().map(x=>x.toFixed(0))); if(m.life<=0) break; }
    return 'dmin '+dmin.toFixed(1)+' | '+out.join(' | '); } catch(e) { return 'ERR '+e.message+e.stack; } })()`));
};

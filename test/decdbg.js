module.exports = async ({ js, sleep }) => {
  for (let i = 0; i < 240; i++) { if (await js('!!(WOS.TreeLib && WOS.TreeLib.ready)')) break; await sleep(1000); }
  console.log('D', await js(`(()=>{ const W=WOS,T=THREE; const g=W.buildAircraft(W.AC.F14D,'aur'); W.applySweep(g,68); g.updateMatrixWorld(true); const out=[];
    g.traverse(o=>{ if(o.userData.decal){ const p=o.getWorldPosition(new T.Vector3()); out.push('decal '+p.toArray().map(v=>v.toFixed(2))+' parent '+o.parent.name); } });
    g.userData.wings.forEach(w=>{ const b=new T.Box3().setFromObject(w); out.push('wing '+w.userData.side+' '+[b.min.x,b.max.x,b.min.y,b.max.y,b.min.z,b.max.z].map(v=>v.toFixed(1))); });
    out.push('meta.decal '+JSON.stringify(W.GLTF.F14.meta.decal)); return out.join(' | '); })()`));
};

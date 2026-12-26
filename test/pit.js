module.exports = async ({ js, sleep }) => {
  await sleep(3000);
  for (let i = 0; i < 60; i++) { const n = await js('Object.keys(WOS.GLTF||{}).length'); if (n >= 20) break; await sleep(1000); }
  console.log(await js(`(()=>{ const W=WOS,T=THREE,out=[]; Object.keys(W.GLTF_CFG).forEach(k=>{ const ac=W.AC[W.GLTF_CFG[k].ids[0]]; const g=W.buildAircraft(ac,null); g.updateMatrixWorld(true);
   const hits=[]; g.traverse(o=>{ if(!o.isMesh) return; const n=(o.name+' '+(o.material&&o.material.name||'')).toLowerCase(); if(/prop|blade|spinner|hub|helic|rotor/.test(n)){ const b=new T.Box3().setFromObject(o); hits.push(n.slice(0,30)+' ['+b.min.toArray().map(v=>v.toFixed(1))+']..['+b.max.toArray().map(v=>v.toFixed(1))+']'); }});
   out.push(k+': '+hits.slice(0,8).join(' | ')); }); return out.join('\\n'); })()`));
};

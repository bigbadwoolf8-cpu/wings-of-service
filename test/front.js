module.exports = async ({ js, sleep }) => {
  await sleep(3000);
  for (let i = 0; i < 60; i++) { const n = await js('Object.keys(WOS.GLTF||{}).length'); if (n >= 20) break; await sleep(1000); }
  console.log(await js(`(()=>{ const W=WOS,T=THREE,out=[]; ['T6','PC7','PREFECT'].forEach(k=>{ const ac=W.AC[W.GLTF_CFG[k].ids[0]]; const g=W.buildAircraft(ac,null); g.updateMatrixWorld(true);
   const L=[]; let n=0; g.traverse(o=>{ if(!o.isMesh) return; n++; const b=new T.Box3().setFromObject(o); L.push([b.min.z,o.name+' '+o.material.name+' ['+b.min.toArray().map(v=>v.toFixed(2))+']..['+b.max.toArray().map(v=>v.toFixed(2))+'] v'+o.geometry.attributes.position.count]); });
   L.sort((a,b)=>a[0]-b[0]); out.push(k+' meshes '+n+'\\n  '+L.slice(0,6).map(x=>x[1]).join('\\n  ')); }); return out.join('\\n'); })()`));
};

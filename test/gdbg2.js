module.exports = async ({ js, sleep }) => {
  for (let i = 0; i < 240; i++) { if (await js('!!(WOS.GLTF && Object.keys(WOS.GLTF).length >= 30)')) break; await sleep(1000); }
  for (const k of ['JAGUAR','TEJAS']) {
    console.log('M', k, await js(`(()=>{ const t=WOS.GLTF['${k}']; const T=THREE; const out=[]; t.root.updateMatrixWorld(true); t.root.traverse(o=>{ if(!o.isMesh) return; const b=new T.Box3().setFromObject(o); if(b.min.y<-1.2) out.push((o.name||'?')+(o.material&&o.material.transparent?'[T]':'')+(o.visible?'':'[H]')+':'+[b.min.x,b.max.x,b.min.y,b.max.y,b.min.z,b.max.z].map(v=>v.toFixed(2)).join(',')); }); return out.join(' | '); })()`));
  }
};

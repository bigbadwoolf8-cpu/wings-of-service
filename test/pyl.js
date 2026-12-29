module.exports = async ({ js, sleep }) => {
  for (let i = 0; i < 240; i++) { if (await js('!!(WOS.TreeLib && WOS.TreeLib.ready)')) break; await sleep(1000); }
  console.log('P', await js(`(()=>{ const T=THREE,out=[]; ['TORNADO','SU24'].forEach(K=>{ const r=WOS.GLTF[K].root; r.updateMatrixWorld(true); r.traverse(o=>{ if(o.name==='wing_pylon'){ const b=new T.Box3().setFromObject(o); let n=0; o.traverse(q=>{ if(q.isMesh) n+=q.geometry.attributes.position.count/3; }); out.push(K+' '+o.parent.userData.side+' '+[b.min.x,b.max.x,b.min.y,b.max.y,b.min.z,b.max.z].map(v=>v.toFixed(2)).join(',')+' t'+n); } }); }); return out.join(' | '); })()`));
};

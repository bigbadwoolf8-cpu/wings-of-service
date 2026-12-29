module.exports = async ({ js, sleep }) => {
  for (let i = 0; i < 240; i++) { if (await js('!!(WOS.TreeLib && WOS.TreeLib.ready)')) break; await sleep(1000); }
  console.log('N', await js(`(()=>{ const T=THREE; const out=[]; WOS.GLTF[process.env_K||'F14'].root.traverse(o=>{ if(o.isMesh){ const b=new T.Box3().setFromObject(o); out.push((o.name)+'@'+(o.parent&&o.parent.name)+':'+[b.min.x,b.max.x,b.min.y,b.max.y,b.min.z,b.max.z].map(q=>q.toFixed(1)).join(',')+' t'+((o.geometry.index?o.geometry.index.count:o.geometry.attributes.position.count)/3)); } }); return out.join(' || '); })()`.replace("process.env_K||'F14'", "'" + (process.env.K || 'F14') + "'")));
};

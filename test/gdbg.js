module.exports = async ({ js, sleep }) => {
  for (let i = 0; i < 240; i++) { if (await js('!!(WOS.GLTF && Object.keys(WOS.GLTF).length >= 30)')) break; await sleep(1000); }
  for (const k of ['JAGUAR','SU25','PREFECT','T45','TEJAS','TYPHOON','M2000','MIG29','TU160','SR71','T38']) {
    console.log('G', k, await js(`(()=>{ const t=WOS.GLTF['${k}']; const T=THREE; const out=[]; (t.meta.gear||[]).forEach(g=>{ const b=new T.Box3().setFromObject(g); out.push(g.name+':'+[b.min.x,b.max.x,b.min.y,b.max.y,b.min.z,b.max.z].map(v=>v.toFixed(2)).join(',')); }); const bb=new T.Box3().setFromObject(t.root); return 'bb '+[bb.min.y,bb.max.y].map(v=>v.toFixed(2))+' n='+out.length+' '+out.slice(0,8).join(' | '); })()`));
  }
};

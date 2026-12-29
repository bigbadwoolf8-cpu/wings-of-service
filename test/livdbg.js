module.exports = async ({ js, sleep }) => {
  for (let i = 0; i < 240; i++) { if (await js('!!(WOS.TreeLib && WOS.TreeLib.ready)')) break; await sleep(1000); }
  console.log('D', await js(`(()=>{ const W=WOS, out=[]; for (const id of '${process.env.IDS||'F16,F15E,TYPHOON,SU35S'}'.split(',')) { const g=W.buildAircraft(W.AC[id],'${process.env.NAT||'aur'}'); const lv=g.userData.livery; const U=lv.uniforms; const n=U.uLvDC.value.filter(v=>v.w>0).map(v=>v.toArray().map(q=>q.toFixed(1)).join('/')).join(' '); const k=W.gltfKey(id); out.push(id+' decals '+n+' ser '+U.uLvSC.value.filter(v=>v.w>0).length+' fins '+ JSON.stringify(W.GLTF[k].meta.liv.fins.map(f=>f.f?{H:+f.f.H.toFixed(2)}:null))+' wing '+JSON.stringify(W.GLTF[k].meta.liv.decals.map(d=>d.name))); } return out.join(' | '); })()`));
};

module.exports = async ({ js, sleep }) => {
  for (let i = 0; i < 240; i++) { if (await js('!!(WOS.TreeLib && WOS.TreeLib.ready)')) break; await sleep(1000); }
  console.log('N', await js(`(()=>{ const W=WOS,T=THREE; const g=W.buildAircraft(W.AC.TORNADO,'aur'); g.updateMatrixWorld(true); const bb=new T.Box3().setFromObject(g.children[0]); return JSON.stringify(W.GLTF.TORNADO.meta.noz)+' flames '+(g.userData.flames||[]).map(f=>f.position.toArray().map(v=>v.toFixed(2))).join(';')+' bb '+[bb.min.y,bb.max.y,bb.min.z,bb.max.z].map(v=>v.toFixed(2))+' child0 '+g.children[0].position.toArray().map(v=>v.toFixed(2)); })()`));
};

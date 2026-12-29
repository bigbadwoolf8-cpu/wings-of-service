const fs = require('fs');
module.exports = async ({ js, sleep }) => {
  for (let i = 0; i < 240; i++) { if (await js('!!(WOS.TreeLib && WOS.TreeLib.ready)')) break; await sleep(1000); }
  for (const K of (process.env.KS || 'TU22M3').split(',')) {
    const r = await js(`(()=>{ const T=THREE, W=WOS; const root=W.GLTF['${K}'].root; root.updateMatrixWorld(true); const inv=new T.Matrix4().copy(root.matrixWorld).invert(); const out={}; const v=new T.Vector3();
      root.traverse(o=>{ if(!o.isMesh||!o.geometry.attributes.position) return; if(o.material&&o.material.transparent) return; const nm=(o.name==='wing_split'?(o.userData.src||'?')+'*':o.name); const M=new T.Matrix4().multiplyMatrices(inv,o.matrixWorld); const P=o.geometry.attributes.position, ix=o.geometry.index; const n=ix?ix.count:P.count; const a=out[nm]||(out[nm]=[]);
        for(let t=0;t<n;t++){ v.fromBufferAttribute(P, ix?ix.getX(t):t).applyMatrix4(M); a.push(+v.x.toFixed(2),+v.y.toFixed(2),+v.z.toFixed(2)); } });
      return JSON.stringify(out); })()`);
    fs.writeFileSync('/tmp/wd_' + K + '.json', r); console.log('dumped', K, r.length);
  }
};

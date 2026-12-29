module.exports = async ({ js, sleep }) => {
  for (let i = 0; i < 240; i++) { if (await js('!!(WOS.TreeLib && WOS.TreeLib.ready)')) break; await sleep(1000); }
  console.log('D', await js(`(()=>{ const T=THREE, t=WOS.GLTF.F14; const root=t.root; root.updateMatrixWorld(true); const inv=new T.Matrix4().copy(root.matrixWorld).invert(); const v=new T.Vector3(); const out=[];
    root.traverse(o=>{ if(!o.isMesh) return; let inWing=0, n=0, ys=[]; const P=o.geometry.attributes.position, idx=o.geometry.index; const M=new T.Matrix4().multiplyMatrices(inv,o.matrixWorld); const cnt=idx?idx.count:P.count;
      for(let i=0;i<cnt;i+=3){ let cx=0,cy=0,cz=0; for(let j=0;j<3;j++){ v.fromBufferAttribute(P, idx?idx.getX(i+j):i+j).applyMatrix4(M); cx+=v.x/3; cy+=v.y/3; cz+=v.z/3; } if(cx>4 && cx<5.5 && cz>4 && cz<7){ n++; ys.push(cy); } }
      if(n) { ys.sort((a,b)=>a-b); out.push((o.name||'?')+'/'+(o.parent&&o.parent.name)+' n'+n+' y '+ys[0].toFixed(2)+'..'+ys[ys.length-1].toFixed(2)+' med '+ys[ys.length>>1].toFixed(2)); } });
    return out.join(' | '); })()`));
};

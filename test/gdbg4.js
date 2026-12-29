module.exports = async ({ js, sleep }) => {
  for (let i = 0; i < 240; i++) { if (await js('!!(WOS.GLTF && WOS.TreeLib && WOS.TreeLib.ready)')) break; await sleep(1000); }
  for (const k of JSON.parse(process.env.KS)) {
    console.log('W', k, await js(`(()=>{ const T=THREE; const t=WOS.GLTF['${k}']; const m=t.root.clone(true); m.updateMatrixWorld(true); const bb=new T.Box3().setFromObject(m); const v=new T.Vector3(); const cl=[];
      m.traverse(o=>{ if(!o.isMesh) return; const P=o.geometry.attributes.position; const used=new Uint8Array(P.count); const ix=o.geometry.index; if(ix) for(let i=0;i<ix.count;i++) used[ix.getX(i)]=1; else used.fill(1);
        for(let i=0;i<P.count;i++){ if(!used[i]) continue; v.fromBufferAttribute(P,i).applyMatrix4(o.matrixWorld); if(v.y>bb.min.y+0.3) continue; let c=cl.find(q=>Math.abs(q.cx-v.x)<0.7&&Math.abs(q.cz-v.z)<0.9); if(!c){c={cx:v.x,cz:v.z,b:new T.Box3()}; cl.push(c);} c.b.expandByPoint(v); } });
      return 'bbz '+bb.min.z.toFixed(1)+'..'+bb.max.z.toFixed(1)+' :: '+cl.map(c=>[c.b.min.x,c.b.max.x,c.b.min.z,c.b.max.z].map(q=>q.toFixed(2)).join(',')).join(' | '); })()`));
  }
};

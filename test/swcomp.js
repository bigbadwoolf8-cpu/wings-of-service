module.exports = async ({ js, sleep }) => {
  for (let i = 0; i < 240; i++) { if (await js('!!(WOS.TreeLib && WOS.TreeLib.ready)')) break; await sleep(1000); }
  console.log('C', await js(`(()=>{ const T=THREE; const out=[]; const t=WOS.GLTF.F14; const root=t.root; root.updateMatrixWorld(true); const inv=new T.Matrix4().copy(root.matrixWorld).invert(); const v=new T.Vector3();
    root.traverse(o=>{ if(!o.isMesh) return; const gm=o.geometry, P=gm.attributes.position, idx=gm.index?gm.index.array:null, tri=idx?idx.length/3:P.count/3; const M=new T.Matrix4().multiplyMatrices(inv,o.matrixWorld);
      const key=[]; const wp=[]; for(let k=0;k<P.count;k++){ v.fromBufferAttribute(P,k).applyMatrix4(M); wp.push(v.x,v.y,v.z); key.push(Math.round(v.x*500)+','+Math.round(v.y*500)+','+Math.round(v.z*500)); }
      const id=new Map(), par=[]; const find=x=>{ while(par[x]!==x){ par[x]=par[par[x]]; x=par[x]; } return x; }; const vn=key.map(k=>{ let n=id.get(k); if(n===undefined){ n=par.length; par.push(n); id.set(k,n);} return n; });
      for(let t=0;t<tri;t++){ const a=idx?idx[t*3]:t*3,b=idx?idx[t*3+1]:t*3+1,c=idx?idx[t*3+2]:t*3+2; const r=find(vn[a]); par[find(vn[b])]=r; par[find(vn[c])]=r; }
      const comps=new Map(); for(let t=0;t<tri;t++){ const a=idx?idx[t*3]:t*3; const r=find(vn[a]); let c=comps.get(r); if(!c){ c={n:0,inn:0,b:new T.Box3()}; comps.set(r,c);} c.n++; for(let j=0;j<3;j++){ const q=idx?idx[t*3+j]:t*3+j; c.b.expandByPoint(v.set(wp[q*3],wp[q*3+1],wp[q*3+2])); } let cx=0,cz=0,cy=0; for(let j=0;j<3;j++){ const q=idx?idx[t*3+j]:t*3+j; cx+=wp[q*3]/3; cy+=wp[q*3+1]/3; cz+=wp[q*3+2]/3; } if(!c.ys) c.ys=[]; if(cx>1.6&&cx<2.8&&cz>-1&&cz<6) c.ys.push(cy); if(cx>1.6&&cx<2.8&&cz>-1&&cz<6) c.inn++; }
      comps.forEach(c=>{ if(c.inn>5) out.push((o.name||'?')+'/'+(o.parent?o.parent.name:'')+' n'+c.n+' in'+c.inn+' y '+(c.ys&&c.ys.length? (c.ys.sort((a,b)=>a-b), c.ys[0].toFixed(2)+'..'+c.ys[c.ys.length-1].toFixed(2)):'')+' box '+[c.b.min.x,c.b.max.x,c.b.min.y,c.b.max.y,c.b.min.z,c.b.max.z].map(q=>q.toFixed(1)).join(',')); }); });
    return out.join(' || '); })()`));
};

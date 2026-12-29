const fs = require('fs');
// side (z-y) and front (x-y) views of the lower half, for reading gear boxes off the grid
module.exports = async ({ js, sleep }) => {
  for (let i = 0; i < 240; i++) { if (await js('!!(WOS.GLTF && WOS.TreeLib && WOS.TreeLib.ready)')) break; await sleep(1000); }
  const ks = JSON.parse(process.env.KS);
  const meta = {};
  for (const k of ks) for (const side of (process.env.SIDES || 'sf').split('')) {
    const url = await js(`(()=>{ try { const W=WOS,T=THREE; const t=W.GLTF['${k}'];
      if(!window._ar){ const c=document.createElement('canvas'); c.width=1000; c.height=520; window._ar=new T.WebGLRenderer({canvas:c,antialias:true,preserveDrawingBuffer:true}); }
      const r=window._ar; const sc=new T.Scene(); sc.background=new T.Color(0xc8d4e0);
      sc.add(new T.HemisphereLight(0xffffff,0x445533,1.6)); const dl=new T.DirectionalLight(0xffffff,2.0); dl.position.set(5,10,6); sc.add(dl);
      const m=t.root.clone(true); sc.add(m); const bb=new T.Box3().setFromObject(m);
      const S='${side}'==='s', TOP='${side}'==='t'; const a0=S?bb.min.z:bb.min.x, a1=S?bb.max.z:bb.max.x; let y0=bb.min.y-0.1, y1=y0+(a1-a0)*0.5; if (TOP) { y0=bb.min.z-0.5; y1=bb.max.z+0.5; }
      window._mm={a0,a1,y0,y1};
      const w=a1-a0, h=y1-y0, asp=1000/520; let hw=w/2, hh=h/2; if (hw/hh>asp) hh=hw/asp; else hw=hh*asp; window._mm.hw=hw; window._mm.hh=hh;
      const cam=new T.OrthographicCamera(-hw,hw,hh,-hh,0.1,200);
      if (TOP) { cam.position.set((a0+a1)/2,80,(y0+y1)/2); cam.up.set(0,0,-1); cam.lookAt((a0+a1)/2,0,(y0+y1)/2); } else if (S) cam.position.set(60,(y0+y1)/2,(a0+a1)/2); else cam.position.set((a0+a1)/2,(y0+y1)/2,'${side}'==='b'?60:-60);
      if (!TOP) { cam.up.set(0,1,0); cam.lookAt(S?0:(a0+a1)/2,(y0+y1)/2,S?(a0+a1)/2:0); }
      r.render(sc,cam); return r.domElement.toDataURL('image/jpeg',0.9); } catch(e) { return 'ERR '+e.message; } })()`);
    meta[k + side] = await js('window._mm');
    if (url && url.startsWith('data:')) fs.writeFileSync(__dirname + '/shots/a5_' + k + side + '.jpg', Buffer.from(url.split(',')[1], 'base64')); else console.log('FAIL', k, url);
  }
  fs.writeFileSync(__dirname + '/shots/a5.json', JSON.stringify(meta));
  console.log('done');
};

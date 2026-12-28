const fs = require('fs');
module.exports = async ({ js, sleep }) => {
  for (let i = 0; i < 240; i++) { if (await js('!!(WOS.GLTF && Object.keys(WOS.GLTF).length >= 30)')) break; await sleep(1000); }
  const views = JSON.parse(process.env.VIEWS || '[["TEJAS",-5,0,0,2.5],["JAGUAR",-6,0,0,2.5],["F15",-4,4,0,3],["T38",-7,7,-2,1]]');
  for (const [k, z0, z1, y0, y1] of views) {
    const url = await js(`(()=>{ try { const W=WOS,T=THREE; const t=W.GLTF['${k}'];
      if(!window._ar){ const c=document.createElement('canvas'); c.width=1000; c.height=520; window._ar=new T.WebGLRenderer({canvas:c,antialias:true,preserveDrawingBuffer:true}); }
      const r=window._ar; const sc=new T.Scene(); sc.background=new T.Color(0xc8d4e0);
      sc.add(new T.HemisphereLight(0xffffff,0x445533,1.6)); const dl=new T.DirectionalLight(0xffffff,2.0); dl.position.set(5,10,6); sc.add(dl);
      const m=t.root.clone(true); sc.add(m);
      const z0=${z0}, z1=${z1}, y0=${y0}, y1=${y1};
      const mat=new T.LineBasicMaterial({color:0xcc2222}), mat2=new T.LineBasicMaterial({color:0x2255cc});
      for (let z=Math.ceil(z0*4)/4; z<=z1; z+=0.25) { const g=new T.BufferGeometry().setFromPoints([new T.Vector3(-6,y0,z),new T.Vector3(-6,y1,z)]); sc.add(new T.Line(g, Math.abs(z-Math.round(z))<0.01?mat:mat2)); }
      for (let y=Math.ceil(y0*4)/4; y<=y1; y+=0.25) { const g=new T.BufferGeometry().setFromPoints([new T.Vector3(-6,y,z0),new T.Vector3(-6,y,z1)]); sc.add(new T.Line(g, Math.abs(y-Math.round(y))<0.01?mat:mat2)); }
      const w=z1-z0, h=y1-y0, asp=1000/520; let hw=w/2, hh=h/2; if (hw/hh>asp) hh=hw/asp; else hw=hh*asp;
      const cam=new T.OrthographicCamera(-hw,hw,hh,-hh,0.1,100); cam.position.set(20,(y0+y1)/2,(z0+z1)/2); cam.up.set(0,1,0); cam.lookAt(0,(y0+y1)/2,(z0+z1)/2);
      r.render(sc,cam); return r.domElement.toDataURL('image/jpeg',0.9); } catch(e) { return 'ERR '+e.message; } })()`);
    if (url && url.startsWith('data:')) fs.writeFileSync(__dirname + '/shots/zz_' + k + '.jpg', Buffer.from(url.split(',')[1], 'base64')); else console.log('FAIL', k, url);
  }
  console.log('done');
};

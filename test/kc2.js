const fs = require('fs');
module.exports = async ({ js, sleep }) => {
  for (let i = 0; i < 240; i++) { if (await js('!!(WOS.GLTF && WOS.GLTF.KC135)')) break; await sleep(1000); }
  const url = await js(`(()=>{ try { const W=WOS,T=THREE; const t=W.GLTF.KC135;
    const c=document.createElement('canvas'); c.width=1400; c.height=500; const r=new T.WebGLRenderer({canvas:c,antialias:true,preserveDrawingBuffer:true});
    const sc=new T.Scene(); sc.background=new T.Color(0xffffff); sc.add(new T.AmbientLight(0xffffff,3));
    const m=t.root.clone(true); const names=[]; const cols=[0xff0000,0x00aa00,0x0000ff,0xff8800,0x00cccc,0xcc00cc,0x888800,0x008888,0x880088,0x444444,0xaaaaff,0xffaaaa,0xaaffaa,0x884400,0x000000];
    m.traverse(o=>{ if(o.isMesh){ const n=o.material.name; let i=names.indexOf(n); if(i<0){names.push(n); i=names.length-1;} o.material=new T.MeshBasicMaterial({color:cols[i%cols.length], map:o.material.map||null}); } });
    sc.add(m); const bb=new T.Box3().setFromObject(m);
    const cam=new T.OrthographicCamera(-22,22,7.9,-7.9,0.1,200); cam.position.set(60,(bb.min.y+bb.max.y)/2,0); cam.lookAt(0,(bb.min.y+bb.max.y)/2,0);
    r.render(sc,cam); return names.map((n,i)=>n+'='+cols[i].toString(16)).join(' ')+'|'+c.toDataURL('image/png'); } catch(e) { return 'ERR '+e.message; } })()`);
  console.log('N', url.split('|')[0]); fs.writeFileSync(__dirname + '/shots/kc2.png', Buffer.from(url.split(',')[1], 'base64'));
};

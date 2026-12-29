const fs = require('fs');
// renders raw glb files (in src/models) from the side, top and front, with axis labels
module.exports = async ({ js, sleep }) => {
  for (let i = 0; i < 120; i++) { if (await js('!!(window.THREE && THREE.GLTFLoader && window.wosAPI)')) break; await sleep(500); }
  for (const f of process.env.FILES.split(',')) {
    const url = await js(`(async()=>{ try { const T=THREE; const u8=await wosAPI.model('${f}'); const buf=u8.buffer.slice(u8.byteOffset,u8.byteOffset+u8.byteLength);
      const g=await new Promise((res,rej)=>new T.GLTFLoader().parse(buf,'',res,rej)); const sc=new T.Scene(); sc.background=new T.Color(0xc8d4e0);
      sc.add(new T.HemisphereLight(0xffffff,0x445533,1.8)); const dl=new T.DirectionalLight(0xffffff,2); dl.position.set(3,10,5); sc.add(dl);
      sc.add(g.scene); g.scene.updateMatrixWorld(true); const bb=new T.Box3().setFromObject(g.scene); const c=bb.getCenter(new T.Vector3()), s=bb.getSize(new T.Vector3()); const R=Math.max(s.x,s.y,s.z)*0.55;
      const cv=document.createElement('canvas'); cv.width=1500; cv.height=500; const r=new T.WebGLRenderer({canvas:cv,antialias:true,preserveDrawingBuffer:true}); r.setScissorTest(true);
      const views=[[new T.Vector3(1,0,0),new T.Vector3(0,1,0)],[new T.Vector3(0,1,0),new T.Vector3(0,0,-1)],[new T.Vector3(0,0,1),new T.Vector3(0,1,0)]];
      views.forEach(([d,up],i)=>{ const cam=new T.OrthographicCamera(-R,R,R,-R,-R*10,R*10); cam.position.copy(c).addScaledVector(d,R*3); cam.up.copy(up); cam.lookAt(c); r.setViewport(i*500,0,500,500); r.setScissor(i*500,0,500,500); r.render(sc,cam); });
      const tris=0; return 'size '+[s.x,s.y,s.z].map(v=>v.toFixed(2)).join(' x ')+' c '+[c.x,c.y,c.z].map(v=>v.toFixed(2)).join(',')+'|'+cv.toDataURL('image/jpeg',0.85); } catch(e) { return 'ERR '+e.message; } })()`);
    if (url && url.includes('|data:')) { console.log('V', f, url.split('|')[0]); fs.writeFileSync(__dirname + '/shots/v_' + f.replace('.glb', '') + '.jpg', Buffer.from(url.split('base64,')[1], 'base64')); } else console.log('FAIL', f, url);
  }
};

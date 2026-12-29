const fs = require('fs');
module.exports = async ({ js, sleep }) => {
  for (let i = 0; i < 240; i++) { if (await js('!!(WOS.TreeLib && WOS.TreeLib.ready)')) break; await sleep(1000); }
  for (const deg of [20, 42, 68]) for (const [n, cx, cy, cz] of [['r', -0.45, 0.35, 0.9], ['f', 0.6, 0.25, -0.8]]) {
    const url = await js(`(()=>{ try { const W=WOS,T=THREE; const g=W.buildAircraft(W.AC.F14D,'aur'); if(g.userData.gear&&g.userData.gear.snap) g.userData.gear.snap(true); W.applySweep(g, ${deg});
      if(!window._ar){ const c=document.createElement('canvas'); c.width=700; c.height=400; window._ar=new T.WebGLRenderer({canvas:c,antialias:true,preserveDrawingBuffer:true}); }
      const r=window._ar; const sc=new T.Scene(); sc.background=new T.Color(0x9fb7d0); sc.add(new T.HemisphereLight(0xffffff,0x445533,1.6)); const dl=new T.DirectionalLight(0xffffff,2.2); dl.position.set(5,10,6); sc.add(dl); sc.add(g);
      const L=g.userData.length; const cam=new T.PerspectiveCamera(35,700/400,0.1,1000); cam.position.set(L*${cx},L*${cy},L*${cz}); cam.lookAt(0,0,0); r.render(sc,cam); return r.domElement.toDataURL('image/jpeg',0.88); } catch(e) { return 'ERR '+e.message; } })()`);
    if (url && url.startsWith('data:')) fs.writeFileSync(__dirname + '/shots/f14_' + deg + n + '.jpg', Buffer.from(url.split('base64,')[1], 'base64')); else console.log('FAIL', url);
  }
};

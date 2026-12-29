const fs = require('fs');
module.exports = async ({ js, sleep }) => {
  for (let i = 0; i < 240; i++) { if (await js('!!(WOS.TreeLib && WOS.TreeLib.ready)')) break; await sleep(1000); }
  for (const id of process.env.IDS.split(',')) for (const mode of ['min', 'max']) {
    const url = await js(`(()=>{ try { const W=WOS,T=THREE; const ac=W.AC['${id}'];
      if(!window._ar){ const c=document.createElement('canvas'); c.width=600; c.height=600; window._ar=new T.WebGLRenderer({canvas:c,antialias:true,preserveDrawingBuffer:true}); }
      const r=window._ar; const sc=new T.Scene(); sc.background=new T.Color(0x9fb7d0);
      sc.add(new T.HemisphereLight(0xffffff,0x445533,1.6)); const dl=new T.DirectionalLight(0xffffff,2.2); dl.position.set(5,10,6); sc.add(dl);
      const g=W.buildAircraft(ac,'aur'); if(!g.userData.wings) return 'NOWINGS'; const c=g.userData.sweepCfg; W.applySweep(g, c['${mode}']); sc.add(g);
      const L=g.userData.length||15; const cam=new T.PerspectiveCamera(35,1,0.1,1000); if(${process.env.TOP?1:0}){const Z=${process.env.ZOOM||'null'}; if(Z){cam.position.set(Z[0],Z[2],Z[1]+0.001); cam.up.set(0,0,-1); cam.lookAt(Z[0],0,Z[1]); r.render(sc,cam); return 'ok|'+r.domElement.toDataURL('image/jpeg',0.85);} cam.position.set(0,L*2.6,0.001); cam.up.set(0,0,-1);} else cam.position.set(L*0.35,L*1.5,L*0.5); cam.lookAt(0,0,0);
      r.render(sc,cam); return 'ok|'+r.domElement.toDataURL('image/jpeg',0.85); } catch(e) { return 'ERR '+e.message+e.stack; } })()`);
    if (url && url.includes('base64,')) fs.writeFileSync(__dirname + '/shots/sw'+(process.env.TOP?'t':'')+'_' + id + '_' + mode + '.jpg', Buffer.from(url.split('base64,')[1], 'base64')); else console.log('FAIL', id, url);
  }
  console.log('W', await js(`(()=>Object.keys(WOS.GLTF).filter(k=>WOS.GLTF[k].meta.wings).join(','))()`));
};

const fs = require('fs');
module.exports = async ({ js, sleep }) => {
  for (let i = 0; i < 240; i++) { if (await js('!!(WOS.TreeLib && WOS.TreeLib.ready)')) break; await sleep(1000); }
  const id = process.env.ID || 'F14D';
  for (const [n, up] of [['top', 1], ['bot', -1]]) {
    const url = await js(`(()=>{ try { const W=WOS,T=THREE; const g=W.buildAircraft(W.AC['${id}'],'aur');
      const c=document.createElement('canvas'); c.width=900; c.height=900; const r=new T.WebGLRenderer({canvas:c,antialias:true,preserveDrawingBuffer:true});
      const sc=new T.Scene(); sc.background=new T.Color(0xffffff); sc.add(new T.AmbientLight(0xffffff,2.5));
      const red=new T.MeshBasicMaterial({color:0xdd2222,side:T.DoubleSide}), grey=new T.MeshLambertMaterial({color:0x888888,side:T.DoubleSide});
      g.traverse(o=>{ if(!o.isMesh) return; let p=o, w=false; while(p){ if(p.name==='wing_pivot') w=true; p=p.parent; } o.material = w? red : grey; });
      ${process.env.SPREAD ? "W.applySweep(g, g.userData.sweepCfg.min);" : ""}
      sc.add(g); const L=(g.userData.length||15)*0.62; const cam=new T.OrthographicCamera(-L,L,L,-L,0.1,200); cam.position.set(0,UPV*60,0); cam.up.set(0,0,-1); cam.lookAt(0,0,0);
      r.render(sc,cam); return c.toDataURL('image/png'); } catch(e) { return 'ERR '+e.message; } })()`.replace('UPV', String(up)));
    if (url && url.startsWith('data:')) fs.writeFileSync(__dirname + '/shots/swc_' + n + '.png', Buffer.from(url.split('base64,')[1], 'base64')); else console.log('FAIL', url);
  }
};

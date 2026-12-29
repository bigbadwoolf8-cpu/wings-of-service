const fs = require('fs');
module.exports = async ({ js, sleep }) => {
  for (let i = 0; i < 240; i++) { if (await js('!!(WOS.GLTF && WOS.TreeLib && WOS.TreeLib.ready)')) break; await sleep(1000); }
  await sleep(1000);
  for (const id of process.env.IDS.split(',')) for (const [n, gear, cx, cy, cz] of [['pr'+(process.env.ROT||0)+'_'+id, true, 0.35, 0.12, -1.0]]) {
    const url = await js(`(()=>{ try { const W=WOS,T=THREE; const ac=W.AC['${id}'];
      if(!window._ar){ const c=document.createElement('canvas'); c.width=800; c.height=450; window._ar=new T.WebGLRenderer({canvas:c,antialias:true,preserveDrawingBuffer:true}); }
      const r=window._ar; const sc=new T.Scene(); sc.background=new T.Color(0x9fb7d0);
      sc.add(new T.HemisphereLight(0xffffff,0x445533,1.6)); const dl=new T.DirectionalLight(0xffffff,2.2); dl.position.set(5,10,6); sc.add(dl);
      const g=W.buildAircraft(ac,'aur'); if(g.userData.gear&&g.userData.gear.snap) g.userData.gear.snap(${gear}); else if (g.userData.gear) g.userData.gear.visible=${gear}; sc.add(g); (g.userData.props||[]).forEach(p=>{ p.rotation.z += ${process.env.ROT||0}; });
      const L=g.userData.length||15; const gh=g.userData.gearH||1.5;
      const gr=new T.Mesh(new T.PlaneGeometry(400,400), new T.MeshLambertMaterial({color:0x555555})); gr.rotation.x=-Math.PI/2; gr.position.y=-gh; sc.add(gr);
      const cam=new T.PerspectiveCamera(30,800/450,0.1,1000); cam.position.set(L*${cx},L*${cy}+(${cy}<0?0:0),L*${cz}); cam.lookAt(0,-gh*0.3,0);
      r.render(sc,cam); return 'L='+L.toFixed(1)+' gh='+gh.toFixed(2)+'|'+r.domElement.toDataURL('image/jpeg',0.85); } catch(e) { return 'ERR '+e.message+e.stack; } })()`);
    if (url && url.includes('|data:')) { console.log(n, url.split('|')[0]); fs.writeFileSync(__dirname + '/shots/' + n + '.jpg', Buffer.from(url.split(',')[1], 'base64')); } else console.log('FAIL', n, url);
  }
  console.log('done');
};

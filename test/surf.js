const fs = require('fs');
module.exports = async ({ js, sleep }) => {
  for (let i = 0; i < 240; i++) { if (await js('!!(WOS.GLTF && Object.keys(WOS.GLTF).length >= 30)')) break; await sleep(1000); }
  await sleep(1500);
  console.log('SURF', await js(`(()=>{ const W=WOS; return Object.keys(W.GLTF).map(k=>{ const g=W.buildAircraft(W.AC[W.GLTF[k].cfg.ids[0]],'aur'); const s=g.userData.surfaces||[]; const c={}; s.forEach(x=>{c[x.t]=(c[x.t]||0)+1;}); return k+':'+JSON.stringify(c)+' '+(W.GLTF[k].meta.surfArea||''); }).join(' | '); })()`));
  const keys = await js('Object.keys(WOS.GLTF)');
  for (const DEF of [1]) { await js('window._def='+DEF+'; 1');
  for (const k of keys) {
    const url = await js(`(()=>{ try { const W=WOS,T=THREE; const t=W.GLTF['${k}']; const ac=W.AC[t.cfg.ids[0]];
      if(!window._ar){ const c=document.createElement('canvas'); c.width=640; c.height=400; window._ar=new T.WebGLRenderer({canvas:c,antialias:true,preserveDrawingBuffer:true}); }
      const r=window._ar; const sc=new T.Scene(); sc.background=new T.Color(0x9fb7d0);
      sc.add(new T.HemisphereLight(0xffffff,0x445533,1.6)); const dl=new T.DirectionalLight(0xffffff,2.2); dl.position.set(5,10,6); sc.add(dl);
      const g=W.buildAircraft(ac,'aur'); if(g.userData.gear&&g.userData.gear.snap) g.userData.gear.snap(false); sc.add(g);
      const DEF=window._def; const CM={ail:0xff2020,flp:0xffd000,stab:0x2060ff,rud:0x20d040,evn:0xff40ff}; (g.userData.surfaces||[]).forEach(s=>{ if(DEF) s.obj.traverse(q=>{ if(q.isMesh) q.material=new T.MeshLambertMaterial({color:CM[s.t]}); }); const a = s.t==='ail' ? -s.side*0.55 : s.t==='flp' ? 0.6 : s.t==='evn' ? -s.side*0.5 : s.t==='stab' ? -0.45 : 0.55; s.obj.quaternion.setFromAxisAngle(s.ax, DEF ? a : 0); });
      const L=g.userData.length||15;
      const cam=new T.PerspectiveCamera(32,640/400,0.1,1000); cam.position.set(L*0.55,L*0.75,L*0.95); cam.lookAt(0,0,L*0.12);
      r.render(sc,cam); return r.domElement.toDataURL('image/jpeg',0.85); } catch(e) { return 'ERR '+e.message; } })()`);
    if (url && url.startsWith('data:')) fs.writeFileSync(__dirname + '/shots/sf' + DEF + '_' + k + '.jpg', Buffer.from(url.split(',')[1], 'base64')); else console.log('FAIL', k, url);
  }
  }
  console.log('done');
};

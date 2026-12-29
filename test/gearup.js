const fs = require('fs');
module.exports = async ({ js, sleep }) => {
  for (let i = 0; i < 240; i++) { if (await js('!!(WOS.GLTF && WOS.TreeLib && WOS.TreeLib.ready)')) break; await sleep(1000); }
  await sleep(2000);
  const info = await js(`(()=>{ try { const W=WOS,T=THREE; const out=[];
    for (const k of Object.keys(W.GLTF)) { const t=W.GLTF[k], m=t.meta; let gv=0, gmin=1e9, gmax=-1e9, named=0, split=0;
      m.gear.forEach(o=>{ const b=new T.Box3().setFromObject(o); gmin=Math.min(gmin,b.min.y); gmax=Math.max(gmax,b.max.y); if(/gear|wheel|tire|tyre|strut|landing/i.test(o.name||'')) named++; if(o.name==='gear_split') { split++; gv += o.geometry.index? o.geometry.index.count/3 : 0; } });
      out.push(k+' gear='+m.gear.length+' named='+named+' split='+split+' splitTris='+gv+' gearY=['+gmin.toFixed(2)+','+gmax.toFixed(2)+'] H='+m.height.toFixed(2)+' gearH='+m.gearH.toFixed(2)+' L='+m.length.toFixed(1)+' eye='+!!m.eye+' glass='+m.glass.length+' props='+m.props.length+' up='+m.gearUp.length); }
    return out.join(' | '); } catch(e) { return 'ERR '+e.message; } })()`);
  console.log('AUDIT ' + info);
  const keys = await js('Object.keys(WOS.GLTF)');
  for (const k of keys) {
    const url = await js(`(()=>{ try { const W=WOS,T=THREE; const k='${k}'; const t=W.GLTF[k]; const id=t.cfg.ids[0]; const ac=W.AC[id];
      if(!window._ar){ const c=document.createElement('canvas'); c.width=480; c.height=270; window._ar=new T.WebGLRenderer({canvas:c,antialias:true,preserveDrawingBuffer:true}); }
      const r=window._ar; const sc=new T.Scene(); sc.background=new T.Color(0x9fb7d0);
      sc.add(new T.HemisphereLight(0xffffff,0x445533,1.6)); const dl=new T.DirectionalLight(0xffffff,2.2); dl.position.set(5,10,6); sc.add(dl);
      const g=W.buildAircraft(ac,'aur'); if(g.userData.gear&&g.userData.gear.snap) g.userData.gear.snap(${process.env.DOWN?'true':'false'}); else if (g.userData.gear) g.userData.gear.visible=${process.env.DOWN?'true':'false'}; sc.add(g);
      const L=g.userData.length||15; const gh=g.userData.gearH||1.5;
      const gr=new T.Mesh(new T.PlaneGeometry(400,400), new T.MeshLambertMaterial({color:0x555555})); gr.rotation.x=-Math.PI/2; gr.position.y=-gh; sc.add(gr);
      const cam=new T.PerspectiveCamera(30,480/270,0.1,1000); cam.position.set(L*1.25,-gh*0.6,L*0.15); cam.lookAt(0,-gh*0.5,0);
      r.render(sc,cam); return r.domElement.toDataURL('image/jpeg',0.85); } catch(e) { return 'ERR '+e.message; } })()`);
    if (url && url.startsWith('data:')) fs.writeFileSync(__dirname + '/shots/' + (process.env.DOWN ? 'gd_' : 'gu_') + k + '.jpg', Buffer.from(url.split(',')[1], 'base64'));
    else console.log('RENDERFAIL', k, url);
  }
  console.log('done');
};

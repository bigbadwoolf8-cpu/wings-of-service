// Control surfaces on every model: deflected hard and painted red, from above and from behind.
const fs = require('fs');
module.exports = async ({ js, sleep }) => {
  const keys = await js('Object.keys(WOS.GLTF_CFG)');
  const only = process.env.LIST ? process.env.LIST.split(',') : null;
  for (const k of keys) {
    if (only && !only.includes(k)) continue;
    const res = await js(`(()=>{ try { const W=WOS,T=THREE; const cfg=W.GLTF_CFG['${k}']; const id=cfg.ids.find(i=>W.AC[i]); if(!id) return 'noac'; const ac=W.AC[id];
      if(!window._ar){ const c=document.createElement('canvas'); c.width=640; c.height=400; window._ar=new T.WebGLRenderer({canvas:c,antialias:true,preserveDrawingBuffer:true}); window._ar.outputColorSpace=T.SRGBColorSpace; }
      const r=window._ar; const sc=new T.Scene(); sc.background=new T.Color(0xb8c6d2);
      sc.add(new T.HemisphereLight(0xffffff,0x667755,1.5)); const dl=new T.DirectionalLight(0xffffff,2.4); dl.position.set(4,10,5); sc.add(dl);
      const g=W.buildAircraft(ac, W.NATIONS.US.insignia); sc.add(g); g.updateMatrixWorld(true);
      if (g.userData.gear && g.userData.gear.snap) g.userData.gear.snap(false);
      const NODEF=${process.env.NODEF?1:0}; const S=g.userData.surfaces||[]; const red=new T.MeshStandardMaterial({color:0xff2020, roughness:0.6});
      S.forEach(s=>{ s.obj.traverse(o=>{ if(o.isMesh) o.material=red; }); let a=0; if(s.t==='ail') a=-s.side*0.35; else if(s.t==='flp') a=0.52; else if(s.t==='evn') a=0.3*(s.side>0?1:-1); else if(s.t==='stab') a=0.3; else if(s.t==='elv') a=0.45; else if(s.t==='rud') a=0.38; if(!NODEF) s.obj.quaternion.setFromAxisAngle(s.ax,a); });
      const L=g.userData.length||15; const cam=new T.PerspectiveCamera(30,1.6,0.1,2000);
      const out=[]; for (const v of ['t','q']) { if(v==='t'){cam.position.set(0,L*2.3,0.01); cam.up.set(0,0,-1);} else {cam.up.set(0,1,0); cam.position.set(L*0.9,L*0.55,L*1.5);} cam.lookAt(0,0,0); r.render(sc,cam); out.push(r.domElement.toDataURL('image/jpeg',0.85)); }
      const types=[...new Set(S.map(s=>s.t+(s.side>0?'R':s.side<0?'L':'')))].join(' ');
      const mt=W.GLTF['${k}']&&W.GLTF['${k}'].meta||{}; return '${k}|'+id+'|'+types+'|'+mt.surfMs+'ms '+(mt.surfSt||'').slice(0,4)+' '+(mt.surfArea||'')+'|'+out.join('|');
    } catch(e) { return 'ERR '+e.message; } })()`);
    if (!res || !res.includes('base64,')) { console.log('SF', k, String(res).slice(0, 200)); continue; }
    const parts = res.split('|');
    parts.slice(4).forEach((u, i) => fs.writeFileSync(__dirname + '/shots/sf_' + k + '_' + ['t', 'q'][i] + '.jpg', Buffer.from(u.split('base64,')[1], 'base64')));
    console.log('SF', parts[0], parts[1], '[' + parts[2] + ']', parts[3]);
  }
};

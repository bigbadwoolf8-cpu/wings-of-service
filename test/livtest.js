const fs = require('fs');
module.exports = async ({ js, sleep }) => {
  for (let i = 0; i < 240; i++) { if (await js('!!(WOS.TreeLib && WOS.TreeLib.ready)')) break; await sleep(1000); }
  await sleep(1500);
  const list = (process.env.LIST || 'F16:aur,F15E:tam,TYPHOON:wes,SU35S:dro').split(',');
  for (const it of list) {
    const [id, ins] = it.split(':');
    for (const view of (process.env.VIEWS || 'q,s,t').split(',')) {
      const url = await js(`(()=>{ try { const W=WOS,T=THREE; const ac=W.AC['${id}'];
        if(!window._ar){ const c=document.createElement('canvas'); c.width=700; c.height=500; window._ar=new T.WebGLRenderer({canvas:c,antialias:true,preserveDrawingBuffer:true}); window._ar.outputColorSpace=T.SRGBColorSpace; window._ar.toneMapping=T.ACESFilmicToneMapping; }
        const r=window._ar; const sc=new T.Scene(); sc.background=new T.Color(0xb8c6d2);
        sc.add(new T.HemisphereLight(0xffffff,0x667755,1.4)); const dl=new T.DirectionalLight(0xffffff,2.6); dl.position.set(4,10,5); sc.add(dl);
        W.Livery.next={ slot: 42, seed: 0.5, low: ${process.env.LOW?'true':'false'}${process.env.PAINT?", paint:{badge:{shape:'shield',symbol:'bolt',c1:'#223344',c2:'#ffcc00'},art:'Night Owl',shark:true,commander:true}":''} }; const g=W.buildAircraft(ac,'${ins}'); if(g.userData.gear&&g.userData.gear.snap) g.userData.gear.snap(false); sc.add(g);
        const L=g.userData.length||15; const cam=new T.PerspectiveCamera(30,1.4,0.1,2000);
        const v='${view}'; if(v==='t'){cam.position.set(0,L*2.4,0.01); cam.up.set(0,0,-1);} else if(v==='s'){cam.position.set(L*2.1,L*0.15,0);} else if(v==='l'){cam.position.set(-L*2.1,L*0.15,0);} else if(v==='nl'){cam.position.set(-L*0.9,L*0.12,-L*0.3); cam.lookAt(0,0,-L*0.3); r.render(sc,cam); return 'ok|'+(g.userData.serial||'')+'|'+r.domElement.toDataURL('image/jpeg',0.88);} else if(v==='f'){cam.position.set(L*0.75,L*0.12,L*0.33); cam.lookAt(0,L*0.08,L*0.36); r.render(sc,cam); return 'ok|'+(g.userData.serial||'')+'|'+r.domElement.toDataURL('image/jpeg',0.88);} else if(v==='n'){cam.position.set(L*0.8,L*0.06,-L*0.15); cam.lookAt(0,0,-L*0.15); r.render(sc,cam); return 'ok|'+(g.userData.serial||'')+'|'+r.domElement.toDataURL('image/jpeg',0.88);} else if(v[0]==='d'){ const U=g.userData.livery.uniforms; const i=+v.slice(1); const C=U.uLvDC.value[i], D=U.uLvDD.value[i]; cam.position.set(C.x+D.x*C.w*4,C.y+D.y*C.w*4,C.z+D.z*C.w*4); cam.lookAt(C.x,C.y,C.z); r.render(sc,cam); return 'ok|'+(g.userData.serial||'')+'|'+r.domElement.toDataURL('image/jpeg',0.88);} else if(v==='b'){cam.position.set(0.01,-L*2.4,0); cam.up.set(0,0,-1);} else cam.position.set(L*1.2,L*0.55,-L*1.1);
        cam.lookAt(0,0,0); r.render(sc,cam); return 'ok|'+(g.userData.serial||'')+'|'+r.domElement.toDataURL('image/jpeg',0.88); } catch(e) { return 'ERR '+e.message+e.stack; } })()`);
      if (url && url.includes('base64,')) { fs.writeFileSync(__dirname + '/shots/lv_' + id + '_' + view + '.jpg', Buffer.from(url.split('base64,')[1], 'base64')); console.log('LV', id, url.split('|')[1]); } else console.log('FAIL', id, url);
    }
  }
};

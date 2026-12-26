// Renders each imported model: side, rear, top and the pilot's eye view, with markers.
module.exports = async ({ js, sleep, shot }) => {
  await sleep(3000);
  for (let i = 0; i < 60; i++) { const n = await js('Object.keys(WOS.GLTF).length >= Object.keys(WOS.GLTF_CFG).length'); if (n) break; await sleep(1000); }
  const keys = (process.env.KEYS || Object.keys(require('../src/js/gltfmodels.js') || {}).join(',')).split(',').filter(Boolean);
  await js(`(()=>{ const T=THREE, c=document.createElement('canvas'); c.width=1400; c.height=820; c.style.cssText='position:fixed;left:0;top:0;z-index:999'; document.body.appendChild(c);
    const r=new T.WebGLRenderer({canvas:c, antialias:true}); r.toneMapping=T.ACESFilmicToneMapping; r.outputColorSpace=T.SRGBColorSpace; window._mr=r; window._menv=WOS.makeEnv(r,false); return 1; })()`);
  for (const k of keys) {
    const res = await js(`(()=>{ const W=WOS, T=THREE, r=window._mr, cfg=W.GLTF_CFG['${k}'], ac=W.AC[cfg.ids[0]];
      const s=new T.Scene(); s.background=new T.Color(0x8fa4b8); s.environment=window._menv; s.add(new T.DirectionalLight(0xffffff,2.5).translateX(3).translateY(6).translateZ(2)); s.add(new T.AmbientLight(0xffffff,0.4));
      const g=W.buildAircraft(ac, null); s.add(g); g.userData.gear.visible=true; if(g.userData.flames) g.userData.flames.forEach(f=>{f.visible=true; W.setPlume(f,1,1,0);});
      const mk=(p,c)=>{ const m=new T.Mesh(new T.SphereGeometry(0.18,10,8), new T.MeshBasicMaterial({color:c, depthTest:false})); m.position.copy(p); m.renderOrder=99; s.add(m); };
      g.userData.tips.forEach(p=>mk(p,0x00ff00)); (g.userData.flames||[]).forEach(f=>mk(f.position,0xff0000)); if(g.userData.eye) mk(g.userData.eye,0x0066ff);
      const grid=new T.GridHelper(40,40,0x333333,0x555555); grid.position.y=-g.userData.gearH; s.add(grid);
      const L=g.userData.length, R=Math.max(L, g.userData.span)*0.62;
      const V=(x,y,w,h,pos,look,up,ortho)=>{ let cam; if(ortho){ cam=new T.OrthographicCamera(-R*w/h,R*w/h,R,-R,0.05,500);} else cam=new T.PerspectiveCamera(70,w/h,0.03,2000); cam.position.copy(pos); cam.up.copy(up||new T.Vector3(0,1,0)); cam.lookAt(look); r.setViewport(x,y,w,h); r.setScissor(x,y,w,h); r.setScissorTest(true); r.render(s,cam); };
      V(0,410,700,410,new T.Vector3(60,0,0),new T.Vector3(0,0,0),null,true);
      V(700,410,700,410,new T.Vector3(0,0,60),new T.Vector3(0,0,0),null,true);
      V(0,0,700,410,new T.Vector3(0,60,0),new T.Vector3(0,0,0),new T.Vector3(0,0,-1),true);
      const e=g.userData.eye||new T.Vector3(0,1,-L*0.25); V(700,0,700,410,e.clone(),e.clone().add(new T.Vector3(0,-0.1,-5)),null,false);
      g.userData.gear.visible=false; const hidden=[]; g.traverse(o=>{ if(o.isMesh && !o.visible) hidden.push(1); }); g.userData.gear.visible=true;
      return '${k} L='+L.toFixed(1)+' span='+g.userData.span.toFixed(1)+' gearH='+g.userData.gearH.toFixed(2)+' eye='+(g.userData.eye?g.userData.eye.toArray().map(v=>v.toFixed(2)):'none')+' noz='+(g.userData.flames||[]).map(f=>f.position.toArray().map(v=>v.toFixed(2)).join('/')+' r'+f.userData.r.toFixed(2)).join(' ; ')+' gearMeshes='+hidden.length+' props='+((g.userData.props||[]).length); })()`);
    console.log(res); await sleep(400); await shot('m_' + k);
  }
};

module.exports = async ({ js, sleep, shot }) => {
  for (let i = 0; i < 90; i++) { if (await js('!!(WOS.GLTF && Object.keys(WOS.GLTF).length>=20)')) break; await sleep(1000); }
  await js(`(()=>{ const T=THREE, c=document.createElement('canvas'); c.width=1400; c.height=820; c.style.cssText='position:fixed;left:0;top:0;z-index:999'; document.body.appendChild(c);
    const r=new T.WebGLRenderer({canvas:c, antialias:true}); r.outputColorSpace=T.SRGBColorSpace; window._gr=r; window._genv=WOS.makeEnv?WOS.makeEnv(r,false):null; return 1; })()`);
  const keys = process.env.KEYS.split(',');
  for (let p = 0; p < keys.length; p += 4) {
    const sub = keys.slice(p, p + 4);
    console.log(await js(`(()=>{ const W=WOS, T=THREE, r=window._gr; r.setScissorTest(true); const out=[];
      ${JSON.stringify(sub)}.forEach((k,i)=>{ const ac=W.AC[W.GLTF_CFG[k].ids[0]];
        [true,false].forEach((down,j)=>{ const s=new T.Scene(); s.background=new T.Color(0x9fb6cf); s.environment=window._genv; s.add(new T.HemisphereLight(0xffffff,0x445566,2)); s.add(new T.DirectionalLight(0xffffff,2).translateY(5).translateX(3));
          const g=W.buildAircraft(ac,null); g.userData.gear.snap(down); s.add(g); if(!j) { let n=0; W.GLTF[k].meta.gear.forEach(()=>n++); out.push(k+':'+n); }
          const L=g.userData.length, cam=new T.OrthographicCamera(-L*0.6,L*0.6,L*0.6*410/350,-L*0.6*410/350,0.1,200); cam.position.set(L*1.5,-0.2,0); cam.lookAt(0,-0.2,0);
          const x=(i%2)*700 + j*350, y=(1-Math.floor(i/2))*410; r.setViewport(x,y,350,410); r.setScissor(x,y,350,410); r.render(s,cam); }); });
      return out.join(' '); })()`));
    await sleep(300); await shot('g_' + p);
  }
};

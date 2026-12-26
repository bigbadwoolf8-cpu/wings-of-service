module.exports = async ({ js, sleep, shot }) => {
  await sleep(3000);
  for (let i = 0; i < 60; i++) { const n = await js('Object.keys(WOS.GLTF).length'); if (n >= 20) break; await sleep(1000); }
  await js(`(()=>{ const T=THREE, c=document.createElement('canvas'); c.width=1400; c.height=820; c.style.cssText='position:fixed;left:0;top:0;z-index:999'; document.body.appendChild(c);
    const r=new T.WebGLRenderer({canvas:c, antialias:true}); r.outputColorSpace=T.SRGBColorSpace; r.toneMapping=T.ACESFilmicToneMapping; window._mr=r; window._menv=WOS.makeEnv(r,false); return 1; })()`);
  const keys = process.env.KEYS.split(',');
  for (let p = 0; p < keys.length; p += 4) {
    const sub = keys.slice(p, p + 4);
    console.log(await js(`(()=>{ const W=WOS, T=THREE, r=window._mr; const out=[]; r.setScissorTest(true);
      ${JSON.stringify(sub)}.forEach((k,i)=>{ const cfg=W.GLTF_CFG[k]; if(!cfg) return; const ac=W.AC[cfg.ids[0]];
        const s=new T.Scene(); s.background=new T.Color(0x9fb6cf); s.environment=window._menv; s.add(new T.DirectionalLight(0xffffff,2).translateY(5).translateZ(-2));
        const g=W.buildAircraft(ac,null); s.add(g); const e=g.userData.eye; out.push(k+':'+(e?e.toArray().map(v=>v.toFixed(2)).join(','):'none'));
        const cam=new T.PerspectiveCamera(75,700/410,0.03,3000); const ep=e?e.clone():new T.Vector3(0,1,-3); cam.position.copy(ep); cam.lookAt(ep.clone().add(new T.Vector3(0,-0.12,-5)));
        const x=(i%2)*700, y=(1-Math.floor(i/2))*410; r.setViewport(x,y,700,410); r.setScissor(x,y,700,410); r.render(s,cam); });
      return out.join(' '); })()`));
    await sleep(300); await shot('e_' + sub.join('_'));
  }
};

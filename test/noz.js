module.exports = async ({ js, sleep, shot }) => {
  await sleep(3000);
  for (let i = 0; i < 60; i++) { const n = await js('Object.keys(WOS.GLTF).length'); if (n >= 20) break; await sleep(1000); }
  await js(`(()=>{ const T=THREE, c=document.createElement('canvas'); c.width=1400; c.height=820; c.style.cssText='position:fixed;left:0;top:0;z-index:999'; document.body.appendChild(c);
    const r=new T.WebGLRenderer({canvas:c, antialias:true}); r.outputColorSpace=T.SRGBColorSpace; window._mr=r; window._menv=WOS.makeEnv(r,false); 
    const t=document.createElement('canvas'); t.width=1400; t.height=820; t.style.cssText='position:fixed;left:0;top:0;z-index:1000;pointer-events:none'; document.body.appendChild(t); window._ov=t; return 1; })()`);
  for (const k of (process.env.KEYS || '').split(',')) {
    console.log(await js(`(()=>{ const W=WOS, T=THREE, r=window._mr, cfg=W.GLTF_CFG['${k}'], ac=W.AC[cfg.ids[0]], tp=W.GLTF['${k}'];
      const s=new T.Scene(); s.background=new T.Color(0xb0c0d0); s.environment=window._menv; s.add(new T.AmbientLight(0xffffff,1.2));
      const g=tp.root.clone(true); s.add(g); const L=tp.meta.length, H=tp.meta.height, sp=tp.meta.span;
      const ext=Math.max(sp*0.36, 3.2);
      r.setScissorTest(true);
      // rear view: x horizontal, y vertical, centred on 0
      let cam=new T.OrthographicCamera(-ext*700/820, ext*700/820, ext, -ext, 0.1, 200); cam.position.set(0,0,80); cam.lookAt(0,0,0);
      r.setViewport(0,0,700,820); r.setScissor(0,0,700,820); r.render(s,cam);
      // side view of the tail: z horizontal (tail at right), y vertical
      const zc=L/2-ext*0.8; cam=new T.OrthographicCamera(-ext*700/820, ext*700/820, ext, -ext, 0.1, 200); cam.position.set(80,0,zc); cam.lookAt(0,0,zc);
      r.setViewport(700,0,700,820); r.setScissor(700,0,700,820); r.render(s,cam);
      const o=window._ov.getContext('2d'); o.clearRect(0,0,1400,820); o.font='12px monospace';
      const pxm=820/(2*ext);
      for(let v=-Math.floor(ext); v<=ext; v+=0.5){ const isI=Math.abs(v-Math.round(v))<1e-6; o.strokeStyle=isI?'rgba(200,0,0,0.6)':'rgba(0,0,0,0.25)';
        // rear: x lines and y lines
        let X=350+v*pxm; o.beginPath(); o.moveTo(X,0); o.lineTo(X,820); o.stroke(); let Y=410-v*pxm; o.beginPath(); o.moveTo(0,Y); o.lineTo(700,Y); o.stroke(); if(isI){ o.fillStyle='#900'; o.fillText('x'+v,X+2,12); o.fillText('y'+v,2,Y-2); }
        // side: z lines (z increases to the right when looking from +x? camera at +x looking -x: right = -z) 
        X=1050+v*pxm; o.beginPath(); o.moveTo(X,0); o.lineTo(X,820); o.stroke(); Y=410-v*pxm; o.beginPath(); o.moveTo(700,Y); o.lineTo(1400,Y); o.stroke(); if(isI){ o.fillText('z'+(zc-v).toFixed(1),X+2,24); o.fillText('y'+v,702,Y-2); }
      }
      return '${k} ext='+ext.toFixed(1)+' L='+L.toFixed(1); })()`));
    await sleep(300); await shot('n_' + k);
  }
};

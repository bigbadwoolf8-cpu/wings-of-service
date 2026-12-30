module.exports = async ({ js, sleep, shot }) => {
  for (let i = 0; i < 240; i++) { if (await js('!!(WOS.app && WOS.app.flight && WOS.TreeLib && WOS.TreeLib.ready)')) break; await sleep(1000); }
  const r = async (n, c) => { const v = await js(`(async()=>{ try { ${c} } catch(e) { return 'ERR '+e.message; } })()`); console.log('T', n, v); return v; };
  await r('start', `const W=WOS, f=W.app.flight, N=W.NATIONS.US, a=W.AC.F16; Object.assign(W.app.settings,{quality:'low'}); W.app.ui.hide();
    const m=W.makeMission('cap',a,1); m.start='air'; m.startOpts={x:0,z:0,alt:2000,hdg:0};
    f.start({ac:a, insignia:N.insignia, mission:m, nation:N, branch:N.branches.airforce, env:{tod:'noon',weather:'clear'}, onEnd:()=>{}}); f.running=false;
    const inp={pitch:0,roll:0.2,yaw:0,fire:false,throttle:0.8,throttleDelta:0}; for(let i=0;i<150;i++) f.frame(0.1,inp,true); for(let i=0;i<10;i++) f.frame(0.1,inp); W.Replay.start(f); return 'frames '+f.rec.frames.length;`);
  const R = 'const W=WOS, f=W.app.flight, rp=W.Replay, r=f.replay, R=f.rec;';
  const steps = {
    A: `rp.camera(f,0.1); f.draw();`,
    B: `rp.camera(f,0.1); f.world.update(0.1, f.camera.position, f.plane); f.draw();`,
    C: `rp.camera(f,0.1); f.world.update(0.1, f.camera.position, f.plane); if (W.FX) W.FX.update(f,0.1); f.draw();`,
    D: `r.t+=0.1; const s=rp.at(R,r.t); rp.apply(f.plane.model,s.a.p,s.b.p,s.k,0); rp.camera(f,0.1); f.world.update(0.1, f.camera.position, f.plane); if (W.FX) W.FX.update(f,0.1); f.draw();`,
    E: `rp.frame(f,0.1);`,
    N: `if (f.replay) rp.stop(f); f.draw();`,
    H: `f.draw();`,
    N2: `if (f.replay) rp.stop(f); f.world.update(0.1, f.camera.position, f.plane); f.cloudEffects(0.1); f.updateCamera(0.1); if (W.FX) W.FX.update(f,0.1); f.draw(); f.hud.draw(f,0.1);`,
    N3: `if (f.replay) rp.stop(f); f.updateCamera(0.1); f.draw(); f.hud.draw(f,0.1);`,
    F: `if (f.replay) rp.stop(f); f.frame(0.1,{pitch:0,roll:0,yaw:0,throttle:0.8,throttleDelta:0});`
  };
  for (const k of [process.env.V || 'A']) { await r(k, R + `for(let i=0;i<30;i++){ ${steps[k]} } return 'ok';`); await sleep(3000); console.log('after', k); }
  const grab = async (n) => { const u = await js("(()=>{ const f=WOS.app.flight; f.draw(); return f.renderer.domElement.toDataURL('image/jpeg',0.85); })()"); if (u) require('fs').writeFileSync(__dirname + '/shots/' + n + '.jpg', Buffer.from(u.split(',')[1], 'base64')); console.log('grab', n, u ? u.length : 0); };
  await grab('rp_chase');
  await r('cin', R + "r.cam='cinematic'; r.shot=null; for(let i=0;i<8;i++) rp.frame(f,0.1); return 'ok';"); await grab('rp_cin');
  await r('tower', R + "r.cam='tower'; r.tower=null; for(let i=0;i<4;i++) rp.frame(f,0.1); return 'ok';"); await grab('rp_tower');
  await r('photo', R + "rp.photoOn(f); f.photo.pos.add(new THREE.Vector3(20,5,20)); for(let i=0;i<3;i++) rp.photoFrame(f,0.05); return 'ok';"); await grab('rp_photo');
};

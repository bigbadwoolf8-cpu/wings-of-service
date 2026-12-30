module.exports = async ({ js, sleep, shot }) => {
  for (let i = 0; i < 240; i++) { if (await js('!!(WOS.app && WOS.app.flight && WOS.TreeLib && WOS.TreeLib.ready)')) break; await sleep(1000); }
  const r = async (n, c) => { const v = await js(`(async()=>{ try { ${c} } catch(e) { return 'ERR '+e.message+' '+(e.stack||'').split('\\n').slice(1,4).join(' | '); } })()`); console.log('T', n, v); return v; };
  await r('start', `const W=WOS, f=W.app.flight, N=W.NATIONS.US, a=W.AC.F16; Object.assign(W.app.settings,{quality:'low'}); W.app.ui.hide();
    const m=W.makeMission('cap',a,1); m.start='air'; m.startOpts={x:0,z:0,alt:2000,hdg:0};
    f.start({ac:a, insignia:N.insignia, mission:m, nation:N, branch:N.branches.airforce, env:{tod:'noon',weather:'clear'}, onEnd:()=>{}}); f.running=false;
    const inp={pitch:0,roll:0.2,yaw:0,fire:false,throttle:0.8,throttleDelta:0}; for(let i=0;i<150;i++) f.frame(0.1,inp,true); return 'frames '+f.rec.frames.length;`);
  for (let k = 0; k < 6; k++) { await r('nf'+k, `const f=WOS.app.flight; for(let i=0;i<5;i++) f.frame(0.1,{pitch:0,roll:0,yaw:0,throttle:0.8,throttleDelta:0}); return 'ok';`); await sleep(300); } await shot('rp_normal'); for (let k = 0; k < 6; k++) { await r('rf'+k, `const W=WOS, f=W.app.flight; if(!f.replay) W.Replay.start(f); for(let i=0;i<5;i++) W.Replay.frame(f,0.1); return f.replay.t.toFixed(1);`); await sleep(300); }
  await shot('rp_chase');
  await r('cin', `const W=WOS, f=W.app.flight; f.replay.cam='cinematic'; for(let i=0;i<5;i++) W.Replay.frame(f,0.1); return 'ok';`); await shot('rp_cin');
  await r('ph', `const W=WOS, f=W.app.flight; W.Replay.photoOn(f); for(let i=0;i<3;i++) W.Replay.photoFrame(f,0.05); return 'ok '+document.getElementById('photobar').className;`); await shot('rp_photo');
};

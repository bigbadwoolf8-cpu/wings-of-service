module.exports = async ({ js, sleep, shot }) => {
  for (let i = 0; i < 240; i++) { if (await js('!!(WOS.app && WOS.app.flight && WOS.TreeLib && WOS.TreeLib.ready)')) break; await sleep(1000); }
  const r = async (n, c) => { const v = await js(`(async()=>{ try { ${c} } catch(e) { return 'ERR '+e.message; } })()`); console.log('T', n, v); return v; };
  await r('start', `const W=WOS, f=W.app.flight, N=W.NATIONS.US, a=W.AC.F16; Object.assign(W.app.settings,{quality:'low'}); W.app.ui.hide();
    const m=W.makeMission('cap',a,1); m.start='air'; m.startOpts={x:0,z:0,alt:2000,hdg:0};
    f.start({ac:a, insignia:N.insignia, mission:m, nation:N, branch:N.branches.airforce, env:{tod:'noon',weather:'clear'}, onEnd:()=>{}});
    const inp={pitch:0,roll:0.2,yaw:0,fire:false,throttle:0.8,throttleDelta:0}; for(let i=0;i<150;i++) f.frame(0.1,inp,true); return 'frames '+f.rec.frames.length;`);
  await sleep(8000);
  await r('end', `const f=WOS.app.flight; f.finish(true,'test'); return 'ok';`);
  await sleep(6000);
  await r('btn', `const b=document.getElementById('p-replay'); if(!b) return 'no button '+document.getElementById('pause').innerHTML.slice(0,200); b.click(); return 'clicked '+!!WOS.app.flight.replay;`);
  await sleep(10000); await shot('rp4_chase');
  await r('cin', `const f=WOS.app.flight; f.replay.cam='cinematic'; f.replay.shot=null; return f.replay.t.toFixed(1);`); await sleep(8000); await shot('rp4_cin');
  await r('esc', `window.dispatchEvent(new KeyboardEvent('keydown',{code:'Escape',bubbles:true})); return 'replay '+!!WOS.app.flight.replay;`); await sleep(3000); await shot('rp4_end');
  await r('photo', `const f=WOS.app.flight; WOS.Replay.photoOn(f); return 'photo '+!!f.photo;`); await sleep(5000); await shot('rp4_photo');
};

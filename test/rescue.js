// the rescue cutscene and debrief after an ejection, with shots along the way
module.exports = async ({ js, sleep, shot }) => {
  const r = async (n, c) => { const v = await js(`(async()=>{ try { ${c} } catch(e) { return 'ERR '+e.message+' '+(e.stack||'').split('\\n').slice(1,3).join(' | '); } })()`); console.log('T', n, v); return v; };
  const I = '{pitch:0,roll:0,yaw:0,throttle:null,throttleDelta:0}';
  await r('start', `const W=WOS, f=W.app.flight, N=W.NATIONS.${process.env.NAT || 'IN'}, a=W.AC.${process.env.AC || 'T38'}; W.app.ui.hide();
    const m=W.makeMission('cap',a,3); m.start='air'; m.startOpts={x:0,z:-9000,alt:${process.env.ALT || 600},hdg:0,throttle:0.7};
    f.start({ac:a, insignia:N.insignia, mission:m, nation:N, branch:N.branches.airforce, training:true, env:{tod:'noon',weather:'clear'}, onEnd:()=>{ window._ended=1; }}); f.loop=function(){};
    for(let i=0;i<10;i++) f.frame(1/30,${I},true); W.Eject.go(f); return 'ok';`);
  await r('fall', `const f=WOS.app.flight; let k=0; while(!(${process.env.PRE?1:0} ? f.eject.done : (f.eject.phase==='down' && f.eject.t-f.eject.landT>4.2)) && k<30000){ f.frame(1/30,${I},true); k++; } f.frame(1/30,${I}); await new Promise(r=>setTimeout(r,4000)); f.frame(1/30,${I}); return f.eject.phase+' k '+k+' ended '+f.ended+' cut '+!!f.cut;`);
  // the end screen asks to be shown: the cutscene starts instead
  await r('show', `const f=WOS.app.flight; await new Promise(r=>setTimeout(r,200)); return 'cut '+!!f.cut+' stage '+(f.cut&&f.cut.stage);`);
  const times = [3, 11, 21, 24.5, 30, 35.5];
  let t = 0;
  for (const tt of times) {
    await r('run ' + tt, `const f=WOS.app.flight; const n=Math.round((${tt}-${t})*30); for(let i=0;i<n;i++) f.frame(1/30,${I}, i<n-1); const c=f.cut; return c? c.stage+' t '+c.t.toFixed(1)+' helo '+(c.helo? c.helo.position.distanceTo(c.P0).toFixed(0):'-')+' sub '+document.querySelector('#cutscene .cs-line').textContent.slice(0,60) : 'no cut';`);
    t = tt; await sleep(900); await shot('rs_' + String(tt).replace('.', '_'));
  }
  await r('tail', `const f=WOS.app.flight; let k=0; while(f.cut && f.cut.stage==='rescue' && k<600){ f.frame(1/30,${I}, true); k++; } return f.cut? f.cut.stage : 'none';`);
  // debrief: wait for the fade-in and step through lines
  await sleep(4200); await shot('rs_debrief1');
  for (let i = 0; i < 6; i++) { await r('next', `const c=WOS.app.flight.cut; if(c&&c.next) c.next(); return document.querySelector('#cutscene .cs-who') ? document.querySelector('#cutscene .cs-who').textContent+' | '+document.querySelector('#cutscene .cs-line').textContent : 'gone';`); if (i === 2) { await sleep(500); await shot('rs_debrief2'); } }
  await sleep(1800);
  await r('after', `const f=WOS.app.flight; return 'cut '+!!f.cut+' end panel '+!!document.querySelector('#pause:not(.hidden) #p-cont')+' '+(document.querySelector('#pause h2')||{}).textContent+' result '+JSON.stringify(f.result&&{ej:f.result.ejected,hurt:f.result.pilotHurt});`);
  await js(`WOS.app.flight.frame(1/30,{pitch:0,roll:0,yaw:0,throttle:null,throttleDelta:0}); 1`); await sleep(700); await shot('rs_end');
};

module.exports = async ({ js, sleep, shot }) => {
  const r = async (n, c) => { const v = await js(`(async()=>{ try { ${c} } catch(e) { return 'ERR '+e.message+' '+(e.stack||'').split('\\n').slice(1,3).join(' | '); } })()`); console.log('T', n, v); return v; };
  const AC = process.env.AC || 'F14D';
  await r('pits', `const W=WOS; return Object.keys(W.AC).filter(k=>{ try { const m=W.buildAircraft(W.AC[k], W.NATIONS.US.insignia); return !(m.userData.cockpit&&m.userData.eye) && !W.AC[k].heli; } catch(e){ return false; } }).join(' ');`);
  await r('start', `const W=WOS, f=W.app.flight, N=W.NATIONS.US, a=W.AC.${AC}; Object.assign(W.app.settings,{quality:'high',godRays:'high',volClouds:'on'}); W.app.ui.hide();
    const m=W.makeMission('cap',a,3); m.start='runway';
    f.start({ac:a, insignia:N.insignia, mission:m, nation:N, branch:N.branches.navy||N.branches.airforce, env:{tod:'noon',weather:'storm'}, onEnd:()=>{}}); f.running=false;
    f.frame(1/30,{pitch:0,roll:0,yaw:0,throttle:null,throttleDelta:0}); return 'warm '+f.warmMs+' ms, programs '+f.renderer.info.programs.length;`);
  await sleep(1500);
  await r('events', `const W=WOS, f=W.app.flight, P=f.plane, n0=f.renderer.info.programs.length; const inp={pitch:0,roll:0,yaw:0,throttle:null,throttleDelta:0};
    const step=(k)=>{ for(let i=0;i<k;i++) f.frame(1/30,inp); };
    const seen=new Set(f.renderer.info.programs.map(p=>p.cacheKey)); const log=[]; const chk=(t)=>{ const nw=f.renderer.info.programs.filter(p=>!seen.has(p.cacheKey)); nw.forEach(p=>seen.add(p.cacheKey)); log.push(t+':'+nw.length+(nw.length?'['+nw.map(p=>p.name+'|'+p.cacheKey.slice(0,50).split(String.fromCharCode(10)).join(' ')).join(' ; ')+']':'')); };
    f.world.explosion(P.pos.clone().add(new THREE.Vector3(60,0,-200)),1); step(2); chk('explosion');
    f.world.explosion(P.pos.clone().add(new THREE.Vector3(-60,0,-200)),2); f.world.explosion(P.pos.clone().add(new THREE.Vector3(0,0,-300)),1.5); step(2); chk('3 explosions');
    f.flash=1; step(3); chk('lightning');
    f.camMode=1; step(3); chk('cockpit');
    f.camMode=0; step(2); chk('chase');
    W.EW.dropDecoys(f,P,'flare'); step(2); chk('flares');
    if (W.DamageFX) { W.DamageFX.hit(f, f.playerTarget(), 'gun', P.pos.clone()); step(2); chk('damage'); }
    const all=f.renderer.info.programs; const nw=all.filter(p=>p.name==='PILOT_BODY-FACES'); const diffs=[]; if(nw.length>=2){ const a=nw[0].cacheKey.split(','), b=nw[nw.length-1].cacheKey.split(','); a.forEach((x,i)=>{ if(x!==b[i]) diffs.push(i+':'+x.slice(0,40)+'>'+String(b[i]).slice(0,40)); }); }
    return log.join(' ')+' || pilot programs '+nw.length+' diffs '+diffs.join(' / ');`);
  if (process.env.NOSHOT) return;
  await r('lookback', `const f=WOS.app.flight; f.camMode=1; f.app.input.look={yaw:Math.PI*0.97,pitch:-0.12}; f.updateCamera(0.016); f.frame(1/30,{pitch:0,roll:0,yaw:0,throttle:null,throttleDelta:0}); return 'ok';`);
  await sleep(1500); await shot('lookback_' + AC);
  await r('lookside', `const f=WOS.app.flight; f.app.input.look={yaw:Math.PI*0.6,pitch:-0.2}; f.frame(1/30,{pitch:0,roll:0,yaw:0,throttle:null,throttleDelta:0}); return 'ok';`);
  await sleep(1500); await shot('lookside_' + AC);
};

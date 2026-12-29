module.exports = async ({ js, sleep, shot }) => {
  for (let i = 0; i < 240; i++) { if (await js('!!(WOS.app && WOS.app.flight && WOS.TreeLib && WOS.TreeLib.ready)')) break; await sleep(1000); }
  console.log('S', await js(`(()=>{ const W=WOS; return 'fields '+W.AIRFIELDS.length+' cities '+W.CITY_SITES.length+' citylib '+W.CityLib.ready+' | '+W.AIRFIELDS.filter(a=>a.added).map(a=>a.name+'@'+(a.x/1000).toFixed(0)+','+(a.z/1000).toFixed(0)+' e'+a.elev+' h'+W.terrainHeight(a.x,a.z).toFixed(1)).join('; ')+' | '+W.CITY_SITES.slice(0,6).map(c=>c.kind+'@'+(c.x/1000).toFixed(0)+','+(c.z/1000).toFixed(0)+' e'+c.elev+' s'+c.size.toFixed(0)).join('; '); })()`));
  const go = async (n, code) => { const r = await js(`(()=>{ try { const W=WOS, f=W.app.flight; const P=f.plane; ${code}; for(let i=0;i<4;i++) f.frame(1/60,{pitch:0,roll:0,yaw:0,fire:false,throttle:null,throttleDelta:0}); const a=f.world.atm; if(a) a.exposure=a.exposureTarget; f.frame(1/60,{pitch:0,roll:0,yaw:0,fire:false,throttle:null,throttleDelta:0}); return 'ok'; } catch(e) { return 'ERR '+e.message+' '+e.stack; } })()`); console.log('G', n, r); await sleep(500); await shot(n); };
  console.log('START', await js(`(()=>{ try { const W=WOS, f=W.app.flight, N=W.NATIONS.US, ac=W.AC.F16; W.app.ui.hide(); Object.assign(W.app.settings,{quality:'medium'});
    const c=W.CITY_SITES[+(process.env.CI||0)]||{x:0,z:0}; const m=W.makeMission('cap',ac,1); m.start='air'; m.startOpts={x:c.x,z:c.z+4000,alt:1200,hdg:0};
    f.start({ac, insignia:N.insignia, mission:m, nation:N, branch:N.branches.airforce, env:{tod:'noon',weather:'clear'}, onEnd:()=>{}}); f.running=false; f.world.setTime(11); return 1; } catch(e) { return 'ERR '+e.message+' '+e.stack; } })()`.replace('process.env.CI||0', process.env.CI || 0)));
  const ci = +(process.env.CI || 0);
  await go('c1', `const c=W.CITY_SITES[${ci}]; P.pos.set(c.x, c.elev+700, c.z+3500); P.setAttitude(0,-8,0); P.vel.copy(P.fwd).multiplyScalar(150); f.camMode=0; f.snapCamera();`);
  await go('c2', `const c=W.CITY_SITES[${ci}]; P.pos.set(c.x+600, c.elev+250, c.z+1400); P.setAttitude(0,-6,0); P.vel.copy(P.fwd).multiplyScalar(150); f.snapCamera();`);
  await go('a1', `const A=W.AIRFIELDS.find(a=>a.added); P.pos.set(A.x, A.elev+500, A.south+4500); P.setAttitude(0,-5,0); P.vel.copy(P.fwd).multiplyScalar(130); f.snapCamera();`);
  await go('a2', `const A=W.AIRFIELDS.find(a=>a.added); P.pos.set(A.x-300, A.elev+180, A.south+900); P.setAttitude(-10,-8,0); P.vel.copy(P.fwd).multiplyScalar(110); f.snapCamera();`);
  await go('c3', `const c=W.CITY_SITES[1]; P.pos.set(c.x+400, c.elev+300, c.z+c.size); P.setAttitude(0,-8,0); P.vel.copy(P.fwd).multiplyScalar(150); f.snapCamera();`);
  await go('c4', `const c=W.CITY_SITES[2]; P.pos.set(c.x+200, c.elev+250, c.z+c.size); P.setAttitude(0,-8,0); P.vel.copy(P.fwd).multiplyScalar(150); f.snapCamera();`);
  const k1 = W => 0;
  console.log('done');
};

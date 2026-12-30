module.exports = async ({ js, sleep, shot }) => {
  for (let i = 0; i < 240; i++) { if (await js('!!(WOS.app && WOS.app.flight && WOS.TreeLib && WOS.TreeLib.ready)')) break; await sleep(1000); }
  const r = async (n, c) => { const v = await js(`(async()=>{ try { ${c} } catch(e) { return 'ERR '+e.message+' '+(e.stack||'').split('\\n').slice(1,3).join(' | '); } })()`); console.log('C', n, v); return v; };
  await sleep(4000);
  await r('find', `const W=WOS; Object.assign(W.app.settings,{quality:'low'}); W.Net.lobby(W.app.ui); await new Promise(r=>setTimeout(r,3000)); return 'found '+JSON.stringify(Object.values(W.Net.found).map(x=>x.addr+' '+x.info.name));`);
  await r('join', `const W=WOS; W.Net.me={name:'Clienty',ac:'SU35S',nation:'RU'}; ${process.env.RELAY ? "await W.Net.joinRelay('127.0.0.1:47813', '" + require('fs').readFileSync('/tmp/room.txt','utf8').trim() + "');" : "await W.Net.join('127.0.0.1');"} return 'role '+W.Net.role;`);
  for (let i = 0; i < 90; i++) { if (await js('WOS.Net.inFlight')) break; await sleep(1000); }
  await r('inflight', `WOS.app.flight.running=false; return 'id '+WOS.Net.id;`);
  const inp = "{pitch:0,roll:0,yaw:0,fire:false,throttle:0.8,throttleDelta:0}";
  for (let k = 0; k < 40; k++) { await js(`(()=>{ const f=WOS.app.flight; for(let i=0;i<3;i++) f.frame(0.1,${inp},true); return 1; })()`); await sleep(150); }
  await r('state', `const f=WOS.app.flight, N=WOS.Net; const b=f.ais.filter(a=>a.netRef&&a.netRef.ai!==undefined&&a.hostile); return 'puppets '+N.puppets.size+' remote '+N.remoteT.size+' bandits '+b.length+' objs '+f.ctx.objectives.map(o=>o.text).join(';')+' hostDist '+([...N.puppets.values()][0]?Math.round([...N.puppets.values()][0].pos.distanceTo(f.plane.pos)):-1);`);
  await r('hit', `const f=WOS.app.flight; const b=f.ais.find(a=>a.netRef&&a.netRef.ai!==undefined&&a.hostile&&a.alive); if(!b) return 'none'; f.onHit(b,'aam',f.plane,b.pos.clone()); return 'sent';`);
  await sleep(3000);
  for (let k = 0; k < 10; k++) { await js(`(()=>{ const f=WOS.app.flight; for(let i=0;i<3;i++) f.frame(0.1,${inp},true); return 1; })()`); await sleep(150); }
  for (let i = 0; i < 30; i++) { if (await js("WOS.app.flight.ais.filter(a=>a.netRef&&a.netRef.ai!==undefined&&a.hostile&&a.alive).length<3")) break; await js(`(()=>{ const f=WOS.app.flight; for(let i=0;i<3;i++) f.frame(0.1,${inp},true); return 1; })()`); await sleep(700); }
  await r('after', `const f=WOS.app.flight; return 'bandits alive '+f.ais.filter(a=>a.netRef&&a.netRef.ai!==undefined&&a.hostile&&a.alive).length+' objs '+f.ctx.objectives.map(o=>o.text).join(';');`);
  await js("(()=>{ const f=WOS.app.flight; f.frame(0.016,{pitch:0,roll:0,yaw:0,fire:false,throttle:0.8,throttleDelta:0}); return 1; })()"); await sleep(1500); await shot('mp_client');
  // dogfight: wait for the new round, then hit the host twice with missiles
  for (let i = 0; i < 60; i++) { if (await js("WOS.Net.mode==='dogfight' && WOS.Net.inFlight && WOS.app.flight.ctx && WOS.app.flight.ctx.title==='Dogfight'")) break; await sleep(500); }
  await r('df', `WOS.app.flight.running=false; return 'mode '+WOS.Net.mode;`);
  for (let k = 0; k < 30; k++) { await js(`(()=>{ const f=WOS.app.flight; for(let i=0;i<3;i++) f.frame(0.1,${inp},true); return 1; })()`); await sleep(150); }
  await r('dfhit', `const f=WOS.app.flight; const p=[...WOS.Net.puppets.values()][0]; if(!p) return 'no puppet'; f.onHit(p,'aam',f.plane,p.pos.clone()); f.onHit(p,'aam',f.plane,p.pos.clone()); return 'hostile '+p.hostile;`);
  for (let k = 0; k < 60; k++) { await js(`(()=>{ const f=WOS.app.flight; for(let i=0;i<3;i++) f.frame(0.1,${inp},true); return 1; })()`); await sleep(150); }
  for (let i = 0; i < 40; i++) { if (await js('WOS.app.flight.ended')) break; await sleep(500); }
  await r('dfend', `const f=WOS.app.flight; return 'ended '+f.ended+' '+(f.result&&f.result.reason);`);
};

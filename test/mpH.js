module.exports = async ({ js, sleep, shot }) => {
  for (let i = 0; i < 240; i++) { if (await js('!!(WOS.app && WOS.app.flight && WOS.TreeLib && WOS.TreeLib.ready)')) break; await sleep(1000); }
  const r = async (n, c) => { const v = await js(`(async()=>{ try { ${c} } catch(e) { return 'ERR '+e.message+' '+(e.stack||'').split('\\n').slice(1,3).join(' | '); } })()`); console.log('H', n, v); return v; };
  await r('host', `const W=WOS; W.NETDBG=1; Object.assign(W.app.settings,{quality:'low'}); W.Net.lobby(W.app.ui); W.Net.me={name:'Hostie',ac:'F16',nation:'US'}; ${process.env.RELAY ? "await W.Net.hostRelay('127.0.0.1:47813','coop','cap'); return 'relay '+(W.Net.inet&&W.Net.inet.msg);" : "await W.Net.host('coop','cap'); return 'ips '+W.Net.ips;"}`);
  if (process.env.RELAY) { const m = await js('WOS.Net.inet && WOS.Net.inet.msg'); require('fs').writeFileSync('/tmp/room.txt', (/Room code (\w+)/.exec(m || '') || [])[1] || ''); }
  for (let i = 0; i < 60; i++) { const n = await js('Object.keys(WOS.Net.players).length'); if (n >= 2) break; await sleep(1000); }
  await r('players', `return JSON.stringify(WOS.Net.players)`);
  await shot('mp_lobby');
  await r('start', `WOS.Net.startAll(); WOS.app.flight.running=false; return 'ais '+WOS.app.flight.ais.length;`);
  const inp = "{pitch:0,roll:0,yaw:0,fire:false,throttle:0.8,throttleDelta:0}";
  for (let k = 0; k < 40; k++) { await js(`(()=>{ const f=WOS.app.flight; for(let i=0;i<3;i++) f.frame(0.1,${inp},true); return 1; })()`); await sleep(150); }
  await r('state', `const f=WOS.app.flight; return 'puppets '+WOS.Net.puppets.size+' bandits alive '+f.ais.filter(a=>a.hostile&&a.alive).length+' objs '+f.ctx.objectives.map(o=>o.text).join(';');`);
  for (let i = 0; i < 30; i++) { if (await js('WOS.app.flight.ctx.state.k > 0')) break; await js(`(()=>{ const f=WOS.app.flight; for(let i=0;i<3;i++) f.frame(0.1,${inp},true); return 1; })()`); await sleep(700); }
  await r('afterhit', `const f=WOS.app.flight; return 'bandits alive '+f.ais.filter(a=>a.hostile&&a.alive).length+' k '+f.ctx.state.k;`);
  await js("(()=>{ const f=WOS.app.flight; f.frame(0.016,{pitch:0,roll:0,yaw:0,fire:false,throttle:0.8,throttleDelta:0}); return 1; })()"); await sleep(1500); await shot('mp_host');
  // dogfight round
  await r('dogfight', `const W=WOS, f=W.app.flight; f.stop(null); W.Net.mode='dogfight'; W.Net.inFlight=false; W.Net.startAll(); W.app.flight.running=false; return 'ok';`);
  for (let k = 0; k < 30; k++) { await js(`(()=>{ const f=WOS.app.flight; for(let i=0;i<3;i++) f.frame(0.1,${inp},true); return 1; })()`); await sleep(150); }
  await r('df', `const f=WOS.app.flight; const p=[...WOS.Net.puppets.values()][0]; return 'hp '+Math.round(f.plane.health)+' crashed '+f.plane.crashed+' puppet hostile '+(p&&p.hostile)+' dist '+(p?Math.round(p.pos.distanceTo(f.plane.pos)):-1);`);
  await sleep(10000);
  for (let k = 0; k < 20; k++) { await js(`(()=>{ const f=WOS.app.flight; for(let i=0;i<3;i++) f.frame(0.1,${inp},true); return 1; })()`); await sleep(150); }
  await r('df2', `const f=WOS.app.flight; return 'hp '+Math.round(f.plane.health)+' crashed '+f.plane.crashed+' ended '+f.ended+' '+(f.result&&f.result.reason);`);
  await sleep(20000);
};

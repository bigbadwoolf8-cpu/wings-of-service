// v4 functional checks: paint shop, replay and photo mode, interdiction, maritime strike, helicopters,
// mobile SAMs, the living-war campaign, damage effects and carrier ops.
module.exports = async ({ js, sleep, shot }) => {
  for (let i = 0; i < 240; i++) { if (await js('!!(WOS.app && WOS.app.flight && WOS.TreeLib && WOS.TreeLib.ready)')) break; await sleep(1000); }
  const run = async (name, code) => { const r = await js(`(async()=>{ try { ${code} } catch(e) { return 'ERR '+e.message+' '+(e.stack||'').split('\\n').slice(1,4).join(' | '); } })()`); console.log('T', name, r); return r; };
  await js("Object.assign(WOS.app.settings,{quality:'low'}); 1");
  // paint shop
  await run('paint', `const W=WOS; W.app.settings.paint={badge:{shape:'disc',symbol:'comet',c1:'#223344',c2:'#ffcc00'},art:'Night Owl',shark:true,commander:true,slot:42,seed:17};
    W.app.ui.paintShop(()=>{}, 'F16', 'US'); await new Promise(r=>setTimeout(r,2500));
    const pv=W.app.ui.previews[0]; const lv=pv.model.userData.livery; const dt=lv.uniforms.uLvDT.value.filter(v=>v>0).length;
    return 'serial '+pv.model.userData.serial+' customDecals '+dt+' tex '+!!lv.uniforms.tLvCustom.value;`);
  await sleep(1500); await shot('v4_paint');
  // a flight helper
  const fly = async (kind, ac, nat, secs) => run('fly '+kind, `const W=WOS, f=W.app.flight, N=W.NATIONS.${nat}, a=W.AC.${ac}; W.app.ui.hide();
    const m=W.makeMission('${kind}',a,4); m.start='air'; m.startOpts={x:0,z:0,alt:3000,hdg:0};
    f.start({ac:a, insignia:N.insignia, mission:m, nation:N, branch:N.branches.airforce||Object.values(N.branches)[0], env:{tod:'noon',weather:'clear'}, onEnd:()=>{}}); f.running=false;
    const inp={pitch:0,roll:0,yaw:0,fire:false,throttle:0.8,throttleDelta:0};
    for(let i=0;i<${secs}*10;i++) f.frame(0.1,inp,true);
    const helos=f.ais.filter(x=>x.isHelo).length, ships=f.targets.filter(t=>t.warship).map(t=>Math.round(t.sea?t.sea.spd:0)).join('/');
    const cv=W.Forces.convoys[0]; const sam=(f.ctx.threats||[]).map(t=>t.mobile?'m':'f').join('');
    return 'obj '+f.ctx.objectives.map(o=>o.text).join(' ; ')+' | helos '+helos+' ships '+ships+' convoy '+(cv?Math.round(cv.dist)+'m alive '+cv.alive():'-')+' sams '+sam+' rec '+(f.rec?f.rec.frames.length:0);`);
  await fly('interdict', 'F16', 'US', 30); await js('WOS.app.flight.frame(0.016); 1');
  await run('lod', `const f=WOS.app.flight; WOS.Perf.t=0; WOS.Perf.update(f,0.1); const far=f.ais.filter(a=>a.model&&a.model.userData.lodFar).length; const pk=(f.world.parked||[]).filter(m=>m.userData.lodFar).length; return 'ais '+f.ais.length+' far '+far+' parkedFar '+pk;`); await sleep(500); await shot('v4_interdict');
  // kill the convoy lead with a direct hit and check scatter
  await run('convoyhit', `const f=WOS.app.flight; const cv=WOS.Forces.convoys[0]; const t=cv.units[0]; f.onHit(t,'bomb',f.plane,t.pos.clone()); for(let i=0;i<20;i++) f.frame(0.1,{pitch:0,roll:0,yaw:0,throttle:0.8,throttleDelta:0},true); return 'scatter '+cv.scatter+' speed '+cv.speed.toFixed(1)+' k '+f.ctx.state.k+' obj '+f.ctx.o1.text;`);
  // replay
  await run('replay', `const W=WOS, f=W.app.flight; f.finish(true,'test'); await new Promise(r=>setTimeout(r,300)); const has=W.Replay.has(f); W.Replay.start(f); for(let i=0;i<30;i++) W.Replay.frame(f,0.05); const t=f.replay?f.replay.t.toFixed(1):'-'; return 'has '+has+' playing '+!!f.replay+' t '+t+' cam '+(f.replay&&f.replay.cam);`);
  await sleep(500); await shot('v4_replay');
  await run('photo', `const W=WOS, f=W.app.flight; W.Replay.stop(f); W.Replay.photoOn(f); for(let i=0;i<10;i++) W.Replay.photoFrame(f,0.05); const on=!!f.photo; W.Replay.photoOff(f); return 'photo '+on+' hud '+f.hudHidden;`);
  await js('WOS.app.flight.stop(null); 1');
  await fly('antiship', 'FA18E', 'US', 60); await js('WOS.app.flight.frame(0.016); 1'); await sleep(500); await shot('v4_ships');
  await js('WOS.app.flight.stop(null); 1');
  await fly('deep', 'F15E', 'UK', 20);
  await run('helo', `const f=WOS.app.flight; const h=f.ais.find(x=>x.isHelo); if(!h) return 'no helo'; f.camera.position.copy(h.pos).add(new THREE.Vector3(30,12,40)); f.camera.lookAt(h.pos); f.onHit(h,'aam',f.plane,h.pos.clone()); return 'killed '+!h.alive+' extra '+JSON.stringify(f.ctx.extra);`);
  await js('WOS.app.flight.stop(null); 1');
  // campaign: a run of results that moves the front
  await run('war', `const W=WOS; const s={nation:'IN',name:'Test',assignment:{acId:'F16',base:'Home'},squadron:{missions:3,rank:1,medals:[],log:[]},log:[]};
    const c=W.Campaign.ensure(s); const out=[]; const p0=c.sectors.map(x=>x.own[0]).join('');
    for(let i=0;i<8;i++){ out.push(W.Campaign.apply(s,'interdict',{passed:true,extra:{}})); }
    const c2=s.squadron.campaign; const p1=c2.sectors.map(x=>x.own[0]).join('');
    for(let i=0;i<12;i++){ W.Campaign.apply(s,'cap',{passed:false,extra:{}}); }
    const p2=s.squadron.campaign.sectors.map(x=>x.own[0]).join('');
    return p0+' -> '+p1+' -> '+p2+' supply '+Math.round(s.squadron.campaign.supply)+' front '+Math.round(s.squadron.campaign.front)+' base '+W.Campaign.homeBase(s)+' | '+s.squadron.campaign.news.slice(0,3).join(' / ');`);
  await run('theatre', `const W=WOS; const s={nation:'RU',name:'T',assignment:{acId:'F16',base:'Home'},squadron:{missions:3,rank:1,medals:[]}}; const h=W.app.ui.theatreCard(s); return h.length+' '+/Seren/.test(h);`);
  await run('ach', `return WOS.Achv.count()+' '+Object.keys(WOS.Achv.got).join(',');`);
  await run('title', `WOS.app.ui.title(); await new Promise(r=>setTimeout(r,800)); return !!document.getElementById('mp')+' '+!!document.getElementById('ach');`); await shot('v4_title');
  await run('mplobby', `WOS.Net.lobby(WOS.app.ui); await new Promise(r=>setTimeout(r,1500)); return 'ok';`); await shot('v4_lobby');
  await run('achscr', `WOS.Net.leave(); WOS.app.ui.achievements(()=>{}); return 'ok';`); await shot('v4_ach');
};

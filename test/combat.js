// Exercises the v3.4 combat systems with forced input.
module.exports = async ({ js, sleep, shot }) => {
  for (let i = 0; i < 120; i++) { if (await js('!!(WOS.app && WOS.app.flight)')) break; await sleep(1000); }
  console.log(await js(`(()=>{
    const W=WOS, f=W.app.flight, out=[]; const N=W.NATIONS.US, b=N.branches.airforce, ac=W.AC.F16||W.AC[b.aircraft[0]];
    const inp={pitch:0,roll:0,yaw:0,fire:false,throttle:0.8,throttleDelta:0};
    const T=THREE;
    // ---- CAP: bandits, RWR, missiles, decoys
    W.CAMPAIGN=null; W.app.settings.flightModel='sim';
    let m=W.makeMission('cap',ac,6); m.start='air'; m.startOpts={x:0,z:0,alt:5000,hdg:90}; m.loadout=W.buildLoadout(ac,'cap','a2a');
    f.start({ac,insignia:N.insignia,mission:m,nation:N,branch:b,onEnd:()=>{}}); f.running=false;
    out.push('ammo srm '+f.ammo.srm+' mrm '+f.ammo.mrm+' aam '+f.ammo.aam+' fm '+f.plane.fm+' massK '+f.plane.massK.toFixed(3));
    // bring a bandit close in front
    const bd=f.ais.find(a=>a.hostile); bd.pos.copy(f.plane.pos).add(new T.Vector3(12000,0,0)); bd.hdg=270;
    for(let i=0;i<40;i++) f.frame(1/15,inp,true);
    out.push('rwr '+JSON.stringify(f.rwr.map(c=>c.sym+':'+c.st)));
    f.lockTarget=bd; f.weaponSel='aam'; f.aamKind='mrm';
    for(let i=0;i<40;i++) f.frame(1/15,inp,true);
    out.push('lockT '+f.lockT.toFixed(2)+' radarOn '+f.radarOn);
    f.fireSelected(); out.push('missiles '+f.weapons.missiles.length+' kind '+(f.weapons.missiles[0]&&f.weapons.missiles[0].kind));
    for(let i=0;i<120;i++) f.frame(1/15,inp,true);
    out.push('bandit alive '+bd.alive+' cm '+bd.cm+' decoys '+f.decoys.length+' hostile msl '+f.weapons.missiles.filter(x=>x.hostile).length);
    // decoys from player
    W.EW.dropDecoys(f,f.plane,'both'); out.push('player cm '+JSON.stringify(f.cm)+' decoys '+f.decoys.length);
    // damage
    W.Damage.hit(f,'missile'); out.push('health '+f.plane.health.toFixed(0)+' cautions '+JSON.stringify(W.Damage.cautions(f.plane)));
    f.plane.sys.fire=1; W.Damage.fireHandle(f); for(let i=0;i<60;i++) f.frame(1/15,inp,true); out.push('after handle fire '+f.plane.sys.fire+' engOut '+f.plane.sys.engOut+' thrust '+W.sysFactors(f.plane).thrust);
    // G-LOC
    f.plane.gLoad=11; f.phys.s=0.98; f.plane.onGround=false; W.Physio.update(f,0.5); out.push('gloc '+f.phys.loc.toFixed(1)+' blocks '+W.Physio.blocksInput(f));
    // comms
    W.Comms.open(f); out.push('comms open '+f.comms.open); W.Comms.choose(f,7); out.push('picture said; menu '+f.comms.open);
    if (f.ctx.wingmen) { f.ctx.wingmen.spawn(); ['cover','hold','sead','engage','form'].forEach(c=>f.ctx.wingmen.command(c)); for(let i=0;i<30;i++) f.frame(1/15,inp,true); out.push('wingmen mode '+f.ctx.wingmen.mode); }
    f.stop(null);
    // ---- deep strike walk-through
    W.app.settings.flightModel='arcade';
    const sac=W.AC.F15E||W.AC.F16; m=W.makeMission('deep',sac,4); m.start='air'; m.startOpts={x:0,z:0,alt:3000,hdg:0}; m.loadout=W.buildLoadout(sac,'deep','strike',true);
    f.start({ac:sac,insignia:N.insignia,mission:m,nation:N,branch:b,onEnd:()=>{}}); f.running=false;
    const S=f.ctx.state, P=f.plane;
    out.push('deep fuel '+P.fuel.toFixed(2)+' bombs '+f.ammo.bombs+' threats '+f.ctx.threats.length+' battle '+(!!f.ctx.battle));
    P.fuel=0.95; for(let i=0;i<5;i++) f.frame(1/15,inp,true); out.push('o1 '+f.ctx.o1.done);
    const go=p=>{ P.pos.set(p.x, W.terrainHeight(p.x,p.z)+80, p.z); for(let i=0;i<8;i++) f.frame(1/15,inp,true); };
    go(S.wp.push); go(S.wp.low1); go(S.wp.low2); go(S.wp.ip);
    out.push('phase '+S.phase+' o2 '+f.ctx.o2.done);
    f.ctx.battle.enemy.forEach(e=>f.onHit(e,'bomb',null,e.pos)); f.ctx.battle.enemy.forEach(e=>f.onHit(e,'bomb',null,e.pos));
    for(let i=0;i<8;i++) f.frame(1/15,inp,true);
    out.push('kills '+S.k+'/'+S.n+' o3 '+f.ctx.o3.done+' interceptors '+f.ais.filter(a=>a.hostile).length);
    go(S.wp.egress); out.push('o4 '+f.ctx.o4.done);
    f.stop(null);
    // ---- campaign
    const s={squadron:{missions:0,xp:0,rank:0,scores:[],medals:[],board:null,history:[],transitions:0},nation:'US',branch:'airforce',log:[],assignment:{acId:sac.id}};
    W.Campaign.ensure(s); const msg=W.Campaign.apply(s,'deep',{passed:true,extra:{samKills:2}}); out.push('campaign: '+msg);
    out.push('board '+JSON.stringify(W.Career.missionBoard(s).map(x=>x.kind)));
    return out.join('\\n');
  })()`));
  console.log('done');
};

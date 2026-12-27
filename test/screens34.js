module.exports = async ({ js, sleep, shot }) => {
  for (let i = 0; i < 120; i++) { if (await js('!!(WOS.app && WOS.app.flight)')) break; await sleep(1000); }
  await js(`WOS.app.ui.title(); 1`); await sleep(1500); await shot('t_warm');
  console.log(await js(`(()=>{ const W=WOS; const ac=W.AC.F15E?'F15E':'F16';
    const s={slot:3,name:'Test Pilot',callsign:'Viper',nation:'US',branch:'airforce',status:'squadron',log:[],crashes:0,assignment:{acId:ac,squadron:'101st Strike Squadron',base:'Northgate Field'},squadron:{missions:4,xp:0,rank:0,scores:[70],medals:[],board:null,history:[],transitions:0},traits:{}};
    window._s=s; W.app.ui.briefMission(s,{kind:'deep',lvl:4}); return 'brief '+ac; })()`));
  await sleep(1500); await shot('t_brief');
  await js(`window.scrollTo(0,0); (document.querySelector('.brief')||document.body).scrollTop=400; 1`); await sleep(300); await shot('t_brief2');
  console.log(await js(`(()=>{ const W=WOS, f=W.app.flight, N=W.NATIONS.US, b=N.branches.airforce, ac=W.AC.F16; W.app.ui.hide();
    W.CAMPAIGN=null; const m=W.makeMission('cap',ac,6); m.start='air'; m.startOpts={x:0,z:0,alt:4000,hdg:90}; m.loadout=W.buildLoadout(ac,'cap','a2a');
    f.start({ac, insignia:N.insignia, mission:m, nation:N, branch:b, env:{tod:'morning',weather:'storm'}, onEnd:()=>{}}); f.running=false;
    const T=THREE, inp={pitch:0,roll:0,yaw:0,fire:false,throttle:0.8,throttleDelta:0};
    f.ais.filter(a=>a.hostile).forEach((a,i)=>{ a.pos.copy(f.plane.pos).add(new T.Vector3(15000,300,(i-1)*3000)); a.hdg=270; });
    for(let i=0;i<30;i++) f.frame(1/15,inp);
    W.Damage.hit(f,'missile'); f.plane.sys.fire=1; W.Comms.open(f);
    for(let i=0;i<4;i++) f.frame(1/15,inp);
    return 'cap rwr '+f.rwr.length; })()`));
  await sleep(400); await shot('t_hud');
  console.log(await js(`(()=>{ const W=WOS, f=W.app.flight; W.Comms.close(f); f.camMode=1; const inp={pitch:0,roll:0,yaw:0,fire:false,throttle:0.8,throttleDelta:0};
    f.plane.pos.y=1500; for(let i=0;i<12;i++) f.frame(1/15,inp); const ud=f.plane.model.userData; return 'pit gen '+!!(ud.genPit&&ud.genPit.visible)+' live '+!!(ud.genPit&&ud.genPit.userData.pit)+' model pit '+!!ud.cockpit; })()`));
  await sleep(400); await shot('t_pit');
  console.log(await js(`(()=>{ const W=WOS, f=W.app.flight, inp={pitch:0,roll:0,yaw:0,fire:false,throttle:0.8,throttleDelta:0};
    W.app.input.look={yaw:0,pitch:-0.45}; for(let i=0;i<4;i++) f.frame(1/15,inp); return 'look down'; })()`));
  await sleep(300); await shot('t_pit_down');
  console.log(await js(`(()=>{ const W=WOS, f=W.app.flight; f.stop(null); return 'stopped'; })()`));
  console.log('done');
};

module.exports = async ({ js, sleep, shot }) => {
  for (let i = 0; i < 240; i++) { if (await js('!!(WOS.app && WOS.app.flight && WOS.TreeLib && WOS.TreeLib.ready)')) break; await sleep(1000); }
  for (const [id, nat, br, tod] of [['FA18E', 'US', 'navy', 'noon'], ['SU35S', 'RU', 'airforce', 'night']]) {
    console.log('G', id, await js(`(()=>{ try { const W=WOS, f=W.app.flight, N=W.NATIONS.${nat}, ac=W.AC.${id}; W.app.ui.hide(); Object.assign(W.app.settings,{quality:'low'});
      const m=W.makeMission('cap',ac,1); m.start='air'; m.startOpts={x:0,z:0,alt:2000,hdg:0};
      f.start({ac, insignia:N.insignia, mission:m, nation:N, branch:N.branches.${br}, env:{tod:'${tod}',weather:'clear'}, onEnd:()=>{}}); f.running=false;
      const inp={pitch:0,roll:0,yaw:0,fire:false,throttle:0.8,throttleDelta:0}; for(let i=0;i<3;i++) f.frame(1/30,inp);
      const lv=f.plane.model.userData.livery; const ais=(f.ais||[]).map(a=>a.model&&a.model.userData.serial).join(',');
      return 'serial '+f.plane.model.userData.serial+' navy '+lv.navy+' low '+lv.low+' ais '+ais; } catch(e) { return 'ERR '+e.message+e.stack; } })()`));
    await js('WOS.app.flight.stop(null); 1');
  }
};

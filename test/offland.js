module.exports = async ({ js, sleep }) => {
  for (let i = 0; i < 240; i++) { if (await js('!!(WOS.app && WOS.app.flight && WOS.TreeLib && WOS.TreeLib.ready)')) break; await sleep(1000); }
  for (const [id, sink, kv] of [['F16', 1.4, 1.25], ['C130J', 1.2, 1.2], ['F16', 5, 1.25], ['F16', 1.4, 2.0]]) {
    console.log('L', id, sink, kv, await js(`(()=>{ try { const W=WOS, f=W.app.flight, N=W.NATIONS.US, ac=W.AC.${id}; W.app.ui.hide();
      // a flat spot of open ground: search near (60 km, 20 km)
      const A=W.AIRFIELDS.find(a=>a.added); const best={x:A.x-150, z:A.z+300, h:A.elev, s:0};
      const m=W.makeMission('cap',ac,1); m.start='air'; m.startOpts={x:best.x,z:best.z+400,alt:best.h+30,hdg:0};
      let ended=null; f.start({ac, insignia:N.insignia, mission:m, nation:N, branch:N.branches.airforce, env:{tod:'noon',weather:'clear'}, onEnd:(r)=>{ ended=r; }}); f.running=false;
      const P=f.plane; P.gear=true; P.flaps=1; P.pos.set(best.x, W.terrainHeight(best.x,best.z+400)+P.gearH+1.2, best.z+400); P.setAttitude(0,6,0); P.vel.set(0,-${sink},-ac.vs*${kv}); P.throttle=0.2; P.spool=0.2;
      let t=0, landed=false; for(let i=0;i<1200 && !P.crashed;i++){ f.frame(1/60,{pitch:0,roll:0,yaw:0,fire:false,throttle:null,throttleDelta:0,brake:true},true); P.brake=true; if(P.onGround && !landed) { landed=true; P._tdv=P.V; } if(landed && P.V<3) break; }
      return 'flat '+best.s.toFixed(1)+' landed '+landed+' crashed '+!!P.crashed+' reason '+(P.crashReason||P.crashMsg||'')+' V '+P.V.toFixed(1)+' tdV '+(P._tdv||0).toFixed(1)+' ev '+P.events.slice(-3).map(e=>e.type).join(',')+' surf '+(P.surface&&P.surface.type); } catch(e) { return 'ERR '+e.message+' '+e.stack; } })()`));
  }
};

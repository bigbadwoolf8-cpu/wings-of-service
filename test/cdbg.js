module.exports = async ({ js, sleep }) => {
  for (let i = 0; i < 120; i++) { if (await js('!!(WOS.app && WOS.app.flight)')) break; await sleep(1000); }
  console.log('CD', await js(`(()=>{ const W=WOS, f=W.app.flight, N=W.NATIONS.US, ac=W.AC.T38, b=W.app.ui.pickBranch(N,ac); const m=W.freeRoamMission('air',ac,b);
    f.start({ac, insignia:N.insignia, mission:m, nation:N, branch:b, free:true, env:{tod:'noon',weather:'cloudy'}, onEnd:()=>{}}); f.running=false;
    const C=f.world.clouds; const p=C.puffs.slice().sort((a,b)=>b.s-a.s)[0];
    const P=f.plane; P.pos.set(p.x,p.y,p.z); const d0=C.densityAt(P.pos);
    const inp={pitch:0,roll:0,yaw:0,fire:false,throttle:null,throttleDelta:0}; for(let i=0;i<5;i++) f.frame(1/30,inp);
    return 'n='+C.puffs.length+' cover='+C.cover+' p='+[p.x,p.y,p.z,p.s].map(Math.round)+' d0='+d0.toFixed(2)+' after='+(f.cdPlane||0).toFixed(2)+' cam='+(f.cdCam||0).toFixed(2)+' pos='+P.pos.toArray().map(Math.round)+' wx='+f.world.atm.weatherKey; })()`));
};

// drives a sortie through take-off, departure, recovery and landing and prints the radio calls
module.exports = async ({ js, sleep }) => {
  for (let i = 0; i < 120; i++) { if (await js('!!(WOS.app && WOS.app.flight)')) break; await sleep(1000); }
  console.log(await js(`(()=>{ const W=WOS, f=W.app.flight, N=W.NATIONS.US, b=N.branches.airforce; const log=[];
    const m=W.SYLLABUS.find(x=>x.id==='NAV'); W.app.ui.hide();
    f.start({ac:W.AC.T6A, insignia:N.insignia, mission:m, nation:N, branch:b, training:true, onEnd:()=>{}}); f.running=false;
    const orig=f.hud.message.bind(f.hud); f.hud.message=(t,c,d)=>{ log.push(f.missionTime.toFixed(0)+' '+t); orig(t,c,d); };
    const inp={pitch:0,roll:0,yaw:0,fire:false,throttle:null,throttleDelta:0}; const P=f.plane, R=W.RUNWAY;
    const fly=(n,setup)=>{ for(let i=0;i<n;i++){ if(setup) setup(i); f.frame(1/10,inp,true); P.crashed=false; f.ended=false; } };
    fly(80);
    // airborne climb out
    P.onGround=false; P.pos.set(0,R.elev+80,-2000); P.setAttitude(0,5,0); P.vel.set(0,10,-70); P.gear=false; fly(10);
    P.pos.set(0,R.elev+600,-6000); fly(80);
    P.pos.set(0,1500,-35000); fly(40);
    // inbound from 20 km south-west, descending
    f.atc.t=200; P.pos.set(-8000,1200,20000); P.setAttitude(20,-3,0); P.vel.set(25,-5,-70); fly(40);
    P.pos.set(-2000,900,9000); fly(60);
    // final
    P.pos.set(0,R.elev+250,R.south+3500); P.setAttitude(0,-3,0); P.vel.set(0,-4,-60); P.gear=true; fly(30);
    // landed
    P.onGround=true; P.pos.set(0,R.elev+P.gearH,R.south-600); P.vel.set(0,0,-15); fly(30);
    return log.filter(l=>/TOWER|DEPART|APPROACH|CONTROL|YOU:|INSTRUCTOR: (Listen|Good)/.test(l)).join('\\n')+'\\ntraffic='+f.atc.traffic.length; })()`));
};

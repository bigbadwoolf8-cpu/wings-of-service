const fs = require('fs');
module.exports = async ({ js, sleep }) => {
  for (let i = 0; i < 240; i++) { if (await js('!!(WOS.app && WOS.app.flight && WOS.TreeLib && WOS.TreeLib.ready)')) break; await sleep(1000); }
  const ids = process.env.IDS ? process.env.IDS.split(',') : await js('Object.keys(WOS.AC)');
  const out = [];
  for (const id of ids) {
    const r = await js(`(()=>{ try { const W=WOS, f=W.app.flight, N=W.NATIONS.US, ac=W.AC['${id}']; W.app.ui.hide();
      const m=W.makeMission('cap',ac,1); m.start='air'; m.startOpts={x:-200000,z:-140000,alt:3000,hdg:0};
      f.start({ac, insignia:N.insignia, mission:m, nation:N, branch:N.branches.airforce, env:{tod:'noon',weather:'clear'}, onEnd:()=>{}}); f.running=false;
      const P=f.plane; const sp=W.SPEEDS['${id}'];
      const fly=(alt,v)=>{ P.pos.set(-200000,alt,-140000); P.sweepMode='aft'; P.gear=false; P.flaps=0; P.setAttitude(0,0,0); P.vel.copy(P.fwd).multiplyScalar(v); P.throttle=1; P.spool=1; P.fuel=0.55; P.massK=1; P.dragK=0; P._sf=null; P.health=100; P.crashed=false;
        for(let i=0;i<150*30;i++){ const pt=Math.max(-1,Math.min(1,(alt-P.pos.y)*0.0015-P.vel.y*0.025)); f.frame(1/30,{pitch:pt,roll:0,yaw:0,fire:false,throttle:null,throttleDelta:0},true); P.throttle=1; P.fuel=0.55; if(P.crashed) return -1; }
        return P.V; };
      const h2=sp[2], a2=W.speedOfSound(h2), V2=sp[1]<4?sp[1]*a2:sp[1]/3.6, V1=sp[0]/3.6;
      const a1=fly(150,V1*0.95),b1=fly(150,V1*1.05),a=fly(h2,V2*0.95),b=fly(h2,V2*1.05); const s1=(a1+b1)/2,s2=(a+b)/2;
      return JSON.stringify({sw:P.sweep,swF:P.swF,swD:P.swDrag,w:P.wave(P.mach),M:P.mach,mode:P.sweepMode,k0:P.k0,mk:P.mK,thr:P.thrustAccel(Math.exp(-P.pos.y/8500),P.V)})+' '+[V1*3.6, s1*3.6, a1*3.6,b1*3.6, V2*3.6, s2*3.6, a*3.6,b*3.6, V2/a2, s2/a2, P.lapse, P.waveC].map(v=>+v.toFixed(2)).join(' ');
    } catch(e) { return 'ERR '+e.message; } })()`);
    console.log('S', id, r); out.push(id + ' ' + r);
  }
  fs.writeFileSync('/tmp/speeds.txt', out.join('\n'));
};

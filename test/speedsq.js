const fs = require('fs');
module.exports = async ({ js, sleep }) => {
  for (let i = 0; i < 240; i++) { if (await js('!!(WOS.app && WOS.app.flight && WOS.TreeLib && WOS.TreeLib.ready)')) break; await sleep(1000); }
  const r = await js(`(()=>{ const W=WOS, out=[]; for (const id of Object.keys(W.AC)) { try { const ac=W.AC[id];
      let model; try { model=W.buildAircraft(ac,'aur'); } catch(e) { model=new THREE.Group(); }
      const P=new W.Plane(ac, model); P.fuel=0.55; P.spool=1; P.throttle=1; P.sweep=model.userData.sweepCfg?model.userData.sweepCfg.max:undefined;
      const kiK = model.userData.sweepCfg ? 1.35 : 1;
      const net=(h,V)=>{ const sg=Math.exp(-h/8500), M=V/W.speedOfSound(h); return P.thrustAccel(sg,V) - (P.k0*sg*V*V*P.wave(M) + P.Ki*kiK*96.2/(sg*V*V+1)); };
      const top=h=>{ P.pos.y=h; let V=h>2000?0.55*V2:Math.max(30,ac.vs*1.3); while(V<1500 && net(h,V)<=0) V+=1; while(V<1500 && net(h,V)>0) V+=1; return V; };
      const sp=W.SPEEDS[id], h2=sp[2], a2=W.speedOfSound(h2), V2=sp[1]<4?sp[1]*a2:sp[1]/3.6;
      const t1=top(150), t2=top(h2);
      out.push([id, sp[0], Math.round(t1*3.6), Math.round(V2*3.6), Math.round(t2*3.6), (V2/a2).toFixed(2), (t2/a2).toFixed(2), P.lapse.toFixed(2), (P.waveC||0).toFixed(2), (P.mcrit||0).toFixed(2)].join(' '));
    } catch(e) { out.push(id+' ERR '+e.message); } } return out.join('\\n'); })()`);
  fs.writeFileSync('/tmp/speedsq.txt', r); console.log('done');
};

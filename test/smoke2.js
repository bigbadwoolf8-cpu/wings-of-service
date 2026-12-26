// Free roam (every start) and developer-mode pairings for a few simulated seconds each
module.exports = async ({ js, sleep }) => {
  for (let i = 0; i < 120; i++) { if (await js('!!(WOS.app && WOS.app.flight)')) break; await sleep(1000); }
  console.log(await js(`(()=>{
    const W=WOS, f=W.app.flight, out=[]; let n=0;
    const inp={pitch:0,roll:0,yaw:0,fire:false,throttle:null,throttleDelta:0};
    const run=(label,o)=>{ n++; let err=null;
      try { f.start(Object.assign({onEnd:()=>{}}, o)); f.running=false;
        if (f.catReady) { f.plane.throttle=1; f.catReady=false; f.plane.launchCat(o.ac.vs*1.25+8); }
        if (f.deckRunReady) { f.plane.throttle=1; f.deckRunReady=false; f.plane.holdBrake=false; }
        for(let i=0;i<60;i++){ f.frame(1/15, inp, true); if(f.ended) break; }
        f.camMode=1; f.updateCamera(0.05,true); f.cloudEffects(0.05); f.camMode=0; f.updateCamera(0.05,true); if (f.ammo.aam>0) { const p=f.hideStore('aam'); f.weapons.fireMissile(f.plane,null,undefined,p); } if (f.ammo.bombs>0) { const p=f.hideStore('bomb'); f.weapons.dropBomb(f.plane,null,false,p); } for(let i=0;i<10;i++) f.frame(1/15, inp, true);
        f.camMode=1; f.updateCamera(0.05,true); f.camMode=0; f.updateCamera(0.05,true);
      } catch(x){ err=x.stack.split('\\n').slice(0,3).join(' | '); }
      if (err || f.plane.crashed || f.ended) out.push(label+': '+(err||('crashed '+f.plane.crashReason+' ended '+f.ended)));
      try { f.stop(null); } catch(x){ out.push('STOP '+x.message); } };
    const starts=['runway','air','low','high','carrier'].concat((W.AIRFIELDS||[]).map((a,i)=>'field'+i));
    const acs=['T6A','PREFECT','F22','SU57','FA18E','SU33','C17','F35B','SR71','MIG29K'];
    const N=W.NATIONS.US; const ui=W.app.ui;
    for (const id of acs) for (const s of starts) { const ac=W.AC[id]; if(!ac) { out.push('no ac '+id); continue; } const b=ui.pickBranch(N,ac); if (s==='carrier' && !ac.carrier) continue; const m=W.freeRoamMission(s,ac,b); run('free '+id+' '+s,{ac,insignia:N.insignia,mission:m,nation:N,branch:b,env:{tod:'night',weather:'cloudy'},free:true}); }
    // developer: odd pairings
    const pairs=[['F22','S:FAM1'],['C17','S:BFM'],['T6A','G:cap'],['B2','S:RINGS'],['SU57','G:strike'],['FA18E','S:CQ'],['TYPHOON','S:AEROS'],['RAFALE','G:recon']];
    for (const [id,ms] of pairs) { const ac=W.AC[id]; if(!ac){out.push('no ac '+id);continue;} const nat=W.NATIONS[id==='SU57'?'RU':'US']; let b=ui.pickBranch(nat,ac), m, tr=false;
      if (ms[0]==='S') { m=W.SYLLABUS.find(x=>x.id===ms.slice(2)); tr=true; if (m.branch) b=nat.branches[m.branch]||b; } else { m=W.makeMission(ms.slice(2),ac,4); m.start=W.resolveStart(m,ac,b); }
      run('dev '+id+' '+ms,{ac,insignia:nat.insignia,mission:m,nation:nat,branch:b,training:tr,dev:true}); }
    return (out.length?out.join('\\n'):'all ok')+' ('+n+' runs) airfields='+JSON.stringify((W.AIRFIELDS||[]).map(a=>[a.name,a.x,a.z,a.elev]));
  })()`));
};

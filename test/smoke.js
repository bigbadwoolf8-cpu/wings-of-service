// Starts every training exercise and every squadron mission type for a few simulated seconds.
module.exports = async ({ js, sleep }) => {
  for (let i = 0; i < 120; i++) { if (await js('!!(WOS.app && WOS.app.flight)')) break; await sleep(1000); }
  console.log(await js(`(()=>{
    const W=WOS, f=W.app.flight, out=[]; let n=0;
    const inp={pitch:0,roll:0,yaw:0,fire:false,throttle:null,throttleDelta:0};
    const run=(nid,bid,m,ac,training)=>{ n++; const N=W.NATIONS[nid], b=N.branches[bid]; let err=null;
      try { W.app.settings.flightModel = n%2?'sim':'arcade'; f.start({ac, insignia:N.insignia, mission:m, nation:N, branch:b, training, onEnd:()=>{}}); f.running=false;
        if (f.catReady) { f.plane.throttle=1; f.catReady=false; f.plane.launchCat(ac.vs*1.25+8); }
        if (f.deckRunReady) { f.plane.throttle=1; f.deckRunReady=false; f.plane.holdBrake=false; }
        for(let i=0;i<60;i++){ f.frame(1/15, inp, true); if(f.ended) break; } } catch(x){ err=x.stack.split('\\n').slice(0,3).join(' | '); }
      if (err || f.plane.crashed || f.ended) out.push(nid+' '+bid+' '+(m.id||m.kind)+' '+ac.id+': '+(err||('crashed '+f.plane.crashReason+' ended '+f.ended)));
      try { f.stop(null); } catch(x){ out.push('STOP '+x.message); } };
    for (const nid of Object.keys(W.NATIONS)) for (const bid of ${process.env.BR ? "['" + process.env.BR + "']" : "['navy','airforce']"}) { const b=W.NATIONS[nid].branches[bid];
      for (const e of W.syllabusFor(b)) run(nid,bid,W.SYLLABUS.find(x=>x.id===e.id),W.AC[W.exerciseAircraft(e.id,b,W.NATIONS[nid])],true);
      for (const id of b.aircraft) { const ac=W.AC[id]; for (const k of new Set(W.missionsForAircraft(ac))) { const m=W.makeMission(k,ac,3); m.start=W.resolveStart(m,ac,b); const lid=W.defaultLoadoutId(ac,k); if(lid) m.loadout=W.buildLoadout(ac,k,lid,true); run(nid,bid,m,ac,false); } } }
    console.log('done-inner'); return (out.length?out.join('\\n'):'all ok')+' ('+n+' runs)';
  })()`));
};

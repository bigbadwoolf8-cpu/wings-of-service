module.exports = async ({ js, sleep }) => {
  for (let i = 0; i < 240; i++) { if (await js('!!(WOS.app && WOS.app.flight && WOS.TreeLib && WOS.TreeLib.ready)')) break; await sleep(1000); }
  console.log('PF', await js(`(()=>{ try { const W=WOS, f=W.app.flight, N=W.NATIONS.US, ac=W.AC.F16; W.app.ui.hide(); Object.assign(W.app.settings,{quality:'high'});
    const m=W.makeMission('${process.env.MIS||'cap'}',ac,1); m.start='air'; m.startOpts={x:0,z:0,alt:1500,hdg:0};
    f.start({ac, insignia:N.insignia, mission:m, nation:N, branch:N.branches.airforce, env:{tod:'noon',weather:'clear'}, onEnd:()=>{}}); f.running=false;
    const inp={pitch:0,roll:0,yaw:0,fire:false,throttle:0.8,throttleDelta:0};
    for(let i=0;i<60;i++) f.frame(1/30,inp,true);
    // wrap world sub-systems to time them
    const tm={}; const wrap=(o,k,name)=>{ const fn=o[k]; if(!fn) return; o[k]=function(){ const t=performance.now(); const r=fn.apply(this,arguments); tm[name]=(tm[name]||0)+performance.now()-t; return r; }; };
    const w=f.world; ['terrain','decor','trees','towns','cities','clouds','atm','cityLights','near'].forEach(n=>{ if(w[n]&&w[n].update) wrap(w[n],'update',n); });
    wrap(w,'update','world.update'); if(f.ais) f.ais.forEach((a,i)=>{ wrap(a,'step','ai'); wrap(a,'update','aiUpd'); });
    wrap(f.plane,'update','plane'); if(W.Combat) wrap(W.Combat,'update','combat'); if(f.hud) wrap(f.hud,'draw','hud'); if(W.FX) wrap(W.FX,'update','fx');
    const t0=performance.now(); for(let i=0;i<150;i++) f.frame(1/30,inp,true); const tf=(performance.now()-t0)/150;
    const R=f.renderer; R.info.autoReset=false; R.info.reset(); const t1=performance.now(); for(let i=0;i<5;i++) f.frame(1/30,inp,false); const tr=(performance.now()-t1)/5; const ci=R.info.render.calls/5, tri=R.info.render.triangles/5; R.info.autoReset=true; const progs=R.info.programs.length;
    return 'calls '+ci+' tris '+(tri/1e6).toFixed(2)+'M progs '+progs+' phys '+tf.toFixed(2)+'ms render '+tr.toFixed(1)+'ms ais '+(f.ais||[]).length+' '+Object.entries(tm).map(([k,v])=>k+':'+(v/170).toFixed(2)).join(' '); } catch(e) { return 'ERR '+e.message+e.stack; } })()`));
};

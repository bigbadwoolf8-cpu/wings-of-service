module.exports = async ({ js, sleep, shot }) => {
  for (let i = 0; i < 180; i++) { if (await js('!!(WOS.app && WOS.app.flight) && (!document.getElementById("loading") || document.getElementById("loading").style.display==="none" || document.getElementById("loading").classList.contains("hidden") || !document.getElementById("loading").offsetParent)')) break; await sleep(1000); }
  await sleep(2000);
  const fly = async (name, o) => {
    console.log(name, await js(`(()=>{ const W=WOS, f=W.app.flight, N=W.NATIONS.US, ac=W.AC.${o.ac||'F16'}; W.app.ui.hide();
      Object.assign(W.app.settings, {quality:'high', godRays:'low'});
      const m=W.makeMission('${o.kind||'cap'}',ac,1); m.start='${o.start||'air'}'; m.startOpts={x:${o.x||0},z:${o.z||0},alt:${o.alt||600},hdg:${o.hdg||0}};
      f.start({ac, insignia:N.insignia, mission:m, nation:N, branch:N.branches.${o.branch||'airforce'}, env:{tod:'morning',weather:'${o.wx||'cloudy'}'}, onEnd:()=>{}}); f.running=false;
      f.world.setTime(${o.h||9}); f.world.setWeather('${o.wx||'cloudy'}');
      const inp={pitch:0,roll:0,yaw:0,fire:false,throttle:0.8,throttleDelta:0};
      for(let i=0;i<6;i++) f.frame(1/30,inp);
      ${o.post||''}
      return 'ok ' + (${o.ret||'""'}); })()`));
    await sleep(500); await shot(name);
    if (!o.keep) await js(`WOS.app.flight.stop(null); 1`);
  };
  await fly('w_warm', { alt: 900, h: 10, wx: 'clear' });
  await sleep(40000);
  await fly('p_rain', { alt: 900, h: 10, wx: 'rain', post: "f.camMode=1; f.snapCamera(); for(let i=0;i<4;i++) f.frame(1/30,inp);", keep: true });
  console.log('BIS', await js(`(()=>{ try { const W=WOS,f=W.app.flight; const inp={pitch:0,roll:0,yaw:0,fire:false,throttle:0.8,throttleDelta:0};
    f.world.setWeather('clear'); for(let i=0;i<4;i++) f.frame(1/30,inp);
    const gl=f.renderer.getContext(); const px=new Uint8Array(4);
    const samp=()=>{ f.frame(1/30,inp); let s=0; for(const [x,y] of [[0.5,0.7],[0.3,0.6],[0.7,0.8],[0.5,0.3]]){ gl.readPixels(Math.floor(gl.drawingBufferWidth*x),Math.floor(gl.drawingBufferHeight*y),1,1,gl.RGBA,gl.UNSIGNED_BYTE,px); s+=px[0]+px[1]+px[2]; } return s; };
    const out=['base '+samp()+' '+samp()];
    const S=f.settings; const all=()=>{S.volClouds='on';S.bloom=true;S.motionBlur=true;S.fog=true;S.reflections=true;};
    for (const [k,v] of [['volClouds','off'],['bloom',false],['motionBlur',false],['fog',false],['reflections',false]]) { all(); S[k]=v; out.push(k+' '+samp()+' '+samp()); }
    all(); S.volClouds='off';S.bloom=false;S.motionBlur=false;S.fog=false;S.reflections=false; out.push('none '+samp()+' '+samp()+' '+samp());
    out.push('cam near '+f.camera.near+' far '+f.camera.far+' kids '+f.camera.children.length+' mb '+(f.post.mbK||0));
    return out.join(' | '); } catch(e) { return 'ERR '+e.message; } })()`));
  await shot('p_end');
  console.log('done');
};

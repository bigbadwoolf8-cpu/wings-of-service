module.exports = async ({ js, sleep, shot }) => {
  for (let i = 0; i < 240; i++) { if (await js('!!(WOS.app && WOS.app.flight && WOS.GLTF && Object.keys(WOS.GLTF).length >= 30)')) break; await sleep(1000); }
  await sleep(2000);
  const ID = process.env.AC || 'F15E', Q = process.env.Q || 'medium';
  let t1 = Date.now();
  console.log('START', await js(`(()=>{ try { const W=WOS, f=W.app.flight, N=W.NATIONS.US, ac=W.AC.${ID}; W.app.ui.hide(); Object.assign(W.app.settings,{quality:'${Q}'});
    const m=W.makeMission('cap',ac,1); m.start='air'; m.startOpts={x:3000,z:4000,alt:3000,hdg:0};
    f.start({ac, insignia:N.insignia, mission:m, nation:N, branch:N.branches.airforce, env:{tod:'noon',weather:'clear'}, onEnd:()=>{}}); f.running=false; f.world.setTime(11);
    const P=f.plane; P.setAttitude(0,0,0); P.vel.copy(P.fwd).multiplyScalar(160); P.throttle=0.7; P.spool=0.7; f.camMode=0; f.snapCamera();
    for(let i=0;i<4;i++) f.frame(1/60,{pitch:0,roll:0,yaw:0,fire:false,throttle:null,throttleDelta:0}); return 1; } catch(e) { return 'ERR '+e.message+' '+e.stack; } })()`), Date.now() - t1);
  const step = async (n, code, frames) => { const t0 = Date.now(); const r = await js(`(()=>{ try { const f=WOS.app.flight; const P=f.plane; ${code || ''};
    for(let i=0;i<${frames || 3};i++) { f.frame(1/60,{pitch:0,roll:0,yaw:0,fire:false,throttle:null,throttleDelta:0}); P.crashed=false; }
    const a=f.world.atm; if(a) a.exposure=a.exposureTarget;
    const tn=WOS._treeNear; let ni=0; if(tn&&tn.meshes) tn.meshes.forEach(ms=>ni+=ms[0].count);
    return 'agl '+(P.pos.y-WOS.terrainHeight(P.pos.x,P.pos.z)).toFixed(0)+' near='+ni+' tris='+(tn&&tn.drawn)+' uNear='+WOS.TreeLib.uNear.value.toFixed(0); } catch(e) { return 'ERR '+e.message+' '+e.stack.split(String.fromCharCode(10))[1]; } })()`);
    console.log('S', n, r, (Date.now() - t0) + 'ms'); await sleep(400); await shot(n); };
  const lowAt = h => `P.pos.y = Math.max(0, WOS.terrainHeight(P.pos.x,P.pos.z)) + ${h}; P.vel.set(0,0,-150); P.setAttitude(0,-4,0); f.snapCamera();`;
  const atl = await js(`(()=>{ try { const L=WOS.TreeLib, rt=L.atlasRT, r=WOS.app.flight.renderer; const w=rt.width,h=rt.height; const px=new Uint8Array(w*h*4); r.readRenderTargetPixels(rt,0,0,w,h,px);
    const c=document.createElement('canvas'); c.width=w; c.height=h; const x=c.getContext('2d'); const id=x.createImageData(w,h);
    for(let y=0;y<h;y++) for(let i=0;i<w*4;i++) id.data[(h-1-y)*w*4+i]=px[y*w*4+i];
    for(let i=0;i<w*h;i++){ const a=id.data[i*4+3]; if(a<10){ id.data[i*4]=255; id.data[i*4+1]=0; id.data[i*4+2]=255; } id.data[i*4+3]=255; }
    x.putImageData(id,0,0); return c.toDataURL('image/png'); } catch(e) { return 'ERR '+e.message; } })()`);
  if (atl && atl.startsWith('data:')) require('fs').writeFileSync(__dirname + '/shots/atlas.png', Buffer.from(atl.split(',')[1], 'base64')); else console.log('ATL', atl);
  await step('t_low1', lowAt(60) + 'f.camMode=0', 3);
  await step('t_low1b', '', 1);
  await step('t_low2', lowAt(25) + 'f.camMode=1; f.snapCamera();', 3);
  await step('t_low2b', '', 1);
  await step('t_mid', lowAt(400) + 'f.camMode=0; f.snapCamera();', 3);
  await step('t_midb', '', 1);
  await step('ab1', "P.pos.y = 4000; P.setAttitude(0,0,0); P.vel.set(0,0,-250); P.throttle=1; P.spool=1; P.abStage=1; f.camMode=0; f.snapCamera();", 4);
  await step('ab1b', '', 1);
  await step('ab2', "f.camMode=2; f.flyby=P.pos.clone().add(new THREE.Vector3(26,3,-6));", 3);
  await step('ab2b', "f.flyby=P.pos.clone().add(new THREE.Vector3(26,3,-6));", 1);
  await step('ab3', "f.flyby=P.pos.clone().add(new THREE.Vector3(10,2,40));", 1);
  await step('ab3b', "f.flyby=P.pos.clone().add(new THREE.Vector3(10,2,40));", 1);
  console.log('done');
};

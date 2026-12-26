// v3 visual checks. SCN env: comma list of scenes
module.exports = async ({ js, sleep, shot }) => {
  for (let i = 0; i < 120; i++) { if (await js('!!(WOS.app && WOS.app.flight)')) break; await sleep(1000); }
  await sleep(500);
  const common = `const W=WOS, f=W.app.flight, inp={pitch:0,roll:0,yaw:0,fire:false,throttle:null,throttleDelta:0};
    const go=(id,start,o)=>{ const N=W.NATIONS.US, ac=W.AC[id], b=W.app.ui.pickBranch(N,ac); W.app.ui.hide(); const m=W.freeRoamMission(start,ac,b);
      f.start(Object.assign({ac, insignia:N.insignia, mission:m, nation:N, branch:b, free:true, onEnd:()=>{}}, o||{})); f.running=false; return f; };
    const place=(x,alt,z,hdg,pitch,agl)=>{ const P=f.plane; const gh=agl?Math.max(0,W.terrainHeight(x,z)):0; P.pos.set(x,gh+alt,z); P.onGround=false; P.setAttitude(hdg,pitch||0,0); P.vel.set(0,0,0).addScaledVector(P.fwd,150); P.gear=false; f.world.prepare(P.pos); };
    const run=(n,dt)=>{ for(let i=0;i<n;i++) f.frame(dt||1/30, inp); };`;
  const scenes = {
    night: `go('F16','air',{env:{tod:'night',weather:'clear'}}); f.world.setTime(21.5); place(3000,1400,9000,330,-8,false); f.camMode=0; run(4); f.world.cityLights.center=null; run(3); const cl=f.world.cityLights; return 'lights '+cl.points.geometry.attributes.position.count+' vis='+cl.points.visible+' op='+cl.mat.opacity.toFixed(2)+' night='+WOS.ATM.U.uNight.value.toFixed(2)+' first='+Array.from(cl.points.geometry.attributes.position.array.slice(0,3)).map(Math.round);`,
    wake: `go('FA18E','carrier',{env:{tod:'morning',weather:'clear'}}); const C=f.world.carrier; run(2); f.camMode=2; f.flyby=C.pos.clone().add(new THREE.Vector3(-260,180,520)); place(C.pos.x,350,C.pos.z+900,0,-10,false); f.camMode=2; run(3); f.camera.position.copy(C.pos).add(new THREE.Vector3(-300,260,700)); f.camera.lookAt(C.pos.clone().add(new THREE.Vector3(0,0,500))); f.draw(); return 'carrier '+C.pos.toArray().map(Math.round);`,
    cloud: `go('T38','air',{env:{tod:'noon',weather:'cloudy'}}); const p=f.world.clouds.puffs.filter(q=>Math.hypot(q.x,q.z)<15000).sort((a,b)=>b.s-a.s)[0]; f.camera.position.set(p.x,p.y,p.z); place(p.x,p.y,p.z+30,0,0,false); f.camMode=0; run(8); return 'fog '+document.getElementById('cloudfog').style.opacity+' dens '+(f.cdPlane||0).toFixed(2);`,
    edge: `go('T38','air',{env:{tod:'afternoon',weather:'cloudy'}}); const p=f.world.clouds.puffs.filter(q=>Math.hypot(q.x,q.z)<15000).sort((a,b)=>b.s-a.s)[0]; f.camera.position.set(p.x,p.y,p.z); place(p.x,p.y-200,p.z+2500,0,3,false); f.camMode=0; run(6); return 'cloud ahead';`,
    stores: `go('F16','air',{env:{tod:'morning',weather:'clear'}}); place(0,1500,0,0,0,false); run(2); const P=f.plane; f.camMode=2; f.flyby=P.pos.clone().add(new THREE.Vector3(14,-5,-8)); run(1); f.camera.position.copy(P.pos).add(new THREE.Vector3(11,-3.5,-7)); f.camera.lookAt(P.pos); f.draw(); return 'stores '+P.model.userData.stores.aam.length+'/'+P.model.userData.stores.bomb.length;`,
    stores2: `go('FA18E','air',{env:{tod:'morning',weather:'clear'}}); place(0,1500,0,0,0,false); run(2); const P=f.plane; f.camera.position.copy(P.pos).add(new THREE.Vector3(13,-4,-9)); f.camera.lookAt(P.pos); f.draw(); return 'stores '+P.model.userData.stores.aam.length+'/'+P.model.userData.stores.bomb.length;`,
    missile: `go('F16','air',{env:{tod:'noon',weather:'clear'}}); place(0,2000,0,0,0,false); run(2); const from=f.hideStore('aam'); f.weapons.fireMissile(f.plane,null,undefined,from); for(let i=0;i<40;i++) f.frame(1/30, inp); const m=f.weapons.missiles[0]; f.camera.position.copy(m.pos).add(new THREE.Vector3(9,3,6)); f.camera.lookAt(m.pos); f.draw(); return 'missile age '+m.age.toFixed(1);`,
    look: `go('F22','air',{env:{tod:'morning',weather:'clear'}}); place(0,1500,0,0,0,false); f.camMode=1; W.app.input.look={yaw:1.3,pitch:0.15}; run(1); W.app.input.look={yaw:1.3,pitch:0.15}; f.updateCamera(0.03,true); f.draw(); return 'look';`,
    look2: `go('C17','air',{env:{tod:'morning',weather:'clear'}}); place(0,1500,0,0,0,false); f.camMode=1; W.app.input.look={yaw:0.6,pitch:-0.1}; run(1); W.app.input.look={yaw:0.6,pitch:-0.1}; f.updateCamera(0.03,true); f.draw(); return 'look2';`,
    nightdbg: `go('F16','air',{env:{tod:'night',weather:'clear'}}); f.world.setTime(21.5); place(3000,1400,9000,330,-8,false); f.camMode=0; run(4); const cl=f.world.cityLights; cl.mat.size=25; run(2); return 'dbg';`,
    rbase: `go('C130J','air',{env:{tod:'morning',weather:'clear'}}); place(2500,600,9000,320,-6,false); f.camMode=0; run(6); return 'base '+W.RUNWAY.elev;`,
    ghats: `go('SU30MKI','air',{env:{tod:'afternoon',weather:'clear'}}); place(30000,1300,30000,120,-4,false); f.camMode=0; run(6); return 'ghats';`,
    pune: `go('TEJAS','field0',{env:{tod:'morning',weather:'clear'}}); run(6); return 'pune '+JSON.stringify(W.AIRFIELDS[0]);`,
    a10pit: `go('A10','air',{env:{tod:'noon',weather:'clear'}}); place(60000,900,40000,90,-5,false); f.camMode=1; run(4); return 'a10';`,
    wake0: `go('FA18E','carrier',{env:{tod:'morning',weather:'clear'}}); const C=f.world.carrier; run(2); place(C.pos.x,350,C.pos.z+900,0,-10,false); run(3); f.world.terrain.shared.uShip2.value.w=0; f.camera.position.copy(C.pos).add(new THREE.Vector3(-300,260,700)); f.camera.lookAt(C.pos.clone().add(new THREE.Vector3(0,0,500))); f.draw(); const cl=f.world.cityLights; return 'wake off; lights vis='+cl.points.visible+' op='+cl.mat.opacity+' night='+WOS.ATM.U.uNight.value;`,
    sea: `go('F16','air',{env:{tod:'afternoon',weather:'humid'}}); f.world.setTime(16.8); place(45000,120,0,270,-4,false); f.camMode=0; run(4); return 'sea';`,
    chaseLook: `go('RAFALE','air',{env:{tod:'morning',weather:'clear'}}); place(0,1500,0,0,0,false); f.camMode=0; W.app.input.look={yaw:2.2,pitch:0.2}; run(1); W.app.input.look={yaw:2.2,pitch:0.2}; f.updateCamera(0.03,true); f.draw(); return 'chase look';`,
  };
  for (const s of (process.env.SCN || 'night').split(',')) {
    console.log('SCN ' + s + ': ' + await js(`(()=>{ ${common} try { ${scenes[s]} } catch(e) { return 'ERR '+e.stack.slice(0,300); } })()`));
    await sleep(500); await shot('v_' + s);
  }
};

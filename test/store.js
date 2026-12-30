// Clean screenshots for the store page: HUD hidden, photo-mode camera placed around the aircraft.
module.exports = async ({ js, sleep, shot }) => {
  const r = async (n, c) => { const v = await js(`(async()=>{ try { ${c} } catch(e) { return 'ERR '+e.message+' '+(e.stack||'').split('\\n').slice(1,3).join(' | '); } })()`); console.log('T', n, v); return v; };
  const take = async (name, o) => {
    await r(name, `const W=WOS, f=W.app.flight, N=W.NATIONS.${o.nat || 'US'}, ac=W.AC.${o.ac}; W.app.ui.hide();
      Object.assign(W.app.settings, {quality:'${o.q || 'medium'}', godRays:'low', season:'${o.season || 'calendar'}', markings:'full'});
      const m=W.makeMission('${o.kind || 'cap'}',ac,${o.lvl || 4}); m.start='${o.start || 'air'}'; ${o.start && o.start !== 'air' ? '' : `m.startOpts={x:${o.x || 0},z:${o.z || 0},alt:${o.alt || 1500},hdg:${o.hdg || 0}};`}
      f.start({ac, insignia:N.insignia, mission:m, nation:N, branch:N.branches.${o.br || 'airforce'}, env:{tod:'noon',weather:'${o.wx || 'clear'}'}, onEnd:()=>{}}); f.running=false;
      f.world.setTime(${o.h || 10}); f.world.setWeather('${o.wx || 'clear'}');
      const P=f.plane; if (${o.thr !== undefined ? o.thr : -1} >= 0) P.throttle=${o.thr !== undefined ? o.thr : 0};
      const inp={pitch:${o.pitch || 0},roll:${o.roll || 0},yaw:0,fire:false,throttle:null,throttleDelta:0};
      for(let i=0;i<${o.pre || 60};i++) f.frame(1/15,inp,true);
      ${o.setup || ''}
      f.frame(1/30,inp);
      W.Replay.photoOn(f); document.getElementById('photobar').classList.add('hidden');
      const L=P.model.userData.length||15, q=P.model.quaternion;
      const off=new THREE.Vector3(${(o.cam || [1.6, 0.35, 1.8]).join(',')}).multiplyScalar(L).applyQuaternion(${o.worldCam ? 'new THREE.Quaternion()' : 'q'});
      const pos=P.model.position.clone().add(off), look=P.model.position.clone().add(new THREE.Vector3(${(o.look || [0, 0, 0]).join(',')}).multiplyScalar(L).applyQuaternion(q));
      const d=look.clone().sub(pos).normalize();
      f.photo.pos.copy(pos); f.photo.yaw=Math.atan2(-d.x,-d.z); f.photo.pitch=Math.asin(d.y); f.photo.fov=${o.fov || 45};
      return 'ok';`);
    await sleep(2500); await js('(()=>{ WOS.Replay.photoFrame(WOS.app.flight,0.016); return 1; })()');
    await sleep(1500); await shot('store_' + name);
    await js(`(()=>{ const f=WOS.app.flight; WOS.Replay.photoOff(f); f.stop(null); return 1; })()`);
  };
  const only = process.env.ONLY ? process.env.ONLY.split(',') : null;
  const S = [
    ['winter', { ac: 'F16', x: 60000, z: 128000, alt: 1400, hdg: 20, h: 9.3, season: 'winter', pre: 20, cam: [-1.5, 0.25, -1.2], fov: 42 }],
    ['apache', { ac: 'AH64E', kind: 'strike', x: 3000, z: -6000, alt: 120, hdg: 300, h: 15.5, pitch: -0.3, cam: [-1.2, 0.25, -1.4], fov: 50 }],
    ['sunset', { ac: 'SU35S', nat: 'RU', x: -20000, z: 40000, alt: 6000, hdg: 250, h: 17.7, pre: 20, cam: [1.8, 0.2, 2.2], wx: 'clear', fov: 40 }],
    ['carrier', { ac: 'FA18E', br: 'navy', kind: 'cap', start: 'cat', h: 8.5, pre: 20, cam: [2.4, 0.8, -1.6], look: [0, 0, 0.5], fov: 55 }],
    ['ships', { ac: 'FA18E', br: 'navy', kind: 'antiship', alt: 300, hdg: 20, h: 12, pre: 10, setup: "const tg=f.targets.find(t=>t.warship&&t.samShip); P.pos.set(tg.pos.x+900, 140, tg.pos.z+700); P.vel.set(-150,0,-120); for(let i=0;i<60;i++) f.frame(1/15,inp,true);", cam: [0.9, 0.25, 1.4], look: [0, -0.3, -6], fov: 50 }],
    ['night', { ac: 'F15E', kind: 'cap', pre: 20, x: 500, z: 3000, alt: 900, hdg: 180, h: 21.5, cam: [1.5, 0.35, 1.7], fov: 45 }],
  ];
  for (const [n, o] of S) if (!only || only.includes(n)) await take(n, o);
  console.log('done');
};

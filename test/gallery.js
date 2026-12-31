// 100 gallery screenshots: aircraft of every kind, vapour cones, wingtip vortices, cobras, bomb drops
// and nuclear detonations. Photo-mode camera, HUD hidden. ONLY=<group> limits to one group; FROM=n skips.
const fs = require('fs');
module.exports = async ({ js, sleep, shot }) => {
  const r = async (n, c) => { const v = await js(`(async()=>{ try { ${c} } catch(e) { return 'ERR '+e.message+' '+(e.stack||'').split('\\n').slice(1,3).join(' | '); } })()`); console.log('T', n, v); return v; };
  console.log(await js(fs.readFileSync(__dirname + '/nukefx.js', 'utf8')));
  await r('setup', `const W=WOS; Object.assign(W.app.settings,{quality:'${process.env.Q || 'medium'}',godRays:'low',markings:'full',motionBlur:false}); W.app.settings.paint=null; W.Achv.unlock=()=>{}; W.toast=()=>{}; const st=document.createElement('style'); st.textContent='#toast,.toast{display:none!important}'; document.head.appendChild(st);
    W.gpick = (kind, seed) => { let s = seed * 9301 + 49297; const rnd = () => { s = (s * 9301 + 49297) % 233280; return s / 233280; };
      for (let i = 0; i < 4000; i++) { const x = (rnd() - 0.5) * 300000, z = (rnd() - 0.5) * 300000, h = W.terrainHeight(x, z);
        if (kind === 'sea' ? h <= 0 && W.terrainHeight(x + 3000, z) <= 0 && W.terrainHeight(x - 3000, z) <= 0 : kind === 'mtn' ? h > 1100 : kind === 'coast' ? h <= 0 && (W.terrainHeight(x + 4000, z) > 30 || W.terrainHeight(x, z + 4000) > 30) : h > 40 && h < 700) return [x, z, Math.max(0, h)]; }
      return [0, 0, 0]; };
    return 'ok';`);
  const CAM = { fl: [-1.3, 0.22, -1.5], fr: [1.3, 0.18, -1.5], rl: [-1.5, 0.4, 1.7], rr: [1.6, 0.35, 1.8], side: [2.3, 0.08, 0.1], sidel: [-2.3, 0.12, -0.1], below: [0.9, -0.8, -0.7], top: [0.7, 1.5, 1.3], rear: [0.35, 0.22, 2.5], far: [3.5, 0.9, 4.5], nose: [0.55, 0.1, -1.9] };
  let idx = 0;
  const FROM = +process.env.FROM || 0, ONLY = process.env.ONLY;
  const scene = async (grp, o) => {
    const cams = o.cams || ['fl'];
    if (ONLY && ONLY !== grp) { idx += cams.length; return; }
    if (idx + cams.length <= FROM) { idx += cams.length; return; }
    if (process.env.IDX && !process.env.IDX.split(',').map(Number).includes(idx + 1)) { idx += cams.length; return; }
    const res = await r(grp + ' ' + o.ac, `const W=WOS, f=W.app.flight, N=W.NATIONS.${o.nat || 'US'}, ac=W.AC.${o.ac};
      if (f.ctx) { try { f.opts.onEnd=()=>{}; if (f.photo) W.Replay.photoOff(f); f.stop(null); } catch(e) {} }
      W.app.ui.hide(); W.app.settings.season='${o.season || 'summer'}'; W.app.settings.flightModel='${o.fm || 'arcade'}';
      const loc = W.gpick('${o.loc || 'land'}', ${o.seed || idx + 3});
      const m=W.makeMission('cap', ac, 1);
      m.start='air'; m.startOpts={x:loc[0], z:loc[1], alt:loc[2]+${o.agl || 1200}, hdg:${typeof o.hdg === 'number' ? o.hdg : 0}};
      f.start({ac, insignia:N.insignia, mission:m, nation:N, branch:N.branches.${o.br || 'airforce'} || Object.values(N.branches)[0], env:{tod:'noon',weather:'${o.wx || 'clear'}'}, onEnd:()=>{}, free:true}); f.running=false;
      f.world.setTime(${o.h || 11}); f.world.setWeather('${o.wx || 'clear'}');
      f.ais.forEach(a => { if (a.model) a.model.visible = ${o.ais ? 'true' : 'false'}; a.alive = ${o.ais ? 'a.alive' : 'false'}; });
      const P=f.plane; P.fm='${o.fm || 'arcade'}';
      P.setAttitude(${o.hdg === 'SUNHDG' ? "((Math.atan2(W.ATM.U.uSunDir.value.x, -W.ATM.U.uSunDir.value.z)*180/Math.PI)-90+360)%360" : (o.hdg || 0)}, ${o.pitch0 || 0}, ${o.roll0 || 0});
      P.vel.copy(P.fwd).multiplyScalar(${o.v || 230}); P.throttle=${o.thr !== undefined ? o.thr : 0.85};
      if (P.model.userData.gear && P.model.userData.gear.snap) { P.gear = false; P.model.userData.gear.snap(false); }
      const inp={pitch:${o.pitch || 0},roll:${o.roll || 0},yaw:0,fire:false,throttle:null,throttleDelta:0};
      const hold=${o.hold || 0};
      for(let i=0;i<${o.pre || 30};i++){ if(hold) P.vel.setLength(hold); ${o.each || ''} f.frame(1/15,inp,true); if (W.FX) W.FX.update(f,1/15); }
      ${o.setup || ''}
      W.Replay.photoOn(f); document.getElementById('photobar').classList.add('hidden');
      return 'ok pitch '+P.pitchDeg().toFixed(0)+' M '+(P.mach||0).toFixed(2)+' G '+(P.gLoad||0).toFixed(1)+' agl '+(P.pos.y-W.terrainHeight(P.pos.x,P.pos.z)).toFixed(0);`);
    if (/^ERR/.test(res)) { idx += cams.length; return; }
    for (const c of cams) {
      const name = String(++idx).padStart(3, '0') + '_' + grp + '_' + o.ac + '_' + c;
      const off = typeof c === 'string' ? CAM[c] : c;
      await r('cam', `const W=WOS, f=W.app.flight, P=f.plane, L=P.model.userData.length||15, q=P.model.quaternion;
        const yawQ = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0,1,0), P.heading()*-Math.PI/180);
        const off=new THREE.Vector3(${off.join(',')}).multiplyScalar(L*${o.zoom || 1}).applyQuaternion(${o.levelCam ? 'yawQ' : 'q'});
        const tgt=${o.lookAt || 'P.model.position.clone()'};
        const pos=P.model.position.clone().add(off);
        const d=tgt.clone().sub(pos).normalize();
        f.photo.pos.copy(pos); f.photo.yaw=Math.atan2(-d.x,-d.z); f.photo.pitch=Math.asin(Math.max(-1,Math.min(1,d.y))); f.photo.fov=${o.fov || 42};
        W.Replay.photoFrame(f,0.016); return 'ok';`);
      await sleep(2200);
      await shot(name);
      await sleep(400);
    }
  };
  const G = (grp, list) => list;

  // ---------------- 1. aircraft gallery (54) ----------------
  const gal = [
    ['F22', 'US', 'mtn', 9, 'clear', 'winter', ['fl']], ['F35A', 'US', 'land', 15, 'clear', 'summer', ['rr']], ['F15E', 'US', 'land', 17.2, 'clear', 'summer', ['side']],
    ['F16', 'US', 'coast', 10, 'clear', 'summer', ['fr']], ['A10', 'US', 'land', 13, 'hazy', 'summer', ['fl']], ['F14D', 'US', 'sea', 16.8, 'clear', 'summer', ['top'], 'navy'],
    ['FA18E', 'US', 'sea', 12, 'cloudy', 'summer', ['rl'], 'navy'], ['SR71', 'US', 'mtn', 10.5, 'clear', 'summer', ['far']], ['F117', 'US', 'land', 18.4, 'clear', 'summer', ['below']],
    ['SU57', 'RU', 'mtn', 8.6, 'clear', 'winter', ['fr']], ['SU35S', 'RU', 'land', 14, 'clear', 'summer', ['rr']], ['SU30MKI', 'IN', 'land', 16, 'hazy', 'summer', ['fl']],
    ['SU34', 'RU', 'land', 11, 'cloudy', 'winter', ['side']], ['MIG31', 'RU', 'mtn', 9.5, 'clear', 'winter', ['rl']], ['SU25', 'RU', 'land', 12.5, 'clear', 'summer', ['fl']],
    ['MIG21', 'IN', 'coast', 7.6, 'clear', 'summer', ['fr']], ['MIG25', 'RU', 'mtn', 15, 'clear', 'winter', ['below']], ['TEJAS', 'IN', 'land', 10, 'clear', 'summer', ['top']],
    ['RAFALE', 'IN', 'mtn', 16.5, 'clear', 'summer', ['fl']], ['M2000', 'IN', 'land', 9, 'hazy', 'summer', ['rr']], ['JAGUAR', 'IN', 'land', 13.5, 'clear', 'summer', ['side']],
    ['TYPHOON', 'UK', 'coast', 11.5, 'cloudy', 'summer', ['fl']], ['TORNADO', 'UK', 'land', 8.2, 'clear', 'winter', ['rl']], ['SHAR', 'IN', 'sea', 12, 'clear', 'summer', ['fr'], 'navy'],
    ['HAWK132', 'IN', 'land', 10, 'clear', 'summer', ['fl']], ['T7A', 'US', 'land', 15, 'clear', 'summer', ['rr']], ['T38', 'US', 'land', 17.5, 'clear', 'summer', ['side']],
    ['YAK130', 'RU', 'mtn', 12, 'clear', 'winter', ['fl']], ['C17', 'US', 'land', 9.4, 'clear', 'summer', ['far']], ['C130J', 'US', 'coast', 17, 'clear', 'summer', ['rl']],
    ['A400M', 'UK', 'land', 11, 'cloudy', 'summer', ['fl']], ['KC135', 'US', 'land', 13, 'clear', 'summer', ['below']], ['E3G', 'US', 'sea', 10, 'clear', 'summer', ['fr']],
    ['P8A', 'US', 'sea', 14.5, 'cloudy', 'summer', ['side']], ['U2', 'US', 'mtn', 12, 'clear', 'summer', ['top']], ['MQ9', 'US', 'land', 16, 'hazy', 'summer', ['fl']],
    ['IL76RU', 'RU', 'land', 8.4, 'clear', 'winter', ['rr']], ['AN124', 'RU', 'land', 12, 'clear', 'summer', ['far']], ['TU95', 'RU', 'sea', 10, 'clear', 'summer', ['fl']],
    ['TU160', 'RU', 'mtn', 17.4, 'clear', 'winter', ['rr']], ['B1B', 'US', 'land', 9.8, 'clear', 'summer', ['top']], ['B2', 'US', 'land', 18.2, 'clear', 'summer', ['below']],
    ['B52', 'US', 'mtn', 11, 'clear', 'winter', ['fl']], ['E2D', 'US', 'sea', 7.8, 'clear', 'summer', ['rl'], 'navy'], ['EA18G', 'US', 'sea', 13, 'clear', 'summer', ['fr'], 'navy'],
    ['SU24M', 'RU', 'land', 15.5, 'clear', 'summer', ['side']], ['TU22M3', 'RU', 'land', 10.6, 'clear', 'winter', ['fl']], ['F35B', 'UK', 'sea', 12, 'clear', 'summer', ['rr'], 'navy'],
    ['SU33', 'RU', 'sea', 9.2, 'clear', 'winter', ['fl'], 'navy'], ['MIG29UPG', 'IN', 'mtn', 15.8, 'clear', 'summer', ['fr']],
    ['AH64E', 'US', 'land', 16.6, 'clear', 'summer', ['fl']], ['KA52', 'RU', 'land', 10, 'clear', 'winter', ['rr']], ['UH60M', 'US', 'coast', 13, 'clear', 'summer', ['side']], ['MI17', 'IN', 'mtn', 9, 'clear', 'summer', ['fl']]
  ];
  for (const [ac, nat, loc, h, wx, season, cams, br] of gal) {
    const A = await js(`(()=>{ const a=WOS.AC.${ac}; return a ? [a.heli?1:0, a.vmax, a.role] : null; })()`);
    if (!A) { console.log('missing', ac); idx += cams.length; continue; }
    const heavy = /bomber|transport|tanker|awacs|patrol|recon/.test(A[2]);
    await scene('gallery', { ac, nat, loc, h, wx, season, cams, br, agl: A[0] ? 90 : loc === 'mtn' ? 700 : heavy ? 1500 : 700, v: A[0] ? 50 : Math.min(A[1] * 0.75, heavy ? 190 : 240), thr: A[0] ? 0.5 : 0.8, roll: A[0] ? 0 : 0.12, pre: 20, zoom: heavy ? 0.9 : 1, levelCam: true });
  }
  // ---------------- 2. vapour cones near Mach 1 low over the sea (12) ----------------
  const vap = [['FA18E', 'US', 'navy', 'fl'], ['F14D', 'US', 'navy', 'fr'], ['F22', 'US', 'airforce', 'side'], ['F35A', 'US', 'airforce', 'fl'], ['F16', 'US', 'airforce', 'rr'], ['SU35S', 'RU', 'airforce', 'fl'],
    ['RAFALE', 'IN', 'airforce', 'side'], ['TYPHOON', 'UK', 'airforce', 'fr'], ['MIG29KR', 'RU', 'navy', 'fl'], ['F15EX', 'US', 'airforce', 'sidel'], ['SU57', 'RU', 'airforce', 'fr'], ['EA18G', 'US', 'navy', 'rr']];
  for (const [ac, nat, br, cam] of vap) await scene('vapourcone', { ac, nat, br, loc: 'sea', h: 12 + (idx % 5), wx: 'humid', agl: 60, v: 330, hold: 0.975 * 340, thr: 1, pre: 18, cams: [cam], levelCam: true, fov: 38 });
  // ---------------- 3. wingtip vortices and wing vapour in hard pulls (10) ----------------
  const vor = [['F16', 'US', 'rl'], ['FA18E', 'US', 'rr'], ['SU35S', 'RU', 'rear'], ['F22', 'US', 'rl'], ['RAFALE', 'IN', 'rr'], ['TYPHOON', 'UK', 'top'], ['F15E', 'US', 'rl'], ['MIG29UPG', 'IN', 'rr'], ['M2000', 'IN', 'rear'], ['F14D', 'US', 'top']];
  for (const [ac, nat, cam] of vor) await scene('vortices', { ac, nat, br: ac === 'FA18E' || ac === 'F14D' ? 'navy' : 'airforce', loc: idx % 2 ? 'land' : 'coast', h: 9 + (idx % 8), wx: idx % 3 ? 'humid' : 'cloudy', season: idx % 2 ? 'winter' : 'summer', agl: 900, v: 200, pre: 1, cams: [{ rl: [-1.2, 0.55, 1.6], rr: [1.3, 0.5, 1.7], rear: [0.25, 0.45, 2.2], top: [0.6, 1.3, 1.4] }[cam]], zoom: 1, fov: 46,
    setup: "let h=P.heading(); for(let i=0;i<70;i++){ h=(h+ 17/15)%360; P.setAttitude(h, 4, 76); P.vel.copy(P.fwd).multiplyScalar(200); P.pos.addScaledVector(P.vel,1/15); P.gLoad=7.2; P.alpha=0.22; P.syncModel && P.syncModel(1/15); P.model.updateMatrixWorld(true); if (W.FX) W.FX.update(f,1/15); }" });
  // ---------------- 4. cobra manoeuvres (8): pull to vertical and past, nose above the flight path ----------------
  const cob = [['SU35S', 'RU', 'side'], ['SU30MKI', 'IN', 'sidel'], ['SU30SM', 'RU', 'side'], ['SU57', 'RU', 'fl'], ['SU33', 'RU', 'sidel'], ['MIG29UPG', 'IN', 'side'], ['F22', 'US', 'sidel'], ['SU35S', 'RU', 'below']];
  for (const [ac, nat, cam] of cob) await scene('cobra', { ac, nat, br: ac === 'SU33' ? 'navy' : 'airforce', loc: 'land', h: 9 + (idx % 5), wx: 'humid', agl: 1400, v: 125, pre: 1, fm: 'sim', cams: [cam === 'below' ? [1.7, -0.9, 0.4] : cam === 'fl' ? [1.6, 0.2, -1.4] : [2.3, 0.1, 0.1]], levelCam: true, zoom: 1.1, fov: 44, hdg: 'SUNHDG',
    setup: "for(let i=0;i<14;i++){ const k=i/13, pp=8+k*(100+(i===13?Math.random()*12:0)), h0=P._h0===undefined?(P._h0=P.heading()):P._h0; if(pp<=88) P.setAttitude(h0, pp, 0); else P.setAttitude((h0+180)%360, 180-pp, 180); { const hr=h0*Math.PI/180; P.vel.set(Math.sin(hr),0,-Math.cos(hr)).multiplyScalar(125-k*25); } P.alpha=(P.pitchDeg())*Math.PI/180; P.gLoad=2+k*2; P.pos.addScaledVector(P.vel,1/15); P.syncModel && P.syncModel(1/15); P.model.updateMatrixWorld(true); if (W.FX) W.FX.update(f,1/15); }" });
  // ---------------- 5a. heavy bombs: bombers releasing long strings (8) ----------------
  const bomb = [['B52', 'US', 'below'], ['B52', 'US', 'rr'], ['B1B', 'US', 'below'], ['TU160', 'RU', 'rl'], ['TU22M3', 'RU', 'below'], ['TU95', 'RU', 'rr'], ['B2', 'US', 'below'], ['SU34', 'RU', 'rl']];
  for (const [ac, nat, cam] of bomb) await scene('bombs', { ac, nat, loc: 'land', h: 9 + (idx % 8), wx: 'clear', agl: 1600, v: 200, roll: 0, pre: 4, cams: [cam], zoom: 1.05, fov: 50,
    setup: "for(let i=0;i<32;i++){ if(i%2===0){ const from=P.pos.clone().add(new THREE.Vector3(0,-2.5,0)).addScaledVector(P.fwd, (Math.random()-0.5)*4); f.weapons.dropBomb(P,null,false,from); } f.frame(1/15,inp,true); f.weapons.bombs.forEach(b=>{ if(b.mesh){ b.mesh.position.copy(b.pos); b.mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0,0,-1), b.vel.clone().normalize()); } }); }" });
  // ---------------- 5b. nuclear: a parachute-retarded weapon leaving the bomber, then the detonation (8) ----------------
  const nukeDrop = [['B2', 'US', 'rl'], ['TU160', 'RU', 'rl'], ['B52', 'US', 'rr']];
  for (const [ac, nat, cam] of nukeDrop) await scene('nuclear', { ac, nat, loc: 'land', h: 15, wx: 'clear', agl: 2200, v: 210, pre: 4, cams: [cam], zoom: 1.6, fov: 50, lookAt: 'P.model.position.clone().add(new THREE.Vector3(0,-28,0)).addScaledVector(P.fwd,-35)',
    setup: "const b=W.galleryBigBomb(true); b.position.copy(P.pos).add(new THREE.Vector3(0,-45,0)).addScaledVector(P.fwd,-55); b.rotation.y=-P.heading()*Math.PI/180; f.world.scene.add(b); const b2=W.galleryBigBomb(false); b2.position.copy(P.pos).add(new THREE.Vector3(0,-4,0)); b2.quaternion.copy(P.model.quaternion); f.world.scene.add(b2);" });
  // the detonation seen from the bomber escaping, at four stages, plus two wide views
  const det = [[0, 'rear'], [1, 'rear'], [2, 'rr'], [3, 'rear'], [3, 'far']];
  for (const [st, cam] of det) await scene('nuclear', { seed: st === 1 ? 4242 : 0, ac: st % 2 ? 'TU160' : 'B2', nat: st % 2 ? 'RU' : 'US', loc: 'land', h: st === 0 ? 16 : 16.5, wx: 'clear', agl: 2600, v: 220, pre: 2, cams: [cam], zoom: cam === 'far' ? 3 : 1.6, fov: cam === 'far' ? 60 : 55, levelCam: true,
    lookAt: "P.model.position.clone().addScaledVector(P.fwd,-9000).setY(W.terrainHeight(P.pos.x,P.pos.z)+" + [600, 900, 2500, 4500, 4000][st] + ")",
    setup: "const gp=P.pos.clone().addScaledVector(P.fwd,-11000); gp.y=Math.max(0,W.terrainHeight(gp.x,gp.z)); W.galleryNuke(f.world.scene, gp, " + st + ", 900);" });
  console.log('done', idx);
};

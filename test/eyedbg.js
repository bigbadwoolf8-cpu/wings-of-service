module.exports = async ({ js, sleep }) => {
  for (let i = 0; i < 240; i++) { if (await js('!!(WOS.TreeLib && WOS.TreeLib.ready)')) break; await sleep(1000); }
  for (const id of process.env.IDS.split(',')) console.log('E', id, await js(`(()=>{ const W=WOS,T=THREE; const ac=W.AC['${id}']; const g=W.buildAircraft(ac,'aur'); g.updateMatrixWorld(true);
    const eye=W.estimateEye(g,ac); const out=['eye '+eye.toArray().map(v=>v.toFixed(2))+' L '+(g.userData.length||0).toFixed(1)];
    for (const [dy,dz] of [[0,-1],[0.15,-1],[0.35,-1],[-0.15,-1]]) { const rc=new T.Raycaster(eye.clone(), new T.Vector3(0,dy,dz).normalize(), 0.05, 30); const h=rc.intersectObject(g,true).slice(0,4); out.push('dir'+dy+': '+h.map(q=>(q.object.name||'?')+'/'+(q.object.material.name||'')+'@'+q.distance.toFixed(2)+(q.face? (q.face.normal.clone().transformDirection(q.object.matrixWorld).dot(new T.Vector3(0,dy,dz).normalize())<0?'F':'B'):'')).join(' ')); }
    return out.join(' | '); })()`));
};

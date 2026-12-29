module.exports = async ({ js, sleep }) => {
  for (let i = 0; i < 240; i++) { if (await js('!!(WOS.TreeLib && WOS.TreeLib.ready)')) break; await sleep(1000); }


  console.log('P', await js(`(()=>{ const out=[]; for (const id of Object.keys(WOS.AC)) { const ac=WOS.AC[id]; if(!ac.prop||(ac.engines||1)<2||!WOS.hasGltf(id)) continue; const g=WOS.buildAircraft(ac,'aur'); const ps=g.userData.props||[]; out.push(id+':'+ps.length+(ps.length? '@'+ps.map(p=>p.position.x.toFixed(1)).join('/'):'')); } return out.join(' '); })()`));
};

module.exports = async ({ js, sleep }) => {
  for (let i = 0; i < 240; i++) { if (await js('!!(WOS.TreeLib && WOS.TreeLib.ready)')) break; await sleep(1000); }
  console.log('M', await js(`(()=>{ const W=WOS; const o={}; o.af=W.AIRFIELDS.map(a=>[a.name,a.x|0,a.z|0,a.elev|0]); o.rw=[W.RUNWAY.x,W.RUNWAY.z,W.RUNWAY.elev]; o.range=W.RANGE; o.carrier=W.CARRIER_POS; o.sea=W.SEA; o.coast=W.COAST_X; o.mapR=W.MAP_R||W.WORLD_R||null;
    // land/sea raster 40 km cells
    const rows=[]; for(let z=-200000;z<=200000;z+=20000){ let r=''; for(let x=-200000;x<=200000;x+=20000){ const h=W.terrainHeight(x,z); r+= h<0?'~': h<200?'.': h<800?'o':'^'; } rows.push(r);} o.map=rows; return JSON.stringify(o); })()`));
};

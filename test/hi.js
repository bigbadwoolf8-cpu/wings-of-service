module.exports = async ({ js, sleep }) => {
  for (let i = 0; i < 240; i++) { if (await js('!!(WOS.app && WOS.app.flight && WOS.TreeLib && WOS.TreeLib.ready)')) break; await sleep(1000); }
  console.log('HI', await js(`(()=>{ const h=WOS.terrainHeight; const r=[]; for(let x=-240000;x<=240000;x+=8000) for(let z=-240000;z<=240000;z+=8000){ r.push([h(x,z),x,z]); } r.sort((a,b)=>b[0]-a[0]); return r.slice(0,12).map(q=>q.map(Math.round).join(',')).join(' ')+' | max range? '+JSON.stringify(WOS.MAP_SIZE||WOS.WORLD_HALF||null); })()`));
};

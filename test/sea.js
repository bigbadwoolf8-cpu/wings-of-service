module.exports = async ({ js, sleep }) => {
  for (let i = 0; i < 240; i++) { if (await js('!!(WOS.app && WOS.app.flight && WOS.TreeLib && WOS.TreeLib.ready)')) break; await sleep(1000); }
  console.log('SEA', await js(`(()=>{ const h=WOS.terrainHeight; const r=[]; for(let x=-200000;x<=200000;x+=10000) for(let z=-200000;z<=200000;z+=10000){ let ok=true; for(let d=0;d<=60000&&ok;d+=2000) if(h(x,z-d)>0) ok=false; if(ok) r.push(x+','+z); } return r.slice(0,10).join(' ')+' n'+r.length; })()`));
};

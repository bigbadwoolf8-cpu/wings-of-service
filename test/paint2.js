module.exports = async ({ js, sleep, shot }) => {
  for (let i = 0; i < 240; i++) { if (await js('!!(WOS.app && WOS.app.flight && WOS.TreeLib && WOS.TreeLib.ready)')) break; await sleep(1000); }
  await js(`(()=>{ const W=WOS; W.app.settings.paint={badge:{shape:'shield',symbol:'bolt',c1:'#223344',c2:'#ffcc00'},art:'Night Owl',shark:true,commander:false,slot:42}; W.app.ui.paintShop(()=>{}, 'F16', 'US'); return 1; })()`);
  await sleep(2500);
  for (const [n, t] of [['L', Math.PI * 0.62], ['R', -Math.PI * 0.38]]) {
    await js(`(()=>{ const pv=WOS.app.ui.previews[0]; pv.spin=false; pv.t=${t}; pv.cam.position.set(9,2,0); pv.cam.lookAt(-2,0,0); return 1; })()`);
    await sleep(1500); await shot('paint_' + n);
  }
};

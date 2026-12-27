module.exports = async ({ js, sleep }) => {
  for (let i = 0; i < 120; i++) { if (await js('!!(WOS.app && WOS.app.flight)')) break; await sleep(1000); }
  console.log(await js(`(async()=>{ const I=WOS.app.input; I.active=true; I.locked=true; I.look={yaw:0,pitch:0};
    I.mouse.lx=200; I.mouse.ly=-80; I.mouse.lastMove=performance.now(); I.updateLook(1/60,null); const a=JSON.stringify(I.look);
    I.updateLook(1/60,null); const b=JSON.stringify(I.look);
    I.mouse.lastMove=performance.now()-2000; for(let i=0;i<120;i++) I.updateLook(1/60,null); const c=JSON.stringify(I.look);
    I.locked=false; I.active=false; return a+' | '+b+' | '+c; })()`));
  console.log('done');
};

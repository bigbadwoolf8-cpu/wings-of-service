module.exports = async ({ js, sleep, shot }) => {
  await sleep(1500); await shot('u_loading');
  for (let i = 0; i < 120; i++) { if (await js('!!(WOS.app && WOS.app.flight)')) break; await sleep(1000); }
  await js(`(async()=>{ const s={slot:1,saved:Date.now(),name:'Salil Test',callsign:'Viper',nation:'US',branch:'airforce',status:'squadron',log:[{t:Date.now(),text:'Graduated.'}],crashes:0,sorties:12,hours:9.4,downs:0,assignment:{acId:'F15E',squadron:'101st Strike Squadron "Hawks"',base:'Northgate Field'},squadron:{missions:4,xp:0,rank:0,scores:[70],medals:[],board:null,history:[],transitions:0},syllabus:[],traitsAcc:{}}; await WOS.Saves.save(s); window._s=s; await WOS.app.ui.title(); })(); 1`);
  await sleep(2000); await shot('u_title');
  await js(`WOS.app.ui.settings(()=>{}); 1`); await sleep(1200); await shot('u_settings');
  await js(`document.querySelector('[data-tab=controls]').click(); 1`); await sleep(500); await shot('u_settings_ctl');
  await js(`WOS.app.ui.briefMission(window._s,{kind:'deep',lvl:4}); 1`); await sleep(1800); await shot('u_brief');
  await js(`WOS.app.ui.squadronHub(window._s); 1`); await sleep(1800); await shot('u_squad');
  console.log('done');
};

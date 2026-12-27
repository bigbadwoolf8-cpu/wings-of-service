module.exports = async ({ js, sleep, shot }) => {
  for (let i = 0; i < 120; i++) { if (await js('!!(WOS.app && WOS.app.flight)')) break; await sleep(1000); }
  console.log(await js(`(()=>{ const s={slot:1,saved:Date.now(),name:'T',callsign:'V',nation:'US',branch:'airforce',status:'squadron',log:[],crashes:0,sorties:1,hours:1,downs:0,assignment:{acId:'F15E',squadron:'X',base:'Y'},squadron:{missions:4,xp:0,rank:0,scores:[70],medals:[],board:null,history:[],transitions:0}};
   WOS.app.ui.briefMission(s,{kind:'deep',lvl:4}); const b=document.querySelector('.brief'); const out=[]; let e=b; while(e){ out.push(e.tagName+'.'+e.className+' disp='+getComputedStyle(e).display+' fd='+getComputedStyle(e).flexDirection); e=e.parentElement; } out.push('children: '+Array.from(b.children).map(c=>c.tagName+'.'+c.className).join(', ')); return out.join('\\n'); })()`));
};

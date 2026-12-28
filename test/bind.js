module.exports = async ({ js, sleep, shot }) => {
  for (let i = 0; i < 240; i++) { if (await js('!!(WOS.app && WOS.app.ui && document.querySelector("#screens button"))')) break; await sleep(1000); }
  await sleep(3000);
  console.log('A', await js(`(()=>{ WOS.app.ui.setTab='controls'; const b=Array.from(document.querySelectorAll('#screens button')).find(x=>/settings/i.test(x.textContent)); b.click(); return 'ok'; })()`));
  await sleep(1500); await shot('v_bind0');
  console.log('B', await js(`(()=>{ document.querySelector('button.bind[data-joy="roll"]').click(); return document.querySelectorAll('.bind.listening').length; })()`));
  await sleep(1500); await shot('v_bind');
  await js(`window.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape'})); 1`);
  await sleep(600);
  console.log('C', await js(`document.querySelectorAll('.bind.listening').length + ' ' + document.querySelector('button.bind[data-joy="roll"]').textContent`));
};

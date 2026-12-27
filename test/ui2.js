module.exports = async ({ js, sleep, shot }) => {
  for (let i = 0; i < 120; i++) { if (await js('!!(WOS.app && WOS.app.flight)')) break; await sleep(1000); }
  await js(`WOS.app.ui.enlist(1); 1`); await sleep(1500); await shot('u_enlist');
  await js(`WOS.app.ui.devMode(); 1`); await sleep(1500); await shot('u_dev');
  console.log('done');
};

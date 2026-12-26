module.exports = async ({ js, sleep, shot }) => {
  await sleep(4000);
  await js(`WOS.app.ui.title(); 1`); await sleep(800); await shot('s_title');
  await js(`WOS.app.ui.freeRoam(); 1`); await sleep(1500); await shot('s_free');
  await js(`WOS.app.ui.devMode(); 1`); await sleep(1500); await shot('s_dev');
  await js(`WOS.app.ui.credits(); 1`); await sleep(800); await shot('s_credits');
  await js(`WOS.app.ui.settings(()=>WOS.app.ui.title()); 1`); await sleep(800); await shot('s_settings');
};

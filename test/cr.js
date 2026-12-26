module.exports = async ({ js, sleep, shot }) => { await sleep(4000); await js(`WOS.app.ui.credits(); 1`); await sleep(1500); await shot('s_cred'); };

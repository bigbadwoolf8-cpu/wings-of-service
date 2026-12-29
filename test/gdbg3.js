module.exports = async ({ js, sleep }) => {
  for (let i = 0; i < 240; i++) { if (await js('!!(WOS.GLTF && Object.keys(WOS.GLTF).length >= 30)')) break; await sleep(1000); }
  console.log('D ' + await js('(WOS._gdbg||[]).join(String.fromCharCode(10))'));
};

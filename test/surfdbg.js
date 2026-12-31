module.exports = async ({ js, sleep }) => {
  for (const k of (process.env.LIST || 'T6').split(',')) console.log('DBG', k, await js(`(()=>{ const t=WOS.GLTF['${k}']; const m=t.meta; return JSON.stringify({st:m.surfSt, a:m.surfArea, d:m.surfDbg}); })()`));
};

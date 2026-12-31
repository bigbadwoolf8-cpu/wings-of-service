module.exports = async ({ js }) => {
  console.log('G', await js(`(()=>{ const W=WOS; W.gearDebug=[]; W.buildAircraft(W.AC['${process.env.AC||'T6A'}'], W.NATIONS.US.insignia); return W.gearDebug.join('\\n'); })()`));
};

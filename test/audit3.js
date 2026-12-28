module.exports = async ({ js, sleep }) => {
  for (let i = 0; i < 240; i++) { if (await js('!!(WOS.GLTF && Object.keys(WOS.GLTF).length >= 30)')) break; await sleep(1000); }
  const r = await js(`(()=>{ try { const T=THREE,W=WOS; const out=[];
    for (const k of ['JAGUAR','TEJAS','F15','T38']) { const t=W.GLTF[k]; t.root.updateMatrixWorld(true); const bb=new T.Box3().setFromObject(t.root); out.push('## '+k+' bb y['+bb.min.y.toFixed(2)+','+bb.max.y.toFixed(2)+'] z['+bb.min.z.toFixed(2)+','+bb.max.z.toFixed(2)+']');
      t.root.traverse(o=>{ if(!o.isMesh) return; const b=new T.Box3().setFromObject(o); const m=o.material; const tri=(o.geometry.index?o.geometry.index.count:o.geometry.attributes.position.count)/3;
        out.push(o.name+' mat:'+(m.name||'')+(m.transparent?' T':'')+' tri:'+tri+' x['+b.min.x.toFixed(2)+','+b.max.x.toFixed(2)+'] y['+b.min.y.toFixed(2)+','+b.max.y.toFixed(2)+'] z['+b.min.z.toFixed(2)+','+b.max.z.toFixed(2)+']'); }); }
    return out.join(' | '); } catch(e) { return 'ERR '+e.message; } })()`);
  console.log('A3 ' + r);
};

module.exports = async ({ js, sleep }) => {
  await sleep(4000);
  console.log(await js(`(()=>{ const W=WOS, out=[]; const t0=performance.now();
    const ts=W.townsNear(0,0,40000); out.push('towns '+ts.length);
    let bad=0;
    ts.forEach(t=>{ const a=W.WFC.townArea(t); const s=W.WFC.solve(a); if(!s){bad++; return;}
      // verify connectivity independently
      const {grid}=s, T=W.WFC.TILES; let road=0; for(let k=0;k<grid.length;k++){ if(T[grid[k]].road && a.inside(k%a.nx,(k/a.nx)|0)) road++; }
      out.push(t.i+','+t.j+' r='+t.r.toFixed(0)+' n='+a.nx+' attempt='+s.attempt+' roads='+s.roads+'/'+road); });
    const b=W.WFC.baseArea(), sb=W.WFC.solve(b); out.push('base attempt '+(sb&&sb.attempt)+' roads '+(sb&&sb.roads));
    out.push('failed '+bad+' time '+(performance.now()-t0).toFixed(0)+'ms');
    return out.join('\\n'); })()`));
};

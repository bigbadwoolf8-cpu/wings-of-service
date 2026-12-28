module.exports = async ({ js, sleep, shot }) => {
  for (let i = 0; i < 180; i++) { if (await js('!!(WOS.app && WOS.app.flight)')) break; await sleep(1000); }
  await sleep(25000);
  await js(`(()=>{ const W=WOS, f=W.app.flight, N=W.NATIONS.US, ac=W.AC.FA18E; W.app.ui.hide();
      Object.assign(W.app.settings, {quality:'high', godRays:'low'});
      const m=W.makeMission('cap',ac,1); m.start='cat';
      f.start({ac, insignia:N.insignia, mission:m, nation:N, branch:N.branches.navy, env:{tod:'morning',weather:'cloudy'}, onEnd:()=>{}}); f.running=false;
      f.world.setTime(15); window._inp={pitch:0,roll:0,yaw:0,fire:false,throttle:0.6,throttleDelta:0};
      for(let i=0;i<10;i++) f.frame(1/30,_inp); return 1; })()`);
  await sleep(60000);
  console.log('RAY', await js(`(()=>{ const W=WOS,f=W.app.flight; for(let i=0;i<3;i++) f.frame(1/30,_inp); const T=THREE; const rc=new T.Raycaster(); const out=[];
    for (const y of [0.18]) for (const x of [0]) { rc.setFromCamera(new T.Vector2(x,y), f.camera); const h=rc.intersectObjects(f.world.scene.children,true).filter(h=>h.object.visible);
      if(h[0]) { let o=h[0].object, path=[]; while(o){ path.push((o.name||o.type)+(o.userData&&o.userData.kind?'['+o.userData.kind+']':'')); o=o.parent;} const m=h[0].object.material; const bb=new T.Box3().setFromObject(h[0].object); const sz=bb.getSize(new T.Vector3()); let top=h[0].object; while(top.parent&&top.parent.type!=='Scene') top=top.parent; const isAI=f.ais.some(a=>a.model===top); out.push('UD:'+Object.keys(top.userData).join('/')+' kidsTypes:'+top.children.map(c=>c.type+':'+(c.geometry?c.geometry.type:'')).join(',')+' pos:'+top.position.toArray().map(v=>v.toFixed(0))+' matname:'+h[0].object.material.name+' mapimg:'+(h[0].object.material.map&&h[0].object.material.map.image?(h[0].object.material.map.image.width+'x'+h[0].object.material.map.image.height):'none')+' AI:'+isAI+' top:'+top.name+' kids:'+top.children.length+' sz:'+sz.toArray().map(v=>v.toFixed(1))+' geo:'+h[0].object.geometry.attributes.position.count+' '+x+','+y+' d'+h[0].distance.toFixed(0)+' '+path.slice(0,5).join('<')+' mat:'+(m&&m.type)+' col:'+(m&&m.color&&m.color.getHexString())+' map:'+!!(m&&m.map)); } }
    return out.join('\\n'); })()`));
  await shot('d_ray');
  console.log('done');
};

// In-page visual for the gallery: a nuclear detonation at one stage (0 flash, 1 fireball, 2 rising stem,
// 3 full mushroom cloud), built from soft sprites and emissive spheres. Visual only.
(function () {
  const W = window.WOS, T = THREE;
  const rnd = (a, b) => a + Math.random() * (b - a);
  W.galleryNuke = function (scene, pos, stage, R) {
    R = R || 900;
    const g = new T.Group(); g.position.copy(pos); scene.add(g);
    const inv = (W.ATM && W.ATM.U && W.ATM.U.uInvExp) ? W.ATM.U.uInvExp.value : 1;
    const hot = (r, gg, b, k) => new T.Color(r * k * inv, gg * k * inv, b * k * inv);
    const soft = W.softSprite();
    const puff = (p, s, col, op, add) => {
      const m = new T.SpriteMaterial({ map: soft, color: col, transparent: true, opacity: op, depthWrite: false, blending: add ? T.AdditiveBlending : T.NormalBlending, fog: false, toneMapped: false });
      const sp = new T.Sprite(m); sp.position.copy(p); sp.scale.set(s, s, 1); sp.material.rotation = Math.random() * 6.28; g.add(sp); return sp;
    };
    const ground = 0;
    if (stage === 0) {
      // the flash: a white-hot sphere and a sky-lighting glow
      const ball = new T.Mesh(new T.SphereGeometry(R * 0.45, 32, 20), new T.MeshBasicMaterial({ color: hot(1, 0.97, 0.88, 90), toneMapped: false, fog: false })); ball.position.y = R * 0.3; g.add(ball);
      for (let i = 0; i < 5; i++) puff(new T.Vector3(0, R * 0.3, 0), R * (1.3 + i * 0.6), hot(1, 0.92, 0.75, 14 / (i + 1)), 0.6, true);
      for (let i = 0; i < 90; i++) { const a = Math.random() * 6.28, r = R * rnd(0.6, 2.6); puff(new T.Vector3(Math.cos(a) * r, R * rnd(0.02, 0.15), Math.sin(a) * r), R * rnd(0.25, 0.5), new T.Color(0.62, 0.55, 0.46), 0.7); }
      const L = new T.PointLight(0xfff0d0, 9e7, R * 60, 2); L.position.set(0, R * 0.5, 0); g.add(L);
      return g;
    }
    if (stage === 1) {
      // the fireball touching the ground, with a dust skirt and the shock ring racing out
      const fb = new T.Mesh(new T.SphereGeometry(R * 0.6, 40, 24), new T.MeshBasicMaterial({ color: hot(1, 0.62, 0.2, 5), toneMapped: false, fog: false }));
      fb.position.y = R * 0.45; g.add(fb);
      for (let i = 0; i < 80; i++) { const a = Math.random() * 6.28, r = R * rnd(0.3, 0.75), y = R * rnd(0.05, 0.95); puff(new T.Vector3(Math.cos(a) * r, y, Math.sin(a) * r), R * rnd(0.3, 0.6), hot(1, rnd(0.35, 0.6), 0.1, rnd(0.8, 1.8)), 0.5, true); }
      for (let i = 0; i < 120; i++) { const a = Math.random() * 6.28, r = R * rnd(0.6, 2.2); puff(new T.Vector3(Math.cos(a) * r, R * rnd(0.02, 0.2), Math.sin(a) * r), R * rnd(0.25, 0.6), new T.Color(0.55, 0.47, 0.38), 0.75); }
      const ring = new T.Mesh(new T.RingGeometry(R * 3.0, R * 3.25, 96), new T.MeshBasicMaterial({ color: 0xe8ecef, transparent: true, opacity: 0.35, side: T.DoubleSide, depthWrite: false, fog: false }));
      ring.rotation.x = -Math.PI / 2; ring.position.y = 8; g.add(ring);
      const L = new T.PointLight(0xffb060, 8e6, R * 40, 2); L.position.set(0, R, 0); g.add(L);
      return g;
    }
    // stages 2 and 3: rising toroidal cap on a stem
    const top = stage === 2 ? R * 3.2 : R * 6.5, capR = stage === 2 ? R * 1.1 : R * 2.2, stemR = stage === 2 ? R * 0.35 : R * 0.55;
    // stem: dusty column, lit orange near the bottom while the fireball still glows above
    for (let i = 0; i < 90; i++) { const y = rnd(0, top * 0.9), a = Math.random() * 6.28, r = stemR * rnd(0, 1) * (1 + (1 - y / top) * 0.6); puff(new T.Vector3(Math.cos(a) * r, y, Math.sin(a) * r), stemR * rnd(1.2, 2.2), new T.Color().setRGB(0.5, 0.44, 0.38).lerp(new T.Color(0.75, 0.66, 0.58), y / top), 0.85); }
    // cap: a torus of billows rolling outward, glowing from inside at first
    const glow = stage === 2 ? 10 : 3;
    for (let i = 0; i < 260; i++) {
      const u = Math.random() * 6.28, v = Math.random() * 6.28, rr = capR * 0.42;
      const x = (capR + rr * Math.cos(v)) * Math.cos(u), z = (capR + rr * Math.cos(v)) * Math.sin(u), y = top + rr * Math.sin(v) * 0.9;
      const inner = Math.cos(v) < 0 && Math.sin(v) < 0.3;
      const col = inner ? hot(1, 0.5, 0.15, glow * rnd(0.4, 1)) : new T.Color().setRGB(0.62, 0.57, 0.52).multiplyScalar(rnd(0.75, 1.15));
      puff(new T.Vector3(x, y, z), rr * rnd(1.3, 2.2), col, inner ? 0.6 : 0.92, inner);
    }
    // the core of the cap still burning
    for (let i = 0; i < 40; i++) puff(new T.Vector3(rnd(-1, 1) * capR * 0.5, top + rnd(-0.3, 0.2) * capR, rnd(-1, 1) * capR * 0.5), capR * rnd(0.4, 0.9), hot(1, 0.55, 0.18, glow * 0.8), 0.5, true);
    // condensation (Wilson) ring around the stem and a skirt of dust at the base
    for (let i = 0; i < 70; i++) { const a = Math.random() * 6.28, r = capR * rnd(1.1, 1.5); puff(new T.Vector3(Math.cos(a) * r, top * 0.55, Math.sin(a) * r), capR * rnd(0.35, 0.6), new T.Color(0.95, 0.96, 0.98), 0.45); }
    for (let i = 0; i < 140; i++) { const a = Math.random() * 6.28, r = R * rnd(0.5, stage === 2 ? 3 : 4.5); puff(new T.Vector3(Math.cos(a) * r, R * rnd(0.05, 0.4), Math.sin(a) * r), R * rnd(0.5, 1.0), new T.Color(0.6, 0.53, 0.45), 0.8); }
    const L = new T.PointLight(0xffa050, stage === 2 ? 2e7 : 6e6, R * 40, 2); L.position.set(0, top, 0); g.add(L);
    return g;
  };
  // a big single weapon under a parachute, for the drop shots
  W.galleryBigBomb = function (chute) {
    const g = new T.Group(), gb = new T.Group(); g.add(gb); if (chute) gb.rotation.x = -Math.PI / 2;
    const body = new T.Mesh(new T.CapsuleGeometry(0.33, 3.0, 6, 16), new T.MeshStandardMaterial({ color: 0xb9bdb6, roughness: 0.45, metalness: 0.5 }));
    body.rotation.x = Math.PI / 2; gb.add(body);
    for (let i = 0; i < 4; i++) { const fn = new T.Mesh(new T.BoxGeometry(0.03, 0.55, 0.5), new T.MeshStandardMaterial({ color: 0x8d918a })); fn.position.z = 1.7; fn.rotation.z = i * Math.PI / 2; fn.position.x = Math.cos(i * Math.PI / 2) * 0.25; fn.position.y = Math.sin(i * Math.PI / 2) * 0.25; gb.add(fn); }
    const band = new T.Mesh(new T.CylinderGeometry(0.335, 0.335, 0.12, 16), new T.MeshStandardMaterial({ color: 0xc8a22c })); band.rotation.x = Math.PI / 2; band.position.z = -0.7; gb.add(band);
    if (chute) {
      const c = new T.Mesh(new T.SphereGeometry(4.2, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2.4), new T.MeshStandardMaterial({ color: 0xd8a640, side: T.DoubleSide, roughness: 0.9 }));
      c.position.y = 10.5; g.add(c);
      for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2; const p = new T.Vector3(Math.cos(a) * 3.6, 8.7, Math.sin(a) * 3.6); const d = p.length(); const ln = new T.Mesh(new T.CylinderGeometry(0.02, 0.02, d, 4), new T.MeshBasicMaterial({ color: 0x444444 })); ln.position.copy(p).multiplyScalar(0.5); ln.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), p.clone().normalize()); g.add(ln); }
    }
    g.traverse(o => { if (o.isMesh) o.castShadow = true; });
    return g;
  };
  return 'nukefx ok';
})();

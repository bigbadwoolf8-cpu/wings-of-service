// Trees from the modelled tree packs (oak, beech, birch, plane, hornbeam, walnut, locust, poplar,
// fruit tree, maple, three kinds of pine, cypress, two large oaks, and bushes).
//  - Near the camera each tree is its real mesh (instanced per species).
//  - Further out it is a camera-independent pair of crossed cards showing a picture of that same
//    species, rendered from the model when the game starts.
//  - The two cross-fade with a screen-space dither over a 40 m band, so trees do not pop.
'use strict';
(function () {
  const W = window.WOS;
  const T = THREE;

  // species: file, kind (leaf = broadleaf, con = conifer, bush), height range (m), weight in a forest
  const SPECIES = [
    ['tree_oak', 'leaf', 12, 20, 1.2], ['tree_beech', 'leaf', 14, 24, 1], ['tree_birch', 'leaf', 10, 18, 0.9],
    ['tree_plane', 'leaf', 14, 22, 0.6], ['tree_hornbeam', 'leaf', 10, 16, 0.8], ['tree_walnut', 'leaf', 10, 16, 0.5],
    ['tree_locust', 'leaf', 10, 16, 0.5], ['tree_poplar', 'leaf', 16, 26, 0.5], ['tree_fruit', 'leaf', 5, 8, 0.25],
    ['tree_maple', 'leaf', 12, 20, 0.9], ['tree_bigoak1', 'leaf', 16, 24, 0.35], ['tree_bigoak2', 'leaf', 14, 22, 0.35],
    ['tree_oakautumn', 'leaf', 12, 18, 0.15],
    ['tree_tallpine', 'con', 18, 30, 1], ['tree_pine', 'con', 12, 20, 1], ['tree_blackpine', 'con', 10, 16, 0.8],
    ['tree_plantpine', 'con', 12, 20, 0.8], ['tree_cypress', 'con', 10, 16, 0.3],
    ['tree_bush', 'bush', 2, 4, 1], ['tree_hazel', 'bush', 3, 6, 1], ['tree_juniper', 'bush', 2, 5, 0.7],
  ];
  const COLS = 8;
  const L = {
    ready: false, protos: [], byKind: { leaf: [], con: [], bush: [] }, uNear: { value: 350 }, uBand: { value: 40 },
    async load() {
      if (this.ready || !window.wosAPI || !window.wosAPI.model || !T.GLTFLoader) return;
      const loader = new T.GLTFLoader();
      for (const [file, kind, h0, h1, wt] of SPECIES) {
        try {
          const u8 = await window.wosAPI.model(file + '.glb'); if (!u8) continue;
          const buf = u8.buffer.slice(u8.byteOffset, u8.byteOffset + u8.byteLength);
          const g = await new Promise((res, rej) => loader.parse(buf, '', res, rej));
          g.scene.updateMatrixWorld(true);
          // credit each source pack once on the credits screen
          const ex = (g.asset && g.asset.extras) || {};
          if (ex.source && W.MODEL_CREDITS && !W.MODEL_CREDITS.some(c => c.source === ex.source)) W.MODEL_CREDITS.push({ key: file, title: ex.title || file, author: ex.author || '', license: ex.license || '', source: ex.source });
          // bake each mesh into tree space, then make the tree one unit tall standing on y = 0
          const parts = [], box = new T.Box3();
          g.scene.traverse(o => { if (o.isMesh) { const geo = o.geometry.clone(); geo.applyMatrix4(o.matrixWorld); geo.computeBoundingBox(); box.union(geo.boundingBox); parts.push({ geo, mat: o.material }); } });
          if (!parts.length) continue;
          const c = box.getCenter(new T.Vector3()), hgt = box.max.y - box.min.y;
          const wid = Math.max(box.max.x - box.min.x, box.max.z - box.min.z);
          parts.forEach(p => {
            p.geo.translate(-c.x, -box.min.y, -c.z); p.geo.scale(1 / hgt, 1 / hgt, 1 / hgt);
            // these packs keep wind weights in the vertex colour's alpha: keep only the tint, or the
            // alpha test removes every leaf
            const ca = p.geo.attributes.color;
            if (ca && ca.itemSize === 4) { const n = ca.count, rgb = new Float32Array(n * 3); for (let i = 0; i < n; i++) { rgb[i * 3] = ca.getX(i); rgb[i * 3 + 1] = ca.getY(i); rgb[i * 3 + 2] = ca.getZ(i); } p.geo.setAttribute('color', new T.BufferAttribute(rgb, 3)); }
            const m = p.mat, leafy = /leaf|leaves|foli|needle|grass/i.test(m.name || '') || m.transparent || m.alphaTest > 0;
            if (leafy) { m.transparent = false; m.alphaTest = 0.45; m.depthWrite = true; m.side = T.DoubleSide; m.userData.leafy = true; }
            if (m.map) m.map.anisotropy = 4;
            // the vertex-tinted pack is authored dark for its own lighting; lift it to match the terrain
            if (p.geo.attributes.color && !m.userData.lifted) { m.color.multiplyScalar(leafy ? 2.6 : 1.6); m.userData.lifted = true; }
            m.roughness = 0.9; m.metalness = 0;
          });
          const merged = parts.map(p => { p.geo.computeBoundingSphere(); return { geo: p.geo, mat: p.mat }; });
          const p = { file, kind, h0, h1, wt, parts: merged, aspect: wid / hgt, cell: this.protos.length };
          this.protos.push(p); this.byKind[kind].push(p);
        } catch (e) { console.warn('tree ' + file, e); }
      }
      this.ready = this.protos.length > 0;
    },
    // Picture of each species for the distant cards, rendered once into an atlas (8 per row)
    bake(renderer) {
      if (this.atlas || !this.ready) return this.atlas;
      const n = this.protos.length, rows = Math.ceil(n / COLS), cw = 256, ch = 512;
      this.rows = rows;
      const rt = new T.WebGLRenderTarget(cw * COLS, ch * rows, { generateMipmaps: true, minFilter: T.LinearMipmapLinearFilter, magFilter: T.LinearFilter, colorSpace: T.SRGBColorSpace });
      const sc = new T.Scene(), cam = new T.OrthographicCamera(-0.5, 0.5, 1, 0, -10, 10);
      cam.position.set(0, 0, 5); cam.lookAt(0, 0, 0);
      const old = renderer.getRenderTarget(), oc = renderer.getClearColor(new T.Color()), oa = renderer.getClearAlpha(), tm = renderer.toneMapping;
      renderer.setRenderTarget(rt); renderer.setClearColor(0x1c2a12, 0); // leaf-coloured gaps keep the smaller mips from going dark at the edges renderer.clear(); renderer.toneMapping = T.NoToneMapping;
      const fogWas = sc.fog;
      this.protos.forEach((p, i) => {
        const grp = new T.Group();
        p.parts.forEach(({ geo, mat }) => {
          // albedo with a little self-shading (darker low in the crown); the scene lights the card again
          const bm = new T.MeshBasicMaterial({ map: mat.map || null, color: (mat.color || new T.Color(1, 1, 1)).clone().multiplyScalar(0.92), alphaTest: 0.45, side: T.DoubleSide, transparent: false, vertexColors: !!mat.vertexColors });
          if (mat.userData.leafy) alphaBoost(bm);
          grp.add(new T.Mesh(geo, bm));
        });
        const w = Math.max(p.aspect, 0.25);
        cam.left = -w / 2; cam.right = w / 2; cam.top = 1.0; cam.bottom = 0; cam.updateProjectionMatrix();
        sc.add(grp);
        const col = i % COLS, row = Math.floor(i / COLS);
        renderer.setViewport(col * cw, row * ch, cw, ch); renderer.setScissor(col * cw, row * ch, cw, ch); renderer.setScissorTest(true);
        renderer.render(sc, cam);
        sc.remove(grp); grp.children.forEach(m => m.material.dispose());
        p.cardW = w;
      });
      renderer.setScissorTest(false); renderer.setRenderTarget(old); renderer.setClearColor(oc, oa); renderer.toneMapping = tm;
      const s = renderer.getSize(new T.Vector2()); renderer.setViewport(0, 0, s.x, s.y);
      void fogWas;
      this.atlas = rt.texture; this.atlasRT = rt;
      return this.atlas;
    },
    // pick a species for a spot: kind is 'leaf', 'con' or 'bush'; r in [0,1)
    pick(kind, r) {
      const list = this.byKind[kind].length ? this.byKind[kind] : this.protos;
      let tot = 0; list.forEach(p => { tot += p.wt; });
      let a = r * tot; for (const p of list) { a -= p.wt; if (a <= 0) return p; }
      return list[list.length - 1];
    },
  };
  W.TreeLib = L;
  L.uFrost = { value: 1 };

  // Leaf cards are mostly empty, so in the smaller mip levels the averaged alpha falls under the
  // cut-off and whole crowns vanish with distance. Alpha is raised with the mip level to keep the
  // coverage the full-size texture has.
  function alphaBoost(mat) {
    const prev = mat.onBeforeCompile;
    mat.onBeforeCompile = function (sh, r) {
      if (prev) prev.call(this, sh, r);
      sh.fragmentShader = sh.fragmentShader.replace('#include <alphatest_fragment>', `
      #ifdef USE_MAP
      { vec2 tsz = vec2(textureSize(map, 0)); vec2 ddx = dFdx(vMapUv * tsz), ddy = dFdy(vMapUv * tsz);
        float lod = 0.5 * log2(max(max(dot(ddx, ddx), dot(ddy, ddy)), 1e-8));
        diffuseColor.a *= 1.0 + max(lod, 0.0) * 0.45; }
      #endif
      #include <alphatest_fragment>`);
    };
    const pk = mat.customProgramCacheKey ? mat.customProgramCacheKey.bind(mat) : null;
    mat.customProgramCacheKey = () => 'leafA' + (pk ? pk() : '');
    mat.needsUpdate = true;
  }
  L.alphaBoost = alphaBoost;

  // the dither both kinds of tree use, so the near mesh and the far card complement each other
  const FADE_GLSL = `
uniform float uNear; uniform float uBand; varying float vTreeD;
float treeDither() { vec2 p = floor(gl_FragCoord.xy); return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }
`;
  function fadeHook(mat, nearSide) {
    const prev = mat.onBeforeCompile;
    mat.onBeforeCompile = function (sh, r) {
      if (prev) prev.call(this, sh, r);
      sh.uniforms.uNear = L.uNear; sh.uniforms.uBand = L.uBand; sh.uniforms.uFrost = L.uFrost;
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying float vTreeD;' + (nearSide ? '' : '\nattribute float aCell; uniform float uRows;'))
        .replace('#include <begin_vertex>', `#include <begin_vertex>
        { vec4 tp = vec4(0.0, 0.0, 0.0, 1.0);
          #ifdef USE_INSTANCING
          tp = instanceMatrix * tp;
          #endif
          vTreeD = distance((modelMatrix * tp).xyz, cameraPosition); }`);
      if (!nearSide) {
        sh.uniforms.uRows = { value: L.rows || 1 };
        sh.vertexShader = sh.vertexShader.replace('#include <uv_vertex>', `#include <uv_vertex>
        #ifdef USE_MAP
        vMapUv = (vec2(mod(aCell, ${COLS}.0), floor(aCell / ${COLS}.0)) + uv) / vec2(${COLS}.0, uRows);
        #endif`);
      }
      // winter: snow lying on the upward faces of the branches
      sh.fragmentShader = sh.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>
        { float upF = ${nearSide ? '0.0' : '0.1'};
          #ifndef FLAT_SHADED
          ${nearSide ? 'upF = smoothstep(0.45, 0.95, dot(normalize(vNormal), normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz))) * 0.45;' : ''}
          #endif
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.72, 0.75, 0.79), uFrost * upF); }`);
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uFrost;\n' + FADE_GLSL)
        .replace('void main() {', `void main() {
        { float f = clamp((vTreeD - (uNear - uBand)) / uBand, 0.0, 1.0); float d = treeDither();
          ${nearSide ? 'if (d < f) discard;' : 'if (d >= f) discard;'} }`);
    };
    mat.customProgramCacheKey = () => (nearSide ? 'treeNear' : 'treeFar') + (prev ? '1' : '0');
    mat.needsUpdate = true;
  }

  // crossed cards (unit size, base at y = 0) for the distant trees
  let cardGeo = null, cardMat = null;
  function cards() {
    if (cardGeo) return { geo: cardGeo, mat: cardMat };
    const pos = [], uv = [], nor = [], idx = [];
    for (let q = 0; q < 2; q++) {
      const ang = q * Math.PI / 2, cx = Math.cos(ang) * 0.5, cz = Math.sin(ang) * 0.5, b = pos.length / 3;
      pos.push(-cx, 0, -cz, cx, 0, cz, cx, 1, cz, -cx, 1, -cz); uv.push(0, 0, 1, 0, 1, 1, 0, 1);
      for (let k = 0; k < 4; k++) nor.push(0, 1, 0); // lit like the ground under them, from either side
      idx.push(b, b + 1, b + 2, b, b + 2, b + 3, b, b + 2, b + 1, b, b + 3, b + 2);
    }
    cardGeo = new T.BufferGeometry(); cardGeo.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); cardGeo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); cardGeo.setAttribute('normal', new T.Float32BufferAttribute(nor, 3)); cardGeo.setIndex(idx);
    cardMat = new T.MeshStandardMaterial({ map: L.atlas, alphaTest: 0.45, roughness: 1, metalness: 0, color: 0xbdbdbd });
    alphaBoost(cardMat); fadeHook(cardMat, false);
    return { geo: cardGeo, mat: cardMat };
  }

  // Near trees: one instanced mesh per species and material, filled with the trees within reach
  class Near {
    constructor(scene, quality) {
      this.scene = scene; this.sources = new Set(); this.t = 0; this.last = new T.Vector3(1e9, 0, 0);
      // modelled trees are drawn out to rMax, nearest first, until the triangle budget is spent;
      // the far cards take over wherever the modelled ones stop
      this.rMax = quality === 'high' ? 420 : quality === 'low' ? 160 : 280;
      this.budget = quality === 'high' ? 1.8e6 : quality === 'low' ? (W.app && W.app.settings && W.app.settings.laptop ? 0.18e6 : 0.35e6) : 0.8e6;
      L.uNear.value = this.rMax; this.target = this.rMax;
      this.shadows = quality === 'high';
      this.tris = L.protos.map(p => p.parts.reduce((s, { geo }) => s + (geo.index ? geo.index.count : geo.attributes.position.count) / 3, 0));
      this.caps = this.tris.map(t => Math.max(8, Math.min(600, Math.ceil(this.budget / t))));
      this.meshes = L.protos.map((p, pi) => p.parts.map(({ geo, mat }) => {
        const m = mat.clone(); if (mat.userData.leafy) alphaBoost(m); fadeHook(m, true);
        const im = new T.InstancedMesh(geo, m, this.caps[pi]); im.count = 0; im.frustumCulled = false;
        im.castShadow = this.shadows; im.receiveShadow = true; im.instanceColor = new T.InstancedBufferAttribute(new Float32Array(this.caps[pi] * 3).fill(1), 3);
        scene.add(im); return im;
      }));
      this.cand = [];
    }
    add(list) { this.sources.add(list); this.dirty = true; }
    remove(list) { this.sources.delete(list); this.dirty = true; }
    update(cam, dt) {
      // the hand-over distance eases towards where the budget ran out, so it never jumps
      L.uNear.value += (this.target - L.uNear.value) * Math.min(1, dt * 2.5);
      this.t -= dt;
      if (!this.dirty && this.t > 0 && cam.distanceTo(this.last) < 25) return;
      this.t = 0.35; this.dirty = false; this.last.copy(cam);
      const R = this.rMax + 10, R2 = R * R, cnt = L.protos.map(() => 0), cand = this.cand; cand.length = 0;
      for (const list of this.sources) {
        if (list.box && (cam.x < list.box[0] - R || cam.x > list.box[1] + R || cam.z < list.box[2] - R || cam.z > list.box[3] + R)) continue;
        for (const t of list) { const dx = t[0] - cam.x, dz = t[2] - cam.z, d2 = dx * dx + dz * dz; if (d2 < R2) cand.push(d2, t); }
      }
      // nearest first (pairs of [d2, tree] packed in one array)
      const ord = []; for (let i = 0; i < cand.length; i += 2) ord.push(i); ord.sort((a, b) => cand[a] - cand[b]);
      const dummy = this._d || (this._d = new T.Object3D()), col = new T.Color();
      let used = 0, lastD = this.rMax;
      for (const i of ord) {
        const t = cand[i + 1], pi = t[5], k = cnt[pi];
        if (used + this.tris[pi] > this.budget) { lastD = Math.sqrt(cand[i]); break; }
        if (k >= this.caps[pi]) continue;
        cnt[pi] = k + 1; used += this.tris[pi];
        dummy.position.set(t[0], t[1] - 0.3, t[2]); dummy.rotation.set(0, t[4] * 6.283, 0); dummy.scale.setScalar(t[3]); dummy.updateMatrix();
        const v = 0.82 + t[4] * 0.36; col.setRGB(v, v * (0.96 + t[4] * 0.08), v * 0.9);
        this.meshes[pi].forEach(im => { im.setMatrixAt(k, dummy.matrix); im.setColorAt(k, col); });
      }
      // stop the modelled trees a fade band short of the last one drawn
      this.target = Math.max(60, Math.min(this.rMax, lastD - 20));
      this.drawn = used;
      this.meshes.forEach((ms, pi) => ms.forEach(im => { im.count = cnt[pi]; im.instanceMatrix.needsUpdate = true; if (im.instanceColor) im.instanceColor.needsUpdate = true; }));
    }
    dispose() { this.meshes.forEach(ms => ms.forEach(im => { this.scene.remove(im); im.dispose(); im.material.dispose(); })); this.sources.clear(); }
  }

  // Plant a list of trees: [x, y, z, height, seed, protoIndex]. Returns the far-card mesh (add it to
  // a group) and registers the list with the near-tree manager.
  function plant(list, near) {
    const C = cards();
    const im = new T.InstancedMesh(C.geo, C.mat, list.length);
    const cell = new Float32Array(list.length), dummy = new T.Object3D(), col = new T.Color();
    let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9;
    list.forEach((t, i) => {
      const p = L.protos[t[5]], w = t[3] * (p.cardW || p.aspect);
      dummy.position.set(t[0], t[1] - 0.3, t[2]); dummy.scale.set(w, t[3], w); dummy.rotation.set(0, t[4] * 6.283, 0); dummy.updateMatrix(); im.setMatrixAt(i, dummy.matrix);
      const v = 0.82 + t[4] * 0.36; col.setRGB(v, v * (0.96 + t[4] * 0.08), v * 0.9); im.setColorAt(i, col);
      cell[i] = p.cell;
      x0 = Math.min(x0, t[0]); x1 = Math.max(x1, t[0]); z0 = Math.min(z0, t[2]); z1 = Math.max(z1, t[2]);
    });
    im.geometry = C.geo.clone(); im.geometry.setAttribute('aCell', new T.InstancedBufferAttribute(cell, 1));
    im.frustumCulled = false; im.receiveShadow = true;
    list.box = [x0, x1, z0, z1];
    if (near) near.add(list);
    im.userData.treeList = list;
    return im;
  }

  W.Trees = { Near, plant, ready: () => L.ready && !!L.atlas };
})();

// KC-135 model: take out the modelled lettering and insignia (small flat black pieces on the skin)
// and paint the decal textures plain, so no real service markings remain.
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { prune } from '@gltf-transform/functions';
const [, , a, b] = process.argv;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
const doc = await io.read(a);
let removed = 0, kept = 0;
for (const node of doc.getRoot().listNodes()) {
  const mesh = node.getMesh(); if (!mesh) continue;
  const M = node.getWorldMatrix();
  const S = Math.hypot(M[0], M[1], M[2]);
  for (const p of mesh.listPrimitives()) {
    const mat = p.getMaterial(); if (!mat) continue;
    const f = mat.getBaseColorFactor(), dark = !mat.getBaseColorTexture() && f[0] < 0.1 && f[1] < 0.1 && f[2] < 0.1;
    if (/material_(2|7|10)$/.test(mat.getName())) { mat.setBaseColorTexture(null); mat.setBaseColorFactor([0.31, 0.32, 0.33, 1]); }
    const letters = /material_1$/.test(mat.getName()); // lettering, insignia outlines and the radome share this one
    if (letters) { mat.setBaseColorTexture(null); mat.setBaseColorFactor([0.1, 0.1, 0.11, 1]); }
    const skin = /material_6$/.test(mat.getName()); // the airframe: its lettering is flat pieces UV'd onto a dark texel
    if (!dark && !skin && !letters) continue;
    const pos = p.getAttribute('POSITION'), ia = p.getIndices(); if (!ia) continue;
    const idx = ia.getArray(), n = pos.getCount(), P = pos.getArray();
    // connected components over shared positions
    const key = i => Math.round(P[i * 3] * 1000) + ',' + Math.round(P[i * 3 + 1] * 1000) + ',' + Math.round(P[i * 3 + 2] * 1000);
    const id = new Map(), par = [];
    const find = x => { while (par[x] !== x) { par[x] = par[par[x]]; x = par[x]; } return x; };
    const node2 = i => { const k = key(i); let v = id.get(k); if (v === undefined) { v = par.length; par.push(v); id.set(k, v); } return v; };
    const vn = new Int32Array(n); for (let i = 0; i < n; i++) vn[i] = node2(i);
    for (let t = 0; t < idx.length; t += 3) { const r = find(vn[idx[t]]); par[find(vn[idx[t + 1]])] = r; par[find(vn[idx[t + 2]])] = r; }
    const box = new Map();
    for (let i = 0; i < n; i++) { const r = find(vn[i]); let bb = box.get(r); if (!bb) { bb = [1e9, 1e9, 1e9, -1e9, -1e9, -1e9]; box.set(r, bb); } for (let j = 0; j < 3; j++) { bb[j] = Math.min(bb[j], P[i * 3 + j]); bb[j + 3] = Math.max(bb[j + 3], P[i * 3 + j]); } }
    const drop = new Set();
    box.forEach((bb, r) => { const e = [bb[3] - bb[0], bb[4] - bb[1], bb[5] - bb[2]].map(v => v * S); const s = e.slice().sort((x, y) => x - y); if (process.env.V && (!skin || s[0] < 0.035)) console.log('  ', mat.getName(), e.map(v => v.toFixed(2)).join(' '), 'at', [0,1,2].map(j => ((bb[j]+bb[j+3])/2*S).toFixed(1)).join(',')); if (letters ? true : skin ? (s[2] < 2.8 && s[0] < 0.035) : (s[2] < 1.6 && s[0] < 0.12)) drop.add(r); });
    if (letters) {
      // the radome is the biggest piece: it stays dark; the lettering, insignia and outlines, which
      // fill cut-outs in the skin, are given the skin's grey instead of being removed
      let big = null, bv = -1; box.forEach((bb, r) => { const v = (bb[3] - bb[0]) * (bb[4] - bb[1]) * (bb[5] - bb[2]); if (v > bv) { bv = v; big = r; } });
      drop.delete(big);
      const grey = [], dark2 = [];
      for (let t = 0; t < idx.length; t += 3) (drop.has(find(vn[idx[t]])) ? grey : dark2).push(idx[t], idx[t + 1], idx[t + 2]);
      ia.setArray(new Uint32Array(dark2));
      const gm = doc.getRoot().listMaterials().find(m => /material_6$/.test(m.getName())); // the skin itself (its texture is one flat grey)
      const gp = p.clone(); gp.setMaterial(gm); gp.setIndices(doc.createAccessor().setType('SCALAR').setArray(new Uint32Array(grey)).setBuffer(ia.getBuffer()));
      mesh.addPrimitive(gp); kept += idx.length / 3;
      console.log('letters recoloured', grey.length / 3, 'tris');
      continue;
    }
    const out = [];
    for (let t = 0; t < idx.length; t += 3) { if (drop.has(find(vn[idx[t]]))) { removed++; continue; } kept++; out.push(idx[t], idx[t + 1], idx[t + 2]); }
    ia.setArray(new Uint32Array(out));
    console.log(mat.getName(), 'components', box.size, 'dropped', drop.size);
  }
}
await doc.transform(prune());
await io.write(b, doc);
console.log('removed tris', removed, 'kept', kept);

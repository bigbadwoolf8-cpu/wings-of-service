// Move small flat pieces (modelled lettering, insignia) of the given materials into a target material
// usage: node decal.mjs in out scale "matRegex" targetMatName maxLen maxThick
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
const [, , a, b, sc, re, tgt, maxL, maxT] = process.argv;
const S0 = +sc, R = new RegExp(re), ML = +maxL, MT = +maxT;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
const doc = await io.read(a);
const target = doc.getRoot().listMaterials().find(m => m.getName() === tgt);
let moved = 0;
for (const node of doc.getRoot().listNodes()) {
  const mesh = node.getMesh(); if (!mesh) continue;
  const M = node.getWorldMatrix(), S = S0 * Math.hypot(M[0], M[1], M[2]);
  for (const p of mesh.listPrimitives().slice()) {
    const mat = p.getMaterial(); if (!mat || !R.test(mat.getName()) || mat === target) continue;
    const pos = p.getAttribute('POSITION'), ia = p.getIndices(); if (!ia) continue;
    const idx = ia.getArray(), n = pos.getCount(), P = pos.getArray();
    const key = i => Math.round(P[i * 3] * 1e5) + ',' + Math.round(P[i * 3 + 1] * 1e5) + ',' + Math.round(P[i * 3 + 2] * 1e5);
    const id = new Map(), par = [];
    const find = x => { while (par[x] !== x) { par[x] = par[par[x]]; x = par[x]; } return x; };
    const vn = new Int32Array(n); for (let i = 0; i < n; i++) { const k = key(i); let v = id.get(k); if (v === undefined) { v = par.length; par.push(v); id.set(k, v); } vn[i] = v; }
    for (let t = 0; t < idx.length; t += 3) { const r = find(vn[idx[t]]); par[find(vn[idx[t + 1]])] = r; par[find(vn[idx[t + 2]])] = r; }
    const box = new Map();
    for (let i = 0; i < n; i++) { const r = find(vn[i]); let bb = box.get(r); if (!bb) { bb = [1e9, 1e9, 1e9, -1e9, -1e9, -1e9]; box.set(r, bb); } for (let j = 0; j < 3; j++) { bb[j] = Math.min(bb[j], P[i * 3 + j]); bb[j + 3] = Math.max(bb[j + 3], P[i * 3 + j]); } }
    const mv = new Set();
    box.forEach((bb, r) => { const e = [bb[3] - bb[0], bb[4] - bb[1], bb[5] - bb[2]].map(v => v * S).sort((x, y) => x - y); if (e[2] < ML && e[0] < MT) mv.add(r); });
    if (!mv.size) continue;
    const keep = [], go = [];
    for (let t = 0; t < idx.length; t += 3) (mv.has(find(vn[idx[t]])) ? go : keep).push(idx[t], idx[t + 1], idx[t + 2]);
    ia.setArray(new Uint32Array(keep));
    const gp = p.clone(); gp.setMaterial(target); gp.setIndices(doc.createAccessor().setType('SCALAR').setArray(new Uint32Array(go)).setBuffer(ia.getBuffer()));
    mesh.addPrimitive(gp); moved += go.length / 3;
    console.log(mat.getName(), 'pieces', box.size, 'moved', mv.size);
  }
}
await io.write(b, doc);
console.log('moved tris', moved);

// sloppy simplification: keeps the original vertices (so textures and normals stay), ignores seams
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { prune, compactPrimitive } from '@gltf-transform/functions';
import { MeshoptSimplifier } from 'meshoptimizer';
await MeshoptSimplifier.ready;
const [, , a, b, ratio] = process.argv;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
const doc = await io.read(a);
let t0 = 0, t1 = 0;
for (const m of doc.getRoot().listMeshes()) for (const p of m.listPrimitives()) {
  const ia = p.getIndices(); if (!ia) continue;
  const idx = new Uint32Array(ia.getArray()), pos = p.getAttribute('POSITION').getArray();
  const P = pos instanceof Float32Array ? pos : new Float32Array(pos);
  t0 += idx.length / 3;
  if (idx.length < 3000) { t1 += idx.length / 3; continue; }
  const target = Math.max(300, Math.floor(idx.length * +ratio / 3) * 3);
  const [out] = MeshoptSimplifier.simplifySloppy(idx, P, 3, null, target, 0.01);
  ia.setArray(new Uint32Array(out)); compactPrimitive(p); t1 += out.length / 3;
}
await doc.transform(prune());
await io.write(b, doc);
console.log('tris', t0, '->', t1);

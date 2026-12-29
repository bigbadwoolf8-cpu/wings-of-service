import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { metalRough, dedup, prune, weld, simplify, textureCompress, resample, flatten, join, getBounds } from '@gltf-transform/functions';
import { MeshoptSimplifier } from 'meshoptimizer';
import sharp from 'sharp';
import fs from 'fs';
const [,, src, dst, target, err] = process.argv;
await MeshoptSimplifier.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
const doc = await io.read(src);
let tris = 0; for (const m of doc.getRoot().listMeshes()) for (const p of m.listPrimitives()) { const i = p.getIndices(); tris += (i ? i.getCount() : p.getAttribute('POSITION').getCount()) / 3; }
const ratio = Math.min(1, (+target || 45000) / tris);
await doc.transform(metalRough(), dedup(), prune(), weld({}));
if (ratio < 0.98) await doc.transform(simplify({ simplifier: MeshoptSimplifier, ratio, error: +(err || 0.004), lockBorder: false }));
await doc.transform(prune(), textureCompress({ encoder: sharp, targetFormat: 'webp', resize: [1024, 1024], quality: 82 }));
let t2 = 0; for (const m of doc.getRoot().listMeshes()) for (const p of m.listPrimitives()) { const i = p.getIndices(); t2 += (i ? i.getCount() : p.getAttribute('POSITION').getCount()) / 3; }
const b = getBounds(doc.getRoot().listScenes()[0]);
await io.write(dst, doc);
console.log(JSON.stringify({ src: src.split('/').pop(), tris: Math.round(tris), out: Math.round(t2), size: fs.statSync(dst).size, min: b.min.map(v => +v.toFixed(2)), max: b.max.map(v => +v.toFixed(2)) }));

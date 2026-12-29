import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { flatten, join, prune, dedup, weld } from '@gltf-transform/functions';
const [, , a, b] = process.argv;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
const doc = await io.read(a);
await doc.transform(dedup(), flatten(), join({ keepNamed: false }), weld(), prune());
await io.write(b, doc);
console.log('meshes', doc.getRoot().listMeshes().length, 'prims', doc.getRoot().listMeshes().reduce((s, m) => s + m.listPrimitives().length, 0));

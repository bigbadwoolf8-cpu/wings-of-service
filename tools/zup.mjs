// Z-up CAD export to glTF's Y-up: everything under one parent turned -90 deg about X
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
const [, , a, b] = process.argv;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
const doc = await io.read(a);
const sc = doc.getRoot().listScenes()[0];
const top = doc.createNode('zup').setRotation([-Math.SQRT1_2, 0, 0, Math.SQRT1_2]);
for (const c of sc.listChildren()) { sc.removeChild(c); top.addChild(c); }
sc.addChild(top);
doc.getRoot().getAsset().extras = { title: 'T-7 Red Hawk', author: '', license: '', source: 'user-supplied STEP' };
await io.write(b, doc);

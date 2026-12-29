// Extract single trees from the tree packs into small game-ready .glb files.
// Each tree: its world transform kept (except its position on the ground, moved to the origin),
// meshes joined by material, bark simplified, very dense foliage thinned card by card,
// textures resized and stored as WebP.
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { cloneDocument, flatten, join, weld, simplify, prune, dedup, textureCompress } from '@gltf-transform/functions';
import { MeshoptSimplifier } from 'meshoptimizer';
import sharp from 'sharp';
import fs from 'fs';

const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
const OUT = process.argv[2] || './trees';
fs.mkdirSync(OUT, { recursive: true });
await MeshoptSimplifier.ready;

const G = '/mnt/user-data/uploads/gravel_rally_tree_pack_27_trees_3_seasons.glb';
const OAK = '/mnt/user-data/uploads/mighty_oak_trees.glb';
const MAPLE = '/mnt/user-data/uploads/ccf48c5e-maple_tree.glb';
// [file, node names (joined into one tree), output name, options]
const LIST = [
  [G, ['Oak (summer)_32'], 'tree_oak'],
  [G, ['Beech (summer)_30'], 'tree_beech'],
  [G, ['Birch (summer)_31'], 'tree_birch'],
  [G, ['Plane (summer)_29'], 'tree_plane'],
  [G, ['Hornbeam (summer)_40'], 'tree_hornbeam'],
  [G, ['Walnut (summer)_34'], 'tree_walnut'],
  [G, ['Locust (summer)_33'], 'tree_locust'],
  [G, ['Poplar (summer)_28'], 'tree_poplar'],
  [G, ['Fruit tree (summer)_46'], 'tree_fruit'],
  [G, ['Tall black pine (summer)_27'], 'tree_tallpine'],
  [G, ['Pine (summer)_36'], 'tree_pine'],
  [G, ['Black pine (summer)_37'], 'tree_blackpine'],
  [G, ['Plantation pine (summer)_38'], 'tree_plantpine'],
  [G, ['Cypress (summer)_35'], 'tree_cypress'],
  [G, ['Bush (summer)_49'], 'tree_bush'],
  [G, ['Hazel (summer)_47'], 'tree_hazel'],
  [G, ['Juniper (summer)_50'], 'tree_juniper'],
  [G, ['Oak (autumn)_59', 'Oak (Autumn)_59'], 'tree_oakautumn', { optional: true }],
  [OAK, ['structure_2', 'foliage_3'], 'tree_bigoak1', { bark: 0.08, leafKeep: 0.18 }],
  [OAK, ['structure.001_4', 'foliage.001_5'], 'tree_bigoak2', { bark: 0.12, leafKeep: 0.3 }],
  [MAPLE, ['instance_0'], 'tree_maple'],
];

function findNode(doc, name) { return doc.getRoot().listNodes().find(n => n.getName() === name); }

// Remove whole leaf cards (connected pieces of foliage) to reach the kept fraction, then enlarge the
// cards left so the crown keeps its density.
function thinFoliage(doc, keep) {
  for (const mesh of doc.getRoot().listMeshes()) for (const p of mesh.listPrimitives()) {
    const mat = p.getMaterial(); if (!mat || !/foli|leaf|needle/i.test(mat.getName())) continue;
    const ia = p.getIndices(), pos = p.getAttribute('POSITION'); if (!ia || !pos) continue;
    const idx = ia.getArray(), n = pos.getCount(), par = new Int32Array(n); for (let i = 0; i < n; i++) par[i] = i;
    const find = x => { while (par[x] !== x) { par[x] = par[par[x]]; x = par[x]; } return x; };
    for (let t = 0; t < idx.length; t += 3) { const a = find(idx[t]), b = find(idx[t + 1]), c = find(idx[t + 2]); par[b] = a; par[c] = a; }
    let s = 12345; const rnd = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
    const keepComp = new Map(); const out = [];
    for (let t = 0; t < idx.length; t += 3) { const r = find(idx[t]); if (!keepComp.has(r)) keepComp.set(r, rnd() < keep); if (keepComp.get(r)) out.push(idx[t], idx[t + 1], idx[t + 2]); }
    // enlarge kept cards about their centres
    const P = pos.getArray().slice(), cen = new Map(), cnt = new Map();
    for (let i = 0; i < n; i++) { const r = find(i); const c = cen.get(r) || [0, 0, 0]; c[0] += P[i * 3]; c[1] += P[i * 3 + 1]; c[2] += P[i * 3 + 2]; cen.set(r, c); cnt.set(r, (cnt.get(r) || 0) + 1); }
    const k = 1 / Math.sqrt(keep) * 0.8;
    for (let i = 0; i < n; i++) { const r = find(i), c = cen.get(r), m = cnt.get(r); for (let j = 0; j < 3; j++) { const cc = c[j] / m; P[i * 3 + j] = cc + (P[i * 3 + j] - cc) * k; } }
    pos.setArray(P);
    ia.setArray(new Uint32Array(out));
  }
}

const cache = {};
for (const [file, names, outName, opt = {}] of LIST) {
  const src = cache[file] || (cache[file] = await io.read(file));
  const doc = cloneDocument(src);
  const nodes = names.map(nm => findNode(doc, nm)).filter(Boolean);
  if (!nodes.length) { if (!opt.optional) console.warn('missing', names); continue; }
  const scene = doc.getRoot().listScenes()[0];
  // world matrices before detaching
  const keep = nodes.map(n => ({ n, m: n.getWorldMatrix().slice() }));
  // position on the ground: use the first node's world translation (x, z) as the tree's origin
  const ox = keep[0].m[12], oz = keep[0].m[14], oy = 0;
  for (const c of scene.listChildren()) scene.removeChild(c);
  for (const { n, m } of keep) {
    const p = n.getParent && n.getParent(); if (p && p.removeChild) p.removeChild(n);
    m[12] -= ox; m[13] -= oy; m[14] -= oz;
    n.setMatrix(m); scene.addChild(n);
  }
  await doc.transform(prune(), flatten());
  if (opt.leafKeep) thinFoliage(doc, opt.leafKeep);
  await doc.transform(join({ keepNamed: false }), weld());
  if (opt.bark) {
    // simplify only the wood; leaf cards would be destroyed by edge collapse
    for (const mesh of doc.getRoot().listMeshes()) for (const p of mesh.listPrimitives()) {
      const mat = p.getMaterial(); if (mat && /foli|leaf|needle/i.test(mat.getName())) p.setExtras({ keep: true });
    }
    const { simplifyPrimitive } = await import('@gltf-transform/functions');
    for (const mesh of doc.getRoot().listMeshes()) for (const p of mesh.listPrimitives()) {
      if (p.getExtras().keep) continue;
      simplifyPrimitive(p, { simplifier: MeshoptSimplifier, ratio: opt.bark, error: 0.02 });
    }
  }
  await doc.transform(prune(), dedup(), textureCompress({ encoder: sharp, targetFormat: 'webp', resize: [512, 512], quality: 82 }));
  // ground cover planes in the maple file are dropped (they are not part of the tree)
  let tris = 0; doc.getRoot().listMeshes().forEach(m => m.listPrimitives().forEach(p => { const i = p.getIndices(); tris += (i ? i.getCount() : p.getAttribute('POSITION').getCount()) / 3; }));
  await io.write(OUT + '/' + outName + '.glb', doc);
  console.log(outName, 'tris', tris, 'bytes', fs.statSync(OUT + '/' + outName + '.glb').size, 'mats', doc.getRoot().listMaterials().map(m => m.getName() + (m.getAlphaMode() !== 'OPAQUE' ? '(' + m.getAlphaMode() + ')' : '')).join(','));
}

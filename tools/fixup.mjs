// drop non-triangle primitives (wireframe lines, points) and optionally turn the model about Y so its
// principal planform axis lies along Z (axis=z) or X (axis=x); extra: additional turn in degrees
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { prune } from '@gltf-transform/functions';
const [, , a, b, axis, extra] = process.argv;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
const doc = await io.read(a);
let dropped = 0;
for (const m of doc.getRoot().listMeshes()) for (const p of m.listPrimitives()) if (p.getMode() !== 4) { m.removePrimitive(p); p.dispose(); dropped++; }
if (axis && axis !== '-') {
  // principal axis of the planform from all vertices in world space
  let sx = 0, sz = 0, n = 0; const pts = [];
  for (const node of doc.getRoot().listNodes()) { const mesh = node.getMesh(); if (!mesh) continue; const M = node.getWorldMatrix();
    for (const p of mesh.listPrimitives()) { const P = p.getAttribute('POSITION'); const el = [0, 0, 0];
      for (let i = 0; i < P.getCount(); i += 3) { P.getElement(i, el); const x = M[0] * el[0] + M[4] * el[1] + M[8] * el[2] + M[12], z = M[2] * el[0] + M[6] * el[1] + M[10] * el[2] + M[14]; pts.push(x, z); sx += x; sz += z; n++; } } }
  const mx = sx / n, mz = sz / n; let cxx = 0, czz = 0, cxz = 0;
  for (let i = 0; i < pts.length; i += 2) { const dx = pts[i] - mx, dz = pts[i + 1] - mz; cxx += dx * dx; czz += dz * dz; cxz += dx * dz; }
  const ang = 0.5 * Math.atan2(2 * cxz, cxx - czz); // direction of the major axis from +X
  let turn = (axis === 'x' ? 0 : Math.PI / 2) - ang; turn = -turn; turn += (+extra || 0) * Math.PI / 180;
  // rotation about Y by -turn... applied as a parent node
  const sc = doc.getRoot().listScenes()[0];
  const top = doc.createNode('yaw').setRotation([0, Math.sin(turn / 2), 0, Math.cos(turn / 2)]);
  for (const c of sc.listChildren()) { sc.removeChild(c); top.addChild(c); }
  sc.addChild(top);
  console.log('major axis at', (ang * 180 / Math.PI).toFixed(1), 'deg from +X; turned', (turn * 180 / Math.PI).toFixed(1));
}
await doc.transform(prune());
await io.write(b, doc);
console.log('dropped', dropped, 'non-triangle primitives');

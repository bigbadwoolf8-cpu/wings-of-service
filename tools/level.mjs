// level a model posted in a flying attitude: pitch from the fuselage line (y against z near the
// centreline), roll from the wings (y against x away from it); a parent node turns it back
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
const [, , a, b] = process.argv;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
const doc = await io.read(a);
const pts = [];
for (const node of doc.getRoot().listNodes()) { const mesh = node.getMesh(); if (!mesh) continue; const M = node.getWorldMatrix();
  for (const p of mesh.listPrimitives()) { const P = p.getAttribute('POSITION'); const e = [0, 0, 0];
    for (let i = 0; i < P.getCount(); i++) { P.getElement(i, e); pts.push(M[0] * e[0] + M[4] * e[1] + M[8] * e[2] + M[12], M[1] * e[0] + M[5] * e[1] + M[9] * e[2] + M[13], M[2] * e[0] + M[6] * e[1] + M[10] * e[2] + M[14]); } } }
let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9;
for (let i = 0; i < pts.length; i += 3) { x0 = Math.min(x0, pts[i]); x1 = Math.max(x1, pts[i]); z0 = Math.min(z0, pts[i + 2]); z1 = Math.max(z1, pts[i + 2]); }
const cx = (x0 + x1) / 2, span = x1 - x0, len = z1 - z0;
const fit = (sel, ax) => { let n = 0, sa = 0, sy = 0, saa = 0, say = 0; for (let i = 0; i < pts.length; i += 3) { if (!sel(i)) continue; const u = pts[i + ax], y = pts[i + 1]; n++; sa += u; sy += y; saa += u * u; say += u * y; } return (n * say - sa * sy) / (n * saa - sa * sa); };
// fuselage: the middle 60% of the length near the centreline (the fin and nose leave it out)
const kz = fit(i => Math.abs(pts[i] - cx) < span * 0.03 && pts[i + 2] > z0 + len * 0.2 && pts[i + 2] < z1 - len * 0.2, 2);
const kx = fit(i => Math.abs(pts[i] - cx) > span * 0.3, 0);
const pitch = Math.atan(kz), roll = Math.atan(kx);
console.log('pitch', (pitch * 180 / Math.PI).toFixed(2), 'roll', (roll * 180 / Math.PI).toFixed(2));
// undo: rotate about X by +pitch (y = kz*z  -> level) and about Z by -roll
const qx = [Math.sin(pitch / 2), 0, 0, Math.cos(pitch / 2)], qz = [0, 0, Math.sin(-roll / 2), Math.cos(-roll / 2)];
const mul = (p, q) => [p[3] * q[0] + p[0] * q[3] + p[1] * q[2] - p[2] * q[1], p[3] * q[1] - p[0] * q[2] + p[1] * q[3] + p[2] * q[0], p[3] * q[2] + p[0] * q[1] - p[1] * q[0] + p[2] * q[3], p[3] * q[3] - p[0] * q[0] - p[1] * q[1] - p[2] * q[2]];
const sc = doc.getRoot().listScenes()[0];
const top = doc.createNode('level').setRotation(mul(qz, qx));
for (const c of sc.listChildren()) { sc.removeChild(c); top.addChild(c); }
sc.addChild(top);
await io.write(b, doc);

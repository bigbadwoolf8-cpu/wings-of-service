// Repaint the base-colour textures of the game's aircraft models in a plain neutral grey so that no
// national insignia, unit markings, serials or service lettering remain. Large dark areas (tyres,
// nozzles, intakes, radomes, anti-glare panels) keep their colour, but small details inside them, such
// as lettering, are smoothed away. Glass and cockpit-interior materials are left alone.
// usage: node repaint.mjs in.glb out.glb
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import sharp from 'sharp';

const [, , inp, out] = process.argv;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
const doc = await io.read(inp);
const SKIP = /glass|canop|cockpit|interior|panel|pilot|seat|instrument|hud|screen|dial|gauge/i;
const done = new Map();
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

for (const mat of doc.getRoot().listMaterials()) {
  const tex = mat.getBaseColorTexture();
  if (!tex || SKIP.test(mat.getName() || '') || mat.getAlphaMode() === 'BLEND') continue;
  if (done.has(tex)) continue;
  const img = tex.getImage(); if (!img) continue;
  const src = sharp(Buffer.from(img));
  const { width: W, height: H } = await src.metadata();
  const raw = await src.clone().ensureAlpha().raw().toBuffer();
  const rb = Math.max(6, Math.round(W / 20)), rbb = Math.max(8, Math.round(W / 12));
  const blur = await src.clone().ensureAlpha().blur(rb / 2).raw().toBuffer();
  const blur2 = await src.clone().ensureAlpha().blur(rbb / 2).raw().toBuffer();
  const lum = (b, i) => (0.2126 * b[i] + 0.7152 * b[i + 1] + 0.0722 * b[i + 2]) / 255;
  let mean = 0, n = 0;
  for (let i = 0; i < raw.length; i += 16) { mean += lum(blur2, i); n++; }
  mean /= n;
  const o = Buffer.alloc(raw.length);
  const P = [158, 162, 166]; // neutral light grey paint (sRGB)
  for (let i = 0; i < raw.length; i += 4) {
    const L = lum(raw, i), Lb = lum(blur, i), Lbb = lum(blur2, i);
    const dark = smooth(0.2, 0.1, Lb);                 // inside a large dark area
    const s = Math.min(1.08, Math.max(0.8, 0.95 + 0.35 * (Lbb - mean)));
    const keepOrig = (dark > 0.92 && L < 0.16) ? 1 : 0; // dark detail stays deep inside dark areas (tyre tread, nozzle petals)
    for (let c = 0; c < 3; c++) {
      const paint = P[c] * s;
      const gl = 255 * Lb;
      const darkCol = keepOrig ? raw[i + c] : (blur[i + c] * 0.15 + gl * 0.85);
      o[i + c] = Math.round(paint * (1 - dark) + darkCol * dark);
    }
    o[i + 3] = raw[i + 3];
  }
  const png = await sharp(o, { raw: { width: W, height: H, channels: 4 } }).webp({ quality: 88 }).toBuffer();
  tex.setImage(new Uint8Array(png)).setMimeType('image/webp');
  done.set(tex, true);
}
// a painted texture shows as painted: drop colour tints from the material
for (const mat of doc.getRoot().listMaterials()) { const t = mat.getBaseColorTexture(); if (t && done.has(t)) { const f = mat.getBaseColorFactor(); mat.setBaseColorFactor([1, 1, 1, f[3]]); } }
const untextured = doc.getRoot().listTextures().length === 0;
// untextured markings (flat-coloured insignia meshes): saturated blues become neutral grey
for (const mat of doc.getRoot().listMaterials()) {
  if (mat.getBaseColorTexture() || SKIP.test(mat.getName() || '')) continue;
  const [r, g, b, a] = mat.getBaseColorFactor(), mx = Math.max(r, g, b), mn = Math.min(r, g, b), sat = mx > 0 ? (mx - mn) / mx : 0;
  if (untextured && a > 0.95) { const l = 0.2126 * r + 0.7152 * g + 0.0722 * b; if (l > 0.12) { const v = 0.5 + 0.25 * Math.min(1, l); mat.setBaseColorFactor([v, v, v * 1.02, a]); } continue; }
  if (sat > 0.5 && b === mx && b > r * 1.6) { const l = 0.2126 * r + 0.7152 * g + 0.0722 * b; mat.setBaseColorFactor([l * 1.2 + 0.15, l * 1.2 + 0.15, l * 1.2 + 0.16, a]); }
}
// emissive maps can carry lettering too: drop them on painted materials
for (const mat of doc.getRoot().listMaterials()) if (!SKIP.test(mat.getName() || '') && mat.getEmissiveTexture()) { mat.setEmissiveTexture(null); mat.setEmissiveFactor([0, 0, 0]); }
// lettering and badges modelled as flat untextured meshes: remove thin flat pieces that sit on the skin
{
  const mul = (m, v) => [m[0] * v[0] + m[4] * v[1] + m[8] * v[2] + m[12], m[1] * v[0] + m[5] * v[1] + m[9] * v[2] + m[13], m[2] * v[0] + m[6] * v[1] + m[10] * v[2] + m[14]];
  const items = []; let gmin = [1e9, 1e9, 1e9], gmax = [-1e9, -1e9, -1e9];
  for (const node of doc.getRoot().listNodes()) {
    const mesh = node.getMesh(); if (!mesh) continue; const M = node.getWorldMatrix();
    for (const pr of mesh.listPrimitives()) {
      const P = pr.getAttribute('POSITION'); if (!P) continue;
      const mn = [1e9, 1e9, 1e9], mx = [-1e9, -1e9, -1e9], v = [0, 0, 0];
      for (let i = 0; i < P.getCount(); i++) { const w = mul(M, P.getElement(i, v)); for (let k = 0; k < 3; k++) { mn[k] = Math.min(mn[k], w[k]); mx[k] = Math.max(mx[k], w[k]); gmin[k] = Math.min(gmin[k], w[k]); gmax[k] = Math.max(gmax[k], w[k]); } }
      items.push({ mesh, pr, mn, mx });
    }
  }
  const L = Math.max(gmax[0] - gmin[0], gmax[1] - gmin[1], gmax[2] - gmin[2]);
  let removed = 0;
  for (const it of items) {
    const m = it.pr.getMaterial(); if (!m || m.getBaseColorTexture() || SKIP.test(m.getName() || '')) continue;
    const d = [0, 1, 2].map(k => it.mx[k] - it.mn[k]).sort((a, b) => a - b);
    const flat = d[0] < 0.004 * L && d[2] > 0.03 * L && d[1] > 0.008 * L;
    if (flat && untexturedModelHasTex(doc)) { it.mesh.removePrimitive(it.pr); removed++; }
  }
  if (removed) console.log('removed', removed, 'flat marking meshes');
}
function untexturedModelHasTex(d) { return d.getRoot().listTextures().length > 0; }
// vertex colours can carry a livery too
for (const me of doc.getRoot().listMeshes()) for (const pr of me.listPrimitives()) if (pr.getAttribute('COLOR_0') && !SKIP.test((pr.getMaterial() && pr.getMaterial().getName()) || '')) pr.setAttribute('COLOR_0', null);
await io.write(out, doc);
console.log(out, done.size, 'textures repainted');

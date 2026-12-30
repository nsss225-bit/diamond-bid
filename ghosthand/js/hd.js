/* Scanned props from Poly Haven, unpacked and drawn as instances */
import { THREE } from './core.js';
import { M, lit } from './gfx.js';
import { GEO, TEX } from './hd-data.js';

const T = {}, G = {}, mats = {}, list = {}, o = new THREE.Object3D();
export async function loadHd(aniso = 4) {
  const L = new THREE.TextureLoader(), jobs = [];
  for (const k in TEX) for (const s of 'cnr') jobs.push(L.loadAsync(`assets/hd/${k}_${s}.webp`).then(t => { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = aniso; if (s === 'c') t.colorSpace = THREE.SRGBColorSpace; T[k + s] = t; }).catch(() => {}));
  await Promise.all(jobs);
}
const bytes = s => { const b = atob(s), a = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) a[i] = b.charCodeAt(i); return a.buffer; };
export function hdGeo(k) {
  if (G[k]) return G[k]; const d = GEO[k], p = new Int16Array(bytes(d.p)), n = new Int8Array(bytes(d.n)), P = new Float32Array(p.length), N = new Float32Array(n.length); for (let i = 0; i < p.length; i++) { P[i] = p[i] * d.s; N[i] = n[i] / 127; }
  let U; if (d.uf) U = new Float32Array(bytes(d.u)); else { const u = new Int16Array(bytes(d.u)); U = new Float32Array(u.length); for (let i = 0; i < u.length; i++) U[i] = u[i] / 4096; }
  const g = G[k] = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(N, 3)); g.setAttribute('uv', new THREE.BufferAttribute(U, 2)); g.setIndex(new THREE.BufferAttribute(new Uint16Array(bytes(d.i)), 1)); g.computeBoundingSphere(); g.computeBoundingBox(); return g;
}
export function hdMat(k) {
  const t = GEO[k].t; if (mats[t]) return mats[t]; const x = TEX[t], leaf = t === 'fern' || t === 'shrub', p = { map: T[t + 'c'], normalMap: T[t + 'n'], roughnessMap: T[t + 'r'], metalness: 0, roughness: 1 }; if (x.m && !leaf) { p.metalnessMap = T[t + 'r']; p.metalness = .8; } if (x.a) p.alphaTest = .5; if (leaf || x.a) p.side = THREE.DoubleSide;
  return mats[t] = lit(new THREE.MeshStandardMaterial(p), { key: 'hd' });
}
export const hdSize = k => GEO[k].size;
export function hdMesh(k, s = 1) { const m = new THREE.Mesh(hdGeo(k), hdMat(k)); m.scale.setScalar(s); m.castShadow = m.receiveShadow = true; return m; }
/* stand prop k with its base at y */
export function put(k, x, y, z, ry = 0, s = 1, rx = 0, rz = 0) { o.position.set(x, y, z); o.rotation.set(rx, ry, rz); Array.isArray(s) ? o.scale.set(...s) : o.scale.setScalar(s); o.updateMatrix(); (list[k] = list[k] || []).push(o.matrix.clone()); }
export function flushHd(scene) { for (const k in list) { /* grouped by area so that what is behind you is skipped */ const B = {}; for (const m of list[k]) { const q = `${Math.floor(m.elements[12] / 64)},${Math.floor(m.elements[14] / 64)}`; (B[q] = B[q] || []).push(m); } for (const q in B) { const im = new THREE.InstancedMesh(hdGeo(k), hdMat(k), B[q].length); B[q].forEach((m, i) => im.setMatrixAt(i, m)); im.castShadow = k[0] !== 'f'; im.receiveShadow = true; im.computeBoundingSphere(); scene.add(im); } delete list[k]; } }

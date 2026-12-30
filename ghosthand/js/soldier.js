/* The occupiers: one skinned model, recoloured per rank, with weapon IK and a ragdoll. */
import { THREE, V3, Q4, G, clamp, lerp, damp, rand, v3, wrap } from './core.js';
import { M, lit, canvasTex, TX } from './gfx.js';
import { groundAt, heightAt, near } from './world.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import MODEL from './soldier-model.js';
import { makeGun, mine } from './guns.js';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';

let base, clips, mats = {}, visors = {};
const FIX = 'assets/';
const DYE = '#include <map_fragment>\n{ vec3 t=diffuseColor.rgb; float w=smoothstep(.10,.26,t.r-t.b)*smoothstep(.16,.32,t.g); float l=dot(t,vec3(.4,.5,.1)); diffuseColor.rgb=mix(t*uDye2,uDye*(l*1.9),w); }';
export async function loadSoldier() {
  const tl = new THREE.TextureLoader(), [g, col, nor] = await Promise.all([new GLTFLoader().parseAsync(Uint8Array.from(atob(MODEL), c => c.charCodeAt(0)).buffer, ''), tl.loadAsync(FIX + 'soldier-color.jpg'), tl.loadAsync(FIX + 'soldier-normal.jpg')]);
  col.flipY = nor.flipY = false; col.colorSpace = THREE.SRGBColorSpace; col.anisotropy = 4; base = g.scene; clips = Object.fromEntries(g.animations.map(a => [a.name, a]));
  /* the painted armour is the only warm, bright part of the texture, so it can be re-dyed on its own */
  const dye = { trooper: [0x596068, 0xff2a18, .35], guard: [0x6e6852, 0xff2a18, .35], elite: [0x8f1c14, 0xffa030, .5], marshal: [0xe9e2d2, 0xffc24a, .3] };
  mats.ghost = mine({ map: col, normalMap: nor, roughness: .78, metalness: .05 }, { body: true, key: 'ghost', uniforms: { uDye: { value: new THREE.Color(0x59614a) }, uDye2: { value: new V3(1.25, 1.25, 1.15) } }, fhead: 'uniform vec3 uDye,uDye2;', map: DYE.replace('float l=dot','float rd=smoothstep(.10,.30,t.r-max(t.g,t.b)*1.7); w*=1.-rd; t=mix(t,vec3(.05,.16,.14),rd); t=mix(t,vec3(dot(t,vec3(.33))),.6); float l=dot') }); visors.ghost = mine({ color: 0x2f3d3a, roughness: .10, metalness: .85, emissive: 0x2ad8b8, emissiveIntensity: .035 }, { body: true });
  for (const k in dye) {
    const c = { value: new THREE.Color(dye[k][0]) }; mats[k] = lit(new THREE.MeshStandardMaterial({ map: col, normalMap: nor, roughness: .62, metalness: dye[k][2] }), { key: 'soldier', heat: { value: 1 }, uniforms: { uDye: c, uDye2: { value: new V3(.85, .85, .85) } }, fhead: 'uniform vec3 uDye,uDye2;', map: DYE });
    visors[k] = lit(new THREE.MeshStandardMaterial({ color: 0x050505, roughness: .15, metalness: .6, emissive: dye[k][1], emissiveIntensity: k === 'marshal' ? 1.6 : 2.6 }), { key: 'lit', heat: { value: 1 } });
  }
}

const AL = new V3(0, 1, 0), qa = new Q4(), qb = new Q4(), qc = new Q4(), sa = new V3(), a = new V3(), b = new V3(), c = new V3(), d = new V3(), e = new V3(), f = new V3(), m4 = new THREE.Matrix4();
export const wp = (bn, o) => o.setFromMatrixPosition(bn.matrixWorld);
export const wq = (bn, o) => { bn.matrixWorld.decompose(sa, o, _s); return o; }; const _s = new V3();
export function setWQ(bn, q) { wq(bn.parent, qc).invert(); bn.quaternion.copy(qc.multiply(q)); bn.updateMatrixWorld(true); }
/* turn a bone so that its child lies along `dir` */
export function aimBone(bn, child, dir) { wp(bn, e); wp(child, f).sub(e).normalize(); qa.setFromUnitVectors(f, dir); wq(bn, qb).premultiply(qa); setWQ(bn, qb); }
const pole = new V3(), t1 = new V3(), t2 = new V3();
export function ik(up, fo, ha, target, pl) {
  wp(up, a); wp(fo, b); wp(ha, c); const L1 = a.distanceTo(b), L2 = b.distanceTo(c); d.subVectors(target, a); const D = clamp(d.length(), .05, (L1 + L2) * .995); d.normalize();
  const ca = clamp((L1 * L1 + D * D - L2 * L2) / (2 * L1 * D), -1, 1), sn = Math.sqrt(1 - ca * ca); pole.copy(pl).addScaledVector(d, -pl.dot(d)).normalize(); t1.copy(d).multiplyScalar(ca).addScaledVector(pole, sn); const elbow = t2.copy(a).addScaledVector(t1, L1); const dir2 = new V3().copy(a).addScaledVector(d, D).sub(elbow).normalize(); aimBone(up, fo, t1); aimBone(fo, ha, dir2);
}

/* turn a hand so its fingers run along `dir` with the index-finger side towards `across` */
const h1 = new V3(), h2 = new V3(), h3 = new V3(), hm = new THREE.Matrix4(), hq = new Q4(), hq2 = new Q4();
const basis = (d, ac, q) => { h1.copy(d).normalize(); h2.copy(ac).addScaledVector(h1, -ac.dot(h1)).normalize(); h3.crossVectors(h1, h2); return q.setFromRotationMatrix(hm.makeBasis(h1, h2, h3)); };
export function turnHand(B, side, dir, across) { const H = B[side + 'Hand'], u = new V3(), v = new V3(), w = new V3(), m = new V3(); wp(H, u); wp(B[side + 'HandMiddle1'], m); wp(B[side + 'HandIndex1'], v); wp(B[side + 'HandPinky1'], w); basis(m.sub(u), v.sub(w), hq).invert(); basis(dir, across, hq2).multiply(hq); wq(H, qb).premultiply(hq2); setWQ(H, qb); }

const RAG = ['Hips', 'Spine2', 'Neck', 'HeadTop_End', 'LeftArm', 'LeftForeArm', 'LeftHand', 'RightArm', 'RightForeArm', 'RightHand', 'LeftUpLeg', 'LeftLeg', 'LeftFoot', 'RightUpLeg', 'RightLeg', 'RightFoot'];
const LINKS = [[0, 1], [1, 2], [2, 3], [1, 4], [1, 7], [2, 4], [2, 7], [4, 7], [4, 5], [5, 6], [7, 8], [8, 9], [0, 10], [0, 13], [10, 13], [10, 11], [11, 12], [13, 14], [14, 15], [1, 10], [1, 13], [4, 10], [7, 13], [4, 13], [7, 10], [1, 3], [4, 3], [7, 3]];
const RAD = [.13, .13, .08, .1, .08, .06, .05, .08, .06, .05, .1, .08, .06, .1, .08, .06];

export class Rig {
  constructor(scene, kind, long) {
    this.kind = kind; this.scene = scene; this.root = new THREE.Group(); this.model = SkeletonUtils.clone(base); this.root.add(this.model); scene.add(this.root); this.B = {}; this.fingers = [];
    this.model.traverse(o => { if (/^mixamorig/.test(o.name)) { const n = o.name.replace(/^mixamorig:?/, ''); this.B[n] = o; if (/Hand(Index|Middle|Ring|Pinky)[123]/.test(n)) this.fingers.push([o, n]); } if (o.isSkinnedMesh) { o.material = /visor/i.test(o.name) ? visors[kind] : mats[kind]; o.castShadow = true; o.receiveShadow = true; o.boundingSphere = new THREE.Sphere(new V3(0, 0, 0), 260); o.frustumCulled = true; } });
    this.setup(long); this.aim = 0; this.pitch = 0; this.look = 0; this.spd = 0; this.recoil = 0; this.dead = false; this.flinch = 0; this.scale = kind === 'marshal' ? 1.06 : kind === 'elite' ? 1.05 : 1; this.root.scale.setScalar(this.scale); this.t = rand(9); this.extras();
  }
  setup(long) {
    this.mixer = new THREE.AnimationMixer(this.model); this.act = {}; for (const k of ['Idle', 'Walk', 'Run']) { const x = this.act[k] = this.mixer.clipAction(clips[k]); x.play(); x.setEffectiveWeight(k === 'Idle' ? 1 : 0); x.time = rand(1); }
    this.gun = makeGun(long ? 'long' : 'wren'); this.root.add(this.gun);
  }
  extras() {
    this.model.updateMatrixWorld(true); const put = (bn, mesh, x, y, z) => { mesh.scale.multiplyScalar(100); mesh.position.set(x, y, z); mesh.castShadow = true; this.B[bn].add(mesh); return mesh; }; const bx = (w, h, dd, m) => new THREE.Mesh(new THREE.BoxGeometry(w, h, dd), m);
    if (this.kind === 'marshal') {
      const g = new THREE.PlaneGeometry(.50, 1.12, 10, 10); g.translate(0, -.57, 0); const cm = lit(new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: .85, map: canvasTex(256, 512, (x) => { x.fillStyle = '#5e0f0c'; x.fillRect(0, 0, 256, 512); x.fillStyle = x.strokeStyle = '#d9a441'; x.fillRect(0, 0, 10, 512); x.fillRect(246, 0, 10, 512); x.fillRect(0, 500, 256, 12); TX.emblem(x, 128, 210, 56); }) }), { key: 'cape', heat: { value: .7 }, vertex: 'float cy=1.-uv.y; transformed.z+=.02-transformed.x*transformed.x*(2.2-cy*1.1)+cy*.10+sin(uTime*2.6+position.x*5.+cy*4.)*.05*cy; transformed.x*=1.+cy*.38;' });
      this.cape = new THREE.Mesh(g, cm); this.cape.castShadow = true; this.root.add(this.cape);
    }
  }
  /* aim 0 = weapon carried low, 1 = shouldered */
  update(dt, o) {
    if (this.dead) return this.ragStep(dt); const s = o.speed; this.spd = damp(this.spd, s, 8, dt); this.aim = damp(this.aim, o.aim, 7, dt); this.pitch = damp(this.pitch, o.pitch || 0, 9, dt); this.look = damp(this.look, o.look || 0, 5, dt); this.recoil = damp(this.recoil, 0, 12, dt); this.flinch = damp(this.flinch, 0, 5, dt);
    const w = clamp(this.spd / 1.2), r = clamp((this.spd - 1.8) / 1.8); this.act.Idle.setEffectiveWeight(1 - w); this.act.Walk.setEffectiveWeight(w * (1 - r)); this.act.Run.setEffectiveWeight(w * r); this.act.Walk.timeScale = clamp(this.spd / 1.55, .6, 1.5); this.act.Run.timeScale = clamp(this.spd / 4, .7, 1.3);
    this.mixer.update(dt); const B = this.B; this.t += dt;
    B.Spine1.rotation.x += this.pitch * -.35 * this.aim + this.flinch * .3; B.Spine2.rotation.y += this.aim * -.0; B.Head.rotation.y += this.look * .8; B.Head.rotation.x += -this.pitch * .4 * this.aim;
    this.root.updateMatrixWorld(true); wq(this.root, qa); const Q = qa.clone(), k = this.aim, S = this.scale; wp(B.Spine2, a);
    /* body space: x right, y up, -z forward */
    const br = Math.sin(this.t * 1.6) * .008; const off = new V3(lerp(.10, .13, k), lerp(-.06, .20, k) + br, lerp(-.26, -.30, k) + this.recoil * .06).multiplyScalar(S).applyQuaternion(Q); this.gun.position.copy(a).add(off); this.root.worldToLocal(this.gun.position);
    this.gun.rotation.set(lerp(-.5, this.pitch, k) + this.recoil * .06, lerp(.75, 0, k), 0, 'YXZ'); this.gun.updateMatrixWorld(true);
    const gq = wq(this.gun, new Q4()), rh = new V3(...this.gun.rh).applyMatrix4(this.gun.matrixWorld), lh = new V3(...this.gun.lh).applyMatrix4(this.gun.matrixWorld);
    ik(B.RightArm, B.RightForeArm, B.RightHand, rh, new V3(.55, -1, .35).applyQuaternion(Q)); ik(B.LeftArm, B.LeftForeArm, B.LeftHand, lh, new V3(-.5, -1, -.1).applyQuaternion(Q));
    /* hands wrap the grip and the fore-end */
    turnHand(B, 'Right', new V3(-.20, -.35, -1).applyQuaternion(gq), new V3(-.1, 1, -.3).applyQuaternion(gq)); turnHand(B, 'Left', new V3(.62, .22, -.75).applyQuaternion(gq), new V3(-.7, .1, -.7).applyQuaternion(gq));
    for (const [bn, n] of this.fingers) bn.rotation.x += (n.endsWith('1') ? .7 : 1.0);
    if (this.cape) { wp(B.Neck, a); this.root.worldToLocal(a); this.cape.position.set(a.x, a.y - .04, a.z + .23); this.cape.rotation.x = -.02 - this.spd * .12; }
  }
  joint(n, o) { return wp(this.B[n], o); }
  muzzle(o) { return o.set(...this.gun.muz).applyMatrix4(this.gun.matrixWorld); }

  /* ---------- death ---------- */
  die(impulse, part, vel) {
    this.dead = true; this.root.updateMatrixWorld(true); this.p = RAG.map(n => wp(this.B[n], new V3())); this.o = this.p.map(p => p.clone().addScaledVector(vel || v3(), -1 / 60)); this.len = LINKS.map(([i, j]) => this.p[i].distanceTo(this.p[j])); this.rq = {}; for (const n in this.B) this.rq[n] = wq(this.B[n], new Q4()); this.basis0 = this.torso(new Q4()); this.dirs0 = {}; this.age = 0; this.rest = false;
    const hit = { head: [3, 2], torso: [1, 0, 2], legs: [11, 14] }[part] || [1]; for (const i of hit) this.o[i].addScaledVector(impulse, -1 / 60); for (let i = 0; i < 16; i++) this.o[i].addScaledVector(impulse, -.22 / 60); this.o[11].x += rand(-.02, .02); this.o[14].z += rand(-.02, .02);
    for (const [x, i, y, j] of DRIVE) this.dirs0[x] = this.p[j].clone().sub(this.p[i]).normalize();
    /* the weapon drops on its own */
    this.gun.updateMatrixWorld(true); this.gv = impulse.clone().multiplyScalar(.12).add(v3(rand(-.6, .6), 1.4, rand(-.6, .6))); this.gw = v3(rand(-5, 5), rand(-4, 4), rand(-5, 5)); const wm = this.gun.matrixWorld.clone(), par = this.root.parent; par.add(this.gun); wm.decompose(this.gun.position, this.gun.quaternion, this.gun.scale); this.gunRest = false;
  }
  torso(q) { const P = this.p, y = t1.subVectors(P[1], P[0]).normalize(), x = t2.subVectors(P[7], P[4]).add(P[13]).sub(P[10]); x.addScaledVector(y, -x.dot(y)).normalize(); const z = new V3().crossVectors(x, y); m4.makeBasis(x, y, z); return q.setFromRotationMatrix(m4); }
  ragStep(dt) {
    if (!this.gunRest) { const g = this.gun; this.gv.y -= 9.8 * dt; g.position.addScaledVector(this.gv, dt); g.rotation.x += this.gw.x * dt; g.rotation.y += this.gw.y * dt; g.rotation.z += this.gw.z * dt; const h = groundAt(g.position.x, g.position.z, g.position.y + .1, .2, 0) + .04; if (g.position.y < h) { g.position.y = h; g.rotation.set(0, g.rotation.y, Math.PI / 2 * .96); this.gunRest = true; } }
    if (this.rest) return; this.age += dt; const P = this.p, O = this.o; let n = Math.max(1, Math.min(4, Math.round(dt * 60))), moved = 0; const h = Math.min(dt / n, 1 / 40);
    while (n--) {
      for (let i = 0; i < 16; i++) { const p = P[i], o = O[i], vx = (p.x - o.x) * .985, vy = (p.y - o.y) * .985, vz = (p.z - o.z) * .985; o.copy(p); p.x += vx; p.y += vy - 9.8 * h * h; p.z += vz; moved = Math.max(moved, Math.abs(vx) + Math.abs(vy) + Math.abs(vz)); }
      for (let it = 0; it < 7; it++) {
        for (let k = 0; k < LINKS.length; k++) { const [i, j] = LINKS[k], p = P[i], q = P[j]; let dx = q.x - p.x, dy = q.y - p.y, dz = q.z - p.z; const l = Math.hypot(dx, dy, dz) || 1e-4, s = (l - this.len[k]) / l * .5; dx *= s; dy *= s; dz *= s; p.x += dx; p.y += dy; p.z += dz; q.x -= dx; q.y -= dy; q.z -= dz; }
        for (let i = 0; i < 16; i++) { const p = P[i], g = groundAt(p.x, p.z, O[i].y - RAD[i] * .5, .12, 0) + RAD[i]; if (p.y < g) { p.y = g; O[i].x += (p.x - O[i].x) * .45; O[i].z += (p.z - O[i].z) * .45; O[i].y = Math.max(O[i].y, p.y - .01); }
          for (const c of near(p.x, p.z)) { if (c.dead || p.y > c.y1 - .02 || p.y < c.y0 || p.x < c.x0 || p.x > c.x1 || p.z < c.z0 || p.z > c.z1) continue; const l = p.x - c.x0, r = c.x1 - p.x, u = p.z - c.z0, w = c.z1 - p.z, m = Math.min(l, r, u, w); if (m > .6) continue; if (m === l) p.x = c.x0 - .01; else if (m === r) p.x = c.x1 + .01; else if (m === u) p.z = c.z0 - .01; else p.z = c.z1 + .01; } }
      }
    }
    if (this.age > 2.5 && moved < .0025 || this.age > 8) this.rest = true; this.pose();
  }
  pose() {
    const P = this.p, B = this.B, T = this.torso(new Q4()), dq = T.clone().multiply(this.basis0.clone().invert()); this.root.position.x = 0; this.root.position.y = 0; this.root.position.z = 0; this.root.rotation.set(0, 0, 0); this.root.updateMatrixWorld(true);
    const H = B.Hips; H.position.copy(H.parent.worldToLocal(P[0].clone())); setWQ(H, qb.copy(this.rq.Hips).premultiply(dq)); for (const n of ['Spine', 'Spine1', 'Spine2', 'LeftShoulder', 'RightShoulder']) setWQ(B[n], qb.copy(this.rq[n]).premultiply(dq));
    for (const [n, i, , j] of DRIVE) { const now = t1.subVectors(P[j], P[i]).normalize(), was = t2.copy(this.dirs0[n]).applyQuaternion(dq); qa.setFromUnitVectors(was, now); setWQ(B[n], qb.copy(this.rq[n]).premultiply(dq).premultiply(qa)); }
    if (this.cape) { this.cape.position.copy(P[2]).y = Math.max(P[2].y - .06, heightAt(P[2].x, P[2].z) + .05); this.cape.quaternion.copy(T); }
  }
}
const DRIVE = [['Neck', 2, '', 3], ['Head', 2, '', 3], ['LeftArm', 4, '', 5], ['LeftForeArm', 5, '', 6], ['RightArm', 7, '', 8], ['RightForeArm', 8, '', 9], ['LeftUpLeg', 10, '', 11], ['LeftLeg', 11, '', 12], ['RightUpLeg', 13, '', 14], ['RightLeg', 14, '', 15]];

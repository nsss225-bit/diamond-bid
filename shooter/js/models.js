'use strict';
/* People (one skinned mesh each, posed with inverse kinematics), weapons, buggy, plane, parachute, loot. */
const BN = ['hips', 'spine', 'head', 'uaL', 'laL', 'uaR', 'laR', 'ulL', 'llL', 'ftL', 'ulR', 'llR', 'ftR'];
const BP = [[0, .95, 0], [0, 1.0, 0], [0, 1.5, 0], [-.205, 1.43, 0], [-.205, 1.14, 0], [.205, 1.43, 0], [.205, 1.14, 0], [-.1, .92, 0], [-.1, .49, 0], [-.1, .08, 0], [.1, .92, 0], [.1, .49, 0], [.1, .08, 0]], BPAR = [-1, 0, 1, 1, 3, 1, 5, 0, 7, 8, 0, 10, 11];
const OUTFITS = [
  { sh: 0x9a8562, pt: 0x5b4c3a, vs: 0x4a4a34, sc: 0xa82a1c, bp: 0x1f6f6a, hm: 0x6b6448 },
  { wrap: 1, sh: 0x6f7355, pt: 0x4e4a38, vs: 0x3a3b2d, sc: 0xc9b48a, bp: 0x4a3b2a, hm: 0x4c5038 }, { sh: 0xc2ab80, pt: 0x7a6a4e, vs: 0x5d4a33, sc: 0x2d3a44, bp: 0x6b4a2c, hm: 0x8a7a58 },
  { wrap: 1, sh: 0x4d4b47, pt: 0x33312e, vs: 0x24221f, sc: 0x7b1f16, bp: 0x2b2a28, hm: 0x2f2d2a }, { sh: 0x8a5a3a, pt: 0x463a2e, vs: 0x3d2f22, sc: 0xd6c5a0, bp: 0x59452e, hm: 0x5b4a35 },
  { wrap: 1, sh: 0x5c6e72, pt: 0x3f4344, vs: 0x33383a, sc: 0xc27a2a, bp: 0x3a4a4c, hm: 0x49565a }, { sh: 0xb59f86, pt: 0x3f3a33, vs: 0x6a3022, sc: 0x222222, bp: 0x7a5a36, hm: 0x7b6a52 },
];
const SKIN = [0xb07a52, 0x8a5a3a, 0xc6906a, 0x6d452c];
function personGeo(o, skin) {
  const G = new Merger(), L = (r, s = 12) => loft(r, s), thick = r => loft(r.map(([y, a, b, ...c]) => [y, a * 1.16, b * 1.12, ...c]), 10), A = (g, c, b, m, x) => { if (m) g.applyMatrix4(m); if (b === 2) g.translate(0, -.04, 0); G.add(g, c, null, { bone: b, ...x }); };
  /* pelvis, torso */
  A(L([[.82, .12, .10], [.88, .165, .125], [.97, .16, .118], [1.04, .148, .108]]), o.pt, 0); A(L([[1.0, .168, .13], [1.045, .168, .13]]), 0x3a2817, 0);
  A(L([[.99, .15, .108], [1.08, .152, .112], [1.2, .178, .125], [1.33, .196, .128], [1.42, .178, .11], [1.475, .10, .085], [1.52, .062, .066]], 16), o.sh, 1);
  /* vest, pouches, straps, pack */
  A(L([[1.07, .166, .137], [1.12, .178, .15], [1.27, .194, .158], [1.36, .178, .148], [1.405, .13, .12]], 16), o.vs, 1);
  for (const x of [-.105, 0, .105]) { A(rbox(.088, .13, .05, .012), o.vs, 1, at(x, 1.135, -.165, .06)); A(rbox(.092, .045, .056, .01), o.bp, 1, at(x, 1.185, -.166)); } A(rbox(.07, .1, .035, .01), 0x22201c, 1, at(-.11, 1.3, -.155, .1));
  for (const s of [-1, 1]) A(rbox(.045, .03, .29, .01), 0x3a2f22, 1, at(s * .12, 1.43, .0));
  A(rbox(.29, .38, .15, .05), o.bp, 1, at(0, 1.27, .215)); A(rbox(.22, .15, .06, .03), o.bp, 1, at(0, 1.18, .30)); A(cyl(.06, .06, .36, 12), o.sc, 1, at(0, 1.5, .2, 0, 0, Math.PI / 2)); for (const s of [-.08, .08]) A(rbox(.022, .39, .165, .006), 0x2c2218, 1, at(s, 1.27, .215));
  /* head */
  A(L([[1.45, .052, .055], [1.54, .055, .06, 0, -.004]]), skin, 2); A(L([[1.515, .04, .05, 0, -.02], [1.55, .062, .078, 0, -.018], [1.60, .074, .092, 0, -.008], [1.66, .078, .099, 0, 0], [1.72, .074, .094, 0, .004], [1.765, .052, .066, 0, .006], [1.785, .015, .02, 0, .006]], 14), skin, 2);
  A(rbox(.024, .04, .03, .009), skin, 2, at(0, 1.622, -.104, .2)); for (const s of [-1, 1]) A(rbox(.018, .05, .032, .008), skin, 2, at(s * .08, 1.635, .005));
  A(L([[1.43, .125, .125, 0, -.005], [1.47, .115, .118, 0, -.01], [1.535, .078, .094, 0, -.01], [1.592, .080, .102, 0, -.012], [1.602, .07, .092, 0, -.01]], 14), o.sc, 2); /* scarf over the mouth */
  A(rbox(.15, .045, .05, .018), 0x15100c, 2, at(0, 1.655, -.082), { metal: 0 }); A(rbox(.062, .034, .012, .008), 0xc8782a, 2, at(-.036, 1.656, -.108), { metal: 1 }); A(rbox(.062, .034, .012, .008), 0xc8782a, 2, at(.036, 1.656, -.108), { metal: 1 });
  if (o.wrap) { /* wound headscarf, tail down the back */
    A(L([[1.655, .088, .108, 0, .008], [1.69, .101, .122, 0, .008], [1.745, .103, .124, 0, .01], [1.79, .084, .102, 0, .012], [1.815, .045, .055, 0, .012], [1.822, .01, .01, 0, .012]], 16), o.sc, 2); for (const [h, t, k] of [[1.69, .10, 1.0], [1.72, -.14, 1.02], [1.752, .12, .98]]) { const g = new THREE.TorusGeometry(.105 * k, .017, 7, 18); g.scale(1, 1.18, 1); A(g, o.sc, 2, at(0, h, .009, Math.PI / 2 + t, 0, t)); } A(rbox(.13, .26, .03, .014), o.sc, 2, at(.01, 1.575, .125, -.22)); A(rbox(.09, .2, .028, .012), o.sc, 2, at(-.045, 1.59, .137, -.3, 0, .12));
  } else { /* combat helmet with cover, brim, rails and strap */
    A(L([[1.662, .112, .134, 0, .010], [1.685, .114, .137, 0, .010], [1.735, .109, .130, 0, .012], [1.78, .085, .103, 0, .014], [1.803, .045, .056, 0, .014], [1.81, .008, .008, 0, .014]], 18), o.hm, 2); A(rbox(.17, .016, .055, .007), o.hm, 2, at(0, 1.682, -.133, .22)); A(L([[1.69, .1165, .1395, 0, .010], [1.704, .1155, .1385, 0, .010]], 18), 0x2a241c, 2); A(rbox(.045, .035, .02, .006), 0x2a241c, 2, at(0, 1.742, -.122, -.35)); for (const s of [-1, 1]) { A(rbox(.02, .085, .085, .009), o.hm, 2, at(s * .102, 1.635, .024)); A(rbox(.012, .022, .11, .004), 0x2a241c, 2, at(s * .114, 1.70, 0)); A(rbox(.008, .10, .016, .003), 0x2a241c, 2, at(s * .082, 1.60, -.03, .25)); }
  }
  A(L([[1.64, .0825, .104, 0, .002], [1.668, .0825, .104, 0, .002]], 14), 0x1d1712, 2);
  /* arms */
  for (const [s, u, l] of [[-1, 3, 4], [1, 5, 6]]) { const x = s * .205; A(L([[1.46, .035, .04, x], [1.435, .066, .068, x], [1.36, .06, .063, x], [1.24, .05, .052, x], [1.13, .047, .048, x], [1.11, .035, .036, x]], 10), o.sh, u); A(rbox(.05, .10, .15, .024), o.vs, u, at(x + s * .035, 1.425, 0, 0, 0, -s * .35)); A(rbox(.012, .06, .07, .004), o.sc, u, at(x + s * .06, 1.36, 0)); A(L([[1.165, .036, .036, x], [1.14, .049, .05, x], [1.06, .046, .048, x], [.95, .036, .038, x], [.925, .038, .04, x]], 10), o.sh, l); A(rbox(.07, .07, .05, .02), 0x2a251e, l, at(x, 1.13, .035)); A(rbox(.055, .10, .072, .02), 0x2c241b, l, at(x, .875, -.005)); A(rbox(.022, .05, .03, .01), 0x2c241b, l, at(x - s * .03, .885, -.035)); }
  /* jacket hem, collar, fingers, radio, bottle, knife */
  A(L([[.93, .178, .138], [.985, .168, .13], [1.03, .158, .118]], 16), o.sh, 0); for (const [s, l] of [[-1, 4], [1, 6]]) for (let i = 0; i < 4; i++) A(rbox(.016, .062, .017, .006), 0x2c241b, l, at(s * .205 - s * .012, .822, -.036 + i * .0195, 0, 0, s * .12));
  A(rbox(.055, .13, .04, .01), 0x23241f, 1, at(.13, 1.35, -.135)); A(cyl(.005, .007, .17, 5), 0x15130f, 1, at(.147, 1.49, -.13)); A(L([[0, .032], [.13, .034], [.15, .018], [.18, .016]], 9), 0x3f5a58, 1, at(-.185, 1.15, .2)); A(rbox(.03, .17, .04, .008), 0x2a1c12, 0, at(-.18, .90, .02, 0, 0, -.08));
  A(rbox(.17, .1, .055, .02), o.bp, 1, at(0, 1.36, .295)); for (const s of [-1, 1]) A(rbox(.06, .16, .1, .02), o.bp, 1, at(s * .165, 1.19, .215));
  /* legs */
  for (const [s, u, l, f] of [[-1, 7, 8, 9], [1, 10, 11, 12]]) { const x = s * .1; A(thick([[.95, .05, .06, x], [.90, .088, .098, x], [.78, .088, .097, x], [.62, .079, .086, x], [.53, .070, .075, x], [.49, .060, .064, x], [.455, .04, .045, x]]), o.pt, u); A(rbox(.03, .15, .11, .012), o.pt, u, at(x + s * .082, .70, 0)); A(rbox(.035, .15, .05, .01), 0x2a231b, u, at(x + s * .085, .82, -.02));
    A(thick([[.53, .04, .045, x], [.49, .06, .064, x], [.36, .064, .07, x, .012], [.25, .054, .058, x, .008]]), o.pt, l); A(rbox(.09, .11, .045, .02), 0x2f2a20, l, at(x, .50, -.058)); A(thick([[.27, .058, .064, x], [.16, .05, .056, x], [.07, .05, .06, x]]), 0x3a2a1c, l); A(rbox(.098, .09, .16, .03), 0x3a2a1c, f, at(x, .062, -.005)); A(rbox(.1, .06, .15, .026), 0x3a2a1c, f, at(x, .045, -.11)); A(rbox(.108, .025, .285, .01), 0x17120d, f, at(x, .013, -.045)); }
  return G.build(true);
}
const GEO = {}; let personMat;
const _a = new V3(), _b = new V3(), _c = new V3(), _d = new V3(), _m = new M4(), _q = new Q4(), _q2 = new Q4(), _e = new THREE.Euler();
const basisQ = (q, dir, bend) => { _a.copy(dir).negate(); _b.copy(bend); _c.crossVectors(_b, _a).normalize(); _b.crossVectors(_a, _c); return q.setFromRotationMatrix(_m.makeBasis(_b, _a, _c)); };
class Rig {
  constructor(outfit, skinI) {
    const key = outfit + '_' + skinI; const S = SCAN.ok, g = GEO[key] ||= S ? SCAN.person(OUTFITS[outfit], SKIN[skinI], 0) : personGeo(OUTFITS[outfit], SKIN[skinI]); if (S) { this.hi = g; this.lo = GEO[key + '_lo'] ||= SCAN.person(OUTFITS[outfit], SKIN[skinI], 1); if (BP[3][0] < -.19) for (const i of [3, 4, 5, 6]) BP[i][0] = Math.sign(BP[i][0]) * .18; } personMat ||= surfaceMat('cloth', { surf: 'cloth', vc: 1, object: 1, rim: .16 });
    this.b = BN.map((n, i) => { const b = new THREE.Bone(); b.name = n; return b; }); this.b.forEach((b, i) => { const p = BPAR[i]; if (p < 0) b.position.set(...BP[i]); else { b.position.set(BP[i][0] - BP[p][0], BP[i][1] - BP[p][1], BP[i][2] - BP[p][2]); this.b[p].add(b); } });
    this.mesh = new THREE.SkinnedMesh(g, personMat); this.mesh.add(this.b[0]); this.mesh.updateMatrixWorld(true); if (S) { /* the sculpt was made with its arms held out at 42 degrees */ const A = .733, inv = this.b.map((b, i) => { const m = new M4().makeTranslation(...BP[i]); if (i > 2 && i < 7) { const s = i < 5 ? -1 : 1, k = i % 2 ? 0 : .29; m.makeRotationZ(s * A).setPosition(s * (.18 + Math.sin(A) * k), 1.43 - Math.cos(A) * k, 0); } return m.invert(); }); this.mesh.bind(new THREE.Skeleton(this.b, inv), new M4()); } else this.mesh.bind(new THREE.Skeleton(this.b)); this.mesh.castShadow = this.mesh.receiveShadow = true; this.mesh.boundingSphere = new THREE.Sphere(new V3(0, .9, 0), 1.6);
    this.root = new THREE.Group(); this.root.add(this.mesh); this.gun = new THREE.Mesh(GEO.ar, GEO.gearMat); this.gun.castShadow = true; this.b[1].add(this.gun); this.ph = Math.random() * 9; this.h = .95; this.run = 0; this.aim = 0; this.crouch = 0; this.gunK = null; this.lean = 0; this.dead = 0; this.air = 0;
    this.gp = new V3(.08, .2, -.26); this.gq = new Q4();
  }
  limb(iu, il, target, bend, l1, l2) {
    const S = this.b[iu].position, D = _d.copy(target).sub(S); let L = D.length(); const mx = l1 + l2 - .004; if (L > mx) { D.multiplyScalar(mx / L); L = mx; } L = Math.max(L, .12); const dir = D.clone().normalize();
    const a = Math.acos(clamp((l1 * l1 + L * L - l2 * l2) / (2 * l1 * L), -1, 1)); const ax = new V3().crossVectors(dir, bend).normalize(), e = dir.clone().applyAxisAngle(ax, a), k = S.clone().addScaledVector(e, l1), f = S.clone().addScaledVector(dir, L).sub(k).normalize();
    if (iu < 7 && this.hi) ax.negate(); const q1 = basisQ(new Q4(), e, ax), q2 = basisQ(new Q4(), f, ax); this.b[iu].quaternion.copy(q1); this.b[il].quaternion.copy(q1.invert().multiply(q2)); return q2;
  }
  /* o: {dt, sp: speed, mx,mz: move direction in body space, aim, pitch, crouch, air: 'fall'|'chute'|'jump'|null, sit, gun, reload, kick, dead} */
  pose(o) {
    if (this.hi) { const w = this.root.matrixWorld.elements, c = GFX.cam.position, far = (w[12] - c.x) ** 2 + (w[13] - c.y) ** 2 + (w[14] - c.z) ** 2 > (GFX.q > 1 ? 1100 : 480) * (GFX.cam.fov < 30 ? 14 : 1), m = far ? this.lo : this.hi; if (this.mesh.geometry !== m) this.mesh.geometry = m; }
    const B = this.b, dt = o.dt; this.aim = damp(this.aim, o.aim ? 1 : 0, 14, dt); this.crouch = damp(this.crouch, o.crouch ? 1 : 0, 12, dt); this.run = damp(this.run, clamp(o.sp / 6.5, 0, 1.1), 10, dt); this.ph += dt * (o.sp > .3 ? 4.2 + o.sp * 1.05 : 0); this.air = damp(this.air, o.air ? 1 : 0, 9, dt);
    const r = this.run, ph = this.ph, bob = Math.abs(Math.sin(ph)) * .05 * r; let hy = .93 - this.crouch * .33 + bob - r * .035; if (o.sit) hy = .5;
    if (o.dead) { this.dead = Math.min(1, this.dead + dt * 2.6); } else this.dead = 0;
    const dk = sstep(0, 1, this.dead); this.mesh.rotation.x = dk * Math.PI / 2 * .98; this.mesh.position.y = dk * .16; this.mesh.position.z = 0;
    let tilt = 0; if (o.air === 'fall') tilt = 1.25; this.lean = damp(this.lean, tilt, 5, dt); if (!o.dead) { this.mesh.rotation.x = -this.lean; this.mesh.position.y = this.lean * .7; }
    B[0].position.y = hy; B[0].rotation.set(-this.crouch * .12 - r * .10 * (1 - this.aim * .6), 0, Math.sin(ph) * .03 * r);
    const pit = o.pitch || 0; B[1].rotation.set(pit * .55 * this.aim - r * .14 * (1 - this.aim) - this.crouch * .22, Math.sin(ph) * .09 * r * (1 - this.aim) - .22 * this.aim * (o.gun ? 1 : 0), 0); if (o.sit) B[1].rotation.set(.12, 0, 0);
    _q.copy(B[0].quaternion).multiply(B[1].quaternion).invert(); _q2.setFromEuler(_e.set(clamp(pit, -.7, .7) * .9, 0, 0)); B[2].quaternion.copy(_q).multiply(_q2);
    /* legs */
    const bend = new V3(0, 0, -1), st = .40 * clamp(r * 1.25, 0, 1.15), inv = B[0].quaternion.clone().invert();
    for (const [s, u, l, f, p0] of [[-1, 7, 8, 9, 0], [1, 10, 11, 12, Math.PI]]) {
      const c = Math.cos(ph + p0), sn = Math.sin(ph + p0), T = new V3(s * (.1 + this.crouch * .05), .08, 0); T.x += (o.mx || 0) * c * st; T.z += (o.mz || 0) * c * st + (1 - r) * s * (.06 + this.crouch * .16); T.y += Math.max(0, -sn) * (.10 + .22 * r) * clamp(r * 3, 0, 1);
      if (o.sit) T.set(s * .16, .28, -.52); else if (this.air > .05) { const k = this.air, t2 = o.air === 'fall' ? [s * .3, .12, .22 + s * .05] : o.air === 'chute' ? [s * .12, .12, -.12 + s * .08] : [s * .12, .26, s * .16]; T.lerp(new V3(...t2), k); }
      T.y -= hy; T.applyQuaternion(inv); const q2 = this.limb(u, l, T, bend, .43, .41); B[f].quaternion.copy(q2.invert()).multiply(inv);
      if (r > .1 && !o.sit) B[f].rotateX(-Math.max(0, -sn) * .7 * r);
    }
    /* gun and arms, in spine space */
    const g = this.gun, hasGun = !!o.gun && !o.air && !o.sit; g.visible = !!o.gun; if (o.gun && this.gunK !== o.gun) { this.gunK = o.gun; g.geometry = GEO[o.gun]; g.material = GEO[o.gun + 'M'] || GEO.gearMat; }
    const inS = B[0].quaternion.clone().multiply(B[1].quaternion).invert();
    if (hasGun) {
      const a = this.aim, rl = o.reload ? Math.sin(clamp(o.reload, 0, 1) * Math.PI) : 0; const sw = Math.sin(ph) * .03 * r;
      const pA = new V3(.10, .435, -.27 + (o.kick || 0) * .05), pR = this.hi ? new V3(.075 + sw, .205 - rl * .02, -.245) : new V3(.10 + sw, .17 - rl * .02, -.25); this.gp.lerpVectors(pR, pA, a * (1 - rl * .5));
      const qA = new Q4().setFromEuler(_e.set(pit + (o.kick || 0) * .03, 0, 0)), qR = new Q4().setFromEuler(new THREE.Euler(-.42 + r * .1, .85 - rl * .3, .25)); qA.premultiply(inS); this.gq.copy(qR).slerp(qA, a * (1 - rl * .7)); g.position.copy(this.gp); g.quaternion.copy(this.gq);
      const W = GUNPT[o.gun], R = new V3(0, -.035, .03).applyQuaternion(this.gq).add(this.gp), Lh = new V3(-.012, (this.hi ? -.002 : -.045) - rl * .13, W.fore + rl * .14).applyQuaternion(this.gq).add(this.gp); if (o.dead) { R.set(.35, .2, .1); Lh.set(-.4, .25, .1); g.visible = false; }
      this.limb(5, 6, R, new V3(.55, -1, .35), .29, .265); this.limb(3, 4, Lh, new V3(-.55, -1, .1), .29, .265);
    } else {
      if (o.gun) { g.position.set(.02, .22, .32); g.rotation.set(Math.PI / 2 - .2, Math.PI / 2, 0, 'YXZ'); }
      for (const [s, u, l, p0] of [[-1, 3, 4, Math.PI], [1, 5, 6, 0]]) { const c = Math.cos(ph + p0); let T = new V3(s * (.25 - r * .05), -.06 + r * .16 + Math.max(0, c) * .12 * r, -.05 - r * .1 + (o.mz || -1) * c * .30 * r); if (o.air === 'fall') T.set(s * .55, .55, -.12); else if (o.air === 'chute') T.set(s * .26, .88, -.1); else if (o.sit) T.set(s * .13, .3, -.42); if (o.dead) T.set(s * .42, .2, .1); if (o.punch && s > 0) T.lerp(new V3(.03, .42, -.55), o.punch); this.limb(u, l, T, new V3(s * .5, -.6, .9), .29, .265); }
    }
  }
}
/* ---------- weapons: barrel along -Z, grip at the origin ---------- */
const GUNPT = { ar: { fore: -.30, mz: -.66, my: .055 }, smg: { fore: -.20, mz: -.42, my: .05 }, sg: { fore: -.34, mz: -.72, my: .055 }, sr: { fore: -.25, mz: -.92, my: .06 } };
function buildGuns() {
  const mk = f => { const G = new Merger(); f((g, c, m, metal = .8) => G.add(g, c, m, { metal })); return G.build(); }, K = 0x26262a, S = 0x5b5e62, Wd = 0x7a4a26, Tn = 0x8a7450, rod = (r, l, z, y, x = 0) => [cyl(r, r, l, 10), at(x, y, z, Math.PI / 2)];
  const add = (A, [g, m], c, k) => A(g, c, m, k);
  GEO.ar = mk(A => { A(rbox(.045, .075, .27, .008), K, at(0, .045, -.08)); A(rbox(.048, .055, .22, .012), Tn, at(0, .055, -.31), 0); add(A, rod(.0095, .30, -.52, .058), S); add(A, rod(.016, .06, -.64, .058), K); A(rbox(.034, .10, .045, .01), Tn, at(0, -.035, .03, .3), 0); A(rbox(.026, .17, .06, .008), K, at(0, -.06, -.115, -.22)); A(rbox(.03, .045, .16, .01), K, at(0, .045, .12)); A(rbox(.036, .115, .06, .012), Tn, at(0, .025, .215), 0); A(rbox(.022, .012, .30, .003), S, at(0, .09, -.16)); add(A, rod(.019, .085, -.08, .118), K); add(A, rod(.0155, .002, -.123, .118), 0xe0651f, 1); A(rbox(.008, .035, .012, .002), S, at(0, .1, -.40)); });
  GEO.smg = mk(A => { A(rbox(.044, .08, .30, .012), K, at(0, .045, -.09)); add(A, rod(.022, .16, -.31, .05), S); A(rbox(.034, .095, .042, .01), K, at(0, -.04, .02, .25), .2); A(rbox(.024, .20, .036, .006), S, at(0, -.08, -.14, -.06)); A(rbox(.012, .012, .2, .003), S, at(.014, .06, .15)); A(rbox(.012, .012, .2, .003), S, at(-.014, .06, .15)); A(rbox(.045, .09, .018, .006), K, at(0, .03, .25), .2); A(rbox(.012, .02, .2, .003), S, at(0, .095, -.12)); });
  GEO.sg = mk(A => { A(rbox(.044, .07, .22, .01), S, at(0, .045, -.05)); add(A, rod(.0145, .54, -.43, .06), K); add(A, rod(.0135, .46, -.39, .028), S); A(rbox(.05, .045, .17, .016), Wd, at(0, .03, -.36), 0); A(rbox(.036, .06, .13, .014), Wd, at(0, .01, .09, .32), 0); A(rbox(.04, .10, .22, .016), Wd, at(0, -.012, .24, .12), 0); for (let i = 0; i < 4; i++) A(cyl(.0095, .0095, .055, 8), 0xa8321f, at(.03, .05, -.11 + i * .032), .1); });
  GEO.sr = mk(A => { A(rbox(.044, .062, .30, .01), K, at(0, .05, -.06)); A(rbox(.048, .05, .36, .014), Wd, at(0, .02, -.24), 0); add(A, rod(.0125, .56, -.60, .062), S); add(A, rod(.022, .09, -.88, .062), K); A(rbox(.036, .07, .12, .012), Wd, at(0, .0, .07, .3), 0); A(rbox(.042, .115, .24, .016), Wd, at(0, .012, .24, .06), 0); A(rbox(.03, .035, .14, .01), Wd, at(0, .085, .22), 0); add(A, rod(.019, .30, -.07, .125), K); add(A, rod(.028, .07, -.24, .125), K); add(A, rod(.026, .05, .09, .125), K); add(A, rod(.024, .002, -.276, .125), 0x9adfe0, 1); for (const z of [-.13, .0]) A(rbox(.02, .035, .02, .003), S, at(0, .096, z)); A(cyl(.006, .006, .06, 6), S, at(.045, .05, .03, 0, 0, 1.2)); A(rbox(.026, .06, .08, .006), K, at(0, -.02, -.1)); });
  GEO.gearMat = surfaceMat('gear', { surf: 'rock', vc: 1, object: 1, rim: .15 });
  if (SCAN.ok) { SCAN.put('rifle', new M4()); GEO.sr = SCAN.flush().geometry; GEO.srM = SCAN.mat; SCAN.put('rifleLo', new M4()); GEO.srLo = SCAN.flush().geometry; }
  /* loot */
  const box = (f) => mk(f);
  GEO.ammoL = box(A => { A(rbox(.34, .2, .2, .015), 0x4e5a34, at(0, .1, 0), .2); A(rbox(.36, .035, .22, .01), 0x3c4628, at(0, .2, 0), .2); A(rbox(.2, .05, .205, .005), 0xd8a53a, at(0, .1, 0), .1); }); GEO.ammoS = box(A => { A(rbox(.26, .16, .2, .015), 0x8f2a1c, at(0, .08, 0), 0); for (let i = 0; i < 6; i++) A(cyl(.018, .018, .07, 8), 0xc9a24a, at(-.09 + (i % 3) * .09, .18, i < 3 ? -.05 : .05), 1); }); GEO.ammoH = box(A => { A(rbox(.32, .14, .18, .012), 0x23475a, at(0, .07, 0), .3); for (let i = 0; i < 5; i++) A(cyl(.012, .014, .11, 8), 0xc9a24a, at(-.11 + i * .055, .17, 0), 1); });
  GEO.med = box(A => { A(rbox(.36, .24, .16, .04), 0xe8e0d0, at(0, .12, 0), 0); A(rbox(.05, .15, .17, .004), 0xc0281c, at(0, .12, 0), 0); A(rbox(.15, .05, .17, .004), 0xc0281c, at(0, .12, 0), 0); A(rbox(.12, .03, .03, .01), 0x3a2a1c, at(0, .255, 0), 0); });
  GEO.vest = box(A => { A(loft([[0, .17, .11], [.1, .19, .13], [.28, .2, .13], [.38, .15, .1]], 14), 0x3f4a2e, at(0, .02, 0), 0); for (const x of [-.1, 0, .1]) A(rbox(.08, .12, .05, .01), 0x2f3822, at(x, .12, -.13), 0); }); GEO.helm = box(A => { A(loft([[0, .13, .155], [.05, .135, .16], [.12, .115, .14], [.17, .07, .09], [.185, .01, .01]], 16), 0x5b6340, null, .2); }); GEO.nade = box(A => { A(new THREE.SphereGeometry(.055, 12, 10), 0x3f4a2e, at(0, .06, 0), .2); A(cyl(.02, .022, .05, 8), 0x8a8d90, at(0, .13, 0), .9); A(rbox(.015, .08, .03, .004), 0x8a8d90, at(.03, .11, 0), .9); });
  GEO.crate = box(A => { A(rbox(.8, .45, .5, .02), 0x33352c, at(0, .225, 0), .2); A(rbox(.84, .08, .54, .015), 0x1f7d78, at(0, .45, 0), .3); for (const x of [-.28, .28]) A(rbox(.06, .47, .52, .006), 0x8a8d90, at(x, .235, 0), .8); });
}
/* ---------- rusty desert buggy ---------- */
function buildCar() {
  const P = new Merger(), T = 0x12867f, C = 0xd8dade, D = 0x1a1512, a = (g, c, m, metal = 0) => P.add(g, c, m, { metal });
  a(rbox(1.62, .36, 3.5, .09, o => { const f = clamp(-o[2] / 1.75, -1, 1); if (o[1] > 0) { o[1] -= Math.max(0, f) * .10; o[0] *= 1 - Math.max(0, f) * .1; } }), T, at(0, .78, 0)); a(rbox(1.5, .2, 3.3, .05), D, at(0, .54, 0), .6);
  a(rbox(1.42, .50, 1.9, .10, o => { if (o[1] > 0) { o[0] *= .76; o[2] = o[2] > 0 ? o[2] * .62 : o[2] * .42; } }), T, at(0, 1.18, .32)); a(rbox(1.16, .36, .06, .02), D, at(0, 1.17, -.42, -.62), .95); for (const s of [-1, 1]) a(rbox(.05, .30, .95, .02), D, at(s * .625, 1.18, .32, 0, 0, s * .32), .95);
  for (let i = 0; i < 6; i++) a(rbox(1.02 + i * .03, .03, .11, .01), i % 2 ? 0x2a2420 : C, at(0, 1.37 - i * .062, .92 + i * .055, .75), i % 2 ? .6 : 1);
  a(rbox(.46, .20, .5, .04), 0x9a9da0, at(0, 1.03, -1.05), 1); for (let i = 0; i < 4; i++) a(cyl(.05, .06, .17, 10), C, at(i < 2 ? -.12 : .12, 1.2, -1.15 + (i % 2) * .2), 1); a(rbox(.4, .1, .42, .04), C, at(0, 1.3, -1.05), 1);
  for (const s of [-1, 1]) { for (const z of [-1.18, 1.18]) { const t = new THREE.TorusGeometry(.6, .075, 8, 16, Math.PI * .92); t.rotateZ(Math.PI * .04); t.rotateY(Math.PI / 2); t.scale(3.1, 1, 1); a(t, T, at(s * .92, .46, z)); } a(cyl(.15, .15, .06, 18), C, at(s * .55, .82, -1.75, Math.PI / 2), 1); a(cyl(.045, .045, 1.9, 8), C, at(s * .72, 1.42, .3, Math.PI / 2 - .04), 1); a(cyl(.035, .035, .6, 8), C, at(s * .74, 1.15, -.55, -.5), 1); a(cyl(.035, .035, .55, 8), C, at(s * .72, 1.2, 1.2, .4), 1); a(cyl(.05, .05, .7, 8), D, at(s * .55, .62, -1.2, 0, 0, 1.1), .6); }
  a(cyl(.075, .075, 1.75, 12), C, at(0, .62, 1.82, 0, 0, Math.PI / 2), 1); a(cyl(.065, .065, 1.6, 12), C, at(0, .6, -1.86, 0, 0, Math.PI / 2), 1); for (const x of [-.36, -.12, .12, .36]) { a(cyl(.075, .065, .42, 12), C, at(x, .44, 1.82, Math.PI / 2 - .15), 1); a(cyl(.06, .06, .02, 12), 0x080605, at(x, .407, 2.035, Math.PI / 2 - .15), .6); }
  a(rbox(.9, .3, .1, .03), 0x3b2a1b, at(0, .95, 1.72), .6); for (let i = 0; i < 7; i++) a(bx(.05, .26, .05), i % 2 ? C : 0x55504a, at(-.3 + i * .1, .80, -1.76), 1); for (const s of [-1, 1]) { a(cyl(.16, .16, .05, 18), D, at(s * .55, .82, -1.76, Math.PI / 2), .6); a(cyl(.02, .02, .34, 6), D, at(s * .5, 1.3, -.28, .5), .6); a(rbox(.16, .5, .34, .03), 0x6b5a3a, at(s * .55, 1.42, .75, .1)); } for (const x of [-.42, 0, .42]) { a(cyl(.085, .07, .1, 12), D, at(x, 1.53, -.02, Math.PI / 2), .6); a(cyl(.07, .07, .02, 12), 0xd8c9a0, at(x, 1.53, -.075, Math.PI / 2), 1); } a(rbox(1.0, .16, .5, .06), 0x7a6242, at(0, 1.50, .5)); for (const x of [-.3, .3]) a(bx(.05, .18, .54), 0x33241a, at(x, 1.505, .5)); a(cyl(.022, .026, 1.7, 7), 0x6a5a48, at(-.72, 1.75, 1.35), 1);
  GEO.car = P.build(); GEO.carMat = surfaceMat('paint', { surf: 'rock', vc: 1, object: 1, rim: .4 });
  const W = new Merger(), w = (g, c, m, k) => W.add(g, c, m, { metal: k }); const tg = new THREE.TorusGeometry(.31, .135, 12, 26); tg.scale(1, 1, 1.35); w(tg, 0x17130f, at(0, 0, 0, 0, Math.PI / 2), .6); for (let i = 0; i < 20; i++) { const q = i / 20 * 6.283; for (const s of [-1, 1]) w(rbox(.15, .055, .07, .012), 0x211b16, at(s * .085, Math.cos(q + s * .08) * .432, Math.sin(q + s * .08) * .432, q, 0, s * .1), .6); } w(cyl(.21, .21, .2, 18), 0x5a5148, at(0, 0, 0, 0, 0, Math.PI / 2), .6); w(cyl(.19, .12, .24, 18), 0xb9bcc0, at(0, 0, 0, 0, 0, Math.PI / 2), 1); for (let i = 0; i < 6; i++) w(cyl(.018, .018, .27, 6), C, at(0, Math.cos(i * 1.047) * .1, Math.sin(i * 1.047) * .1, 0, 0, Math.PI / 2), 1); GEO.wheel = W.build();
  const lg = new Merger(); for (const s of [-1, 1]) lg.add(cyl(.085, .085, .03, 14), 0xffffff, at(s * .62, .86, 1.765, Math.PI / 2)); GEO.tail = lg.build(); const hg = new Merger(); for (const s of [-1, 1]) hg.add(cyl(.12, .12, .02, 16), 0xffffff, at(s * .55, .82, -1.785, Math.PI / 2)); GEO.head = hg.build();
  const fl = new Merger(); for (const x of [-.36, -.12, .12, .36]) { const c = new THREE.ConeGeometry(.085, 1, 12, 1, true); c.translate(0, .5, 0); fl.add(c, 0xffffff, at(x, .41, 2.04, Math.PI / 2 + .1)); } GEO.flame = fl.build();
}
class CarMesh {
  constructor() {
    this.root = new THREE.Group(); const b = new THREE.Mesh(GEO.car, GEO.carMat); b.castShadow = b.receiveShadow = true; this.body = new THREE.Group(); this.body.add(b); this.root.add(this.body);
    this.tail = new THREE.Mesh(GEO.tail, new THREE.MeshBasicMaterial({ color: new THREE.Color(2.2, .08, .04) })); this.body.add(this.tail, new THREE.Mesh(GEO.head, new THREE.MeshBasicMaterial({ color: new THREE.Color(.62, .40, .17) })));
    this.flame = new THREE.Mesh(GEO.flame, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, uniforms: { t: U.time, k: { value: 0 } }, vertexShader: 'varying float z;varying vec2 q;uniform float t,k;void main(){vec3 p=position;z=clamp((p.z-2.04),0.,1.);q=p.xy;p.z=2.04+(p.z-2.04)*k*(1.7+.35*sin(t*70.+p.x*30.));gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);}', fragmentShader: 'varying float z;varying vec2 q;uniform float t,k;void main(){float n=.75+.25*sin(z*26.-t*60.+q.x*9.);vec3 c=mix(vec3(14.,9.5,5.),vec3(9.,2.6,.35),smoothstep(0.,.7,z));gl_FragColor=vec4(c*n*pow(1.-z,1.4)*k,1.);}' })); this.flame.visible = false; this.body.add(this.flame);
    this.wh = [[-.93, -1.18], [.93, -1.18], [-.95, 1.18], [.95, 1.18]].map(([x, z]) => { const s = new THREE.Group(), w = new THREE.Mesh(GEO.wheel, GEO.carMat); w.castShadow = true; s.position.set(x, .44, z); s.add(w); this.root.add(s); return { s, w }; });
    const f = new THREE.Mesh(WORLD_FLAG.g, WORLD_FLAG.m); f.scale.set(.62, .62, .62); f.position.set(-.72, 2.2, 1.35); f.rotation.y = -Math.PI / 2 + .1; f.castShadow = true; this.body.add(f);
  }
}
const WORLD_FLAG = {};
function buildAir() {
  const G = new Merger(), a = (g, c, m, k = 0) => G.add(g, c, m, { metal: k }), Rx = at(0, 0, 0, Math.PI / 2);
  a(loft([[-11, .5, .6, 0, -1.4], [-8, 1.3, 1.4, 0, -.7], [-3, 1.9, 1.9], [6, 1.9, 1.9], [9, 1.3, 1.5, 0, .15], [10.5, .4, .5, 0, .5]], 18), 0x9a8f78, at(0, 0, 0, -Math.PI / 2)); a(rbox(30, .35, 3, .15, o => { o[2] *= 1 - Math.abs(o[0]) / 26; }), 0x8b8069, at(0, 1.9, -1)); a(rbox(10, .25, 2, .1), 0x8b8069, at(0, 1.6, 9.8)); a(rbox(.3, 4, 2.6, .1), 0xa8321f, at(0, 3.1, 9.9, -.15)); for (const x of [-9, -5, 5, 9]) { a(cyl(.5, .35, 2.6, 12), 0x5c564a, at(x, 1.5, -2.4, Math.PI / 2), .5); a(cyl(1.6, 1.6, .03, 20), 0x3a352c, at(x, 1.5, -3.8, Math.PI / 2)); } GEO.plane = G.build();
  const p = [], uv = [], ix = [], c = [], X = 14, Z = 6; for (let j = 0; j <= Z; j++) for (let i = 0; i <= X; i++) { const u = i / X * 2 - 1, v = j / Z; p.push(u * 3.1, 5.6 - u * u * 1.5 + Math.sin(v * Math.PI) * .32 + Math.abs(Math.sin(u * X * Math.PI / 4)) * .08, (v - .42) * 2.3); const k = Math.floor(i / 2) % 2; c.push(...(k ? [.62, .10, .06] : [.80, .66, .45])); if (i < X && j < Z) { const q = j * (X + 1) + i; ix.push(q, q + X + 1, q + 1, q + 1, q + X + 1, q + X + 2); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); g.setIndex(ix); g.computeVertexNormals(); GEO.chute = g; GEO.chuteMat = thinMat(0xffffff, 1.6, { mat: { vertexColors: true } });
  const l = []; for (const u of [-1, -.6, -.2, .2, .6, 1]) for (const v of [0, 1]) l.push(u * 3.1, 5.6 - u * u * 1.5, (v - .42) * 2.3, Math.sign(u) * .16, 1.4, 0); GEO.lines = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(l, 3)); GEO.lineMat = new THREE.LineBasicMaterial({ color: 0x4a3a2a });
}

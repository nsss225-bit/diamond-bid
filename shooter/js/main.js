'use strict';
/* Boot, quality control and the frame loop. */
const MENU_SPOT = (() => { const cam = 1.35, x = 38, z = 88, rx = Math.cos(cam), rz = -Math.sin(cam), bx = -Math.sin(cam), bz = -Math.cos(cam); return { x, z, cam, rx, rz, yaw: cam + Math.PI + .55, cx: x - rx * 1.5 + bx * 2.6, cz: z - rz * 1.5 + bz * 2.6, cyaw: cam + Math.PI + 1.05 }; })();
const GFX = {
  plain: false, scale: 1, acc: 0, n: 0, low: 0,
  init() {
    const cv = $('#c'); this.r = new THREE.WebGLRenderer({ canvas: cv, antialias: false, powerPreference: 'high-performance' }); const r = this.r; r.toneMapping = THREE.NoToneMapping; r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFSoftShadowMap; r.shadowMap.autoUpdate = false; r.info.autoReset = false;
    this.scene = new THREE.Scene(); this.cam = new THREE.PerspectiveCamera(60, 1, .12, 3200); this.sun = new THREE.DirectionalLight(0xffb878, 5.4); this.sun.castShadow = true; const s = this.sun.shadow; s.camera.near = 1; s.camera.far = 560; s.bias = -.0006; s.normalBias = .05; s.radius = 2.2; this.scene.add(this.sun, this.sun.target); this.scene.add(new THREE.HemisphereLight(0xa4bbdc, 0xb87848, 1.15));
    addEventListener('resize', () => this.size());
  },
  env() { const p = new THREE.PMREMGenerator(this.r), s = new THREE.Scene(), k = buildSky(); k.material = k.material.clone(); k.material.uniforms = { uSun: { value: SUN }, uT: U.time }; s.add(k); const g = new THREE.Mesh(new THREE.CircleGeometry(40, 24).rotateX(-Math.PI / 2).translate(0, -3, 0), new THREE.MeshBasicMaterial({ color: new THREE.Color(.42, .24, .13) })); s.add(g); this.scene.environment = p.fromScene(s, 0, .1, 100).texture; for (const m of MATS) m.envMapIntensity = .62; this.scene.add(this.sky = buildSky()); },
  quality() { const m = INPUT.touch, q = SET.q === 'auto' ? (m ? 1 : 2) : { low: 0, mid: 1, high: 2 }[SET.q]; this.q = q; this.max = [1, 1.5, 2][q]; this.scale = 1; this.low = 0; const sz = [1024, 2048, 2048][q]; if (this.sun.shadow.mapSize.x !== sz) { this.sun.shadow.mapSize.set(sz, sz); this.sun.shadow.map?.dispose(); this.sun.shadow.map = null; } this.ext = [48, 58, 70][q]; const c = this.sun.shadow.camera; c.left = c.bottom = -this.ext; c.right = c.top = this.ext; c.updateProjectionMatrix(); this.size(); },
  size() { const w = innerWidth, h = innerHeight, pr = Math.min(devicePixelRatio || 1, this.max || 1) * this.scale; this.r.setPixelRatio(pr); this.r.setSize(w, h, false); this.cam.aspect = w / h; this.cam.updateProjectionMatrix(); this.post?.size(w * pr, h * pr, this.q); if (G.fx) G.fx.m.uniforms.h.value = h * pr / 2; },
  adapt(ms) { this.acc += ms; this.n++; if (this.acc < 1500) return; const a = this.acc / this.n; this.acc = this.n = 0; if (a > 25 && this.scale > .5) { this.scale = Math.max(.5, this.scale * .86); this.size(); } else if (a > 27 && this.q > 0 && SET.q === 'auto' && ++this.low > 2) { this.q--; this.low = 0; this.size(); } else if (a < 15 && this.scale < 1) { this.scale = Math.min(1, this.scale * 1.07); this.size(); } },
  draw() {
    const r = this.r, C = this.cam, S = this.sun; r.info.reset(); C.updateMatrixWorld(); U.sunV.value.copy(SUN).transformDirection(C.matrixWorldInverse);
    /* shadows follow the view, snapped to whole texels so edges don't crawl */
    const f = new V3(); C.getWorldDirection(f); f.y = 0; f.normalize(); const e = this.ext, t = G.mode === 'play' ? G.me.pos.clone() : C.position.clone(); if (G.scoped) t.addScaledVector(f, 60); else t.addScaledVector(f, e * .55); t.y = getH(t.x, t.z); const X = new V3().crossVectors(new V3(0, 1, 0), SUN).normalize(), Y = new V3().crossVectors(SUN, X), k = e * 2 / S.shadow.mapSize.x, a = t.dot(X), b = t.dot(Y); t.addScaledVector(X, Math.round(a / k) * k - a).addScaledVector(Y, Math.round(b / k) * k - b); S.target.position.copy(t); S.position.copy(t).addScaledVector(SUN, 300); S.target.updateMatrixWorld(); r.shadowMap.needsUpdate = true;
    if (this.plain) { r.setRenderTarget(null); this.scene.overrideMaterial = this.flat ||= new THREE.MeshLambertMaterial({ color: 0xf08a35 }); const v = [G.zoneMesh, G.fx.mesh, G.glow, WORLD.water].map(m => [m, m.visible]); v.forEach(m => m[0].visible = false); r.setClearColor(0x9fd8f5); r.clear(); this.sky.visible = false; r.render(this.scene, C); v.forEach(m => m[0].visible = m[1]); this.sky.visible = true; this.scene.overrideMaterial = null; return; }
    const hide = [G.zoneMesh, G.fx.mesh, G.glow], v = hide.map(m => m.visible); hide.forEach(m => m.visible = false); this.water.render(r, this.scene, C, this.q > 0); hide.forEach((m, i) => m.visible = v[i]); const F = this.post.final.uniforms; F.hurt.value = G.mode === 'play' ? HUD.hurtA || 0 : 0; F.zone.value = damp(F.zone.value, G.mode === 'play' && Math.hypot(C.position.x - G.zone.x, C.position.z - G.zone.z) > G.zone.r ? 1 : 0, 4, .016); this.post.render(this.scene, C);
  },
};
async function boot() {
  const step = async (t, p) => { $('#ldt').textContent = t; $('#ldb').style.setProperty('--v', p + '%'); await new Promise(r => setTimeout(r, 16)); };
  try {
    if (!window.THREE) throw new Error('three'); GFX.init(); let i = 0; await step('تحميل المجسمات', 3); await SCAN.load(); SCAN.init(); const from = { sand: 'sand', rock: 'rock', grit: 'grit', plaster: 'brick', cloth: 'linen' }; for (const k in SURF_MAKERS) { await step('نحت الرمل والصخور', 8 + i++ * 5); SURF[k] = (from[k] && SCAN.surf(from[k])) || SURF_MAKERS[k](); }
    await step('رفع الجبال', 42); buildTerrain(); buildMesas(); await step('بناء القرى', 58); buildVillages(); buildRocks(); await step('زراعة النخيل', 70); buildPlants(); buildGuns(); buildCar(); buildAir(); GFX.scene.add(WORLD.group); GFX.water = new Water(); GFX.scene.add(GFX.water.mesh);
    await step('ضبط الشمس', 80); GFX.env(); GFX.post = new Post(GFX.r); G.init(GFX.scene, GFX.cam); VFX.init(GFX.scene); INPUT.init($('#c')); HUD.init(); GFX.quality(); HUD.stats(); await step('آخر اللمسات', 90); G.drawItems(); G.step(.05); G.camStep(.05); GFX.draw(); document.body.dataset.s = 'menu';
  } catch (e) { console.error(e); $('#ldt').textContent = e.message === 'three' ? 'ما قدرنا نحمّل محرك الرسم. تأكد من الاتصال وحدّث الصفحة.' : 'جهازك أو متصفحك ما يدعم رسومات اللعبة (WebGL 2).'; $('#ldb').hidden = true; return; }
  let last = performance.now(); const loop = now => { requestAnimationFrame(loop); if (document.hidden || window.HOLD) { last = now; return; } const ms = Math.min(now - last, 200), dt = Math.min(ms / 1000, .05); last = now; frame(dt); GFX.adapt(ms); }; requestAnimationFrame(loop); document.addEventListener('visibilitychange', () => { if (document.hidden) HUD.pause(true); });
}
function frame(dt) {
  if (!HUD.paused) { U.time.value += dt; G.step(dt); if (G.mode === 'play') G.poseAll(dt); G.camStep(dt); VFX.update(dt); G.fx.update(dt); G.tr.update(dt); if (G.dirty) G.drawItems(); }
  HUD.tick(dt); const e = G.me, p = G.mode === 'play'; SND.loop(HUD.paused ? 0 : p && (e.st === 'fall' || e.st === 'plane') ? .22 : p && e.st === 'chute' ? .12 : .035, p && !HUD.paused && e.st === 'car' ? .16 : 0, p && e.car ? Math.abs(e.car.sp) / 24 : 0); GFX.draw();
}
boot();

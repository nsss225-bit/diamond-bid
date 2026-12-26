'use strict';
/* Start-up, picture set-up and the frame loop. */
SUN.set(-.58, .60, .52).normalize();
const GFX = {
  init() {
    const r = this.r = new THREE.WebGLRenderer({ canvas: $('#c'), antialias: false, powerPreference: 'high-performance' }); r.toneMapping = THREE.NoToneMapping; r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFSoftShadowMap; r.info.autoReset = false;
    this.scene = new THREE.Scene(); this.cam = new THREE.PerspectiveCamera(60, 1, .3, 2600); const L = this.sun = new THREE.DirectionalLight(0xffc890, 6.4); L.castShadow = true; const s = L.shadow; s.camera.near = 1; s.camera.far = 260; s.bias = -.0006; s.normalBias = .06; s.radius = 2.2; this.scene.add(L, L.target, new THREE.HemisphereLight(0xb4c6e0, 0xc48858, 1.9)); addEventListener('resize', () => this.size());
  },
  env() { const p = new THREE.PMREMGenerator(this.r), s = new THREE.Scene(); s.add(buildSky(), new THREE.Mesh(new THREE.CircleGeometry(40, 24).rotateX(-Math.PI / 2).translate(0, -3, 0), new THREE.MeshBasicMaterial({ color: new THREE.Color(.42, .24, .13) }))); this.scene.environment = p.fromScene(s, 0, .1, 100).texture; for (const m of MATS) m.envMapIntensity = .75; this.scene.add(buildSky()); },
  /* always full quality, on every device: nothing here lowers it */
  quality() { this.q = 2; this.max = 2; this.sun.shadow.mapSize.set(2048, 2048); this.size(); },
  size() { const w = innerWidth, h = innerHeight; this.r.setPixelRatio(Math.min(devicePixelRatio || 1, 2)); this.r.setSize(w, h, false); this.cam.aspect = w / h; this.cam.updateProjectionMatrix(); this.fit(w, h); },
  fit(w, h) { const pr = Math.min(devicePixelRatio || 1, this.max || 1); this.post?.size(w * pr, h * pr, this.q); if (G.fx) G.fx.m.uniforms.h.value = h * pr / 2; },
  /* where each player's picture goes: side by side, or one above the other on a tall screen */
  rects(n) { const w = innerWidth, h = innerHeight; return n === 2 ? (w > h ? [[0, 0, w / 2, h], [w / 2, 0, w / 2, h]] : [[0, 0, w, h / 2], [0, h / 2, w, h / 2]]) : [[0, 0], [1, 0], [0, 1], [1, 1]].map(([x, y]) => [x * w / 2, y * h / 2, w / 2, h / 2]); },
  draw() {
    const r = this.r, V = G.race && G.views; r.info.reset(); if (!V) { this.fit(innerWidth, innerHeight); this.view(this.cam, G.ct); return; }
    r.setScissorTest(true); this.rects(V.length).forEach(([x, y, w, h], i) => { const v = V[i], b = innerHeight - y - h; if (Math.abs(v.cam.aspect - w / h) > .001) { v.cam.aspect = w / h; v.cam.updateProjectionMatrix(); } this.fit(w, h); r.setViewport(x, b, w, h); r.setScissor(x, b, w, h); this.view(v.cam, v.ct); }); r.setScissorTest(false); r.setViewport(0, 0, innerWidth, innerHeight);
  },
  view(C, ct) {
    const S = this.sun; C.updateMatrixWorld(); C.matrixWorldInverse.copy(C.matrixWorld).invert(); U.sunV.value.copy(SUN).transformDirection(C.matrixWorldInverse);
    /* shadows follow the view, snapped to whole texels so edges don't crawl */
    const wide = G.shared && !G.race && G.state !== 'menu', e = wide ? 50 : 34; if (this.ext !== e) { this.ext = e; const c = S.shadow.camera; c.left = c.bottom = -e; c.right = c.top = e; c.updateProjectionMatrix(); }
    const f = new V3(); C.getWorldDirection(f); f.y = 0; f.normalize(); const t = wide ? new V3(0, 0, 0) : ct.clone().addScaledVector(f, 12); t.y = G.race ? Math.round(ct.y / 4) * 4 : 0; const X = new V3().crossVectors(new V3(0, 1, 0), SUN).normalize(), Y = new V3().crossVectors(SUN, X), k = e * 2 / S.shadow.mapSize.x, a = t.dot(X), b = t.dot(Y); t.addScaledVector(X, Math.round(a / k) * k - a).addScaledVector(Y, Math.round(b / k) * k - b); S.target.position.copy(t); S.position.copy(t).addScaledVector(SUN, 130); S.target.updateMatrixWorld();
    const F = this.post.final.uniforms, me = G.humans?.[0]; F.hurt.value = G.state === 'fight' && !G.shared && me ? damp(F.hurt.value, me.alive ? clamp(me.seen, 0, 1) * .6 + (me.hp / me.def.hp < .25 ? .3 : 0) : 0, 8, .016) : 0; this.post.render(this.scene, C);
  },
};
async function boot() {
  const step = async (t, p) => { $('#lt').textContent = t; $('#lb i').style.width = p + '%'; await new Promise(r => setTimeout(r, 16)); };
  try {
    if (!window.THREE) throw new Error('three'); GFX.init(); let i = 0; for (const k of ['sand', 'rough', 'grit', 'rock']) { await step('Pouring sand', 5 + i++ * 11); SURF[k] = SURF_MAKERS[k](); }
    await step('Welding scrap', 50); buildCars(); loadScout(); await Promise.all([loadRipper(), loadQuill(), loadFang(), loadHauler()]); await step('Raising the bowl', 65); await Promise.race([document.fonts.load('900 40px "Rubik Distressed"').catch(() => 0), new Promise(r => setTimeout(r, 1500))]); GFX.scene.add(buildArena());
    await step('Letting the crowd in', 80); GFX.env(); GFX.post = new Post(GFX.r); G.init(GFX.scene); INPUT.init(); UI.init(); GFX.quality(); await step('Lighting the torches', 92); G.snap = true; frame(.03); G.snap = true; frame(.03); UI.state('menu');
  } catch (e) { console.error(e); const m = T[SET.lang] || T.en; $('#lt').textContent = e.message === 'three' ? m.nonet : m.nogl; $('#lb').hidden = true; return; }
  let last = performance.now(); const loop = now => { requestAnimationFrame(loop); if (document.hidden || window.HOLD) { last = now; return; } const ms = Math.min(now - last, 200); last = now; frame(Math.min(ms / 1000, .05)); }; requestAnimationFrame(loop);
  document.addEventListener('visibilitychange', () => { if (document.hidden) { UI.pause(true); SND.loops(0, 0, 0, [[0, 0, 40], [0, 0, 40], [0, 0, 40], [0, 0, 40]]); } });
}
function frame(dt) {
  if (!UI.paused) { G.slow = Math.max(0, G.slow - dt); const h = dt * (G.slow > 0 ? .3 : 1); U.time.value += h; if (G.state !== 'end') G.step(h); G.camera(GFX.cam, dt); G.fx.update(h, GFX.cam); }
  const on = !UI.paused && document.body.dataset.s === 'play', C = GFX.cam.position, me = G.humans?.[0]; SND.loops(UI.paused ? 0 : .02 + ARENA.excite.value * .11, on ? (G.jet ? .12 : 0) + (G.ring.visible ? .1 : 0) + (G.cars.some(c => c.flame > 0) ? .22 : 0) : 0, on && G.cars.some(c => c.human >= 0 && c.slide > 7 && !c.air) ? .05 : 0, G.cars.map(c => [on && c.alive ? (c === me && !G.shared ? .13 : .1 / (1 + (G.views && G.race ? Math.min(...G.views.map(v => Math.hypot(c.x - v.cam.position.x, c.z - v.cam.position.z))) : Math.hypot(c.x - C.x, c.z - C.z)) / 9)) : 0, c.rev, c.def.eng])); SND.drums(on && (G.state === 'fight' || G.state === 'count'), G.ringR < 44);
  GFX.draw(); UI.tick(GFX.cam);
}
boot();

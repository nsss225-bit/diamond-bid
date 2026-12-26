'use strict';
/* Start-up, automatic picture quality and the frame loop. */
SUN.set(-.58, .60, .52).normalize();
const GFX = {
  scale: 1, acc: 0, n: 0, low: 0,
  init() {
    const r = this.r = new THREE.WebGLRenderer({ canvas: $('#c'), antialias: false, powerPreference: 'high-performance' }); r.toneMapping = THREE.NoToneMapping; r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFSoftShadowMap; r.info.autoReset = false;
    this.scene = new THREE.Scene(); this.cam = new THREE.PerspectiveCamera(60, 1, .3, 2600); const L = this.sun = new THREE.DirectionalLight(0xffc890, 6.4); L.castShadow = true; const s = L.shadow; s.camera.near = 1; s.camera.far = 260; s.bias = -.0006; s.normalBias = .06; s.radius = 2.2; this.scene.add(L, L.target, new THREE.HemisphereLight(0xb4c6e0, 0xc48858, 1.9)); addEventListener('resize', () => this.size());
  },
  env() { const p = new THREE.PMREMGenerator(this.r), s = new THREE.Scene(); s.add(buildSky(), new THREE.Mesh(new THREE.CircleGeometry(40, 24).rotateX(-Math.PI / 2).translate(0, -3, 0), new THREE.MeshBasicMaterial({ color: new THREE.Color(.42, .24, .13) }))); this.scene.environment = p.fromScene(s, 0, .1, 100).texture; for (const m of MATS) m.envMapIntensity = .75; this.scene.add(buildSky()); },
  quality() { const q = this.q = SET.q === 'auto' ? (INPUT.touch ? 1 : 2) : { low: 0, mid: 1, high: 2 }[SET.q]; this.max = [1, 1.5, 2][q]; const z = [1024, 2048, 2048][q]; this.sun.shadow.mapSize.set(z, z); this.size(); },
  size() { const w = innerWidth, h = innerHeight, pr = Math.min(devicePixelRatio || 1, this.max || 1) * this.scale; this.r.setPixelRatio(pr); this.r.setSize(w, h, false); this.cam.aspect = w / h; this.cam.updateProjectionMatrix(); this.post?.size(w * pr, h * pr, this.q); if (G.fx) G.fx.m.uniforms.h.value = h * pr / 2; },
  adapt(ms) { this.acc += ms; this.n++; if (this.acc < 1500) return; const a = this.acc / this.n; this.acc = this.n = 0; if (a > 24 && this.scale > .5) { this.scale = Math.max(.5, this.scale * .85); this.size(); } else if (a > 27 && this.q > 0 && ++this.low > 2) { this.q--; this.low = 0; this.size(); } else if (a < 15 && this.scale < 1) { this.scale = Math.min(1, this.scale * 1.07); this.size(); } },
  draw() {
    const r = this.r, C = this.cam, S = this.sun; r.info.reset(); C.updateMatrixWorld(); C.matrixWorldInverse.copy(C.matrixWorld).invert(); U.sunV.value.copy(SUN).transformDirection(C.matrixWorldInverse);
    /* shadows follow the view, snapped to whole texels so edges don't crawl */
    const wide = G.shared && G.state !== 'menu', e = wide ? 50 : 34; if (this.ext !== e) { this.ext = e; const c = S.shadow.camera; c.left = c.bottom = -e; c.right = c.top = e; c.updateProjectionMatrix(); }
    const f = new V3(); C.getWorldDirection(f); f.y = 0; f.normalize(); const t = wide ? new V3(0, 0, 0) : G.ct.clone().addScaledVector(f, 12); t.y = 0; const X = new V3().crossVectors(new V3(0, 1, 0), SUN).normalize(), Y = new V3().crossVectors(SUN, X), k = e * 2 / S.shadow.mapSize.x, a = t.dot(X), b = t.dot(Y); t.addScaledVector(X, Math.round(a / k) * k - a).addScaledVector(Y, Math.round(b / k) * k - b); S.target.position.copy(t); S.position.copy(t).addScaledVector(SUN, 130); S.target.updateMatrixWorld();
    const F = this.post.final.uniforms, me = G.humans?.[0]; F.hurt.value = G.state === 'fight' && !G.shared && me ? damp(F.hurt.value, me.alive ? clamp(me.seen, 0, 1) * .6 + (me.hp / me.def.hp < .25 ? .3 : 0) : 0, 8, .016) : 0; this.post.render(this.scene, C);
  },
};
async function boot() {
  const step = async (t, p) => { $('#lt').textContent = t; $('#lb i').style.width = p + '%'; await new Promise(r => setTimeout(r, 16)); };
  try {
    if (!window.THREE) throw new Error('three'); GFX.init(); let i = 0; for (const k of ['sand', 'rough', 'grit', 'rock']) { await step('Pouring sand', 5 + i++ * 11); SURF[k] = SURF_MAKERS[k](); }
    await step('Welding scrap', 50); buildCars(); await Promise.all([loadRipper(), loadQuill()]); await step('Raising the bowl', 65); await Promise.race([document.fonts.load('900 40px "Rubik Distressed"').catch(() => 0), new Promise(r => setTimeout(r, 1500))]); GFX.scene.add(buildArena());
    await step('Letting the crowd in', 80); GFX.env(); GFX.post = new Post(GFX.r); G.init(GFX.scene); INPUT.init(); UI.init(); GFX.quality(); await step('Lighting the torches', 92); G.snap = true; frame(.03); G.snap = true; frame(.03); UI.state('menu');
  } catch (e) { console.error(e); const m = T[SET.lang] || T.en; $('#lt').textContent = e.message === 'three' ? m.nonet : m.nogl; $('#lb').hidden = true; return; }
  let last = performance.now(); const loop = now => { requestAnimationFrame(loop); if (document.hidden || window.HOLD) { last = now; return; } const ms = Math.min(now - last, 200); last = now; frame(Math.min(ms / 1000, .05)); GFX.adapt(ms); }; requestAnimationFrame(loop);
  document.addEventListener('visibilitychange', () => { if (document.hidden) { UI.pause(true); SND.loops(0, 0, 0, [[0, 0, 40], [0, 0, 40], [0, 0, 40], [0, 0, 40]]); } });
}
function frame(dt) {
  if (!UI.paused) { G.slow = Math.max(0, G.slow - dt); const h = dt * (G.slow > 0 ? .3 : 1); U.time.value += h; if (G.state !== 'end') G.step(h); G.camera(GFX.cam, dt); G.fx.update(h, GFX.cam); }
  const on = !UI.paused && document.body.dataset.s === 'play', C = GFX.cam.position, me = G.humans?.[0]; SND.loops(UI.paused ? 0 : .02 + ARENA.excite.value * .11, on ? (G.jet ? .12 : 0) + (G.ring.visible ? .1 : 0) + (G.cars.some(c => c.flame > 0) ? .22 : 0) : 0, on && G.cars.some(c => c.human >= 0 && c.slide > 7 && !c.air) ? .05 : 0, G.cars.map(c => [on && c.alive ? (c === me && !G.shared ? .13 : .1 / (1 + Math.hypot(c.x - C.x, c.z - C.z) / 9)) : 0, c.rev, c.def.eng])); SND.drums(on && (G.state === 'fight' || G.state === 'count'), G.ringR < 44);
  GFX.draw(); UI.tick(GFX.cam);
}
boot();

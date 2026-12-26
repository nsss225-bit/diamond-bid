'use strict';
/* Start-up, picture set-up and the frame loop. */
SUN.set(-.58, .529, .52).normalize();
const GFX = {
  init() {
    const r = this.r = new THREE.WebGLRenderer({ canvas: $('#c'), antialias: false, depth: false, stencil: false, powerPreference: 'high-performance' }); r.toneMapping = THREE.NoToneMapping; r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFSoftShadowMap; r.info.autoReset = false;
    $('#c').addEventListener('webglcontextlost', () => this.fail('lost'));
    this.scene = new THREE.Scene(); this.cam = new THREE.PerspectiveCamera(60, 1, .3, 2600); const L = this.sun = new THREE.DirectionalLight(0xffc890, 6.4); L.castShadow = true; const s = L.shadow; s.mapSize.set(4096, 4096); s.camera.near = 1; s.camera.far = 260; s.bias = -.0006; s.normalBias = .06; s.radius = 2.2; this.hemi = new THREE.HemisphereLight(0xb4c6e0, 0xc48858, 1.9); this.scene.add(L, L.target, this.hemi); addEventListener('resize', () => this.size());
  },
  /* say plainly what went wrong, with the place, so it can be fixed */
  fail(why) { const m = T[SET.lang] || T.en; document.body.dataset.s = 'load'; $('#lt').textContent = (m[why] || m.oops) + ' (' + (why in m ? '' : why + ', ') + this.at + ')'; $('#lb').hidden = true; },
  at: 'start',
  /* a phone closes a page that runs out of memory without a word; the note left here tells the next visit where it was */
  mark(s) { this.at = s; try { s ? localStorage.setItem('rustbowl-at', s) : localStorage.removeItem('rustbowl-at'); } catch (e) {} },
  /* the light of each sky, kept for reflections */
  env() { const s = new THREE.Scene(); s.add(buildSky(), new THREE.Mesh(new THREE.CircleGeometry(40, 24).rotateX(-Math.PI / 2).translate(0, -3, 0), this.envG = new THREE.MeshBasicMaterial({ color: new THREE.Color(.42, .24, .13) }))); this.envS = s; this.envT = {}; this.scene.add(buildSky()); this.rain = new Rain(); this.scene.add(this.rain.mesh); this.weather(); },
  weather() {
    const w = SET.sky === 'storm' ? 1 : 0, f = U.wood.value; U.storm.value = w; U.wet.value = w || f * .8; /* the forest never dries */ U.flash.value = 0; this.rain.mesh.visible = !!w; this.sun.color.set(w ? 0xc9d3de : 0xffe6c4); this.sun.intensity = this.sunI = w ? 1.5 : 6.6; this.hemi.color.set(w ? 0xaebac6 : 0xa9c4e6); this.hemi.groundColor.set(w ? 0x5a5048 : 0xb8936c); this.hemi.intensity = w ? 2.5 : 1.15;
    if (f) { this.sun.color.set(w ? 0xb9c6cc : 0xffd6a0); this.sun.intensity = this.sunI = w ? 1.7 : 9.5; this.hemi.color.set(w ? 0xa4b0ac : 0xb0bcb0); this.hemi.groundColor.set(0x3a3420); this.hemi.intensity = w ? 2.3 : 1.9; }
    const e = w + f * 2; if (!this.envT[e]) { this.envG.color.setRGB(...(f ? [.05, .06, .03] : w ? [.12, .11, .10] : [.40, .29, .19])); const p = new THREE.PMREMGenerator(this.r); this.envT[e] = p.fromScene(this.envS, 0, .1, 100).texture; } this.scene.environment = this.envT[e]; for (const m of MATS) { m.envMapIntensity = f ? (w ? .95 : .55) : w ? 1.15 : .9; if (m.userData.r0 === undefined) m.userData.r0 = m.roughness; m.roughness = m.userData.r0 * (w ? .55 : f ? .7 : 1); }
  },
  /* a portrait of every car for the garage row, taken from the real models */
  pictures() {
    const r = this.r, S = this.scene, L = this.sun, W = 480, H = 270, rt = new THREE.WebGLRenderTarget(W, H, { type: THREE.HalfFloatType, samples: 4 }), cv = document.createElement('canvas'), g = cv.getContext('2d'), buf = new Uint16Array(W * H * 4), C = new THREE.PerspectiveCamera(20, W / H, .1, 100), was = S.children.map(o => o.visible), lit = [L.intensity, this.hemi.intensity], cc = r.getClearColor(new THREE.Color()), ca = r.getClearAlpha(); cv.width = W; cv.height = H; r.setClearColor(0, 0); L.intensity = 5; this.hemi.intensity = 2.4;
    const out = G.all.map(c => { const o = c.m.root, p = o.position.clone(), q = o.quaternion.clone(); for (const x of S.children) x.visible = x === o || x.isLight || x === L.target; o.position.set(0, 0, 0); o.quaternion.identity(); c.disc.visible = false; o.updateMatrixWorld(true); const bb = new THREE.Box3().setFromObject(o), z = bb.getSize(new V3()), m = bb.getCenter(new V3()), d = Math.max(z.z * 1.75, z.y * 3.1) + 1.6; C.position.set(m.x - d * .72, m.y + d * .20, m.z - d * .66); C.lookAt(m); L.target.position.copy(m); L.position.set(m.x - 60, 80, m.z - 90); L.target.updateMatrixWorld();
      r.setRenderTarget(rt); r.clear(); r.render(S, C); r.readRenderTargetPixels(rt, 0, 0, W, H, buf); o.position.copy(p); o.quaternion.copy(q); const I = g.createImageData(W, H), f = THREE.DataUtils.fromHalfFloat; for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const s = ((H - 1 - y) * W + x) * 4, e = (y * W + x) * 4, a = clamp(f(buf[s + 3]), 0, 1); for (let k = 0; k < 3; k++) { const v = Math.max(0, f(buf[s + k])) / (a || 1) * .95; I.data[e + k] = 255 * Math.pow(clamp(v * (2.51 * v + .03) / (v * (2.43 * v + .59) + .14), 0, 1), 1 / 2.2); } I.data[e + 3] = a * 255; } g.putImageData(I, 0, 0); return cv.toDataURL('image/webp', .9); });
    S.children.forEach((o, i) => o.visible = was[i]); [L.intensity, this.hemi.intensity] = lit; r.setClearColor(cc, ca); r.setRenderTarget(null); rt.dispose(); return out;
  },
  /* now and then the clouds light up; never more than one soft flash, and none for people who asked for less motion */
  storm(dt) { const lit = G.state === 'menu' && U.storm.value ? 2.6 : 1; /* the garage gets a brighter lamp */ if (!U.storm.value) { this.sun.intensity = this.sunI; return; } this.bolt = (this.bolt ?? 9) - dt; if (this.bolt < 0) { this.bolt = rand(14, 30); if (!this.post.still) this.fl = 1; setTimeout(() => SND.burst({ f: 180, f2: 40, d: 3.2, g: .55, type: 'lowpass' }), rand(500, 1800)); } this.fl = Math.max(0, (this.fl || 0) - dt * 1.6); U.flash.value = this.fl * this.fl * .7; this.sun.intensity = this.sunI * lit + U.flash.value * 4; },
  /* always full quality, on every device: nothing here lowers it */
  quality() { this.q = 2; this.max = 2; this.size(); },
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
    const f = new V3(); C.getWorldDirection(f); f.y = 0; f.normalize(); const t = wide ? new V3(0, 0, 0) : ct.clone().addScaledVector(f, 12); t.y = G.race ? Math.round(ct.y / 4) * 4 : 0; this.post.floorY = G.race && ct ? groundH(ct.x, ct.z) : 0; const X = new V3().crossVectors(new V3(0, 1, 0), SUN).normalize(), Y = new V3().crossVectors(SUN, X), k = e * 2 / S.shadow.mapSize.x, a = t.dot(X), b = t.dot(Y); t.addScaledVector(X, Math.round(a / k) * k - a).addScaledVector(Y, Math.round(b / k) * k - b); S.target.position.copy(t); S.position.copy(t).addScaledVector(SUN, 130); S.target.updateMatrixWorld();
    this.rain.aim(C); CARV.set(G.cars); this.post.final.uniforms.roof.value = this.rain.dry; const F = this.post.final.uniforms, me = G.humans?.[0]; F.hurt.value = G.state === 'fight' && !G.shared && me ? damp(F.hurt.value, me.alive ? clamp(me.seen, 0, 1) * .6 + (me.hp / me.def.hp < .25 ? .3 : 0) : 0, 8, .016) : 0; this.post.render(this.scene, C);
  },
};
async function boot() {
  let was = ''; try { was = localStorage.getItem('rustbowl-at') || ''; } catch (e) {}
  const step = async (t, p) => { GFX.mark(t); $('#lt').textContent = t; $('#lb i').style.width = p + '%'; await new Promise(r => setTimeout(r, 16)); };
  try {
    if (!window.THREE) throw new Error('three'); GFX.init(); let i = 0; for (const k of ['sand', 'rough', 'grit', 'rock']) { await step('Pouring sand', 5 + i++ * 11); SURF[k] = SURF_MAKERS[k](); }
    await step('Laying the ground', 46); await loadScans(Math.min(16, GFX.r.capabilities.getMaxAnisotropy())); await step('Welding scrap', 52); buildCars(); loadScout(); await Promise.all([loadRipper(), loadQuill(), loadFang(), loadHauler(), PPL.load()]); await step('Raising the bowl', 65); await Promise.race([document.fonts.load('italic 800 40px "Barlow Condensed"').catch(() => 0), new Promise(r => setTimeout(r, 1500))]); GFX.scene.add(buildArena());
    await step('Letting the crowd in', 80); GFX.env(); GFX.post = new Post(GFX.r); G.init(GFX.scene); INPUT.init(); UI.init(); GFX.quality(); await step('Lighting the torches', 92); G.snap = true; frame(.03); G.snap = true; frame(.03); UI.state('menu'); GFX.mark('menu'); if (was) UI.stopped(was);
  } catch (e) { console.error(e); GFX.fail(e.message === 'three' ? 'nonet' : /WebGL/i.test(e.message) ? 'nogl' : String(e.message || e).slice(0, 160)); return; }
  let last = performance.now(); const loop = now => { requestAnimationFrame(loop); if (document.hidden || window.HOLD) { last = now; return; } const ms = Math.min(now - last, 200); last = now; frame(Math.min(ms / 1000, .05)); }; requestAnimationFrame(loop);
  addEventListener('pagehide', () => GFX.mark('')); /* a normal goodbye */
  document.addEventListener('visibilitychange', () => { try { document.hidden ? localStorage.removeItem('rustbowl-at') : localStorage.setItem('rustbowl-at', GFX.at); } catch (e) {} if (document.hidden) { UI.pause(true); SND.loops(0, 0, 0, [[0, 0, 40], [0, 0, 40], [0, 0, 40], [0, 0, 40]]); } });
}
function frame(dt) {
  if (!UI.paused) { G.slow = Math.max(0, G.slow - dt); const h = dt * (G.slow > 0 ? .3 : 1); U.time.value += h; if (G.state !== 'end') G.step(h); G.camera(GFX.cam, dt); G.fx.update(h, GFX.cam); }
  const on = !UI.paused && document.body.dataset.s === 'play', C = GFX.cam.position, me = G.humans?.[0]; SND.loops(UI.paused ? 0 : .02 + ARENA.excite.value * .11, on ? (G.jet ? .12 : 0) + (G.ring.visible ? .1 : 0) + (G.cars.some(c => c.flame > 0) ? .22 : 0) : 0, on && G.cars.some(c => c.human >= 0 && c.slide > 7 && !c.air) ? .05 : 0, G.cars.map(c => [on && c.alive ? (c === me && !G.shared ? .13 : .1 / (1 + (G.views && G.race ? Math.min(...G.views.map(v => Math.hypot(c.x - v.cam.position.x, c.z - v.cam.position.z))) : Math.hypot(c.x - C.x, c.z - C.z)) / 9)) : 0, c.rev, c.def.eng])); SND.drums(on && (G.state === 'fight' || G.state === 'count'), G.ringR < 44);
  crowds(UI.paused ? 0 : dt); GFX.storm(UI.paused ? 0 : dt); SND.rainy(U.storm.value && !UI.paused ? .05 : 0); GFX.draw(); UI.tick(GFX.cam);
}
boot();

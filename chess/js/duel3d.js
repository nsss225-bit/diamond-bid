// A short 3D duel in a band over the flat board when a piece is taken.
import { T, kit, lights, loadFigures, Arena, styleOf, track, slam, quick, calm, FPS, HIT } from "./fighters.js";
const END = 52, figs = {};
let stage = null, loading = null, now = null;

async function load() {
  await kit();
  const gl = new T.WebGLRenderer({ antialias: true, alpha: true }), scene = new T.Scene(), cam = new T.PerspectiveCamera(26, 1, .1, 60);
  gl.setPixelRatio(Math.min(devicePixelRatio || 1, 2)); lights(scene);
  const arena = new Arena(scene); stage = { gl, scene, cam, arena };
  await loadFigures(arena.group, false, (k, fig) => {
    figs[k] = fig; const on = [fig.top, ...arena.bricks];
    on.forEach(o => { o.visible = true; }); gl.compile(scene, cam); on.forEach(o => { o.visible = false; });
  });
}
export function preload() { if (!loading && !calm.matches) loading = load().catch(() => {}); return loading; }
const keys = m => [m.color + m.piece, (m.color === "w" ? "b" : "w") + m.captured];
export const duelReady = m => !calm.matches && !!stage && !stage.gl.getContext().isContextLost() && keys(m).every(k => figs[k]);
export function stopBattle() { if (now) now(); }

function draw(f, a, v, m) {
  const { gl, scene, cam, arena } = stage, d = m.color === "w" ? 1 : -1, home = -d * 1.8, there = d * 1.35, clash = there - d * styleOf(m)[1];
  arena.pose(f, a, v, m, { d, there, clash, yaw: [66, 62], vpath: [[0, there + d * 1.6], [5, there, quick]],
    path: [[0, home - d * 1.6], [5, home, quick], [10, home - d * .4], [HIT, clash, slam], [22, clash], [30, clash + d * .3, quick]] });
  // The camera leans in for the blow and shakes with it.
  const zoom = track(f, [[0, 1.06], [10, 1], [HIT, .86, slam], [23, .86], [36, 1]]), sh = f > HIT && f < 25 ? (1 - (f - HIT) / 7) * (m.piece === "r" ? .13 : .075) : 0;
  const wide = Math.max(1, 1.75 / cam.aspect);
  cam.position.set(track(f, [[10, 0], [HIT, d * .35], [36, 0]]) + Math.sin(f * 7) * sh, 1.75 + Math.cos(f * 9) * sh, 7.7 * zoom * wide); cam.lookAt(cam.position.x * .9, 1.02, 0);
  gl.render(scene, cam);
}

// m: { piece, color, captured }. Resolves when the scene is over or was cut short. onHit fires as the blow lands.
// still: a frame to hold instead of playing, for looking at the scene.
export function battle(host, m, onHit, still = null) {
  stopBattle();
  const [a, v] = keys(m).map(k => figs[k]), el = document.createElement("div");
  el.className = "duel"; el.setAttribute("aria-hidden", "true"); el.innerHTML = '<div class="scene"></div>'; host.append(el);
  const box = el.firstChild, w = box.clientWidth, h = box.clientHeight, ms = 1000 / FPS; box.append(stage.gl.domElement);
  stage.gl.setSize(w, h, false); stage.cam.aspect = w / h; stage.cam.updateProjectionMatrix();
  a.top.visible = v.top.visible = true; draw(still ?? 0, a, v, m);
  let raf = 0, wipe = null;
  return new Promise(done => {
    const end = () => {
      if (now !== end) return; now = null; clearTimeout(t1); clearTimeout(t2); cancelAnimationFrame(raf); if (wipe) wipe.cancel();
      a.top.visible = v.top.visible = false; stage.arena.hide(); el.remove(); done();
    };
    now = end; let t1, t2; if (still !== null) return;
    wipe = box.animate([{ transform: "scaleY(0)" }, { transform: "scaleY(1)", offset: .07 }, { transform: "scaleY(1)", offset: .93 }, { transform: "scaleY(0)" }], { duration: END * ms, fill: "both" });
    const t0 = performance.now(), tick = t => { draw(Math.max(0, Math.min(END, (t - t0) / ms)), a, v, m); raf = requestAnimationFrame(tick); };
    raf = requestAnimationFrame(tick); t1 = setTimeout(() => onHit && onHit(), HIT * ms); t2 = setTimeout(end, END * ms); // timers: a hidden tab draws no frames
  });
}

/* Where each surface keeps its baked light. The light was traced in Blender (bake/) and is read from assets/light_*.webp: one picture for the blocks and the floor, one small grid of light in the air for everything else */
import { BOX, EDGE } from './level.js';
export const WIDE = 2048; const GROUND = 6, WALL = 8; /* width of the picture, and patches of light per metre */
/* six rectangles for a block in the order BoxGeometry has its faces (+x -x +y -y +z -z), in rows to the right of the one for the floor */
export const PLAN = (() => {
  const fw = EDGE.x * 2 * GROUND, fh = EDGE.z * 2 * GROUND, x0 = fw + 2, room = WIDE - x0, at = { floor: [1, 1, fw, fh] }, L = [], n = m => Math.min(room - 2, Math.max(1, Math.ceil(m * WALL)));
  BOX.forEach((b, i) => { if (b.m === 'bag' || b.m === 'none') return; const W = n(b.w * 2), D = n(b.d * 2), H = n(b.h - (b.y || 0)); [[D, H], [D, H], [W, D], [W, D], [W, H], [W, H]].forEach(([w, h], f) => { if (f !== 3 || b.y) L.push(h > w ? { k: i * 6 + f, w: h, h: w, turn: 1 } : { k: i * 6 + f, w, h, turn: 0 }); }); }); /* long side across */
  L.sort((a, b) => b.h - a.h || b.w - a.w || a.k - b.k); const rows = []; let top = 0;
  for (const r of L) { let q = rows.find(q => q.x + r.w + 2 <= WIDE); if (!q) { q = { x: x0, y: top }; top += r.h + 2; rows.push(q); } at[r.k] = [q.x + 1, q.y + 1, r.w, r.h, r.turn]; q.x += r.w + 2; }
  return { at, tall: Math.max(top, fh + 2) };
})();
/* heights of the layers of the air grid: closer together near the ground */
export const LAYERS = 8, A0 = .15, A1 = 1.6, A2 = 1.35, level = i => A0 + A1 * (A2 ** i - 1);

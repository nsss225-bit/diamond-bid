import { M as KIT } from './kit.js'; import { M as SCI } from './scifi.js';
/* The layout. Every block is x, z, width, depth, top, and the height its underside floats at (0 = on the floor).
   North is -z. The way through runs from the empty yard in the south to the commander in the north. */
export const EDGE = { x: 36, z: 126 };
const L = [], B = (x0, x1, z0, z1, top, y = 0, step = 0, m = null) => { const b = { step, x: (x0 + x1) / 2, z: (z0 + z1) / 2, w: (x1 - x0) / 2, d: (z1 - z0) / 2, h: top, y, m }; L.push(b); return b; };
/* a flight of steps: from (x, z) climbing along dx, dz up to `top` */
const stairs = (x, z, dx, dz, top, wide = 2.4) => { const n = Math.ceil(top / .275), r = top / n, t = .42; for (let i = 0; i < n; i++) { const a = i * t, b = n * t, h = (i + 1) * r; if (dx) B(Math.min(x + dx * a, x + dx * b), Math.max(x + dx * a, x + dx * b), z - wide / 2, z + wide / 2, h, 0, 1); else B(x - wide / 2, x + wide / 2, Math.min(z + dz * a, z + dz * b), Math.max(z + dz * a, z + dz * b), h, 0, 1); } };
/* a ladder of grab bars on a wall: side n e s w of the block edge at (x, z) */
const bars = (x, z, side, list, wide = 1.5) => { for (const h of list) { const w = wide / 2, t = .13, ns = side === 'n' || side === 's', a = side === 'n' ? -t : side === 's' ? t : 0, b = side === 'w' ? -t : side === 'e' ? t : 0; L.push({ x: x + b / 2, z: z + a / 2, w: ns ? w : t / 2, d: ns ? t / 2 : w, h, y: h - .13, bar: side }); } };
/* covered passages: x0, x1, z0, z1, ceiling, the way they run, and how far each end is from daylight */
export const CAVE = []; const cave = (x0, x1, z0, z1, h, along, a = 0, b = 0) => CAVE.push({ x0, x1, z0, z1, h, along, a, b });

/* rooms: like passages, but lit from their ceilings */
const room = (x0, x1, z0, z1, h) => CAVE.push({ x0, x1, z0, z1, h, along: 'room', a: 0, b: 0 });
/* things that glow: box, colour. Floating pictures: x, y, z, facing, width, height, which */
export const GLOW = [], HOLO = [], PROPS = []; const glow = (x0, x1, z0, z1, y0, y1, c) => GLOW.push([x0, x1, z0, z1, y0, y1, c]), holo = (...a) => HOLO.push(a);
/* a model from one of the kits, standing where you put it; most of them also stop you and your bullets */
const prop = (n, x, y, z, turn = 0, k = 1, solid = true) => { PROPS.push([n, x, y, z, turn * Math.PI / 2, k]); const q = KIT[n] || SCI[n]; if (!solid || !q) return; const sw = Math.round(turn) % 2, w = q.s[sw ? 2 : 0] * k / 2, d = q.s[sw ? 0 : 2] * k / 2; B(x - w, x + w, z - d, z + d, y + q.s[1] * k * (n === 'aegis' ? .78 : n === 'console' ? .6 : 1), y, 0, 'none'); };
/* a building you can walk into: walls with doors (d) and windows (w) along each side, a ceiling at `h`, and a roof at `top` */
function office(x0, x1, z0, z1, top, sides, h = 3, c = 'w') {
  const T = .3, side = (along, a0, a1, q0, q1, list) => { let at = a0; const put = (u, v, t, y = 0) => { if (v - u < .01) return; along === 'x' ? B(u, v, q0, q1, t, y, 0, 'hull') : B(q0, q1, u, v, t, y, 0, 'hull'); }; for (const [u, v, k] of (list || []).sort((p, q) => p[0] - q[0])) { put(at, u, h); if (k === 'd') { put(u, v, h, 2.4); const o = .012, box = (p, q, y0, y1) => along === 'x' ? glow(p, q, q0 - o, q1 + o, y0, y1, c) : glow(q0 - o, q1 + o, p, q, y0, y1, c); box(u, v, 2.37, 2.395); } else { put(u, v, 1.05); put(u, v, h, 2.15); } at = v; } put(at, a1, h); };
  side('x', x0, x1, z1 - T, z1, sides.s); side('x', x0, x1, z0, z0 + T, sides.n); side('z', z0 + T, z1 - T, x0, x0 + T, sides.w); side('z', z0 + T, z1 - T, x1 - T, x1, sides.e);
  B(x0, x1, z0, z1, top, h, 0, 'hull'); room(x0 + T, x1 - T, z0 + T, z1 - T, h); const nx = Math.max(1, Math.round((x1 - x0) / 4.5)), nz = Math.max(1, Math.round((z1 - z0) / 4.5)); for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) { const x = x0 + (i + .5) * (x1 - x0) / nx, z = z0 + (j + .5) * (z1 - z0) / nz; glow(x - .11, x + .11, z - .8, z + .8, h - .05, h + .01, 'l'); }
}
/* long bands of dark glass on an upper floor nobody can reach, with a light on here and there, set in a raised frame */
const windows = (x0, x1, z0, z1, y, n, s) => { const o = .03, f = .07, H = .8, along = s === 's' || s === 'n', a0 = (along ? x0 : z0) + .5, a1 = (along ? x1 : z1) - .5, w = (a1 - a0) / n, on = s === 's' ? z1 : s === 'n' ? z0 : s === 'e' ? x1 : x0, sg = s === 's' || s === 'e' ? 1 : -1, put = (a, b, y0, y1, d, c) => { const p = Math.min(on, on + sg * d), q = Math.max(on, on + sg * d); along ? glow(a, b, p - .01, q, y0, y1, c) : glow(p - .01, q, a, b, y0, y1, c); }; put(a0 - f, a1 + f, y - f, y, .1, 'f'); put(a0 - f, a1 + f, y + H, y + H + f, .1, 'f'); for (let i = 0; i <= n; i++) put(a0 + w * i - f / 2, a0 + w * i + f / 2, y, y + H, .1, 'f'); for (let i = 0; i < n; i++) put(a0 + w * i, a0 + w * (i + 1), y, y + H, o, (i * 7 + y * 10 + x0 | 0) % 4 ? 'd' : 'i'); };
/* a watchtower: a deck on four legs, and rungs up its north side */
const tower = (x, z, y) => { PROPS.push(['tower', x, y, z, 0, 1]); const r = 2.33, t = y + 6.2; for (const a of [-1, 1]) for (const b of [-1, 1]) B(x + a * 2.1 - .2, x + a * 2.1 + .2, z + b * 2.1 - .2, z + b * 2.1 + .2, t - .3, y, 0, 'none'); B(x - r, x + r, z - r, z + r, t, t - .25, 0, 'none'); bars(x, z - r, 'n', [1.3, 2.5, 3.7, 4.9].map(h => h + y)); };
/* sandbags: a low wall, drawn as bags */
const bags = (x0, x1, z0, z1, top = 1.15) => B(x0, x1, z0, z1, top, 0, 0, 'bag');

/* long grass, where a crouched man cannot be seen: x0, x1, z0, z1, and the height of the ground */
export const GRASS = [[-35.5, -21, 104, 125, 0], [-35.5, -23, 80, 97, 0], [6, 20, 80, 89, 0], [14, 35.5, 92, 101, 0], [8, 30, 110, 124, 0], [-12, -4, 92, 104, 0],
  [-35.5, -28.5, 40, 54, 0], [-35.5, -28, 57, 68, 0], [32.5, 35.5, 42, 66, 0],
  [-35.5, -27, 12, 21, 0], [27, 35.5, 24.5, 34, 0], [26, 35.5, -6, 3.5, 0], [-35.5, -27.5, -5.5, 4, 0],
  [-35.5, -31, -75, -62, 0], [-35.5, -28.5, -87, -79, 0], [27, 35.5, -74, -67.5, 0], [-35.5, -31, -113, -94, 0], [31, 35.5, -118, -95, 0]];
/* short turf on raised ground */
export const TURF = [];
/* concrete underfoot; everywhere else is earth */
export const PAVED = [[-28, 36, 38, 79], [-25, 25, -3, 38], [-5, 5, -17, 0], [24.4, 30, -66, -15], [-30, 30, -126, -57.5]];

/* 0. The treeline: nobody here. An old lookout sees over the wall */
B(-36, -3, 77, 78.6, 4.2); B(3, 36, 77, 78.6, 4.2);
B(-19, -9, 82, 88, 4.4); stairs(-9 + 6.72, 85, -1, 0, 4.4, 3); B(-15.4, -12.6, 82.2, 83, 5.3);
B(5, 11, 92, 97, 3.2); B(-9, -5, 88.5, 91, 1.15);
bars(-14, 88, 's', [2.2, 3.3]);
/* trees: kind, x, z, height of the ground, turn, size. The ones you can walk among have a trunk that stops you */
export const TREES = []; let sd = 7; const rnd = () => (sd = (sd * 16807) % 2147483647) / 2147483647; const clearOf = (x, z, r) => !L.some(b => b.y < 2 && Math.abs(x - b.x) < b.w + r && Math.abs(z - b.z) < b.d + r);
const plant = (n, x0, x1, z0, z1, gap, ok = () => true, y = 0) => { for (let i = 0, t = 0; i < n && t < n * 30; t++) { const x = x0 + rnd() * (x1 - x0), z = z0 + rnd() * (z1 - z0), r = rnd(); if (!ok(x, z) || !clearOf(x, z, 1.1) || TREES.some(q => Math.hypot(q[1] - x, q[2] - z) < gap)) continue; const k = r < .34 ? 'fir' : r < .6 ? 'wide' : r < .85 ? 'young' : 'thin'; TREES.push([k, x, z, y, rnd() * 6.28, .85 + rnd() * .35]); i++; } };
const path = z => Math.sin(z * .11) * 3.2, off = (x, z) => Math.abs(x - path(z)) > 3.4 && Math.hypot(x, z - 118) > 5 && !(z < 91 && x > -21 && x < 3);
plant(62, -35, 35, 80.5, 125.5, 3.6, off);
export const ROCKS = []; const rock = (n, x, z, k, t, y = 0) => { ROCKS.push([n, x, z, k, t, y]); B(x - .75 * k, x + .75 * k, z - .7 * k, z + .7 * k, y + [1.15, .98, .62, .9][n] * k, 0, 0, 'none'); };
for (const [n, x, z, k, t] of [[0, 4.5, 110, 1.1, .4], [1, 13, 105, 1.2, 2], [2, -6, 110, 1.3, 1], [0, -16, 101, 1.3, 2.6], [3, 20, 90.5, 1.2, .3], [0, 25, 84, 1.5, 4], [1, -24, 99, 1.4, 5], [2, 32, 104, 1.3, 2], [0, -31, 101, 1.6, 1.2], [1, 5.5, 84, 1.1, 3]]) if (clearOf(x, z, 1)) rock(n, x, z, k, t);
for (const t of TREES) B(t[1] - .24, t[1] + .24, t[2] - .24, t[2] + .24, 7, 0, 0, 'none');

/* 1. The motor pool: a screen behind the gate, so that nobody in here can see into the trees */
B(-6, 6, 72.6, 73.8, 3.8);
B(-14, -7, 66, 72, 3.2); bags(-6, -3, 68, 69); B(8, 15, 64, 71, 6); bags(3, 6, 61, 62); B(-26, -20, 55, 66, 7.5, 0, 0, 'hull'); B(-15, -9, 50, 54, 3.4); bags(17, 20, 62, 63); B(8, 13, 47, 51, 3.4); B(27, 32, 68, 73, 3.6); bags(-4, 0, 43.5, 44.5); bags(-24, -20, 44, 45);
for (const s of ['s', 'n']) for (const y of [1.3, 4.6]) windows(-26, -20, 55, 66, y, 3, s); for (const y of [1.3, 4.6]) windows(-26, -20, 55, 59, y, 2, 'e'); windows(-26, -20, 62, 66, 4.6, 2, 'e'); windows(-26, -20, 62, 66, 1.3, 2, 'e');
B(-36, -13, 36, 38, 6.4); B(-7, 13, 36, 38, 6.4); B(19, 36, 36, 38, 6.4); B(-13, -7, 36, 38, 6.4, 2.9);
tower(-31.5, 72.5, 0); prop('aegis', -1, 0, 55);
/* the pool office: guards' desks, a way in from the yard and one from the back */
office(22, 31, 47, 60, 3.5, { w: [[48, 50, 'w'], [51, 53, 'd'], [54.5, 58.5, 'w']], s: [[23.5, 25.5, 'w'], [27.5, 29.5, 'w']], n: [[28, 30, 'd'], [23.5, 26, 'w']], e: [[52, 56, 'w']] });
prop('work', 24, 0, 57.4, 1); prop('chair', 25.3, 0, 57.4, 3); prop('work', 29.6, 0, 54, 1); prop('chair', 28.3, 0, 54, 1); prop('cabinet', 30.4, 0, 58.5, 3); prop('cabinet', 23.2, 0, 47.6, 0); prop('servers', 30, 0, 50.9, 3, .9); holo(24, 1.25, 57.4, Math.PI / 2, .9, .55, 0); holo(29.6, 1.25, 54, -Math.PI / 2, .9, .55, 1); holo(26.5, 1.75, 47.34, 0, 1.6, 1, 2);
prop('crate', -8, 0, 49, 0); prop('crate', -8.1, .295, 49, .05, .9, false); prop('case', -6.4, 0, 49.4, 1, 1.2); prop('barrel', 14, 0, 50.4); prop('barrel', 14.7, 0, 50, 2); prop('barrel', 14.3, 0, 49.6, 1); prop('generator', 16.4, 0, 69, 1, 1.4); prop('flood', 3.5, 0, 59.3, 2.6, 1.3, false); prop('flood', -16, 0, 56.5, 1, 1.3, false); prop('cube', -18.9, 0, 53); prop('cube', -18.8, 0, 51.5, 1); prop('case', -18.8, 1.24, 53, 1, 1.1, false); prop('cube', 6.9, 0, 66.2); prop('cube', 6.9, 0, 67.6, 1); prop('cube', 6.8, 1.2, 66.9, 0, .8); prop('barrier', -26, 0, 41.5, 1, 1); prop('barrier', 4.5, 0, 46, 0); prop('barrier', 6.2, 0, 46, 0); prop('fuse', 7.9, 1.2, 68, 1, 1.2, false); prop('aircon', 21.7, 2, 54.2, 3, 1, false); prop('aircon', -8.8, 1.9, 52, 1, 1, false);

/* the rooftop way round: block to block, up the building, over the wall */
B(27, 32, 62, 65, 3.6); B(19.5, 24.5, 41, 45, 4.4); bars(-23, 66, 's', [2.2, 3.4, 4.6, 5.9]); bars(5, 38, 's', [2.2, 3.4, 4.7]); B(14, 19, 32, 34.5, 5);
/* 2. The tunnels: one great block cut through north-south twice and east-west once, with an open well in the middle */
{ const H = 5.5, c = 2.8; B(-24, -11.7, 2, 14.4, H); B(-24, -11.7, 17.6, 30, H); B(11.7, 24, 2, 14.4, H); B(11.7, 24, 17.6, 30, H);
  B(-8.3, 8.3, 2, 11, H); B(-8.3, -4, 11, 14.4, H); B(4, 8.3, 11, 14.4, H); B(-8.3, 8.3, 21, 30, H); B(-8.3, -4, 17.6, 21, H); B(4, 8.3, 17.6, 21, H);
  for (const x of [-11.7, 8.3]) { B(x, x + 3.4, 2, 6.2, H, c); B(x, x + 3.4, 8, 24, H, c); B(x, x + 3.4, 25.8, 30, H, c); cave(x, x + 3.4, 2, 6.2, c, 'z'); cave(x, x + 3.4, 8, 24, c, 'z'); cave(x, x + 3.4, 25.8, 30, c, 'z'); }
  B(-24, -11.7, 14.4, 17.6, H, c); B(-8.3, -4, 14.4, 17.6, H, c); B(4, 8.3, 14.4, 17.6, H, c); B(11.7, 24, 14.4, 17.6, H, c);
  cave(-24, -11.7, 14.4, 17.6, c, 'x', 0, 8); cave(-8.3, -4, 14.4, 17.6, c, 'x', 8, 0); cave(4, 8.3, 14.4, 17.6, c, 'x', 0, 8); cave(11.7, 24, 14.4, 17.6, c, 'x', 8, 0);
  stairs(-24 - 8.4 + .01, 24, 1, 0, 5.5, 3); B(-2, 2, 24, 25, 6.6); B(14, 18, 9, 10, 6.6); B(-19, -15, 6, 7, 6.6); B(-1.4, 1.4, 14.6, 16, 1.15); B(29, 32, 20, 23, 1.15); B(27.5, 33, 5, 9, 3.4); B(-31, -28, 9, 12, 1.15); bars(0, 30, 's', [2.2, 3.3, 4.4]); bars(24, 24, 'e', [2.2, 3.3, 4.4]); bars(-24, 8, 'w', [2.2, 3.3, 4.4]); B(12, 16, -4.6, -1.6, 5.4); B(11, 16, -14, -11, 3.4); }
B(-36, -26.5, -9, -7, 6.4); B(-21.5, -2.1, -9, -7, 6.4); B(2.1, 18, -9, -7, 6.4); B(23, 36, -9, -7, 6.4); B(-5, -2.1, -15, -3, 6.4); B(2.1, 5, -15, -3, 6.4); B(-2.1, 2.1, -15, -10, 6.4, 2.8); B(-2.1, 2.1, -8.6, -3, 6.4, 2.8); cave(-2.1, 2.1, -15, -10, 2.8, 'z'); cave(-2.1, 2.1, -8.6, -3, 2.8, 'z');

/* 3. The trenches: raised ground with ditches cut through it. Ducked down you are out of sight, standing up you see over */
{ const Y = 1.3, X0 = -36, X1 = 24.4, Z0 = -57, Z1 = -19, cuts = [[-34, 22, -24, -21], [-34, 22, -37, -34], [-31, 24.4, -50, -47], [-2, 2, -24, -19], [-14, -11, -37, -21], [9, 12, -37, -21], [-4, -1, -50, -34], [17, 20, -50, -34], [-24, -21, -50, -34], [-2, 2, -57, -47], [22, 24.4, -57, -47], [-34, -31, -37, -21]];
  const xs = [...new Set([X0, X1, ...cuts.flatMap(c => [c[0], c[1]])])].sort((a, b) => a - b), zs = [...new Set([Z0, Z1, ...cuts.flatMap(c => [c[2], c[3]])])].sort((a, b) => a - b), open = (x, z) => cuts.some(c => x > c[0] && x < c[1] && z > c[2] && z < c[3]), runs = [];
  for (let j = 0; j + 1 < zs.length; j++) { let s = null; for (let i = 0; i < xs.length; i++) { const full = i + 1 < xs.length && !open((xs[i] + xs[i + 1]) / 2, (zs[j] + zs[j + 1]) / 2); if (full && s === null) s = xs[i]; if (!full && s !== null) { const p = runs.find(r => r[0] === s && r[1] === xs[i] && r[3] === zs[j]); if (p) p[3] = zs[j + 1]; else runs.push([s, xs[i], zs[j], zs[j + 1]]); s = null; } } }
  for (const r of runs) { B(...r, Y, 0, 0, 'earth'); TURF.push(r); } GRASS.push([-20.5, -14.8, -32.5, -25, Y], [13, 20, -32.5, -27.8, Y], [-20, -12, -45.5, -39.5, Y], [8.6, 16, -46, -41, Y], [-35.5, -32, -56.5, -38, Y], [3, 8.5, -55, -51, Y]);
  for (const x of [-20, 15]) for (let i = 0; i < 4; i++) B(x - 1.1, x + 1.1, -19, -17 - i * .5 + .0, .26 * (i + 1), 0, 1);
  B(-9, -5, -32.5, -28.5, 4.4); bars(-7, -28.5, 's', [3.4]); B(4, 8, -45, -41, 4); B(-29, -25, -32, -27, 5); bars(-27, -27, 's', [3.4]);
  tower(-27, -53, Y); tower(12, -53, Y);
  prop('crate', -18, Y, -26, 1); prop('case', 15, Y, -27, 0, 1.3); prop('box', 6, Y, -38, 1, 1.3); prop('barrel', -16, Y, -39); prop('barrel', -16.7, Y, -39.4, 1); prop('generator', 5.5, Y, -27, 0, 1.3); prop('flood', 13.5, Y, -45.5, 2, 1.3, false); prop('flood', -6.5, Y, -25, 0, 1.3, false); prop('crate', 6, 0, -48.9, 0); prop('box', -28, 0, -35, 0, 1.2);
  const n = TREES.length; plant(13, -35, 23, -56, -20, 6, (x, z) => [-1, 0, 1].every(a => [-1, 0, 1].every(b => !open(x + a * .9, z + b * .9))) && Math.abs(x) > 4 && !(z < -44 && (Math.abs(x + 27) < 6 || Math.abs(x - 12) < 6)), Y); for (const t of TREES.slice(n)) B(t[1] - .24, t[1] + .24, t[2] - .24, t[2] + .24, 8, 0, 0, 'none');
  for (const [k, x, z, s, t] of [[0, -18, -43, 1.2, 1], [1, 6, -30, 1.1, 2], [2, -28.5, -42, 1.3, 3]]) if (!open(x, z)) { ROCKS.push([k, x, z, s, t, Y]); B(x - .75 * s, x + .75 * s, z - .7 * s, z + .7 * s, Y + [1.1, .95, .6][k] * s, 0, 0, 'none'); } }
B(24.4, 25.4, -52, -17, 3.4); B(29.4, 36, -66, -17, 3.4); for (const [a, b] of [[-25, -17], [-35.5, -27], [-46, -37.5], [-52, -48]]) { B(25.4, 29.4, a, b, 3.4, 2.7); cave(25.4, 29.4, a, b, 2.7, 'z'); }
B(24.4, 25.4, -66, -56, 6.2); B(25.4, 29.4, -66, -52, 6.2, 2.7); cave(25.4, 29.4, -66, -52, 2.7, 'z');
B(-36, -3, -60, -58, 6.2); B(3, 25.4, -60, -58, 6.2); bars(-10, -58, 's', [3.4, 4.7]);

/* 4. The command post */
B(-12, -6, -70, -65, 3); B(6, 12, -71, -66, 3); bags(-2.5, 2.5, -73, -72); bags(-13, -9, -80, -79); bags(8, 13, -80, -79); B(-17, -13, -89, -86, 1.15); B(12, 16, -90, -87, 1.15); bags(30, 34, -79, -78); prop('aegis', 0, 0, -81, 1);
/* barracks and signals: a room below, more above */
office(-26, -18, -80, -68, 6.5, { e: [[-76, -74, 'd'], [-79, -77, 'w'], [-72.5, -69.5, 'w']], w: [[-72, -70, 'd'], [-78, -75, 'w']], n: [[-24, -20, 'w']] }, 3, 'w'); windows(-26, -18, -80, -68, 4.2, 4, 's'); windows(-26, -18, -80, -68, 4.2, 5, 'e'); windows(-26, -18, -80, -68, 4.2, 4, 'n');
prop('work', -24.9, 0, -77.5, 1); prop('chair', -23.5, 0, -77.5, 3); prop('cabinet', -23, 0, -68.6, 2); prop('servers', -19.2, 0, -69.6, 1, .9); prop('case', -24.8, 0, -74, 0, 1.3); prop('crate', -21.5, 0, -79.1, 0); holo(-24.9, 1.25, -77.5, Math.PI / 2, .9, .55, 1); holo(-25.66, 1.75, -73.7, Math.PI / 2, 1.6, 1, 0);
office(17, 24, -83, -72, 5.5, { w: [[-79, -77, 'd'], [-76, -73, 'w'], [-82, -80, 'w']], n: [[20, 22, 'd']], e: [[-81, -74, 'w']], s: [[18.5, 22.5, 'w']] }, 3, 'w'); windows(17, 24, -83, -72, 4, 3, 's'); windows(17, 24, -83, -72, 4, 4, 'w');
prop('console', 20.5, 0, -73.4, 0); prop('servers', 22.9, 0, -81.3, 3, .9); prop('work', 22.9, 0, -77.5, 1); prop('chair', 21.6, 0, -77.5, 1); holo(22.9, 1.25, -77.5, -Math.PI / 2, .9, .55, 2); holo(20.5, 2.1, -72.4, Math.PI, 2, .9, 0);
B(-14, -2, -112, -98, 3.3); B(2, 14, -112, -98, 3.3); B(-2, 2, -112, -106.2, 3.3, 2.75); B(-2, 2, -104.4, -98, 3.3, 2.75); cave(-2, 2, -112, -106.2, 2.75, 'z'); cave(-2, 2, -104.4, -98, 2.75, 'z');
stairs(-8, -98 + 5.04, 0, -1, 3.3, 4); stairs(8, -98 + 5.04, 0, -1, 3.3, 4); B(-30, -20, -112, -98, 7); B(20, 30, -112, -98, 7, 0, 0, 'hull'); B(-13.4, -10.4, -99, -98.3, 4.35); B(-5, -2.4, -99, -98.3, 4.35); B(2.4, 5, -99, -98.3, 4.35); B(10.4, 13.4, -99, -98.3, 4.35); bars(-22, -68, 's', [2.2, 3.4, 4.8]); bars(14, -103, 'e', [1.9]); bars(-14, -103, 'w', [1.9]); B(17, 19, -94, -91, 2.2); B(-34, -26, -92, -88, 3.4); B(26, 32, -93, -88, 3.4); windows(20, 30, -112, -98, 4.4, 5, 's'); windows(20, 30, -112, -98, 1.5, 5, 's'); windows(20, 30, -112, -98, 4.4, 6, 'w');
/* the war room: the commander, around a table of light */
office(-14, 14, -125, -114, 9, { s: [[-1, 1, 'd'], [-11, -9, 'd'], [9, 11, 'd'], [-7, -4, 'w'], [4, 7, 'w']] }, 4, 'c'); windows(-14, 14, -125, -114, 5, 9, 's'); windows(-14, 14, -125, -114, 7.1, 9, 's');
prop('holo', 0, 0, -119.2, 1, 1.1); holo(0, 1.75, -119.2, 0, 2.6, 1.3, 3); prop('console', -4.5, 0, -123.5, 2, 1); prop('console', 4.5, 0, -123.5, 2, 1); holo(0, 2.55, -124.64, 0, 3.4, 1.7, 0); holo(-4.5, 2.7, -124.64, 0, 2.6, 1.4, 1); holo(4.5, 2.7, -124.64, 0, 2.6, 1.4, 2); for (const [x, t] of [[-13, 1], [13, 3]]) { prop('servers', x, 0, -117.3, t); prop('servers', x, 0, -120, t); prop('servers', x, 0, -122.7, t); } prop('work', -8.5, 0, -118, 1); prop('chair', -9.8, 0, -118, 1); prop('work', 8.5, 0, -118, 1); prop('chair', 9.8, 0, -118, 3); holo(-8.5, 1.25, -118, -Math.PI / 2, .9, .55, 1); holo(8.5, 1.25, -118, Math.PI / 2, .9, .55, 2);
prop('flood', -16, 0, -71, 1, 1.3, false); prop('flood', 15, 0, -95, 2.5, 1.3, false); prop('crate', -14, 0, -72.5, 0); prop('cube', 14.5, 0, -72.6); prop('barrel', 25.3, 0, -84); prop('barrel', 26, 0, -84.4, 1); prop('generator', -28, 0, -95, 1, 1.5); prop('case', -4, 0, -96, 1, 1.3); prop('aircon', 24.3, 2, -78, 1, 1, false); prop('aircon', -22, 6.5, -77, 0, 1.3); if (SCI.dish) prop('dish', -25, 7, -105, .5); if (SCI.gen) { prop('gen', -33, 0, -90); prop('gen', 32, 0, -82, 1); }
/* the wall around it all */
B(-37.5, -36, -127.5, 78.6, 4.9); B(36, 37.5, -127.5, 78.6, 4.9); B(-36, 36, -127.5, -126, 4.9);
export const BOX = L;

/* cameras: x, height, z on a wall, the way they face, how far they turn to each side, how far down they look */
export const CAMS = [
  [-19.66, 4.6, 60, 1.57, .75], [9, 5, 38.36, 0, .8], 
  [0, 4.2, 11.34, 0, .8, .62], [-24.34, 4.4, 11, -1.57, .7, .5],
  [-24.66, 4.2, -29.5, 1.57, .7], [8.34, 3.7, -43, 1.57, .6], [0, 5.2, -15.34, 3.14, .7],
  [-17.66, 4.8, -74, 1.57, .7], [16.66, 4.4, -78, -1.57, .7], [0, 6.2, -113.66, 0, .8, .5]];
/* laser lines between two walls: heights, and whether they stand still, pulse, or sweep up and down.
   A line at 1.3 is crouched under, one at .45 is jumped over */
export const LASERS = [
  { a: [-3, 77.8], b: [3, 77.8], at: [1.3, 1.6], mode: 'still' },
  { a: [-13, 37], b: [-7, 37], at: [.25, .7, 1.15, 1.6], mode: 'pulse' }, { a: [13, 37], b: [19, 37], at: [.45], mode: 'still' },
  { a: [8.3, 27.2], b: [11.7, 27.2], at: [1.3, 1.6], mode: 'still' }, { a: [-11.7, 9.5], b: [-8.3, 9.5], at: [.3], to: 1.9, mode: 'sweep' },
  { a: [-2.1, -12.5], b: [2.1, -12.5], at: [.45, .6], mode: 'still' },
  { a: [25.4, -41], b: [29.4, -41], at: [.3], to: 1.9, mode: 'sweep' }, { a: [-3, -59], b: [3, -59], at: [.25, .7, 1.15, 1.6], mode: 'pulse' },
  { a: [-2, -101], b: [2, -101], at: [1.3, 1.6], mode: 'still' }];

/* where each part begins, and where you come back to if you die there */
export const PARTS = [
  { name: 'Treeline', z: 126, at: [0, 118], goal: [0, 77] },
  { name: 'Motor pool', z: 76.5, at: [0, 80.5], goal: [-10, 37] },
  { name: 'Bunker', z: 35.5, at: [-10, 40], goal: [0, -6] },
  { name: 'Trenches', z: -15, at: [0, -5], goal: [0, -59] },
  { name: 'Command post', z: -61, at: [0, -55.5], goal: null }];
/* guards: part, kind, x, height, z, facing, then the points they walk between
   g guard · r rusher · m marksman · s sniper · h heavy · c commander */
export const POSTS = [
  [1, 'g', -2, 0, 64.5, 0, [[-2, 64.5], [5, 69], [6.5, 75], [18, 74]]], [1, 'g', -17, 0, 60, .8, [[-17, 60], [-17, 74], [-7.5, 74.5]]], [1, 'g', -11, 3.2, 69, .3], [1, 'g', 18, 0, 52, 0, [[18, 52], [26.5, 52], [26.5, 55.5], [18, 52], [17, 41], [6, 41]]], [1, 'g', -6, 0, 48, .2, [[-6, 48], [-18, 48], [-18, 41], [-6, 41]]], [1, 'r', 11, 3.4, 49, .1], [1, 'g', -31.5, 6.2, 73, .6],
  [2, 'g', -10, 0, 28, 0, [[-10, 28], [-10, 33], [10, 33], [10, 28]]], [2, 'r', -2.5, 0, 12.5, 1.6], [2, 'g', 2.6, 0, 19.5, -1.6], [2, 'g', 10, 0, 16, 1.57, [[10, 16], [10, 4], [-10, 4], [-10, 16]]], [2, 'g', 27, 0, 14, 0, [[26, 14], [26, 31]]], [2, 'g', -17, 5.5, 12, .4], [2, 'r', -14, 0, 16, -1.57], [2, 'g', 4, 0, -.5, 0, [[8, -.5], [-14, -.5], [-24, -4]]], [2, 'h', 0, 0, -1.6, 0], [2, 's', -4.5, 5.5, 5, 0],
  [3, 'g', -12.5, 0, -22.5, 0, [[-12.5, -22.5], [-30, -22.5], [-32.5, -35.5], [-12.5, -35.5]]], [3, 'g', 10.5, 0, -25, 0, [[10.5, -22.5], [20, -22.5], [10.5, -22.5], [10.5, -35.5], [18.5, -35.5]]], [3, 'g', 4, 1.3, -39.5, 0], [3, 'g', -18, 1.3, -30, .2], [3, 'r', -22.5, 0, -40, .3, [[-22.5, -35.5], [-22.5, -48.5], [-2.5, -48.5]]], [3, 'm', -27, 7.5, -52, 0], [3, 'm', 12, 7.5, -52, 0], [3, 'g', 27.4, 0, -40, 0, [[27.4, -47], [27.4, -28]]], [3, 'r', 0, 0, -53, 0], [3, 'h', 23.2, 0, -53, 0, [[23.2, -54], [23.2, -48.5], [10, -48.5]]], [3, 's', -27, 5, -30, .5],
  [4, 'g', -9, 3, -67.5, 0], [4, 'g', 0, 0, -75, 0, [[0, -75], [-14, -75], [-22, -75], [-14, -84], [0, -87]]], [4, 'g', 14, 0, -75, .2, [[14, -75], [14, -78], [19, -78], [21, -79.5], [14, -85]]], [4, 'r', -8, 0, -85, 0], [4, 'r', 9, 0, -86, 0], [4, 'm', 20, 5.5, -75, .2], [4, 'g', -5, 3.3, -100.5, 0], [4, 'g', 5, 3.3, -100.5, 0], [4, 'g', 0, 0, -94, 0, [[-12, -94], [12, -94]]], [4, 'g', -22, 6.5, -70, .2], [4, 'g', -10, 0, -116, 0, [[-10, -116], [-5, -116]]], [4, 'h', 4, 0, -96.4, 0, [[4.5, -96.4], [-2, -96.4]]], [4, 's', 25, 7, -102, .2], [4, 'c', 3, 0, -116, 0, [[3.5, -116], [5, -121], [-5, -121], [-3.5, -116]]],
  /* held back until the commander calls for them */ [9, 'g', -10.5, 0, -112.9, 3.14], [9, 'g', 10.5, 0, -112.9, 3.14], [9, 'r', -9.5, 0, -112.9, 3.14], [9, 'r', 9.5, 0, -112.9, 3.14]];
/* scout drones: part, height, the points they fly between */
export const DRONES = [[1, 4.7, [[-31, 42], [-31, 66], [-31, 46], [-13, 46]]], [3, 5.6, [[-17, -27], [-17, -43], [14, -43], [14, -30]]], [4, 5, [[-32.6, -64], [-32.6, -108]]]];
/* the three jobs in the command post: where you stand to do them */
export const JOBS = { power: [20.5, 0, -74.9], free: [-21, 0, -70.3], dish: [-25, 0, -97] };
/* openings of the war room, shut until two of the jobs are done: x from, x to, from, up to */
export const SHUT = [[-1, 1, 0, 2.4], [-11, -9, 0, 2.4], [9, 11, 0, 2.4], [-7, -4, 1.05, 2.15], [4, 7, 1.05, 2.15]];
/* a warm lamp every few steps along the ceiling of a tunnel */
for (const c of CAVE) { if (c.along === 'room') continue; const X = c.along === 'x', a = X ? c.x0 : c.z0, l = (X ? c.x1 : c.z1) - a, n = Math.max(1, Math.round(l / 6)), m = X ? (c.z0 + c.z1) / 2 : (c.x0 + c.x1) / 2; for (let i = 0; i < n; i++) { const t = a + l * (i + .5) / n, u = X ? .45 : .09, w = X ? .09 : .45, x = X ? t : m, z = X ? m : t; glow(x - u, x + u, z - w, z + w, c.h - .07, c.h + .02, 't'); } }

// The way the trail winds through the hills. The rules run on a straight, flat line; everything drawn is laid along this path, seen from where Kip is.
// Kept to sums of sines so that the shader and the camera work out exactly the same place. No three.js here: the tests use it too.
const TAU = Math.PI * 2, ss = (a, b, v) => { const t = Math.max(0, Math.min(1, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
export const TURNS = [[11, 204, 0], [1.7, 131, 1.9]], HILLS = [[9, 410, 2.2], [.45, 127, .4]]; // [metres to each side, metres from one bend to the next, where it starts]
export const DROP = .0009, DROP_HILLS = .0004; // the horizon falls away a little; less so where there are hills, or a crest would hide too much
export const windy = d => ss(60, 1000, d) * (1 - .22 * ss(1400, 3200, d)); // straight and flat to begin with, all of it by 1 km; then a little wider, so that he can still see far enough at full speed
const w = L => TAU / L;
// a: where Kip is, u: metres ahead of him, k: how much of it
export const side = (a, u, k) => TURNS.reduce((s, [A, L, p]) => { const f = a * w(L) + p; return s + k * A * (Math.sin(f + w(L) * u) - Math.sin(f) - Math.cos(f) * w(L) * u); }, 0); // metres to the right of straight on
export const swing = (a, u, k) => TURNS.reduce((s, [A, L, p]) => { const f = a * w(L) + p; return s + k * A * w(L) * (Math.cos(f + w(L) * u) - Math.cos(f)); }, 0); // how far the trail has turned by then
export const rise = (a, u, k) => HILLS.reduce((s, [A, L, p]) => { const f = a * w(L) + p; return s + k * A * (Math.sin(f + w(L) * u) - Math.sin(f)); }, 0) - (DROP + (DROP_HILLS - DROP) * k) * u * u;
export const steep = (a, k) => HILLS.reduce((s, [A, L, p]) => s + k * A * w(L) * Math.cos(a * w(L) + p), 0); // the slope under his feet
export const crest = (a, k) => ss(.0006, .0024, HILLS.reduce((s, [A, L, p]) => s + k * A * w(L) ** 2 * Math.sin((a + 14) * w(L) + p), 0)) * 1.3; // near the top of a hill the camera rises, to look over it
export const heading = (a, k) => Math.atan(TURNS.reduce((s, [A, L, p]) => s + k * A * w(L) * Math.cos(a * w(L) + p), 0)); // which way he is facing, for the sky
export const terms = a => [...TURNS, ...HILLS].map(([A, L, p]) => [A, w(L), (a * w(L) + p) % TAU]);

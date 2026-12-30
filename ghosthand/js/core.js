/* Shared state, maths and seeded noise. */
import * as THREE from 'three';
export { THREE };
export const V3 = THREE.Vector3, Q4 = THREE.Quaternion, M4 = THREE.Matrix4;
export const v3 = (x = 0, y = 0, z = 0) => new V3(x, y, z);
export const clamp = (x, a = 0, b = 1) => x < a ? a : x > b ? b : x;
export const lerp = (a, b, t) => a + (b - a) * t;
export const sstep = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
export const damp = (a, b, k, dt) => lerp(a, b, 1 - Math.exp(-k * dt));
export const wrap = a => { while (a > Math.PI) a -= Math.PI * 2; while (a < -Math.PI) a += Math.PI * 2; return a; };
export const rand = (a = 1, b) => b === undefined ? Math.random() * a : a + Math.random() * (b - a);
export const pick = a => a[Math.random() * a.length | 0];
/* yaw 0 looks along -z, like a camera */
export const yawTo = (dx, dz) => Math.atan2(-dx, -dz);
export const fwd = (yaw, out = new V3()) => out.set(-Math.sin(yaw), 0, -Math.cos(yaw));

export function rng(s) { return () => { s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
const H = new Float32Array(65536); { const r = rng(77); for (let i = 0; i < 65536; i++) H[i] = r(); }
/* value noise; `p` (a power of two or any integer) makes it tile */
export function noise(x, y, p = 256) {
  const xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi, u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy), m = i => ((i % p) + p) % p;
  const x0 = m(xi), x1 = m(xi + 1), y0 = m(yi) * 256, y1 = m(yi + 1) * 256;
  return lerp(lerp(H[x0 + y0], H[x1 + y0], u), lerp(H[x0 + y1], H[x1 + y1], u), v);
}
export function fbm(x, y, o = 4, p = 256) { let s = 0, a = .5, t = 0; for (let i = 0; i < o; i++) { s += a * noise(x, y, p); t += a; a *= .5; x *= 2; y *= 2; p = Math.min(256, p * 2); } return s / t; }

/* Everything the modules need to tell each other lives here. */
export const G = {
  state: 'load', dt: .016, frame: 0, camZoom: 1, time: 0, real: 0, slow: 1, diff: 1, quality: 2, power: 1, alarm: 0, alarmT: 0, hacked: false,
  shooters: 0, timers: [], after(t, f) { this.timers.push([this.time + t, f]); },
  guards: [], bodies: [], cams: [], lasers: [], drones: [], devices: [], lastKnown: v3(),
  stats: { shots: 0, hits: 0, heads: 0, longest: 0, alarms: 0, melee: 0, kills: 0, t: 0, env: 0 },
  set: { sens: 1, vol: .8, music: .6, quality: 'auto', killcam: true, invert: false },
};
export const DIFF = [
  { name: 'Recruit', see: .6, dmg: .55, aim: .6, shout: 1.8, cool: 30 },
  { name: 'Regular', see: 1, dmg: 1, aim: 1, shout: 1.1, cool: 45 },
  { name: 'Veteran', see: 1.5, dmg: 1.7, aim: 1.45, shout: .6, cool: 60 },
];

// Proves that no stretch of track is a dead end: follows every sequence of moves a person could make (at most one input every .3 s) and checks that one always survives without a single bump.
// Run: node runner/tests/sim.test.js [how many tracks] [first track]
import assert from 'node:assert';
import { Sim, speedAt, LANE, JUMP, G } from '../js/sim.js';

const key = p => [p.lane, p.x.toFixed(1), p.y.toFixed(1), Math.round(p.vy), p.roll.toFixed(1), p.ground, p.wantRoll, p.rest].join();
function solve(seed, metres) {
  const s = new Sim({ seed, tutorial: seed % 2 === 0 }); s.p.rest = 0; let states = [s.p], narrow = 1e9;
  while (s.dist < metres) {
    const next = new Map(), d = s.dist;
    for (const from of states) for (const act of from.rest ? [''] : ['', 'left', 'right', 'jump', 'duck']) {
      s.p = { ...from, rest: act ? 2 : Math.max(0, from.rest - 1) }; s.dead = ''; s.ev.length = 0; if (act) s[act]();
      let z = d, ok = true; for (let i = 0; i < 12 && ok; i++) { const z1 = z + speedAt(z) / 120; ok = !s.move(1 / 120, z, z1); z = z1; }
      s.dist = d; s.end = z; if (ok) next.set(key(s.p), s.p);
    }
    if (!next.size) return { seed, stuckAt: d, near: s.obs.filter(o => Math.abs(o.z - d) < 40) };
    states = [...next.values()]; narrow = Math.min(narrow, states.length); s.dist = s.end;
    s.obs = s.obs.filter(o => s.front(o) + o.len > s.dist - 14); s.gen();
  }
  return { seed, ok: true, narrow };
}
const N = +process.argv[2] || 3, FIRST = +process.argv[3] || 1;
for (let i = FIRST; i < FIRST + N; i++) { const r = solve(i * 7919 + i, 4000); assert(r.ok, 'dead end: ' + JSON.stringify(r)); console.log('solvable', r); }

const blank = () => { const s = new Sim({ seed: 1 }); s.obs = []; s.items = []; s.cursor = 1e9; return s; };
const run = (s, t) => { for (let i = 0; i < t * 60; i++) s.step(1 / 60); return s; };
{ const s = blank(); s.hurdle(0, 20); run(s, 3); assert.equal(s.dead, 'crash'); }
{ const s = blank(); s.hurdle(0, 20); run(s, 1.25); s.jump(); run(s, 1); assert.equal(s.dead, ''); assert.equal(s.stats.jumps, 1); }
{ const s = blank(); s.gate(0, 20); run(s, 1.3); s.duck(); run(s, 1); assert.equal(s.dead, ''); }
{ const s = blank(); s.wreck(0, 25, 2, true); run(s, 2.2); assert(s.p.onTop); run(s, 2); assert.equal(s.p.y, 0); assert.equal(s.dead, ''); }
{ const s = blank(); s.wreck(1, 5, 4); run(s, .8); s.right(); run(s, .5); assert.equal(s.p.lane, 0); assert(s.p.chase > 0); assert.equal(s.dead, ''); run(s, .3); s.right(); run(s, .4); assert.equal(s.dead, 'caught'); }
{ const s = blank(); s.hurdle(0, 20); s.on.shield = 9; run(s, 3); assert.equal(s.dead, ''); assert.equal(s.on.shield, 0); }
{ const s = blank(); s.hurdle(0, 20); run(s, 3); s.revive(); run(s, 1); assert.equal(s.dead, ''); }
{ const s = blank(); s.item('coin', 1, 20, .85); s.on.magnet = 9; run(s, 3); assert.equal(s.coins, 1); }
{ const s = blank(); s.item('glider', 0, 10, 1.2); s.wreck(0, 60, 3); run(s, 3); assert(s.p.y > 8); assert(s.items.length > 5 || s.coins > 5); run(s, 22); assert.equal(s.p.y, 0); assert.equal(s.dead, ''); }
{ const s = blank(); s.raiders(0, 40, 1); run(s, 6); assert.equal(s.dead, 'crash'); }
{ const s = blank(); s.car(0, 20); run(s, 3); assert.equal(s.dead, 'crash'); }
{ const s = blank(); s.car(0, 20); run(s, 1.15); s.jump(); let top = 0; for (let i = 0; i < 90; i++) { s.step(1 / 60); if (s.p.ground) top = Math.max(top, s.p.y); } assert.equal(s.dead, ''); assert(top > 1.2, 'landed on the car'); assert.equal(s.p.y, 0); }
{ const s = blank(), t = blank(); s.on.skates = 9; s.hurdle(0, 25); run(s, 2.5); run(t, 2.5); assert.equal(s.dead, ''); assert(!s.obs.length || s.dist > t.dist + 4, 'skates are faster'); assert(s.ev.some(e => e[0] === 'smash'), 'skates knock a barrier away'); }
{ const s = blank(); assert(JUMP * JUMP / 2 / G < 2.5, 'cannot jump onto a truck without boots'); s.steer(-1); s.steer(-1); run(s, 1); assert.equal(s.p.x, -LANE); }
{ const s = blank(); s.slider('hurdle', -1, 0, 60); assert.equal(s.shift(s.obs[0]), -1); s.dist = 60 - s.obs[0].v * .6; assert.equal(s.shift(s.obs[0]), 0); }
{ const s = blank(); s.add('hole', 0, 20, 6.6); run(s, 3); assert.equal(s.dead, 'fell'); }
{ const s = blank(); s.add('hole', 0, 20, 6.6); run(s, 1.4); s.jump(); run(s, 1.2); assert.equal(s.dead, ''); }
{ const s = blank(); s.add('hole', 0, 20, 6.6); s.on.shield = 9; run(s, 3); assert.equal(s.dead, ''); assert.equal(s.on.shield, 0); }
{ const s = blank(); s.add('hole', 1, 20, 6.6); run(s, 3); assert.equal(s.dead, ''); }
{ const s = blank(); s.on.skates = 9; s.add('hurdle', 0, 25, .4, { tree: 1 }); run(s, 3); assert.equal(s.dead, 'crash', 'skates do not knock a tree away'); }
{ const s = blank(); s.scenes = [{ k: 'tunnel', z: 120, len: 100 }]; s.item('glider', 0, 10, 1.2); let low = 9; for (let i = 0; i < 900; i++) { s.step(1 / 60); if (s.dist > 121 && s.dist < 219) low = Math.max(low === 9 ? 0 : low, s.p.y); } assert(low < 4.4, 'flies low through a tunnel: ' + low); }
{ const seen = {}; for (let q = 1; q < 40; q++) { const s = new Sim({ seed: q * 31 }); let first = 0; while (s.dist < 3300) { s.dist += 40; s.obs = []; s.items = []; s.gen(); } for (const c of s.scenes) { seen[c.k] = (seen[c.k] || 0) + 1; first ||= c.z; assert(c.k === 'tree' || Math.floor(c.z / 480) === Math.floor((c.z + c.len + 20) / 480) && Math.floor(c.z / 480) % 3 !== 1, 'a scene runs into the next stretch'); } assert(first > 540); } assert(seen.tree && seen.bridge && seen.tunnel); console.log('scenes', seen); }
{ let a = 0; for (let d = 0; d < 6000; d += 100) { assert(speedAt(d) > a); a = speedAt(d); } }
console.log('all rules hold');
// bends and hills are only drawn, but they must never hide what is coming: something knee-high shows at least 1.7 s ahead
import { rise, side, windy, crest, steep } from '../js/way.js';
assert.equal(windy(50), 0); for (let a = 0; a < 6000; a += 25) { const k = windy(a), v = speedAt(a), y0 = 3.75 + rise(a, -6, k) + crest(a, k), D = v * 1.7, y1 = rise(a, D, k) + .6; assert(Math.abs(steep(a, k)) < .17); for (let u = 0; u < D; u += 1.5) { assert(y0 + (y1 - y0) * (u + 6) / (D + 6) > rise(a, u, k), 'a hill hides the trail at ' + a);} }
for (let a = 0; a < 8000; a += 25) { const k = windy(a), D = speedAt(a) * 1.3; for (let u = 0; u < D; u += 1.5) assert(Math.abs(side(a, u, k) - side(a, D, k) * (u + 6) / (D + 6)) < 3.6, 'a bend hides the trail at ' + a); } // trunks stand 6.5 m out: the next 1.3 s are never behind them
console.log('nothing hides behind a hill or a bend');

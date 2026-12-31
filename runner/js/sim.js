// Game rules only: no drawing, no DOM. Distances are metres along the track, lanes are -1, 0, 1.
export const LANE = 2.4, TOP = 3, CAR = 1.5, WL = 12, RAMP = 5.5, G = 40, JUMP = 13.6, BOOT_JUMP = 18.2, ROLL = .62, SKY = 8.6, AHEAD = 185, PLANK = 2.2, STRETCH = 480;
export const POWERS = ['magnet', 'boots', 'double', 'glider', 'shield', 'skates'];
export const powerTime = (k, lv) => k === 'glider' ? 190 + 45 * lv : k === 'shield' ? 14 + 5 * lv : 8 + 2.5 * lv; // glider is in metres, the rest in seconds
export const speedAt = d => 13 + 21 * (1 - Math.exp(-((Math.max(0, d) / 1900) ** 1.2))); // 13 m/s at the start, 17 at 500 m, 21 at 1 km, 27 at 2 km, never past 34
export const hardAt = d => Math.max(0, Math.min(1, (d - 150) / 2050)); // how mean the patterns are: 0 at the start, 1 from 2.2 km
const wildAt = d => Math.max(0, Math.min(1, (d - 2200) / 2300)); // after that the breathers shrink too

export function rng(seed) { // mulberry32
  let a = seed >>> 0;
  return () => { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
}

const LOW = 3; // how high he flies inside a tunnel
const HALF = 1.25; // how close (sideways) the monkey's centre can be to a lane's centre before touching what stands in it
const newPlayer = () => ({ lane: 0, x: 0, y: 0, vy: 0, roll: 0, ground: true, air: 0, wantJump: 0, wantRoll: false, chase: 0, woke: 7, safe: 0, onTop: false });

export class Sim {
  constructor({ seed = Date.now(), up = {}, mult = 1, tutorial = false } = {}) {
    this.r = rng(seed); this.up = up; this.mult = mult;
    this.dist = 0; this.score = 0; this.coins = 0; this.gold = 0; this.time = 0;
    this.p = newPlayer(); this.dead = ''; this.ev = [];
    this.on = { magnet: 0, boots: 0, double: 0, glider: 0, shield: 0, skates: 0 }; this.skate = 0; this.max = { ...this.on };
    this.stats = { jumps: 0, rolls: 0, powers: 0, roof: 0, raiders: 0 };
    this.obs = []; this.items = []; this.id = 1; this.cursor = 48; this.clear = null; this.last = -1;
    this.scenes = []; this.staged = 0; this.stageAt = 70 + this.r() * 90; this.big = 0; this.nextPower = 170; this.nextGold = 500 + this.r() * 500; this.tutorial = tutorial;
    if (tutorial) this.lesson();
    this.gen();
  }
  emit(t, d) { this.ev.push([t, d]); }

  // ---------- track ----------
  add(k, l, z, len, o = {}) {
    const c = this.clear;
    if (c && z - (o.ramp || 0) < c[1] && z + len + (k === 'raider' ? 42 : 0) > c[0]) return;
    this.obs.push({ id: this.id++, k, l, z, len, ramp: 0, ...o });
  }
  hurdle(l, z) { this.add('hurdle', l, z, .4); }
  gate(l, z) { this.add('gate', l, z, .4); }
  slider(k, from, l, z) { this.add(k, l, z, .4, { from, v: speedAt(z) }); } // starts in one lane and cuts across to another as you close in
  wall(z, k) { for (const l of [-1, 0, 1]) k === 'hurdle' ? this.hurdle(l, z) : this.gate(l, z); }
  wreck(l, z, n, ramp) { this.add('wreck', l, z, n * WL, { n, h: TOP, ramp: ramp ? RAMP : 0, tint: this.r() * 4 | 0 }); }
  car(l, z) { this.add('car', l, z, 4.6, { h: CAR, v: this.r() * 4 | 0, flip: this.r() < .5 }); } // low enough to jump on
  raiders(l, z, n) { for (let i = 0; i < n + 1; i++) { const big = this.r() < .3; this.add('raider', l, z + i * 10.5, big ? 5.8 : 4.6, { h: big ? TOP : CAR, v: big ? 4 : this.r() * 4 | 0 }); } }
  item(k, l, z, y) { this.items.push({ id: this.id++, k, x: l * LANE, y, z }); }
  row(l, z0, z1, y = .85) { const s = Math.max(2, speedAt(z0) * .115); for (let z = z0; z <= z1; z += s) this.item('coin', l, z, y); }
  arc(l, z) { // scrap on the ground before and after a jump: the gap shows where to take off and where he lands
    const v = speedAt(z), s = Math.max(1.6, v * .075), at = [0, 1, 2].map(i => z - v * .42 - i * s).concat([0, 1, 2, 3].map(i => z + v * .46 + i * s));
    for (const q of at) if (!this.items.some(i => i.k === 'coin' && i.x === l * LANE && Math.abs(i.z - q) < 1)) this.item('coin', l, q, .85);
  }
  slope(l, z) { for (let i = 1; i <= 2; i++) this.item('coin', l, z - RAMP + RAMP * i / 2.4, .85 + TOP * i / 2.4); }
  lesson() {
    let z = 44;
    this.row(0, 16, 32);
    for (const l of [-1, 0, 1]) this.hurdle(l, z); this.arc(0, z);
    z += 30; for (const l of [-1, 0, 1]) this.gate(l, z); this.row(0, z - 6, z + 8, .5);
    z += 28; this.wreck(0, z, 1); this.wreck(-1, z, 1); this.row(1, z, z + WL);
    this.cursor = z + WL + 24;
  }
  // ---------- big moments: one in every stretch of forest after the first ----------
  stage(n) {
    const z = this.cursor, v = speedAt(z), hard = hardAt(z), r = this.r, left = (n + 1) * STRETCH - z, id = this.id++, k = n % 3 === 1 || left < 170 ? 'tree' : ['bridge', 'tunnel'][this.big++ % 2]; let S;
    if (k === 'tree') { // it comes down right across the trail: over it or under it
      const at = z + v * 1.1, over = r() < .6; S = { id, k, z: at, len: .4, side: r() < .5 ? -1 : 1, over }; for (const l of [-1, 0, 1]) this.add(over ? 'hurdle' : 'gate', l, at, .4, { tree: id }); const l = (r() * 3 | 0) - 1; if (over) this.arc(l, at); else this.row(l, at - 5, at + 5, .5); this.cursor = at + v * .8;
    } else if (k === 'bridge') { // planks give way ahead of him, and everything he has crossed falls in behind him
      const N = Math.ceil((42 + v * 2) / PLANK), len = N * PLANK, z0 = z + 10; S = { id, k, z: z0, len }; let q = 5, last = 9; const hole = (l, i, m) => this.add('hole', l, z0 + i * PLANK, m * PLANK, { bridge: id, i });
      while (q < N - 3 - v * 1.1 / PLANK) { const [a, b, c] = this.mix(), all = r() < hard * .4, two = all || r() < .15 + hard * .65, m = all ? 2 : 3; hole(a, q, m); if (two) hole(b, q, m); if (all) hole(c, q, m); else if (Math.abs(last - q) > 2) this.row(c, z0 + (q - 1) * PLANK, z0 + (q + m + .5) * PLANK); last = q; q += m + Math.ceil(v * (1.15 - .4 * hard) / PLANK); }
      this.cursor = z0 + len + v * 2.6; // time to look back at it going
    } else { // dark but for its headlamps and a few failing lights
      const len = 104, z0 = z + 10, gap = v * (1.35 - .5 * hard); S = { id, k, z: z0, len }; for (let q = z0 + 16; q < z0 + len - 10; q += gap) { const [a, b, c] = this.mix(), put = l => r() < .4 ? this.car(l, q) : this.hurdle(l, q); put(a); if (r() < .25 + hard * .6) put(b); if (r() < hard * .3) this.hurdle(c, q); else this.row(c, q - 2, q + 5); }
      this.cursor = z0 + len + 8; if (this.on.glider > 0) for (const i of this.items) if (i.y > 6 && i.z > z0 - 12 && i.z < z0 + len + 4) i.y = LOW + .85;
    }
    this.scenes.push(S);
  }
  roof(d, a = 0, b = 0) { return this.scenes.find(s => s.k === 'tunnel' && d > s.z - a && d < s.z + s.len + b); } // is he in a tunnel, or within a metres of one?
  mix() { // the three lanes in random order
    const a = [-1, 0, 1]; for (let i = 2; i; i--) { const j = this.r() * (i + 1) | 0;[a[i], a[j]] = [a[j], a[i]]; } return a;
  }
  shift(o, d = this.dist) { // where a barrier stands sideways, in lanes. Always settled .65 s before you reach it
    if (o.from === undefined) return o.l; const k = Math.max(0, Math.min(1, (1.15 - (o.z - d) / o.v) / .5)); return o.from + (o.l - o.from) * k * k * (3 - 2 * k);
  }
  small(l, z, coins) { // one thing to jump or duck
    if (this.r() < .55) { this.hurdle(l, z); if (coins) this.arc(l, z); }
    else { this.gate(l, z); if (coins) this.row(l, z - 5, z + 5, .5); }
  }
  pattern(z, v, hard, wild) {
    const r = this.r, [a, b, c] = this.mix();
    const list = [
      () => { // coin trail that wanders between lanes
        let q = z, l = b === 0 ? a : 0; const seg = v * .7;
        for (let i = 0; i < 3; i++) { this.row(l, q, q + seg - 2); if (r() < .5 + hard * .5) this.small(l === 0 ? a || c : 0, q + seg * .6); if (r() < hard * .7) this.small(l, q + seg * .75); q += seg + v * .15; l = l === 0 ? (r() < .5 ? -1 : 1) : 0; }
        return q - z;
      },
      () => { // rows to jump or duck
        const n = 1 + (r() * (1.5 + 1.6 * hard) | 0), gap = v * (1.45 - .55 * hard); let q = z;
        for (let i = 0; i < n; i++, q += gap) { this.small(a, q, true); if (r() < .5 + hard * .5) this.small(b, q); if (r() < hard) this.small(c, q); }
        return q - gap - z + 1;
      },
      () => { // two lanes shut
        const n = 1 + (r() * 2 | 0); this.wreck(a, z, n); this.wreck(b, z + r() * 5, n);
        const len = n * WL + 5; this.row(c, z, z + len - 2);
        if (r() < hard) this.small(c, z + len * .35); if (r() < hard && len > v * 1.1) this.small(c, z + len * .35 + v * .8);
        return len;
      },
      () => { // a ramp to the roofs
        const n = 2 + (r() * 2 | 0), len = n * WL;
        if (r() < .25 + hard * .4) { // no ramp: hop on the cars, then up onto the roofs
          const m = v > 24 ? 3 : 2, e = z + m * 4.9 + 1; for (let i = 0; i < m; i++) this.car(a, z + i * 4.9); this.row(a, z + 1.5, e - 2, CAR + .85); this.wreck(a, e, n); this.row(a, e + 3, e + len - 2, TOP + .85); this.wreck(b, e, n - 1); this.small(c, e + len * .4);
          return e + len - z;
        }
        this.wreck(a, z + RAMP, n, true); this.slope(a, z + RAMP); this.row(a, z + RAMP + 1, z + RAMP + len - 2, TOP + .85);
        this.wreck(b, z + RAMP + 3, n - 1); this.small(c, z + RAMP + len * .6);
        return RAMP + len;
      },
      () => { // slalom
        const k = 2 + (r() * (1 + 1.5 * hard) | 0); let q = z, free = c;
        for (let i = 0; i < k; i++) {
          for (const l of [-1, 0, 1]) if (l !== free) this.wreck(l, q, 1);
          this.row(free, q, q + WL - 1); q += WL + v * (1.15 - .3 * hard);
          free = free === 0 ? (r() < .5 ? -1 : 1) : 0;
        }
        return q - z - v * (1.15 - .3 * hard);
      },
      () => { // something is coming the other way
        const n = 2 + (r() * 2 | 0), t = z + 12, len = 54 + n * WL; this.raiders(a, t, n);
        if (r() < hard * .8) this.raiders(b, t + 4, n); else this.row(b, z + 4, z + 26);
        this.row(c, z + 2, z + 18); this.small(c, z + 24 + v * .5, true); if (len > 24 + v * 1.9) this.small(c, z + 24 + v * 1.8, r() < .5);
        return len + 4;
      },
      () => { // hop from roof to roof
        const s = a === 0 ? b : a, o = -s, q = z + RAMP;
        this.wreck(s, q, 2, true); this.slope(s, q); this.row(s, q + 1, q + 13, TOP + .85);
        this.wreck(0, q + 8, 4); this.row(0, q + 20, q + 36, TOP + .85);
        this.wreck(o, q + 36, 2); this.row(o, q + 43, q + 57, TOP + .85);
        this.small(o, q + 10); this.small(s, q + 24 + v * .9, true);
        return RAMP + 60;
      },
      () => { // all lanes shut, one has a ramp
        const n = 2 + (r() * 2 | 0); this.row(a, z - 2, z + 4);
        for (const l of [-1, 0, 1]) this.wreck(l, z + 6 + RAMP + (l === a ? 0 : 2), n, l === a);
        this.slope(a, z + 6 + RAMP); const t = z + 6 + RAMP; this.row(a, t + 1, t + 12, TOP + .85); this.row(a === 0 ? b : 0, t + 16, t + n * WL - 2, TOP + .85);
        return 8 + RAMP + n * WL;
      },
      () => { // a graveyard of cars: weave through or hop over them
        const n = 2 + (r() * (1.5 + 2 * hard) | 0), gap = 4.6 + v * (1.15 - .35 * hard); let q = z;
        for (let i = 0; i < n; i++, q += gap) { const [d, e, f] = this.mix(); this.car(d, q); if (r() < .5 + hard * .5) this.car(e, q + r() * 2); if (r() < hard * .55) this.car(f, q); else if (r() < .5) this.row(f, q, q + 5); if (r() < .5) this.row(d, q + 1.2, q + 3.6, CAR + .85); }
        return q - gap - z + 5;
      },
      () => { // barriers that change lane at the last moment
        const n = 1 + (r() * (1 + 2 * hard) | 0), gap = v * (1.5 - .5 * hard - .1 * wild); let q = z + 6;
        for (let i = 0; i < n; i++, q += gap) { const [d, e, f] = this.mix(); this.row(e, q - v * .9, q - v * .3); this.slider(r() < .6 ? 'hurdle' : 'gate', d, e, q); this.small(f, q); if (r() < hard * .5) this.small(d, q + v * .3); }
        return q - gap - z + 1;
      },
      () => { // walls right across: jump and roll in quick turn
        const n = 2 + (r() * (.6 + 1.2 * hard + wild) | 0), gap = v * (1.15 - .33 * hard - .07 * wild); let q = z, k = r() < .5;
        for (let i = 0; i < n; i++, q += gap) { this.wall(q, k ? 'hurdle' : 'gate'); if (k) this.arc(b, q); else this.row(b, q - 4, q + 4, .5); k = r() < .75 ? !k : k; }
        return q - gap - z + 1;
      },
    ];
    const w = [1.1 - .7 * hard, 1.8, 1.4 - .5 * hard, 1.3, .3 + hard, .5 + 1.2 * hard, .3 + hard, .2 + .7 * hard, 1.3, z > 450 ? .6 + 1.1 * hard : 0, z > 930 ? .4 + 1.1 * hard : 0]; // sliding barriers join in level 2, walls in level 3
    if (this.last >= 0) w[this.last] *= .25;
    let t = r() * w.reduce((x, y) => x + y), i = 0; while ((t -= w[i]) > 0 && i < w.length - 1) i++;
    this.last = i; return list[i]();
  }
  gen() {
    while (this.cursor < this.dist + AHEAD) {
      { const n = Math.floor(this.cursor / STRETCH); if (n > this.staged && this.cursor - n * STRETCH > this.stageAt && !(this.clear && this.clear[1] > this.cursor - 10 && this.clear[0] < this.cursor + 130)) { this.staged = n; this.stageAt = 70 + this.r() * 90; this.stage(n); continue; } }
      const z = this.cursor, v = speedAt(z), hard = hardAt(z), wild = wildAt(z), end = z + this.pattern(z, v, hard, wild), gap = Math.max(14, v * (1.25 - .55 * hard - .15 * wild)), l = (this.r() * 3 | 0) - 1;
      if (end > this.nextPower) { this.item(POWERS[this.r() * POWERS.length | 0], l, end + gap * .5, 1.2); this.nextPower = end + 230 + 90 * hard + this.r() * 180; }
      else if (end > this.nextGold) { this.item('gold', l, end + gap * .5, 1.2); this.nextGold = end + 700 + this.r() * 700; }
      this.cursor = end + gap;
    }
  }
  front(o, d = this.dist) { return o.k === 'raider' ? o.z + Math.min(40, (o.z - d) * .6) : o.z; } // raiders wait, then drive at you

  // ---------- input ----------
  left() { this.steer(-1); }
  right() { this.steer(1); }
  steer(s) { const p = this.p, l = p.lane + s; if (this.dead) return; if (l < -1 || l > 1) { this.emit('edge', s); return; } p.lane = l; this.emit('steer', s); }
  jump() { this.p.wantJump = .16; }
  duck() { const p = this.p; if (this.on.glider > 0) return; p.wantJump = 0; if (p.ground) { p.roll = ROLL; this.stats.rolls++; this.emit('roll'); } else { p.vy = Math.min(p.vy, -26); p.wantRoll = true; } }

  // ---------- motion ----------
  height(o, d) { const f = this.front(o, d); if (d < f) return d > f - o.ramp ? TOP * (d - f + o.ramp) / o.ramp : 0; if (d > f + o.len) return 0; if (o.h !== CAR) return o.h;
    const t = (d - f) / o.len; return CAR - (t < .36 ? (.36 - t) / .36 : t > .72 ? (t - .72) / .28 : 0) * .6; } // cars: up over the bonnet, along the roof, down the boot
  floor(p, d) {
    let h = 0;
    for (const o of this.obs) if (o.h && Math.abs(p.x - o.l * LANE) < 1.35) { const t = this.height(o, d); if (t > h && t <= p.y + .5) h = t; }
    return h;
  }
  move(dt, d0, d1) { // moves this.p from distance d0 to d1; returns '', 'bump', 'trip' or 'crash'
    const p = this.p, boots = this.on.boots > 0, tx = p.lane * LANE, sx = LANE / (.19 - .06 * Math.min(1, (d1 - d0) / dt / 28)) * dt;
    p.x += Math.max(-sx, Math.min(sx, tx - p.x));
    p.wantJump -= dt; p.safe -= dt; p.chase -= dt; if (p.roll > 0) p.roll -= dt;
    if (this.on.glider > 0) { p.y += ((this.roof(d1, 44) ? LOW : SKY) - p.y) * Math.min(1, dt * 3.2); p.vy = 0; p.ground = p.onTop = false; p.roll = 0; return ''; }
    if (p.wantJump > 0 && (p.ground || p.air < .07 && p.vy <= 0)) { p.vy = boots ? BOOT_JUMP : JUMP; p.ground = false; p.air = 1; p.roll = 0; p.wantJump = 0; p.wantRoll = false; this.stats.jumps++; this.emit('jump'); }
    const f = this.floor(p, d1);
    if (p.ground) { if (f >= p.y - .3) p.y = f; else { p.ground = false; p.air = 0; p.vy = 0; } }
    if (!p.ground) {
      p.air += dt; p.vy = Math.max(p.vy - G * dt, p.wantRoll ? -30 : p.float ? -8 : -24); p.y += p.vy * dt;
      if (p.y <= f && p.vy <= 0) { p.y = f; p.vy = 0; p.ground = true; p.float = false; this.emit('land'); if (p.wantRoll) { p.wantRoll = false; p.roll = ROLL; this.stats.rolls++; this.emit('roll'); } }
    }
    p.onTop = p.ground && p.y > .8;
    if (p.safe > 0) return '';
    const tall = p.roll > 0 ? .8 : 1.65;
    for (const o of this.obs) {
      if (o.gone === p || o.k === 'hurdle' && this.on.skates > 0 && !o.tree) continue; // skates knock these away, see step
      const f1 = this.front(o, d1), f0 = this.front(o, d0), dx = p.x - o.l * LANE;
      if (o.k === 'hole') { if (p.ground && p.y < .1 && d1 > o.z + .6 && d1 < o.z + o.len - .5 && Math.abs(dx) < 1.02) { this.hit = o; return 'crash'; } continue; }
      if (d1 < f1 - o.ramp - .3 || d1 > f1 + o.len || Math.abs(dx) >= HALF) continue;
      if (o.k === 'hurdle' ? p.y > .82 : o.k === 'gate' ? p.y + tall < 1.2 || p.y > 3 : p.y > Math.max(this.height(o, d1), d1 > f1 - .3 && d1 < f1 && !o.ramp ? (o.h === CAR ? .9 : TOP) : 0) - .5) continue;
      const side = Math.sign(dx) || 1, moving = Math.abs(p.x - p.lane * LANE) > .01, head = d0 < f0 - o.ramp - .3 || o.k === 'hurdle' || o.k === 'gate';
      if (head && !(moving && Math.abs(dx) > .8)) { this.hit = o; return 'crash'; }
      if (o.k === 'hurdle' || o.k === 'gate') { o.gone = p; return 'trip'; }
      if (p.lane !== o.l) { p.x = o.l * LANE + side * HALF; if (head) { o.gone = p; } return 'trip'; } // was already leaving
      p.lane = o.l + side; if (p.lane < -1 || p.lane > 1) { p.lane = o.l; this.hit = o; return 'crash'; }
      p.x = o.l * LANE + side * HALF; return 'bump';
    }
    return '';
  }
  step(dt) {
    if (this.dead) return;
    for (let left = dt; left > 1e-6 && !this.dead; left -= 1 / 120) this.tick(Math.min(left, 1 / 120));
    const back = this.dist - 14;
    this.obs = this.obs.filter(o => { const alive = this.front(o) + o.len > back; if (!alive && o.k === 'raider') this.stats.raiders++; return alive; });
    this.items = this.items.filter(i => !i.got && i.z > back); this.scenes = this.scenes.filter(s => s.z + s.len > back - 40);
    this.gen();
  }
  tick(dt) {
    const p = this.p, on = this.on, d0 = this.dist, v0 = speedAt(d0), v = v0 * (on.glider > 0 ? 1.35 : 1) + this.skate * Math.min(v0 * .25, 5.5), d1 = this.dist = d0 + v * dt;
    this.skate += ((on.skates > 0 && !(on.glider > 0) ? 1 : 0) - this.skate) * Math.min(1, dt * 3); // up to skating speed and back down again
    this.time += dt; this.speed = v; this.score += v * dt * this.mult * (on.double > 0 ? 2 : 1);
    if (on.skates > 0) { const hit = this.obs.filter(o => o.k === 'hurdle' && !o.tree && o.z > d0 - .5 && o.z < d1 + .5 && Math.abs(this.shift(o) * LANE - p.x) < 1.35 && p.y < .82); if (hit.length) { this.obs = this.obs.filter(o => !hit.includes(o)); this.emit('smash', hit); } }
    for (const k in on) if (on[k] > 0) { on[k] -= k === 'glider' ? v * dt : dt; if (on[k] <= 0) { on[k] = 0; if (k === 'glider') p.float = true; this.emit('end', k); } }
    const res = this.move(dt, d0, d1);
    if (p.onTop) this.stats.roof += v * dt;
    for (const s of this.scenes) if (s.k === 'bridge' && d0 < s.z + s.len && d1 >= s.z + s.len) { p.chase = 0; this.emit('across', s); } // it cannot follow him over
    if (res === 'crash') this.crash(this.hit.k === 'hole' ? 'fell' : 'crash'); else if (res) { this.emit(res); if (p.chase > 0 && p.chase < p.woke - .4) this.crash('caught'); else p.chase = p.woke = 7 + 5 * hardAt(d1); }
    for (const i of this.items) {
      const dz = i.z - d1; if (dz > 12 || i.got) continue;
      if (on.magnet > 0 && i.k === 'coin' && dz > -2 && dz < 10 && Math.abs(i.y - p.y - .8) < 5) i.pull = true;
      if (i.pull) { const s = Math.min(1, dt * 11); i.x += (p.x - i.x) * s; i.y += (p.y + .8 - i.y) * s; i.z += (d1 + 1 - i.z) * s; }
      if (Math.abs(dz) < .8 && Math.abs(i.x - p.x) < 1 && Math.abs(i.y - p.y - (p.roll > 0 ? .5 : .85)) < 1.15) { i.got = true; this.take(i); }
    }
  }
  take(i) {
    if (i.k === 'coin') { this.coins++; this.score += 2 * this.mult; return this.emit('coin', i); }
    if (i.k === 'gold') { this.gold++; return this.emit('gold', i); }
    const t = powerTime(i.k, this.up[i.k] || 0); this.on[i.k] = this.max[i.k] = t; this.stats.powers++; this.emit('power', i.k);
    if (i.k === 'glider') {
      const d = this.dist, e = d + t, v = speedAt(e); this.p.roll = 0; this.clear = [e - 6, e + v * 2.6];
      const [c0, c1] = this.clear; this.obs = this.obs.filter(o => o.z - o.ramp > c1 || o.z + o.len + (o.k === 'raider' ? 42 : 0) < c0);
      let l = this.p.lane; for (let z = d + 26; z < e - 8; z += 26) { this.row(l, z, z + 20, (this.roof(z, 24, 4) ? LOW : SKY) + .85); l = l === 0 ? (this.r() < .5 ? -1 : 1) : 0; }
    }
  }
  crash(why = 'crash') {
    if (this.on.shield > 0 && why === 'fell') { this.on.shield = 0; const h = this.hit, p = this.p; p.safe = .7; p.vy = JUMP; p.ground = false; p.air = 1; this.obs = this.obs.filter(o => !(o.k === 'hole' && o.bridge === h.bridge && o.i === h.i)); this.emit('jump'); return; } // it breaks his fall and he springs off it
    if (this.on.shield > 0) { this.on.shield = 0; this.p.safe = 1.2; this.p.chase = 0; const d = this.dist, e = d + this.speed * 1.5; this.emit('smash', this.sweep(d - 1, e)); return; }
    this.dead = why; this.emit('dead', why);
  }
  sweep(a, b) { const out = this.obs.filter(o => this.front(o) - o.ramp < b && this.front(o) + o.len > a); this.obs = this.obs.filter(o => !out.includes(o)); return out; }
  revive() { const out = this.sweep(this.dist - 4, this.dist + this.speed * 2.6), p = this.p; Object.assign(p, newPlayer(), { lane: p.lane, x: p.lane * LANE, safe: 2 }); this.dead = ''; this.emit('smash', out); }
}

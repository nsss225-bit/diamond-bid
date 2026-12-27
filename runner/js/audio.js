// Every sound is made here: no audio files.
let A, out, fx, mu, noiseB, step = 0, nextT = 0, on = false, run = 0;
export const vol = { fx: true, music: true };
export function wake() { if (!A) { try { A = new (window.AudioContext || window.webkitAudioContext)(); } catch { return; } out = A.createDynamicsCompressor(); out.connect(A.destination); fx = A.createGain(); mu = A.createGain(); fx.connect(out); mu.connect(out); noiseB = A.createBuffer(1, A.sampleRate, A.sampleRate); const d = noiseB.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; setVol(); setInterval(tick, 60); } if (A.state !== 'running') A.resume().catch(() => {}); }
export function setVol() { if (A) { fx.gain.value = vol.fx ? .55 : 0; mu.gain.value = vol.music ? .3 : 0; } }
function tone(f, t, d, { to, type = 'sine', g = .3, dest = fx, a = .005 } = {}) { const o = A.createOscillator(), e = A.createGain(); o.type = type; o.frequency.setValueAtTime(f, t); if (to) o.frequency.exponentialRampToValueAtTime(to, t + d); e.gain.setValueAtTime(0, t); e.gain.linearRampToValueAtTime(g, t + a); e.gain.exponentialRampToValueAtTime(.0008, t + d); o.connect(e).connect(dest); o.start(t); o.stop(t + d + .02); }
function hiss(t, d, f, { to, q = 1, g = .3, type = 'bandpass', dest = fx } = {}) { const s = A.createBufferSource(), b = A.createBiquadFilter(), e = A.createGain(); s.buffer = noiseB; b.type = type; b.Q.value = q; b.frequency.setValueAtTime(f, t); if (to) b.frequency.exponentialRampToValueAtTime(to, t + d); e.gain.setValueAtTime(g, t); e.gain.exponentialRampToValueAtTime(.0008, t + d); s.connect(b).connect(e).connect(dest); s.start(t, Math.random() * .5); s.stop(t + d); }
let ladder = 0, lastCoin = 0;
const S = {
  coin(t) { ladder = t - lastCoin < .45 ? Math.min(ladder + 1, 14) : 0; lastCoin = t; const f = 880 * 2 ** ([0, 2, 4, 7, 9][ladder % 5] / 12 + (ladder / 5 | 0) * .5); tone(f, t, .12, { type: 'triangle', g: .2 }); tone(f * 1.5, t + .045, .2, { type: 'triangle', g: .17 }); },
  jump(t) { hiss(t, .22, 500, { to: 1900, g: .22 }); tone(260, t, .16, { to: 560, g: .14 }); }, land(t) { tone(140, t, .1, { to: 60, g: .4 }); hiss(t, .07, 900, { g: .13 }); }, roll(t) { hiss(t, .35, 1500, { to: 300, g: .28 }); }, splash(t) { hiss(t, .13, 1500 + Math.random() * 900, { to: 600, g: .3, q: .8 }); tone(520 + Math.random() * 260, t + .02, .07, { to: 1150, g: .08 }); }, plunge(t) { hiss(t, .32, 1300, { to: 380, g: .32, q: .6 }); tone(330, t + .04, .14, { to: 900, g: .06 }); }, steer(t) { hiss(t, .13, 1100, { to: 2300, g: .1 }); }, foot(t) { hiss(t, .035, 1800 + Math.random() * 700, { g: .13, q: 1.4 }); tone(95, t, .05, { to: 55, g: .1 }); }, glide(t) { hiss(t, .42, 700, { to: 1500, g: .16, q: 1.2 }); hiss(t, .3, 3200, { to: 2400, g: .05, q: 5 }); },
  power(t) { [0, 4, 7, 12, 16].forEach((n, i) => tone(523 * 2 ** (n / 12), t + i * .06, .25, { type: 'square', g: .09 })); }, gold(t) { [0, 7, 12, 19, 24].forEach((n, i) => tone(660 * 2 ** (n / 12), t + i * .07, .5, { type: 'triangle', g: .2 })); }, end(t) { tone(500, t, .25, { to: 250, type: 'triangle', g: .15 }); },
  trip(t) { hiss(t, .18, 300, { g: .7 }); tone(180, t, .2, { to: 70, type: 'square', g: .16 }); }, crash(t) { hiss(t, .5, 900, { to: 90, g: 1, q: .5 }); tone(120, t, .45, { to: 35, g: .8 }); [9, 7, 5, 2].forEach((n, i) => tone(330 * 2 ** (n / 12), t + .45 + i * .16, .2, { type: 'triangle', g: .22 })); }, smash(t) { hiss(t, .4, 2200, { to: 200, g: .8, q: .6 }); tone(90, t, .3, { to: 40, g: .7 }); },
  roar(t) { for (const [f, g] of [[58, .5], [87, .3], [61.5, .4]]) tone(f, t, 1.5, { to: f * .62, type: 'sawtooth', g: g * .5, a: .12 }); hiss(t, 1.3, 420, { to: 120, g: .5, q: .7 }); hiss(t + .1, .5, 2600, { to: 1500, g: .06, q: 9 }); },
  thunder(t) { hiss(t, .25, 1400, { to: 200, g: .7, q: .4 }); hiss(t + .12, 2.6, 160, { to: 45, g: 1.3, q: .5, type: 'lowpass' }); tone(52, t + .1, 1.6, { to: 28, g: .4 }); },
  horn(t) { tone(70, t, 1.1, { to: 118, type: 'sawtooth', g: .16, a: .2 }); hiss(t, 1, 300, { to: 700, g: .2 }); for (const f of [233, 277, 349]) tone(f, t, .7, { type: 'sawtooth', g: .07, a: .04 }); }, click(t) { tone(700, t, .06, { type: 'triangle', g: .16 }); }, buy(t) { [0, 5, 9, 12].forEach((n, i) => tone(587 * 2 ** (n / 12), t + i * .05, .3, { type: 'triangle', g: .2 })); }, beep(t) { tone(660, t, .12, { type: 'square', g: .08 }); }, go(t) { tone(990, t, .3, { type: 'square', g: .1 }); },
};
export const play = n => { if (A && A.state === 'running' && vol.fx) S[n]?.(A.currentTime + .001); };
export const music = (v, speed = 0) => { on = v; run = speed; if (!v) nextT = 0; };
// the weather and the machine: two loops whose loudness follows the game
let amb;
export function ambient(rain, engine, fog) {
  if (!A || A.state !== 'running') return;
  if (!amb) { const loop = (type, f, q) => { const s = A.createBufferSource(), b = A.createBiquadFilter(), g = A.createGain(); s.buffer = noiseB; s.loop = true; b.type = type; b.frequency.value = f; b.Q.value = q; g.gain.value = 0; s.connect(b).connect(g).connect(fx); s.start(); return g.gain; }, saw = f => { const o = A.createOscillator(), b = A.createBiquadFilter(), g = A.createGain(), l = A.createOscillator(), lg = A.createGain(); o.type = 'sawtooth'; o.frequency.value = f; b.type = 'lowpass'; b.frequency.value = 170; g.gain.value = 0; l.frequency.value = 11; lg.gain.value = 5; l.connect(lg).connect(o.frequency); o.connect(b).connect(g).connect(fx); o.start(); l.start(); return g.gain; }; amb = { rain: loop('highpass', 1700, .3), low: loop('lowpass', 480, .4), wind: loop('bandpass', 330, 1.6), eng: saw(43), eng2: saw(64.7) }; }
  const T = A.currentTime, to = (p, v) => p.setTargetAtTime(v, T, .25); to(amb.rain, rain * .13); to(amb.low, rain * .18); to(amb.wind, .05 + fog * .1); to(amb.eng, engine * .55); to(amb.eng2, engine * .32);
}
// a dark marimba-and-drums loop; the band gets busier while he runs
const CH = [[0, 3, 7], [8, 12, 15], [3, 7, 10], [-2, 2, 5]], MEL = [12, 0, 15, 0, 19, 15, 0, 14, 12, 0, 8, 12, 0, 7, 8, 0, 15, 0, 14, 0, 10, 12, 0, 15, 14, 0, 10, 5, 0, 10, 14, 0];
function tick() {
  if (!on || !vol.music || A.state !== 'running') return; const s = 60 / (104 + run * 26) / 4; if (nextT < A.currentTime) nextT = A.currentTime + .05;
  while (nextT < A.currentTime + .2) {
    const i = step % 16, c = CH[(step / 16 | 0) % 4], t = nextT + (i % 2 ? s * .12 : 0), hz = n => 196 * 2 ** (n / 12), o = { dest: mu };
    if (i % 8 === 0 || (run && i === 6)) tone(130, t, .2, { ...o, to: 42, g: .9 }); if (i === 4 || i === 12) hiss(t, .13, 1900, { ...o, g: .4 }); if (i % 2 === 0 || run) hiss(t, .03, 7500, { ...o, g: i % 4 === 2 ? .2 : .1, type: 'highpass' });
    if ([0, 3, 6, 8, 11, 14].includes(i)) tone(hz(c[i % 8 === 6 ? 2 : 0] - 12), t, .2, { ...o, type: 'triangle', g: .5 }); if (i % 4 === 2) for (const n of c) tone(hz(n + 12), t, .1, { ...o, type: 'square', g: .035 });
    const m = MEL[step % 32]; if (m && (run || step % 128 < 64)) { tone(hz(m + 12 + ((step / 64 | 0) % 2 && i > 7 ? 5 : 0)), t, .3, { ...o, g: .3 }); tone(hz(m + 12) * 4, t, .06, { ...o, g: .06 }); }
    step++; nextT += s;
  }
}

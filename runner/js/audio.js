// Every sound is made here: no audio files.
let A, out, fx, mu, noiseB, step = 0, nextT = 0, on = false, run = 0;
export const vol = { fx: true, music: true };
export function wake() { if (!A) { try { A = new (window.AudioContext || window.webkitAudioContext)(); } catch { return; } out = A.createDynamicsCompressor(); out.connect(A.destination); fx = A.createGain(); mu = A.createGain(); fx.connect(out); mu.connect(out); noiseB = A.createBuffer(1, A.sampleRate, A.sampleRate); const d = noiseB.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; setVol(); setInterval(tick, 60); } if (A.state === 'suspended') A.resume().catch(() => {}); }
export function setVol() { if (A) { fx.gain.value = vol.fx ? .55 : 0; mu.gain.value = vol.music ? .3 : 0; } }
function tone(f, t, d, { to, type = 'sine', g = .3, dest = fx, a = .005 } = {}) { const o = A.createOscillator(), e = A.createGain(); o.type = type; o.frequency.setValueAtTime(f, t); if (to) o.frequency.exponentialRampToValueAtTime(to, t + d); e.gain.setValueAtTime(0, t); e.gain.linearRampToValueAtTime(g, t + a); e.gain.exponentialRampToValueAtTime(.0008, t + d); o.connect(e).connect(dest); o.start(t); o.stop(t + d + .02); }
function hiss(t, d, f, { to, q = 1, g = .3, type = 'bandpass', dest = fx } = {}) { const s = A.createBufferSource(), b = A.createBiquadFilter(), e = A.createGain(); s.buffer = noiseB; b.type = type; b.Q.value = q; b.frequency.setValueAtTime(f, t); if (to) b.frequency.exponentialRampToValueAtTime(to, t + d); e.gain.setValueAtTime(g, t); e.gain.exponentialRampToValueAtTime(.0008, t + d); s.connect(b).connect(e).connect(dest); s.start(t, Math.random() * .5); s.stop(t + d); }
let ladder = 0, lastCoin = 0;
const S = {
  coin(t) { ladder = t - lastCoin < .45 ? Math.min(ladder + 1, 14) : 0; lastCoin = t; const f = 880 * 2 ** ([0, 2, 4, 7, 9][ladder % 5] / 12 + (ladder / 5 | 0) * .5); tone(f, t, .12, { type: 'triangle', g: .2 }); tone(f * 1.5, t + .045, .2, { type: 'triangle', g: .17 }); },
  jump(t) { hiss(t, .22, 500, { to: 1900, g: .22 }); tone(260, t, .16, { to: 560, g: .14 }); }, land(t) { tone(140, t, .1, { to: 60, g: .4 }); hiss(t, .07, 900, { g: .13 }); }, roll(t) { hiss(t, .35, 1500, { to: 300, g: .28 }); }, steer(t) { hiss(t, .13, 1100, { to: 2300, g: .1 }); }, foot(t) { hiss(t, .035, 1800 + Math.random() * 700, { g: .05, q: 2 }); },
  power(t) { [0, 4, 7, 12, 16].forEach((n, i) => tone(523 * 2 ** (n / 12), t + i * .06, .25, { type: 'square', g: .09 })); }, gold(t) { [0, 7, 12, 19, 24].forEach((n, i) => tone(660 * 2 ** (n / 12), t + i * .07, .5, { type: 'triangle', g: .2 })); }, end(t) { tone(500, t, .25, { to: 250, type: 'triangle', g: .15 }); },
  trip(t) { hiss(t, .18, 300, { g: .7 }); tone(180, t, .2, { to: 70, type: 'square', g: .16 }); siren(t); }, crash(t) { hiss(t, .5, 900, { to: 90, g: 1, q: .5 }); tone(120, t, .45, { to: 35, g: .8 }); [9, 7, 5, 2].forEach((n, i) => tone(330 * 2 ** (n / 12), t + .45 + i * .16, .2, { type: 'triangle', g: .22 })); }, smash(t) { hiss(t, .4, 2200, { to: 200, g: .8, q: .6 }); tone(90, t, .3, { to: 40, g: .7 }); },
  horn(t) { for (const f of [311, 392, 466]) tone(f, t, .7, { type: 'sawtooth', g: .07, a: .04 }); }, click(t) { tone(700, t, .06, { type: 'triangle', g: .16 }); }, buy(t) { [0, 5, 9, 12].forEach((n, i) => tone(587 * 2 ** (n / 12), t + i * .05, .3, { type: 'triangle', g: .2 })); }, beep(t) { tone(660, t, .12, { type: 'square', g: .08 }); }, go(t) { tone(990, t, .3, { type: 'square', g: .1 }); },
};
const siren = t => { for (let i = 0; i < 3; i++) { tone(620, t + i * .3, .15, { type: 'square', g: .04 }); tone(830, t + .15 + i * .3, .15, { type: 'square', g: .04 }); } };
export const play = n => { if (A && A.state === 'running' && vol.fx) S[n]?.(A.currentTime + .001); };
export const music = (v, speed = 0) => { on = v; run = speed; if (!v) nextT = 0; };
// a small marimba-and-drums loop; the band gets busier while he runs
const CH = [[0, 4, 7], [9, 12, 16], [5, 9, 12], [7, 11, 14]], MEL = [12, 0, 16, 0, 19, 16, 0, 14, 12, 0, 9, 12, 0, 7, 9, 0, 17, 0, 16, 0, 12, 14, 0, 16, 14, 0, 11, 7, 0, 11, 14, 0];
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

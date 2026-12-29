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
  power(t) { hiss(t, .5, 300, { to: 3200, g: .2 }); [0, 7, 12].forEach((n, i) => tone(262 * 2 ** (n / 12), t + i * .05, .9, { type: 'triangle', g: .16, a: .03 })); tone(65, t, .5, { to: 45, g: .4 }); }, gold(t) { [0, 7, 12, 19, 24].forEach((n, i) => tone(660 * 2 ** (n / 12), t + i * .07, .5, { type: 'triangle', g: .2 })); }, end(t) { tone(500, t, .25, { to: 250, type: 'triangle', g: .15 }); },
  trip(t) { hiss(t, .18, 300, { g: .7 }); tone(180, t, .2, { to: 70, type: 'square', g: .16 }); }, crash(t) { hiss(t, .5, 900, { to: 90, g: 1, q: .5 }); tone(120, t, .45, { to: 35, g: .8 }); for (const [f, g] of [[46, .5], [69, .3], [92.5, .2]]) tone(f, t + .15, 2.6, { to: f * .94, type: 'sawtooth', g: g * .4, a: .05 }); }, smash(t) { hiss(t, .4, 2200, { to: 200, g: .8, q: .6 }); tone(90, t, .3, { to: 40, g: .7 }); },
  roar(t) { for (const [f, g] of [[58, .5], [87, .3], [61.5, .4]]) tone(f, t, 1.5, { to: f * .62, type: 'sawtooth', g: g * .5, a: .12 }); hiss(t, 1.3, 420, { to: 120, g: .5, q: .7 }); hiss(t + .1, .5, 2600, { to: 1500, g: .06, q: 9 }); },
  heart(t) { tone(62, t, .13, { to: 38, g: .55 }); tone(54, t + .17, .16, { to: 34, g: .4 }); },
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
// The score: war drums, a low string figure and a held chord that swells; it all gets heavier while he runs.
const CH = [[0, 3, 7], [-4, 3, 8], [-7, 0, 5], [-5, 2, 7]], FIG = [0, 0, 12, 0, 0, 10, 0, 7, 0, 0, 12, 0, 3, 0, 2, 0];
function bow(f, t, d, g, cut, a) { const e = A.createGain(), b = A.createBiquadFilter(); b.type = 'lowpass'; b.frequency.setValueAtTime(cut * .5, t); b.frequency.linearRampToValueAtTime(cut, t + d * .5); b.Q.value = .8; e.gain.setValueAtTime(0, t); e.gain.linearRampToValueAtTime(g, t + a); e.gain.setValueAtTime(g, t + d * .6); e.gain.linearRampToValueAtTime(0, t + d); for (const k of [-7, 6]) { const o = A.createOscillator(); o.type = 'sawtooth'; o.frequency.value = f; o.detune.value = k; o.connect(b); o.start(t); o.stop(t + d + .05); } b.connect(e).connect(mu); }
function tick() {
  if (!on || !vol.music || A.state !== 'running') return; const s = 60 / (76 + run * 62) / 4; if (nextT < A.currentTime) nextT = A.currentTime + .05;
  while (nextT < A.currentTime + .2) {
    const i = step % 16, bar = step / 16 | 0, c = CH[(bar >> 1) % 4], t = nextT, hz = n => 73.42 * 2 ** (n / 12), o = { dest: mu }, full = run && bar % 8 > 1, drum = (g, f = 92) => { tone(f, t, .42, { ...o, to: f * .42, g }); hiss(t, .09, 420, { ...o, g: g * .45, type: 'lowpass' }); };
    if (step % 32 === 0) c.forEach((n, j) => bow(hz(n + (j ? 12 : 0)), t, s * 32, run ? .1 : .15, 420 + run * 380, s * 8)); if (run) bow(hz(c[0] + FIG[i] + 12), t, s * .95, i % 4 ? .1 : .17, 950, .012);
    if (run ? [0, 3, 6, 10, 12].includes(i) : step % 32 === 0) drum(i === 0 ? 1.1 : .7, i === 10 ? 110 : 88); if (full && (i === 4 || i === 12)) { hiss(t, .22, 900, { ...o, to: 300, g: .45, q: .6 }); } if (full && i % 2) hiss(t, .03, 6500, { ...o, g: .09, type: 'highpass' }); if (full && bar % 8 === 7 && i > 9) drum(.4 + (i - 9) * .1, 120);
    if ((bar >> 1) % 2 && i === 8 && bar % 2 === 0) bow(hz(c[2] + 24), t, s * 14, .045, 1500, s * 4);
    step++; nextT += s;
  }
}

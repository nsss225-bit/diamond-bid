// Wooden knocks and small chimes, made with Web Audio.
let ctx; export const sound = { on: true };
function tone(f, t, d, v, type = "sine") { const o = ctx.createOscillator(), g = ctx.createGain(); o.type = type; o.frequency.setValueAtTime(f, t); g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(.0001, t + d); o.connect(g).connect(ctx.destination); o.start(t); o.stop(t + d); }
function knock(t, f, v) {
  const n = ctx.createBufferSource(), b = ctx.createBuffer(1, 2400, ctx.sampleRate), a = b.getChannelData(0);
  for (let i = 0; i < a.length; i++) a[i] = (Math.random() * 2 - 1) * Math.exp(-i / 260);
  const l = ctx.createBiquadFilter(), g = ctx.createGain(); l.type = "bandpass"; l.frequency.value = f * 4; l.Q.value = 1.2; g.gain.value = v * 1.6;
  n.buffer = b; n.connect(l).connect(g).connect(ctx.destination); n.start(t); tone(f, t, .09, v, "triangle");
}
// A burst of noise whose pitch slides from f to g.
function noise(t, d, f, g, v) {
  const n = ctx.createBufferSource(), b = ctx.createBuffer(1, ctx.sampleRate * d, ctx.sampleRate), a = b.getChannelData(0);
  for (let i = 0; i < a.length; i++) a[i] = (Math.random() * 2 - 1) * Math.sin(Math.PI * Math.sqrt(i / a.length));
  const l = ctx.createBiquadFilter(), o = ctx.createGain(); l.type = "bandpass"; l.Q.value = .9; l.frequency.setValueAtTime(f, t); l.frequency.exponentialRampToValueAtTime(g, t + d); o.gain.value = v;
  n.buffer = b; n.connect(l).connect(o).connect(ctx.destination); n.start(t);
}
export function play(k) {
  if (!sound.on) return;
  try {
    ctx ||= new (window.AudioContext || window.webkitAudioContext)(); if (ctx.state === "suspended") ctx.resume();
    const t = ctx.currentTime + .01;
    if (k === "move") knock(t, 230, .4);
    if (k === "capture") { knock(t, 180, .5); knock(t + .05, 300, .35); }
    if (k === "castle") { knock(t, 230, .4); knock(t + .11, 210, .4); }
    if (k === "check") { knock(t, 230, .4); tone(660, t + .03, .22, .12); }
    if (k === "win") [523, 659, 784, 1047].forEach((f, i) => tone(f, t + i * .11, .5, .13));
    if (k === "lose") [392, 330, 262].forEach((f, i) => tone(f, t + i * .16, .5, .12));
    if (k === "draw") [440, 440].forEach((f, i) => tone(f, t + i * .18, .4, .1));
    if (k === "good") [784, 1175].forEach((f, i) => tone(f, t + i * .08, .3, .11));
    if (k === "bad") tone(180, t, .25, .16, "triangle");
    if (k === "whoosh") { knock(t, 230, .3); noise(t + .25, .3, 500, 2600, .22); }
    if (k === "clash") { noise(t, .3, 3200, 700, .5); tone(1320, t, .35, .07, "square"); tone(1980, t, .5, .06); tone(95, t, .3, .4, "triangle"); for (let i = 0; i < 16; i++) knock(t + .22 + i * .045 + Math.random() * .04, 900 + Math.random() * 1500, .22 * (1 - i / 20)); } // the ring of the blow, then bricks on the floor
    if (k === "pre") knock(t, 300, .18);
    if (k === "low") tone(880, t, .1, .1);
  } catch { /* no audio here */ }
}

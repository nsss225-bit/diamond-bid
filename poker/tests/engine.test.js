// Run: node poker/tests/engine.test.js
const E = require("../js/engine.js"), B = require("../js/bots.js"), { CHARS } = require("../js/faces.js");
let failures = 0, checks = 0;
const ok = (c, m) => { checks++; if (!c) { failures++; console.log("FAIL:", m); } };
const eq = (a, b, m) => ok(JSON.stringify(a) === JSON.stringify(b), `${m}: got ${JSON.stringify(a)}, want ${JSON.stringify(b)}`);
const card = t => E.RANKS.indexOf(t[0]) + 13 * E.SUIT_IDS.indexOf(t[1]);
const cards = t => t.split(" ").map(card);
const val = t => E.evaluate(cards(t));
const seeded = a => () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), a | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const people = n => Array.from({ length: n }, (_, i) => ({ name: "P" + i }));

// --- Hand values: every five-card hand, against the known number of each
{
  const n = Array(9).fill(0), h = [];
  for (let a = 0; a < 52; a++) for (let b = a + 1; b < 52; b++) for (let c = b + 1; c < 52; c++) for (let d = c + 1; d < 52; d++) for (let e = d + 1; e < 52; e++) {
    h[0] = a; h[1] = b; h[2] = c; h[3] = d; h[4] = e; n[E.category(E.evaluate(h))]++;
  }
  eq(n, [1302540, 1098240, 123552, 54912, 10200, 5108, 3744, 624, 40], "count of every kind of hand");
}
{ // Seven cards agree with the best of all 21 five-card choices
  const r = seeded(7); let bad = 0;
  for (let k = 0; k < 20000; k++) { const s = new Set(); while (s.size < 7) s.add(Math.floor(r() * 52)); const h = [...s]; if (E.evaluate(h) !== E.evaluate(E.bestFive(h))) bad++; }
  eq(bad, 0, "7-card value equals best five");
}
ok(val("Ah 2d 3c 4s 5h") < val("2d 3c 4s 5h 6h"), "the wheel is the lowest straight");
ok(val("Kh Kd Qc Qs 3h") > val("Kc Ks Jc Js Ah"), "second pair decides before the kicker");
ok(val("Ah Kd 9c 5s 3h 2d 2c") < val("Ah Kd 9c 5s 3h 3d 2c"), "higher pair wins");
eq(val("Ah Kh Qh Jh 9h 3h 2c"), val("Ah Kh Qh Jh 9h 4h 2c"), "a sixth flush card doesn't count");
eq(E.handName(val("6h 6d 6c 2s 2h")), "Full house, sixes over twos", "name");
eq(E.handName(val("Ts Js Qs Ks As 2d 3d")), "Royal flush", "royal");

/* A deck that deals the given hole cards (in seat order) and board. */
function stack(holes, board, first) {
  const n = holes.length, order = [];
  for (let k = 0; k < 2; k++) for (let j = 0; j < n; j++) order.push(cards(holes[(first + j) % n])[k]);
  order.push(...cards(board));
  const rest = Array.from({ length: 52 }, (_, i) => i).filter(c => !order.includes(c));
  return rest.concat(order.reverse());
}
function table(stacks, button, holes, board) {
  const s = E.newMatch(people(stacks.length)); s.button = button; s.handNo = 0;
  s.seats.forEach((p, i) => p.stack = stacks[i]);
  const first = stacks.length === 2 ? button : (button + 1) % stacks.length;
  return E.newHand(s, { deck: stack(holes, board, first) });
}
const finish = s => { while (s.phase !== "over") s.phase === "act" ? E.act(s, s.toAct, { type: "call" }) : E.next(s); return s; };
const DULL = "2h 7d 9c Js 4h";

// --- Order of play
{
  const s = table([1500, 1500, 1500], 0, ["Ah Ad", "Kh Kd", "Qh Qd"], DULL);
  eq([s.smallSeat, s.bigSeat, s.toAct], [1, 2, 0], "three-handed blinds and first to act");
  E.act(s, 0, { type: "call" }); E.act(s, 1, { type: "call" });
  eq([s.phase, s.toAct], ["act", 2], "the big blind gets an option");
  ok(E.legal(s, 2).check && E.legal(s, 2).raise, "the big blind can check or raise");
  E.act(s, 2, { type: "call" }); E.next(s);
  eq([s.toAct, s.board.length], [1, 3], "small blind acts first after the flop");
  finish(s); eq(s.seats.map(p => p.stack), [1540, 1480, 1480], "aces win the pot");
}
{
  const s = table([1500, 1500], 1, ["Ah Ad", "Kh Kd"], DULL);
  eq([s.smallSeat, s.bigSeat, s.toAct], [1, 0, 1], "heads-up: button is the small blind and acts first");
  E.act(s, 1, { type: "call" }); E.act(s, 0, { type: "call" }); E.next(s);
  eq(s.toAct, 0, "heads-up: big blind acts first after the flop");
}
// --- Raise sizes and reopening
{
  const s = table([1500, 1500, 1500], 0, ["Ah Ad", "Kh Kd", "Qh Qd"], DULL);
  eq(E.legal(s, 0).min, 40, "smallest opening raise is to two big blinds");
  E.act(s, 0, { type: "raise", to: 100 });
  eq(E.legal(s, 1).min, 180, "a re-raise is at least as big as the last raise");
  let threw = false; try { E.act(s, 1, { type: "raise", to: 150 }); } catch (e) { threw = true; } ok(threw, "too small a raise is refused");
}
{
  const s = table([1500, 130, 1500], 0, ["Ah Ad", "Kh Kd", "Qh Qd"], DULL);
  E.act(s, 0, { type: "raise", to: 100 }); E.act(s, 1, { type: "raise", to: 130 });
  ok(E.legal(s, 2).raise, "someone who hasn't acted may raise a short all-in");
  E.act(s, 2, { type: "call" });
  ok(s.toAct === 0 && !E.legal(s, 0).raise && E.legal(s, 0).toCall === 30, "a short all-in doesn't reopen the raising");
}
// --- Side pots, refunds, splits
{
  const s = table([100, 300, 1000], 0, ["Ah Ad", "Kh Kd", "Qh Qd"], DULL);
  E.act(s, 0, { type: "raise", to: 100 }); E.act(s, 1, { type: "raise", to: 300 }); E.act(s, 2, { type: "call" });
  ok(s.runout, "nobody left to bet: cards are run out"); finish(s);
  eq(s.seats.map(p => p.stack), [300, 400, 700], "main pot to the short stack, side pot to the next best");
  eq(s.result.pots.map(p => p.amount), [300, 400], "pot sizes");
}
{
  const s = table([1500, 200], 0, ["Qh Qd", "Ah Ad"], DULL);
  E.act(s, 0, { type: "raise", to: 1500 }); E.act(s, 1, { type: "call" }); finish(s);
  eq([s.seats.map(p => p.stack), s.result.refund], [[1300, 400], { seat: 0, amount: 1300 }], "the uncalled part comes back");
}
{
  const s = table([1500, 1500, 1500], 0, ["Ah Kd", "Ad Kh", "3c 4c"], "As Ks 7d 8c 2h");
  E.act(s, 0, { type: "raise", to: 45 }); E.act(s, 1, { type: "call" }); E.act(s, 2, { type: "fold" }); finish(s);
  eq(s.seats.map(p => p.stack), [1510, 1510, 1480], "a tie splits the pot");
}
{ // 45 each makes 135, split two ways: odd chip to the left of the button
  const s = table([1500, 1500, 1500], 0, ["Ah Kd", "Ad Kh", "3c 4c"], "As Ks 7d 8c 2h");
  E.act(s, 0, { type: "call" }); E.act(s, 1, { type: "call" }); E.act(s, 2, { type: "raise", to: 45 });
  E.act(s, 0, { type: "call" }); E.act(s, 1, { type: "call" }); finish(s);
  eq(s.seats.map(p => p.stack), [1522, 1523, 1455], "odd chip goes to the first winner after the button");
}
{
  const s = table([1500, 1500, 1500], 0, ["Ah Kd", "Ad Kh", "3c 4c"], DULL);
  E.act(s, 0, { type: "fold" }); E.act(s, 1, { type: "fold" });
  ok(s.phase === "over" && !s.result.showdown && s.seats[2].stack === 1510, "last player standing wins without showing");
}
{
  const s = table([1500, 5], 0, ["Qh Qd", "Ah Ad"], DULL);
  eq([s.phase, s.runout], ["deal", true], "a big blind all in for less than the small blind needs no call"); finish(s);
  eq(s.seats.map(p => p.stack), [1495, 10], "and wins only what it covered");
}
{
  const s = table([100, 300, 1000], 0, ["2c 3d", "Kh Kd", "Ah Ad"], DULL);
  E.act(s, 0, { type: "raise", to: 100 }); E.act(s, 1, { type: "raise", to: 300 }); E.act(s, 2, { type: "call" }); finish(s);
  eq([s.seats.map(p => p.place), s.winner], [[3, 2, 1], 2], "two knocked out at once: more chips places higher");
}
// --- Bots see nothing they shouldn't
{
  const s = E.newHand(E.newMatch(people(4), { rand: seeded(3) }), { rand: seeded(4) }), v = E.viewFor(s, 2);
  ok(v.deck === null && v.seats.every((p, i) => i === 2 ? p.hole.length === 2 : p.hole === null), "a bot's view hides the deck and other hands");
}
ok(B.rankOf(cards("Ah Ad")) < .005 && B.rankOf(cards("7h 2d")) > .9, "aces first, seven-deuce near last");

// --- Whole matches: chips are never made or lost, every match ends
function playMatch(levels, rand) {
  const ids = Object.keys(CHARS), s = E.newMatch(levels.map((l, i) => ({ name: "P" + i, style: CHARS[ids[Math.floor(rand() * 16)]].style, level: l })), { rand });
  const chips = levels.length * E.START_STACK; let steps = 0;
  while (s.winner == null) {
    if (++steps > 50000) return ok(false, "match never ends"), s;
    if (s.phase === "over") E.newHand(s, { rand });
    else if (s.phase === "deal") E.next(s);
    else { const i = s.toAct; E.act(s, i, B.decide(E.viewFor(s, i), i, s.seats[i].level, rand)); }
    const sum = s.seats.reduce((a, p) => a + p.stack, 0) + (s.phase === "over" ? 0 : E.potTotal(s));
    if (sum !== chips || s.seats.some(p => p.stack < 0 || !Number.isInteger(p.stack))) return ok(false, `chips don't add up: ${sum}`), s;
  }
  return s;
}
{ // Random legal moves reach odd corners that sensible bots don't
  const r = seeded(99); let bad = 0;
  for (let g = 0; g < 1500; g++) {
    const n = 2 + g % 5, s = E.newMatch(people(n), { rand: r }); let steps = 0;
    while (s.winner == null && ++steps < 5000) {
      if (s.phase === "over") E.newHand(s, { rand: r }); else if (s.phase === "deal") E.next(s);
      else { const i = s.toAct, L = E.legal(s, i), x = r(); E.act(s, i, x < .12 ? { type: "fold" } : x < .6 || !L.raise ? { type: "call" } : { type: "raise", to: L.min + Math.floor(r() * r() * (L.max - L.min + 1)) }); }
      if (s.seats.reduce((a, p) => a + p.stack, 0) + (s.phase === "over" ? 0 : E.potTotal(s)) !== n * 1500) { bad++; break; }
    }
    if (s.winner == null) bad++;
  }
  eq(bad, 0, "random matches keep every chip and finish");
}
{
  const r = seeded(2026); let hard = 0, normal = 0, hands = 0, N = +process.env.MATCHES || 60;
  for (let g = 0; g < N; g++) { const a = playMatch(g % 2 ? ["hard", "easy"] : ["easy", "hard"], r); if (a.seats[a.winner].level === "hard") hard++;
    const b = playMatch(["normal", "easy", "easy", "normal", "easy", "easy"], r); if (b.seats[b.winner].level === "normal") normal++; hands += b.handNo; }
  console.log(`hard beats easy heads-up ${hard}/${N}; a normal bot wins a table of 2 normal + 4 easy ${normal}/${N} (1/3 is even); ${Math.round(hands / N)} hands per six-player match`);
  ok(hard > N * .55, "hard bots beat easy bots"); ok(normal > N * .36, "normal bots beat easy bots");
}
console.log(failures ? `${failures} of ${checks} checks failed` : `All ${checks} checks passed`);
process.exit(failures ? 1 : 0);

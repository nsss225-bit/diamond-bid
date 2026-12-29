/* No-limit Texas Hold'em rules. Pure logic, no DOM: a plain script in the page, a module in Node.
 * A card is 0-51: rank = card % 13 (0 is a 2, 12 is an ace), suit = card / 13 (h, d, c, s).
 * A match is plain JSON. s.phase says what happens next:
 *   "act"  seat s.toAct must act()      "deal"  call next() for the next street or the showdown
 *   "over" the hand is settled in s.result; call newHand(), unless s.winner is set */
const RANKS = "23456789TJQKA";
const SUIT_IDS = "hdcs";
const RANK_ONE = ["two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "jack", "queen", "king", "ace"];
const RANK_MANY = RANK_ONE.map(r => r === "six" ? "sixes" : r + "s");
const HAND_NAMES = ["High card", "Pair", "Two pair", "Three of a kind", "Straight", "Flush", "Full house", "Four of a kind", "Straight flush"];
const BLINDS = [[10, 20], [15, 30], [25, 50], [50, 100], [75, 150], [100, 200], [150, 300], [250, 500], [400, 800], [600, 1200], [1000, 2000], [1500, 3000]];
const START_STACK = 1500;
const HANDS_PER_LEVEL = 8;

/* ---------- Hand values ---------- */
/** Rank index of the top card of a straight in a 13-bit rank mask, or -1. The ace also plays low. */
function straightTop(mask) {
  const m = (mask << 1) | (mask >> 12 & 1);
  for (let top = 12; top >= 3; top--) if ((m >> (top - 3) & 31) === 31) return top;
  return -1;
}
/** Value of the best five cards out of 5 to 7. A bigger number is a better hand; equal numbers split. */
function evaluate(cards) {
  const count = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0], suitMask = [0, 0, 0, 0], suitCount = [0, 0, 0, 0];
  let mask = 0;
  for (const c of cards) { const r = c % 13, s = (c / 13) | 0; count[r]++; suitMask[s] |= 1 << r; suitCount[s]++; mask |= 1 << r; }
  const pack = (cat, a = 0, b = 0, c = 0, d = 0, e = 0) => cat << 20 | a << 16 | b << 12 | c << 8 | d << 4 | e;
  const fs = suitCount.findIndex(n => n >= 5);
  if (fs >= 0) { const t = straightTop(suitMask[fs]); if (t >= 0) return pack(8, t); }
  let four = -1, three = -1, three2 = -1, p1 = -1, p2 = -1;
  for (let r = 12; r >= 0; r--) {
    if (count[r] === 4) { if (four < 0) four = r; }
    else if (count[r] === 3) { if (three < 0) three = r; else if (three2 < 0) three2 = r; }
    else if (count[r] === 2) { if (p1 < 0) p1 = r; else if (p2 < 0) p2 = r; }
  }
  const top = (m, n, ...skip) => { const out = []; for (let r = 12; r >= 0 && out.length < n; r--) if (m >> r & 1 && !skip.includes(r)) out.push(r); return out; };
  if (four >= 0) return pack(7, four, ...top(mask, 1, four));
  if (three >= 0 && Math.max(three2, p1) >= 0) return pack(6, three, Math.max(three2, p1));
  if (fs >= 0) return pack(5, ...top(suitMask[fs], 5));
  const st = straightTop(mask);
  if (st >= 0) return pack(4, st);
  if (three >= 0) return pack(3, three, ...top(mask, 2, three));
  if (p2 >= 0) return pack(2, p1, p2, ...top(mask, 1, p1, p2));
  if (p1 >= 0) return pack(1, p1, ...top(mask, 3, p1));
  return pack(0, ...top(mask, 5));
}
const category = v => v >> 20;
function handName(v) {
  const cat = v >> 20, a = v >> 16 & 15, b = v >> 12 & 15;
  switch (cat) {
    case 8: return a === 12 ? "Royal flush" : `Straight flush, ${RANK_ONE[a]} high`;
    case 7: return `Four ${RANK_MANY[a]}`;
    case 6: return `Full house, ${RANK_MANY[a]} over ${RANK_MANY[b]}`;
    case 5: return `Flush, ${RANK_ONE[a]} high`;
    case 4: return `Straight, ${RANK_ONE[a]} high`;
    case 3: return `Three ${RANK_MANY[a]}`;
    case 2: return `Two pair, ${RANK_MANY[a]} and ${RANK_MANY[b]}`;
    case 1: return `Pair of ${RANK_MANY[a]}`;
    default: return `${RANK_ONE[a][0].toUpperCase() + RANK_ONE[a].slice(1)} high`;
  }
}
/** The five cards that make the best hand. */
function bestFive(cards) {
  if (cards.length <= 5) return cards.slice();
  let best = -1, out = null;
  const walk = (from, pick) => {
    if (pick.length === 5) { const v = evaluate(pick); if (v > best) { best = v; out = pick.slice(); } return; }
    for (let i = from; i < cards.length; i++) { pick.push(cards[i]); walk(i + 1, pick); pick.pop(); }
  };
  walk(0, []);
  return out;
}

/* ---------- Match and hands ---------- */
function shuffled(rand) {
  const d = Array.from({ length: 52 }, (_, i) => i);
  for (let i = 51; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [d[i], d[j]] = [d[j], d[i]]; }
  return d;
}
/** players: [{ name, char, bot }]; seats run clockwise. */
function newMatch(players, { stack = START_STACK, rand = Math.random } = {}) {
  return {
    v: 1, handNo: 0, button: Math.floor(rand() * players.length), phase: "over", winner: null, result: null,
    seats: players.map(p => ({ ...p, stack, start: stack, hole: [], bet: 0, total: 0, folded: true, allIn: false, acted: false, seen: 0, heat: 0, last: "", place: 0 })),
    board: [], deck: [], street: 0, toAct: -1, curBet: 0, minRaise: 0, sb: 0, bb: 0, runout: false,
  };
}
const alive = s => s.seats.filter(p => !p.place);
const inHand = s => s.seats.filter(p => !p.folded);
const canAct = p => !p.folded && !p.allIn;
const potTotal = s => s.seats.reduce((a, p) => a + p.total, 0);
/** First seat after `from`, clockwise, that passes `test`. */
function seatAfter(s, from, test) {
  for (let k = 1; k <= s.seats.length; k++) { const i = (from + k) % s.seats.length; if (test(s.seats[i])) return i; }
  return -1;
}
const blindLevel = handNo => Math.min(BLINDS.length - 1, Math.floor((handNo - 1) / HANDS_PER_LEVEL));

function pay(p, amount) {
  const n = Math.min(amount, p.stack);
  p.stack -= n; p.bet += n; p.total += n;
  if (p.stack === 0) p.allIn = true;
  return n;
}
function newHand(s, { rand = Math.random, deck = null } = {}) {
  if (s.phase !== "over" || s.winner != null) throw new Error("The hand is still being played, or the match is finished");
  s.handNo++;
  [s.sb, s.bb] = BLINDS[blindLevel(s.handNo)];
  s.deck = deck ? deck.slice() : shuffled(rand);
  Object.assign(s, { board: [], street: 0, result: null, runout: false, curBet: s.bb, minRaise: s.bb });
  for (const p of s.seats) Object.assign(p, { hole: [], bet: 0, total: 0, folded: !!p.place, allIn: false, acted: false, seen: 0, heat: 0, last: "", foldedAt: -1, start: p.stack });
  const live = p => !p.place;
  if (s.handNo > 1) s.button = seatAfter(s, s.button, live);
  // Heads-up, the button posts the small blind and acts first before the flop.
  const small = alive(s).length === 2 ? s.button : seatAfter(s, s.button, live), big = seatAfter(s, small, live);
  s.smallSeat = small; s.bigSeat = big;
  for (let k = 0; k < 2; k++) for (let j = 0, i = small; j < alive(s).length; j++, i = seatAfter(s, i, live)) s.seats[i].hole.push(s.deck.pop());
  pay(s.seats[small], s.sb); s.seats[small].last = "Small blind";
  pay(s.seats[big], s.bb); s.seats[big].last = "Big blind";
  proceed(s, big);
  return s;
}

/** What seat i may do: { toCall, check, raise, min, max }. min and max are the total bet to raise to. */
function legal(s, i) {
  const p = s.seats[i], toCall = Math.min(p.stack, Math.max(0, s.curBet - p.bet)), max = p.bet + p.stack;
  // An all-in smaller than a full raise doesn't let players who already acted raise again.
  const reopened = !p.acted || s.curBet - p.seen >= s.minRaise;
  const raise = max > s.curBet && reopened && s.seats.some(q => q !== p && canAct(q));
  return { toCall, check: toCall === 0, raise, min: Math.min(max, s.curBet + s.minRaise), max };
}
/** move: { type: "fold" | "call" | "raise", to }. "call" is also a check. "raise" is also a bet. */
function act(s, i, move) {
  if (s.phase !== "act" || s.toAct !== i) throw new Error("Not this seat's turn");
  const p = s.seats[i], L = legal(s, i);
  if (move.type === "fold") { p.folded = true; p.foldedAt = s.street; p.last = "Fold"; }
  else if (move.type === "call") {
    pay(p, L.toCall);
    p.last = L.check ? "Check" : p.allIn ? "All in" : "Call";
  } else if (move.type === "raise") {
    const to = Math.floor(move.to);
    if (!L.raise || !(to >= L.min && to <= L.max)) throw new Error("Illegal raise to " + move.to);
    const by = to - s.curBet, opening = s.curBet === 0;
    pay(p, to - p.bet);
    if (by >= s.minRaise) s.minRaise = by;
    s.curBet = to; p.heat++;
    p.last = p.allIn ? "All in" : opening ? "Bet" : "Raise";
  } else throw new Error("Unknown move");
  p.acted = true; p.seen = s.curBet;
  proceed(s, i);
  return s;
}
/** Find who acts next after seat `from`, or end the betting round. */
function proceed(s, from) {
  if (inHand(s).length === 1) { s.toAct = -1; settle(s); return; }
  const able = s.seats.filter(canAct);
  // One player with chips left who has already matched every all-in has nobody to bet against.
  const alone = able.length === 1 && s.seats.every(q => q.folded || q === able[0] || q.bet <= able[0].bet);
  const next = alone ? -1 : seatAfter(s, from, p => canAct(p) && (!p.acted || p.bet < s.curBet));
  s.toAct = next;
  s.phase = next < 0 ? "deal" : "act";
  s.runout = next < 0 && able.length <= 1;
}
/** Deal the next street, or go to the showdown after the river. */
function next(s) {
  if (s.phase !== "deal") throw new Error("Nothing to deal");
  if (s.street === 3) { settle(s); return s; }
  for (const p of s.seats) { p.bet = 0; p.acted = false; p.seen = 0; if (canAct(p)) p.last = ""; }
  s.street++; s.curBet = 0; s.minRaise = s.bb;
  for (let k = s.street === 1 ? 3 : 1; k > 0; k--) s.board.push(s.deck.pop());
  proceed(s, s.button);
  return s;
}

/** Main pot and side pots: [{ amount, seats }], plus the part of a bet nobody called. */
function splitPots(s) {
  const levels = [...new Set(s.seats.filter(p => p.total).map(p => p.total))].sort((a, b) => a - b);
  const pots = []; let refund = null, below = 0;
  for (const lv of levels) {
    const paid = s.seats.filter(p => p.total >= lv), amount = s.seats.reduce((a, p) => a + Math.max(0, Math.min(p.total, lv) - below), 0);
    const seats = paid.filter(p => !p.folded).map(p => s.seats.indexOf(p)), prev = pots[pots.length - 1];
    if (paid.length === 1 && seats.length === 1) refund = { seat: seats[0], amount };
    else if (prev && (!seats.length || prev.seats.length === seats.length)) prev.amount += amount;
    else if (prev && !prev.seats.length) { prev.amount += amount; prev.seats = seats; }
    else pots.push({ amount, seats });
    below = lv;
  }
  return { pots, refund };
}
function settle(s) {
  const { pots, refund } = splitPots(s), n = s.seats.length, left = inHand(s), showdown = left.length > 1;
  const won = s.seats.map(() => 0), values = s.seats.map(p => showdown && !p.folded ? evaluate(p.hole.concat(s.board)) : 0);
  if (refund) s.seats[refund.seat].stack += refund.amount;
  for (const pot of pots) {
    const who = pot.seats.length ? pot.seats : [s.seats.indexOf(left[0])], best = Math.max(...who.map(i => values[i]));
    // Odd chips go to the winners closest to the button's left.
    pot.winners = who.filter(i => values[i] === best).sort((a, b) => (a - s.button - 1 + n) % n - (b - s.button - 1 + n) % n);
    const share = Math.floor(pot.amount / pot.winners.length), odd = pot.amount % pot.winners.length;
    pot.winners.forEach((i, k) => { const x = share + (k < odd ? 1 : 0); won[i] += x; s.seats[i].stack += x; });
  }
  s.result = { showdown, pots, refund, won, values };
  // Players knocked out in the same hand finish in the order of the chips they started it with.
  const busted = s.seats.filter(p => !p.place && p.stack === 0).sort((a, b) => b.start - a.start), stay = alive(s).length - busted.length;
  busted.forEach((p, k) => { p.place = k && busted[k - 1].start === p.start ? busted[k - 1].place : stay + k + 1; });
  if (stay === 1) { const w = alive(s)[0]; w.place = 1; s.winner = s.seats.indexOf(w); }
  s.toAct = -1; s.phase = "over"; s.runout = false;
}
/** The match as seat i sees it: no deck, no hidden cards. Bots only ever get this. */
function viewFor(s, i) {
  return { ...s, deck: null, seats: s.seats.map((p, k) => k === i ? { ...p } : { ...p, hole: null }) };
}

if (typeof module !== "undefined") module.exports = { RANKS, SUIT_IDS, HAND_NAMES, BLINDS, START_STACK, HANDS_PER_LEVEL, evaluate, category, handName, bestFive, newMatch, newHand, legal, act, next, viewFor, splitPots, potTotal, blindLevel, alive, inHand, canAct };

/* What carries over between games: chips, rooms, the daily gift, goals, levels and the hands you've won with.
 * Pure logic, no DOM. Nothing here touches the cards: deals and bots are the same however you are doing.
 * House rules: a missed day never costs anything, and nobody is ever locked out for running out of chips. */
const PROGRESS = (() => {
  const START_CHIPS = 1000, TOP_UP = 200; // broke players are topped up to TOP_UP, the cheapest buy-in
  /* A win in one room opens the next. level is how well the bots play; the friendly game lets you choose. */
  const ROOMS = [
    { id: "friendly", name: "Friendly game", buyIn: 0, level: null },
    { id: "backroom", name: "Back room", buyIn: 200, level: "easy" },
    { id: "riverboat", name: "Riverboat", buyIn: 1000, level: "normal" },
    { id: "grand", name: "Grand hotel", buyIn: 5000, level: "normal" },
    { id: "penthouse", name: "Penthouse", buyIn: 25000, level: "hard" },
    { id: "diamond", name: "Diamond room", buyIn: 100000, level: "hard" },
  ];
  const SHARES = { 2: [1], 4: [.7, .3], 6: [.6, .3, .1] }; // of all the buy-ins, by finishing place
  const GIFTS = [200, 250, 300, 400, 500, 600, 1000];
  /* One goal from each row every day. count(e) is how far a hand (see handEvent) moves it. */
  const GOALS = [
    [
      { id: "win5", text: "Win 5 hands", need: 5, pay: 100, count: e => e.won ? 1 : 0 },
      { id: "flops8", text: "See 8 flops", need: 8, pay: 100, count: e => e.flop ? 1 : 0 },
      { id: "quiet2", text: "Win 2 pots without showing your cards", need: 2, pay: 100, count: e => e.won && !e.showdown ? 1 : 0 },
    ], [
      { id: "twopair2", text: "Win 2 showdowns with two pair or better", need: 2, pay: 200, count: e => e.won && e.showdown && e.cat >= 2 ? 1 : 0 },
      { id: "straight1", text: "Win with a straight or better", need: 1, pay: 200, count: e => e.won && e.showdown && e.cat >= 4 ? 1 : 0 },
      { id: "pot1000", text: "Win a pot of 1,000 or more", need: 1, pay: 200, count: e => e.won && e.pot >= 1000 ? 1 : 0 },
    ], [
      { id: "out2", text: "Knock out 2 players", need: 2, pay: 300, count: e => e.knocked },
      { id: "top1", text: "Finish a game in the top half", need: 1, pay: 300, count: e => e.place && e.place <= e.players / 2 ? 1 : 0 },
      { id: "showdown4", text: "Win 4 showdowns", need: 4, pay: 300, count: e => e.won && e.showdown ? 1 : 0 },
    ],
  ];
  const GOAL = Object.fromEntries(GOALS.flat().map(g => [g.id, g]));
  /* Looks open at a level. The first of each kind is yours from the start. */
  const LOOKS = [
    { id: "baize", kind: "felt", name: "Baize", at: 1, css: ["#1b5a4a", "#0f382e"] },
    { id: "ocean", kind: "felt", name: "Ocean", at: 2, css: ["#1c4a78", "#0d2a4a"] },
    { id: "plum", kind: "felt", name: "Plum", at: 4, css: ["#5b3479", "#2c1640"] },
    { id: "slate", kind: "felt", name: "Slate", at: 6, css: ["#49535c", "#22282d"] },
    { id: "midnight", kind: "felt", name: "Midnight", at: 10, css: ["#2a3170", "#10143a"] },
    { id: "oxblood", kind: "back", name: "Oxblood", at: 1, css: ["#6d1a25", "rgba(217,171,79,.35)"] },
    { id: "royal", kind: "back", name: "Royal", at: 3, css: ["#1d2d5c", "rgba(232,196,110,.5)"] },
    { id: "noir", kind: "back", name: "Noir", at: 5, css: ["#111114", "rgba(224,176,79,.45)"] },
    { id: "sakura", kind: "back", name: "Sakura", at: 8, css: ["#d9738f", "rgba(255,255,255,.5)"] },
    { id: "forest", kind: "back", name: "Forest", at: 12, css: ["#1f5a3c", "rgba(243,237,224,.4)"] },
  ];
  const fresh = () => ({ chips: START_CHIPS, xp: 0, open: 1, room: "backroom", felt: "baize", back: "oxblood", gift: { day: "", n: 0 }, goals: { day: "", list: [] }, hands: Array(9).fill(0) });
  const dayKey = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

  /* ---------- Levels ---------- */
  function levelOf(xp) {
    let level = 1, need = 100;
    while (xp >= need) { xp -= need; level++; need += 50; }
    return { level, have: xp, need };
  }
  /** Adds experience; returns the looks and level it opened. */
  function addXp(p, n) {
    const a = levelOf(p.xp).level; p.xp += n; const b = levelOf(p.xp).level;
    return b > a ? [{ kind: "level", level: b, looks: LOOKS.filter(l => l.at > a && l.at <= b) }] : [];
  }

  /* ---------- Days ---------- */
  function newDay(p, day) {
    if (p.goals.day === day) return;
    let h = 2166136261; for (const c of day) h = Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0;
    p.goals = { day, list: GOALS.map((row, k) => ({ id: row[(h >>> (k * 5 + 3)) % row.length].id, n: 0, done: false })) };
  }
  const giftReady = (p, day) => day > p.gift.day;
  const giftSize = p => GIFTS[p.gift.n % GIFTS.length];
  /** The gift ladder moves one step each day you visit. Days away don't move it back. */
  function takeGift(p, day) {
    if (!giftReady(p, day)) return 0;
    const n = giftSize(p); p.chips += n; p.gift = { day, n: p.gift.n + 1 }; return n;
  }

  /* ---------- Hands and games ---------- */
  /** What a finished hand meant for one seat. */
  function handEvent(s, me) {
    const r = s.result, p = s.seats[me], won = p.stack > p.start;
    return { won, showdown: r.showdown, cat: r.showdown && !p.folded ? r.values[me] >> 20 : -1, pot: r.won[me], flop: s.board.length >= 3 && !(p.folded && p.foldedAt === 0),
      knocked: won ? s.seats.filter((q, i) => i !== me && q.place > 1 && q.total > 0).length : 0, place: p.place, players: s.seats.length };
  }
  /** Counts a hand. Returns notices to show: { kind: "goal" | "first" | "level", ... }. */
  function countHand(p, e, day) {
    newDay(p, day);
    const out = [];
    for (const g of p.goals.list) {
      const def = GOAL[g.id]; if (g.done || !def) continue;
      g.n = Math.min(def.need, g.n + def.count(e));
      if (g.n >= def.need) { g.done = true; p.chips += def.pay; out.push({ kind: "goal", text: def.text, pay: def.pay }, ...addXp(p, 25)); }
    }
    if (e.won && e.showdown) { if (!p.hands[e.cat]++) out.push({ kind: "first", cat: e.cat }); }
    if (e.won) out.push(...addXp(p, 10 + (e.cat >= 4 ? 20 : 0)));
    return out;
  }
  const roomOf = id => ROOMS.find(r => r.id === id) || ROOMS[0];
  const isOpen = (p, id) => ROOMS.indexOf(roomOf(id)) <= p.open;
  function prize(buyIn, players, place) { return Math.round(buyIn * players * (SHARES[players][place - 1] || 0)); }
  function payIn(p, id) {
    const r = roomOf(id);
    if (!isOpen(p, r.id) || p.chips < r.buyIn) return false;
    p.chips -= r.buyIn; return true;
  }
  function topUp(p) { if (p.chips >= TOP_UP) return false; p.chips = TOP_UP; return true; }
  /** Settles a finished game. */
  function endGame(p, { room, buyIn, players, place }) {
    const won = prize(buyIn, players, place), k = ROOMS.indexOf(roomOf(room)); p.chips += won;
    let opened = null;
    if (place === 1 && buyIn && k === p.open && ROOMS[k + 1]) { p.open = k + 1; opened = ROOMS[k + 1]; }
    return { won, opened, topped: topUp(p), notices: addXp(p, place === 1 ? 100 : 30) };
  }
  return { ROOMS, GIFTS, GOAL, GOALS, LOOKS, TOP_UP, fresh, dayKey, levelOf, addXp, newDay, giftReady, giftSize, takeGift, handEvent, countHand, roomOf, isOpen, prize, payIn, topUp, endGame };
})();
if (typeof module !== "undefined") module.exports = PROGRESS;

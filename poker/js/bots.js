/* Bot decisions. A bot gets viewFor(match, seat): its own cards and what is public, never the deck or other hands.
 * It deals the rest of the hand out many times to estimate its chance of winning, then weighs that against the price. */
const BOTS = (() => {
  const E = typeof module !== "undefined" ? require("./engine.js") : { evaluate, legal, potTotal };
  /* rolls: deals imagined per decision; noise: misjudgement; reads: whether raises make it fear stronger hands;
     sticky: how much it over-calls; nerve: how much of its character's aggression and bluffing it uses. */
  const LEVELS = {
    easy:   { rolls: 60,  noise: .16, reads: false, sticky: .12, nerve: .35 },
    normal: { rolls: 120, noise: .11, reads: true,  sticky: .08, nerve: .55 },
    hard:   { rolls: 500, noise: .02, reads: true,  sticky: 0,   nerve: 1 },
  };
  /* Every starting hand's place in the pecking order, 0 (aces) to 1 (worst), from the Chen formula. */
  const pct = new Float32Array(52 * 52);
  {
    const pts = r => [1, 1.5, 2, 2.5, 3, 3.5, 4, 4.5, 5, 6, 7, 8, 10][r], all = [];
    for (let a = 0; a < 52; a++) for (let b = 0; b < a; b++) {
      const x = Math.max(a % 13, b % 13), y = Math.min(a % 13, b % 13), gap = x - y - 1;
      let v = pts(x);
      if (x === y) v = Math.max(5, v * 2);
      else { v -= [0, 1, 2, 4][gap] ?? 5; if (gap <= 1 && x < 10) v += 1; if ((a / 13 | 0) === (b / 13 | 0)) v += 2; }
      all.push([v + x / 100 + y / 1000, a, b]);
    }
    all.sort((p, q) => q[0] - p[0]).forEach(([, a, b], k) => { pct[a * 52 + b] = pct[b * 52 + a] = k / all.length; });
  }
  const rankOf = hole => pct[hole[0] * 52 + hole[1]];

  /** Chance of winning (a split counts as a share) against the players still in. */
  function equity(view, seat, rolls, reads, rand) {
    const mine = view.seats[seat].hole, used = new Set(mine.concat(view.board)), pack = [];
    for (let c = 0; c < 52; c++) if (!used.has(c)) pack.push(c);
    const raised = view.seats.some(p => p.heat > 0);
    const ranges = view.seats.filter((p, i) => i !== seat && !p.folded)
      .map(p => !reads ? 1 : p.heat >= 3 ? .1 : p.heat === 2 ? .17 : p.heat === 1 ? .33 : raised ? .6 : 1);
    let score = 0;
    for (let n = 0; n < rolls; n++) {
      let k = 0; // pack[0..k) is already dealt in this roll
      const draw = () => { const j = k + Math.floor(rand() * (pack.length - k)), c = pack[j]; pack[j] = pack[k]; pack[k++] = c; return c; };
      const theirs = ranges.map(r => {
        for (let t = 0; ; t++) { const a = draw(), b = draw(); if (t > 14 || pct[a * 52 + b] <= r) return [a, b]; k -= 2; }
      });
      const board = view.board.slice(); while (board.length < 5) board.push(draw());
      const me = E.evaluate(mine.concat(board)); let ties = 1;
      for (const h of theirs) { const v = E.evaluate(h.concat(board)); if (v > me) { ties = 0; break; } if (v === me) ties++; }
      if (ties) score += 1 / ties;
    }
    return score / rolls;
  }

  function decide(view, seat, level = "normal", rand = Math.random) {
    const cfg = LEVELS[level], me = view.seats[seat], L = E.legal(view, seat), bb = view.bb;
    const base = me.style || { loose: .5, aggro: .5, bluff: .3 };
    const loose = base.loose - .5, aggro = base.aggro * cfg.nerve, bluff = base.bluff * cfg.nerve;
    const rivals = view.seats.filter((p, i) => i !== seat && !p.folded).length;
    const pot = E.potTotal(view), price = L.toCall / (pot + L.toCall || 1);
    const eq = Math.min(1, Math.max(0, equity(view, seat, cfg.rolls, cfg.reads, rand) + (rand() + rand() - 1) * cfg.noise));
    const edge = eq * (rivals + 1); // 1 is an average hand against this many players
    const raiseTo = to => {
      if (!L.raise) return { type: "call" };
      to = Math.max(L.min, Math.round(to / 5) * 5);
      if (to >= L.max * .7) to = L.max; // no point leaving crumbs behind
      return { type: "raise", to: Math.min(to, L.max) };
    };
    const giveUp = { type: L.check ? "call" : "fold" };

    if (view.street === 0) {
      const rank = rankOf(me.hole), deep = me.stack + me.bet, before = view.seats.reduce((a, p) => a + p.heat, 0);
      // Short of chips: all in or fold.
      if (deep <= bb * 9 && L.raise) {
        const range = (before ? .14 : .2 + (9 - deep / bb) * .025 + Math.max(0, 3 - rivals) * .1) * (1 + loose * .5);
        if (rank < range) return raiseTo(L.max);
        return L.check || eq > price + .08 ? { type: "call" } : giveUp;
      }
      const seats = Math.max(1, rivals), open = Math.min(.75, .16 + .3 / seats) * (1 + loose * .8);
      if (before === 0) {
        if (rank < open && rand() < .45 + aggro * .55) {
          const limpers = view.seats.filter((p, i) => i !== seat && !p.folded && p.last === "Call").length;
          return raiseTo(bb * (2.4 + rand() * .8 + limpers));
        }
        if (L.check) return giveUp;
        return rank < open * 1.45 + cfg.sticky * 2 ? { type: "call" } : giveUp;
      }
      if (rank < .035 / before + aggro * .02 || (before === 1 && rank < .3 && rand() < bluff * .08)) return raiseTo(view.curBet * (2.6 + rand() * .6));
      const need = price + .05 * before - loose * .08 - cfg.sticky;
      return L.check || (eq > need && rank < (.34 + loose * .25 + cfg.sticky * 2) / before) ? { type: "call" } : giveUp;
    }

    const size = pot * (.42 + rand() * .3 + (eq > .8 ? .15 : 0));
    if (L.check) {
      if (edge > 1.25 && eq > .5 && rand() < .4 + aggro * .6) return raiseTo(size);
      if (rand() < bluff * (rivals === 1 ? .38 : .1)) return raiseTo(pot * .5);
      return giveUp;
    }
    const wars = view.seats.reduce((a, p) => a + (p.bet > 0 && p.heat > 1 ? 1 : 0), 0);
    if (eq > .74 + wars * .05 - aggro * .05 && rand() < .5 + aggro * .5) return raiseTo(view.curBet + (pot + L.toCall) * (.55 + rand() * .3));
    if (eq > price + .03 - loose * .05 - cfg.sticky) {
      // Semi-bluff now and then with cards to come.
      if (view.street < 3 && rivals === 1 && eq > .35 && rand() < bluff * .12) return raiseTo(view.curBet * 2.6);
      return { type: "call" };
    }
    return giveUp;
  }
  return { decide, equity, rankOf, LEVELS };
})();
if (typeof module !== "undefined") module.exports = BOTS;

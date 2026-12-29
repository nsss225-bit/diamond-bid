# Diamond Poker

No-limit Texas Hold'em for one player against 1, 3 or 5 bots, for phones and computers. Play chips only. It borrows Diamond Bid's characters and card style but shares no code with it, and it isn't part of the store apps.

Run it: open `index.html`, or serve this folder (`npx serve poker`). No build step.

| File | What it holds |
| --- | --- |
| `js/engine.js` | Rules: hand values, betting, side pots, blinds (`BLINDS`, `HANDS_PER_LEVEL`), knock-outs |
| `js/bots.js` | Bot decisions and difficulty (`LEVELS`). Bots only see their own cards and what is public |
| `js/faces.js` | The characters, and how each one plays (`style`) |
| `js/progress.js` | What carries over: chips, rooms, daily gift, goals, levels, looks, hands collected |
| `js/app.js` | Screens, pacing, sound, keyboard, saving in the browser |

House rules for `progress.js`: it never affects the cards or the bots, a missed day costs nothing, players who run out of chips are topped up at once, and chips are never sold.

Tests: `node poker/tests/engine.test.js`, `node poker/tests/progress.test.js`, and `node poker/tests/ui.test.js` (needs Playwright), which plays whole matches at four screen sizes.

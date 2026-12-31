# كش (Kish)

Arabic chess against 12 computer characters, with a game review afterwards: a label for every move, accuracy, an evaluation graph, coach comments, a rough "you played like" rating, and retrying your mistakes. It is separate from Diamond Bid and shares no code with it.

Run it: serve this folder (`npx serve chess`) and open it. No build step.

One file that opens with a double-click, without a server or internet: `node tools/standalone.mjs kish.html`.

| File | What it holds |
| --- | --- |
| `js/bots.js` | The characters: rating, lines, looks, and how well each one thinks |
| `js/brain.js` | How a bot picks its move |
| `js/engine.js` | Queue in front of Stockfish; background analysis gives way to bot moves and hints |
| `js/review.js` | Move labels, accuracy (Lichess's published formula), rating estimate; `ANALYSIS` and `DEEP` set how long each position is searched |
| `js/coach.js` | Arabic names and comments for the review, openings |
| `js/train.js` | Puzzles from the player's mistakes and when each one returns |
| `js/lessons.js`, `js/learn.js` | The learning mode: what it teaches, and how lessons are played. After changing a lesson run `node tools/check-lessons.mjs` |
| `js/daily.js`, `js/report.js`, `js/today.js` | The daily plan, the weakness report, and how both are shown |
| `js/fighters.js`, `models/` | Loads the 3D fighters and plays one striking another |
| `js/duel3d.js` | The duel scene over the flat board |
| `js/board3d.js` | The fighters mod: the board in 3D, with captures fought on the square |
| `blender/build_set.py` | Models the 12 fighters in Blender and exports them to `models/` |
| `blender/strike.py` | Keyframes one piece striking another inside Blender |
| `js/premove.js` | Moves queued while the bot thinks (up to 8) |
| `js/pgn.js` | Reading imported PGN games |
| `js/board.js`, `js/pieces.js`, `js/avatars.js`, `js/sound.js` | Board, drawings, sounds |
| `js/store.js` | Rating, history and settings: this browser, plus the player's private data on claude.ai |
| `js/main.js` | Screens, clocks, buttons |

Tests: `npm test` in this folder (reviews known games with the real engine). `node tools/anchor.mjs <bot> <Stockfish Elo or bot>` and `node tools/calibrate.mjs` check bot strength. Bot ratings and the performance estimate are approximate: they come from small samples of engine games, not from human ratings.

## Third-party parts

- `engine/`: [Stockfish.js](https://github.com/nmrugg/stockfish.js) 18.0.8 lite, **GPL-3.0** (`engine/stockfish-LICENSE.txt`). Anyone who distributes this game must follow that licence, including offering the source; check this before putting it in an app store.
- `lib/chess.js`: [chess.js](https://github.com/jhlywa/chess.js) 1.4.0, BSD-2-Clause.
- `lib/openings.txt`: opening names from the npm package `chess-opening-info` 1.1.1, ISC.
- `js/pieces.js`: chess pieces by Colin M.L. Burnett (Cburnett), BSD licence option.
- `lib/three/`: three.js r169, MIT (`lib/three/LICENSE.txt`).

## 3D fighters

```
pip install bpy
python blender/build_set.py --detail 0.6 --json models --blend chess_set.blend --sheet sheet.png
python blender/strike.py chess_set.blend White_Knight Dark_Pawn --out clash.blend
```

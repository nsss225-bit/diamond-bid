# الناجي الأخير (Last Survivor)

A 30-player desert battle royale (you + 29 bots) in Arabic, for phones and computers. It is separate from Diamond Bid and shares no code with it.

Run it: serve this folder (`npx serve shooter`) and open it. No build step. three.js 0.159.0 loads from jsDelivr.

| File | What it holds |
| --- | --- |
| `js/game.js` | Match rules: weapons (`GUN`), storm phases (`ZONES`), difficulty (`LEVEL`), loot, damage, buggies |
| `js/bots.js` | Bot decisions and getting around walls |
| `js/world.js` | Terrain, mesas, `PLACES`, trees, oasis water, collisions |
| `js/village.js` | Buildings, fort, market, tents, farm, props, fires, lamps, birds |
| `js/materials.js`, `js/post.js` | Procedural surfaces and the after-effects |
| `js/models.js`, `js/fx.js` | People, weapons, buggy, particles, sound |
| `js/player.js`, `js/hud.js`, `js/main.js` | Controls and camera, menus, start-up and automatic quality |

Everything on screen and every sound is made in code; there are no image, model or audio files.

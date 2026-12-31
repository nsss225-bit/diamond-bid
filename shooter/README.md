# الناجي الأخير (Last Survivor)

A 30-player desert battle royale (you + 29 bots) in Arabic, for phones and computers. It is separate from Diamond Bid and shares no code with it.

Run it: serve this folder (`npx serve shooter`) and open it. No build step. three.js 0.159.0 loads from jsDelivr.

| File | What it holds |
| --- | --- |
| `js/game.js` | Match rules: weapons (`GUN`), storm phases (`ZONES`), difficulty (`LEVEL`), loot, damage, buggies |
| `js/bots.js` | Bot decisions and getting around walls |
| `js/world.js` | Terrain, mesas, `PLACES`, trees, oasis water, collisions |
| `js/village.js` | Buildings, fort, market, tents, farm, props, fires, lamps, birds |
| `js/materials.js`, `js/post.js` | Surfaces and the after-effects |
| `js/scan.js`, `assets/` | Photo-scanned surfaces and props, the soldier and camel models, and how they load |
| `tools/` | Python shapes behind the soldier and camel (Blender's `bpy` turns them into meshes) |
| `js/models.js`, `js/fx.js` | People, weapons, buggy, particles, sound |
| `js/player.js`, `js/hud.js`, `js/main.js` | Controls and camera, menus, start-up and automatic quality |

## Where the art comes from

- **Photo scans, [Poly Haven](https://polyhaven.com), CC0 (free, no credit needed):** Cliff Side, Gravelly Sand, Coast Sand 01, Clay Block Wall, Rough Linen; Wooden Crate 02, Wine Barrel 01, Barrel 03, Brass Pot 01, Wicker Basket 01, Wooden Lantern 01, Metal Jerrycan Green, Ammo Box, Bolt Action Rifle 7.62, Boulder 01, Namaqualand Boulder 02 and 05, Wooden Stool 01, Wooden Bucket 01, Dead Tree Trunk 02. They were reduced for phones, recoloured to match the scene, and packed into one atlas.
- **Soldier and camel:** made for this game (`tools/`).
- **The rest** (buildings, buggy, other guns, palms, water, sky, every sound) is made in code.

If the files in `assets/` don't load, the game still runs with its older code-made versions.

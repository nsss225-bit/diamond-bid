# Kip Run

A 3D endless runner for phones and computers: after the end of the world, Kip the monkey runs down a forest trail from the Grinder, a giant scrap machine, collecting banana coins and dodging wrecks and raiders. It is separate from the other games here and shares no code with them.

Run it: serve this folder (`npx serve runner`) and open it. No build step. three.js 0.160.0 and cannon-es 0.20.0 load from jsDelivr.

Swipe or use the arrow keys to change lane, jump and roll. Coins, upgrades and outfits are saved in the browser on that device only.

| File | What it holds |
| --- | --- |
| `js/sim.js` | The rules at a fixed 120 steps a second: gravity, jumps, collisions, power-ups and the track generator. No graphics |
| `js/kip.js` | Kip: animation driven by the rules (stride follows ground speed, jump pose follows vertical speed), tail, outfits, and the cannon-es crash physics |
| `js/world.js`, `js/woods.js` | Old Forest, Lost Town and Burnt Woods; sky, light and the weather, which turns from clear to rain and fog within each level; trees; the trail's surface |
| `js/track.js` | Wrecks, raiders, barriers, coins, power-ups, sparks, the Grinder |
| `js/cars.js` | Loads the five vehicles |
| `js/util.js` | Curved-world shader and mesh helpers |
| `js/audio.js` | All sound and music, made in code |
| `js/main.js` | Loop, camera, controls, menus, shop, missions, automatic quality |
| `assets/kip.json` | The character (a GLB as base64, because some hosts do not serve `.glb`), made by the scripts in `blender/` |
| `assets/wood/`, `assets/land/` | Bark, leaves, litter, earth, rock, wall and clouds, packed from Rust Bowl |
| `assets/cars/` | Rust Bowl's vehicles, each whole and as a wreck, near and far, made smaller by `blender/cars.py` |

## Other runners

Kip is the only runner. To add another, `python mixamo.py character.fbx ../assets/name.json` (in `blender/`, needs `numpy` too) turns a Mixamo character into a runner with Kip's skeleton and moves. Then give it a line in `OUTFITS` (`js/kip.js`) with `file: 'assets/name.json'`. Keep the file out of this public repository: Mixamo's licence does not let the character itself be passed on.

## Look

- `js/film.js` draws the scene in high range, then adds contact shadows, focus, sun shafts, glow, colour grading, grain and drops on the lens. It also holds the soft dust and breath (`Smoke`) and what metal reflects.
- Kip's fur is his own skin drawn in shells (`coat` in `js/kip.js`). His face is seven shape keys made in `blender/kip.py`: blink, wide, lookX, lookY, open, smile and worry; `feel` moves them, and `alive` in `js/main.js` decides what he is feeling.
- If frames take longer than 24 ms, the game drops contact shadows first, then sharpness, then sun shafts and half the fur, then leaf shadows.

## Big moments

One in every 480 m stretch after the first: a falling tree, a bridge or a tunnel. `stage()` in `js/sim.js` places them and decides what can kill him; `js/moments.js` draws them.

- **Tree**: cracks about 3 s ahead and is down across all lanes at least 1.35 s before he gets there. Low: jump. High: roll.
- **Bridge**: planks drop out ahead (`hole`), and everything behind him falls in. The end is always clean and is followed by 2.6 s of empty trail, because the camera looks back. The Grinder cannot cross and has to go round. With reduced motion on, the camera stays put.
- **Tunnel**: `uRift` in `js/util.js` raises the forest over it (or sinks it for the ravine) and takes the daylight away inside. No rain, an echo, and light only from four old lamps and the Grinder.

The scans are from Poly Haven (CC0), cut down by `blender/props.py` into `assets/props` (about 1 MB).

## Bends and hills

`js/way.js` holds the path the trail is laid along. The rules in `js/sim.js` still run on a straight, flat line, so nothing about the game changes; the shader (`WAY` in `js/util.js`) and the camera (`Way.bend`) lay everything along the path as seen from where Kip is. It is straight for the first 60 m and winds fully from 1 km. Any new `ShaderMaterial` for things on the trail has to go through `way()` too. `tests/sim.test.js` checks that no hill or bend hides what is coming.

## Weight and menace

- The rules in `js/sim.js` still move Kip at once; `js/kip.js` makes it look like effort. `leap` finds a barrier to vault, `duck` slides under a beam or rolls, `turnIn` plants a foot to change lane, `height` keeps jumps low when there is nothing to climb.
- Scrap and hanging gear are drawn in `js/track.js`. In the rules they are still called `coin`, `double`, `shield` and so on, so that saved games keep working.
- `devour` in `js/main.js` lets the Grinder eat what Kip has passed and throw the pieces ahead (always beside the lanes). `prowl` sends it back through the trees; every tree knows where it stands (`base`), so the shader in `js/util.js` can topple it.

## One file, no internet

`node offline.mjs kip-run.html` packs the game into a single page that opens with a double click. It needs `esbuild`, `three@0.160.0` and `cannon-es@0.20.0` in `node_modules`, here or in a folder given as the second argument.

## Checks

`node runner/tests/sim.test.js [how many tracks] [first track]` tests the rules, then searches each generated track for a safe way through at human input speed (one move every 0.3 s). Default is 3 tracks, about 10 seconds each.

## Rebuilding Kip

Needs Python 3.11 with `bpy` 4.5 and `pillow`. From `blender/`:

    python kip.py --size 2048 --out ../assets/kip.json --blend kip.blend

`kip.py` builds the body, rig and export, `kip_paint.py` paints the texture, `kip_anim.py` makes the clips, `kip_preview.py` renders previews.

## Credits

- Scout: made from [Light Utility 4x4](https://vinish.dev/free-3d-models/) by vinish.dev, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/), changed.
- Ripper: Wasteland Interceptor "Rustfang", made with WillItBlender, CC0.
- Rust Bowl lists its surface and forest scans as coming from ez-tree, Poly Haven (CC0) and TextureCan.

# Kip Run

A 3D endless runner for phones and computers: Kip the monkey runs the railway, collects banana coins and dodges trains. It is separate from the other games here and shares no code with them.

Run it: serve this folder (`npx serve runner`) and open it. No build step. three.js 0.160.0 and cannon-es 0.20.0 load from jsDelivr.

Swipe or use the arrow keys to change lane, jump and roll. Coins, upgrades and outfits are saved in the browser on that device only.

| File | What it holds |
| --- | --- |
| `js/sim.js` | The rules at a fixed 120 steps a second: gravity, jumps, collisions, power-ups and the track generator. No graphics |
| `js/kip.js` | Kip: animation driven by the rules (stride follows ground speed, jump pose follows vertical speed), tail, outfits, and the cannon-es crash physics |
| `js/world.js`, `js/woods.js` | Tag Town, Old Forest and Coconut Bay; sky and light; trees |
| `js/track.js` | Trains, barriers, coins, power-ups, sparks, the guard robot |
| `js/util.js` | Curved-world shader and mesh helpers |
| `js/audio.js` | All sound and music, made in code |
| `js/main.js` | Loop, camera, controls, menus, shop, missions, automatic quality |
| `assets/kip.json` | The character (a GLB as base64, because some hosts do not serve `.glb`), made by the scripts in `blender/` |
| `assets/wood/` | Bark, leaves, litter and gravel, packed from the Rust Bowl forest |

## Checks

`node runner/tests/sim.test.js [how many tracks] [first track]` tests the rules, then searches each generated track for a safe way through at human input speed (one move every 0.3 s). Default is 3 tracks, about 10 seconds each.

## Rebuilding Kip

Needs Python 3.11 with `bpy` 4.5 and `pillow`. From `blender/`:

    python kip.py --size 2048 --out ../assets/kip.json --blend kip.blend

`kip.py` builds the body, rig and export, `kip_paint.py` paints the texture, `kip_anim.py` makes the clips, `kip_preview.py` renders previews.

## Credits

Rust Bowl lists its forest scans as coming from ez-tree, Poly Haven and TextureCan.

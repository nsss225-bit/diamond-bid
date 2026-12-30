# Ghosthand

A third- and first-person stealth sniper mission set in 2491. You start on a ridge above an occupied base and have to kill all 24 soldiers and Marshal Halex, using a suppressed smart rifle, an artificial hand, a ten-second invisible shield, and whatever the valley offers. It is separate from Diamond Bid and from `/shooter`; only the post-processing chain was adapted from the latter.

Run it: serve this folder (`npx serve ghosthand`) and open it. No build step. three.js 0.170.0 loads from jsDelivr. Add `?q=0`, `1` or `2` to force the graphics level.

| File | What it holds |
| --- | --- |
| `js/core.js` | Shared state `G`, difficulty (`DIFF`), maths, noise |
| `js/world.js` | Terrain, trenches, the base, collision, line of sight, baked lamp light, pathfinding |
| `js/ai.js` | Who stands where (`ROSTER`), sight, hearing, searching, fighting, the alarm |
| `js/devices.js` | Cameras, lasers, drones, power core, crane, boulders, barrels, car alarms, birds |
| `js/weapon.js` | Two weapon slots, ballistics, scope, suppressor heat, stones |
| `js/guns.js`, `js/vehicles.js` | Detailed weapon, arm, dropship, truck and warship models, built in code |
| `js/body.js`, `js/moves.js` | The player's body: animation blending, stances, aiming, holstering; the movement clips |
| `js/player.js` | Input, both cameras, movement, climbing, shield, takedowns, hacking |
| `js/soldier.js` | Soldier model, weapon IK, ragdoll |
| `js/gfx.js`, `js/fx.js` | Sky, scanned surfaces, after-effects; particles, recorded and synthesised sound |
| `js/models.js` | Packed tree, bush, plant and rock meshes |
| `js/hud.js`, `js/main.js` | HUD; mission flow, bullet camera, frame loop, automatic quality |

Controls follow PUBG: `WASD`, `Shift` sprint, `C` crouch, `Z` prone, `Space` jump or climb, `Q`/`E` lean, `Alt` free look, `V` first/third person, right click to scope or hold to shoulder-aim, `R` reload, `F` interact, `1`/`2` weapons, `H` holster, `G` stone, `M` map. The game's own: `X` shield, `B` thermal. Phones get a matching on-screen layout.

## Where the assets come from

- Surfaces, sky and some decals: Poly Haven and ambientCG (CC0)
- Crates, barriers, barrels, desks, cameras, rocks, ferns, stores and vehicles under covers: Poly Haven 3D scans (CC0), simplified in Blender and packed in `js/hd-data.js` + `assets/hd/`
- Trees, bushes and grasses: LOLIPOP, @lolipop_1707 (CC BY 4.0), repacked and simplified
- Rocks: rubberduck, OpenGameArt (CC0)
- Player movement: Universal Animation Library by Quaternius (CC0), retargeted to the soldier's skeleton
- Sounds: CC0 recordings from Kenney, OpenGameArt and Freesound (including Nox_Sound and moai15)
- `assets/soldier.*`: the "Vanguard" character from Adobe Mixamo, repacked from the three.js example `Soldier.glb`. The game loads the copy in `js/soldier-model.js`, because some hosts will not serve `.glb` files.

Weapons, the artificial arm, vehicles and the base are modelled in code.

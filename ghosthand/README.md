# Ghosthand

A first-person stealth sniper mission set in 2491. You start on a ridge above an occupied base and have to kill all 24 soldiers and Marshal Halex, using a suppressed smart rifle, an artificial hand, a ten-second invisible shield, and whatever the valley offers. It is separate from Diamond Bid and from `/shooter`; only the post-processing chain was adapted from the latter.

Run it: serve this folder (`npx serve ghosthand`) and open it. No build step. three.js 0.170.0 loads from jsDelivr. Add `?q=0`, `1` or `2` to force the graphics level.

| File | What it holds |
| --- | --- |
| `js/core.js` | Shared state `G`, difficulty (`DIFF`), maths, noise |
| `js/world.js` | Terrain, trenches, the base, collision, line of sight, baked lamp light, pathfinding |
| `js/ai.js` | Who stands where (`ROSTER`), sight, hearing, searching, fighting, the alarm |
| `js/devices.js` | Cameras, lasers, drones, power core, crane, boulders, barrels, car alarms, birds |
| `js/weapon.js` | Rifle and hands, ballistics, scope, suppressor heat, stones |
| `js/player.js` | Input, movement, climbing, shield, takedowns, hacking |
| `js/soldier.js` | Soldier model, weapon IK, ragdoll |
| `js/gfx.js`, `js/fx.js` | Sky, surfaces, after-effects; particles and synthesised sound |
| `js/hud.js`, `js/main.js` | HUD; mission flow, bullet camera, frame loop, automatic quality |

`assets/soldier.*` is the "Vanguard" character with idle, walk and run animations from Adobe Mixamo, repacked from the three.js example `Soldier.glb`. The game loads the copy in `js/soldier-model.js`, because some hosts will not serve `.glb` files. Everything else is made in code.

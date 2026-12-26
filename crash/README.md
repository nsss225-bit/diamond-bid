# Rust Bowl

A 3D car-crash game with three modes: Arena (four scrap-built war cars in one ring, last one running wins the round) and Death race (4.4 km of canyons, tunnels, fire grates and swinging spiked balls round the outside of the amphitheatre; wrecked cars come back after a moment) and Forest rally (2.9 km of wet trail through a misty forest). There are five cars, four per match. One to four people on one device; bots drive the empty seats. In a race with several people the screen is split. English and Arabic. It is separate from Diamond Bid.

Run it: serve this folder (`npx serve crash`) and open it. No build step. three.js 0.159.0 loads from jsDelivr.

| | Drive | Nitro | Weapon |
| --- | --- | --- | --- |
| One player | WASD or arrows | Shift or Q | Space or E |
| Player 1 | WASD | Q | E |
| Player 2 | Arrows | Right Shift | Enter |
| Player 3 | IJKL | U | O |
| Player 4 | Numpad 8 4 5 6 | Numpad 7 | Numpad 9 |
| Gamepad | Stick, RT, LT | A | X or B |
| Touch (one player) | Two arrows on the left, gas is automatic, Brake on the right | Button | Button |

| File | What it holds |
| --- | --- |
| `js/cars.js` | The five cars: numbers (`DEFS`), loading, added armour, denting and parts that tear off |
| `js/race.js` | The death race: track line, cliffs, tunnels, traps, props, laps and places (`RACE`), bot drivers (`RACER`) |
| `js/forest.js` | The forest stage: trail, trees, ferns, mud (`FOREST`, laid over `RACE` by `RACE.use`) |
| `js/physics.js` | Rigid bodies (cannon-es): suspension, tyres, rollovers and self-righting, loose parts, barrels, and the tyre marks |
| `lib/cannon-es.js` | cannon-es 0.20.0 (MIT), wrapped as a plain script |
| `js/game.js` | Match rules, driving, collisions, weapons, crates, closing fire, cameras, bot drivers (`BOT`, `LEVEL`) |
| `js/arena.js` | Ground height, ramps, amphitheatre, gate, spikes, tower, crowd, fire ring |
| `js/amphi-model.js` | The amphitheatre, generated: `python3 -I tools/convert_arena.py <file.glb>` |
| `js/rally.js` | The roadside of the race (crowd spots, tape, banners, camps, power lines, trees, stones) and the co-driver (`CODRIVER`) |
| `js/people.js` | People: baked skeleton poses, the instanced `Crowd` that watches the cars |
| `js/ui.js` | Words in both languages, menus, plates, controls |
| `js/fx.js`, `js/main.js` | Particles and sound; start-up and picture set-up (always full quality) |
| `js/util.js`, `js/materials.js`, `js/post.js` | Started from `shooter/`; `materials.js` adds wet ground and storm light, `post.js` adds motion blur, puddle reflections and the film grade |
| `models/cover.jpg` | Loading screen picture, taken from the game |

`js/ripper-model.js` and `models/ripper-steel.jpg` are generated: run `python3 tools/convert_ripper.py <file.glb>` to rebuild them.

Ripper is "Wasteland Interceptor - Rustfang", made with [WillItBlender](https://willitblender.dev/assets/20c67f79-9122-4380-a7ce-c78a9547ec5a), CC0 1.0. Quill's body (`js/quill-model.js`, `models/quill-*.jpg`) comes from a supplied `post-apocalyptic-armored-car.glb`, cut up by `tools/split_quill.py`; the file carries no licence, so confirm its terms before selling the game. Fang, Hauler and Scout are made by `python3 -I tools/convert_cars.py <buggy.glb> <truck.glb> <4x4.glb>`. Fang (a supplied desert buggy) and Hauler (a supplied `overland-expedition-truck.glb`) carry no licence in their files either, so confirm those too. Scout is based on "Light Utility 4x4" by [vinish.dev](https://vinish.dev/free-3d-models/), [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/), cut into parts and repainted with armour and a gun added; that credit must stay with the game.

Everything else on screen and every sound is made in code.

The arena is "Roman amphitheatre, small (generic)" by Innerscene Corp (innerscene.com), CC0 1.0, reshaped to fit the ring.

## The forest

`RACE.use('forest')` swaps the canyon for `FOREST` and frees the old track first. About 16,000 trees are instanced: full models near, simpler ones further off, pictures of themselves in the distance (`Wood`). The mist is a pass in `js/post.js` (`mist`) that walks through the air and checks the sun's shadow map, which gives the light shafts. The colour grade is in the `final` pass, on when `U.wood` is 1. Bark, leaves and leaf litter are made by `tools/prepare_forest.py` from the npm package `@dgreenheck/ez-tree` 1.1.0 (MIT).

## Weather

The menu offers Dry and Storm (`SET.sky`). `GFX.weather()` switches the lights, reflections and the shared `U.storm` / `U.wet` values that the sky, ground and picture shaders read. Rain is the `Rain` class in `js/fx.js`. Motion blur, camera shake and lightning flashes are off for people who ask for reduced motion.

## Scanned surfaces and skies

`models/{sandstone,rock,dirt,gravel}-{a,b}.jpg` are photographed ground and rock, `models/sky-{day,storm}.jpg` are 360 degree photographs. All come from [Poly Haven](https://polyhaven.com/license) and are CC0. `a` holds colour, `b` holds the bumps (red, green) and roughness (blue). `tools/prepare_scans.py` makes them. `loadScans()` in `js/materials.js` loads them.

## Steering

`PHY.drive` in `js/physics.js` gives human drivers a wheel that takes time to turn and less lock at speed. `SENS` holds the Calm, Normal and Quick settings from the pause screen. Computer drivers steer without it. On a phone, braking in a bend is a drift, and with no thumb on the arrows the car gently follows the road (`INPUT.read` in `js/ui.js`). `PACE` in `js/physics.js` sets how fast every car is.

## The boulder cliffs

`js/cliff-model.js` holds the scanned [Namaqualand Cliff 01](https://polyhaven.com/a/namaqualand_cliff_01) at three levels of detail. `RACE.cliffs()` in `js/race.js` bends it along every canyon wall and sets out rock piles. `cliffMat()` in `js/materials.js` colours it. `tools/pack_cliff.py` makes the model file. `tools/prepare_scans2.py` makes `cliff`, `redsand`, `wall` and `sky-day` from the Poly Haven downloads, so run it after `prepare_scans.py`, which writes an older `sky-day.jpg`.

## Rally driving

- Cameras: close, far and bonnet. Change with C, Y on a gamepad, the camera button, or in the pause menu.
- `PHY.lean()` in `js/physics.js` moves the car body on springs. It is only for the eye: grip, speed and the computer drivers do not use it.
- `dirty()` in `js/cars.js` puts road dirt over each car's own paint. It builds up as the car drives.
- The co-driver reads bends from the track's curvature. 6 is gentle, 1 is very tight. It speaks with the browser's own voice, if the device has one.

## People

`tools/make_people.py` builds `js/people-model.js` and `models/p0..5.webp` from the data folder of MakeHuman 1.1.1 (Ubuntu package `makehuman-data`). That package's files are marked AGPL 3, so check the licence before giving the game to others.

## Phones

Touch devices load `models/*.bin` instead of the `.jpg` and `.webp` pictures (`TEX` in `js/materials.js`). They are the same size in pixels, but stay compressed on the graphics chip: about 65 MB instead of 390 MB. Run `tools/pack_astc.py <name>` after changing a picture. If a phone closes the page by itself, the menu says where it happened on the next visit (`GFX.mark`).

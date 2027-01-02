# Ghosthand: Whitebox

A browser stealth game in an occupied far-future camp. You start in the trees and work north through a motor pool, a bunker, a field of trenches and a command post, where the commander is in the war room. There are 42 enemies: guards, rushers, marksmen, snipers, heavies and the commander, plus three scout drones. You carry an M4 and a suppressed sniper rifle, can switch between first and third person, and can vault, climb, slide and roll. Serve the folder with any static web server and open `index.html` (three.js loads from jsDelivr; there is no build step).

Guards notice you gradually: distance, crouching, moving and shade all count, and crouching in long grass hides you until they are close. One who is unsure walks over to look; one who is sure needs a moment to tell the others. Cameras and laser lines raise a 30-second alarm and can be shot out. Hold G to throw a decoy that plays footsteps; press E once you have been noticed for a ten-second shield that makes you invisible until you shoot.

The metal hand (X, or the Hand button) does whatever fits what is in front of you: pulls a guard off an edge, into the grass or off their feet; takes over a camera, a drone or a tank; or sends a pulse that shows enemies through walls. A great long shot is followed by a bullet camera, which any key or touch ends.

Heavies wear armour that must be broken first, fastest from behind. A sniper's scope flashes before the shot. Drones search the grass. In the command post you do two of three jobs: cut the power (no cameras or lasers, poor sight, and the commander cannot lock the doors or recharge his shield), free a prisoner (who fights beside you), or blow up the dish (nobody can call for help). Then the war room opens. The commander locks you in, goes unseen behind a shield, calls guards and runs for the tank; take the tank over beforehand and it is a trap. The run ends with a score, and points unlock scopes, camouflage and hand upgrades (kept in the browser).

Enemies run to places you can't see, come up or step out to shoot, and hide again. Rounds passing close keep them down. They remember where they last saw you, only two shoot at a time, and one goes round the side while the others keep you busy.

| File | What it does |
|---|---|
| `js/main.js` | Player, guards, camera, input, game flow |
| `js/body.js` | Character animation: mocap legs, aiming layer, hands solved onto the rifle |
| `js/gear.js` | Cameras, laser lines, the alarm, the footstep decoy, the ten-second shield |
| `js/hand.js` | The metal hand: what it can do right now, pull, hack, pulse |
| `js/units.js` | Heavy armour, scope flash, outlines through walls, the commander's shield, the prisoner |
| `js/ops.js` | The three jobs, the war room doors, the commander's fight, both tanks |
| `js/reel.js` | The bullet camera |
| `js/bake.js` | Which patch of the baked light picture belongs to which surface |
| `bake/` | Makes the baked light: `export.cjs` (camp out of the game), `bake.py` (Blender traces it), `pack.py` (writes `assets/light_*.webp`) |
| `js/score.js` | Score, points, unlocks |
| `js/level.js` | The layout: blocks, tunnels, offices, trenches, towers, trees, equipment, sections, enemy posts |
| `js/camp.js` | Draws what is not a plain block: trees, grass, sandbags, equipment, lamps, holograms, the hills outside |
| `js/world.js` | Concrete, paving and steel surfaces, light, sky, shadows, ray, ledge and cover tests, routes |
| `js/post.js` | Eye adaptation, bloom, camera motion blur, film curve |
| `js/rag.js` | Falling bodies: a captured fall given weight, so it hits walls, slides down them and drops off roofs; dropped rifles |
| `js/fx.js` | Muzzle flash, tracers, dust, casings, blood; rifle and footstep sound (distance, tunnel echo) |
| `js/tac*.js`, `js/swat*.js`, `js/m4.js`, `js/sniper.js` | Packed models and retargeted movement |
| `js/kit.js`, `js/scifi.js`, `js/trees.js`, `js/drone.js` | Packed camp equipment and trees; each has one texture sheet in `assets/` (colour; normals; roughness, metal and glow) |
| `assets/hd_*` | Sharper pictures for Balanced and High: 2K rifles, earth and steel, 4K camp equipment and paving, and a fine concrete grain. Light never loads them; phones get the 4K ones on High only |

## Credits

Models from Sketchfab, CC BY 4.0, simplified and re-textured in Blender:

- "Soldier Full Tactical Gear" by 1799danly: https://sketchfab.com/3d-models/850593a8c7114c188395ba1849a66eb9
- "S.W.A.T. Operator" by jeandiz: https://sketchfab.com/3d-models/9e82fabf26194896b5ad4a364d864eab
- "Classic M4" by jeandiz: https://sketchfab.com/3d-models/a747ebdbb3d941ecb09b459c62865a75
- "SV-98M Sniper rifle" by AlexFinsher (suppressor added): https://sketchfab.com/3d-models/bf79b7f1d4304123823bb345848de80f
- "Low Poly Forest Tree Pack" by 99.Miles: https://sketchfab.com/3d-models/5ff5a51e74324845a4e4905f182dfb2b
- "Watch tower" by _SeF_: https://sketchfab.com/3d-models/042f327a0f4c4fc9bf458903666bb257
- "The Aegis Dominator: SCI-FI Heavy Tank" by bukkbeek: https://sketchfab.com/3d-models/2646bea9391b4855bffe7232f445f6de
- "Satellite Comms" by duanesmind: https://sketchfab.com/3d-models/4be56951da39429a963ee12140bbff57
- "Lumen hologram Table" by PolyPhantom: https://sketchfab.com/3d-models/da757533288a40a08e14e35339c581c7
- "Sci-Fi Servers" by bossdeff: https://sketchfab.com/3d-models/37fd7c8ef38d4e5290cf6597394909c8
- "Sci-Fi Computer Desk Console" by dradnon: https://sketchfab.com/3d-models/28c67457f2ef4973a0bbc8b667bb183f
- "Sci fi Case" by KonstantinaBeratze: https://sketchfab.com/3d-models/c59c954c785b4b4488362ef8bb866dfe
- "Sci-Fi Crate Practice 1 [Game Ready]" by matrixrex: https://sketchfab.com/3d-models/3d30cf83a7d549e78d9752cb7cf20dd0
- "Drone Scout HyperX" by Lukas Bobor: https://sketchfab.com/3d-models/da388c84e442474fa5f464a2cc1f32b2
- "Sci-Fi Office Desk" by NavyCalcro: https://sketchfab.com/3d-models/81525ac1145a4b1abc933a6a29b34684

Movement, retargeted from Mixamo clips inside these CC BY 4.0 uploads:

- "Modern Army Soldier with +24 pro Animations" by m152027350: https://sketchfab.com/3d-models/37566d930fa7404f87847b7fca8dca97
- "Game Ready Military Character" by jayb3e: https://sketchfab.com/3d-models/8cd04f8d8ca94f7fb911fef2d3802f13
- "Tactical Soldier (game ready) low poly" by MissingTray1151: https://sketchfab.com/3d-models/2bfce585144d4403a3ddf76a0e65767a
- "Marine_Walk_with_rifle" by dwelfster: https://sketchfab.com/3d-models/094a698e3ddf44cc87385eadea1350e2
- "Sprinting Forward Roll" by user1145: https://sketchfab.com/3d-models/d11859f8d32d4d738e856f0e2c074ff7
- "Running Slide" by 654230026: https://sketchfab.com/3d-models/0f1b3752c1f04c24a23f1ba0e21098b3
- "IKJGB Braced Hang Hop Up" by ikejun3d: https://sketchfab.com/3d-models/4063a670bb4e41df8f60663a102cc751
- "IKJ Climbing To Top" by ikejun3d: https://sketchfab.com/3d-models/c954b3ce53264237aeba7a851d7603a5
- "Climbing Up Wall" by Appsbypaulhamilton: https://sketchfab.com/3d-models/46994bcd45074c1596d79d2bb2d5a975
- "Running Jump" by GameTiger: https://sketchfab.com/3d-models/94e363ad13cf463094e2bc5da9291478
- "Falling Back Death" by ikejun3d: https://sketchfab.com/3d-models/e536fc672e6944d483e4b8c4f9eaaaac
- "Fall Flat" by nathanmiller5wtue: https://sketchfab.com/3d-models/b005fb32c30d439daf5c8e1f3f9eb166
- "Death From Back Headshot" by nathanmiller5wtue: https://sketchfab.com/3d-models/09d400d8f7ef49eda6ee6ca20b90aab0
- "A dying animation" by ranaosama794: https://sketchfab.com/3d-models/5ddc366a34ce45b49100cb5e4490a0c7
- "Dying Backwards" by marinj6: https://sketchfab.com/3d-models/9ab97dd0713c405abcfaee277ad39496
- "Male Character Groin Injury Animation" by LasquetiSpice: https://sketchfab.com/3d-models/238ca3fe4faf41a5979a96e39f61b1a7
- "matt Hit Reaction" by deliaher: https://sketchfab.com/3d-models/cf27be7ef3e04e309091523ab8f89c10

Surfaces from [Poly Haven](https://polyhaven.com), CC0: `concrete_wall_008` (Dario Barresi, Charlotte Baglioni), `concrete_layers_02` (Rob Tuytel), `corrugated_iron_02` (Jenelle van Heerden, Sergej Majboroda), `concrete_pavement_02` (Charlotte Baglioni), `rough_linen` (colormass, Rico Cilliers). Also `brown_mud_dry`, `forrest_ground_01`, `blue_metal_plate` (Rob Tuytel), `excavated_soil_wall` (Amal Kumar).

Equipment from Poly Haven, CC0, simplified: `modern_arm_chair_01` (Vibrant Nordic), `drawer_cabinet` (Ulan Cabanilla), `old_military_crate` (Jack Mavar), `wooden_military_crate` (Prabhjinder Singh), `barrel_03` (Serhii Khromov), `portable_generator` and `flood_lights` (James Ray Cock), `exterior_aircon_unit` (Monsta3D), `power_box_01` (Rico Cilliers, Yann Kervran), `concrete_road_barrier_02` (Amal Kumar). The camouflage and blood were painted for this game.

Sounds, all CC0, cut and mixed into `assets/snd/`. Only rifles and footsteps have sound; explosions use the long rifle's report, slowed down.

- Gunshots: [The Free Firearm Sound Library](https://opengameart.org/content/the-free-firearm-sound-library) by Still North Media (AR-15, AK-47, Tikka T3, Savage 10)
- Magazine, charging handle, empty click: [Gun reload sounds](https://opengameart.org/content/gun-reload-sounds) by SpringySpringo
- Sniper bolt: Freesound 613801 by Krovi
- Footsteps: [Freesound 167685](https://freesound.org/people/cris/sounds/167685/) by cris

## Baked light

The sun's own light and shadows are worked out while you play. Everything that has bounced first (sky light, sun off the ground and walls, lamps and screens) was traced in Blender and is only read back: one picture for blocks and floor, one grid of light in the air for people, guns, equipment, trees and grass. Lamps are kept apart so the command post can lose its power.

Bake again whenever `BOX`, `GLOW`, `HOLO`, `CAVE` or `PROPS` in `js/level.js` change, or the light will no longer fit the walls:

```
node bake/export.cjs <folder>                                # the game page in ?test mode, through Playwright
python bake/bake.py <folder> assets sun 160                  # then sky, lamps, air_sun, air_sky, air_lamps (needs bpy)
python bake/pack.py <folder> assets
```

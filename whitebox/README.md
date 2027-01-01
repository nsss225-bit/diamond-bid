# Ghosthand: Whitebox

A browser action game in a worn concrete training ground. You start in an empty yard and work north through a guarded yard, tunnels, an open field and a stronghold, where the commander is. There are 33 enemies: guards, rushers, marksmen and the commander. You carry an M4 and a suppressed sniper rifle, can switch between first and third person, and can vault, climb, slide and roll. Serve the folder with any static web server and open `index.html` (three.js loads from jsDelivr; there is no build step).

Guards notice you gradually: distance, crouching, moving and shade all count. One who is unsure walks over to look; one who is sure needs a moment to tell the others. Cameras and laser lines raise a 30-second alarm and can be shot out. Hold G to throw a decoy that plays footsteps; press E once you have been noticed for a ten-second shield that makes you invisible until you shoot.

Enemies run to places you can't see, come up or step out to shoot, and hide again. Rounds passing close keep them down. They remember where they last saw you, only two shoot at a time, and one goes round the side while the others keep you busy.

| File | What it does |
|---|---|
| `js/main.js` | Player, guards, camera, input, game flow |
| `js/body.js` | Character animation: mocap legs, aiming layer, hands solved onto the rifle |
| `js/gear.js` | Cameras, laser lines, the alarm, the footstep decoy, the ten-second shield |
| `js/level.js` | The layout: blocks, tunnels, grab bars, sections, enemy posts |
| `js/world.js` | Concrete, paving and steel surfaces, light, sky, shadows, ray, ledge and cover tests, routes |
| `js/post.js` | Eye adaptation, bloom, camera motion blur, film curve |
| `js/rag.js` | Falling bodies: a captured fall given weight, so it hits walls, slides down them and drops off roofs; dropped rifles |
| `js/fx.js` | Muzzle flash, tracers, dust, casings, blood; rifle and footstep sound (distance, tunnel echo) |
| `js/tac*.js`, `js/swat*.js`, `js/m4.js`, `js/sniper.js` | Packed models and retargeted movement |

## Credits

Models from Sketchfab, CC BY 4.0, simplified and re-textured in Blender:

- "Soldier Full Tactical Gear" by 1799danly: https://sketchfab.com/3d-models/850593a8c7114c188395ba1849a66eb9
- "S.W.A.T. Operator" by jeandiz: https://sketchfab.com/3d-models/9e82fabf26194896b5ad4a364d864eab
- "Classic M4" by jeandiz: https://sketchfab.com/3d-models/a747ebdbb3d941ecb09b459c62865a75
- "SV-98M Sniper rifle" by AlexFinsher (suppressor added): https://sketchfab.com/3d-models/bf79b7f1d4304123823bb345848de80f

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

Surfaces from [Poly Haven](https://polyhaven.com), CC0: `concrete_wall_008` (Dario Barresi, Charlotte Baglioni), `concrete_layers_02` (Rob Tuytel), `corrugated_iron_02` (Jenelle van Heerden, Sergej Majboroda), `concrete_pavement_02` (Charlotte Baglioni), `rough_linen` (colormass, Rico Cilliers). The camouflage and blood were painted for this game.

Sounds, all CC0, cut and mixed into `assets/snd/`. Only rifles and footsteps have sound.

- Gunshots: [The Free Firearm Sound Library](https://opengameart.org/content/the-free-firearm-sound-library) by Still North Media (AR-15, AK-47, Tikka T3, Savage 10)
- Magazine, charging handle, empty click: [Gun reload sounds](https://opengameart.org/content/gun-reload-sounds) by SpringySpringo
- Sniper bolt: Freesound 613801 by Krovi
- Footsteps: [Freesound 167685](https://freesound.org/people/cris/sounds/167685/) by cris

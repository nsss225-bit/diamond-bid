# Ghosthand: Whitebox

A browser action game on plain white blocks. You start in an empty yard and work north through a guarded yard, tunnels, an open field and a stronghold, where the commander is. There are 33 enemies: guards, rushers, marksmen and the commander. You carry an M4 and a suppressed sniper rifle, can switch between first and third person, and can vault, climb, slide and roll. Serve the folder with any static web server and open `index.html` (three.js loads from jsDelivr; there is no build step).

Enemies run to places you can't see, come up or step out to shoot, and hide again. Rounds passing close keep them down. They remember where they last saw you, only two shoot at a time, and one goes round the side while the others keep you busy.

| File | What it does |
|---|---|
| `js/main.js` | Player, guards, camera, input, game flow |
| `js/body.js` | Character animation: mocap legs, aiming layer, hands solved onto the rifle |
| `js/level.js` | The layout: blocks, tunnels, grab bars, sections, enemy posts |
| `js/world.js` | Light, sky, shadows, ray, ledge and cover tests, routes |
| `js/post.js` | Eye adaptation, bloom, camera motion blur, film curve |
| `js/fx.js` | Muzzle flash, tracers, dust, casings; rifle and footstep sound (distance, tunnel echo) |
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

Sounds, all CC0, cut and mixed into `assets/snd/`. Only rifles and footsteps have sound.

- Gunshots: [The Free Firearm Sound Library](https://opengameart.org/content/the-free-firearm-sound-library) by Still North Media (AR-15, AK-47, Tikka T3, Savage 10)
- Magazine, charging handle, empty click: [Gun reload sounds](https://opengameart.org/content/gun-reload-sounds) by SpringySpringo
- Sniper bolt: Freesound 613801 by Krovi
- Footsteps: [Freesound 167685](https://freesound.org/people/cris/sounds/167685/) by cris

# Ghosthand: Whitebox

A small third-person shooting range: one detailed soldier, plain white blocks, hard sunlight, eight guards. Serve the folder with any static web server and open `index.html` (three.js loads from jsDelivr; there is no build step).

| File | What it does |
|---|---|
| `js/main.js` | Player, guards, camera, input, game flow |
| `js/body.js` | Character animation: mocap legs, aiming layer, hands solved onto the rifle |
| `js/world.js` | Blocks, light, sky, ray tests, routes |
| `js/post.js` | Eye adaptation, bloom, camera motion blur, film curve |
| `js/fx.js` | Muzzle flash, tracers, dust, casings, sound |
| `js/tac*.js`, `js/swat*.js`, `js/m4.js` | Packed models and retargeted movement |

## Credits

Models from Sketchfab, CC BY 4.0, simplified and re-textured in Blender:

- "Soldier Full Tactical Gear" by 1799danly: https://sketchfab.com/3d-models/850593a8c7114c188395ba1849a66eb9
- "S.W.A.T. Operator" by jeandiz: https://sketchfab.com/3d-models/9e82fabf26194896b5ad4a364d864eab
- "Classic M4" by jeandiz: https://sketchfab.com/3d-models/a747ebdbb3d941ecb09b459c62865a75

Movement, retargeted from Mixamo clips inside these CC BY 4.0 uploads:

- "Modern Army Soldier with +24 pro Animations" by m152027350: https://sketchfab.com/3d-models/37566d930fa7404f87847b7fca8dca97
- "Game Ready Military Character" by jayb3e: https://sketchfab.com/3d-models/8cd04f8d8ca94f7fb911fef2d3802f13
- "Tactical Soldier (game ready) low poly" by MissingTray1151: https://sketchfab.com/3d-models/2bfce585144d4403a3ddf76a0e65767a
- "Marine_Walk_with_rifle" by dwelfster: https://sketchfab.com/3d-models/094a698e3ddf44cc87385eadea1350e2

Sounds: CC0 recordings from Kenney, OpenGameArt and Freesound.

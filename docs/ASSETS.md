# Models and textures

Blender scripts make every model and texture, and the game loads them as GLB and WebP files. Whatever has no model yet
is drawn with simple shapes from code. Those shapes also stand in while a model downloads, or when it cannot be had, so the
game never waits for a file.

```
assets-src/blender/*.py  --Blender-->  client/src/assets/**.glb, .webp  --Vite-->  /assets/<name>-<hash>.glb
        |                                                                                  |
        +--> assets-src/blend/*.blend (to look at)                       ModelLibrary --> instances in the scene
```

![Infected and houses by day](images/models-day.jpg)

![Walker, Runner, Brute and Crawler in the beam of the flashlight](images/models-night.jpg)

## What is finished

| Asset                                | File                                        | Triangles           |
| ------------------------------------ | ------------------------------------------- | ------------------- |
| Walker, Runner, Brute, Crawler       | `zombies/*.glb`, 600 to 800 KB each         | 5000, far away 1000 |
| Pistol, bolo, shotgun (first person) | `weapons/*.glb`, 65 to 145 KB each          | 1100 to 1900        |
| Arms holding a weapon, or fists      | `characters/arms-*.glb`, 130 to 210 KB each | about 3400          |
| Rural house                          | `buildings/house.glb`, 340 KB               | 466                 |
| Soil, grime on walls, sky            | `textures/*.webp`, 145 KB together          |                     |

All of it is about 4.4 MB, downloaded once and then cached for good, because the names contain a hash.

## What is still made of simple shapes

These work in the game but are **placeholders**, roughly in the order in which players notice them:

1. **Survivors**: teammates, with the weapons in their hands.
2. **Weapons in first person**: every one except the pistol, bolo and shotgun. They are held by the new arms.
3. **Vehicles**: jeepney, tricycle, car, motorcycle, truck, bus, tank and helicopter, driven or wrecked.
4. **Buildings**: sari-sari store, clinic, safehouse, bahay kubo, municipal hall, church, garage, filling station, and the
   hospital, army base and bunker. They have the grime texture, but their shape is simple.
5. **Infected**: dog, mushroom, root, carabao and mutation.
6. **Surroundings**: trees, plants, street lamps, fences, road signs.
7. **Props**: generator, barrels, crates, crafting table, stash, furniture.
8. **Items** on the ground, and their pictures in the bag.
9. **Sounds**, which are generated in the browser.

## Making models

You need [Blender](https://www.blender.org) 5.x. Nobody has to open it: the scripts run in the background.

```bash
npm run assets -- walker house     # one or more; walker takes about a minute
npm run assets -- arms:pistol      # one part of a script that makes several models
npm run assets                     # everything, about ten minutes
```

If Blender is not in its usual folder, set `BLENDER` to the full path of the program. Set `BROWNOUT_PICTURES` to a folder to
get pictures of the result as well. The scripts replace files in `client/src/assets` and `assets-src/blend`; commit both.
The same numbers always give the same model, so change the script, not the `.blend` file: the next run overwrites it.

The scripts were not run through Blender MCP. The connection was tested and timed out, so they need only Blender itself.

### How a script works

Bodies, weapons and arms are **sculpted from rounded shapes** (`sculpt.py`), turned into a mesh with millions of details, and
painted corner by corner. `studio.py` then makes a light mesh from it and **bakes** colour, soft shade in the creases (ambient
occlusion) and fine relief into textures. Buildings (`building.py`) are flat pieces with repeating pictures from `surfaces.py`.

| To make                | Start from                                                                  |
| ---------------------- | --------------------------------------------------------------------------- |
| Another human infected | `runner.py`: a `person.Look` with other colours, bulk, clothes and seed     |
| Another weapon         | `bolo.py` or `pistol.py`                                                    |
| Another building       | `house.py`                                                                  |
| Something made by hand | Any `.blend` file that follows the rules below, exported as described there |

### Rules for a GLB

- **Size:** metres. A building stands on y = 0 around its middle; a zombie is 1.75 m tall and is scaled by the game.
- **Direction:** the front looks to -y in Blender, which is +z in the game.
- **Names of objects:** `near` and `far` are the two levels of detail of an infected body, `eyes` its eyes.
- **Names of materials:** `glow-…` shines by itself. `power-light` shines while the town has power. Others are plain.
- **Clips:** 30 frames a second, up to 4 bones for each corner. Upright bodies have `idle`, `search`, `walk`, `chase`,
  `attack`, `notice` and `death`; crawling ones `crawl`, `attack` and `death`. The blow lands at 40% of `attack`.
- **Vertex colours** multiply the texture. Use them for shade.
- **Limits:** 5000 triangles and 900 KB for each file. `client/test/models.test.ts` checks both.

By hand, use File > Export > glTF 2.0 with: format GLB, +Y Up on, modifiers applied, images as WebP, tangents off, and
animations as actions sampled at every frame.

## Using a model in the game

1. Put the file in the right folder of `client/src/assets` and add it to `client/src/models/catalog.ts`.
2. Load it with the `ModelLibrary` of the scene. It downloads each file once and returns `null` when that fails:

```ts
const model = await models.load('house');
if (!model) return; // The simple shapes stay.
for (const { mesh, material } of model.parts) mesh.createInstance('house').position.set(x, 0, z);
```

| Kind of model | Also add it to                                                                      |
| ------------- | ----------------------------------------------------------------------------------- |
| Infected      | `MODELLED` in `zombies/InfectedCrowd.ts`                                            |
| Weapon        | `MODELS` in `combat/WeaponView.ts`, and its grip to `ARMS`                          |
| Building      | `TOWN_MODELS` in `environment/townModels.ts`, with the size of its walls and paints |

**Collision** does not come from the models. The server decides it from the boxes in `shared`, for everybody alike.
`standOn` places and stretches a building so that its walls fill its box, and a test compares the two.

## Decisions

- **Materials are the engine's standard ones, not PBR.** `readMaterials` reads the looks out of the GLB and turns roughness
  and metal into highlights. PBR would cost more on every pixel under six lights and add a large download, and the new models
  would be lit differently from the rest of the town.
- **Poses are a texture.** Babylon.js would draw each animated body by itself. `PoseTexture` writes the bones of a whole kind
  into one small texture on every frame, so all near walkers are one draw call and all far ones another.
- **Ambient occlusion is baked**, not computed on the screen, because that is slow on phones and old PCs.
- **Textures are WebP, not KTX2.** KTX2 needs WebAssembly, which the Content Security Policy forbids. WebP makes the download
  small, but not the memory on the graphics card. The largest texture is 1024 pixels.
- **WebGL 2 is enough.** WebGPU is not used.

## Report: what was there before

| Part             | Before                                     | Now                                                     |
| ---------------- | ------------------------------------------ | ------------------------------------------------------- |
| Asset loading    | None. Everything was drawn from code       | `ModelLibrary`, with fallback, caching and clips        |
| Infected         | 3 box-shaped parts each, legs that swing   | 4 of 9 kinds with skeleton, clips, 2 levels of detail   |
| First person     | Box-shaped weapon, no hands                | Arms for every weapon, 3 weapon models                  |
| Houses           | Box, painted door and windows              | Model with texture, relief, light that goes out         |
| Ground and walls | One colour for each face                   | Soil and grime textures                                 |
| Sky              | One colour                                 | Clouds, stars and moon that fade into the fog           |
| Light, fog       | Phases of the day, sun shadows, flashlight | The same, with highlights and relief on the new models  |
| Performance      | Three levels with automatic choice         | The same, plus distance for detail and relief on or off |

Milliseconds for a frame, 40 infected around a turning camera at night, Intel UHD 620, Edge without a limit on the frame rate:

| Level                        | Before     | Now        |
| ---------------------------- | ---------- | ---------- |
| High, 768p                   | 8.3 to 8.7 | 7.1 to 7.7 |
| Low, 768p                    | 3.7 to 4.4 | 4.9 to 5.1 |
| Medium, 360p, phone settings | 2.5 to 4.3 | 3.5 to 3.7 |
| Low, 360p, phone settings    | 2.0 to 2.2 | 3.0 to 3.1 |

With the usual limit both run at 60 frames a second. In the first seconds of the first match, frames are uneven while models
arrive. A real phone has not been tested.

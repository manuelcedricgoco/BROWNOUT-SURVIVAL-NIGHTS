# Models and textures

Blender scripts make every model and texture, and the game loads them as GLB and WebP files. While a model downloads, or when
it cannot be had, simple shapes from code stand in, so the game never waits for a file.

```
assets-src/blender/*.py  --Blender-->  client/src/assets/**.glb, .webp  --Vite-->  /assets/<name>-<hash>.glb
        ^          |                                                                       |
        |          +--> assets-src/blend/**.blend (to look at)            ModelLibrary --> the scene
        +-- town.json, what stands in the town, from townPieces.ts
```

![Survivors, zombies and the plaza by day](images/models-day.jpg)

![The nine kinds of zombies in the beam of the flashlight](images/models-night.jpg)

![Every item as it looks in the bag](images/items.jpg)

The look is original: everything is built from boxes, with pixels of about the same size painted by our own scripts, worn
provincial materials, and light that does the frightening. Do not copy shapes, characters, textures or names from
Minecraft or any other game.

## What there is

Every visible thing that needs a model has one. [ASSET_INVENTORY.md](ASSET_INVENTORY.md) lists each of them, and
[ASSET_TRANSFORMATION_REPORT.md](ASSET_TRANSFORMATION_REPORT.md) says how they were checked.

| Files                                                           | What is in them                                                        | Size together |
| --------------------------------------------------------------- | ---------------------------------------------------------------------- | ------------- |
| `zombies/*.glb`                                                 | Nine kinds, 700 to 1500 triangles with both levels                     | 2.1 MB        |
| `characters/survivor.glb`                                       | Two men, two women, clothes, vests, backpacks                          | 0.4 MB        |
| `characters/arms.glb`, `weapons/weapons.glb`                    | Hands in five grips, thirteen weapons, flash, flames                   | 0.3 MB        |
| `tools/tools.glb`, `gameplay/supplies.glb`                      | Everything else that can be picked up                                  | 0.3 MB        |
| `buildings/*.glb`                                               | Homes, shops, works, landmarks, places, safehouse, roofs, ruins        | 3.6 MB        |
| `environment/*.glb`, `props/furniture.glb`, `gameplay/base.glb` | Plants, rocks, cliffs, streets, ships, furniture                       | 2.4 MB        |
| `props/fittings.glb`                                            | Doors whole and broken, windows, containers, locks, the ladder         | 0.2 MB        |
| `gameplay/parts.glb`                                            | Walls, windows, doors and roofs of wood and sheet metal, the barricade | 0.2 MB        |
| `vehicles/*.glb`                                                | Four to drive, four kinds of wrecks, with rounded edges                | 1.1 MB        |
| `textures/*.webp`                                               | The one picture on every model, grain, sky                             | 0.2 MB        |

All of it is 11.0 MB, downloaded once and then cached for good, because the names contain a hash.

The picture behind the login, the name, the menu and the results, and the title on top of it, are `night.webp` and `title.webp` in `client/src/ui/pictures`. No script makes those two: they come from one drawing, in which
the form and the title that were part of it were painted over. An upright phone shows the left third. The icons come from
`assets-src/icon/icon.webp` with `npm run icons`.

**Still missing:** no models. A key or note that was found has none, because it is never seen: whoever opens the container or puts the zombie down has it at once. Sounds are generated in the browser instead of recorded.

## Making models

You need [Blender](https://www.blender.org) 5.x. Nobody has to open it: the scripts run in the background.

```bash
npm run assets -- weapons zombies:dog   # one or more; "zombies:dog" makes one file of several
npm run assets                          # everything
```

The names are `textures`, `weapons`, `items`, `characters`, `zombies`, `buildings`, `plans`, `environment`, `island`,
`props`, `fittings`, `construction` and `vehicles`. If Blender
is not in its usual folder, set `BLENDER` to the full path of the program. The scripts replace files in `client/src/assets` and
`assets-src/blend`; commit both. Change the script, not the `.blend` file: the next run overwrites it.

The same scripts work in an open Blender, for example over **Blender MCP**. They use a scene of their own and leave others alone:

```python
import sys; sys.path.insert(0, r"<project>/assets-src/blender")
import build; build.fresh(); import build; build.run("vehicles:drivable")
```

### How a script works

| File in `assets-src/blender/blocky` | What it does                                                                                           |
| ----------------------------------- | ------------------------------------------------------------------------------------------------------ |
| `atlas.py`                          | Paints the tiles of the one picture on every model: `blocks.webp`                                      |
| `kit.py`                            | `Piece` collects boxes with a tile and a colour; `Kit` darkens corners, drops hidden sides and exports |
| `skeleton.py`                       | Bones and clips of people, crawling bodies and beasts                                                  |
| `town.py`                           | Windows, doors, roofs and signs, and what the town needs from `town.json`                              |
| `compact.py`                        | Makes the GLB smaller by using shorter numbers                                                         |

A box is one line: `piece.box(tile, colour, (width, height, depth), (x, y, z))`, in the game's own directions and in metres. Vehicles alone also use `soft`, a box with
bevelled edges, and `barrel` and `disc` for round wheels and lamps. A vehicle to drive has at most 3,000 triangles.

### Adding something

- **An item or a weapon:** draw it in `items.py` or `weapons.py` under the name it has in `shared`. The ground, the bag, the hands of
  teammates and the own hands find it by that name.
- **Something in the town:** list it in `client/src/environment/townPieces.ts` and draw its kind in `buildings.py`, `environment.py`,
  `island.py`, `props.py` or `vehicles.py`. Its name holds its size, such as `silo-8x12x8-1`, so a model is always made for the box players collide with.
- **A door, container or lock:** draw it in `fittings.py` and, as a simple shape, in `client/src/environment/fittingShapes.ts` under the same name. A leaf begins at its hinge, and the game stretches doors and
  windows to their size.
- **A part that players build:** draw it in `construction.py` under its name in `PARTS` and, as a simple shape, in `client/src/environment/partShapes.ts`. It fills a square of 3 m and is 2.6 m high.
- **A building with rooms:** add its walls to `PLANS` in `shared/src/constants/island/plans.ts` and its look to `plans.py`. The walls and the openings of the
  model come from `shared`, so they always fit.
- **A zombie:** draw it in `zombies.py` and add it to `client/src/models/catalog.ts`. All kinds in `ZOMBIES` need one.

Run `npm run assets` for it, then `npm test`: `client/test/models.test.ts` fails when a model is missing, too large or does not fit.

### Rules for a GLB

- **Size:** metres. A building stands on y = 0 around its middle; weapons have their grip at the origin.
- **Direction:** the front looks to +z in the game.
- **Names of objects:** `near` and `far` are the two levels of detail of an infected body, `eyes` its eyes.
- **Names of materials:** `glow…` shines by itself. `power-light` shines while the town has power. Others are plain.
- **Clips:** upright bodies have `idle`, `search`, `walk`, `chase`, `attack`, `notice` and `death`; crawling ones `crawl`, `attack` and
  `death`. The blow lands at 40% of `attack`. Survivors have one clip for the legs and one for the arms at the same time.
- **Vertex colours** multiply the picture. They hold the colour of a box and the shade in its corners.
- **Limits:** 5000 triangles for each thing and 900 KB for each file.

**Collision** does not come from the models. The server decides it from the boxes in `shared`, for everybody alike. A test
compares the walls of the models with those boxes.

## Decisions

- **One picture and one material.** A second material is a second draw call for every district, which old phones feel first. It
  also means that a new model costs no new texture.
- **Materials are the engine's standard ones, not PBR.** PBR would cost more on every pixel under six lights.
- **Poses are a texture.** Babylon.js would draw each animated body by itself. `PoseTexture` writes the bones of a whole kind
  into one small texture on every frame, so all near walkers are one draw call and all far ones another.
- **Shade in corners is baked** into the vertex colours, not computed on the screen, because that is slow on phones and old PCs.
- **Textures are WebP, not KTX2**, and models are not compressed with Draco or Meshopt. Those need WebAssembly, which the Content
  Security Policy forbids. `compact.py` shortens the numbers instead, which browsers read without help.
- **Half a town looks broken.** The town changes from simple shapes to models only when all of its files have arrived.
- **WebGL 2 is enough.** WebGPU is not used.

## The realistic models from before

`assets-src/realistic` keeps the 13 models, 3 textures, Blender projects and scripts that the game used before. Nothing loads them.

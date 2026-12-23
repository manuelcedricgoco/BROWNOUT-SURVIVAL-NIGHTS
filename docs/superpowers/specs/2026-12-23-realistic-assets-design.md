# Realistic models: design

**Goal.** A realistic look for the abandoned town, without changing how the game plays, and a way to add models one at a time.
The first ones are what players look at most: the infected, what is in their hands, and the houses.

**Must hold.** Rules, network, controls and collision stay as they are. Browsers without WebGPU, older PCs and Android phones
still run it. Nothing waits for a download: simple shapes stay until a model is there.

## Approaches

| Approach                                 | For                                          | Against                                            |
| ---------------------------------------- | -------------------------------------------- | -------------------------------------------------- |
| **Models from Blender scripts** (chosen) | Repeatable, original, one style, no licences | Every new shape is work                            |
| Free models from the internet            | Quick                                        | Licences, mixed styles, nothing Philippine         |
| Live modelling through Blender MCP       | Direct                                       | The connection timed out, and it is not repeatable |

## Parts

- `assets-src/blender`: sculpting, painting, baking, skeletons, clips, export.
- `client/src/models`: `ModelLibrary` (download, cache, looks, clips), `PoseTexture` (crowds), `catalog` (what exists).
- `InfectedCrowd`, `WeaponView` and `townModels` replace simple shapes one by one.
- `Sky`, and textures for ground and walls, for everything that has no model yet.

Reasons for the materials, textures and poses are under "Decisions" in [ASSETS.md](../../ASSETS.md).

**Not in this step.** All other models; ASSETS.md lists them.

# Asset inventory

Every visible 3D asset of the game, whether it is a file or drawn by code. Made before anything was replaced, from
the code that draws it; the last column says where it stands now. What the island added later is at the end.

- **Total: 137 assets** in 26 files or groups.
- Blender projects are in `assets-src/blend/`, made by the scripts in `assets-src/blender/`.
- Game files are in `client/src/assets/`.
- What was done and how it was checked is in [ASSET_TRANSFORMATION_REPORT.md](ASSET_TRANSFORMATION_REPORT.md).
- Not 3D and therefore not listed: menus, icons drawn from the models themselves, signs on buttons, menu picture.

## What depends on what

| Rule                                                                                                   | Reason                                                                                                           |
| ------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------- |
| A model fills the box in `shared/src/constants` it stands for                                          | The server collides with that box. A smaller model leaves an invisible wall, a larger one can be walked through. |
| Collision, reach, seats and heights come only from `shared`                                            | The server decides. No model carries collision.                                                                  |
| Riders' eyes see out of every seat                                                                     | There is no separate view for passengers.                                                                        |
| Weapons point along +z with the grip at the origin                                                     | One model serves the own hands, teammates, the ground and the icons.                                             |
| The names of clips are fixed (`idle`, `search`, `walk`, `chase`, `attack`, `notice`, `death`, `crawl`) | `clipFor` picks them from the mode that the server sends. The attack lands at two fifths of its clip.            |
| The simple shapes stay as a fallback                                                                   | The game must start while models download, or without them.                                                      |
| One picture, one material                                                                              | A second material is a second draw call for every district, which old phones feel first.                         |

## A. Players

Category: Character. Blender: `characters/survivor.blend`. Game file: `characters/survivor.glb`. Integration: `client/src/player/RemotePlayers.ts`, `SurvivorCrowd.ts`.

| Asset                                | Source before                         | Where it appears                            | Condition before                                        | Action   | Status                                  |
| ------------------------------------ | ------------------------------------- | ------------------------------------------- | ------------------------------------------------------- | -------- | --------------------------------------- |
| Survivor body, legs and shoes        | `client/src/player/RemotePlayers.ts`  | Teammates                                   | Simple shapes in code, flat colours; legs without knees | Recreate | Recreated, integrated, verified in game |
| Survivor shirt, tinted per player    | `client/src/player/RemotePlayers.ts`  | Teammates                                   | Simple shapes in code, flat colours                     | Recreate | Recreated, integrated, verified in game |
| Survivor heads: two male, two female | `client/src/player/RemotePlayers.ts`  | Teammates                                   | One ball with a lid; no variations                      | Recreate | Recreated, integrated, verified in game |
| Survivor rig and movements           | `RemotePlayers.ts` (swinging in code) | Teammates walking, running, sitting, downed | No rig                                                  | Recreate | Recreated, integrated, verified in game |
| Hoodie, worn                         | `client/src/player/wornShapes.ts`     | On teammates                                | Simple shapes in code, flat colours                     | Recreate | Recreated, integrated, verified in game |
| Denim jacket, worn                   | `client/src/player/wornShapes.ts`     | On teammates                                | Simple shapes in code, flat colours                     | Recreate | Recreated, integrated, verified in game |
| Riding jacket, worn                  | `client/src/player/wornShapes.ts`     | On teammates                                | Simple shapes in code, flat colours                     | Recreate | Recreated, integrated, verified in game |
| Light vest, worn                     | `client/src/player/wornShapes.ts`     | On teammates                                | Simple shapes in code, flat colours                     | Recreate | Recreated, integrated, verified in game |
| Police vest, worn                    | `client/src/player/wornShapes.ts`     | On teammates                                | Simple shapes in code, flat colours                     | Recreate | Recreated, integrated, verified in game |
| Military vest, worn                  | `client/src/player/wornShapes.ts`     | On teammates                                | Simple shapes in code, flat colours                     | Recreate | Recreated, integrated, verified in game |
| Small backpack, worn                 | `client/src/player/wornShapes.ts`     | On teammates                                | Simple shapes in code, flat colours                     | Recreate | Recreated, integrated, verified in game |
| Hiking backpack, worn                | `client/src/player/wornShapes.ts`     | On teammates                                | Simple shapes in code, flat colours                     | Recreate | Recreated, integrated, verified in game |
| Military backpack, worn              | `client/src/player/wornShapes.ts`     | On teammates                                | Simple shapes in code, flat colours                     | Recreate | Recreated, integrated, verified in game |
| Flashlight in hand                   | `client/src/player/RemotePlayers.ts`  | Left hand of teammates                      | A glowing ball                                          | Recreate | Recreated, integrated, verified in game |

## A. First-person arms

Category: Character. Blender: `characters/arms.blend`. Game file: `characters/arms.glb`. Integration: `client/src/combat/WeaponView.ts`.

| Asset                      | Source before                                                                           | Where it appears          | Condition before                              | Action   | Status                                  |
| -------------------------- | --------------------------------------------------------------------------------------- | ------------------------- | --------------------------------------------- | -------- | --------------------------------------- |
| Arms: fists                | `client/src/assets/characters/arms-*.glb`, fallback `client/src/combat/weaponShapes.ts` | Own hands in first person | Realistic GLB; does not match the cubic style | Recreate | Recreated, integrated, verified in game |
| Arms: handle (blades, bat) | `client/src/assets/characters/arms-*.glb`, fallback `client/src/combat/weaponShapes.ts` | Own hands in first person | Realistic GLB; does not match the cubic style | Recreate | Recreated, integrated, verified in game |
| Arms: bottle               | `client/src/assets/characters/arms-*.glb`, fallback `client/src/combat/weaponShapes.ts` | Own hands in first person | Realistic GLB; does not match the cubic style | Recreate | Recreated, integrated, verified in game |
| Arms: pistol               | `client/src/assets/characters/arms-*.glb`, fallback `client/src/combat/weaponShapes.ts` | Own hands in first person | Realistic GLB; does not match the cubic style | Recreate | Recreated, integrated, verified in game |
| Arms: long guns            | `client/src/assets/characters/arms-*.glb`, fallback `client/src/combat/weaponShapes.ts` | Own hands in first person | Realistic GLB; does not match the cubic style | Recreate | Recreated, integrated, verified in game |

## B. walker

Category: Zombie. Blender: `zombies/walker.blend`. Game file: `zombies/walker.glb`. Integration: `client/src/zombies/InfectedCrowd.ts`.

| Asset                       | Source before                                                                         | Where it appears                       | Condition before                              | Action   | Status                                  |
| --------------------------- | ------------------------------------------------------------------------------------- | -------------------------------------- | --------------------------------------------- | -------- | --------------------------------------- |
| Walker: body, rig and clips | `client/src/assets/zombies/walker.glb`, fallback `client/src/zombies/zombieShapes.ts` | The town by day and the horde at night | Realistic GLB; does not match the cubic style | Recreate | Recreated, integrated, verified in game |

## B. runner

Category: Zombie. Blender: `zombies/runner.blend`. Game file: `zombies/runner.glb`. Integration: `client/src/zombies/InfectedCrowd.ts`.

| Asset                       | Source before                                                                         | Where it appears                       | Condition before                              | Action   | Status                                  |
| --------------------------- | ------------------------------------------------------------------------------------- | -------------------------------------- | --------------------------------------------- | -------- | --------------------------------------- |
| Runner: body, rig and clips | `client/src/assets/zombies/runner.glb`, fallback `client/src/zombies/zombieShapes.ts` | The town by day and the horde at night | Realistic GLB; does not match the cubic style | Recreate | Recreated, integrated, verified in game |

## B. brute

Category: Zombie. Blender: `zombies/brute.blend`. Game file: `zombies/brute.glb`. Integration: `client/src/zombies/InfectedCrowd.ts`.

| Asset                      | Source before                                                                        | Where it appears                       | Condition before                              | Action   | Status                                  |
| -------------------------- | ------------------------------------------------------------------------------------ | -------------------------------------- | --------------------------------------------- | -------- | --------------------------------------- |
| Brute: body, rig and clips | `client/src/assets/zombies/brute.glb`, fallback `client/src/zombies/zombieShapes.ts` | The town by day and the horde at night | Realistic GLB; does not match the cubic style | Recreate | Recreated, integrated, verified in game |

## B. crawler

Category: Zombie. Blender: `zombies/crawler.blend`. Game file: `zombies/crawler.glb`. Integration: `client/src/zombies/InfectedCrowd.ts`.

| Asset                        | Source before                                                                          | Where it appears                       | Condition before                              | Action   | Status                                  |
| ---------------------------- | -------------------------------------------------------------------------------------- | -------------------------------------- | --------------------------------------------- | -------- | --------------------------------------- |
| Crawler: body, rig and clips | `client/src/assets/zombies/crawler.glb`, fallback `client/src/zombies/zombieShapes.ts` | The town by day and the horde at night | Realistic GLB; does not match the cubic style | Recreate | Recreated, integrated, verified in game |

## B. dog

Category: Zombie. Blender: `zombies/dog.blend`. Game file: `zombies/dog.glb`. Integration: `client/src/zombies/InfectedCrowd.ts`.

| Asset                    | Source before                        | Where it appears                       | Condition before                            | Action   | Status                                  |
| ------------------------ | ------------------------------------ | -------------------------------------- | ------------------------------------------- | -------- | --------------------------------------- |
| Dog: body, rig and clips | `client/src/zombies/zombieShapes.ts` | The town by day and the horde at night | Simple shapes in code, flat colours; no rig | Recreate | Recreated, integrated, verified in game |

## B. mushroom

Category: Zombie. Blender: `zombies/mushroom.blend`. Game file: `zombies/mushroom.glb`. Integration: `client/src/zombies/InfectedCrowd.ts`.

| Asset                         | Source before                        | Where it appears                       | Condition before                            | Action   | Status                                  |
| ----------------------------- | ------------------------------------ | -------------------------------------- | ------------------------------------------- | -------- | --------------------------------------- |
| Mushroom: body, rig and clips | `client/src/zombies/zombieShapes.ts` | The town by day and the horde at night | Simple shapes in code, flat colours; no rig | Recreate | Recreated, integrated, verified in game |

## B. root

Category: Zombie. Blender: `zombies/root.blend`. Game file: `zombies/root.glb`. Integration: `client/src/zombies/InfectedCrowd.ts`.

| Asset                     | Source before                        | Where it appears                       | Condition before                            | Action   | Status                                  |
| ------------------------- | ------------------------------------ | -------------------------------------- | ------------------------------------------- | -------- | --------------------------------------- |
| Root: body, rig and clips | `client/src/zombies/zombieShapes.ts` | The town by day and the horde at night | Simple shapes in code, flat colours; no rig | Recreate | Recreated, integrated, verified in game |

## B. carabao

Category: Zombie. Blender: `zombies/carabao.blend`. Game file: `zombies/carabao.glb`. Integration: `client/src/zombies/InfectedCrowd.ts`.

| Asset                        | Source before                        | Where it appears                       | Condition before                            | Action   | Status                                  |
| ---------------------------- | ------------------------------------ | -------------------------------------- | ------------------------------------------- | -------- | --------------------------------------- |
| Carabao: body, rig and clips | `client/src/zombies/zombieShapes.ts` | The town by day and the horde at night | Simple shapes in code, flat colours; no rig | Recreate | Recreated, integrated, verified in game |

## B. mutation

Category: Zombie. Blender: `zombies/mutation.blend`. Game file: `zombies/mutation.glb`. Integration: `client/src/zombies/InfectedCrowd.ts`.

| Asset                         | Source before                        | Where it appears                       | Condition before                            | Action   | Status                                  |
| ----------------------------- | ------------------------------------ | -------------------------------------- | ------------------------------------------- | -------- | --------------------------------------- |
| Mutation: body, rig and clips | `client/src/zombies/zombieShapes.ts` | The town by day and the horde at night | Simple shapes in code, flat colours; no rig | Recreate | Recreated, integrated, verified in game |

## C. Weapons

Category: Weapon. Blender: `weapons/weapons.blend`. Game file: `weapons/weapons.glb`. Integration: `WeaponView.ts` (own hands), `RemotePlayers.ts` (teammates), `ItemRenderer.ts` (ground, icons).

| Asset                | Source before                                                                         | Where it appears                              | Condition before                                               | Action   | Status                                  |
| -------------------- | ------------------------------------------------------------------------------------- | --------------------------------------------- | -------------------------------------------------------------- | -------- | --------------------------------------- |
| Knife                | `client/src/combat/weaponShapes.ts`                                                   | Own hands, teammates, ground, inventory icons | Simple shapes in code, flat colours                            | Recreate | Recreated, integrated, verified in game |
| Bolo                 | `client/src/assets/weapons/bolo.glb`, fallback `client/src/combat/weaponShapes.ts`    | Own hands, teammates, ground, inventory icons | Realistic GLB; does not match the cubic style (own hands only) | Recreate | Recreated, integrated, verified in game |
| Machete              | `client/src/combat/weaponShapes.ts`                                                   | Own hands, teammates, ground, inventory icons | Simple shapes in code, flat colours                            | Recreate | Recreated, integrated, verified in game |
| Sword                | `client/src/combat/weaponShapes.ts`                                                   | Own hands, teammates, ground, inventory icons | Simple shapes in code, flat colours                            | Recreate | Recreated, integrated, verified in game |
| Spiked bat           | `client/src/combat/weaponShapes.ts`                                                   | Own hands, teammates, ground, inventory icons | Simple shapes in code, flat colours                            | Recreate | Recreated, integrated, verified in game |
| Molotov cocktail     | `client/src/combat/weaponShapes.ts`                                                   | Own hands, teammates, ground, inventory icons | Simple shapes in code, flat colours                            | Recreate | Recreated, integrated, verified in game |
| Pistol               | `client/src/assets/weapons/pistol.glb`, fallback `client/src/combat/weaponShapes.ts`  | Own hands, teammates, ground, inventory icons | Realistic GLB; does not match the cubic style (own hands only) | Recreate | Recreated, integrated, verified in game |
| Shotgun              | `client/src/assets/weapons/shotgun.glb`, fallback `client/src/combat/weaponShapes.ts` | Own hands, teammates, ground, inventory icons | Realistic GLB; does not match the cubic style (own hands only) | Recreate | Recreated, integrated, verified in game |
| Semi-automatic rifle | `client/src/combat/weaponShapes.ts`                                                   | Own hands, teammates, ground, inventory icons | Simple shapes in code, flat colours                            | Recreate | Recreated, integrated, verified in game |
| Machine gun          | `client/src/combat/weaponShapes.ts`                                                   | Own hands, teammates, ground, inventory icons | Simple shapes in code, flat colours                            | Recreate | Recreated, integrated, verified in game |
| Sniper rifle         | `client/src/combat/weaponShapes.ts`                                                   | Own hands, teammates, ground, inventory icons | Simple shapes in code, flat colours                            | Recreate | Recreated, integrated, verified in game |
| Muzzle flash         | `client/src/combat/WeaponView.ts`                                                     | Firing a gun                                  | A ball                                                         | Recreate | Recreated, integrated, verified in game |
| Flames of a molotov  | `client/src/combat/FireRenderer.ts`                                                   | Where a bottle broke                          | Cones                                                          | Recreate | Recreated, integrated, verified in game |

## D. Tools and equipment

Category: Tool. Blender: `tools/tools.blend`. Game file: `tools/tools.glb`. Integration: `client/src/environment/ItemRenderer.ts`, `ItemIcons.ts`.

| Asset          | Source before                          | Where it appears                   | Condition before                    | Action   | Status                                  |
| -------------- | -------------------------------------- | ---------------------------------- | ----------------------------------- | -------- | --------------------------------------- |
| Batteries      | `client/src/environment/itemShapes.ts` | On the ground and in the inventory | Simple shapes in code, flat colours | Recreate | Recreated, integrated, verified in game |
| First aid kit  | `client/src/environment/itemShapes.ts` | On the ground and in the inventory | Simple shapes in code, flat colours | Recreate | Recreated, integrated, verified in game |
| Bandage        | `client/src/environment/itemShapes.ts` | On the ground and in the inventory | Simple shapes in code, flat colours | Recreate | Recreated, integrated, verified in game |
| Cure injection | `client/src/environment/itemShapes.ts` | On the ground and in the inventory | Simple shapes in code, flat colours | Recreate | Recreated, integrated, verified in game |
| Pills          | `client/src/environment/itemShapes.ts` | On the ground and in the inventory | Simple shapes in code, flat colours | Recreate | Recreated, integrated, verified in game |
| Fuel can       | `client/src/environment/itemShapes.ts` | On the ground and in the inventory | Simple shapes in code, flat colours | Recreate | Recreated, integrated, verified in game |
| Wood           | `client/src/environment/itemShapes.ts` | On the ground and in the inventory | Simple shapes in code, flat colours | Recreate | Recreated, integrated, verified in game |
| Scrap          | `client/src/environment/itemShapes.ts` | On the ground and in the inventory | Simple shapes in code, flat colours | Recreate | Recreated, integrated, verified in game |
| Steel plate    | `client/src/environment/itemShapes.ts` | On the ground and in the inventory | Simple shapes in code, flat colours | Recreate | Recreated, integrated, verified in game |
| Cloth          | `client/src/environment/itemShapes.ts` | On the ground and in the inventory | Simple shapes in code, flat colours | Recreate | Recreated, integrated, verified in game |
| Tape           | `client/src/environment/itemShapes.ts` | On the ground and in the inventory | Simple shapes in code, flat colours | Recreate | Recreated, integrated, verified in game |
| Nails          | `client/src/environment/itemShapes.ts` | On the ground and in the inventory | Simple shapes in code, flat colours | Recreate | Recreated, integrated, verified in game |
| Gunpowder      | `client/src/environment/itemShapes.ts` | On the ground and in the inventory | Simple shapes in code, flat colours | Recreate | Recreated, integrated, verified in game |
| Tricycle key   | `client/src/environment/itemShapes.ts` | On the ground and in the inventory | Simple shapes in code, flat colours | Recreate | Recreated, integrated, verified in game |
| Motorcycle key | `client/src/environment/itemShapes.ts` | On the ground and in the inventory | Simple shapes in code, flat colours | Recreate | Recreated, integrated, verified in game |
| Police car key | `client/src/environment/itemShapes.ts` | On the ground and in the inventory | Simple shapes in code, flat colours | Recreate | Recreated, integrated, verified in game |
| Sports car key | `client/src/environment/itemShapes.ts` | On the ground and in the inventory | Simple shapes in code, flat colours | Recreate | Recreated, integrated, verified in game |

## H. Supplies

Category: Gameplay. Blender: `gameplay/supplies.blend`. Game file: `gameplay/supplies.glb`. Integration: `client/src/environment/ItemRenderer.ts`, `ItemIcons.ts`.

| Asset                        | Source before                          | Where it appears                   | Condition before                    | Action   | Status                                  |
| ---------------------------- | -------------------------------------- | ---------------------------------- | ----------------------------------- | -------- | --------------------------------------- |
| .45 ACP rounds (item)        | `client/src/environment/itemShapes.ts` | On the ground and in the inventory | Simple shapes in code, flat colours | Recreate | Recreated, integrated, verified in game |
| 12-gauge shells (item)       | `client/src/environment/itemShapes.ts` | On the ground and in the inventory | Simple shapes in code, flat colours | Recreate | Recreated, integrated, verified in game |
| 5.56 mm rounds (item)        | `client/src/environment/itemShapes.ts` | On the ground and in the inventory | Simple shapes in code, flat colours | Recreate | Recreated, integrated, verified in game |
| 7.62 mm rounds (item)        | `client/src/environment/itemShapes.ts` | On the ground and in the inventory | Simple shapes in code, flat colours | Recreate | Recreated, integrated, verified in game |
| .308 rounds (item)           | `client/src/environment/itemShapes.ts` | On the ground and in the inventory | Simple shapes in code, flat colours | Recreate | Recreated, integrated, verified in game |
| Canned sardines (item)       | `client/src/environment/itemShapes.ts` | On the ground and in the inventory | Simple shapes in code, flat colours | Recreate | Recreated, integrated, verified in game |
| Canned corned beef (item)    | `client/src/environment/itemShapes.ts` | On the ground and in the inventory | Simple shapes in code, flat colours | Recreate | Recreated, integrated, verified in game |
| Canned fruit cocktail (item) | `client/src/environment/itemShapes.ts` | On the ground and in the inventory | Simple shapes in code, flat colours | Recreate | Recreated, integrated, verified in game |
| MRE ration (item)            | `client/src/environment/itemShapes.ts` | On the ground and in the inventory | Simple shapes in code, flat colours | Recreate | Recreated, integrated, verified in game |
| Water bottle (item)          | `client/src/environment/itemShapes.ts` | On the ground and in the inventory | Simple shapes in code, flat colours | Recreate | Recreated, integrated, verified in game |
| Empty bottle (item)          | `client/src/environment/itemShapes.ts` | On the ground and in the inventory | Simple shapes in code, flat colours | Recreate | Recreated, integrated, verified in game |
| Energy drink (item)          | `client/src/environment/itemShapes.ts` | On the ground and in the inventory | Simple shapes in code, flat colours | Recreate | Recreated, integrated, verified in game |
| Hoodie (item)                | `client/src/environment/itemShapes.ts` | On the ground and in the inventory | Simple shapes in code, flat colours | Recreate | Recreated, integrated, verified in game |
| Denim jacket (item)          | `client/src/environment/itemShapes.ts` | On the ground and in the inventory | Simple shapes in code, flat colours | Recreate | Recreated, integrated, verified in game |
| Riding jacket (item)         | `client/src/environment/itemShapes.ts` | On the ground and in the inventory | Simple shapes in code, flat colours | Recreate | Recreated, integrated, verified in game |
| Light vest (item)            | `client/src/environment/itemShapes.ts` | On the ground and in the inventory | Simple shapes in code, flat colours | Recreate | Recreated, integrated, verified in game |
| Police vest (item)           | `client/src/environment/itemShapes.ts` | On the ground and in the inventory | Simple shapes in code, flat colours | Recreate | Recreated, integrated, verified in game |
| Military vest (item)         | `client/src/environment/itemShapes.ts` | On the ground and in the inventory | Simple shapes in code, flat colours | Recreate | Recreated, integrated, verified in game |
| Small backpack (item)        | `client/src/environment/itemShapes.ts` | On the ground and in the inventory | Simple shapes in code, flat colours | Recreate | Recreated, integrated, verified in game |
| Hiking backpack (item)       | `client/src/environment/itemShapes.ts` | On the ground and in the inventory | Simple shapes in code, flat colours | Recreate | Recreated, integrated, verified in game |
| Military backpack (item)     | `client/src/environment/itemShapes.ts` | On the ground and in the inventory | Simple shapes in code, flat colours | Recreate | Recreated, integrated, verified in game |

## E. Drivable vehicles

Category: Vehicle. Blender: `vehicles/drivable.blend`. Game file: `vehicles/drivable.glb`. Integration: `client/src/vehicles/VehicleRenderer.ts`.

| Asset      | Source before                            | Where it appears                       | Condition before                    | Action   | Status                                  |
| ---------- | ---------------------------------------- | -------------------------------------- | ----------------------------------- | -------- | --------------------------------------- |
| Tricycle   | `client/src/vehicles/vehicleShapes.ts`   | Parked at the start, driven by players | Simple shapes in code, flat colours | Recreate | Recreated, integrated, verified in game |
| Motorcycle | `client/src/vehicles/vehicleShapes.ts`   | Parked at the start, driven by players | Simple shapes in code, flat colours | Recreate | Recreated, integrated, verified in game |
| Police car | `client/src/vehicles/vehicleShapes.ts`   | Parked at the start, driven by players | Simple shapes in code, flat colours | Recreate | Recreated, integrated, verified in game |
| Sports car | `client/src/vehicles/vehicleShapes.ts`   | Parked at the start, driven by players | Simple shapes in code, flat colours | Recreate | Recreated, integrated, verified in game |
| Wheels     | `client/src/vehicles/VehicleRenderer.ts` | All four vehicles                      | Cylinders                           | Recreate | Recreated, integrated, verified in game |
| Headlamps  | `client/src/vehicles/VehicleRenderer.ts` | All four vehicles                      | Simple shapes in code, flat colours | Recreate | Recreated, integrated, verified in game |

## E. Wrecks

Category: Vehicle. Blender: `vehicles/wrecks.blend`. Game file: `vehicles/wrecks.glb`. Integration: `client/src/environment/Town.ts`.

| Asset          | Source before                          | Where it appears    | Condition before                    | Action   | Status                                  |
| -------------- | -------------------------------------- | ------------------- | ----------------------------------- | -------- | --------------------------------------- |
| Jeepney wreck  | `client/src/environment/structures.ts` | Roads and yards (4) | Simple shapes in code, flat colours | Recreate | Recreated, integrated, verified in game |
| Car wreck      | `client/src/environment/structures.ts` | Roads and yards (8) | Simple shapes in code, flat colours | Recreate | Recreated, integrated, verified in game |
| Tricycle wreck | `client/src/environment/structures.ts` | Roads and yards (4) | Simple shapes in code, flat colours | Recreate | Recreated, integrated, verified in game |
| Truck wreck    | `client/src/environment/structures.ts` | Roads and yards (3) | Simple shapes in code, flat colours | Recreate | Recreated, integrated, verified in game |

## F. Homes

Category: Building. Blender: `buildings/homes.blend`. Game file: `buildings/homes.glb`. Integration: `client/src/environment/Town.ts`, with `townModels.ts`, placed by `townPieces.ts`.

| Asset                                | Source before                                                                            | Where it appears | Condition before                              | Action   | Status                                                             |
| ------------------------------------ | ---------------------------------------------------------------------------------------- | ---------------- | --------------------------------------------- | -------- | ------------------------------------------------------------------ |
| House, four sizes                    | `client/src/assets/buildings/house.glb`, fallback `client/src/environment/structures.ts` | 21 in town       | Realistic GLB; does not match the cubic style | Recreate | Recreated, integrated, verified in game                            |
| Bahay kubo                           | `client/src/environment/structures.ts`                                                   | 16 on the farms  | Simple shapes in code, flat colours           | Recreate | Recreated, integrated, verified in game                            |
| Sari-sari store                      | `client/src/environment/structures.ts`                                                   | 2 in town        | Simple shapes in code, flat colours           | Recreate | Recreated, integrated, verified in game                            |
| Roofs of kubo, small and large house | Part of the houses                                                                       | 1 on each        | One piece with the walls                      | Split    | Split off so that they can come down, integrated, verified in game |

## F. Landmarks

Category: Building. Blender: `buildings/landmarks.blend`. Game file: `buildings/landmarks.glb`. Integration: `client/src/environment/Town.ts`, with `townModels.ts`, placed by `townPieces.ts`.

| Asset                  | Source before                          | Where it appears | Condition before                    | Action   | Status                                  |
| ---------------------- | -------------------------------------- | ---------------- | ----------------------------------- | -------- | --------------------------------------- |
| Church with bell tower | `client/src/environment/structures.ts` | One in town      | Simple shapes in code, flat colours | Recreate | Recreated, integrated, verified in game |
| Municipal hall         | `client/src/environment/structures.ts` | One in town      | Simple shapes in code, flat colours | Recreate | Recreated, integrated, verified in game |
| Health center          | `client/src/environment/structures.ts` | One in town      | Simple shapes in code, flat colours | Recreate | Recreated, integrated, verified in game |
| Garage                 | `client/src/environment/structures.ts` | One in town      | Simple shapes in code, flat colours | Recreate | Recreated, integrated, verified in game |
| Filling station        | `client/src/environment/interiors.ts`  | One in town      | Simple shapes in code, flat colours | Recreate | Recreated, integrated, verified in game |

## F. Places to enter

Category: Building. Blender: `buildings/places.blend`. Game file: `buildings/places.glb`. Integration: `client/src/environment/Town.ts`, with `townModels.ts`, placed by `townPieces.ts`.

| Asset                                                            | Source before                         | Where it appears | Condition before                    | Action   | Status                                  |
| ---------------------------------------------------------------- | ------------------------------------- | ---------------- | ----------------------------------- | -------- | --------------------------------------- |
| Hospital: walls, windows, lintels, floor, roof, signs            | `client/src/environment/interiors.ts` | One in the world | Simple shapes in code, flat colours | Recreate | Recreated, integrated, verified in game |
| Elementary school: walls, windows, lintels, floor, roof, signs   | `client/src/environment/interiors.ts` | One in the world | Simple shapes in code, flat colours | Recreate | Recreated, integrated, verified in game |
| Public market: walls, windows, lintels, floor, roof, signs       | `client/src/environment/interiors.ts` | One in the world | Simple shapes in code, flat colours | Recreate | Recreated, integrated, verified in game |
| Highway stores: walls, windows, lintels, floor, roof, signs      | `client/src/environment/interiors.ts` | One in the world | Simple shapes in code, flat colours | Recreate | Recreated, integrated, verified in game |
| Barracks and armory: walls, windows, lintels, floor, roof, signs | `client/src/environment/interiors.ts` | One in the world | Simple shapes in code, flat colours | Recreate | Recreated, integrated, verified in game |
| Bunker: walls, ceiling, floor, ramp, earth, lamps                | `client/src/environment/interiors.ts` | One in the world | Simple shapes in code, flat colours | Recreate | Recreated, integrated, verified in game |

## F. Safehouse

Category: Building. Blender: `buildings/safehouse.blend`. Game file: `buildings/safehouse.glb`. Integration: `client/src/environment/Town.ts`, with `townModels.ts`, placed by `townPieces.ts`, `Safehouse.ts`.

| Asset                                                                     | Source before                                   | Where it appears    | Condition before                    | Action   | Status                                                             |
| ------------------------------------------------------------------------- | ----------------------------------------------- | ------------------- | ----------------------------------- | -------- | ------------------------------------------------------------------ |
| Safehouse walls, lintels, roof, floor, sign                               | `client/src/environment/structures.ts, Town.ts` | The base            | Simple shapes in code, flat colours | Recreate | Recreated, integrated, verified in game                            |
| Roof of the safehouse, roofs of the hospital, stores, barracks and armory | `client/src/environment/interiors.ts`           | 1 on each           | One piece with the floor            | Split    | Split off so that they can come down, integrated, verified in game |
| What is left of a roof: thatch, sheets, concrete                          | None                                            | Where one came down | Missing                             | Create   | Created, integrated, sheets verified in game                       |

## G. Nature

Category: Environment. Blender: `environment/nature.blend`. Game file: `environment/nature.glb`. Integration: `client/src/environment/Town.ts`, with `townModels.ts`, placed by `townPieces.ts`.

| Asset                 | Source before                          | Where it appears          | Condition before                    | Action   | Status                                  |
| --------------------- | -------------------------------------- | ------------------------- | ----------------------------------- | -------- | --------------------------------------- |
| Trees                 | `client/src/environment/structures.ts` | 120 in town               | Balls on a stick                    | Recreate | Recreated, integrated, verified in game |
| Coconut palms         | `client/src/environment/structures.ts` | 60 in town, 170 around it | Simple shapes in code, flat colours | Recreate | Recreated, integrated, verified in game |
| Shrubs and tall grass | `client/src/environment/Town.ts`       | About 1,000 places        | Balls and boards                    | Recreate | Recreated, integrated, verified in game |
| Rice in the paddies   | `client/src/environment/Town.ts`       | 24 paddies                | Green bars                          | Recreate | Recreated, integrated, verified in game |
| Rocks and debris      | None                                   | Roadsides                 | Missing                             | Create   | Created, integrated, verified in game   |

## G. Streets

Category: Environment. Blender: `environment/street.blend`. Game file: `environment/street.glb`. Integration: `client/src/environment/Town.ts`, with `townModels.ts`, placed by `townPieces.ts`.

| Asset                                                                | Source before                          | Where it appears     | Condition before                    | Action   | Status                                       |
| -------------------------------------------------------------------- | -------------------------------------- | -------------------- | ----------------------------------- | -------- | -------------------------------------------- |
| Street lamps and electricity poles                                   | `client/src/environment/Town.ts`       | 12 along the roads   | Simple shapes in code, flat colours | Recreate | Recreated, integrated, verified in game      |
| Power lines                                                          | None                                   | Between the poles    | Missing                             | Create   | Created, integrated, verified in game        |
| Low walls                                                            | `client/src/environment/structures.ts` | 4 around the plaza   | Simple shapes in code, flat colours | Recreate | Recreated, integrated, verified in game      |
| Fence of the camp                                                    | `client/src/environment/interiors.ts`  | 6 lengths            | Simple shapes in code, flat colours | Recreate | Recreated, integrated, verified in game      |
| Yard fences: bamboo, boards and sheets                               | None                                   | Around 102 homes     | Missing                             | Create   | Created, integrated, bamboo verified in game |
| Ladder (`props/fittings.glb`; to pick up in `gameplay/supplies.glb`) | None                                   | Where players put it | Missing                             | Create   | Created, integrated, verified in game        |
| Water tower                                                          | `client/src/environment/interiors.ts`  | 1                    | Simple shapes in code, flat colours | Recreate | Recreated, integrated, verified in game      |
| Radio mast                                                           | `client/src/environment/interiors.ts`  | 1                    | Simple shapes in code, flat colours | Recreate | Recreated, integrated, verified in game      |
| Tents                                                                | `client/src/environment/interiors.ts`  | 2 in the camp        | Simple shapes in code, flat colours | Recreate | Recreated, integrated, verified in game      |

## G. Ground and sky

Category: Environment. Blender: `textures.py (painted by script)`. Game file: `textures/*.webp`. Integration: `client/src/environment/Town.ts`, `Sky.ts`.

| Asset                                | Source before                           | Where it appears | Condition before                              | Action   | Status                                  |
| ------------------------------------ | --------------------------------------- | ---------------- | --------------------------------------------- | -------- | --------------------------------------- |
| Ground, roads, plaza, paddies, shore | `client/src/environment/Town.ts`        | Everywhere       | Tiles of one colour with a photo-like texture | Recreate | Recreated, integrated, verified in game |
| Sky with clouds, stars and moon      | `client/src/environment/Sky.ts`         | Everywhere       | Soft clouds, round moon                       | Recreate | Recreated, integrated, verified in game |
| Lake                                 | `client/src/environment/interiors.ts`   | 1                | Simple shapes in code, flat colours           | Recreate | Recreated, integrated, verified in game |
| Block atlas (all surfaces)           | `client/src/assets/textures/grime.webp` | Every model      | One grey picture for everything               | Recreate | Recreated, integrated, verified in game |

## G. Furniture

Category: Prop. Blender: `props/furniture.blend`. Game file: `props/furniture.glb`. Integration: `client/src/environment/Town.ts`, with `townModels.ts`, placed by `townPieces.ts`.

| Asset                  | Source before                          | Where it appears | Condition before                    | Action   | Status                                  |
| ---------------------- | -------------------------------------- | ---------------- | ----------------------------------- | -------- | --------------------------------------- |
| Shelves                | `client/src/environment/interiors.ts`  | 9 sizes, 23      | Simple shapes in code, flat colours | Recreate | Recreated, integrated, verified in game |
| Counters               | `client/src/environment/interiors.ts`  | 4 sizes, 9       | Simple shapes in code, flat colours | Recreate | Recreated, integrated, verified in game |
| Desks                  | `client/src/environment/interiors.ts`  | 3 sizes, 9       | Simple shapes in code, flat colours | Recreate | Recreated, integrated, verified in game |
| Hospital and bunk beds | `client/src/environment/interiors.ts`  | 15               | Simple shapes in code, flat colours | Recreate | Recreated, integrated, verified in game |
| Washbasins             | `client/src/environment/interiors.ts`  | 2                | Simple shapes in code, flat colours | Recreate | Recreated, integrated, verified in game |
| Fountain               | `client/src/environment/interiors.ts`  | 1                | Simple shapes in code, flat colours | Recreate | Recreated, integrated, verified in game |
| Hand pump              | `client/src/environment/interiors.ts`  | 1                | Simple shapes in code, flat colours | Recreate | Recreated, integrated, verified in game |
| Crates                 | `client/src/environment/structures.ts` | 8                | Simple shapes in code, flat colours | Recreate | Recreated, integrated, verified in game |

## H. Gameplay objects of the base

Category: Gameplay. Blender: `gameplay/base.blend`. Game file: `gameplay/base.glb`. Integration: `Town.ts`, `client/src/environment/Safehouse.ts`, `client/src/environment/Fittings.ts`.

| Asset                      | Source before                          | Where it appears | Condition before                    | Action   | Status                                  |
| -------------------------- | -------------------------------------- | ---------------- | ----------------------------------- | -------- | --------------------------------------- |
| Generator                  | `client/src/environment/structures.ts` | Plaza            | Simple shapes in code, flat colours | Recreate | Recreated, integrated, verified in game |
| Generator status lamp      | `client/src/environment/Safehouse.ts`  | On the generator | A ball                              | Recreate | Recreated, integrated, verified in game |
| Shared stash               | `client/src/environment/structures.ts` | Safehouse        | Simple shapes in code, flat colours | Recreate | Recreated, integrated, verified in game |
| Crafting table             | `client/src/environment/structures.ts` | Safehouse        | Simple shapes in code, flat colours | Recreate | Recreated, integrated, verified in game |
| Barricade planks           | `client/src/environment/Safehouse.ts`  | Three openings   | Simple shapes in code, flat colours | Recreate | Recreated, integrated, verified in game |
| Steel plate on a barricade | `client/src/environment/Safehouse.ts`  | Three openings   | Simple shapes in code, flat colours | Recreate | Recreated, integrated, verified in game |

## H. Doors, windows, containers and locks

Category: Gameplay. Blender: `props/fittings.blend`. Game file: `props/fittings.glb`. Integration: `client/src/environment/Fittings.ts`.

| Asset                                                                            | Source before      | Where it appears          | Condition before | Action | Status                                                                        |
| -------------------------------------------------------------------------------- | ------------------ | ------------------------- | ---------------- | ------ | ----------------------------------------------------------------------------- |
| Doors of bamboo, wood and steel                                                  | None, open doorway | Every building            | New              | Create | Created, integrated; wood and steel verified in game, bamboo only as a render |
| Remains of each door                                                             | None               | Where one was broken      | New              | Create | Created, integrated; wood verified in game, the others only as a render       |
| Window frame, glass, shards                                                      | Painted on walls   | Every building with rooms | New              | Create | Created, integrated; frame and glass verified in game, shards as a render     |
| Cabinet, drawers, freezer, medicine cabinet, weapon case, crate, closed and open | Closed shapes      | Buildings, streets        | New              | Create | Created, integrated; closed ones and the open freezer verified in game        |
| Padlock, keypad with a red and a green light                                     | None               | Locked doors              | New              | Create | Created, integrated, verified in game                                         |
| Crowbar (`weapons/weapons.glb`)                                                  | None               | Bag, hands, ground        | New              | Create | Created, integrated, verified in game                                         |

## I. Effects

Category: Effect. Blender: `None: single cubes`. Game file: `None`. Integration: `client/src/environment/Particles.ts`.

| Asset                        | Source before                           | Where it appears            | Condition before                            | Action | Status                 |
| ---------------------------- | --------------------------------------- | --------------------------- | ------------------------------------------- | ------ | ---------------------- |
| Blood, spores, smoke, sparks | `client/src/environment/Particles.ts`   | Hits, deaths, wrecks, fires | Cubes already                               | Keep   | Kept, verified in game |
| Spots of shade under bodies  | `client/src/environment/SoftShadows.ts` | Under everyone              | Soft discs; read as shade, not as an object | Keep   | Kept, verified in game |
| Name tags                    | `client/src/player/NameTag.ts`          | Above teammates             | Text                                        | Keep   | Kept, verified in game |

## J. The island

Added with the island, with a model from the start. Simple shapes in `client/src/environment/structures.ts` stand in until it has loaded. The
houses, clinic and garage from before were solid blocks; buildings with rooms replaced them. The picture of the ground is now painted in the
browser by `client/src/environment/groundPicture.ts`, so `ground.webp` is gone.

| Game file                | What is in it                                                                           | Script      |
| ------------------------ | --------------------------------------------------------------------------------------- | ----------- |
| `buildings/homes.glb`    | Bahay kubo, small house, large house, apartments                                        | `plans.py`  |
| `buildings/shops.glb`    | Shop, clinic, workshop, chapel                                                          | `plans.py`  |
| `buildings/works.glb`    | Warehouse, barn, office, tower                                                          | `plans.py`  |
| `environment/island.glb` | Tops and faces of mountains, boulder, panel of the Bulwark, pine, dead tree, road signs | `island.py` |
| `environment/sights.glb` | Silos and tanks, lighthouse, two kinds of boats, plane                                  | `island.py` |

## K. What players build, fell and collect

Added with stage 5 of the island, with a model from the start. Simple shapes in `client/src/environment/partShapes.ts` and `structures.ts` stand in until it has loaded.

| Asset                                                                       | Game file                                             | Script            | Status                                   |
| --------------------------------------------------------------------------- | ----------------------------------------------------- | ----------------- | ---------------------------------------- |
| Walls, walls with a window or a door, and roofs, of wood and of sheet metal | `gameplay/parts.glb`                                  | `construction.py` | Created, integrated, verified in game    |
| Barricade                                                                   | `gameplay/parts.glb`                                  | `construction.py` | Created, integrated, verified in game    |
| Axe                                                                         | `weapons/weapons.glb`                                 | `weapons.py`      | Created, integrated, seen as a render    |
| Wooden and metal door to carry                                              | `gameplay/supplies.glb`                               | `items.py`        | Created, integrated, seen as a render    |
| Military canteen, full and empty                                            | `gameplay/supplies.glb`                               | `items.py`        | Created, integrated; verified in the bag |
| Stump, heap of scrap                                                        | `environment/nature.glb` and `environment/street.glb` | `environment.py`  | Created, integrated, verified in game    |
| Emptied heap                                                                | `environment/street.glb`                              | `environment.py`  | Created, integrated, seen as a render    |

The four vehicles and the wrecks got rounded edges, round wheels and round lamps at the same time. They were looked at as renders from all sides, and the four to drive also in the game; the triangles are 1,582 for the motorcycle, 2,514 for the
tricycle, 2,758 for the sports car, 2,988 for the police car, and 1,454 to 2,276 for the wrecks.

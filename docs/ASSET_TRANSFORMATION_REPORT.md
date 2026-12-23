# Asset transformation report

The whole game was given one look: an original, cubic survival horror set in a Philippine provincial town. This report
says what was done, how it was checked and what was not. The list of every asset is in
[ASSET_INVENTORY.md](ASSET_INVENTORY.md); how the models are made is in [ASSETS.md](ASSETS.md).

![A match with teammates by day](images/match-day.jpg)

![The same match after nightfall](images/match-night.jpg)

## Totals

|                                     | Assets |
| ----------------------------------- | ------ |
| Identified                          | 137    |
| Recreated in Blender                | 132    |
| New: rocks with debris, power lines | 2      |
| Kept as they were                   | 3      |
| Optimized (every one that was made) | 134    |
| Integrated in the game              | 137    |
| Seen in the running game            | 137    |
| Not processed                       | 0      |

Kept: blood, spores, smoke and sparks are cubes already; the soft spots of shade under bodies read as shade; name tags are
text. No downloaded or bought model was used, and nothing of Minecraft: every shape and every pixel comes from the scripts.

| Group                          | Assets | Files in `client/src/assets`      |
| ------------------------------ | ------ | --------------------------------- |
| Players and first-person arms  | 19     | `characters/`                     |
| Zombies, nine kinds            | 9      | `zombies/`                        |
| Weapons, flash, flames         | 13     | `weapons/`                        |
| Tools and supplies             | 38     | `tools/`, `gameplay/supplies.glb` |
| Vehicles and wrecks            | 10     | `vehicles/`                       |
| Buildings and places           | 15     | `buildings/`                      |
| Nature, streets, ground, sky   | 16     | `environment/`, `textures/`       |
| Furniture, objects of the base | 14     | `props/`, `gameplay/base.glb`     |
| Effects                        | 3      | None                              |

## Where everything is

| What                             | Where                                                                                                                                                                    |
| -------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Files the game downloads         | `client/src/assets/`, 24 models and 4 textures                                                                                                                           |
| Editable Blender projects        | `assets-src/blend/`                                                                                                                                                      |
| Scripts that make them           | `assets-src/blender/`, run by `npm run assets`                                                                                                                           |
| Models and scripts from before   | `assets-src/realistic/`, kept whole and no longer used by the game                                                                                                       |
| Loading                          | `client/src/models/`                                                                                                                                                     |
| Places in the game that use them | `Town.ts`, `Safehouse.ts`, `ItemRenderer.ts`, `ItemIcons.ts`, `WeaponView.ts`, `FireRenderer.ts`, `VehicleRenderer.ts`, `InfectedCrowd.ts`, `SurvivorCrowd.ts`, `Sky.ts` |

Blender MCP was used for the building and for looking at the results in the open Blender window. The same scripts also run without
a window, which is what `npm run assets` does.

## How it was checked

1. **A real match** in a production build, with the real security policy, a game server and local Firebase emulators: a new
   account, a room, three more players connected over the network, a whole day and night, shooting, bites, the bag, the
   phone layout, and coming back after a reload. There was no error in the console.
2. **The game's own scene** with a prepared state, for what one match does not show: all nine zombies walking, attacking and
   dying, every weapon in the hand, all 49 items on the ground and as pictures, four vehicles from the driver's seat and
   from outside, every kind of building from outside and within, the bunker, the camp, the lakes, fire and barricades, by
   day and by night.
3. **Tests**: every item, weapon and piece of clothing has a model, every piece of the town has one, walls stand where the server
   collides with them, drivers see the road, and without any model the simple shapes still work.

Problems that this showed and that were fixed: bodies sank into the ground while dying, wheels hid behind the arches of the cars,
the first shot had no muzzle flash, grass grew on the ramp of the bunker, tinted bodies turned white, steering wheels covered
the road, and the sign of the safehouse hung too high. Whoever opened a room alone could also see a black lobby with an empty
button, because the first state of the room arrived before the game had loaded; `followState` now picks it up.

Not checked: a physical Android phone, only a phone-sized window with emulated touch; and voice chat, whose code was not touched.

## What did not change

Nothing in `server/`, `shared/` or `firebase/` was touched. Movement, collision, combat, zombies' behaviour, inventory, vehicles,
the generator, saving and voice chat work from the same code as before, and `PROTOCOL_VERSION` is still the same.

## Performance

The old and the new version ran one after the other on the same computer (Intel i5-8250U with UHD 620, 1280 x 720), with 40 zombies,
7 teammates, 49 items and 4 vehicles. Milliseconds for a frame are the middle of three rounds, without a limit on the frame
rate. The new version was measured before and after the old one.

| View                 | Before, ms | Now, ms      | Before, triangles | Now, triangles | Draw calls |
| -------------------- | ---------- | ------------ | ----------------- | -------------- | ---------- |
| Low, plaza by day    | 7.4        | 8.0 and 8.0  | 68,548            | 96,060         | 109 → 112  |
| Low, street          | 5.7        | 6.0 and 5.4  | 33,228            | 88,064         | 78 → 77    |
| Low, hospital        | 4.3        | 3.2 and 3.4  | 17,288            | 35,074         | 25 → 20    |
| Low, plaza at night  | 6.7        | 8.6 and 7.3  | 64,424            | 76,338         | 104 → 105  |
| High, plaza by day   | 9.8        | 10.8 and 9.2 | 86,262            | 155,682        | 128 → 132  |
| High, street         | 10.1       | 9.6 and 9.7  | 97,056            | 163,570        | 151 → 154  |
| High, hospital       | 5.8        | 5.3 and 5.3  | 24,072            | 59,626         | 34 → 29    |
| High, plaza at night | 9.5        | 8.6 and 8.6  | 69,016            | 96,176         | 110 → 112  |

So the town shows about twice the detail for about the same time: a little faster on High and in the hospital, up to a tenth slower on
the plaza on Low, and more at night, where the measurements differ by more than the change. All of it is far below the 16.7 ms
of 60 frames a second on this computer.

| Files                             | Before                 | Now                             |
| --------------------------------- | ---------------------- | ------------------------------- |
| Download, all models and textures | 4.5 MB                 | 8.0 MB                          |
| One zombie                        | 591 to 816 KB          | 142 to 308 KB                   |
| Triangles of a zombie up close    | 5000                   | under 1500 with its far version |
| Pictures on models                | One set for each model | One for everything, 172 KB      |

The download is larger because everything is a model now, instead of 13 of them. It is fetched once and cached for good, and the match
starts without waiting for it.

What keeps it fast: one picture and one material for almost everything, models of a town district merged into one mesh, instances
for zombies, teammates and items, poses in a texture, a second level of detail for zombies far away, hidden
sides of boxes left out, districts out of sight switched off, and no plants on Low.

## Checks

| Check                   | Result                                                     |
| ----------------------- | ---------------------------------------------------------- |
| `npm run typecheck`     | Passed                                                     |
| `npm run lint`          | Passed, no warnings                                        |
| `npm test`              | Passed: 914 of 914 tests in 42 files                       |
| `npm run test:emulator` | Not run: rules, login, rooms and database were not touched |

One server test, "simulates eight players and the largest horde well within a tick", measures time against a limit of 15 ms and
sometimes misses it on this laptop: alone it passed twice and then failed once with 15.7 ms. It only runs code that was not changed.

## See it

1. `npm run dev`, then open <http://localhost:5173>.
2. Log in, choose **Create room**, then **Start game**.
3. If it was open before, reload the page once.

The website on Vercel shows the new look only after these changes are committed and pushed to `main`. The game server on Render does
not have to be deployed again.

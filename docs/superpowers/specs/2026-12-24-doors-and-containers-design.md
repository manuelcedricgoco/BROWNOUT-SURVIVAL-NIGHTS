# Island expansion, stage 2: doors, locks, containers and boards anywhere

The second of the five stages in [the island design](2026-12-23-island-design.md). Asked for on 23 December 2026: buildings with doors that
open, some locked and opened with a key, a PIN or a crowbar; zombies that destroy doors and windows, taking long depending on the material;
finds in cabinets, drawers, freezers, weapon cases and crates, mostly 4 to 10 in each; and boards on houses, doors and windows.
Points marked **(call)** were not discussed and were settled while writing this down.

**Status:** approved on 24 December 2026. The [plan](../plans/2026-12-24-doors-and-containers.md) says how it is built.

## Why

The island has 256 buildings to enter, but every one is a shell with open doorways and things on the floor. With doors, a house can be shut
behind you, searched, or defended, and it can hold a surprise.

## Goals

- Every building with rooms has doors, and they work the same everywhere, on a phone too.
- A closed door buys time. How much depends on what it is made of.
- Searching replaces sweeping the floor: open something, look, choose.
- Locked places are worth a detour, and there is always more than one way to deal with a lock, except for the few with a PIN.
- Any building can become a shelter for a while, but the safehouse stays the best place for the night.

**Not in this stage:** hearing through doors, blindness by day and how zombies lose interest (stage 3); climbing (4); making or repairing
doors, and building houses (5); upper floors.

**It would be a failure if** a player could lock teammates out, a team could empty its town on the first day and sit out all seven nights, or
nights became easier or stutter whenever someone opens a door.

## Approaches

1. **Every opening is an entry in a fixed list, and the room only stores what changed (recommended).** Buildings already come from shared plans, so
   the list costs nothing to send. A door that nobody touched is not in the room state at all.
2. **Every door is an object of its own in the room state.** Simpler to write, but some 800 openings and 600 containers would be sent to everyone who joins,
   and a modified client could read what is in every weapon case.
3. **Doors only around the start town.** Cheapest, but the user asked for all buildings, and the rest of the island would feel unfinished.

## Doors

| Door            | On                                                    | Health | One walker needs | Three need |
| --------------- | ----------------------------------------------------- | ------ | ---------------- | ---------- |
| Glass window    | Houses, shops, clinics                                | 30     | 4 s              | 1.5 s      |
| Bamboo          | Bahay kubo                                            | 120    | 17 s             | 6 s        |
| Wood            | Houses, shops, clinics, apartments, chapels           | 240    | 35 s             | 12 s       |
| Steel, shutters | Workshops, warehouses, offices, every door with a PIN | 720    | 104 s            | 35 s       |

Brutes and carabaos need less than half of that. These are starting values; the balance runs decide.

- **Opening and closing** is one tap of the interact button, from either side, at once. Wide openings have double doors or a shutter. A door does not
  close on anyone: it waits until the doorway is free.
- **A closed door stops** players, zombies, sight, bullets and fire. It stops the flashlight's beam too.
- **Zombies never open doors, they break them,** and only when they have noticed someone, or at night when the horde is on its way to the team. Others treat a
  closed door as a wall, so residents stay in their house until somebody lets them out. **(call)**
- **Broken stays broken** for the rest of the match. The doorway can still be boarded up.
- **At the start** a quarter of all doors stand open and one in ten is broken, different in every match. **(call)**
- **The safehouse** gets an old wooden door at the front and the back, with 120 health each. The broken wall stays a hole. **(call)**
- Players' weapons do not harm doors. Glass is the exception.

### Windows

One to four windows of each house, shop and clinic become real: 2.4 m wide, above a sill of 0.9 m. **(call)**

- One sees and shoots through them. Any hit, shot or thrown bottle breaks the glass, which is heard from 15 m.
- Players jump in over the sill once the glass is gone. Zombies climb in too, a second slower than through a door.
- They can be boarded up like doors. All other windows stay pictures on the wall.

A house with a locked door can therefore be entered through the window, loudly. Buildings of steel and rooms with a PIN have no such windows.

## Locks

About one building in four is locked, drawn anew for each match. Never the safehouse, and never where the start town's needs for the night lie.

| Lock | Where                                         | Ways in                                                                    |
| ---- | --------------------------------------------- | -------------------------------------------------------------------------- |
| Key  | Ordinary buildings, all weapon cases in shops | Its key: at once and quiet. A crowbar: 4 s, heard from 25 m. Or the window |
| PIN  | Eight rooms with the best finds               | Only its four digits                                                       |

- **Keys** lie in a drawer or on a resident of another building of the same town. Whoever finds one has found it for the whole team: it takes no room in the
  bag, and the map marks its building. **(call)**
- **PIN rooms:** the hospital's pharmacy, the armory of Camp Dalisay, the arsenal of Angkla Bay, the radio station, the refinery's office, and three strongrooms
  in Kalawang City. The code is new in every match and written on a note somewhere in the same place or the next town. Once found, it shows on the map and at
  the keypad for everyone.
- **The keypad** takes four digits by keyboard or touch. The server checks them. Three wrong tries set off an alarm heard from 60 m, and it takes no
  more for 20 seconds.
- **The crowbar** is a new weapon and tool: 40 damage, 2.2 m, and it never wears out. One always lies in the start town on day 1; others in workshops and
  warehouses.
- An opened lock stays open. Players cannot lock anything, so nobody is ever locked out.

## Containers

| Container        | Stands in                              | Mostly holds                               |
| ---------------- | -------------------------------------- | ------------------------------------------ |
| Cabinet          | Houses, apartments, chapels, offices   | Clothing, cloth, cans, backpacks           |
| Drawers          | Houses, offices, clinics               | Batteries, tape, pills, a few rounds, keys |
| Freezer          | Houses, shops, market, fish port       | Food and drink                             |
| Medicine cabinet | Clinics, hospitals, school             | Medicine                                   |
| Weapon case      | Army bases, some shops, PIN rooms      | Guns, ammunition, vests; always locked     |
| Crate            | Workshops, warehouses, barns, the port | Nails, scrap, wood, gunpowder, tape, fuel  |

One in a bahay kubo, two in a small house, up to four in large buildings: about 600 on the island.

- **Holding the interact button for a second** opens one; it is heard from 5 m. Then the bag opens with its contents beside it, like the stash and the trunks
  today, with a new button to take everything that fits. Several players can search the same one.
- **4 to 10 things in most of them,** in two to four stacks. One in five is empty, because someone was here before. **(call)** A bundle of rounds counts as one thing.
- **What lies in it follows the place.** A house by the sea holds sardines; an army base holds ammunition. Later nights bring better finds, as today.
- **Filled once per match,** when someone first comes near. What was emptied stays empty, so a team has to move on. **(call)**
- **Every morning** some containers of the start town hold what the next night takes: water, food, medicine and pistol rounds, as much as the game puts down
  today. Those things are no longer on the floor.
- **On the ground** still lie scrap, wood, fuel and the keys of vehicles, which are large or needed for the objectives, and whatever players drop.
- **Rationed:** ammunition, medicine and guns have a limit for each town, near what seven days bring there today. Common things fill the rest. This keeps a team
  from living off its first day.
- Containers can also be used to put things in, up to eight stacks.

## Boards anywhere

- **Every doorway and every real window** takes up to three planks, one piece of wood each, and a steel plate on top, exactly like the openings of the
  safehouse today: 60 health for each plank, 120 for a plate.
- **Boards go over the door.** Zombies have to break boards, then the door.
- **Boards never stop the team.** Players squeeze past them, and open a boarded door as usual. This is the rule of today.
- At a door, **a tap opens it and holding boards it up** when there is wood in the bag. The prompt shows both.
- Stash, crafting table and generator remain in the safehouse only, which is why it stays the place to defend.

## How it works

- **Shared:** `openings.ts` lists every door and window with an ID, its box, its material and its building, made from the plans; `containers.ts` does the same
  for containers. Movement, sight, shots, thrown bottles and the flashlight ask the same set of structures: the island plus what is closed right now. Client and server
  build it from the room state, so walking against a door is predicted correctly.
- **Room state:** `openings` holds only those that differ from "closed and whole", and `containers` only those that were opened. What is in closed ones, and
  codes that nobody has found, are never sent.
- **Messages:** `enterPin { code }` and `takeAll`. Everything else uses the interact button and the messages that exist. `PROTOCOL_VERSION` becomes 11.
- **Server:** `BarricadeSystem` becomes `OpeningSystem`, for doors, windows and boards everywhere; a `LockSystem` draws the locks and codes; a
  `ContainerSystem` fills and opens containers.
- **Zombie paths** know two ways to see a closed door: as a wall for the calm, and as extra steps, more for stronger ones, for those that hunt. When a door
  changes, only the paths near it are searched again. One search takes 0.5 to 3.5 ms today.
- **Drawing:** doors, windows, boards and containers near the player are instances of a few models. Doors swing and splinter. New sounds are generated.
- **Models from Blender scripts:** five doors with their remains, glass, six containers open and closed, crowbar, keypad, key and note. Walls get real window
  openings. Each has a simple shape as a fallback.
- **Firestore and accounts** do not change.

## How it will be checked

- Tests through `Simulation` for opening, breaking, locks, codes, containers and boards; one test walks to every container and through every opening on the island.
- A test that no code and no contents of a closed container ever reach a client.
- Balance: the computer players play night 1 and night 4 in all six towns, 12 times each, as after stage 1. Nights won may differ by at most 2 of 12.
- Limits: 10 KB more for someone who joins, no tick above 50 ms when doors change with 90 zombies awake, 1 MB more to download, and the same frame rate within 1 ms.
- In the browser: search a house, use a key, a code and a crowbar, break in through a window, and hold a house that is not the safehouse for a night; on
  the size of a phone too. The lobby as a guest sees it, left over from stage 1.

## Order of work

1. Openings in `shared`, doors that open and close, prediction, zombie paths.
2. Breaking, windows, boards everywhere.
3. Containers, their finds, the panel; the new balance of supplies.
4. Locks, keys, crowbar, codes.
5. Models and sounds.
6. Balance, measuring, playing it, documents.

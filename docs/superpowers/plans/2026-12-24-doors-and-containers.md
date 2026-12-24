# Doors, locks, containers and boards: implementation plan

> **For agentic workers:** executed natively in one session (superpowers:executing-plans). Steps use checkboxes.

**Goal:** Every building has doors that open, lock and break, windows to climb through, and containers to search, and any opening can be boarded up.

**Architecture:** `shared` lists every opening and container from the same building plans as the walls. The room state holds only those that differ
from their beginning. `surroundings(openings)` turns the two into what stands right now; movement, sight, shots, bottles and light ask it on
both sides. On the server `OpeningSystem` replaces `BarricadeSystem`, and `LockSystem` and `ContainerSystem` are new.

**Tech stack:** TypeScript 6.0, Colyseus schema, Babylon.js 9, Blender 5 scripts, Vitest.

**Spec:** [2026-12-24-doors-and-containers-design.md](../specs/2026-12-24-doors-and-containers-design.md)

## Global constraints

- `PROTOCOL_VERSION` 11. New messages: `enterPin { code }` (four digits) and `takeAll` (none), each with a Zod schema.
- `stepMovement` and `stepFlight` stay deterministic. Players and server pass the same surroundings.
- Codes nobody has found and what closed containers hold never leave the server.
- Health: glass 30, bamboo 120, wood 240, steel 720, safehouse doors 120; plank 60, at most 3; plate 120.
- Opening a container takes 1 s and is heard from 5 m; crowbar 4 s, 25 m; glass 15 m; alarm 60 m after three wrong codes, 20 s pause.
- No commit, push or deployment before the user asks.
- Limits: 10 KB more on joining, no tick above 50 ms with 90 zombies and changing doors, 1 MB more download, frame time within 1 ms.
- Nights won by the computer players differ by at most 2 of 12 from stage 1 (night 1: 12; night 4: 11, 11, 11, 11, 11, 12).

## Review focus

1. A door closes while someone stands in it: it must wait. (Task 1)
2. A player stands behind a door that a teammate opens at the same moment: no rubber-banding, because both sides ask the same state. (Task 1)
3. The last player behind a boarded or locked door disconnects: no teammate is locked out. (Tasks 2, 4)
4. Two players take from one container at once: nothing is doubled. (Task 3)
5. A key's container is behind another lock, or its carrier is removed at nightfall: every key and code stays reachable. (Task 4)

## Task 1: Openings and doors

**Files:** create `shared/src/constants/openings.ts`, `shared/src/simulation/surroundings.ts`, `server/src/objectives/OpeningSystem.ts`; change
`plans.ts`, `places.ts`, `heart.ts`, `collision.ts`, `movement.ts`, `throwing.ts`, `interaction.ts`, `state.ts`, `PlayerSystem.ts`, `CombatSystem.ts`,
`FireSystem.ts`, `InventorySystem.ts`, `senses.ts`. **Tests:** `shared/test/openings.test.ts`, `server/test/doors.test.ts`.

**Produces:**

- `interface Opening { id: string; kind: 'door' | 'window' | 'gap'; material: Material | null; box: Structure; building: string; name?: string }`,
  `OPENINGS: ReadonlyMap<string, Opening>`, `DOOR_HEALTH: Record<Material, number>`
- `OpeningState { open: boolean; health: uint16; boards: uint16; locked: boolean }`, `state.openings: map<OpeningState>`; no entry means closed and whole
- `openingAt(openings, id): { open, health, boards, locked }`, `isClosed(...)`, `surroundings(openings): Surroundings`, `Surroundings { at(x, z) }`
- `OpeningSystem.toggle(id)`, `.damage(id, amount)`, `.breakGlass(id)`, `.addPlank(id)`, `.addPlate(id)`, `.prepare()`, `.scatter()`

- [x] Test: every plan building has a door in every outer doorway; IDs are unique; boxes fill the gap in the wall
- [x] Test: a closed door stops `stepMovement`, `hasLineOfSight`, `raycastStructures`, `stepFlight`; an open or broken one does not
- [x] Test: tapping opens and closes; it does not close on someone in the doorway
- [x] Implement, run, pass

## Task 2: Zombies, windows, boards

**Files:** `FlowField.ts`, `ZombieMover.ts`, `ZombieBrain.ts`, `ZombieSystem.ts`, `InteractionSystem.ts`, `CombatSystem.ts`. **Tests:** `server/test/breaking.test.ts`,
changes to `barricades`, `paths` and zombie tests.

**Produces:** `new FlowField(target, costOf: (id: string) => number, options)`; `ZombieMover.walk(zombie, pace, dt, hunting)`; `Blocker { type: 'opening', id }`;
interactions `{ type: 'door', id, open, board? }`, `{ type: 'barricade' | 'plate', id }`

- [x] Test: a hunting walker breaks a wooden door in 30 to 40 s and comes in; a wandering one does not touch it
- [x] Test: a resident of a closed house stays in; at night the horde breaks in
- [x] Test: boards break before the door; a boarded door still lets players open it
- [x] Test: a shot, a blow and a bottle break glass; players jump in over the sill, zombies climb in
- [x] Test: with wood in the bag a tap opens and holding boards up
- [x] Implement, run, pass

## Task 3: Containers

**Files:** create `shared/src/constants/containers.ts`, `server/src/inventory/ContainerSystem.ts`; change `plans.ts`, `places.ts`, `supplies.ts`, `InventorySystem.ts`,
`LandSystem.ts`, `interaction.ts`, `state.ts`. **Tests:** `shared/test/containers.test.ts`, `server/test/containers.test.ts`.

**Produces:** `interface Container { id; kind: ContainerKind; box: Structure; facing: Turn; region: RegionId; building: string }`, `CONTAINERS`,
`state.containers: map<ContainerState { items: map uint16 }>` (only opened ones), `storageAt` with `{ type: 'container', id }`, `ContainerSystem.open(session, id)`, `.fill(region, night)`, `.restock(night)`

- [x] Test: about 600; every one can be reached and faces free floor; each region with buildings has some
- [x] Test: at least 7 of 10 hold 4 to 10 things; one in five is empty; what is closed is not in the state
- [x] Test: emptied ones stay empty, except in the start town in the morning; players' things are never replaced
- [x] Test: `takeAll` takes what fits; two players never get the same thing twice
- [x] Implement, run, pass

## Task 4: Locks

**Files:** create `shared/src/constants/locks.ts`, `server/src/objectives/LockSystem.ts`; change items (crowbar), weapons, messages, `SurvivalRoom.ts`. **Tests:** `server/test/locks.test.ts`.

**Produces:** `PIN_ROOMS`, `state.clues: map<string>` (building to `'key'` or its code), `LockSystem.draw()`, `.unlock(id)`, `.enter(session, code)`; interactions `{ type: 'unlockDoor' | 'pry' | 'keypad', id }`

- [x] Test: a quarter of the ordinary buildings, never the safehouse or where the start town's needs lie; the same in no two matches
- [x] Test: each key and code can be found without passing its own lock
- [x] Test: key, crowbar, window, code; three wrong codes; no code in the state before its note was found
- [x] Implement, run, pass

## Task 5: Client

**Files:** create `client/src/environment/Openings.ts`, `client/src/environment/Containers.ts`, `client/src/ui/KeypadPanel.ts`; change `Safehouse.ts`, `GameSession.ts`, `LocalPlayer.ts`,
`prompts.ts`, `objectives.ts`, `InventoryPanel.ts`, `mapMarks.ts`, `MatchAudio.ts`, `Lighting.ts`. **Tests:** beside the existing ones.

- [x] Doors, windows, boards and containers near the player as instances, with simple shapes first
- [x] Prompts, container side of the bag with "Take all", keypad for keys and touch, clues on the map
- [x] Sounds

## Task 6: Models

- [x] `openings.py` and `containers.py`; real window openings in `plans.py`; crowbar in `items.py`; tests of sizes and limits

## Task 7: Balance and finish

- [x] Computer players in six towns, nights 1 and 4, 12 each; costs of ticks, joining, frames, download
- [x] Browser: house, key, code, crowbar, window, a night in another house, phone size, lobby as a guest
- [x] Documents, `npm run typecheck && npm run lint && npm test`, `npm run test:emulator`

## What came out differently

- The models are in one script, `fittings.py`, with the crowbar in `weapons.py`, and one class draws them all: `Fittings.ts`. Keys and notes have no model.
- Clues are a list below the map, because their names covered each other on it. What is in a container shows below the heading of the bag.
- Weapon cases behind a code have no second lock.
- Paths through a door that changed are renewed two in each tick at most; all at once took up to 300 ms.
- Night 4 is won in 63 of 72 matches of the computer players, 67 before this stage. The limit of 2 for each town holds.
- Joining takes 13.7 KB with eight players, of which doors and locks are 3.5 KB.

Not done: comparing the frame time with stage 1 side by side (now 16.7 ms, at worst 21.8 ms, on a PC), a night in the browser in another house than the safehouse, a real
Android phone, and a real group.

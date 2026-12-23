# Bigger Town Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A town of 240 × 240 m with places to enter, a bunker that is really underground, 4 minute days and bottles to refill.

**Architecture:** `floorHeight(point)` in `shared` gives every position its one height; structures get a `base`, and heights are derived from positions, never sent. Structures live in a grid (`StructureSet`). `PLACES` describes what each place holds and who waits there; `InventorySystem` and `SpawnDirector` read it. The client draws from the same data.

**Tech Stack:** TypeScript 6.0, Colyseus schema 5, Babylon.js 9, Vitest 5.

**Spec:** `docs/superpowers/specs/2026-12-23-bigger-town-design.md`

## Global Constraints

- The rules and conventions in `CLAUDE.md` apply to every task. `stepMovement` stays deterministic.
- All numbers come from the spec, copied exactly.
- `PROTOCOL_VERSION` is 6. No Firestore change, no new messages, no new dependencies or files to download.
- No height of a zombie or an item in the room state: client and server call `floorHeight`.
- The structures, supplies and barricades of the present town keep their positions; only the market and the school become walls with openings, with their supplies inside.
- Openings are at least 2.4 m wide. Structures that can be walked under or over do not exist outside the bunker.
- Work on the branch `feature/bigger-town`. Commit by path.
- Tasks 1 to 6 may leave the client drawing new kinds as plain boxes, but it must compile.

Checks, side by side where they do not depend on each other. The timing test needs the processor to itself, so `server/test` runs alone:

```bash
npm run build:shared && node scripts/vitest.mjs run shared/test   # or server/test, client/test
npm run typecheck && npm run lint && npx prettier --check . '!.superpowers'
```

## Review Focus

1. **Walking and sprinting down the ramp with a delay of 200 ms** causes no hopping and no corrections, and a jump on the ramp lands on the ramp. Task 2, and Task 9 in the browser.
2. **Two players or a zombie and a player, one above and one below, a metre apart on the map** cannot hit, bite, infect, revive or see each other, or take each other's items. Task 3.
3. **A player who spends the night in the bunker, or at the edge of the map,** is still attacked, and zombies find the ramp. Tasks 3 and 5.
4. **Drinking with a full bag, and refilling with a full bag,** neither loses nor duplicates a bottle. Task 6.
5. **A room of eight spread over the whole map at night 7** stays within the tick limit. Tasks 3 and 5.

---

### Task 1: Structures in a grid

**Files:**

- Create: `shared/src/simulation/StructureSet.ts`
- Modify: `shared/src/simulation/collision.ts`, `shared/src/index.ts`, `server/src/objectives/BarricadeSystem.ts`, `server/src/zombies/ZombieMover.ts`, `ZombieBrain.ts`, `client/src/player/Spectator.ts`
- Test: `shared/test/collision.test.ts` (new; the `collision` and `line of sight` tests move here from `world.test.ts`)

**Interfaces (produces):**

```ts
class StructureSet {
  constructor(structures: readonly Structure[]);
  readonly all: readonly Structure[];
  /** Everything within 2 m of the 8 m square that holds the point. Never creates objects. */
  at(x: number, z: number): readonly Structure[];
  /** The same set with a few more, for boards. Shares the grid. */
  with(extra: readonly Structure[]): StructureSet;
}
const TOWN: StructureSet;                       // new StructureSet(STRUCTURES), the default everywhere
Structure += { base?: number; seeThrough?: boolean }   // base: height of its underside, 0 when missing
resolveCircle(position, radius, structures?: StructureSet, feet?)
groundHeight, raycastStructures, hasLineOfSight // take a StructureSet as well
```

A ray visits the squares it crosses in order and stops once it has a hit nearer than the next square. `seeThrough` structures stop circles but not rays. `BarricadeSystem.colliders` becomes a `StructureSet`.

- [ ] **Step 1: Write the failing tests**
  - "finds the same as looking at every structure": 2000 fixed pseudo-random positions and rays over the town give the same result from `TOWN` as from plain loops over `STRUCTURES` written in the test.
  - "adds boards without changing the town": `TOWN.with([box])` blocks a ray that `TOWN` lets pass.
  - "lets rays through a fence, but nobody walking".
  - "ignores what is overhead": a circle with feet at −3 passes under a box with `base: -0.3`; one at 0 does not.
- [ ] **Step 2:** Run `shared/test/collision.test.ts`. Expected: FAIL, `StructureSet` does not exist.
- [ ] **Step 3:** Implement, and let every caller use it. A circle needs 1.8 m of headroom.
- [ ] **Step 4:** Run all tests and checks. Expected: PASS, with no other test changed than for the new parameter type.
- [ ] **Step 5:** Commit "Look up structures in a grid".

### Task 2: Ground with a height, and the bunker

**Files:**

- Create: `shared/src/constants/bunker.ts`
- Modify: `shared/src/constants/world.ts` (`WORLD_HALF_SIZE = 120`), `game.ts` (`PROTOCOL_VERSION = 6`), `shared/src/simulation/collision.ts`, `movement.ts`
- Test: `shared/test/bunker.test.ts` (new), `shared/test/world.test.ts`

**Interfaces (produces):**

```ts
const BUNKER: { x: -88; z: -86; width: 22; depth: 18; floor: -3 };
const RAMP: { fromX: -67; toX: -77; z: -86; width: 3 }; // from ground level down to the bunker
const BUNKER_STRUCTURES: readonly Structure[]; // walls with base -3, earth with base -0.3 and height 1.6
function floorHeight(point: Point): number; // 0, -3, or in between on the ramp
```

`groundHeight` starts from `floorHeight`. In `stepMovement`, a player who stood on the floor and did not jump stays on it when it drops by at most 0.3 m in a tick.

- [ ] **Step 1: Write the failing tests**
  - "walks and sprints down and up without leaving the ground": over the whole ramp `y` equals `floorHeight` and `velocityY` is 0 on every tick, also boosted.
  - "can jump on the ramp and in the bunker, and lands on the floor".
  - "cannot climb the earth or fall into the ramp from the side": 400 ticks of sprinting and jumping at each outer side from outside never give `y < 0`.
  - "still steps off a crate by falling".
  - "keeps the earth between above and below": a ray from (−88, 1.65, −72) to a point in the bunker is stopped.
- [ ] **Step 2:** Run it. Expected: FAIL.
- [ ] **Step 3:** Implement. Move the existing "inside the world" test to the new size.
- [ ] **Step 4:** Run `shared/test`. Expected: PASS.
- [ ] **Step 5:** Commit "Give the ground a height and dig a bunker".

### Task 3: Zombies, shots and hands on two levels

**Files:**

- Modify: `server/src/zombies/FlowField.ts`, `ZombieMover.ts`, `ZombieBrain.ts`, `senses.ts`; `server/src/combat/CombatSystem.ts`; `server/src/survival/SurvivalSystem.ts`; `server/src/inventory/InventorySystem.ts`; `shared/src/simulation/collision.ts`, `interaction.ts`
- Test: `server/test/bunker.test.ts` (new), `server/test/simulation.test.ts` (timing), `shared/test/world.test.ts` (`findInteraction`)

**Interfaces (produces):**

```ts
hasLineOfSight(from, to, height, structures?)   // `height` counts from the floor under each end
rayCylinder(origin, direction, centre, radius, height, base = 0)   // the hit's height counts from base
isUnderground(point: Point): boolean            // floorHeight(point) < -1.5
class FlowField { constructor(target, isStanding, maxSteps = Infinity); reaches(from: Point): boolean }
```

`ZombieMover.fieldTo(goal, from)`: an exact field of 60 steps when it reaches `from`, otherwise a full field towards the nearest free cell to the middle of the goal's 8 m square. `BLOCKED` ignores structures overhead. `resolveCircle` gets `floorHeight` as `feet`, for zombies and dropped items. `canSee` treats underground as dark. `findInteraction` accepts players and items only with a clear line at 1.2 m.

- [ ] **Step 1: Write the failing tests**
  - "follows a player down the ramp": a walker at (−60, −86) and a player in the store room; within 60 s it bites.
  - "comes from the far corner": from (110, 110) to a player in the bunker it arrives, without a path longer than 1.5 times the shortest.
  - "cannot reach, see, infect or shoot each other through the earth": player at ground level beside the bunker, walker and spore walker below, 1 m apart on the map.
  - "is hit where it stands underground": pistol at 5 m in the bunker, body and head.
  - "does not take, revive or refill through a wall": for `findInteraction`, with a wall between and without.
  - "sees a flashlight underground by day as at night".
  - Timing: the existing full room test, plus one with eight players spread over the corners and the middle. Limit 15 ms on average, aim 5 ms; write the result down.
- [ ] **Step 2:** Run them. Expected: FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run `server/test` alone, then the rest. Expected: PASS.
- [ ] **Step 5:** Commit "Let zombies and shots go underground".

### Task 4: The places

**Files:**

- Create: `shared/src/constants/places.ts` (places and their walls, furniture and item spots), `shared/src/constants/buildings.ts` (helper for walls with openings)
- Modify: `shared/src/constants/world.ts`, `items.ts` (`areas`), `client/src/environment/structures.ts` (plain boxes for new kinds)
- Test: `shared/test/world.test.ts`, `server/test/paths.test.ts` (new)

**Interfaces (produces):**

```ts
const PLACE_IDS = ['hospital', 'school', 'market', 'stores', 'base', 'bunker'] as const;
interface Place extends Rectangle {
  name: string;
  residents: number;
  loot: readonly { kinds: readonly ItemKind[]; count: number }[];
}
const PLACES: Readonly<Record<PlaceId, Place>>;
function placeAt(point: Point): PlaceId | null;
LootArea += 'hospital' | 'stores' | 'base' | 'bunker'; // 'school' and 'market' move inside
const WATER_SOURCES: readonly Structure[]; // five, see the spec
function walls(
  kind,
  rectangle,
  height,
  openings: readonly { side: 'n' | 'e' | 's' | 'w'; at: number; width: number }[],
): Structure[];
StructureKind +=
  'buildingWall' |
  'fence' |
  'water' |
  'shelf' |
  'counter' |
  'bed' |
  'desk' |
  'faucet' |
  'fountain' |
  'pump' |
  'waterTower' |
  'mast' |
  'tent' |
  'fillingStation' |
  'earth' |
  'bunkerWall';
```

Names: San Dalisay Hospital, San Dalisay Elementary School, Public Market, Highway Stores, Camp Dalisay, The Bunker.

- [ ] **Step 1: Write the failing tests**
  - The existing world tests run over the new data. "keeps the present town": every old structure except the market and the school is still there.
  - "has room for everything": per place, item spots ≥ its finds for eight players; in the present town, spots ≥ the core supplies for eight players on night 7 owning every gun.
  - "has openings all kinds fit through" and "two ways out", except the bunker.
  - "can be walked to" (`paths.test.ts`): a field from the safehouse reaches every item spot, zombie spawn and water source, and one from each place reaches the safehouse.
  - "has cover along the roads": at every 5 m of road some structure over 1.2 m stands within 25 m.
- [ ] **Step 2:** Run them. Expected: FAIL.
- [ ] **Step 3:** Lay out the places, roads, houses, trees and about 20 new zombie spawns. `ROADS` moves from the client to `world.ts`.
- [ ] **Step 4:** Run all tests and checks, then the timing test alone. Expected: PASS.
- [ ] **Step 5:** Commit "Build the hospital, school, stores, base and market".

### Task 5: Longer days, residents and finds

**Files:**

- Modify: `shared/src/constants/game.ts` (`DAY_SECONDS = 240`), `nights.ts`; `server/src/inventory/supplies.ts`, `InventorySystem.ts`; `server/src/zombies/SpawnDirector.ts`, `ZombieSystem.ts`; `server/src/objectives/NightDirector.ts`
- Test: `server/test/supplies.test.ts` (new), `server/test/zombies.test.ts`, `shared/test/world.test.ts`

**Interfaces (produces):**

```ts
residentCount(place: Place, night: number, players: number): number  // residents + (night >= 6 ? 2 : night >= 3 ? 1 : 0) + Math.floor(players / 3)
Supply += { place: PlaceId | 'town' }
SpawnDirector.placeResidents(night); ZombieSystem.removeBeyond(distance: number): void
const SPAWN_DISTANCE = { from: 35, to: 90 };              // from: to every living player, to: to one of them
```

Supplies for `'town'` only go within 65 m of the plaza and outside the market and the school. A spot outside the asked place is never used; a supply without a spot is left out, least important first. If no spawn fits `SPAWN_DISTANCE`, the one furthest from its nearest player is used.

- [ ] **Step 1: Write the failing tests**
  - "puts what the night needs in the present town" and "fills each place with its own finds", for 1, 4 and 8 players, 50 random days each. Guns never appear before their night.
  - "drops nothing for lack of room": the heaviest plan, eight players on night 7 owning every gun, is placed completely. (Deferred since stage 1.)
  - "waits inside with the kinds of the coming night, and none that charge".
  - "come from at least 35 and at most 90 metres away", with players at the safehouse, spread out, in the bunker and at (115, 115); at the safehouse all eleven old spawns are used.
  - "leaves behind who is too far away when the night begins": a resident 95 m from everyone is gone, one at 50 m stays.
  - "attacks someone who hides in the bunker": night 1, a passive player is bitten before sunrise.
- [ ] **Step 2:** Run them. Expected: FAIL.
- [ ] **Step 3:** Implement. Update tests that relied on a 75 s day through the constant.
- [ ] **Step 4:** Run `server/test` alone, then the rest. Expected: PASS.
- [ ] **Step 5:** Commit "Lengthen the day and fill the new places".

### Task 6: Refilling water

**Files:**

- Modify: `shared/src/constants/items.ts`, `safehouse.ts` (`WORK_SECONDS.refill = 1.5`), `shared/src/simulation/interaction.ts`; `server/src/inventory/InventorySystem.ts`, `server/src/objectives/InteractionSystem.ts`; `client/src/environment/itemShapes.ts`, `client/src/survival/prompts.ts`
- Test: `server/test/inventory.test.ts`, `shared/test/world.test.ts`, `client/test/shapes.test.ts`

**Interfaces (produces):** `ItemKind += 'emptyBottle'`; `Interaction += { type: 'refill' }`; `unavailable` reason `+= 'needsBottle'`; `InventorySystem.refill(session: PlayerSession): void`. Refilling comes after picking up and before the stash.

- [ ] **Step 1: Write the failing tests**
  - "leaves an empty bottle": last of a stack in the same slot; one of several onto other empties or a free slot; with a full bag on the ground at the player's feet.
  - "fills every empty bottle after 1.5 seconds": 7 empties and 3 full become 10 full.
  - "keeps the bottles that do not fit": with no free slot, the total of full and empty bottles never changes, over 200 random bags.
  - "stops when the button is let go or the player is downed".
  - "says a bottle is needed at a source" only when nothing else is in reach.
  - "is never placed as a supply".
- [ ] **Step 2:** Run them. Expected: FAIL.
- [ ] **Step 3:** Implement. The prompt reads "Hold to refill bottles", or for touch the same wording as the other held actions.
- [ ] **Step 4:** Run all tests and checks. Expected: PASS.
- [ ] **Step 5:** Commit "Refill bottles at faucets, the fountain and the lake".

### Task 7: Drawing the bigger town

**Files:**

- Create: `client/src/environment/interiors.ts` (painters of the new kinds, floors and roofs)
- Modify: `client/src/environment/Town.ts`, `structures.ts`, `Lighting.ts`, `SunShadows.ts`, `ItemRenderer.ts`, `Particles.ts`, `client/src/scenes/TownScene.ts`, `client/src/zombies/ZombieRenderer.ts`, `client/src/player/Spectator.ts`
- Test: `client/test/town.test.ts` (new, with `NullEngine`), `client/test/zombies.test.ts`

Ground, roads and undergrowth are cut into districts. No ground covers the bunker or the ramp. Roofs have an underside. Zombies, items, soft shadows, spores and blood stand on `floorHeight`. `Lighting.update` gets `underground: boolean` and fades sky, ambient and sun to the night's values within 0.5 s. The sun only draws shadows of districts within `AREA`.

- [ ] **Step 1: Write the failing tests**
  - "draws every kind of structure within its box", with 0.15 m to spare; roofs, signs, the mast and trees excepted.
  - "leaves the ramp and the bunker open": no ground vertex above `floorHeight + 0.05` inside them.
  - "puts zombies, items and shadows on the floor underground".
  - "gets dark underground by day and light again outside".
  - "draws nothing further than the view distance": districts beyond it are disabled.
- [ ] **Step 2:** Run them. Expected: FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run `client/test`, typecheck, lint, build. Expected: PASS.
- [ ] **Step 5:** Commit "Draw the bigger town and the bunker".

### Task 8: Finding the way

**Files:**

- Create: `client/src/ui/Compass.ts`
- Modify: `client/src/ui/Hud.ts`, `styles.css`, `client/src/survival/objectives.ts`, `client/src/audio/MatchAudio.ts`
- Test: `client/test/compass.test.ts` (new)

**Interfaces (produces):** `bearings(view: { x; z; yaw }, marks): { name; offset: number; metres: number }[]`, where `offset` runs from −1 at the left edge to 1 at the right over 120°, and marks outside it are left out.

- [ ] **Step 1: Write the failing tests:** straight ahead gives 0; 60° to the right gives 1; behind is left out; no jump when yaw passes ±π; the place one stands in is left out; names closer than 0.18 to a nearer mark are hidden.
- [ ] **Step 2:** Run it. Expected: FAIL.
- [ ] **Step 3:** Implement. The HUD shows the compass, a place's name on entering it (not again within 30 s), and "Dusk in 45 seconds. Head back." once a day.
- [ ] **Step 4:** Run `client/test`, typecheck, lint. Expected: PASS.
- [ ] **Step 5:** Commit "Add a compass and place names".

### Task 9: The whole thing in the browser, and documents

**Files:** `docs/GDD.md`, `docs/ARCHITECTURE.md`, `docs/API.md`, `README.md`, `CLAUDE.md` (heights come from `floorHeight`; places live in `places.ts`)

- [ ] **Step 1:** Run the game locally without the real Firebase project. At 1600 × 900, 800 × 360 and 390 × 844, visit every place by day and at night. Expected: no console errors, no gaps in walls, floors or earth, the compass and the bars do not overlap.
- [ ] **Step 2:** Walk, sprint and jump on the ramp with 200 and 400 ms of delay. Expected: no correction above 0.05 m that was not there on flat ground.
- [ ] **Step 3:** Compare with `main`, taking turns, 24 zombies on the plaza, phone and PC settings. Expected: the median frame takes at most 10% longer, and loading at most 0.5 s longer. Measure the slowest new place as well and write it down.
- [ ] **Step 4:** Let a bot walk from the safehouse to each place and back within one day, alone, with stage 1 gear. Expected: any two places fit in a day.
- [ ] **Step 5:** Update the documents.
- [ ] **Step 6:** Run all checks and `npm run test:emulator`. Expected: PASS.
- [ ] **Step 7:** Commit "Document the bigger town".

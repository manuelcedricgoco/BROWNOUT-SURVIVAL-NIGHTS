# Inventory, Items and Infection Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the weight-limited bag with real slots, add all requested gear, and make bites infectious.

**Architecture:** Each player's replicated state gets a fixed array of 42 slots plus what they wear. `shared` holds the item catalogue and read-only slot questions, so the server's decisions and the client's display agree; only the server changes slots, in `server/src/inventory/bag.ts`. The weapon in hand is derived from the active quick slot and never stored separately.

**Tech Stack:** TypeScript 6.0, Colyseus schema 5, Zod, Babylon.js 9, Vitest 5.

**Spec:** `docs/superpowers/specs/2026-12-23-inventory-items-infection-design.md`

## Global Constraints

- The rules and conventions in `CLAUDE.md` apply to every task.
- Item, weapon, wearable and infection numbers come from the tables in the spec, copied exactly.
- `PROTOCOL_VERSION` is 4. No Firestore document changes. No new dependencies or downloaded files.
- Quick slots are at least 44 px on a phone. New text uses `el()` and `setText()`.
- Work on the branch `feature/inventory-items-infection`. Commit by path. Never include the password field work (`AuthScreen.ts`, `PasswordField.ts`, the `.password` and `.reveal` styles) in these commits.
- Tasks 1 to 5 leave later workspaces not compiling. Each task names the checks that must pass; from Task 6 on, all of them.

Checks, run side by side where a task lists several:

```bash
npm run build:shared && node scripts/vitest.mjs run shared/test   # or server/test, client/test
npm run typecheck -w @brownout/server                             # or @brownout/client
```

## Review Focus

1. **Tapping fast or dragging things around never loses or copies an item.** Pinned by the conservation test in Task 2.
2. **A slot number beyond the worn backpack, or the same slot twice,** changes nothing. Task 2.
3. **Switching weapon, moving or dropping a gun during a reload** cancels it and keeps every round. Task 2.
4. **Leaving and rejoining** keeps gear, infection and remaining bandage time. Task 3.
5. **Tapping a quick slot on a phone** neither turns the view nor attacks. Task 7, in the browser.

---

### Task 1: Catalogue, slots and state in `shared`

**Files:**

- Modify: `shared/src/constants/items.ts`, `weapons.ts`, `zombies.ts`, `player.ts`, `game.ts`
- Create: `shared/src/simulation/slots.ts`, `shared/test/slots.test.ts`
- Modify: `shared/src/schemas/state.ts`, `schemas/messages.ts`, `protocols/messages.ts`, `simulation/interaction.ts`, `simulation/movement.ts`, `index.ts`
- Test: `shared/test/world.test.ts` (replace "inventory weight", adapt "findInteraction")

**Interfaces (produces):**

```ts
// weapons.ts
WEAPON_IDS = ['fists','knife','bolo','machete','sword','pistol','shotgun','semiAuto','machineGun','sniper']
AMMO_KINDS = ['pistolAmmo','shotgunAmmo','semiAutoAmmo','machineGunAmmo','sniperAmmo']
WeaponDefinition += { noise: number; ammo: AmmoKind | null }   // magazineSize and reloadMs stay 0 for melee

// items.ts
WEAPON_ITEMS   // WEAPON_IDS without 'fists'
CONSUMABLE_KINDS = ['sardines','cornedBeef','fruitCocktail','mre','water','energyDrink','cure','bandage','firstAidKit','pills','battery']
CLOTHING_KINDS = ['hoodie','denimJacket','ridingJacket']; VEST_KINDS = ['lightVest','policeVest','militaryVest']
BACKPACK_KINDS = ['smallBackpack','hikingBackpack','militaryBackpack']
ITEM_KINDS     // all of the above, then 'wood','scrap','fuel'
interface ItemDefinition { name; stack; bundle; limit?; areas; find?: { weight: number; fromNight: number } }
interface ConsumableEffect { hunger?; thirst?; health?; battery?; bandageSeconds?; boostSeconds?: number; cures?: true }
CONSUMABLES: Record<ConsumableKind, ConsumableEffect>
CLOTHING: Record<ClothingKind, { protection: number; infectionFactor: number }>
VESTS: Record<VestKind, { protection: number }>;  BACKPACKS: Record<BackpackKind, { slots: number }>
STARTING_SLOTS: readonly { slot: number; kind: ItemKind; quantity: number; loaded?: number }[]

// slots.ts: questions only, nothing here changes a slot
QUICK_SLOTS = 6; MAX_SLOTS = 42
interface Slot { kind: ItemKind | ''; quantity: number; loaded: number }
interface Bag { readonly slots: ArrayLike<Readonly<Slot>>; readonly backpack: BackpackKind }
interface Outfit extends Bag { readonly vest: VestKind | ''; readonly clothing: ClothingKind | ''; readonly activeSlot: number }
slotCount(bag: Bag): number
countOf(bag: Bag, kind: ItemKind): number
roomFor(bag: Bag, kind: ItemKind): number            // stacks, free slots and limit
fitsBackpack(bag: Bag, kind: BackpackKind): boolean  // false while a slot it lacks is in use
wearsOnPickUp(outfit: Outfit, kind: ItemKind): boolean
canPickUp(outfit: Outfit, kind: ItemKind): boolean   // wearsOnPickUp or roomFor > 0
heldWeapon(outfit: Outfit): WeaponId                 // 'fists' unless the active slot has a weapon

// PlayerState: - weapon, pistolMagazine, shotgunMagazine, inventory
//              + activeSlot uint8, slots t.array(SlotState), backpack, vest, clothing, infected, bandaged, boosted
// ItemState + loaded uint8.  SurvivalState.stash becomes t.map('uint16') by ItemKind.  InventoryState is removed.
// MovementState + boosted: boolean

// messages: selectWeapon, useItem, dropItem and transferItem are replaced by
UseSlot 'useSlot' { slot }; MoveSlot 'moveSlot' { from, to }; DropSlot 'dropSlot' { slot }
StoreSlot 'storeSlot' { slot }; TakeItem 'takeItem' { item }; TakeOff 'takeOff' { place: 'vest' | 'clothing' }
```

**Values not in the spec:**

- `spread` / `hitPadding`: fists, knife, bolo, machete, sword 0 / 0.45; pistol 0.008 / 0.1; shotgun 0.07 / 0.05; semiAuto 0.006 / 0.08; machineGun 0.03 / 0.08; sniper 0 / 0.1.
- `stack` / `bundle`: pistolAmmo 60 / 12, shotgunAmmo 25 / 5, semiAutoAmmo 60 / 20, machineGunAmmo 120 / 60, sniperAmmo 20 / 5, battery 5 / 1, wood 5 / 1, scrap 10 / 1, fuel 1 / 1 with `limit: 3`, weapons and wearables 1 / 1. Battery restores 60.
- `ZombieDefinition.infectionChance` holds the spec's chances. `NOISE` loses `melee`, `pistol` and `shotgun`, which move to `WeaponDefinition.noise`.
- `player.ts`: `BOOST_FACTOR = 1.25`, `INFECTION_DAMAGE_PER_SECOND = 10 / 60`, `BANDAGED_FACTOR = 0.5`.
- Starting slots: 0 bolo, 1 pistol loaded 12, 2 firstAidKit, 3 bandage, 4 sardines, 5 water, 6 pistolAmmo 24, 7 battery.
- `find` as weight, from night: knife 3,1; machete 3,1; sword 1,2; pistol 1,1; shotgun 2,2; semiAuto 2,3; sniper 1,4; machineGun 1,5; energyDrink 4,1; mre 2,1; hoodie 3,1; denimJacket 2,1; ridingJacket 1,3; lightVest 2,2; policeVest 2,3; militaryVest 1,5; hikingBackpack 2,1; militaryBackpack 1,4.
- `areas`: new guns and vests `plaza, garage, farm`; blades `farm, garage, home`; clothing `home, market`; backpacks `school, home`; food and drinks `market, home`; medicine `clinic, school, church`.

- [ ] **Step 1: Write the failing tests** in `shared/test/slots.test.ts`, with a helper `bag(entries, outfit = {})` that fills 42 empty slots.

```ts
it('offers 18, 30 and 42 slots', () => {
  expect(BACKPACK_KINDS.map((backpack) => slotCount(bag([], { backpack })))).toEqual([18, 30, 42]);
});
it('counts room in started stacks and free slots, up to a limit', () => {
  expect(roomFor(bag([]), 'water')).toBe(18 * 5);
  expect(roomFor(bag([[0, 'water', 4]]), 'water')).toBe(1 + 17 * 5);
  expect(
    roomFor(
      bag([
        [0, 'fuel', 1],
        [1, 'fuel', 1],
      ]),
      'fuel',
    ),
  ).toBe(1);
  expect(roomFor(bag(range(18).map((slot) => [slot, 'knife', 1])), 'water')).toBe(0);
});
it('holds only a weapon in the active quick slot', () => {
  expect(heldWeapon(bag([[1, 'pistol', 1]], { activeSlot: 1 }))).toBe('pistol');
  expect(heldWeapon(bag([[1, 'water', 1]], { activeSlot: 1 }))).toBe('fists');
});
it('refuses a smaller backpack while the slots it lacks are used', () => {
  const full = bag([[29, 'wood', 1]], { backpack: 'hikingBackpack' });
  expect(fitsBackpack(full, 'smallBackpack')).toBe(false);
  expect(fitsBackpack(full, 'militaryBackpack')).toBe(true);
});
it('puts on what is missing, and only a bigger backpack', () => {
  expect(wearsOnPickUp(bag([]), 'lightVest')).toBe(true);
  expect(wearsOnPickUp(bag([], { vest: 'lightVest' }), 'militaryVest')).toBe(false);
  expect(wearsOnPickUp(bag([]), 'hikingBackpack')).toBe(true);
  expect(wearsOnPickUp(bag([]), 'smallBackpack')).toBe(false);
});
it('gives every gun its own ammunition and fits every starting item', () => {
  const ammo = WEAPON_IDS.flatMap((id) => WEAPONS[id].ammo ?? []);
  expect(new Set(ammo)).toEqual(new Set(AMMO_KINDS));
  for (const { slot, kind, quantity } of STARTING_SLOTS) {
    expect(slot).toBeLessThan(18);
    expect(quantity).toBeLessThanOrEqual(ITEMS[kind].stack);
  }
});
it.each([useSlotSchema, dropSlotSchema, storeSlotSchema])(
  'accepts only slots that can exist',
  (schema) => {
    expect(schema.safeParse({ slot: 41 }).success).toBe(true);
    for (const slot of [-1, 42, 1.5, '1']) expect(schema.safeParse({ slot }).success).toBe(false);
  },
);
```

In `world.test.ts` add `boosted: false` to `start`, and to "movement": a boosted step covers `WALK_SPEED * 1.25 * TICK_SECONDS`.

- [ ] **Step 2:** Run the shared tests. Expected: FAIL, `slots` is not exported.
- [ ] **Step 3:** Implement the interfaces above. `findInteraction` takes an `Outfit` with a position, and uses `countOf` for scrap, fuel and wood and `canPickUp` for items; its order and results stay the same.
- [ ] **Step 4:** Run the shared tests. Expected: PASS.
- [ ] **Step 5:** Commit: `Add item catalogue and slot inventory to shared`.

---

### Task 2: Server inventory and combat

**Files:**

- Create: `server/src/inventory/bag.ts`, `server/test/inventory.test.ts`
- Modify: `server/src/inventory/InventorySystem.ts`, `combat/CombatSystem.ts`, `players/PlayerSession.ts`, `players/PlayerSystem.ts`, `objectives/GeneratorSystem.ts`, `objectives/InteractionSystem.ts`, `rooms/Simulation.ts`, `rooms/SurvivalRoom.ts`, `survival/SurvivalSystem.ts`
- Test: `server/test/simulation.test.ts`; `server/test/emulator/match.test.ts` (`SelectWeapon` becomes `UseSlot { slot: 1 }`, and it waits for `activeSlot` 1)

**Interfaces:**

- Consumes: everything Task 1 produces.
- Produces:

```ts
// bag.ts, the only code that changes slots. `kind` '' always goes with quantity 0 and loaded 0.
addItem(bag: MutableBag, kind: ItemKind, quantity: number, loaded?: number): number   // how many fitted
removeItem(bag: MutableBag, kind: ItemKind, quantity: number): number                 // from the last slot first
takeFromSlot(slot: Slot, quantity: number): number
moveSlot(bag: MutableBag, from: number, to: number): boolean                          // stacks, else swaps
// InventorySystem(world, survival)
use(session, slot); move(session, from, to); drop(session, slot); store(session, slot); take(session, kind); takeOff(session, place); pickUp(session, itemId); stock(night)
// SurvivalSystem.consume(session: PlayerSession, kind: ConsumableKind): boolean       // false when it would do nothing
// PlayerSession: + reloadSlot: number   // the slot being reloaded, -1 for none
```

- [ ] **Step 1: Write the failing tests** in `server/test/inventory.test.ts`. `slotsOf(session)` lists filled slots as `[index, kind, quantity]`.

```ts
it('fills stacks first, then quick slots for things to use and the backpack for materials')
  // water 7 into the starting bag: slot 5 has 5, slot 8 has 3. wood 1 goes to slot 9.
it('moves, stacks and swaps', …)      // move(5, 10); stacking 4 + 3 water leaves 5 and 2; bolo and pistol trade places
it('ignores slots that are not there', () => {
  const before = slotsOf(ana);
  for (const [from, to] of [[0, 0], [0, 18], [30, 0], [17, 3]] as const) simulation.inventory.move(ana, from, to);
  expect(slotsOf(ana)).toEqual(before);
});
it('takes a weapon out of the backpack by swapping it into the hand', …)  // sword in 10, use(10): activeSlot stays 0, slot 0 sword, slot 10 bolo
it('fights with fists when the weapon in hand is gone', …)                // drop(0): heldWeapon is 'fists', attack does 15 damage
it('cancels a reload when the gun leaves the hand, without losing rounds', () => {
  // pistol loaded 2, 24 rounds: reload, then move / drop / use another slot before it is done
  // expect reloading false, loaded 2 wherever the gun is, 24 rounds left
});
it('keeps rounds in a dropped gun and turns them into ammunition in the stash', …) // ItemState.loaded 12; stash pistol 1, pistolAmmo 12
it('puts on a bigger backpack when picking it up and leaves the old one behind', …)
it('refuses a smaller backpack while its missing slots are in use', …)
it('takes off a vest into a free slot, and not into a full bag', …)
it('carries at most three fuel cans', …)
it('never loses or copies anything', () => {
  // seeded generator, 3000 random use(weapons and wearables only) / move / drop / store / take / takeOff / pickUp calls
  // by two players at the stash. Totals per kind over slots, worn, ground and stash, with loaded rounds
  // counted as their ammunition, are the same after every call.
});
```

Bodies follow the comments. Move the four tests under `describe('inventory')` in `simulation.test.ts` here where they are covered, and give the rest of that file a helper `give(session, kind, quantity)` built on `addItem`.

- [ ] **Step 2:** Run the server tests. Expected: FAIL, `bag.js` not found.
- [ ] **Step 3:** Implement. `CombatSystem` reads `heldWeapon(state)`, `WEAPONS[weapon].ammo`, `.noise` and the `loaded` of the active slot. In `update` it clears `reloading` when `activeSlot` or its kind is no longer what `reloadSlot` started with. `resume` copies slots, `activeSlot` and what is worn field by field. `stash` handling uses `?? 0`.
- [ ] **Step 4:** Run the server tests and the server typecheck side by side. Expected: PASS.
- [ ] **Step 5:** Commit: `Move the server to slots, quick slots and backpacks`.

---

### Task 3: Infection, protection and energy drinks

**Files:**

- Modify: `server/src/survival/SurvivalSystem.ts`, `zombies/ZombieBrain.ts`, `players/PlayerSystem.ts`, `players/PlayerSession.ts`
- Test: `server/test/survival.test.ts` (create)

**Interfaces:**

- Produces: `SurvivalSystem.bite(session: PlayerSession, kind: ZombieKind): void`, called by `ZombieBrain` in place of `damage`. `PlayerSession.bandagedUntil` and `boostedUntil: number`, simulation times in milliseconds. `state.infected`, `bandaged` and `boosted` follow from them.

- [ ] **Step 1: Write the failing tests.**

```ts
it('infects by chance, less often through clothing', () => {
  // random 0.11, walker: infected. With a hoodie (0.12 * 0.8 = 0.096): not infected.
});
it('softens hits with a vest and clothing', …)       // brute 34, militaryVest and ridingJacket: health 100 - 34 * 0.55 * 0.9
it('drains 10 health a minute, 5 while bandaged', …) // run 60 s each, toBeCloseTo(90, 0) and toBeCloseTo(95, 0); no PlayerHurt event
it('bandages for two minutes, starting again with each one', …)
it('ends only with a cure, or by dying', …)          // revive and restore keep it; players.spawn clears it
it('can bring a player down, but waits while they are down or away', …)
it('keeps a cure or bandage that would do nothing', …)
it('speeds up walking for 45 seconds after an energy drink', …)
it('survives leaving and rejoining, with the time left on a bandage', …)
```

- [ ] **Step 2:** Run. Expected: FAIL, `bite` is not a function.
- [ ] **Step 3:** Implement. Split the part of `damage` that lowers health and brings a player down into a private `loseHealth(session, amount)`, so infection does not flash the screen on every tick.
- [ ] **Step 4:** Run the server tests and typecheck side by side. Expected: PASS.
- [ ] **Step 5:** Commit: `Make bites infectious and armour useful`.

---

### Task 4: More to find

**Files:**

- Modify: `server/src/inventory/InventorySystem.ts` (move `planSupplies` into a new `server/src/inventory/supplies.ts`), `shared/src/constants/world.ts`
- Test: `server/test/inventory.test.ts`; `shared/test/world.test.ts` already checks positions

**Interfaces:**

- Produces: `planSupplies(night: NightDefinition, players: number, owned: ReadonlySet<ItemKind>, random: () => number): Supply[]` with `Supply = { kind: ItemKind; quantity: number }`, most important first.

New item positions, already checked against the town (`[x, z]`): market `[23.5, 19.5] [39.5, 19] [41, 10]`; clinic `[-34, -28.5] [-26, -39.5] [-32, -39.5]`; garage `[37, -7] [25.5, -15.5]`; school `[24, -22.5] [40, -22.5] [24, -37.5] [48, -26]`; home `[27, 28] [-46, 8.5] [-44, -28.5] [50, -20]`; farm `[41.8, 28] [-39, -48.5] [-13, -42]`; church `[-10.5, 30] [-10.5, 45]`; plaza `[5, 10] [-12, 4] [-21, 7]`.

Order: fuel, scrap, cures (1 + players / 3 rounded down), water, food (each pile a random can), first aid kits (players / 2 rounded up), bandages (1 + players / 2 rounded up), .45 rounds, wood, batteries, shotgun and shells from night 2, then two piles of ammunition for each other gun in `owned`, then finds. Amounts of the existing kinds stay as they are. A gun among the finds is followed by one pile of its ammunition. `owned` is every gun in a bag or the stash.

- [ ] **Step 1: Write the failing tests.**

```ts
it('has 70 places to look', …)
it.each([1, 8])('always places the objectives and a cure for %i players', …) // every night; fits in ITEM_SPAWNS.length
it('adds six finds, and one more for every two players', …)
it('keeps rare gear for later nights', …)            // 500 plans of night 1: no kind with fromNight above 1
it('brings ammunition for guns the team owns', …)    // owned sniper: two piles of sniperAmmo on every night
```

- [ ] **Step 2:** Run. Expected: FAIL. **Step 3:** Implement. **Step 4:** Run the shared and server tests and the server typecheck side by side. Expected: PASS, including "a full room".
- [ ] **Step 5:** Commit: `Scatter new gear around town`.

---

### Task 5: Draw the new items, weapons and what teammates wear

**Files:**

- Create: `client/src/combat/weaponShapes.ts`, `client/src/environment/itemShapes.ts`, `client/src/environment/ItemIcons.ts`
- Modify: `client/src/combat/WeaponView.ts`, `client/src/environment/ItemRenderer.ts`, `client/src/player/RemotePlayers.ts`, `client/src/scenes/TownScene.ts`, `client/src/audio/SoundBoard.ts`

**Interfaces:**

- Produces: `drawWeapon(id: WeaponId, sketch: MeshSketch): void` without hands, used in hand, on the ground and for teammates; `ITEM_SHAPES: Record<ItemKind, (sketch: MeshSketch) => void>`; `TownScene.icons: ItemIcons` with `draw(target: HTMLCanvasElement, kind: ItemKind | ''): void`; `weaponSound(id: WeaponId): SoundName`.

- [ ] **Step 1:** Move the three existing weapon shapes, split hands from weapon, and add the other seven. The three cans differ in colour and proportions; ammunition boxes and vests differ in colour. Fists are two hands.
- [ ] **Step 2:** `RemotePlayers` creates an instance only for what a teammate holds and wears, and replaces it when that changes.
- [ ] **Step 3:** `ItemIcons` renders every item once into one 512 px render target laid out as a 7 x 7 grid, reads the pixels once into a canvas, and `draw` copies a cell. Until it is ready, `draw` leaves the target empty and slots show their name. No image URLs, so the Content Security Policy stays as it is.
- [ ] **Step 4:** Sounds: blades and fists use `bolo`, the pistol, shotgun and a new `rifle` cover the guns, with `rifle` heard from 110 m. The machine gun plays `rifle` at every shot.
- [ ] **Step 5:** `npm run lint`. The client typecheck may only report files that Task 6 changes: `GameSession.ts`, `DesktopControls.ts`, `Controls.ts`, `inventory/weapons.ts`, `Hud.ts`, `InventoryPanel.ts`.
- [ ] **Step 6:** Commit: `Draw the new weapons, items and armour`.

---

### Task 6: Quick bar, inventory screen and controls

**Files:**

- Create: `client/src/ui/SlotView.ts`, `client/src/ui/QuickBar.ts`, `client/src/ui/inventory.css` (imported in `main.ts` after `styles.css`), `client/test/inventory.test.ts`
- Modify: `client/src/inventory/weapons.ts`, `client/src/ui/InventoryPanel.ts` (rewrite), `ui/Hud.ts`, `ui/PauseMenu.ts`, `ui/styles.css` (remove `.inventory-rows` rules, make room for the bar), `controls/Controls.ts`, `controls/DesktopControls.ts`, `game/GameSession.ts`, `survival/prompts.ts`, `player/LocalPlayer.ts` (`boosted`)

**Interfaces:**

- Consumes: slot questions from Task 1, messages from Task 1, `TownScene.icons` from Task 5.
- Produces:

```ts
// ControlAction: selectWeapon and useItem are replaced by
{ type: 'useSlot'; slot: number } | { type: 'heal' } | { type: 'loadBatteries' }
// inventory/weapons.ts
nextWeaponSlot(player: Outfit): number | null             // next quick slot with a weapon, after the active one
ammoOf(player: Outfit): { magazine: number; reserve: number } | null
healingSlot(player: Bag & { health: number }): number | null
slotActionLabel(kind: ItemKind): 'Hold' | 'Eat' | 'Drink' | 'Use' | 'Wear' | null
// SlotView
createSlotView(options: { label: string; icons: ItemIcons; onTap: () => void }): { root: HTMLButtonElement; set(slot: Readonly<Slot>, look: { active?: boolean; selected?: boolean }): void }
```

- [ ] **Step 1: Write the failing tests** in `client/test/inventory.test.ts`.

```ts
it('goes through the weapons in quick slots and skips everything else', …) // bolo 0, water 1, pistol 4: 0 to 4, 4 to 0; null with one weapon in hand
it('counts rounds in the gun and in the bag', …)                           // { magazine: 12, reserve: 24 }; null for a blade
it('heals with what wastes least', …)  // health 90: bandage, or pills without one; health 30: firstAidKit; health 100: null
it('names what a slot does', …)        // sardines Eat, water Drink, cure Use, policeVest Wear, sword Hold, wood null
```

`healingSlot` picks the item that restores the most without passing full health, or the smallest one if all pass it.

- [ ] **Step 2:** Run the client tests. Expected: FAIL.
- [ ] **Step 3:** Implement the helpers. Keys: `Digit1` to `Digit6` use quick slots 0 to 5; H heals; B loads batteries; Q and Swap send `useSlot` with `nextWeaponSlot`.
- [ ] **Step 4:** Build the quick bar and the inventory screen from the sketch in the spec. The quick bar is its own element above the touch layer, centred at the bottom, with slot size `max(44px, …)` in `--tb` units on touchscreens. Every slot shows icon, quantity and, for guns, loaded rounds; its accessible name is number, item and quantity.
- [ ] **Step 5:** HUD: the supplies line keeps only wood, scrap and fuel. Show "Infected" or "Infected, bandaged" above the meters, with the toast "You have been infected. Find a cure injection." when it starts. Tapping a smaller backpack that does not fit shows "Your things do not fit in that backpack." The prompt for `noRoom` becomes "Your bag is full." Update the key list in the pause menu.
- [ ] **Step 6:** Run `npm run typecheck`, `npm run lint` and the client tests side by side. Expected: PASS, everywhere.
- [ ] **Step 7:** Commit: `Add the quick bar and slot inventory screen`.

---

### Task 7: Check the real game and update the documentation

**Files:**

- Modify: `docs/GDD.md`, `docs/API.md`, `docs/ARCHITECTURE.md`, `CLAUDE.md` (only what is no longer true)

- [ ] **Step 1:** `npm run typecheck`, `npm run lint` and `npm run format:check` side by side, then `npm test`. Expected: PASS.
- [ ] **Step 2:** `npm run test:emulator`, with `npm run emulators` stopped. Expected: PASS.
- [ ] **Step 3:** With the emulators and `npm run dev` running, play a private match in a browser at 1600 x 900 and as a phone at 800 x 360. Check with screenshots: quick slots 1 to 6, every weapon in hand, moving and stacking, a bigger backpack, store and take, infection text, icons, and that tapping a quick slot neither turns the view nor attacks. Measured slot size on the phone: at least 44 px. No console errors.
- [ ] **Step 4:** With "Show frame rate" on, compare draw calls and frame rate at the plaza with the commit before Task 1. More than 10% worse gets fixed before finishing.
- [ ] **Step 5:** Update the documents: items, weapons, infection and controls in the GDD, messages and state in API, the slot model in ARCHITECTURE.
- [ ] **Step 6:** Commit: `Document slots, gear and infection`.

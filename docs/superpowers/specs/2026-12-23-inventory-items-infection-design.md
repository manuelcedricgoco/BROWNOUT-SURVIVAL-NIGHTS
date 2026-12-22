# Survival expansion, stage 1: inventory, items and infection

Approved in conversation on 23 December 2026. Points marked **(call)** were not discussed and were
settled while writing this down.

## Why

Searching the town by day should matter as much as defending the safehouse at night. Today there is
little worth searching for: one gun to find, one kind of food, one medicine. This stage adds the gear
and the inventory to carry it. Every later stage depends on it.

## The whole expansion

| Stage                              | Adds                                                                                                                  |
| ---------------------------------- | --------------------------------------------------------------------------------------------------------------------- |
| **1. Inventory, items, infection** | This document                                                                                                         |
| 2. Enemies                         | Gray skin and red eyes for all; infected dogs and carabaos; root and mushroom creatures; a huge mutation, late nights |
| 3. Bigger town                     | Twice as wide, 4 minute days; enterable hospital, bunker, school, stores and military base; refilling water           |
| 4. Vehicles                        | Police car, tricycle, motorcycle, sports car; each needs its key; engines attract the dead                            |
| 5. Crafting                        | A crafting table in the safehouse                                                                                     |

Each stage is playable before the next starts, and gets its own design and plan. The seven nights, the
generator and the barricades stay. Gear lasts for one match and is never saved to Firestore.

## Goals

- Slots replace the weight limit: 6 quick slots on screen, plus a backpack of 12, 24 or 36.
- All weapons, ammunition, clothing, vests, food, drinks and medicine from the request.
- Bites can infect. A bandage slows it, a cure injection ends it.
- Works equally with keyboard and mouse and on a phone.

**Not in this stage:** new places, longer days, refilling bottles, new enemies or their look, crafting,
a zooming scope, durability, trading menus.

**It would be a failure if** a phone player could not reach an item in a fight, items could be lost or
duplicated, or a full room no longer fitted the free server.

## Approaches

1. **Real slots, held by the server (chosen).** Each slot has a kind, a quantity and, for guns, the
   rounds inside. What a player sees is what the server has. Two guns of one kind work, and keys,
   bottles and crafting fit later without another rewrite. It touches everything that uses items.
2. **Keep today's totals and draw them as slots.** Much less work, but slots could not be arranged, the
   quick bar would only be a list of shortcuts, and stages 3 to 5 would need the real thing anyway.

An array of 42 slots was tested with the installed Colyseus version: 426 bytes when joining and 23 per
change, so traffic stays about the same.

## Slots

- Quick slots 1 to 6 come on top of the backpack: 18 slots with the Small Backpack, 30 with the Hiking
  Backpack, 42 with the Military Backpack.
- Everyone always wears a backpack. A bigger one replaces it; a smaller one is refused while the slots it
  lacks are in use. **(call)**
- The same items stack. Guns never do, and keep their loaded rounds when dropped.
- Fuel cans do not stack, and a player carries at most 3, so fetching fuel stays teamwork. **(call)**
- Picking up fills stacks first. Weapons, food, drinks and medicine then prefer quick slots; the rest
  prefers the backpack. **(call)**
- Something to wear goes on at once when that place is empty. A bigger backpack always does, and the old
  one is left on the ground. **(call)**
- A vest or clothing can be taken off into a free slot, to hand it to a teammate. **(call)**

### Using a slot

| In the slot                      | Key 1 to 6, or a tap                                             |
| -------------------------------- | ---------------------------------------------------------------- |
| Weapon                           | Holds it. From the backpack it first swaps with the slot in hand |
| Food, drink, medicine, batteries | Uses one, unless it would do nothing                             |
| Clothing, vest, backpack         | Puts it on; what was worn takes its slot                         |
| Ammunition, wood, scrap, fuel    | Nothing; they are used by reloading and working                  |

Only a weapon in a quick slot can be in hand. Without one, players fight with their fists. **(call)**
Q and the Swap button go to the next weapon. H uses the best healing item and B loads batteries.

### Inventory screen

Opened with Tab or the Bag button. Tap a slot to select it, then tap another to move, stack or swap, or use
the buttons below: Use, Drop, and Store when at the stash.

```
 Bag                      Small Backpack 12   [Close]
 Wearing  [Backpack] [Vest] [Clothing]
 Quick    [1][2][3][4][5][6]
 Backpack [ ][ ][ ][ ][ ][ ]
          [ ][ ][ ][ ][ ][ ]
 [Use] [Store] [Drop]        Canned sardines x2
 Stash    Wood 4 [Take]  Water 2 [Take]
```

The stash stays unlimited and shared. Storing moves the whole slot, taking moves one bundle, and storing a
gun puts its rounds in the stash as ammunition. **(call)**

## Items

**Weapons**

| Weapon               | Damage | Range | Between attacks | Magazine | Reload | Heard from | Ammunition      |
| -------------------- | ------ | ----- | --------------- | -------- | ------ | ---------- | --------------- |
| Fists                | 15     | 1.7 m | 0.5 s           |          |        | 5 m        |                 |
| Knife                | 30     | 1.9 m | 0.35 s          |          |        | 4 m        |                 |
| Bolo                 | 45     | 2.4 m | 0.6 s           |          |        | 7 m        |                 |
| Machete              | 55     | 2.4 m | 0.6 s           |          |        | 7 m        |                 |
| Sword                | 70     | 2.8 m | 0.75 s          |          |        | 7 m        |                 |
| Service pistol       | 34     | 60 m  | 0.25 s          | 12       | 1.5 s  | 38 m       | .45 ACP rounds  |
| Farm shotgun         | 8 x 20 | 22 m  | 0.9 s           | 5        | 2.6 s  | 52 m       | 12-gauge shells |
| Semi-automatic rifle | 48     | 80 m  | 0.3 s           | 20       | 2.2 s  | 48 m       | 5.56 mm rounds  |
| Machine gun          | 30     | 70 m  | 0.1 s           | 60       | 4.5 s  | 56 m       | 7.62 mm rounds  |
| Sniper rifle         | 170    | 120 m | 1.5 s           | 5        | 3 s    | 60 m       | .308 rounds     |

**Food, drink and medicine**

| Item                                         | Effect                                      | Stack |
| -------------------------------------------- | ------------------------------------------- | ----- |
| Canned sardines, corned beef, fruit cocktail | 40, 50 hunger; 25 hunger and 15 thirst      | 5     |
| MRE ration                                   | 90 hunger                                   | 3     |
| Water bottle                                 | 50 thirst                                   | 5     |
| Energy drink                                 | Walks and sprints 25% faster for 45 seconds | 5     |
| Cure injection                               | Ends an infection                           | 3     |
| Bandage                                      | 15 health; slows an infection for 2 minutes | 5     |
| First aid kit                                | 60 health                                   | 3     |
| Pills                                        | 25 health                                   | 5     |

**Worn**

| Item                                | Hits hurt less by | Bites infect less often by |
| ----------------------------------- | ----------------- | -------------------------- |
| Hoodie, denim jacket, riding jacket | 0%, 5%, 10%       | 20%, 35%, 50%              |
| Light, police and military vest     | 15%, 30%, 45%     |                            |

A vest and clothing multiply: a military vest with a riding jacket lets through 0.55 x 0.9 of a hit.
Teammates can see vests, clothing and backpacks.

**Start of a match:** bolo, loaded pistol, first aid kit, bandage, sardines and water in the quick slots; 24
.45 rounds and one set of batteries in the Small Backpack.

## Infection

- Every hit that lands is a bite. It infects with a chance of 12% for walkers, 10% for runners, 5% for
  brutes and 20% for crawlers, reduced by clothing.
- An infected player loses 10 health a minute, or 5 while bandaged. It can bring them down. **(call)**
- Being revived, or sunrise, does not end it. Dying and returning at dawn does. **(call)**
- It pauses while the player is down or disconnected, and leaving and rejoining does not cure it.
- The screen says "Infected" or "Infected, bandaged", with a message at the moment it happens.

## Finding things

Each day still places the fuel, scrap, food, water and wood the team needs, plus at least one cure injection.
On top come 6 random finds, plus one for every two players, with rarer gear on later nights. A gun is found
with ammunition, and guns the team already owns get ammunition every day. The town gets 24 more places
where things can lie, 70 in all.

## Constraints

- The server decides everything. Clients send which slot they mean, never what is in it.
- `stepMovement` stays deterministic; the energy drink is a flag in the state it already receives.
- No downloads: every item is drawn in code. Slot icons are pictures of the same shapes.
- `PROTOCOL_VERSION` goes to 4.
- The test that eight players and a full horde fit in the time for one tick must keep passing.

## Left to the builder

The look of each item, sounds within the existing sound generator, exact wording of messages, and how the
panel folds on narrow screens, as long as quick slots stay at least 44 px on a phone.

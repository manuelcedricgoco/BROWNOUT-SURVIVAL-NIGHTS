# Survival expansion, stage 2: enemies

The approach and the list of creatures were chosen in conversation on 23 December 2026. Points marked
**(call)** were not discussed and were settled while writing this down. The whole expansion is described in
[stage 1](2026-12-23-inventory-items-infection-design.md).

## Why

All zombies behave alike and differ only in numbers, so one way of fighting works against every night. Each
new creature should make players do something different, and the infected should look sick and
frightening: gray, dried-out skin and red eyes.

## Goals

- Gray skin and red eyes for every kind, old and new.
- Five new kinds, each with one habit that players can learn, see coming and counter.
- Works on a phone and on the free server as well as before.

**Not in this stage:** new places, longer days, crafting, new achievements, new saved data, difficulty settings.

**It would be a failure if** players were hit without a warning they could react to, the Mutation could not be
beaten alone, or a full horde made phones or the server slower.

## Approaches

1. **New looks and numbers only.** Fastest, but the new creatures would feel like the old ones in costume.
2. **One shared state machine with optional habits (chosen).** A kind may slow, burst into spores or charge.
   Its numbers in `ZOMBIES` say which. The Mutation combines habits that already exist.
3. **A brain per creature.** Most freedom, but the most work and the most room for bugs.

## The creatures

| Kind (id)                 | Health | Speed | Damage | Infects | Boards | Reach | Wind-up | Pause | Sight | Hearing | Stares |
| ------------------------- | ------ | ----- | ------ | ------- | ------ | ----- | ------- | ----- | ----- | ------- | ------ |
| Infected dog (`dog`)      | 35     | 4.9   | 8      | 22%     | 3      | 1.2 m | 0.25 s  | 0.9 s | 22 m  | 1.6     | 0.3 s  |
| Spore walker (`mushroom`) | 70     | 1.6   | 10     | 15%     | 8      | 1.3 m | 0.45 s  | 1.4 s | 14 m  | 1       | 0.8 s  |
| Root walker (`root`)      | 160    | 1.3   | 10     | 8%      | 14     | 2.4 m | 0.6 s   | 1.8 s | 14 m  | 1.2     | 0.9 s  |
| Carabao (`carabao`)       | 300    | 1.8   | 22     | 5%      | 30     | 1.8 m | 0.6 s   | 2 s   | 18 m  | 1       | 0.8 s  |
| Mutation (`mutation`)     | 800    | 1.7   | 30     | 15%     | 45     | 2.2 m | 0.8 s   | 2.4 s | 22 m  | 1.2     | 1.2 s  |

| Kind         | Radius | Radius for hits | Height |
| ------------ | ------ | --------------- | ------ |
| Infected dog | 0.35   | 0.5             | 0.75   |
| Spore walker | 0.45   | 0.45            | 1.7    |
| Root walker  | 0.5    | 0.5             | 2      |
| Carabao      | 0.7    | 1               | 1.5    |
| Mutation     | 0.7    | 0.9             | 2.6    |

- No radius is above that of the brute (0.7), so everything still fits through the safehouse openings. Long
  bodies get a wider radius for being hit only. **(call)**
- A dog is faster than a runner, yet a sprinting player (5.8 m/s) still outruns it on night seven (5.6 m/s).
- The top of any body counts as the head, as it already does for crawlers. **(call)**
- The four old kinds keep their numbers.

### Slowing: root walker 2.5 s, Mutation 2 s

A hit that lands slows the player to 55% of their speed, walking or sprinting. Another hit starts the time
again and does not add to it. The time does not pass while down or disconnected, and is gone after respawning or
rejoining. **(call)** An energy drink still helps while slowed. The HUD says "Slowed".

### Spores: spore walker

When killed, it bursts. Every living player within 3.5 m whom no wall protects has a 40% chance of being infected.
Clothing lowers the chance as it does for bites. Spores do no damage and are over at once, so nothing lingers.
Zombies that vanish at dawn do not burst. Shooting from a distance is the answer. **(call)**

### Charging: carabao and Mutation

| Kind     | Starts from | Lowers its head | Speed | Longest | Damage | Boards | Then stands | Again after |
| -------- | ----------- | --------------- | ----- | ------- | ------ | ------ | ----------- | ----------- |
| Carabao  | 5 to 16 m   | 1 s             | 8 m/s | 2.5 s   | 40     | 60     | 1.2 s       | 7 s         |
| Mutation | 6 to 16 m   | 1.2 s           | 7 m/s | 2.5 s   | 45     | 90     | 1.5 s       | 10 s        |

- It charges only at a player it sees. It turns with them while lowering its head, then runs in a straight line and
  no longer turns, so stepping aside works.
- The charge ends at the first player, board or wall it hits, or when the time is up. It hits one player at most.
- A carabao's charge breaks exactly one plank. The light of the generator slows a charge too. **(call)**
- A charge does not infect; vests and clothing soften it. **(call)**
- Being shot, or hearing something, does not interrupt it.
- Two new states, `aim` and `charge`, tell clients what to show. Standing afterwards is a third, `recover`.

## The nights

Zombie totals and the number alive at once do not change. The shares do:

| Night | Walker | Runner | Dog  | Brute | Crawler | Spore | Root | Carabao | New threat              |
| ----- | ------ | ------ | ---- | ----- | ------- | ----- | ---- | ------- | ----------------------- |
| 1     | 1      |        |      |       |         |       |      |         | Walkers                 |
| 2     | 0.76   | 0.12   | 0.12 |       |         |       |      |         | Runners, infected dogs  |
| 3     | 0.58   | 0.14   | 0.08 |       | 0.1     | 0.1   |      |         | Crawlers, spore walkers |
| 4     | 0.48   | 0.14   | 0.08 | 0.06  | 0.08    | 0.08  | 0.08 |         | Brutes, root walkers    |
| 5     | 0.38   | 0.16   | 0.1  | 0.06  | 0.08    | 0.08  | 0.08 | 0.06    | Carabaos                |
| 6     | 0.3    | 0.2    | 0.12 | 0.08  | 0.08    | 0.08  | 0.08 | 0.06    | The Mutation            |
| 7     | 0.27   | 0.22   | 0.12 | 0.09  | 0.08    | 0.08  | 0.08 | 0.06    | The Mutation            |

- One Mutation comes on nights 6 and 7, when 40% of the night has passed. It is extra to the total. It comes even
  when the town is full, and then counts as one of those alive. **(call)**
- Its health also grows with the number of players, by the same factor as the size of the horde: 1080 for one
  player on night 6, about 4100 for eight. Nobody has to kill it; it is gone at sunrise. **(call)**
- By day, from day 2, one in four strays (rounded down) is a dog. The number of strays does not change.

## Look and sound

- Skin in shades of gray, sunken and with darker patches; eyes glow red. Clothes keep the kinds apart.
- Dog: thin, ribs showing, hanging jaw. Carabao: broad, curved horns, patches of bone.
- Spore walker: caps on head and shoulders, pale stalks. Root walker: arms and legs of twisted roots.
- Mutation: hunched human body, carabao horns, one arm of roots, mushrooms on its back.
- Everything is built from `MeshSketch` like today: no files, and at most three meshes per kind, instanced.
- Dogs bark on seeing someone and snarl; carabaos and the Mutation bellow while lowering their head, which is the
  audible warning; spores give a soft puff and a cloud of pale bits. All sounds are synthesised.

## From stage 1

Item icons are painted ahead of time, one per few frames after the room opens, so the first appearance of an item
no longer costs a hitch in the middle of a fight.

## Limits

- `PROTOCOL_VERSION` becomes 5: a new player field (`slowed`), new kinds and new states.
- Nothing changes in Firestore, its rules or the messages.
- The server test with eight players and the largest horde uses all kinds and stays under its limit of 15 ms a tick.
- With the same number of zombies in view, frames take at most 10% longer than on `main`.

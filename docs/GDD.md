# Game design

**Title:** BROWNOUT: SURVIVAL NIGHTS
**Tagline:** When the lights go out, the dead come alive.
**Genre:** cooperative first-person zombie survival horror
**Players:** 1 to 8 per room, PvE only
**Platforms:** PC and Android browsers

## Premise

A fictional Philippine island of farming towns, fishing ports, pine highlands and one burnt-out city. Brownouts are ordinary
here. Then, one night, the power fails and the dead walk in from the fields. The team chooses a town and has to last seven
nights in its barangay hall.

## Pillars

1. **Light is safety.** The grid fails every nightfall. A working generator lights the plaza and
   slows the dead inside it. Flashlights run on batteries, and give their owner away.
2. **Bayanihan.** Players survive by helping each other. They share one stash, anyone downed can be
   revived, and the match is lost only when nobody is standing.
3. **Going out is a choice.** What the next night takes lies in the start town, near the safehouse. Better gear waits
   further out, and the best in the red zone.

## A day and a night

| Phase | Length       | What happens                                                                                           |
| ----- | ------------ | ------------------------------------------------------------------------------------------------------ |
| Day   | 240 s        | Fresh supplies appear. Search the town, repair the generator, board up the safehouse.                  |
| Dusk  | 25 s         | It gets dark. Time to go back.                                                                         |
| Night | 150 to 240 s | The grid fails and the dead arrive, faster and faster until sunrise.                                   |
| Dawn  | 20 s         | The remaining zombies are gone, dead and downed players return, and everyone recovers up to 50 health. |

Surviving night seven wins. The match ends in defeat when no player is on their feet. All seven nights take
about 56 minutes. At 75 seconds before dusk the church bell tells everyone to head back.

A few zombies wander each town by day: two, plus one per night, plus one for every two players. They are
walkers, and from day 2 one in four is a dog. More wait inside the special places; see below.

At night zombies appear at least 35 m from every living player and at most 90 m from one. Those left further
than 90 m from everyone at nightfall are removed, so they do not take up room in the horde.

Whoever stays in one place is attacked from all sides. Whoever walks around at night is cut off: the horde gathers
35 to 60 m ahead on their way and comes in packs. Zombies they left more than 38 m behind join the next pack, as hurt as
they were. The night's total stays the same, the Mutation is never taken back, and drivers are not cut off.

## The island

880 x 1240 m of sea and land, about 370,000 m² of it to walk on. The coast follows squares of 8 m. Mountains are blocks of rock that
nobody can climb, and the sea stops everyone, at any height. **The Bulwark**, a wall 5 m high with three gaps, separates the north from the red zone.

The host picks the town in the lobby, and the whole team starts there. It cannot change once the match has begun.

| Town           | Where          | Character                                             | Start  |
| -------------- | -------------- | ----------------------------------------------------- | ------ |
| San Dalisay    | Central plains | Farming town with six special places; chosen at first | Easy   |
| Puerto Habagat | Northwest      | Port full of warehouses                               | Easy   |
| Baryo Ulap     | Highlands      | Pines and narrow ways between the rocks               | Medium |
| Santa Hiraya   | Northeast      | Barns, silos and open fields, seen from afar          | Medium |
| Tanglaw        | South coast    | Fishing town, 155 m from the red zone                 | Hard   |
| Abuhan         | Southeast      | Gray with ash, under the volcano, far from all        | Hard   |
| Kalawang City  | South          | The red zone: the tallest buildings, no start town    |        |

- **Every start town has the same heart:** the safehouse with three openings, stash and table, and the plaza with the generator. Only that of
  the chosen town works.
- **What a night needs lies in the start town.** Another town holds a day's worth of 12 ordinary finds and materials, and one can of fuel.
- **Land wakes up** once a day, when the first living player comes within 130 m: only then do its finds and residents appear, never within anyone's
  sight. Zombies further than 150 m from everyone stand still.
- **On foot** the next town is 155 to 430 m away, at about 4.5 m/s. The red zone is a trip on foot from San Dalisay, Tanglaw and Abuhan, and
  needs a vehicle from the others.
- **The map** (G, or the map button) shows towns, places, teammates and unlocked vehicles, but never zombies or finds. The match goes on behind it.
- **Finding the way** is done with the map alone: it names where the player is and which way they look, with a dashed line straight ahead and a dotted
  one along the last kilometre they came. Nothing on the screen outside the map names a town or a direction, but signs stand at crossroads.

### Special places

San Dalisay is 240 x 240 m, with the plaza in the middle and roads to its six places.

| Place                         | Where     | Finds each day                                      | Residents |
| ----------------------------- | --------- | --------------------------------------------------- | --------- |
| San Dalisay Hospital          | Northwest | 3 medicines, 1 food or drink                        | 2         |
| San Dalisay Elementary School | In town   | 1 backpack, 2 of clothing or batteries              | 2         |
| Public Market                 | In town   | 2 of any food, drink or clothing                    | 1         |
| Highway Stores, three shops   | East      | 4 of anything but guns                              | 2         |
| Camp Dalisay, an army base    | Northeast | 2 guns or vests, 2 piles of ammunition              | 3         |
| The Bunker                    | Southwest | 4 of anything, 2 MRE rations, 1 cure, 1 gun or vest | 4         |

The rest of the island:

| Place              | Near           | Finds each day                                   | Residents |
| ------------------ | -------------- | ------------------------------------------------ | --------- |
| Smugglers' pier    | Puerto Habagat | 2 of clothing, drink or blades; 1 ammunition     | 1         |
| Lighthouse         | Santa Hiraya   | 1 rare gear, 1 food                              | 1         |
| Rice mill          | Santa Hiraya   | 3 food, 2 cloth                                  | 1         |
| Radio station      | Baryo Ulap     | 3 batteries or tape, 1 medicine                  | 2         |
| Dam                | Baryo Ulap     | 3 scrap or nails; water                          | 2         |
| Airfield           | San Dalisay    | 1 fuel, 2 scrap, 1 backpack                      | 2         |
| Angkla Bay         | San Dalisay    | 2 guns or vests, 2 ammunition                    | 4         |
| Bulwark gate       | San Dalisay    | 2 ammunition, 2 MRE rations                      | 3         |
| Refinery           | Tanglaw        | 3 fuel, 1 scrap                                  | 4         |
| Fish port          | Tanglaw        | 3 food or drink                                  | 2         |
| Jungle camp        | Abuhan         | 2 blades or medicine, 2 wood                     | 2         |
| Mount Lagablab     | Abuhan         | 2 gunpowder, 1 rare gear                         | 3         |
| Ferry landing      | Abuhan         | 2 of anything but guns, 1 gun or vest            | 3         |
| Kalawang, 4 blocks | The red zone   | Each: 2 guns or vests, 2 medicine, 1 of anything | 4 each    |

- Every place holds one find more for each three players. Guns and gear still wait for their first night.
- **Residents** are zombies waiting inside by day: one more from night 3, two more from night 6, and one more
  for each three players. They are of the kinds of the coming night, without those that charge. They
  do not appear within 10 m of a living player.
- **The bunker** lies 3 m underground, down a single ramp. It is always dark, so a flashlight gives its owner
  away there by day too, and red lamps mark the way out. Walls and earth stop everything between the levels. It
  is no shelter: at night the dead come down the ramp.
- **Water:** drinking leaves an empty bottle. Holding the interact button for 1.5 seconds at a faucet, a hand pump, the fountain on the plaza or
  the shore of the lake fills all of them, heard from 8 m. 126 houses, clinics and offices have a faucet, every start town at least two pumps with one within 40 m of the safehouse, and each farm one.
- **The military canteen** from the bases and weapon cases holds 3 drinks that quench all thirst; a bottle quenches half. It takes one slot and is filled the same way. In the stash or a trunk
  one that is not full counts as empty.

## Doors, locks and containers

Every building has doors that open and windows with glass. A tap on the door itself opens or closes it, and so does the interact button; holding the button nails up a plank.
Items, containers, vehicles, heaps, the generator, the table and teammates who are down can be tapped in the same way: whatever takes time goes on by itself until it is done or the player does something else.
With a mouse a click does the same for what is in the middle of the screen, unless one of the dead is close, because then it is a blow.

| Material | Health | Where                                                            |
| -------- | ------ | ---------------------------------------------------------------- |
| Glass    | 30     | Windows. Climbing through takes the dead a second                |
| Bamboo   | 120    | Bahay kubo                                                       |
| Wood     | 240    | Houses, shops, clinics, barns, chapels. The safehouse's hold 120 |
| Steel    | 720    | Workshops, warehouses, offices and everything with a code        |

- **At the start of a match** a quarter of the doors stand open and a tenth are broken.
- **Boards** go on every door, window and gap of the island: three planks of 60 health each, then a steel plate of 120. Players pass through boards, the dead do not. A closed
  door stops people, sight and bullets as well.
- **The dead** break what is in their way only when they hunt somebody, and prefer an open way or glass to steel. Bullets and blows break doors too.
- **Keys:** a quarter of the ordinary buildings are locked, and so are the weapon cases in shops and the bunker. The key lies in a container that can be opened, or in the pocket of a zombie nearby. One player
  finding it is enough for the whole team.
- **Crowbar:** opens any of those in 4 seconds, heard from 25 m. It hits for 40 at 2.2 m.
- **Codes:** eight strongrooms, such as the hospital pharmacy and the armory, only open with a four-digit code, new in every match, from a note in the same place or somewhere near. Three wrong ones set
  off an alarm that is heard from 60 m, and the keypad is dead for 20 seconds.
- **The map** marks what the team can open and lists it beside the picture, with the code, the distance and the direction. Keypads remind everyone of a code that was found.
- **Containers:** cabinets, drawers, freezers, medicine cabinets, weapon cases and crates. Opening takes a second and is heard from 5 m. Four in five hold 4 to 10 things that fit the place, at most 8 different ones.
  Each is filled once per match; what the night needs goes into some near the safehouse again every morning, which are then closed again. Things can be put back in.
- **Scrap, wood, fuel and crowbars** are too large and lie in the open. Most scrap and wood comes from [heaps, wrecks and trees](#trees-and-scrap).
- **A new door:** a wooden one (240 health) or a metal one (480) from the table hangs in any doorway whose door is gone, in 1.5 seconds. It has no lock.

## Climbing, ladders and roofs

- **Holding the jump button** against something up to 2.7 m high climbs it at 1.6 m/s, for 10 stamina a metre: fences, crates, counters, beds, wrecks, tents. Not the walls of buildings, cabinets, rocks, trees,
  the Bulwark or cliffs. A tap is still a jump. Hands are busy meanwhile. The first three times a hint says so, and on phones the jump button lights up. **The dead cannot climb** and have to go around.
- **Yards:** 102 homes have a fence 1.5 m high around the back, of bamboo or of boards and sheets, with a gate of 2.4 m. Everyone sees and shoots through, and whoever stands right behind it is bitten.
- **A ladder** is made at the table, stands in a workshop of the start town, or turns up in workshops, barns and warehouses. Nobody carries two. Holding the interact button for 1.5 seconds at a wall puts it
  up; a tap takes it back, from below or from the roof. Walking against it goes up at 2.2 m/s, away from it down, and jump lets go. It reaches the 201 roofs up to 4.5 m high: homes, shops, clinics, workshops, the hospital, the stores,
  the barracks, the armory and every safehouse. At most 16 stand on the island. The dead break it: 120 health.
- **On a roof** nobody is bitten, and everyone sees further and is seen over walls. But the dead who hunt somebody up there strike at it from below. A thatched roof holds 250, any other 500: about 30 seconds
  under a horde of night 4, 15 with seven already at the wall. It creaks and drops dust, from half its health on a sign says "The roof is giving way", and then it comes down with everyone on it, for the rest of the match.
- **Falling** more than 2.7 m costs 15 health a metre: 13 from the edge of a bahay kubo, 27 from a large house, and it can bring someone down. Then they limp for 3 seconds. A landing is heard from 5 m, a hard one from 12 m.
- What is dropped on a roof lands beside the house, and picking up, reviving and searching need the same height.

## Trees and scrap

- **Any tree falls** under a blade: 9 strokes with a knife, 6 with a bolo, 5 with a machete, 4 with a sword, 3 with the axe. Fists, bats and the crowbar do nothing. It tips over away from whoever struck
  last, hurts nobody, and leaves 5 wood and a stump, for the rest of the match. At least 46 stand within 60 m of every safehouse, and there are woods between the towns. Each stroke is heard from 15 m, the fall from 30 m.
- **Heaps of metal** give 7 to 10 scrap once a day: three in every start town, one or two at other places. **Wrecks** in the streets give as much once a match.
  Both take 3 seconds of holding the interact button, heard from 15 m.
- 20 scrap and 10 wood fit in one slot.

## Building

- **The list** (B, or Build in the bag on a phone) shows every part and house, what it takes and what is missing. The bag is used up first, then the stash within 30 m of the safehouse.
- **An outline** stands 3 m ahead of whoever has chosen something: green, or red with the reason. Reload turns it, and holding the interact button builds, heard from 12 m. Parts stand on squares of 3 m,
  so walls always meet. After a whole house building ends by itself; parts go on until the list, Stop or Escape ends it.

| Part                 | Wood            | Sheet metal              | Seconds |
| -------------------- | --------------- | ------------------------ | ------- |
| Wall                 | 3 wood, 1 nail  | 4 scrap, 1 wood, 1 nail  | 2       |
| Wall with a window   | 3 wood, 1 nail  | 4 scrap, 1 wood, 1 nail  | 2       |
| Wall with a door     | 4 wood, 2 nails | 5 scrap, 1 wood, 2 nails | 2       |
| Roof over one square | 2 wood, 1 nail  | 3 scrap, 1 nail          | 2       |
| Barricade, 1.1 m     | 2 wood, 1 nail  |                          | 1.5     |

| House      | Size    | Parts | Takes                       | Seconds |
| ---------- | ------- | ----- | --------------------------- | ------- |
| Hut        | 3 x 3 m | 5     | 15 wood, 6 nails            | 5       |
| Cabin      | 6 x 6 m | 12    | 33 wood, 13 nails           | 12      |
| Iron house | 6 x 9 m | 16    | 59 scrap, 10 wood, 17 nails | 16      |

- **Health:** 240 in wood, 480 in metal, 140 for a barricade; a window is as weak as any other. One plank or one scrap mends 60. Doors and windows of a built house open, break and take boards as everywhere.
- **A roof** needs something under two of its sides: a wall, or a neighbouring roof with two walls of its own. It falls when fewer are left, and gives way under whoever lands on it.
- **Take down** removes the part one looks at in 4 seconds and gives half of it back. Everyone can do that to every part, so nobody stays walled in.
- **Where:** on level ground, not in or against a building, within 3 m of a door, the generator or the stash, on water or where somebody stands. At most 80 parts stand at once.
- **The dead** treat a built wall as a closed door: they go around it when that is shorter and break it otherwise. A house delays them and does not replace fighting.

## Vehicles

Four vehicles stand on the island. Each starts only with its own key.

| Vehicle    | Seats | On roads | Elsewhere | Health | Trunk, stacks | Heard from | Riders    | Stands                         | Its key lies in |
| ---------- | ----- | -------- | --------- | ------ | ------------- | ---------- | --------- | ------------------------------ | --------------- |
| Tricycle   | 3     | 9 m/s    | 70%       | 250    | 8             | 40 m       | Exposed   | On the plaza of the start town | Start town      |
| Motorcycle | 2     | 14 m/s   | 80%       | 120    | 2             | 45 m       | Exposed   | In the start town              | Start town      |
| Police car | 4     | 13 m/s   | 60%       | 500    | 12            | 40 m       | Protected | At the Bulwark gate            | San Dalisay     |
| Sports car | 2     | 17 m/s   | 45%       | 300    | 4             | 55 m       | Protected | In Kalawang City               | Kalawang City   |

- **Keys** lie there from the first day. Holding the interact button for 1.5 seconds beside the vehicle uses the key up and
  unlocks it for everyone until the match ends. A key nobody can find any more is laid out again in the morning.
- **Seats:** the first one in drives. Getting out works below 3 m/s, on a side with room. Passengers can
  attack, the driver cannot, and either can eat, drink and use medicine. A passenger slides over to a free wheel with the jump button.
- **Fuel:** a tank runs the engine for 90 seconds and is half full at first. A can adds 45. The driver pours it in while
  standing, from the bag or the trunk, but **not at night**, so nobody drives in circles until morning. Each day
  places one more can.
- **The trunk** opens from behind and works like the stash, with room for the stacks in the table.
- **Ramming** above 4 m/s hurts zombies by 8 to 16 for each m/s, and costs the vehicle health and speed. Walls hurt it
  above 5 m/s. Players on foot are never hurt.
- **Zombies** hit exposed riders, but protected ones only through their vehicle. They also break a vehicle that
  stands in their way. At zero health everyone falls out of a wreck, and it no longer stops anyone on foot. One piece of scrap restores 100 health, also to a wreck.
- **Headlights** are wider and reach further than a flashlight and need no batteries, only a running engine.
- They do not fit into buildings or down the ramp.

## The seven nights

Values for one player. Each additional player adds 40% to the zombie total and to the number alive
at once.

| Night | Name                 | Seconds | Zombies | Alive at once | Zombie health | Scrap | Fuel cans | New threat              |
| ----- | -------------------- | ------- | ------- | ------------- | ------------- | ----- | --------- | ----------------------- |
| 1     | First Brownout       | 150     | 18      | 5             | 100%          | 6     | 2         | Walkers                 |
| 2     | Dogs Stop Barking    | 165     | 26      | 6             | 100%          | 6     | 2         | Runners, dogs           |
| 3     | Habagat              | 180     | 36      | 7             | 110%          | 9     | 3         | Crawlers, spore walkers |
| 4     | The Rice Fields Move | 195     | 48      | 8             | 115%          | 9     | 3         | Brutes, root walkers    |
| 5     | Church Bells         | 210     | 62      | 10            | 125%          | 12    | 4         | Carabaos                |
| 6     | No Signal            | 225     | 78      | 11            | 135%          | 12    | 4         | The Mutation            |
| 7     | The Last Blackout    | 240     | 100     | 14            | 150%          | 15    | 5         | The Mutation            |

Zombies also get 2.5% faster each night while they are not hunting. One Mutation comes on nights 6 and 7, when 40% of the night has passed,
on top of the total. Its health also grows by 40% for each additional player.

## Objectives

- **Repair the generator** with scrap, up to 3 pieces at a time. It breaks down every day.
- **Fill it with fuel.** Each can lasts 45 seconds, and it only burns fuel at night.
- **Board up the safehouse.** It has three openings: front door, back door and a broken wall. One
  piece of wood adds 60 health, up to 180, and a steel plate 120 more. Its two doors hold another 120 each while they are closed.
- **Survive until sunrise.**

Repairing, refuelling and boarding up take 1.5 seconds of holding the interact button, and make noise.

## Zombies

All of them are infected: gray, dried-out skin and red eyes that show in the dark.

| Kind         | Health | By day (m/s) | Damage | Damage to boards | Role                                                                |
| ------------ | ------ | ------------ | ------ | ---------------- | ------------------------------------------------------------------- |
| Walker       | 80     | 1.9          | 12     | 9                | Slow pressure in numbers                                            |
| Runner       | 55     | 4.4          | 9      | 6                | Faster than walking players (3.4), slower than sprinting ones (5.8) |
| Brute        | 340    | 1.5          | 34     | 36               | Breaks barricades; needs the whole team                             |
| Crawler      | 45     | 1.5          | 14     | 4                | Low and hard to see, with sharp hearing                             |
| Infected dog | 35     | 4.9          | 8      | 3                | The fastest; only a sprinting player gets away                      |
| Spore walker | 70     | 1.6          | 10     | 8                | Bursts into spores when killed, so shoot it from afar               |
| Root walker  | 160    | 1.3          | 10     | 14               | Reaches 2.4 m, and its hits slow                                    |
| Carabao      | 300    | 1.8          | 22     | 30               | Charges; step aside                                                 |
| Mutation     | 800    | 1.7          | 30     | 45               | Charges and slows; for the whole team                               |

At night all of them are fast while they hunt somebody: walkers, runners, dogs and spore walkers run 5.8 m/s, as fast as a sprinting player, who tires after five seconds. Carabaos
reach 4 m/s, brutes, root walkers and the Mutation 3.5, and crawlers 2.5. Without anybody to hunt they walk as slowly as by day. The light of the running generator slows them to 60%.

- **Spores** infect living players within 3.5 m 40% of the time. Walls stop them, and clothing helps as it does
  against bites. They do no damage.
- **Slowed** players move at 55% of their speed, for 2.5 seconds after a root walker's hit and 2 seconds after the
  Mutation's.
- **A charge** starts from 5 to 16 m away. The creature lowers its head and bellows for a second, then runs straight
  ahead at 8 m/s and no longer turns. It does 40 damage or breaks one plank, and does not infect. The Mutation
  warns a little longer, is a little slower (7 m/s), and does 45 damage, or 90 to boards.

All kinds share one set of states:

| State       | Meaning                                             |
| ----------- | --------------------------------------------------- |
| Idle        | Standing still                                      |
| Patrol      | Wandering near where it started                     |
| Investigate | Walking to a noise, or at night towards the players |
| Detect      | Has noticed a player and stares for a moment        |
| Chase       | Following a player it can see or has just lost      |
| Attack      | Lunging for a hit; stepping back in time avoids it  |
| Search      | Looking around the last known position              |
| Return      | Walking back to where it started                    |
| Aim         | Lowering its head before a charge, still turning    |
| Charge      | Running straight ahead                              |
| Recover     | Standing still after a charge                       |
| Dead        | Falling; removed after a moment                     |

Headshots deal double damage.

### What they notice

- **By day they are blind.** They only notice noise, and whoever comes within an arm's length. Standing still and walking make none. In the bunker it is always dark, so there they see.
- **They hunt what they hear** and run to where it came from. After 8 seconds of silence they look around for 9 more, groan, and lose interest. When the noise came from a house, they break its door.
- **At night they see** within a 120 degree cone, further when a flashlight is on, and hear walking too. They do not lose interest until sunrise.
- **Whoever is noticed at night hears a scream,** and every other zombie within 15 m comes along. Those do not scream again.
- **Walls and closed doors** leave 60% of the distance from which something is heard. Dogs hear 1.6 times as far, brutes 0.8 times.

| Noise                                 | Heard from       |
| ------------------------------------- | ---------------- |
| Walking, at night only                | 4 m              |
| A door; searching a container         | 4 m; 5 m         |
| Talking; shouting into the microphone | 8 m; 20 m        |
| Sprinting                             | 11 m             |
| Hammering, repairing, crafting        | 12 m             |
| Something thrown: soft, hard, glass   | 5 m, 14 m, 20 m  |
| Breaking glass; a crowbar or a fire   | 15 m; 25 m       |
| The Shout button                      | 35 m             |
| Engines; gunshots                     | up to 55 m; 60 m |
| Landing from above 1.5 m; a hard fall | 5 m; 12 m        |
| An alarm; a horn                      | 60 m; 75 m       |

An ear below the bars shows from how far away one can be heard right now. It turns red when a zombie is after that player.

### Drawing them away

- **Throw anything:** T takes something in hand, first an empty bottle, else a can, and the attack button throws it up to 14 m. The bag has a Throw button for everything else but keys. It does no damage and
  lies where it landed, except glass, which breaks. It breaks windows too, and a zombie it hits turns to where it came from.
- **Shout,** every 3 seconds and also when down: teammates within 60 m hear it, are told who it was, and see them blink on the map for 10 seconds.
- **Horns** sound as long as the driver holds the attack button. Each vehicle has its own tone. It needs no fuel, but not a wreck.

### What they sound like

Within 9 m every zombie breathes, rattles or clicks, also when it stands still. When it notices somebody it screams, heard from 45 m and different for each group of kinds. Behind a wall all of this is muffled.

## Bag

Every player has 6 quick slots and always wears a backpack, which adds 12 slots (Small Backpack, worn from
the start), 24 (Hiking) or 36 (Military).

- The same items stack. Guns do not, and keep their loaded rounds when dropped.
- Fuel cans do not stack, and a player carries at most 3, so fetching fuel stays teamwork.
- A quick slot holds a weapon, consumes food, drink or medicine, and puts on something to wear.
- Only a weapon in a quick slot can be in hand. Without one, players fight with their fists.
- Vests and clothing found on the ground go on at once when that place is empty, and bigger backpacks always do.
  A smaller backpack is refused while the slots it lacks are in use.
- The stash in the safehouse is shared and has no limit. A gun stored there gives its rounds back as
  ammunition.

A match starts with a bolo, a loaded pistol, a first aid kit, a bandage, sardines and water in the quick
slots, and 24 pistol rounds and a set of batteries in the backpack.

## Weapons

| Weapon               | Damage | Range | Between attacks | Magazine | Reload | Heard from | Ammunition      |
| -------------------- | ------ | ----- | --------------- | -------- | ------ | ---------- | --------------- |
| Fists                | 15     | 1.7 m | 0.5 s           |          |        | 5 m        |                 |
| Knife                | 30     | 1.9 m | 0.35 s          |          |        | 4 m        |                 |
| Bolo                 | 45     | 2.4 m | 0.6 s           |          |        | 7 m        |                 |
| Crowbar              | 40     | 2.2 m | 0.65 s          |          |        | 7 m        |                 |
| Machete              | 55     | 2.4 m | 0.6 s           |          |        | 7 m        |                 |
| Axe                  | 60     | 2.3 m | 0.9 s           |          |        | 8 m        |                 |
| Spiked bat           | 62     | 2.5 m | 0.7 s           |          |        | 7 m        |                 |
| Sword                | 70     | 2.8 m | 0.75 s          |          |        | 7 m        |                 |
| Service pistol       | 34     | 60 m  | 0.25 s          | 12       | 1.5 s  | 38 m       | .45 ACP rounds  |
| Farm shotgun         | 8 x 20 | 22 m  | 0.9 s           | 5        | 2.6 s  | 52 m       | 12-gauge shells |
| Semi-automatic rifle | 48     | 80 m  | 0.3 s           | 20       | 2.2 s  | 48 m       | 5.56 mm rounds  |
| Machine gun          | 30     | 70 m  | 0.1 s           | 60       | 4.5 s  | 56 m       | 7.62 mm rounds  |
| Sniper rifle         | 170    | 120 m | 1.5 s           | 5        | 3 s    | 60 m       | .308 rounds     |

Molotov cocktails are thrown; see [Crafting](#crafting).

## Food, drink and medicine

| Item                                         | Effect                                      | Stack |
| -------------------------------------------- | ------------------------------------------- | ----- |
| Canned sardines, corned beef, fruit cocktail | 40, 50 hunger; 25 hunger and 15 thirst      | 5     |
| MRE ration                                   | 90 hunger                                   | 3     |
| Water bottle                                 | 50 thirst; leaves an empty bottle           | 5     |
| Empty bottle                                 | Can be refilled                             | 5     |
| Energy drink                                 | Walks and sprints 25% faster for 45 seconds | 5     |
| Cure injection                               | Ends an infection                           | 3     |
| Bandage                                      | 15 health; slows an infection for 2 minutes | 5     |
| First aid kit                                | 60 health                                   | 3     |
| Pills                                        | 25 health                                   | 5     |

Batteries restore 60 of the flashlight's charge.

## Crafting

The table at the east wall of the safehouse makes twelve things. Its list shows what each one takes and how much of that
is there, in the player's bag and the stash together. The bag is used up first. What was made goes into the bag, or
into the stash when the bag is full.

| Made                | From                                 |
| ------------------- | ------------------------------------ |
| 2 bandages          | 2 cloth                              |
| First aid kit       | 2 bandages, 1 tape                   |
| Light vest          | 4 cloth, 2 tape, 1 scrap             |
| Spiked bat          | 1 wood, 2 nails                      |
| 2 molotov cocktails | 2 empty bottles, 1 cloth, 1 fuel can |
| 12 pistol rounds    | 1 gunpowder, 1 scrap                 |
| 5 shotgun shells    | 1 gunpowder, 1 nail                  |
| Steel plate         | 2 scrap, 1 nail, 1 tape              |
| Ladder              | 3 wood, 2 nails                      |
| 5 nails             | 1 scrap                              |
| Wooden door         | 4 wood, 2 nails                      |
| Metal door          | 5 scrap, 1 wood, 2 nails             |

- Making something takes 2 seconds and is as loud as other work. Leaving the table or going down stops it and costs nothing.
- The list warns when a recipe would use scrap or fuel that the generator still needs that day, but allows it.
- **Spiked bat:** only ever made. It hits a little less hard than the sword and a little faster.
- **Steel plate:** holding the interact button for 1.5 seconds at an opening with all three boards up adds 120 health, up
  to 300. The dead have to break the plate first. Another one fits once half of it is gone.
- **Molotov cocktail:** held like a weapon and thrown with the attack button, up to about 14 m. It breaks on the
  ground, a wall or the first zombie, and flies through boards. The fire is 2.2 m around and burns for 6
  seconds, with 30 damage a second to every zombie in it. Walls keep it out, and it never harms the team, vehicles or boards. Breaking
  is heard from 25 m. Passengers can throw, drivers cannot.

## Armour and clothing

| Item                                | Hits hurt less by | Bites infect less often by |
| ----------------------------------- | ----------------- | -------------------------- |
| Hoodie, denim jacket, riding jacket | 0%, 5%, 10%       | 20%, 35%, 50%              |
| Light, police and military vest     | 15%, 30%, 45%     |                            |

A vest and clothing work together: a military vest with a riding jacket lets through 0.55 x 0.9 of a hit.
Teammates can see vests, clothing and backpacks.

## Infection

Every hit that lands is a bite, and can infect: 12% of the time for walkers, 10% for runners, 5% for brutes,
20% for crawlers, 22% for dogs, 15% for spore walkers and the Mutation, 8% for root walkers and 5% for carabaos. Clothing makes it less likely. An infected player loses 10 health a minute, or 5 for
2 minutes after a bandage, until a cure injection ends it. Being revived or reaching sunrise does not; dying
and returning at dawn does.

## Finding things

Each day places the fuel, scrap, food, water and wood the team needs, and at least one cure injection, all in
the start town. Small things lie in [containers](#doors-locks-and-containers), the rest on the ground. On top come 3 random finds in town, 6 at the farms and houses around San Dalisay, and what other towns and the special places hold,
with better gear on later nights. A gun lies there with ammunition, and guns the team owns get ammunition every
day. The table is for what lies in town.

| Item                           | Mostly found at       |
| ------------------------------ | --------------------- |
| Canned food                    | Homes, farms, church  |
| Water                          | Church, homes         |
| MRE rations                    | Plaza, homes          |
| Energy drinks                  | Homes                 |
| Medicine                       | Clinic, church, homes |
| Blades                         | Farms, garage, homes  |
| Guns, their ammunition, vests  | Plaza, garage, farms  |
| Farm shotgun and its shells    | Farms, homes          |
| Pistol rounds                  | Plaza, homes, garage  |
| Clothing                       | Homes                 |
| Backpacks                      | Homes                 |
| Batteries                      | Plaza, homes, garage  |
| Wood, to board up openings     | Farms, homes, church  |
| Scrap, to repair the generator | Garage, plaza, homes  |
| Fuel can, for the generator    | Garage, farms, plaza  |

Materials for crafting come on top, once everything else has found a spot. Teams of five or more find double piles.

| Material  | In a pile | One pile a day in town | More each day at                     |
| --------- | --------- | ---------------------- | ------------------------------------ |
| Cloth     | 2         | Homes                  | Hospital, school, market             |
| Tape      | 1         | Garage                 | Hospital, school                     |
| Nails     | 2         | Garage                 | Market, two at the farms around town |
| Gunpowder | 1         | Plaza                  | Two at the army base, the bunker     |

The Highway Stores hold two more piles of any of them, and the farms and houses around town two more each of scrap and wood, so
that crafting does not take what the night needs.

## Survival

- **Health** at zero: the player is downed for 30 seconds. A teammate revives them by holding the
  interact button for 3 seconds. Otherwise they die, watch their teammates, and return at dawn.
- **Stamina** is spent sprinting and jumping. An exhausted player must recover to 25% before
  sprinting again.
- **Hunger and thirst** run out after about 12 and 9 minutes. At zero, health slowly drains to 15 and
  stamina recovers much more slowly.
- **Battery** drains while the flashlight is on, and lasts almost two minutes.

## On the screen

- **Upper left:** every bar. Health and stamina, below them hunger, thirst and battery, and in a vehicle its speed, its state and its fuel above them. Signs for noise, microphone, infection, bandage and
  slowness follow, then teammates with a small bar each.
- **Top:** day or night with the time left. **Upper right:** what to do, as signs with numbers; the map says it in words.
- **Bottom:** the quick slots at the edge, supplies and ammunition at the right.
- **Signs instead of words** on every button. Words remain where a sign alone could be misread: what the interact button does, the names of items in containers, and the menu.
- **How to play** opens by itself before the first match, and again from the lobby and the menu. Every card is one thing nobody finds out alone.
- **The room code** is in the lobby and in the menu, for whoever left and wants to come back.
- **Items are pictures** of the item itself, in the bag, in containers, in recipes, in building lists and in prompts.

## Talking

Everyone in a room can talk with everyone, wherever they are. **Zombies hear the microphone too:** talking from 8 m and shouting from 20 m, but only while it is on. A fan or a street does not count, and
an ear on the button shows when they could hear it. The switches are in the menu, and a small microphone below the bars shows that it is on. "The dead hear my microphone" in the menu switches this off for whoever lives in a loud home. Microphone and speaker are separate switches
that only the player changes: menus, fights, being down or dead, and new nights leave them alone. A sign next to the name
shows who can be heard and lights up when they speak.

## Progress

Surviving a night unlocks the next one as a starting point. Completed nights, lifetime statistics,
achievements and recent matches are kept with the account.

| Achievement         | Requirement               |
| ------------------- | ------------------------- |
| First Light         | Survive a night           |
| Seven Nights        | Survive the seventh night |
| Keeper of the Light | Deliver 25 fuel cans      |
| Bayanihan           | Revive teammates 10 times |
| Undertaker          | Put down 500 of the dead  |

## Roadmap

1. Playtesting and balance with real groups. On the island, pairs of simple computer players survive night 1 in 12 of 12 tries and night 4
   in 11 or 12 of 12 in every one of the six towns, and in 12 of 12 in the single town from before. Nobody has measured the towns with real players.
   With doors, locks and containers the pairs still win every night 1, and 10 to 12 of 12 on night 4 (63 of 72 together, 67 before). Closing the doors of the safehouse makes these players
   lose more, 51 of 72, because they cannot shoot through them and never open one to fight: closed doors buy time, they do not win a night.
   Since the dead are blind by day and run at night, the pairs win every night 1 and 65 of 72 on night 4, at least 10 of 12 in each town. At first it was 34 of 72: what made
   the difference was how many come at once, so that is now about 60% of what it was, with as many in total. A computer player who sprints home over 100 m at night, alone and
   without fighting, arrives in 26 of 28 tries on night 1 and 17 of 28 on night 4; at a walk in 12 and 3. A house without boards does not hold until sunrise for one player:
   19 of 28 on night 1 and none of 28 on night 4.
   With yards, ladders and roofs they win every night 1 and 67 of 72 on night 4. Nobody who only sits on a roof survives a night, not even by jumping to and fro between the two closest ones: on night 4 the
   first roof comes down 24 to 43 seconds after the first blow.
   Since the generator takes three times the scrap, pairs that fetch it from the heaps still win every night 1, and 49 of 54 on night 4. Those that do not know heaps win 63 of 72. Nobody who only sits in a
   built house survives night 1 or 4, whether hut, cabin or iron house, with boards or as four. A double ring of 30 barricades around the safehouse holds the dead up for 11 to 41 seconds.
   The numbers above were only checked with simple computer
   players, which clear the first nights and are usually overrun between nights three and five.
   Walking around at night used to be nearly free of danger. Since the dead cut walkers off, players with an average aim
   survive nights 4 and 7 alone in 2 and 1 of 6 tries (all before), as a pair in 3 and 3, and as four in 5 and 5, with
   4 to 11 times the damage. Four good shots who stay together and never stop still do better on foot than standing
   in the safehouse, so watch this with real groups.
   A day of crafting (two steel plates, two molotov cocktails and a spiked bat) raised the nights won in the safehouse from 12 to 17 of 36
   on night 4, and from 2 to 3 on night 7.
2. A try on real Android phones, now that everything is a model. [ASSETS.md](ASSETS.md) describes them, and
   [ASSET_TRANSFORMATION_REPORT.md](ASSET_TRANSFORMATION_REPORT.md) what was measured on a laptop.
3. Recorded sound. All current sounds are generated in the browser.
4. The island grows in stages, each approved before it is built. Done: the island; doors, locks, containers and boards; zombies that live by
   their hearing, shouting, throwing and horns; climbing, yards, ladders, roofs and falls; trees, scrap, building houses, faucets, pumps and canteens. That was the last of the five stages.
5. More objectives, such as escorts and a radio call.
6. Settings for field of view and key bindings.
7. Filipino language option.

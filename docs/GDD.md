# Game design

**Title:** BROWNOUT: SURVIVAL NIGHTS
**Tagline:** When the lights go out, the dead come alive.
**Genre:** cooperative first-person zombie survival horror
**Players:** 1 to 8 per room, PvE only
**Platforms:** PC and Android browsers

## Premise

San Dalisay is a fictional farming town inspired by Occidental Mindoro: a plaza and church, a
market, sari-sari stores, bahay kubo, and rice fields on every side, with a hospital, an army camp, a lake and
a forgotten bunker at its edges. Brownouts are ordinary here.
Then, one night, the power fails and the dead walk in from the fields. The team has to last seven
nights.

## Pillars

1. **Light is safety.** The grid fails every nightfall. A working generator lights the plaza and
   slows the dead inside it. Flashlights run on batteries, and give their owner away.
2. **Bayanihan.** Players survive by helping each other. They share one stash, anyone downed can be
   revived, and the match is lost only when nobody is standing.
3. **Going out is a choice.** What the next night takes lies in town, near the safehouse. Better gear waits
   further out.

## A day and a night

| Phase | Length       | What happens                                                                                           |
| ----- | ------------ | ------------------------------------------------------------------------------------------------------ |
| Day   | 240 s        | Fresh supplies appear. Search the town, repair the generator, board up the safehouse.                  |
| Dusk  | 25 s         | It gets dark. Time to go back.                                                                         |
| Night | 150 to 240 s | The grid fails and the dead arrive, faster and faster until sunrise.                                   |
| Dawn  | 20 s         | The remaining zombies are gone, dead and downed players return, and everyone recovers up to 50 health. |

Surviving night seven wins. The match ends in defeat when no player is on their feet. All seven nights take
about 56 minutes. At 45 seconds before dusk the church bell tells everyone to head back.

A few zombies wander the town by day: two, plus one per night, plus one for every two players. They are
walkers, and from day 2 one in four is a dog. More wait inside the special places; see below.

At night zombies appear at least 35 m from every living player and at most 90 m from one. Those left further
than 90 m from everyone at nightfall are removed, so they do not take up room in the horde.

Whoever stays in one place is attacked from all sides. Whoever walks around at night is cut off: the horde gathers
35 to 60 m ahead on their way and comes in packs. Zombies they left more than 38 m behind join the next pack, as hurt as
they were. The night's total stays the same, the Mutation is never taken back, and drivers are not cut off.

## The town and its places

The town is 240 x 240 m, with the plaza in the middle and roads to every place. On foot, and sprinting where
stamina allows, the furthest place is about 30 seconds from the safehouse, so two fit into any day.

| Place                         | Where     | Finds each day                                      | Residents |
| ----------------------------- | --------- | --------------------------------------------------- | --------- |
| San Dalisay Hospital          | Northwest | 3 medicines, 1 food or drink                        | 2         |
| San Dalisay Elementary School | In town   | 1 backpack, 2 of clothing or batteries              | 2         |
| Public Market                 | In town   | 2 of any food, drink or clothing                    | 1         |
| Highway Stores, three shops   | East      | 4 of anything but guns                              | 2         |
| Camp Dalisay, an army base    | Northeast | 2 guns or vests, 2 piles of ammunition              | 3         |
| The Bunker                    | Southwest | 4 of anything, 2 MRE rations, 1 cure, 1 gun or vest | 4         |

- Every place holds one find more for each three players. Guns and gear still wait for their first night.
- **Residents** are zombies waiting inside by day: one more from night 3, two more from night 6, and one more
  for each three players. They are of the kinds of the coming night, without those that charge. They
  do not appear within 10 m of a living player.
- **The bunker** lies 3 m underground, down a single ramp. It is always dark, so a flashlight gives its owner
  away there by day too, and red lamps mark the way out. Walls and earth stop everything between the levels. It
  is no shelter: at night the dead come down the ramp.
- **Water:** drinking leaves an empty bottle. Holding the interact button for 1.5 seconds at a kitchen faucet
  (hospital, school), the fountain on the plaza, the hand pump at the western farms or the shore of the lake fills all of them.
- **A compass** at the top of the screen shows north, the safehouse and the places with their distances. The
  name of a place appears on entering it.

## Vehicles

Four vehicles stand in town. Each starts only with its own key.

| Vehicle    | Seats | On roads | Elsewhere | Health | Trunk, stacks | Heard from | Riders    | Stands                 | Its key lies in         |
| ---------- | ----- | -------- | --------- | ------ | ------------- | ---------- | --------- | ---------------------- | ----------------------- |
| Tricycle   | 3     | 9 m/s    | 70%       | 250    | 8             | 40 m       | Exposed   | On the plaza           | Town, around the plaza  |
| Motorcycle | 2     | 14 m/s   | 80%       | 120    | 2             | 45 m       | Exposed   | Beside the market      | The market or the shops |
| Police car | 4     | 13 m/s   | 60%       | 500    | 12            | 40 m       | Protected | At the municipal hall  | The school or the base  |
| Sports car | 2     | 17 m/s   | 45%       | 300    | 4             | 55 m       | Protected | At the filling station | The hospital or bunker  |

- **Keys** lie in town from the first day. Holding the interact button for 1.5 seconds beside the vehicle uses the key up and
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
- They do not fit through doors or down the ramp.

## The seven nights

Values for one player. Each additional player adds 40% to the zombie total and to the number alive
at once.

| Night | Name                 | Seconds | Zombies | Alive at once | Zombie health | Scrap | Fuel cans | New threat              |
| ----- | -------------------- | ------- | ------- | ------------- | ------------- | ----- | --------- | ----------------------- |
| 1     | First Brownout       | 150     | 18      | 6             | 100%          | 2     | 2         | Walkers                 |
| 2     | Dogs Stop Barking    | 165     | 26      | 8             | 100%          | 2     | 2         | Runners, dogs           |
| 3     | Habagat              | 180     | 36      | 10            | 110%          | 3     | 3         | Crawlers, spore walkers |
| 4     | The Rice Fields Move | 195     | 48      | 13            | 115%          | 3     | 3         | Brutes, root walkers    |
| 5     | Church Bells         | 210     | 62      | 16            | 125%          | 4     | 4         | Carabaos                |
| 6     | No Signal            | 225     | 78      | 19            | 135%          | 4     | 4         | The Mutation            |
| 7     | The Last Blackout    | 240     | 100     | 24            | 150%          | 5     | 5         | The Mutation            |

Zombies also get 2.5% faster each night. One Mutation comes on nights 6 and 7, when 40% of the night has passed,
on top of the total. Its health also grows by 40% for each additional player.

## Objectives

- **Repair the generator** with scrap. It breaks down every day.
- **Fill it with fuel.** Each can lasts 45 seconds, and it only burns fuel at night.
- **Board up the safehouse.** It has three openings: front door, back door and a broken wall. One
  piece of wood adds 60 health, up to 180, and a steel plate 120 more. Zombies have to break through; players can always pass.
- **Survive until sunrise.**

Repairing, refuelling and boarding up take 1.5 seconds of holding the interact button, and make noise.

## Zombies

All of them are infected: gray, dried-out skin and red eyes that show in the dark.

| Kind         | Health | Speed (m/s) | Damage | Damage to boards | Role                                                                |
| ------------ | ------ | ----------- | ------ | ---------------- | ------------------------------------------------------------------- |
| Walker       | 80     | 1.9         | 12     | 9                | Slow pressure in numbers                                            |
| Runner       | 55     | 4.4         | 9      | 6                | Faster than walking players (3.4), slower than sprinting ones (5.8) |
| Brute        | 340    | 1.5         | 34     | 36               | Breaks barricades; needs the whole team                             |
| Crawler      | 45     | 1.5         | 14     | 4                | Low and hard to see, with sharp hearing                             |
| Infected dog | 35     | 4.9         | 8      | 3                | The fastest; only a sprinting player gets away                      |
| Spore walker | 70     | 1.6         | 10     | 8                | Bursts into spores when killed, so shoot it from afar               |
| Root walker  | 160    | 1.3         | 10     | 14               | Reaches 2.4 m, and its hits slow                                    |
| Carabao      | 300    | 1.8         | 22     | 30               | Charges; step aside                                                 |
| Mutation     | 800    | 1.7         | 30     | 45               | Charges and slows; for the whole team                               |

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

They see within a 120 degree cone, less far by day and further when a flashlight is on. Walls block
their sight. Walking can be heard from 4 m, sprinting from 11 m and gunshots from
38 to 60 m. Headshots deal double damage.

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
| Machete              | 55     | 2.4 m | 0.6 s           |          |        | 7 m        |                 |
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

The table at the east wall of the safehouse makes eight things. Its list shows what each one takes and how much of that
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
town. On top come 3 random finds in town, 6 at the farms and houses around it, and what the special places hold,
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

## Talking

Everyone in a room can talk with everyone, wherever they are. Zombies do not hear it. Microphone and speaker are separate switches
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

1. Playtesting and balance with real groups. The numbers above were only checked with simple computer
   players, which clear the first nights and are usually overrun between nights three and five.
   Walking around at night used to be nearly free of danger. Since the dead cut walkers off, players with an average aim
   survive nights 4 and 7 alone in 2 and 1 of 6 tries (all before), as a pair in 3 and 3, and as four in 5 and 5, with
   4 to 11 times the damage. Four good shots who stay together and never stop still do better on foot than standing
   in the safehouse, so watch this with real groups.
   A day of crafting (two steel plates, two molotov cocktails and a spiked bat) raised the nights won in the safehouse from 12 to 17 of 36
   on night 4, and from 2 to 3 on night 7.
2. The remaining Blender models. Walker, Runner, Brute, Crawler, three weapons, the hands and the rural house are done;
   [ASSETS.md](ASSETS.md#what-is-still-made-of-simple-shapes) lists what is still made of simple shapes.
3. Recorded sound. All current sounds are generated in the browser.
4. Doors that open and close, upper floors, and boards on other buildings.
5. More objectives, such as escorts and a radio call.
6. Settings for field of view and key bindings.
7. Filipino language option.

# Game design

**Title:** BROWNOUT: SURVIVAL NIGHTS
**Tagline:** When the lights go out, the dead come alive.
**Genre:** cooperative first-person zombie survival horror
**Players:** 1 to 8 per room, PvE only
**Platforms:** PC and Android browsers

## Premise

San Dalisay is a fictional farming town inspired by Occidental Mindoro: a plaza and church, a
market, sari-sari stores, bahay kubo, and rice fields on every side. Brownouts are ordinary here.
Then, one night, the power fails and the dead walk in from the fields. The team has to last seven
nights.

## Pillars

1. **Light is safety.** The grid fails every nightfall. A working generator lights the plaza and
   slows the dead inside it. Flashlights run on batteries, and give their owner away.
2. **Bayanihan.** Players survive by helping each other. They share one stash, anyone downed can be
   revived, and the match is lost only when nobody is standing.
3. **Going out is a choice.** Supplies are spread around town, away from the safehouse.

## A day and a night

| Phase | Length       | What happens                                                                                           |
| ----- | ------------ | ------------------------------------------------------------------------------------------------------ |
| Day   | 75 s         | Fresh supplies appear. Search the town, repair the generator, board up the safehouse.                  |
| Dusk  | 25 s         | It gets dark. Time to go back.                                                                         |
| Night | 150 to 240 s | The grid fails and the dead arrive, faster and faster until sunrise.                                   |
| Dawn  | 20 s         | The remaining zombies are gone, dead and downed players return, and everyone recovers up to 50 health. |

Surviving night seven wins. The match ends in defeat when no player is on their feet.

A few walkers wander the town by day: two, plus one per night, plus one for every two players.

## The seven nights

Values for one player. Each additional player adds 40% to the zombie total and to the number alive
at once.

| Night | Name                 | Seconds | Zombies | Alive at once | Zombie health | Scrap | Fuel cans | New threat |
| ----- | -------------------- | ------- | ------- | ------------- | ------------- | ----- | --------- | ---------- |
| 1     | First Brownout       | 150     | 18      | 6             | 100%          | 2     | 2         | Walkers    |
| 2     | Dogs Stop Barking    | 165     | 26      | 8             | 100%          | 2     | 2         | Runners    |
| 3     | Habagat              | 180     | 36      | 10            | 110%          | 3     | 3         | Crawlers   |
| 4     | The Rice Fields Move | 195     | 48      | 13            | 115%          | 3     | 3         | Brutes     |
| 5     | Church Bells         | 210     | 62      | 16            | 125%          | 4     | 4         |            |
| 6     | No Signal            | 225     | 78      | 19            | 135%          | 4     | 4         |            |
| 7     | The Last Blackout    | 240     | 100     | 24            | 150%          | 5     | 5         |            |

Zombies also get 2.5% faster each night.

## Objectives

- **Repair the generator** with scrap. It breaks down every day.
- **Fill it with fuel.** Each can lasts 45 seconds, and it only burns fuel at night.
- **Board up the safehouse.** It has three openings: front door, back door and a broken wall. One
  piece of wood adds 60 health, up to 180. Zombies have to break through; players can always pass.
- **Survive until sunrise.**

Repairing, refuelling and boarding up take 1.5 seconds of holding the interact button, and make noise.

## Zombies

| Kind    | Health | Speed (m/s) | Damage | Damage to boards | Role                                                                |
| ------- | ------ | ----------- | ------ | ---------------- | ------------------------------------------------------------------- |
| Walker  | 80     | 1.9         | 12     | 9                | Slow pressure in numbers                                            |
| Runner  | 55     | 4.4         | 9      | 6                | Faster than walking players (3.4), slower than sprinting ones (5.8) |
| Brute   | 340    | 1.5         | 34     | 36               | Breaks barricades; needs the whole team                             |
| Crawler | 45     | 1.5         | 14     | 4                | Low and hard to see, with sharp hearing                             |

All kinds share one set of states:

| State       | Meaning                                             |
| ----------- | --------------------------------------------------- |
| Idle        | Standing still                                      |
| Patrol      | Wandering near where it started                     |
| Investigate | Walking to a noise, or at night towards the players |
| Detect      | Has noticed a player and stares for a moment        |
| Chase       | Following a player it can see or has just lost      |
| Attack      | Winding up a hit; stepping back in time avoids it   |
| Search      | Looking around the last known position              |
| Return      | Walking back to where it started                    |
| Dead        | Falling; removed after a moment                     |

They see within a 120 degree cone, less far by day and further when a flashlight is on. Walls block
their sight. Walking can be heard from 4 m, sprinting from 11 m, a pistol from 38 m and a shotgun
from 52 m. Headshots deal double damage.

## Equipment

| Weapon         | Damage | Range | Notes                                 |
| -------------- | ------ | ----- | ------------------------------------- |
| Bolo           | 45     | 2.4 m | Always available, needs no ammunition |
| Service pistol | 34     | 60 m  | 12 rounds                             |
| Farm shotgun   | 8 x 20 | 22 m  | 5 shells; has to be found             |

## Items

A bag holds 20 weight. The stash in the safehouse is shared and has no limit.

| Item               | Weight | Use                     | Mostly found at        |
| ------------------ | ------ | ----------------------- | ---------------------- |
| Canned food        | 1      | Restores 45 hunger      | Market, homes, farms   |
| Water              | 1      | Restores 50 thirst      | Market, church, school |
| Medicine           | 2      | Restores 50 health      | Clinic, church, school |
| Batteries          | 1      | Restores 60 flashlight  | School, plaza, homes   |
| Wood               | 2      | Boards up the safehouse | Farms, homes, church   |
| Scrap              | 1      | Repairs the generator   | Garage, school, market |
| Fuel can           | 5      | Runs the generator      | Garage, farms, market  |
| Pistol rounds (12) | 1      | Ammunition              | Plaza, homes, market   |
| Shotgun shells (5) | 1      | Ammunition              | Farms, homes           |
| Farm shotgun       | 4      | Weapon, one per player  | Farms, homes           |

Players start with a bolo, a loaded pistol, 24 spare rounds, and one each of food, water, medicine
and batteries.

## Survival

- **Health** at zero: the player is downed for 30 seconds. A teammate revives them by holding the
  interact button for 3 seconds. Otherwise they die, watch their teammates, and return at dawn.
- **Stamina** is spent sprinting and jumping. An exhausted player must recover to 25% before
  sprinting again.
- **Hunger and thirst** run out after about 12 and 9 minutes. At zero, health slowly drains to 15 and
  stamina recovers much more slowly.
- **Battery** drains while the flashlight is on, and lasts almost two minutes.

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
2. Blender models with animation in place of the simple shapes.
3. Recorded sound. All current sounds are generated in the browser.
4. More building interiors; only the safehouse can be entered.
5. More objectives, such as escorts and a radio call.
6. Crafting.
7. Settings for field of view and key bindings.
8. Filipino language option.

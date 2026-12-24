# Island expansion, stage 3: zombies that hear

The third of the five stages in [the island design](2026-12-23-island-design.md). Asked for on 23 December 2026: more aggressive zombies with better
senses, as fast as a sprinting player at night; a scary sound when they are near and a loud one when alerted; blind in the morning, reacting only to sounds
such as running and thrown things but not to slow walking, and losing interest after a long silence, only in the morning; throwing any item; a shout
button; horns that attract them; and a microphone that zombies nearby can hear, if possible.
Points marked **(call)** were not discussed and were settled while writing this down.

**Status:** approved on 24 December 2026. The [plan](../plans/2026-12-24-hearing.md) says how it is built.

## Why

By day, zombies are slow and see badly, so nobody has to think about them. At night they come in a line and are shot one after another. With hearing, the
day becomes a game of being quiet and the night one of being behind something in time.

## Goals

- By day the noise a player makes decides everything, and the player can tell how loud they are.
- At night nobody outruns the dead for long. Doors, vehicles, the light of the generator and a good distraction are what helps.
- Noise is also a tool: whoever makes it on purpose moves the dead where they want them.
- One hears what a zombie is about to do before one sees it.

**Not in this stage:** climbing, fences and ladders, falls and their noise (stage 4); smoother vehicles, canteens (5); recorded sounds; a crouch button.

**It would be a failure if** the day became safe for whoever just walks, a night outside the safehouse could not be survived at all, players switched off voice
chat because of the zombies, or nobody understood why they were found.

## What it is like today

| Today                                                                   | After this stage                                       |
| ----------------------------------------------------------------------- | ------------------------------------------------------ |
| By day a walker sees 11 m far                                           | It sees nothing                                        |
| Walking is heard from 4 m, always                                       | By day walking makes no noise                          |
| A noise makes them stroll over and look around                          | By day a noise is what they hunt                       |
| A walker hunts at 1.9 m/s; players walk at 3.4 and sprint at 5.8        | At night it hunts at 5.8 m/s                           |
| They give up 12 seconds after losing sight, day and night               | Only by day                                            |
| Walls do not dampen any noise                                           | They do                                                |
| Only molotov cocktails can be thrown; engines cannot be made any louder | Anything can be thrown, and there are horns and shouts |
| Zombies do not hear voice chat                                          | They do, unless the player switches that off           |

## Approaches

1. **Every noise is a point with a reach, dampened by walls (recommended).** The server already works like this. It gets louder and quieter noises, knows who made
   them, and checks once for each zombie in reach whether a wall or a closed door is in between. Cheap and easy to explain: "heard from 11 m".
2. **Sound that spreads through doorways,** like the paths of zombies do. More realistic, but each noise would need a search of its own, 0.5 to 3.5 ms, and eight
   running players make noises all the time. Players would hardly notice the difference.
3. **Only change the numbers:** no sight by day, more speed at night. Quickly done, but without anything to throw, honk or shout there is no way to use it.

## By day: blind

The day lasts from sunrise until dusk. In the bunker it is always dark, so there they see at any time, as today.

- **They see nothing.** What they notice is noise, and whoever comes within 1.2 m, about an arm's length. **(call)**
- **They hunt what they hear.** They stare for a moment, then run to where the noise came from. Each new noise corrects them. If someone is within reach there, they bite.
- **Whoever stands still or walks away slowly loses them.** After 8 seconds without a noise they look around for 9 more, then wander off from where they are. **(call)**
- **They break doors by day too,** when the noise came from behind one. Someone who hammers in a house gets visitors; someone who sits still in it does not.
- **Speed by day** stays as it is: walkers can be outrun, runners and dogs hardly. **(call)**

### What is heard, and from where

| Noise                                       | By day                               | At night |
| ------------------------------------------- | ------------------------------------ | -------- |
| Standing, walking                           | No                                   | 4 m      |
| Opening or closing a door                   | 4 m                                  | 4 m      |
| Searching a container                       | 5 m                                  | 5 m      |
| Talking into the microphone                 | 8 m                                  | 8 m      |
| Sprinting                                   | 11 m                                 | 11 m     |
| Hammering, repairing, crafting              | 12 m                                 | 12 m     |
| Something thrown: soft, hard, glass         | 5, 14, 20 m                          | the same |
| Shouting into the microphone                | 20 m                                 | 20 m     |
| Crowbar, breaking glass, fires, alarm, guns | As today: 25, 15, 25, 60, 38 to 60 m | the same |
| Shout button                                | 35 m                                 | 35 m     |
| Engines                                     | As today: 40 to 55 m                 | the same |
| Horn                                        | 75 m                                 | 75 m     |

- Kinds differ as today: a dog hears 1.6 times as far, a brute 0.8 times.
- **A wall or closed door in between leaves 60% of the distance.** Closing the door before crafting pays off. **(call)**
- **A small sign at the health bars** shows how loud the player is right now: silent, or the distance from which they can be heard. It flares up when a
  zombie notices them. **(call)**

## At night: fast

| Kind                              | Hunts by day           | Hunts at night                                 |
| --------------------------------- | ---------------------- | ---------------------------------------------- |
| Walker, runner, spore walker, dog | 1.9, 4.4, 1.6, 4.9 m/s | 5.8 m/s, as fast as a sprinting player         |
| Carabao                           | 1.8 m/s                | 4 m/s                                          |
| Brute, root walker, Mutation      | 1.5, 1.3, 1.7 m/s      | 3.5 m/s, a little faster than a walking player |
| Crawler                           | 1.5 m/s                | 2.5 m/s                                        |

- **Only while they hunt someone.** On the way from the fields they come as slowly as today, so one can see and hear them come. **(call)** The heavy ones stay
  slower than the rest, because a brute at full speed left no answer: with all kinds at 5.8 m/s the computer players lost 3 of 8 nights instead of 0. **(call)**
- **These speeds are the same every night.** Today zombies get 2.5% faster each night; from now on that only counts for those who are not hunting, or on night 7 nobody could
  outrun them even for a moment. **(call)**
- **They see at night as far as today,** 10 to 23 m, and further when a flashlight is on. What gets better is their hearing and that they call each other. **(call)**
- **A sprint lasts five seconds, about 29 m.** After that they are faster. What helps: a door, a vehicle, an energy drink (7.3 m/s), and the light of the running
  generator, which slows them to 60% as today, 3.5 m/s.
- **They do not lose interest at night.** Whoever breaks out of sight is searched for where they were last heard, and the horde keeps coming.
- **An alerted zombie screams, and every other within 15 m comes along.** Those do not scream again, so a scream never wakes a whole town. **(call)**
- **The time to step back before a hit** stays as it is. It is what makes a fight on foot possible.

### What was measured beforehand

Two computer players in the safehouse of San Dalisay, 8 matches each, with the present game and only the speeds changed:

| Setting                                 | Night 1 won | Night 4 won |
| --------------------------------------- | ----------- | ----------- |
| As it is now                            | 8 of 8      | 8 of 8      |
| All kinds at 5.8 m/s                    | 8 of 8      | 5 of 8      |
| The table above                         | 8 of 8      | 7 of 8      |
| The table above, with 70% of the horde  | 8 of 8      | 7 of 8      |
| The table above, with half of the horde | 8 of 8      | 8 of 8      |

So the speed is bearable behind boards. Eight matches are few, and these players never leave the house at night; on foot outside it will be much
harder. If the balance runs show too much, fewer come at once; the speed stays.

## Sounds

All are generated in the browser, as the others are.

- **Near:** within 9 m every zombie breathes, rattles or clicks quietly, even when it stands still, from its direction. Through a wall it sounds muffled.
- **Alerted:** a scream when one notices somebody, different for each group of kinds, heard from 45 m. It is the loudest thing they do.
- **Losing interest by day:** a low groan. One learns that it is safe to move again. **(call)**
- **Horn, shout, and a dull or bright thud** for what was thrown.
- Several screams at once count as one, so a horde is not just noise.

## Throwing anything

- **T takes something in hand to throw,** the attack button throws it, T again or any other weapon puts it away. It starts with an empty bottle, else a can, else
  the first thing that is not a weapon. In the bag, every item gets a **Throw** button beside Drop, to choose another. On phones there is a Throw button. **(call)**
- **One piece at a time,** up to 14 m, on the same curve as a molotov cocktail. The hand shows it.
- **It lies where it landed** and can be picked up again. Glass breaks and is gone: empty and full bottles. **(call)**
- **It does no damage,** but it breaks windows, and the zombie it hits turns to where it came from. **(call)**
- **The dead go to where it lands.** By day all that hear it, at night those that do not see anybody.
- Vehicle keys, building keys and codes are not in the bag and cannot be thrown away.

## Shouting and honking

- **C, or the Shout button on phones,** shouts: teammates within 60 m hear it and see for 3 seconds on the compass where it came from. Zombies hear it from 35 m. Once
  every 3 seconds. Someone who is down can shout too. **(call)**
- **In the driver's seat the attack button is the horn,** which has nothing to do there today. It sounds as long as it is held and is heard from 75 m. All four vehicles have
  one, each with its own tone. It works without fuel, but not in a wreck. **(call)**

## The microphone

It is possible, and no sound ever leaves the browsers for it.

- **The player's own browser measures** how loud they are and tells the server one of three words, only when it changes: quiet, talking (8 m), shouting (20 m).
- **Only while the microphone is on** and really open. Push-to-talk counts while the button is held. The game never switches it on, off or open; that stays with the
  player's own buttons.
- **A fan or a street does not count:** the browser measures against how loud the room is by itself.
- **The notice before the first use says so,** and those who agreed earlier see it once more. The microphone button shows an ear while a zombie could hear it.
- **A switch in the settings, "The dead hear my microphone", is on at first.** Whoever lives in a loud home can switch it off without giving up talking. **(call)**
- A changed browser could always claim to be quiet. In a game played together that is accepted, like the other known limits.
- Voice chat still reaches everyone in the room at any distance, as today.

## How it works

- **Shared:** a `hearing.ts` with the reach of every noise and how walls dampen it; the sign on the screen uses the same numbers as the server. `stepFlight` takes
  the thrown thing instead of always a bottle.
- **Server:** `makeNoise` learns who made it and what it was. `senses.ts` answers "sees" by night and "hears" by day. `ZombieBrain` hunts a noise the way it hunts
  a player, and only the numbers decide between day and night. A `ThrowSystem` takes over what flies from `FireSystem`.
- **Messages from the client:** `shout` (on foot a shout, at the wheel the horn), `readyThrow { slot }`, `voiceLevel { level }`. Throwing itself uses `attack`. All with
  a Zod schema, and nobody sends a position or a distance.
- **Messages from the server:** `itemThrown` in place of `bottleThrown`, `called` for shouts and horns. A scream needs none: the change to `detect` is in the room state.
- **Room state:** what a player holds ready to throw, and whether a horn sounds. `PROTOCOL_VERSION` becomes 12.
- **Models:** none are new. Thrown things use those on the ground.
- **Firestore and accounts** do not change.

## How it will be checked

- Tests through `Simulation`: by day nobody is found who walks 2 m past a zombie, and whoever sprints is; 8 seconds of silence are enough; a thrown bottle draws
  them away; a noise in a closed house brings them to its door; at night they keep up with a sprinting player and do not give up; a scream calls others once.
- Tests that nothing thrown is lost, doubled or lands where nobody can reach it, all over the island.
- Tests that no message switches the microphone and that the server only accepts the three words.
- **Balance:** nights 1 and 4 in all six towns, 12 times each. Nights won may differ by at most 2 of 12 from stage 2. A new computer player walks home over 100 m at night,
  with and without a house on the way, to see whether that can be survived.
- **Cost:** no tick above 50 ms with eight sprinting players and 90 zombies.
- In the browser, on a phone's size too: a silent walk through a house with residents, a distraction, a horn, a night. The microphone with the browser's artificial sound.
- **What I cannot check:** a real voice in a real room, and whether it is frightening. That needs you and a headset.

## Order of work

1. Noises with a maker and walls; blind by day; losing interest; the sign for loudness.
2. Speed at night, screams, and a first balance run.
3. Throwing anything.
4. Shout and horn.
5. Sounds.
6. Microphone.
7. Balance, measuring, playing it, documents.

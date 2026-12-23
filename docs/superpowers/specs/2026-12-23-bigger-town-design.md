# Survival expansion, stage 3: bigger town

The size, the 4 minute day, the enterable places and refilling water were agreed on 23 December 2026, and
so was a bunker that is really underground. Points marked **(call)** were not discussed and were settled
while writing this down.

## Why

By day the town is small enough to empty without thinking. A day should be a trip with a choice: which
place is worth the walk, who goes, and when to turn back. Every place from the request gets its own reason
to go there, and its own danger.

## Goals

- San Dalisay grows from 120 × 120 m to 240 × 240 m. The present town stays where it is, in the middle.
- Players can enter a hospital, a school, stores, a military base and a bunker. Zombies can too.
- The bunker is underground: down a ramp, dark by day, one way in.
- Bottles are refilled at faucets, a fountain and a lake.
- Finding the way works without knowing the map, also on a phone that only draws 75 m.

**Not in this stage:** vehicles, keys and crafting; upper floors; doors that open, close or lock; boards on
other buildings than the safehouse; a full-screen map; a sea; swimming.

**It would be a failure if** the nights at the safehouse became easier or duller, players spent the day
walking through nothing, walking down the ramp stuttered on a bad connection, or a full room no longer
fitted the free server.

## Approaches

For the bunker:

1. **Really underground (chosen).** The ground gets a height: 0 everywhere, down a ramp to −3 m in the
   bunker. Nothing can be walked on above it, so every place still has exactly one height, and paths stay a
   flat grid. It touches movement, shots, sight and drawing.
2. **A hatch to a separate room.** Less work, but zombies could not follow, so it would be a perfect
   hiding place at night.
3. **Inside a hill at ground level.** Works at once, but is not underground.

For the town: one continuous map from the same data for server and client, as today. Loading areas one by
one would split teams and need another way to join.

## The map

North is up. Sizes are in metres, positions are centres.

```
 -120                          0                          120
  +-----------------------------------------------------------+ 120
  |  HOSPITAL            homes, filling         MILITARY BASE |
  |  (-88, 84) 28x20     station (0, 90)        (86, 84) 48x44|
  |                                                           |
  |                  +---------------------+                  |
  |  farms, homes    |  present town       |  STORES          |  0
  |  (-90, 0)        |  market and school  |  (96, -6)        |
  |                  |  can be entered     |  three in a row  |
  |                  +---------------------+                  |
  |  BUNKER              farm               LAKE              |
  |  (-88, -86) 22x18    (0, -92)           (90, -88) 44x40   |
  +-----------------------------------------------------------+ -120
```

| Place         | Inside                                                       | Finds each day, one player                          | Residents |
| ------------- | ------------------------------------------------------------ | --------------------------------------------------- | --------- |
| Hospital      | Lobby, two wards, pharmacy, kitchen                          | 3 medicines, 1 food                                 | 2         |
| School        | Two classrooms and a hallway, in the present 26 × 10 m       | 1 backpack, 2 of clothing or batteries              | 2         |
| Market        | Stalls in the present 18 × 14 m                              | 2 of any food, drink or clothing                    | 1         |
| Stores        | Three shops of 9 × 9 m with shelves                          | 4 of anything but guns                              | 2         |
| Military base | Fenced yard with two gates; barracks, armory, tents, a tower | 2 guns or vests, 2 piles of ammunition              | 3         |
| Bunker        | Ramp, hall, store room, sleeping room                        | 4 of anything, 2 MRE rations, 1 cure, 1 gun or vest | 4         |

- Every place gives one find more for each three players. Guns and gear keep the first night they appear on
  from stage 1. **(call)**
- What the team needs to survive the night (fuel, scrap, wood, water, food, basic medicine, .45 rounds)
  stays in the present town, within 65 m of the plaza. The walk is for better gear, never forced. **(call)**
- Three more finds lie around the present town, instead of six. **(call)**
- Every opening is at least 2.4 m wide, like the safehouse's, so all kinds fit. Every place except the bunker
  has at least two ways out. **(call)**
- Roads join every place to the plaza. Trees, fields, wrecks and houses fill what is between, so there is
  something to hide behind at least every 25 m along the roads. **(call)**
- A chain-link fence and the lake stop walking, but not sight or bullets.

## Underground

- The bunker's floor lies at −3 m. A ramp of 10 × 3 m leads down from the side of the town. Its walls and the
  earth over the rooms rise 1.6 m above the ground, too high to climb.
- Players walk down without falling or hopping, and can jump there. Client and server compute the same height
  from the position, so nothing new has to be sent.
- Walls, floors and earth stop shots, sight, attacks, spores and pick-ups between the levels.
- It is always dark: the sky's light fades within half a second of going under, and zombies there see as they
  do at night, so a flashlight gives a player away. Red emergency lights mark the way out. **(call)**
- It is no shelter. At night the dead come down the ramp, and there is no second way out.

## Day and night

- `DAY_SECONDS` goes from 75 to 240. Seven nights take about 56 minutes instead of 36. At 45 seconds before
  dusk everyone is told to head back. **(call)**
- Hunger and thirst keep their speed, so a day costs more of both: food goes from one pile per player plus
  one to 1.5 per player plus one. Water comes from refilling. **(call)**
- **Residents** wait inside places by day. Their number is in the table, plus 1 from night 3 and 2 from
  night 6, plus 1 for every three players. They are of the kinds of the coming night, without those that
  charge. Strays stay as they are.
- **Nights keep today's pressure.** Zombies appear at least 35 m from every living player and at most 90 m from one,
  which at the safehouse are all of today's places. When the night begins, zombies further than 90 m from everyone are removed, so they do
  not take up room in the horde. **(call)**

## Water

- Drinking a water bottle leaves an empty bottle. It goes into the same slot if that is now empty, then to
  other empty bottles or a free slot, and otherwise on the ground.
- Holding the interact button for 1.5 seconds at a water source fills every empty bottle that fits.
- Sources: kitchen faucets in the hospital and the school, the fountain on the plaza, a hand pump at the
  western farms and the shore of the lake. They work without power and never run dry. **(call)**
- An empty bottle is an item: stacks of 5, can be dropped, and is never placed as a supply.

## Reaching through walls

Now that supplies lie behind thin walls, picking up, reviving and refilling need a clear line at 1.2 m above
the ground. Counters and beds are lower and do not block. The generator, the stash and the boards keep
today's rule.

## Finding the way

- A compass at the top of the screen shows north, the safehouse and the six places, each with its distance.
- The name of a place appears when entering it.
- Landmarks for those who can see further: a water tower at the hospital, a radio mast at the base.

## Speed

- Structures go into a grid of 8 m squares, so nobody compares with all of them. There will be three to four
  times as many.
- Paths: an exact field reaches 60 steps from its goal. Zombies further away share fields towards 8 m squares.
- The room keeps its limit of 15 ms for an average tick with 8 players and about 100 zombies, also with the
  players spread over the whole map. The aim is 5 ms.
- On the plaza, a frame may take at most 10% longer than before this stage, on phone and PC settings.
- Joining may take at most half a second longer on this computer.

## Left to the builder

Exact rooms, furniture, colours and positions, as long as the tests on the world data pass: nothing overlaps,
everything placed is clear of structures, and a walker can reach every item and every way in from the
safehouse.

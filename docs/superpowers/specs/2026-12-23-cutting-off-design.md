# Zombies that cut players off

Approved on 23 December 2026 with "ayusin mo muna yung kahinaan ng zombie", as recommended at the end of stage 5. The user was
away, so the calls below were made without asking.

**Problem.** Four simple computer players who only walk around town survived nights 1, 4 and 7 in 36 of 36 tries, against 27, 9
and 1 when holding the safehouse. Most zombies are slower than a walking player, and they are sent to where the player was, so
they form a trail behind.

**Goal.** Walking around is no safer than holding the safehouse. Holding the safehouse stays as hard as it is.

## Approaches

1. **Send the horde to where players are going (chosen).** Nothing gets faster, nothing changes for whoever stays.
2. Faster zombies. Simple, but it makes the safehouse harder too, and takes away the point of runners and dogs.
3. More stamina cost or hunger for walking. Punishes the search by day as well.

## How it works

- The server follows how each player got on over the last 5 seconds. From 2 m/s on, they are travelling. Drivers never are.
- At night, when anyone travels, the horde gathers first: half of those alive at once, or whoever came within 10 seconds.
  The pack then comes from one place ahead of a traveller, 35 to 60 m away and within 60 degrees of their way. 35 m stays
  the least distance to anyone.
- A zombie that is sent to someone who travels heads for where they will meet, at most 20 seconds of travel ahead. A
  hunter runs for where they will be in up to one second.
- A zombie that is not hunting, is over 38 m from everyone and lies behind someone who travels joins the next pack, as
  hurt as it was. The night's total stays the same. The Mutation is never taken back.
- While winding up a hit, a zombie lunges at its target. It used to stand still, so it never hit anyone who walked past.
  Stepping back still avoids the hit.
- By day the horde does not come, so only the lunge changes.

## What was measured

Computer players with an average aim, nights 4 and 7, 6 tries each, walking around town:

| Players | Won before | Won now | Damage before | Damage now  |
| ------- | ---------- | ------- | ------------- | ----------- |
| 1       | 6 and 6    | 2 and 1 | 21 and 22     | 87 and 103  |
| 2       | 6 and 6    | 3 and 3 | 15 and 22     | 149 and 177 |
| 4       | 6 and 6    | 5 and 5 | 19 and 28     | 175 and 302 |

Four players with a perfect aim in the safehouse won 9 and 0 of 36 (12 and 2 before, within chance and the lunge), and in
the police car 7 and 0 of 12 (8 and 2 before).

**The goal is met only in part.** Walking is no longer free, and alone it is usually fatal. But the computer players stand still
in the safehouse and never miss a zombie behind them, so four of them still win more often on foot. More pressure on
walkers would hit pairs and single players hardest; real groups should decide.

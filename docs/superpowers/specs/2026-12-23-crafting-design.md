# Survival expansion, stage 5: crafting

A crafting table with a list of recipes was chosen on 23 December 2026. The new materials and the recipes below are
proposed here for the first time. Points marked **(call)** were not discussed and were settled while writing this down.

## Why

Requested: "a crafting system similar to a crafting table. Players must collect the required ingredients or materials to
craft different items." It gives a team a reason to search beyond what the night takes, a use for empty bottles
and spare scrap, and something to decide by day. It also helps those who hold the safehouse, which is now the
weakest way to spend a night.

## Goals

- A table in the safehouse turns materials into eight useful things.
- Everyone sees at a glance what they can make and what is missing, on a phone as well.
- Materials lie in places where they make sense, so a shortage says where to go.
- Nothing is ever lost or made twice, whatever two players do at once.

**Not in this stage:** recipes to discover, a grid to lay things out in, tools that wear out, taking things apart,
crafting away from the table, other tables, making cures, guns, keys or fuel, saved recipes, new achievements.

**It would be a failure if** the generator stopped because someone unknowingly used up its fuel or scrap, crafting took
the whole day, or a team that crafts could no longer lose.

## Approaches

1. **A table with a list of recipes (chosen).** Quick on a phone, shows what is missing. Nothing to discover.
2. **A grid of 3 x 3 as in Minecraft.** Closer to the name, but slow on a small screen while the day runs out, and shapes have to
   be remembered.
3. **Crafting anywhere from the bag.** Least work, but no table and no reason to come home.

## Materials

Four new ones **(call)**. Each stacks to 10.

| Material  | Found in units of | One pile each day in town | More each day at                     |
| --------- | ----------------- | ------------------------- | ------------------------------------ |
| Cloth     | 2                 | Homes                     | Hospital, school, market             |
| Tape      | 1                 | Garage                    | Hospital, school                     |
| Nails     | 2                 | Garage                    | Market, two at the farms around town |
| Gunpowder | 1                 | Plaza                     | Two at the army base, the bunker     |

- The Highway Stores hold two more piles of any of them. The farms and houses around town also get two more piles of
  scrap and two of wood, because crafting must not take what the night needs. Teams of five or more find double piles, as with other supplies.
- Materials are placed after everything the team needs. When a part of town has no free spot left, they are what is
  left out.

## The table

- It stands at the east wall of the safehouse, opposite the broken wall. The interact button opens it; the
  prompt reads "Use the crafting table".
- The list shows each recipe with what it takes and how much of it there is, counting **the own bag and the stash
  together**. What cannot be made now is greyed out and says what is missing.
- Making something takes 2 seconds, with the progress bar of other work, and can be heard like other work. Walking away or
  going down stops it and costs nothing, because materials are taken only at the end. If a teammate used them up
  meanwhile, nothing is made. **(call)**
- Materials come from the bag first, then from the stash. What was made goes into the bag, and into the stash when there is no
  room. **(call)**
- When a recipe would use scrap or fuel that the generator still needs that day, the list says so, but
  does not forbid it. **(call)**

## Recipes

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

Empty bottles are what is left after drinking water. Cures stay something to be found. **(call)**

## New things

**Spiked bat.** A melee weapon: 62 damage, 2.5 m, 0.7 s between swings, heard from 7 m. Better than a bolo or machete and just
short of the sword. It is only ever made.

**Steel plate.** Holding the interact button for 1.5 seconds at an opening with all three boards up adds 120 health, to at
most 300. The dead have to break the plate before the boards. A new one fits once at least half of the old one is gone. Plates stack to 3.

**Molotov cocktail.** Held in a quick slot like a weapon, and thrown with the attack button. Three stack in a slot.

- It flies in an arc, at most about 14 m far on level ground, and breaks on the ground, a wall or the first zombie. Boards let it through, as
  they do bullets.
- It leaves a fire 2.2 m around for 6 seconds, which does 30 damage a second to every zombie in it. Kills count
  for the thrower. Walls and the floor above the bunker keep it out.
- It harms neither players nor vehicles nor boards, as nothing players do harms their team. **(call)**
- Breaking is heard from 25 m. A second between throws. Passengers can throw, drivers cannot.

## On screen

- The table, the materials, the bat, the bottle and the plate get simple shapes in the present style, also as icons, in
  hands and on the ground.
- A plate shows as metal over the boards. A thrown bottle is seen by everyone, and so is the fire, by flames that give off their
  own colour. No light source is added, because each costs time on every pixel.
- The list scrolls on small screens; every button is as big as those in the bag.

## Numbers that must hold

- One tick stays under 15 ms with 8 players, about 100 zombies and 8 fires. A frame on the plaza with four fires in view may take at
  most 5% longer than without.
- With simple computer players who hold the safehouse in nights 4 and 7, one day of crafting (4 cloth, 2 tape, 4 nails, 2 gunpowder, plus
  a spare 4 scrap, 2 wood, 1 fuel can, 2 bottles) may win at most one night in three more than before, and must not win every night 7.

## Left to the builder

Shapes, sounds, the wording of what is missing, and the exact place of the table, as long as zombies still reach everyone in
the safehouse.

# Survival expansion, stage 4: vehicles

The four vehicles, one key for each and driving that is predicted on the driver's screen were agreed on 23
December 2026. Seats, cargo, ramming, fuel and noise were proposed in the same message and not objected to.
Points marked **(call)** were not discussed and were settled while writing this down.

## Why

On foot, every place is about 30 seconds from the safehouse, so speed alone is no reason to drive. A vehicle
earns its place by what it lets a team do: leave together, bring home far more than bags hold, and get
through the dead instead of around them. It is paid for with fuel the generator also needs, with noise, and
with the search for its key.

## Goals

- A police car, a tricycle, a motorcycle and a sports car stand in town. Each starts only after its key was found.
- Steering answers at once, also on a phone with 200 ms of delay, and the server still decides everything.
- Friends ride along and can shoot from their seats.
- A vehicle never becomes a safe place, and never traps anyone.

**Not in this stage:** crafting, repair kits, more than one of each vehicle, upgrades, traffic, vehicles in the
bunker or in buildings, doors and mirrors that move, running over players.

**It would be a failure if** a night could be waited out in or behind a vehicle, steering lagged or jumped back
on mobile data, a player got stuck in a wall when getting out, or a lost key made a vehicle useless for good.

## Approaches

1. **Predicted by the driver (chosen).** `stepVehicle` in `shared` runs on the driver's device and on the server, as
   `stepMovement` does for walking. The most work, but steering is immediate.
2. **Moved by the server only.** Simple, but every turn of the wheel arrives a round trip late.
3. **A fast walk that looks like a vehicle.** Least work, but it turns on the spot and has no room for passengers.

## The vehicles

| Vehicle    | Seats | On roads | Elsewhere | Health | Trunk, stacks | Heard from | Riders    |
| ---------- | ----- | -------- | --------- | ------ | ------------- | ---------- | --------- |
| Tricycle   | 3     | 9 m/s    | 70%       | 250    | 8             | 40 m       | Exposed   |
| Motorcycle | 2     | 14 m/s   | 80%       | 120    | 2             | 45 m       | Exposed   |
| Police car | 4     | 13 m/s   | 60%       | 500    | 12            | 40 m       | Protected |
| Sports car | 2     | 17 m/s   | 45%       | 300    | 4             | 55 m       | Protected |

For comparison: sprinting is 5.8 m/s and the fastest zombie, a dog, 5.6 m/s in night seven. Only a charge is faster (8 m/s).

- They stand at the plaza (tricycle), beside the market (motorcycle), in front of the municipal hall (police car)
  and near the filling station in the north (sports car). They stay wherever they are left. **(call)**
- All reverse at up to 4 m/s. They accelerate, brake and turn in a curve, never on the spot.

## Keys

- Each vehicle has its own key, an item that takes one slot. All four lie in town from the first day of a match:
  the tricycle's around the plaza, the motorcycle's in the market or the stores, the police car's in the school or the base,
  the sports car's in the hospital or the bunker. **(call)**
- Holding the interact button for 1.5 seconds beside a locked vehicle uses its key up and unlocks it for everyone,
  for the rest of the match. **(call)**
- A key stays where it lies until someone takes it. If one is nowhere to be found in the morning, for example
  because its owner left the match, a new one is laid out. **(call)**

## Getting in and out

- The interact button beside a vehicle gets in: the first one drives, the others take the next free seat. The same button
  gets out, at less than 3 m/s, on the nearest side with room. If there is none, the player stays in. **(call)**
- When the driver's seat is free, a passenger slides over with the jump button. **(call)**
- Riders sit still, look around freely, and can use medicine, food and their bag. Passengers can shoot and
  strike; the driver cannot. **(call)**
- Whoever goes down, dies, or leaves the match falls out beside the vehicle. Someone who only loses the connection keeps the seat;
  without a driver's input the vehicle rolls to a stop.

## Fuel

- A tank holds 90 seconds of a running engine, and an engine runs while someone is in the driver's seat. A can adds 45
  seconds, as it does for the generator. Each vehicle starts with 45. **(call)**
- The driver pours in a can with the reload button while standing still, in 2 seconds, from the own bag or else the
  trunk. **(call)**
- **Nobody can refuel between nightfall and dawn.** The shortest night lasts 150 seconds. A team does not lose when the generator
  stops, so with cans in the trunk it could otherwise drive in circles until morning. **(call)**
- Each day places one more fuel can, at the farms and houses around town. **(call)**

## Trunk

- Behind a vehicle, the interact button opens its trunk in the same panel as the safehouse stash. The trunk has
  room for the number of stacks in the table. The same rules hold: rounds in a gun go in as ammunition.
- It is how fuel gets home: a player carries at most 3 cans, a tricycle 8. The trunk of a locked vehicle is locked too.

## Hitting things

- Above 4 m/s a vehicle hurts the zombies it hits, by 8 (motorcycle), 12 (tricycle, sports car) or 16 (police car) for each m/s. So a police
  car kills walkers outright and needs two or three hits for a brute. The kill counts for the driver.
- Each hit costs the vehicle a twentieth of that kind's health in the table of zombies, at least 4, and some speed: 6% for small ones, half
  for a brute, a carabao or the Mutation.
- Hitting a wall faster than 5 m/s costs 6 health for each m/s above that.
- Players on foot are never hurt. They cannot walk through a vehicle without a driver, except a wreck, nor climb on any; one
  that is being driven passes through them. **(call)**

## The dead and vehicles

- An engine is heard as far as in the table while moving, and half as far while standing.
- Zombies hunt riders as they hunt anyone. On exposed seats their hits land on the rider. Around protected
  seats they land on the vehicle, by the zombie's damage to boards; spores do not get in either.
- At zero health everyone falls out and the vehicle is a wreck. It neither drives nor protects.
- A vehicle in the way of a zombie for more than a second is hit too, by its damage to boards. Parked in front of a door it is
  one more thing to break, and then a wreck to pay for, but never a wall.
- In front of a vehicle, 1 scrap and 1.5 seconds restore 100 health, also to a wreck. **(call)**

## Where they can go

- Not into buildings, not down the ramp, not into the lake: for vehicles every doorway counts as a wall. Everything else
  that stops players stops them.
- On the ground outside roads and the plaza they are slower, as in the table.

## On screen

- Riders see from their seat, and the view turns along with the vehicle. The stick or the movement keys steer, forward and back are
  throttle and brake. The driver's hands are empty on screen.
- On a phone the buttons change: Use becomes Exit and Reload becomes Fuel; Attack, Swap, Jump and Sprint disappear for the driver.
  Passengers keep Attack, Swap and Reload.
- The HUD shows the vehicle's health, fuel and speed while riding.
- The flashlight button turns on the headlights for the driver: a wider, longer beam that takes nothing from the
  batteries while the engine runs, and gives everyone inside away as a flashlight does. **(call)**
- Unlocked vehicles are on the compass, so nobody forgets where the car was left. **(call)**
- Teammates sit in their seats. Engines are heard, higher with speed.

## Speed and traffic

- Four vehicles are sent at most 20 times a second and only when they move.
- The tick keeps its limit of 15 ms with 8 players, about 100 zombies and four vehicles being driven.
- A frame on the plaza may take at most 5% longer than before this stage with one vehicle in view.

## Left to the builder

Acceleration, steering and shapes, as long as the tests pass: each vehicle can follow the roads from where it
stands to the safehouse and to every place, and turn round on every road.

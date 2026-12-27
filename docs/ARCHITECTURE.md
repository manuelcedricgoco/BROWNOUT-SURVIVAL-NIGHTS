# Architecture

```
 Browser (client/)                          Game server (server/)
 +--------------------------+  HTTP + WSS   +-------------------------------+
 | Babylon.js, HUD, controls| <-----------> | Colyseus SurvivalRoom         |
 | Prediction (shared code) |  input /      |   Simulation (20 ticks/s)     |
 | Firebase client SDK      |  room state   | Firebase Admin SDK            |
 +------------+-------------+               +---------------+---------------+
              | sign in, read own data,                     | verify tokens,
              | edit own display name                       | save finished matches
              v                                             v
        +------------------------------------------------------------+
        | Firebase Authentication and Cloud Firestore (Spark plan)   |
        +------------------------------------------------------------+
```

## Principles

- **The server is the authority.** Clients send what a player wants to do. The server decides what
  happened, including movement, hits, damage, pickups and results.
- **Live state stays in memory; results go to Firestore.** A match causes no Firestore writes until
  it ends.
- **One definition of the game.** Balance, the island, message schemas, room state and movement
  live in `shared`, so client and server cannot disagree.

## Packages

### shared

| Folder        | Contents                                                                |
| ------------- | ----------------------------------------------------------------------- |
| `constants/`  | Balance, nights, weapons, zombies, items, places; the land in `island/` |
| `types/`      | Game enums and Firestore document shapes                                |
| `schemas/`    | Zod schemas for client messages, Colyseus schemas for room state        |
| `protocols/`  | Message names and payloads, join error codes, collection names          |
| `simulation/` | Collision, line of sight, movement and which interaction applies        |

`simulation/` is an addition to the originally planned layout. Client prediction is only correct if
it runs exactly the server's code, so that code needs a shared home.

### server

| Folder                                                                                   | Contents                                                                         |
| ---------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------- |
| `rooms/`                                                                                 | `SurvivalRoom` (network adapter), `Simulation` (the game), `World` (shared data) |
| `players/`, `combat/`, `zombies/`, `survival/`, `inventory/`, `objectives/`, `vehicles/` | One system per area                                                              |
| `networking/`                                                                            | Join authentication, room codes, origin checks, retries                          |
| `firebase/`                                                                              | Admin SDK setup and ID token verification                                        |
| `database/`                                                                              | Repositories, result validation, achievements                                    |

`Simulation` knows nothing about networking or Firebase, so tests run whole campaigns directly.

### client

| Folder                             | Contents                                                    |
| ---------------------------------- | ----------------------------------------------------------- |
| `game/`                            | `App` (screens), `GameSession` (one match), settings        |
| `scenes/`, `environment/`          | Babylon.js engine, districts of the island, lighting, items |
| `models/`, `assets/`               | Loading of GLB models and their clips, and the files        |
| `player/`                          | Prediction, interpolation for teammates, spectating         |
| `zombies/`, `combat/`              | Zombie rendering, first-person weapon, fire                 |
| `vehicles/`                        | Drawn poses of vehicles, their shapes and headlights        |
| `controls/`                        | Keyboard and mouse, touch stick and buttons                 |
| `audio/`                           | Sounds generated with Web Audio                             |
| `voice/`                           | Voice chat between browsers: microphone, calls, playback    |
| `inventory/`, `survival/`          | Slot helpers, prompts, objectives, recipes in words         |
| `multiplayer/`, `firebase/`, `ui/` | Rooms, connection monitor, accounts, screens and HUD        |

Babylon.js loads with the first match, which keeps the sign-in page small.

## Joining a match

1. The player signs in with Firebase and the client gets an ID token.
2. The client sends the token in the `Authorization` header of the matchmaking request. It is kept
   out of the WebSocket URL because proxies often log URLs.
3. `SurvivalRoom.onAuth` runs before any room is created. It verifies the token with the Admin SDK
   (signature, expiry, project, revocation), loads the profile and checks the starting night is
   unlocked.
4. Colyseus reserves a seat and the client opens the WebSocket.

The room ID is a six-character code that players share. The host can start once every other connected
player is ready.

## A tick

The simulation advances 20 times a second in fixed 50 ms steps:

1. Apply queued player inputs. A driver's input moves the vehicle, with everyone in it.
2. Let vehicles hit zombies, finish reloads and let fires burn, then resolve interactions: revive, repair, refuel, open and close
   doors, board up, pry, search, pick up, craft.
3. Let zombies sense, decide, move and attack.
4. Update bleeding, hunger, thirst, batteries and the generator.
5. Spawn zombies and advance the phase.
6. Colyseus sends each client only what changed.

**Prediction.** The client applies each input at once with `stepMovement`, keeps it until the server
acknowledges its sequence number, and replays unacknowledged inputs on top of every update. Small
corrections fade out over a few frames.

**Vehicles.** `stepVehicle` is for driving what `stepMovement` is for walking: the server runs it once for each input of
the driver, and `LocalDriver` predicts with it. Riders do not walk; their position is that of their seat. A vehicle's
body is a row of circles along its length, pushed out of `DRIVABLE`, a `StructureSet` in which every doorway and the ramp are closed.
`VehicleSystem` owns seats, keys, fuel, damage and trunks, and `RammingSystem` what happens to zombies on
the way. A driver cannot predict a hit, so its loss of speed is spread over 0.3 seconds. `VehiclePoses` says where
each vehicle is drawn: where the prediction is for the driver, and estimated from the last speed for everyone else. The kinds differ
only in the numbers in `constants/vehicles.ts` and their shapes in `vehicleShapes.ts`.

**Bags.** Each player has a fixed array of 42 slots. `simulation/slots.ts` in `shared` only answers questions about
them, so the server's decisions and the client's display agree. Only `inventory/bag.ts` on the server changes them,
which keeps items from disappearing or existing twice. The weapon in hand is whatever lies in the active quick
slot and is never stored separately.

**Crafting.** `RECIPES` says what the table makes. `simulation/crafting.ts` in `shared` answers what is missing, so the list on
the client and `CraftingSystem` on the server agree. The system checks again on every tick of the work and only moves
items at its end, so two players can use the same stash at once.

**Throwing and fire.** `stepFlight` is for a thrown thing what `stepMovement` is for walking. `ThrowSystem` on the server flies it, puts it on
the ground or breaks it, and makes its noise; `FireSystem` lights the fire of a molotov cocktail and burns zombies. Clients only draw the same flight from one message (`ThrowRenderer`). `landingSpot` keeps a fire on the thrower's side
of the wall it hit. It stops at roofs too, and beside the house whatever hit one comes down. `ZombieSystem.damage` counts kills, also for a thrower who has left.

**Noise.** Everything loud goes through `World.makeNoise(at, reach, by)`; the reaches are in `constants/hearing.ts`. `isHeard` in `simulation/hearing.ts` says whether a
wall or closed door leaves only 60% of it, and `isBlinding` whether the dead see at all: by day they do not, except in the bunker. `CallSystem` has shouts, horns and voices. A browser
measures by itself how loud its player is (`voice/Loudness.ts`) and only says one of three words, so no sound ever reaches the server.

**Zombies.** `senses.ts` answers what a zombie can see and hear, `ZombieBrain` picks its state,
`ZombieMover` walks it there, and `ZombieSystem` applies attacks. Each zombie thinks four times a
second, not every tick. The kinds differ only in the numbers in `constants/zombies.ts`. What makes a
kind special (slowing hits, spores, a charge) are optional numbers in `ZOMBIES`; their
behaviour never depends on a kind's name, only spawning does. `TravelTracker` knows who is walking somewhere, from their
last 5 seconds; `SpawnDirector` lets the horde come from ahead of them and `ZombieBrain` runs for where they will be. On the client, `zombieShapes.ts` describes each body in three parts, and
bodies that use the same part share its mesh.

**Heights.** `floorHeight(point)` gives the ground at every position its one height: 0, or less on the
ramp and in the bunker. Zombies and items are always on it, so their heights are never sent, and paths stay a flat grid. Only players have a height of their own. A
structure has a `base` as well as a height, and rays, sight and reach are tested in three dimensions, so nothing
passes between the levels. `biteHeight` in `constants/climbing.ts` says how high each kind reaches; a test checks that a roof is the only place above that.

**Climbing and roofs.** All of it is part of `stepMovement`, so the client climbs at once and the server computes the same. What can be climbed by hand is `CLIMBABLE`. `ROOFS` in `constants/roofs.ts` has
the shape of every roof that a ladder reaches, and `roofHeight` how high it is at a point; the models and the simple shapes must agree with it, which `client/test/climbing.test.ts` checks. A roof exists only for players, sight,
bullets and what is thrown. `surroundings(state)` leaves out what came down and adds the ladders. `LadderSystem` puts ladders up and takes them back, `RoofSystem` counts the blows from below, and `SurvivalSystem`
measures falls from the highest point since a player last stood. On the client `piecesIn` draws a `ruin` in place of a roof that came down, and `Districts` builds only that part of the town anew.

**Yards.** `constants/island/yards.ts` puts a fence around the back of two of three homes that have room for one, always with a gate, and the path tests cover each of them.

**Building.** Parts stand on squares of 3 m, and the ID of one says where: `simulation/construction.ts` turns it into walls and an `Opening`. So opening, boarding, breaking and the paths of the dead are the code
that every door uses, and `surroundings(state)` adds what is built. `simulation/building.ts` has `spotAhead` (where something goes), `whyNot` (why it may not) and `missingForBuild`; the client draws the outline
with them and the server decides with the same. `BuildingSystem` builds, mends and takes down, always through `place` and `remove`, which also raise `builtVersion`. A house in `HOUSES` is only a list of parts.
On the client `Constructions.ts` draws parts and outline as copies of a few models, and `survival/Building.ts` says what is chosen.

**Trees and scrap.** Every tree and every heap or wreck has an ID that follows from the land (`TREES_BY_ID` and `SALVAGE` in `constants/gathering.ts`). `GatheringSystem` counts strokes and hands out scrap. The room state only
holds what was felled or emptied. A stump stays in the way of the dead exactly where the tree was, so no path changes. `Districts` draws the part of the town around it anew while `FallingTrees` tips the tree over.

**Doors, windows and locks.** `OPENINGS` in `constants/openings.ts` is every door, window and gap of the island, made from the building plans. The room state only
holds those that changed. `surroundings(state)` in `simulation/surroundings.ts` gives the structures as they are right now, for walking, sight, bullets, thrown bottles and
zombies; players and clients predict with the same. `OpeningSystem` opens, breaks and boards up. `LockSystem` decides once per match what is locked and hides every key and code where
nothing else is locked, so no match can be stuck. Vehicles never go indoors, so doors do not exist for them.

**Containers.** `CONTAINERS` lists every cabinet, drawer, freezer, weapon case and crate. `ContainerSystem` fills those of a part of the island when it wakes up, keeps the contents to itself, and
puts them into the room state when someone opens one. `storageAt` in `shared` says which stash, trunk or container a player stands at. On the client, `Fittings` draws all doors, windows, boards,
locks and containers within 75 m as instances of a few models.

**Places.** `PLACES` in `constants/places.ts` says where each place is, what it holds and how many zombies wait
there. `InventorySystem`, `SpawnDirector`, the map and the drawing all read it. `StructureSet` keeps structures in
8 m squares, so nothing is compared with the whole island.

**The island.** `constants/island/` is the only description of the land. `layout.ts` says where towns, places and roads lie; `shape.ts` makes the coast and
the mountains around them; `plans.ts` holds twelve building plans with rooms, `towns.ts` puts them up, and `countryside.ts` fills the land between
with a fixed seed. `heart.ts` gives every start town the same safehouse and plaza: ask `heartOf(state.town)`, never for fixed coordinates.
`regions.ts` divides all item spots into parts, and `LandSystem` fills a part when someone comes near it for the first time that day.

**Zombie paths.** Each destination has a flow field: a search over a 1 m grid, shared by every zombie
going there, so a horde costs about the same as one zombie. A field covers 200 x 200 m around its goal, not the island. An exact field reaches 60 steps from its goal;
zombies further away share fields towards 8 m squares. What has to be broken costs extra steps, more for
steel than for glass, so zombies prefer an open way in and break through when there is none. Only those that hunt break anything; for others a closed door is a wall.
When a door changes, the paths that led through it are outdated and searched again, two in each tick at most.

**Cost.** Eight players and about 100 zombies take 2 to 3 ms of the 50 ms available per tick on a
development PC. A unit test guards this. With 90 zombies around eight players and four doors changing every second, the slowest tick took 16 ms. With 80 parts that players built it took 14 to 16 ms at night, and 2.5 ms in the middle.

## Cheating and abuse

| Attempt                                  | Defence                                                                     |
| ---------------------------------------- | --------------------------------------------------------------------------- |
| Joining without an account               | Token verified on the server before a room exists                           |
| Teleporting or speed hacks               | Clients cannot send positions; inputs are limited to real time              |
| Rapid fire, infinite ammunition          | Cooldowns, magazines and hits are computed on the server                    |
| Malformed or oversized messages          | Zod validation disconnects the sender; 4 KB limit                           |
| Flooding                                 | More than 60 messages a second disconnects the client                       |
| Taking over a dropped player's place     | Reconnecting needs an ID token of the same account                          |
| Faking results or statistics             | Clients never report results, and rules make those documents read-only      |
| Rejoining to heal, revive or restock     | The player's previous state is restored                                     |
| Collecting players' IP addresses         | A browser only answers calls while its own voice chat is on, after a notice |
| Insulting others by voice or by name     | Players block and report each other; blocks hold in every later room        |
| Another website using a player's browser | Origin checked for both HTTP and WebSocket requests                         |

Known limits: a modified client can still see replicated state (wallhack) or aim automatically.
They cannot see codes or what is in closed containers. Neither can falsify saved results directly, and the game is cooperative, so they are accepted for now.

## Disconnects

A dropped player keeps their place for 60 seconds and zombies ignore them meanwhile. The last one connected
keeps it for 5 minutes, because phones easily close a game whose player only went to another app. Until somebody is back the match
stands still, and quick play leads no strangers into it.

The SDK reconnects automatically, and the client proves who it is with a fresh ID token before the server
accepts it as that player again. If the host drops, another connected player becomes host. Whatever ends a visit that the player did not
end, the client goes back by itself (`multiplayer/comeBack.ts`): with the reconnection token, which keeps everything as it was, or else with the
room's code, which restores the player's previous state. Both are in the browser's local storage (`heldSeat.ts`), so opening the page or the app
again also returns to the match. Leaving and logging out forget them.

The newest connection of an account counts. When it joins a room it is in already, the old connection is closed and the player goes on where they
were: that one is often dead without the server knowing yet. The same holds for a reconnection: Android phones cut off a game a few seconds after it
went to the background, and only the phone knows (`hasReservedSeat` in `SurvivalRoom`). A page whose place was taken must not come back by itself, or two open pages would
take it from each other for ever (`describeLeave`). For the same reason a page only goes back while somebody looks at it (`untilSeen`).

The hosted server stands behind Cloudflare, which changes two things that work differently on one's own computer. It does not pass on
that the server closed a connection: the page would take the silence for a bad network. The server therefore says the code in a message first
(`end` in `SurvivalRoom`), and the page closes its side itself (`obeyEnding`). And it replaces answers with status 520 to 526, which Colyseus
uses when a room is gone or full, so `standardHttpStatus` in `app.ts` turns those into ordinary ones. The body still has the code.

Losing Wi-Fi does not close a WebSocket; it just goes quiet. `ConnectionMonitor` warns after about 5
seconds of silence, ends the connection after 9 so that reconnecting starts, and gives up on attempts
that hang. After a phone was locked or showed another app it ends it after 4. When the player looks at the
game again, a hanging attempt starts over at once. Always end a dead connection with `dropConnection`: a plain `close()` first waits
for an answer that never comes, for a minute or more.

When everyone leaves, or the server shuts down, a match that reached
nightfall is saved as `abandoned`. A stopping server freezes its matches first: players are disconnected one
by one, and the last to go may be down, which must not count as a defeat.

## Accounts and safety

- **Blocks and reports** are kept by `Safety` in `server/src/players`, which knows people by their account. Leaving and coming back therefore changes nothing. It is loaded with
  the profile when somebody joins, and nothing is read during a match.
- **Names of other players** are only shown through `shownName` in `client/src/multiplayer/blocking.ts`.
- **Deleting an account** is done by the server, over HTTP and not in a room: `server/src/networking/deleteAccount.ts`. See [DATABASE.md](DATABASE.md#deleting-an-account).
- **The terms** are accepted once on every device (`client/src/game/terms.ts`), when an account is made or after the next login.

The [design](superpowers/specs/2026-12-26-accounts-and-safety-design.md) says why it is done this way.

## Voice chat

Sound goes straight from browser to browser with WebRTC, encrypted, and is never stored. The server only passes on the
messages that set up a call; see [API.md](API.md#voice-chat).

- **Only the player switches it.** `VoiceChat` belongs to the match and knows nothing about menus, weapons or nights, so
  they cannot switch it. It runs on a timer, not in the render loop, which stops while the page is hidden.
- **The dead hear the microphone,** but only while it is on and open, and a switch in the menu turns that off without touching the microphone.
- **Both switches are off at first** and are kept in the browser (`brownout.voice`). Nobody is called before the player has read
  that others in the room could see their IP address, which is how direct calls work. Quick play can bring strangers together.
- **A call has sound both ways from the start.** Switching the microphone only replaces what is sent, so no new
  negotiation is needed. The microphone is sent only to teammates who listen, and the device is closed when it is off.
- **A choice stays on when something fails.** The button turns yellow, a warning says why, and "Try again" opens the
  microphone or calls again. After a reload the browser may have to ask for permission; that only happens
  when the player presses the button.
- **Calls mend themselves.** They do not depend on the connection to the server, and a failed one is repeated after 1.5 to 20 seconds.
- **No relay.** Google's free STUN server tells a browser its own address, and never gets any sound. Networks that forbid direct connections,
  such as some mobile providers and offices, would need a TURN relay, which costs money. The players then see a warning with the
  teammate's name.

In a full room everyone sends their voice up to seven times, about 25 kbit/s each while they speak.

## Hosting

| Part   | Where                  | Why                                                         |
| ------ | ---------------------- | ----------------------------------------------------------- |
| Client | Vercel (`vercel.json`) | Static files. The headers include a Content Security Policy |
| Server | Render (`render.yaml`) | One long-running Node.js process that accepts WebSockets    |
| Data   | Firebase Spark plan    | The only database and login provider                        |

Free servers sleep when idle, so `App` requests `/health` when the page opens, and the menu explains a join
that takes longer than 5 seconds. `loadConfig` and `checkServerUrl` stop at settings that could not work,
such as an origin with a path or `ws://` on an HTTPS page, and say which one it is. See
[DEPLOYMENT.md](DEPLOYMENT.md) for the limits.

## Rendering

Everything is a cubic model made in Blender, and nearly all of them share one picture and one material.
`ModelLibrary` downloads them when the match starts. Until then, or when that fails, simple shapes made in code by
`MeshSketch` take their place. [ASSETS.md](ASSETS.md) describes the models and how scripts make them. `townPieces` lists what
stands where, and `townModels` merges the models of each district into one mesh. Items and weapons are instances.
`InfectedCrowd` and `SurvivorCrowd` draw all bodies of one kind together: they write the poses into one texture on every
frame, so movements flow into each other. `Sky` is a dome in the colour of the fog at the horizon. `ItemIcons` paints the
pictures in the bag from the same models. WebGL is enough; WebGPU is not used. Only the flashlight and a
few lamps are real lights; street lamps and fires just glow. Every character has a soft spot of shadow, all in one
draw call. The island is drawn in
districts of 40 m and squares of ground of 80 m. `Districts` builds them a little on every frame when they come within the view distance plus 40 m, and drops them
80 m beyond it, so driving never waits for them. The ground's pictures are painted in the browser by `groundPicture`, and the map by `mapPicture`,
from the same data in `shared`. Under the ground
the sky's light fades within half a second, and only the bunker's own red lamps and flashlights are left.

| Level  | View distance | Sun shadows            | Plants      | Lamps light up | Particles |
| ------ | ------------- | ---------------------- | ----------- | -------------- | --------- |
| Low    | 75 m          | No                     | No          | No             | 12        |
| Medium | 115 m         | No                     | Within 55 m | Yes            | 40        |
| High   | 180 m         | 1024 px, 512 on phones | All         | Yes            | 90        |

Phones get 60% of the particles and at most 1.5 pixels per CSS pixel. The numbers are in
`scenes/graphics.ts`. Fog always reaches full strength at the view distance, so nothing pops up.

Automatic starts at a level guessed from the device. `FrameMonitor` measures every two seconds, and
below 34 fps `AdaptiveQuality` lowers first the resolution and then the level. "Show frame rate" in the
pause menu displays the measurements.

## Controls and layout

`Controls` holds what the player is asking for; `DesktopControls` and `TouchControls` fill it in.
`GameSession` starts with the one that suits the device and switches when the other kind of pointer is
used, so laptops with a touchscreen work both ways.

**Tapping things.** `TapWatch` tells a tap from a finger that looks around, `pointedAt` in `survival/pointing.ts` finds what it was on, and `Errand` holds the interact button for as long as that takes.
The input then carries a `Target`, and `findInteraction` looks only at that thing, wherever the player faces. The server checks reach and sight as ever, so a target allows nothing that the button does not.

The instructions are data in `survival/guide.ts`, drawn by `ui/GuidePanel.ts`. `guideSeen` in the settings of the device keeps them from opening again.

The HUD is sized in `em` from one font size that grows with the screen. Touch buttons are multiples of
`--tb` in `ui/styles.css`, which includes the player's button size. `data-mode` on the game container
(`panel`, `alive`, `downed` or `dead`) decides which buttons are visible.

Buttons show a sign from `ui/icons.ts` and carry their words in `aria-label` and `title`. `ui/ItemPicture.ts` shows an item as
`ItemIcons` painted it. `survival/prompts.ts` gives prompts as steps (key, hold, words) with the item they are about, and `Hud` draws them.
`ui/mapMarks.ts` works out everything on the map, with where the player is, the line ahead and the way they came. `MapPanel` records that way also
while it is closed. The voice switches live in the pause menu; only the notice that asks for consent also appears over the match.

## Known limits

- **One server process.** Rooms live in that process, so restarting it ends running matches.
  Scaling to several processes needs Colyseus' Redis driver and presence. On a free host the process can be
  restarted at any time.
- **No lag compensation.** Shots are tested against current zombie positions. Fast runners may need a
  slight lead on slow connections. Colyseus provides `Rewind` if this becomes a problem.
- **Full screen on iPhone.** Safari does not offer it to web pages, and it cannot turn the screen
  sideways for the player, who has to turn the phone.
- **No browser turns the screen by itself.** It takes a tap, so `ui/TurnScreen.ts` covers the page while a phone is held upright and
  asks for one. Only where that fails, for example inside a chat app, does it offer to play upright, so the styles for
  that still have to work.

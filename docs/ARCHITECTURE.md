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
- **One definition of the game.** Balance, the town layout, message schemas, room state and movement
  live in `shared`, so client and server cannot disagree.

## Packages

### shared

| Folder        | Contents                                                         |
| ------------- | ---------------------------------------------------------------- |
| `constants/`  | Balance, nights, weapons, zombies, items, town layout and places |
| `types/`      | Game enums and Firestore document shapes                         |
| `schemas/`    | Zod schemas for client messages, Colyseus schemas for room state |
| `protocols/`  | Message names and payloads, join error codes, collection names   |
| `simulation/` | Collision, line of sight, movement and which interaction applies |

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

| Folder                             | Contents                                                 |
| ---------------------------------- | -------------------------------------------------------- |
| `game/`                            | `App` (screens), `GameSession` (one match), settings     |
| `scenes/`, `environment/`          | Babylon.js engine, town, lighting, items                 |
| `models/`, `assets/`               | Loading of GLB models and their clips, and the files     |
| `player/`                          | Prediction, interpolation for teammates, spectating      |
| `zombies/`, `combat/`              | Zombie rendering, first-person weapon, fire              |
| `vehicles/`                        | Drawn poses of vehicles, their shapes and headlights     |
| `controls/`                        | Keyboard and mouse, touch stick and buttons              |
| `audio/`                           | Sounds generated with Web Audio                          |
| `voice/`                           | Voice chat between browsers: microphone, calls, playback |
| `inventory/`, `survival/`          | Slot helpers, prompts, objectives, recipes in words      |
| `multiplayer/`, `firebase/`, `ui/` | Rooms, connection monitor, accounts, screens and HUD     |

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
2. Let vehicles hit zombies, finish reloads and let fires burn, then resolve interactions: revive, repair, refuel, board up,
   pick up, craft.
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

**Fire.** `stepFlight` is for a thrown bottle what `stepMovement` is for walking. `FireSystem` on the server flies it, lights the fire
and burns zombies; clients only draw the same flight from one message. `landingSpot` keeps a fire on the thrower's side
of the wall it hit. Roofs over the rooms one can enter exist only for bottles, in `throwing.ts`. `ZombieSystem.damage` counts kills, also for a thrower who has left.

**Zombies.** `senses.ts` answers what a zombie can see and hear, `ZombieBrain` picks its state,
`ZombieMover` walks it there, and `ZombieSystem` applies attacks. Each zombie thinks four times a
second, not every tick. The kinds differ only in the numbers in `constants/zombies.ts`. What makes a
kind special (slowing hits, spores, a charge) are optional numbers in `ZOMBIES`; their
behaviour never depends on a kind's name, only spawning does. `TravelTracker` knows who is walking somewhere, from their
last 5 seconds; `SpawnDirector` lets the horde come from ahead of them and `ZombieBrain` runs for where they will be. On the client, `zombieShapes.ts` describes each body in three parts, and
bodies that use the same part share its mesh.

**Heights.** `floorHeight(point)` gives every position its one height: 0, or less on the
ramp and in the bunker. Heights of zombies and items are therefore never sent, and paths stay a flat grid. A
structure has a `base` as well as a height, and rays, sight and reach are tested in three dimensions, so nothing
passes between the levels.

**Places.** `PLACES` in `constants/places.ts` says where each place is, what it holds and how many zombies wait
there. `InventorySystem`, `SpawnDirector`, the compass and the drawing all read it. `StructureSet` keeps structures in
8 m squares, so nothing is compared with the whole town.

**Zombie paths.** Each destination has a flow field: a search over a 1 m grid, shared by every zombie
going there, so a horde costs about the same as one zombie. An exact field reaches 60 steps from its goal;
zombies further away share fields towards 8 m squares. Standing barricades cost extra steps, so
zombies prefer an open way in and break through when there is none.

**Cost.** Eight players and about 100 zombies take 2 to 3 ms of the 50 ms available per tick on a
development PC. A unit test guards this.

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
| Another website using a player's browser | Origin checked for both HTTP and WebSocket requests                         |

Known limits: a modified client can still see replicated state (wallhack) or aim automatically.
Neither can falsify saved results directly, and the game is cooperative, so they are accepted for now.

## Disconnects

A dropped player keeps their place for 30 seconds and zombies ignore them meanwhile. The SDK
reconnects automatically, and the client proves who it is with a fresh ID token before the server
accepts it as that player again. Reloading the page also returns to the match: the tab keeps its reconnection
token in session storage. Logging out leaves the match first, also when it happens in another tab. If the host drops, another connected player becomes host.

Losing Wi-Fi does not close a WebSocket; it just goes quiet. `ConnectionMonitor` warns after about 5
seconds of silence, closes the connection after 9 so that reconnecting starts, and gives up on attempts
that hang. `ConnectionNotice` shows the warning and how long the place is still held.

A player who returns after that joins with the room code and gets their previous state back.

When everyone leaves, or the server shuts down, a match that reached
nightfall is saved as `abandoned`. A stopping server freezes its matches first: players are disconnected one
by one, and the last to go may be down, which must not count as a defeat.

## Voice chat

Sound goes straight from browser to browser with WebRTC, encrypted, and is never stored. The server only passes on the
messages that set up a call; see [API.md](API.md#voice-chat).

- **Only the player switches it.** `VoiceChat` belongs to the match and knows nothing about menus, weapons or nights, so
  they cannot switch it. It runs on a timer, not in the render loop, which stops while the page is hidden.
- **Both switches are off at first** and are kept in the browser (`brownout.voice`). Nobody is called before the player has read
  that others in the room could see their IP address, which is how direct calls work. Quick play can bring strangers together.
- **A call has sound both ways from the start.** Switching the microphone only replaces what is sent, so no new
  negotiation is needed. The microphone is sent only to teammates who listen, and the device is closed when it is off.
  Push-to-talk keeps it ready for 15 seconds, silent.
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
draw call. The town is drawn in districts, and those beyond the view distance are switched off. Under the ground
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

The HUD is sized in `em` from one font size that grows with the screen. Touch buttons are multiples of
`--tb` in `ui/styles.css`, which includes the player's button size. `data-mode` on the game container
(`panel`, `alive`, `downed` or `dead`) decides which buttons are visible.

## Known limits

- **One server process.** Rooms live in that process, so restarting it ends running matches.
  Scaling to several processes needs Colyseus' Redis driver and presence. On a free host the process can be
  restarted at any time.
- **No lag compensation.** Shots are tested against current zombie positions. Fast runners may need a
  slight lead on slow connections. Colyseus provides `Rewind` if this becomes a problem.
- **Full screen on iPhone.** Safari does not offer it to web pages, and it cannot turn the screen
  sideways for the player. Android browsers do both when the match starts.

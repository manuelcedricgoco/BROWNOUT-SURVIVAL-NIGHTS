# BROWNOUT: SURVIVAL NIGHTS

> When the lights go out, the dead come alive.

**Play:** <https://brownout-nights.vercel.app>. The free server sleeps when idle, so the first visit can take a
minute.

A cooperative first-person zombie survival horror game that runs in PC and Android browsers. Up to
eight players choose one of six towns on a fictional Philippine island and hold it through
seven increasingly difficult nights.

**Status:** playable. Lobbies with room codes and a choice of town, an island of 880 x 1240 m with seven towns and 23 special places,
doors that open, break and lock, containers to search, yards, ladders and roofs to climb, trees to fell, scrap to collect, houses to build, four vehicles with keys and trunks, scavenging, a shared stash, a crafting table, barricades, the generator, nine kinds of zombies, the seven-night campaign and
saved progress all work. Everything on the island is a [cubic model made in Blender](docs/ASSETS.md). Sounds are generated; balance still needs playtesting,
and it has not been played on a physical Android phone yet, only with emulated touch. See the
[roadmap](docs/GDD.md#roadmap).

## Run it locally

You need [Node.js](https://nodejs.org) 22.13 to 26 (24 LTS recommended) and Java 21 or newer
for the Firebase emulators. You do **not** need a Firebase account.

```bash
npm install
```

Create your local settings.

PowerShell:

```powershell
Copy-Item server/.env.example server/.env
Copy-Item client/.env.example client/.env.local
```

macOS, Linux or Git Bash:

```bash
cp server/.env.example server/.env
cp client/.env.example client/.env.local
```

Then use two terminals:

```bash
npm run emulators   # terminal 1: Firebase Auth and Firestore on your computer
npm run dev         # terminal 2: game server and client
```

Open <http://localhost:5173>, create an account with any email address, and choose a name. To try
multiplayer, open a second browser profile or a private window and join with the room code.

Emulator accounts and progress disappear when the emulators stop. To keep them, or to test on a
phone, connect a [real Firebase project](docs/DEPLOYMENT.md#1-create-the-firebase-project).

## Controls

| Action                                                                        | PC                 | Android                                 |
| ----------------------------------------------------------------------------- | ------------------ | --------------------------------------- |
| Move                                                                          | WASD or arrow keys | Left stick                              |
| Sprint                                                                        | Shift              | Tap Sprint, or push well past the stick |
| Look                                                                          | Mouse              | Drag anywhere else, or on Attack        |
| Attack, or throw a molotov cocktail                                           | Left mouse button  | Attack                                  |
| Take something in hand to throw, or put it away                               | T                  | Throw                                   |
| Shout to teammates; the dead hear it too                                      | C                  | Shout                                   |
| Horn, at the wheel                                                            | Left mouse button  | Horn                                    |
| Jump; hold it to climb a fence, a crate or a wreck                            | Space              | Jump                                    |
| Put up a ladder, take it down; walk against it                                | Hold E; E          | Hold Use; Use                           |
| Fell a tree, with a blade in hand                                             | Left mouse button  | Attack                                  |
| Choose what to build, or stop building                                        | B                  | Build in the bag; Stop                  |
| Build it; turn it                                                             | Hold E; R          | Hold Build; Turn                        |
| Use what you point at: a door, an item, a cabinet, a vehicle, a teammate      | Left mouse button  | Tap it                                  |
| Pick up; hold to repair, refuel, board up, revive, take scrap or fill bottles | E                  | Use                                     |
| Use the crafting table                                                        | E                  | Use                                     |
| Unlock a vehicle, get in, open its trunk; get out                             | E                  | Use; Exit                               |
| Drive: throttle, brake and steer                                              | WASD or arrow keys | Left stick                              |
| Refuel, at the wheel of a standing vehicle by day                             | R                  | Fuel                                    |
| Take the wheel when nobody drives                                             | Space              | Drive                                   |
| Reload                                                                        | R                  | Reload                                  |
| Flashlight, or headlights while driving                                       | F                  | Light                                   |
| Bag, and the stash or trunk when next to it                                   | Tab or I           | Bag                                     |
| Map of the island                                                             | G                  | Map                                     |
| Use a quick slot: weapon, food, medicine, clothing                            | 1 to 6             | Tap the slot                            |
| Best medicine / batteries                                                     | H / L              | From the bag                            |
| Watch another teammate when dead                                              | Left mouse button  | Attack                                  |
| Next weapon                                                                   | Q                  | Swap                                    |
| Voice chat: microphone / speaker on or off                                    | M / N              | The two switches in the menu            |
| Release the mouse and open the menu                                           | Esc                | Menu                                    |

Before your first match "How to play" opens by itself. It is also behind the question mark in the lobby and in the menu.
The menu shows the room code during a match, so whoever left can come back with it.

On a phone the whole site is played sideways. Held upright it only shows "Tap to turn": one tap goes full screen and turns the
screen on Android, and on an iPhone you turn the phone yourself. Added to the home screen on Android, the game opens sideways without a tap. The
button size, look speed, graphics level and a frame rate display are in the menu.

Voice chat is off until you switch it on, and then stays on in every menu, through the night and on your next visit. It goes
straight from browser to browser, so others in the room could find out your IP address; nothing is recorded.
The dead hear your microphone too. Your browser only tells the server whether you are quiet, talking or shouting, and the menu has a switch for it.

Without a connection the game shows a warning and goes back into the match by itself once it can. Closing the page or the app by accident does not lose the
match either: open it again. If everyone is away, the match waits for 5 minutes.

## Commands

| Command                           | What it does                                                        |
| --------------------------------- | ------------------------------------------------------------------- |
| `npm run dev`                     | Runs the server and client, reloading on changes                    |
| `npm run emulators`               | Runs the local Firebase emulators (UI at <http://127.0.0.1:4000>)   |
| `npm run build`                   | Builds every package for production                                 |
| `npm start`                       | Runs the built game server                                          |
| `npm run typecheck`               | Type-checks every package                                           |
| `npm run lint` / `npm run format` | Runs ESLint / Prettier                                              |
| `npm test`                        | Runs the unit tests                                                 |
| `npm run test:emulator`           | Tests the security rules and the whole server against the emulators |
| `npm run deploy:rules`            | Publishes Firestore rules and indexes to your Firebase project      |

`npm run dev` uses whatever `server/.env` and `client/.env.local` point to. If they name a real
Firebase project, matches are saved there.

Stop `npm run emulators` before `npm run test:emulator`, because both use the same ports.
If a port is still reported as taken afterwards, a leftover emulator `java` process is holding it; end it
in Task Manager.

## Put it online

The client runs on Vercel (`vercel.json`), the game server on any Node.js host with WebSockets
(`render.yaml` for Render), and accounts and progress on Firebase's free plan. Free server plans sleep when
idle and can restart during a match, so use them for testing with friends. The
[deployment guide](docs/DEPLOYMENT.md) covers every step, the limits and
[troubleshooting](docs/DEPLOYMENT.md#troubleshooting).

Never commit `server/.env`, `client/.env.local` or a Firebase service-account key.

## Documentation

- [Game design](docs/GDD.md)
- [Architecture](docs/ARCHITECTURE.md)
- [Database and security rules](docs/DATABASE.md)
- [Network protocol](docs/API.md)
- [Firebase setup and deployment](docs/DEPLOYMENT.md)

## Layout

```
client/    Babylon.js game, screens, controls and Firebase client
server/    Colyseus rooms, authoritative simulation and Firebase Admin
shared/    Constants, types, message schemas, room state and shared simulation
firebase/  Firestore rules, indexes and rules tests
docs/      Documentation
```

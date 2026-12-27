# BROWNOUT: SURVIVAL NIGHTS

Cooperative first-person zombie survival for PC and Android browsers. npm workspaces: `shared`,
`server` (Node.js, Colyseus), `client` (Vite, Babylon.js). Start with `docs/ARCHITECTURE.md`.

## Commands

- `npm run dev` with `npm run emulators` in a second terminal
- `npm run typecheck && npm run lint && npm test` before finishing any change
- Deployment: client on Vercel (`vercel.json`), server on Render (`render.yaml`); see `docs/DEPLOYMENT.md`.
  Deploy, publish rules or change Firebase billing only when the user asks.
- `npm run test:emulator` after touching rules, auth, rooms or `server/src/database` (needs Java 21+;
  stop `npm run emulators` first)

## Rules that must hold

- **The server decides.** Clients send intent (`input`, `attack` angles), never positions, damage,
  kills or results. New messages need a Zod schema in `shared/src/schemas/messages.ts`.
- **Firebase is the only database and authentication provider.** Stay within the free Spark plan:
  no Cloud Functions, no paid services.
- **Firestore holds persistent data only**, written once per match. Movement, combat and room state
  stay in Colyseus memory.
- **Players cannot write their own stats, progress, achievements or match history.** Only the
  server writes them, through `MatchRepository`, after `validateMatchResult`.
- **No admin credentials in `client/` or in git.** `firebase-admin` is server-only; ESLint enforces it.
- **Never replicate a Firebase UID** or other private data in room state or broadcasts.
- `stepMovement`, `stepVehicle` and `stepFlight` run on both client and server. Keep them deterministic: no clocks or randomness.
- Never spread a Colyseus state object (`{ ...player }`): its fields live on the prototype, so the copy
  has none of them. Name the fields you need.

## Conventions

- Imports in `shared` and `server` end in `.js`; `client` imports have no extension.
- The server imports `@brownout/shared` from its `dist`. Run `npm run build:shared` if types look stale
  (`npm run dev` rebuilds it automatically).
- Game rules go in a system under `server/src/<area>/` and are tested through `Simulation`, without a
  network. `SurvivalRoom` only connects clients to it.
- Zombie kinds differ only in `shared/src/constants/zombies.ts`. Behaviour belongs in `ZombieBrain`,
  what they notice in `senses.ts`.
- Vehicles differ only in `VEHICLES` in `shared/src/constants/vehicles.ts` and in their drawing. Riders do not walk: their
  position is their seat's, so move them only through `VehicleSystem`.
- Recipes are data in `RECIPES` in `shared/src/constants/recipes.ts`; `missingFor` decides what can be made, for the server and the list alike.
- Whatever is loud goes through `World.makeNoise` with a reach from `NOISE` in `shared/src/constants/hearing.ts`. By day zombies are blind (`isBlinding`), so a test that needs to be seen
  uses `darken(simulation)` from `garage.ts`. The microphone only ever sends one of three words, never a level or sound.
- Every door, window and gap is in `OPENINGS` (`shared/src/constants/openings.ts`), every cabinet or crate in `CONTAINERS`. The room state holds only what changed: read it with `openingAt`, and
  use `surroundings(state)` for walking, sight and flight, never `STRUCTURES` alone. Codes nobody found and the contents of closed containers stay on the server.
- Doors, windows, boards, containers, locks and ladders are drawn only by `client/src/environment/Fittings.ts`, walls and roofs that players built only by `Constructions.ts`.
- `findInteraction` in `shared` decides what the interact button does. The server acts on it and the
  client shows its prompt, so change it there. A tap or click on a thing sends it as `target` (`Target`); what can be tapped is found in `client/src/survival/pointing.ts`, and `Errand` holds the button for it.
- `client/src/survival/guide.ts` tells new players how things are done. Keep it true when a control or a recipe changes.
- Balance numbers live in `shared/src/constants/`. Bump `PROTOCOL_VERSION` for incompatible changes
  to messages, room state or shared simulation.
- The display name rule exists in both `shared/src/schemas/messages.ts` and `firebase/firestore.rules`.
- The ground has one height at every position, from `floorHeight` in `shared`, and zombies and items are always on it: never send their heights. Only players have one of their own. Never place something to
  walk on above something else, except roofs, which exist only for players, sight and what flies.
- What can be climbed is `CLIMBABLE` in `shared/src/constants/climbing.ts`. A roof is `ROOFS` (`roofs.ts`) and has to look as `roofHeight` says, as a model and as a simple shape: `client/test/climbing.test.ts` checks it.
  Nothing taller than a step stands on one, because people would walk through it. Nothing but a roof may be higher than zombies reach (`biteHeight`).
- The land is only described in `shared/src/constants/island/`: `layout.ts` (towns, places, roads), `shape.ts` (coast, mountains), `plans.ts` (buildings with rooms),
  `towns.ts`. A match begins in one of six towns: use `heartOf(state.town)` for the safehouse and the generator, never fixed coordinates.
- Nothing is built, painted or stocked for the whole island at once: the client goes through `Districts`, the server through `LandSystem`.
- What players build is in `shared/src/constants/building.ts`: parts on squares of 3 m whose ID says where they stand, and houses as lists of parts. `spotAhead` and `whyNot` decide where one goes, for the
  outline and the server alike. Change `built` only through `BuildingSystem.place` and `remove`, never directly. No built house may be a place to wait out a night.
- Trees, heaps and wrecks have IDs that follow from the land (`gathering.ts`). The state holds only what was felled or emptied, and a stump blocks the dead where its tree did.
- The special places, their finds and their residents are in `shared/src/constants/places.ts`; `shared/test/places.test.ts` and
  `server/test/paths.test.ts` check that everything placed there can be reached.
- Models and textures in `client/src/assets` are made by `npm run assets -- <name>` from `assets-src/blender`; change the script, not
  the file. The look is cubic, only vehicles have rounded edges, with one picture (`blocks.webp`) for every model; `assets-src/realistic` is an archive.
  A model is optional: the simple shapes it replaces must stay as a fallback. What stands in the town is listed in
  `client/src/environment/townPieces.ts`; run `npm run assets` after a change there. See `docs/ASSETS.md`, and keep its
  list of missing models honest.
- Graphics levels live in `client/src/scenes/graphics.ts`. Never set `renderListPredicate` on a shadow map:
  it makes Babylon rebuild every shader on every frame.
- Both `vercel.json` and `firebase.json` carry the Content Security Policy. A new outside service needs an
  entry in both.
- `client/test` has its own `tsconfig.json` with Node types. Its tests use the server only through `server/test/garage.js`.
- Emulator tests share `server/test/emulator/helpers.ts`. `match.test.ts` plays one match in order, so its tests
  depend on each other.
- The newest connection of an account wins its place in a room. End a dead connection only with `dropConnection`, never `room.connection.close()`: that one waits for an answer that never comes.
  On the server, end one only with `end` in `SurvivalRoom`, never `client.leave()` alone: the host's proxy keeps back that a connection was closed.
  Which endings bring a player back by themselves is decided in `describeLeave` (`client/src/multiplayer/NetworkClient.ts`).
- All icons are made from `assets-src/icon/icon.webp` by `npm run icons`; change the picture or the script, not the files.
- Touch button sizes and positions are in `--tb` units in `client/src/ui/styles.css`.
- Voice chat (`client/src/voice`) goes from browser to browser. Only the player's own buttons may switch it: never touch it from game
  or menu code. The server only passes signals on where `shareVoice` allows it, and nothing connects before the player agreed.
- Show the name of another player only through `shownName` (`client/src/multiplayer/blocking.ts`): it hides those of blocked players. `reports` and `blocks` are for the server only.
- Whatever is stored about a player has to be deleted by `AccountRepository` and named in `client/public/privacy.html`. Changed terms need a new `TERMS_VERSION`.
- The screen stays free of words: buttons show an icon from `client/src/ui/icons.ts` with their words in `aria-label`, items are shown with `ItemPicture`, and only the map names places and directions.
- `android/` is only a shell around the live site. Only its test version has code, in `src/debug`, which writes down how a start went. `client/test/app.test.ts` keeps it, the manifest and `assetlinks.json` in agreement.
- Use `el()` from `client/src/ui/dom.ts`; it sets text safely. Never use `innerHTML`.
- Stay on TypeScript 6.0 until `typescript-eslint` supports 7.

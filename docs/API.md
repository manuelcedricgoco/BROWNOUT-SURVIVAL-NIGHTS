# Network protocol

Clients use [`@colyseus/sdk`](https://docs.colyseus.io). Message names and payload types are in
`shared/src/protocols/messages.ts`, validation in `shared/src/schemas/messages.ts`.

## HTTP

| Route                  | Purpose                                                                                  |
| ---------------------- | ---------------------------------------------------------------------------------------- |
| `GET /health`          | Returns `{"status":"ok"}`. For hosting health checks and to wake a sleeping host.        |
| `POST /matchmake/*`    | Used by the Colyseus SDK. Needs `Authorization: Bearer <Firebase ID token>`.             |
| `POST /account/delete` | Deletes the account of the ID token in the same header, with everything stored about it. |

Deleting an account answers 204 when it is done, 401 without a valid token, 403 when the login behind the token is older than five
minutes, and 503 when Firebase could not be reached. The client therefore asks for the password first, which gives it a fresh login.
Whatever fails half-way can be repeated, because the login itself is deleted last.

## Joining

There is one room type, `survival`. Build options with `buildJoinOptions()`, which adds the protocol
version.

| Option            | Type    | Notes                                      |
| ----------------- | ------- | ------------------------------------------ |
| `protocolVersion` | number  | Must equal the server's `PROTOCOL_VERSION` |
| `startNight`      | 1 to 7  | Must be unlocked by the player             |
| `isPrivate`       | boolean | Private rooms are joined by code only      |

| SDK call                            | Use                                               |
| ----------------------------------- | ------------------------------------------------- |
| `joinOrCreate('survival', options)` | Quick play with others starting on the same night |
| `create('survival', options)`       | New room                                          |
| `joinById(code, options)`           | Join with a code, in capitals                     |
| `reconnect(token)`                  | Return to a place that is still held              |

The room ID is the room code: six characters without the easily confused 0, 1, I and O. `reconnect`
takes `room.reconnectionToken`, which changes with every connection. The SDK sets the new one just
after `onReconnect`, not before.

A place is held for 60 seconds after a drop, or 5 minutes if nobody else is connected. After that
`joinById` with the room's code still works and restores the player's state.

A reconnection token only names a place. Whoever comes back must send `authenticate` with an ID token
of the same account within 10 seconds. Until then the player stays marked as disconnected and every
other message is ignored. No token, or another account's, ends the visit with code 4401.

| Error code | Meaning                                         |
| ---------- | ----------------------------------------------- |
| 4401       | Missing, invalid, expired or revoked token      |
| 4403       | No profile yet, or the starting night is locked |
| 4409       | A newer connection of this account took over    |
| 4422       | Invalid options                                 |
| 4426       | The client is out of date                       |
| 4503       | Firebase could not be reached                   |

These codes are in the response body; the HTTP status is 500. Colyseus itself uses 520 to 529, mostly for rooms
that are full or gone. The client treats 500 to 504 without such a body as a host whose server is not ready.

## Client to server

| Message            | Payload                                                              | Notes                                                                                                                    |
| ------------------ | -------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------ |
| `input`            | `{ seq, moveX, moveZ, yaw, pitch, sprint, jump, interact, target? }` | One per 50 ms tick, `seq` increasing. `target` is `{ kind, id }` of what was tapped, and `interact` then means only that |
| `attack`           | `{ yaw, pitch }`                                                     | Uses the weapon in hand, or throws what is ready                                                                         |
| `readyThrow`       | `{ slot }`                                                           | Takes one piece in hand to throw; `null` puts it away                                                                    |
| `shout`            | none                                                                 | Every 3 seconds, also when down                                                                                          |
| `horn`             | `{ on }`                                                             | From the driver, when the button goes down or up                                                                         |
| `voiceLevel`       | `{ level }`                                                          | `quiet`, `talking` or `shouting`, only when it changes                                                                   |
| `reload`           | none                                                                 | A driver pours fuel into the tank instead                                                                                |
| `useSlot`          | `{ slot }`                                                           | Holds, consumes or puts on what is in it                                                                                 |
| `moveSlot`         | `{ from, to }`                                                       | Stacks onto the same item, or trades places                                                                              |
| `dropSlot`         | `{ slot }`                                                           | Leaves one bundle on the ground                                                                                          |
| `storeSlot`        | `{ slot }`                                                           | The whole slot, at the stash, a trunk or an open container                                                               |
| `takeItem`         | `{ item }`                                                           | One bundle, from the same places                                                                                         |
| `takeAll`          | none                                                                 | Whatever fits, from a trunk or an open container                                                                         |
| `enterPin`         | `{ code }`                                                           | Four digits, at the keypad one stands at                                                                                 |
| `takeOff`          | `{ place }`                                                          | `vest` or `clothing`, into a free slot                                                                                   |
| `craft`            | `{ recipe }`                                                         | At the crafting table, one at a time                                                                                     |
| `build`            | `{ what, turn }`                                                     | A part, a house or `takeDown`, and 0 to 3 quarter turns; `null` stops                                                    |
| `toggleFlashlight` | none                                                                 |                                                                                                                          |
| `setReady`         | `{ ready }`                                                          | In the lobby                                                                                                             |
| `chooseTown`       | `{ town }`                                                           | Host only, in the lobby: one of six towns                                                                                |
| `startMatch`       | none                                                                 | Host only, once the others are ready                                                                                     |
| `authenticate`     | `{ idToken }`                                                        | First message after a reconnection                                                                                       |
| `voice`            | `{ microphone, speaker }`                                            | What voice chat of this player is doing now                                                                              |
| `voiceSignal`      | `{ to, signal }`                                                     | Sets up a call; `to` is a session ID                                                                                     |
| `report`           | `{ sessionId, reason }`                                              | One of `REPORT_REASONS`, once about each player in a room, also about someone who left                                   |
| `block`            | `{ sessionId, on }`                                                  | Blocks a player for good, or takes it back                                                                               |

`moveX` and `moveZ` are -1 to 1, relative to where the player faces. Angles are radians: yaw 0 faces
north (+z) and turns towards east (+x); positive pitch looks down. Slots are 0 to 41: quick slots first, then
the backpack. Slots that the worn backpack does not have are ignored.

A payload that fails validation disconnects the client, as do more than 60 messages a second.
Actions that are valid but not possible now, such as reloading a full magazine, are ignored.

## Server to client

| Message           | Payload                                    | Sent to                         |
| ----------------- | ------------------------------------------ | ------------------------------- |
| `attackPerformed` | `{ sessionId, weapon, hit }`               | Everyone                        |
| `zombieDied`      | `{ zombieId, kind, killerSessionId }`      | Everyone                        |
| `playerHurt`      | `{ damage }`                               | That player                     |
| `itemPickedUp`    | `{ kind, quantity }`                       | That player                     |
| `itemMade`        | `{ kind, quantity, stored }`               | That player                     |
| `itemThrown`      | `{ sessionId, kind, x, y, z, yaw, pitch }` | Everyone                        |
| `itemLanded`      | `{ kind, x, y, z }`                        | Everyone, but not for molotovs  |
| `called`          | `{ sessionId, x, z }`                      | Everyone, when somebody shouts  |
| `pinRefused`      | `{ triesLeft, pause }`                     | Whoever typed a wrong code      |
| `alarmRaised`     | `{ x, z }`                                 | Everyone                        |
| `matchEnded`      | Match result without UIDs                  | Everyone                        |
| `voiceSignal`     | `{ from, signal }`                         | The one player it was meant for |
| `reported`        | `{ sessionId, saved }`                     | Whoever sent the report         |
| `voiceLimits`     | `{ blocked, apart }`                       | Each player, about themselves   |

## Voice chat

The server never carries sound. It only passes on what two browsers need to call each other, a `signal`:

| Signal                          | Meaning                                                      |
| ------------------------------- | ------------------------------------------------------------ |
| `{ type: 'hello' }`             | "I have no call with you", from the player who waits for one |
| `{ type: 'offer', call, sdp }`  | A new call, always from the player with the lower session ID |
| `{ type: 'answer', call, sdp }` | The answer to the call with the same number                  |

It is passed on only while `shareVoice()` in `shared` says that one of the two can hear the other, and never to someone
who is disconnected. Otherwise it is dropped without an error. An `sdp` is at most 3,500 characters and contains all addresses, because sending them one by
one would use up the 60 messages a second.

## Reporting and blocking

`voiceLimits` holds session IDs of the room: `blocked` are those this player has blocked, `apart` those they have no voice chat with,
whoever of the two blocked the other. It comes after joining and whenever it changes. The blocked player only hears that somebody is `apart`, which
their browser needs to stop calling. No message says who blocked whom, and no UID is ever sent.

`voiceSignal` is dropped between players who are apart, so not even their addresses are exchanged. The client shows every name through
`shownName()`, which hides those of blocked players.

## Room state

Defined in `shared/src/schemas/state.ts` and sent as changes 20 times a second: `phase`, `night`,
`phaseRemaining`, `phaseLength`, `hostSessionId`, `town` (where the match begins), `outcome`, generator and objective values, the shared
`stash`, and the maps `players`, `zombies`, `items`, `openings`, `containers`, `locks`, `clues`, `vehicles`, `fires`, `ladders`, `roofs`, `built`, `felled` and `stripped`. Everyone in the room receives all of it, so it must never contain private data.

A player's bag is `slots`, always 42 entries of `{ kind, quantity, loaded }`. The weapon in hand is not in the
state: `heldWeapon()` in `shared` reads it from `slots[activeSlot]`. `backpack`, `vest` and `clothing` say what is
worn, and `infected`, `bandaged`, `boosted` and `slowed` what the player feels. `stash` maps an item to how many there are.

`microphone` and `speaker` say whether a player can be heard and hears others. They stay as they are while a player is disconnected.

`noise` is from how many metres zombies can hear a player right now, 0 for silent, and `hunted` whether one is after them. `throwing` is what they hold ready to throw.
Nobody sends how far a noise carries: the server knows that from what happened, and for a voice from one of the three words in `voiceLevel`.

A vehicle is `{ kind, x, z, yaw, speed, health, fuel, locked, horn, trunk }`. A player's `vehicle` and `seat` say where they sit;
`vehicle` is empty on foot and seat 0 is the driver's. There are no messages for vehicles: a driver's `input` steers with
`moveX` and drives with `moveZ`, `interact` unlocks, gets in and out, and `jump` takes a free wheel.

`openings` holds a door, window or gap once it is no longer as it was built: `{ open, health, boards }`. Whoever finds none asks `openingAt()` in `shared`. `locks`
maps a building or a weapon case to `key` or `pin` while it is locked, and `clues` what the team has found to `key` or the code itself. `containers` holds `{ items }` of those that
somebody opened. **Codes nobody has found and what is in a closed container are never sent**; a test checks this. There are no messages for doors either: `interact`
opens them with a tap and boards them up while it is held.

`ladders` holds `{ x, z, side, height, roof, health }` for each that stands: where whoever climbs it is, the wall it leans on (0 north to 3 west), and the roof it leads to. `roofs` maps
a roof to what is left of it once it was struck, and 0 means that it came down. A player's `climbing` is only for drawing them. There are no messages for any of this: `jump` climbs while it is held, and
`interact` puts a ladder up while it is held and takes it down with a tap.

`built` maps where a part stands to what it is. The ID holds its place: `placeOfBuilt` and `builtId` in `shared` read and write it. Its health, and whether its door is open, is in `openings`
under the same ID. `builtVersion` goes up with every change. `felled` maps a tree to the direction it fell in, in 256ths of a turn, and `stripped` has the heaps that are empty until tomorrow and the
wrecks that are empty for good. `hung` in an opening is the door somebody made for it. `build` never says where: the server works that out from where the player stands and looks, and builds while
`interact` is held. A blow with a blade fells a tree, so there is no message for that.

Work on a recipe shows in the player's `workProgress`, like all other work. `stored` in `itemMade` says how many went into
the stash because the bag was full. Everyone follows what was thrown from `itemThrown` with `stepFlight()`; where it
ended is decided by `itemLanded`, and where a molotov cocktail broke by the new entry `{ x, z }` in `fires`, which disappears when the fire goes out.

A zombie's position is sent on every tick when a player is within 12 m, on every second tick within
30 m and on every fourth beyond that. A change of `mode` is sent at once.

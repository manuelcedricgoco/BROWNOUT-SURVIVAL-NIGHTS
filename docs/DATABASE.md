# Database

Cloud Firestore and Firebase Authentication are the only persistent services. Document shapes are
defined in `shared/src/types/persistence.ts`, rules in `firebase/firestore.rules`.

## Collections

| Document                              | Written by                          | Read by                                     |
| ------------------------------------- | ----------------------------------- | ------------------------------------------- |
| `users/{uid}`                         | Owner: create, change `displayName` | Owner                                       |
| `playerStats/{uid}`                   | Server                              | Owner                                       |
| `campaignProgress/{uid}`              | Server                              | Owner                                       |
| `achievements/{uid}`                  | Server                              | Owner                                       |
| `matchHistory/{matchId}`              | Server                              | Participants                                |
| `blocks/{uid}`                        | Server                              | Nobody                                      |
| `reports/{matchId-reporter-reported}` | Server                              | Nobody: the owner reads them in the console |

Emails and passwords stay in Firebase Authentication and are not copied to Firestore.

### users/{uid}

| Field         | Type      | Notes                                           |
| ------------- | --------- | ----------------------------------------------- |
| `displayName` | string    | 3 to 20 letters, numbers, spaces or underscores |
| `createdAt`   | timestamp | Must be the server time; cannot change          |
| `updatedAt`   | timestamp | Must be the server time of the change           |

Display names are not unique.

### playerStats/{uid}

Whole numbers: `matchesPlayed`, `victories`, `nightsSurvived`, `zombiesKilled`, `timesDowned`,
`deaths`, `revives`, `fuelDelivered`, `secondsPlayed`.

### campaignProgress/{uid}

| Field                  | Type   | Notes                                                       |
| ---------------------- | ------ | ----------------------------------------------------------- |
| `completedNights`      | array  | The nights this player has survived, for example `[1, 2]`   |
| `highestNightSurvived` | number | 0 to 7. A player may start on any night up to this plus one |
| `campaignsCompleted`   | number | Victories played from night one through night seven         |

Documents saved before `completedNights` existed are read as having none, and gain the field with the
next finished match. `highestNightSurvived` still decides which nights are unlocked.

### achievements/{uid}

`unlocked` is a map of achievement ID to unlock timestamp. IDs are in
`shared/src/constants/achievements.ts`.

### matchHistory/{matchId}

| Field                                         | Type      | Notes                                                                 |
| --------------------------------------------- | --------- | --------------------------------------------------------------------- |
| `outcome`                                     | string    | `victory`, `defeat` or `abandoned`                                    |
| `startNight`, `finalNight`, `nightsCompleted` | number    |                                                                       |
| `durationSeconds`, `zombiesSpawned`           | number    |                                                                       |
| `players`                                     | array     | One entry per player with `uid`, `displayName` and their match totals |
| `participantUids`                             | array     | The same UIDs, for the security rule and for queries                  |
| `endedAt`                                     | timestamp |                                                                       |

Whoever deleted their account is still counted in `players`, as "Deleted player" with an empty `uid`, and is gone from `participantUids`.

### blocks/{uid}

`uids` lists the accounts this player has blocked. Only the server knows it: clients hear nothing but session IDs of their own room.

### reports/{matchId-reporter-reported}

| Field                        | Type      | Notes                                                                          |
| ---------------------------- | --------- | ------------------------------------------------------------------------------ |
| `matchId`, `roomCode`        | string    | Where it happened. The match is only in `matchHistory` if it reached nightfall |
| `reporterUid`, `reportedUid` | string    | Their accounts                                                                 |
| `reportedName`               | string    | The name that was shown                                                        |
| `reason`                     | string    | `voice`, `name`, `behaviour` or `cheating`                                     |
| `createdAt`                  | timestamp |                                                                                |

## Creating the collections

You do not create them by hand. Firestore creates a collection with its first document:

1. The client creates `users/{uid}` when a new player chooses a name.
2. The server creates `playerStats`, `campaignProgress` and `achievements` when that player first
   joins a room.
3. The server creates `matchHistory/{matchId}` when a match ends.
4. The server creates `blocks` and `reports` when a player first blocks or reports somebody.

What you must do once per Firebase project is publish the rules and the index.

## Applying the rules and index

```bash
npx firebase-tools@16.0.1 login
npx firebase-tools@16.0.1 use --add      # choose your project
npm run deploy:rules
```

This publishes `firebase/firestore.rules` and `firebase/firestore.indexes.json`. The index supports
the "Recent matches" query (`participantUids` contains the player, newest first) and takes a few
minutes to build. Until then the menu works, but shows no history.

You can also paste the rules in the console under **Firestore Database > Rules > Publish**. The
repository stays the source of truth: the next deployment replaces anything edited in the console.

Test rule changes before publishing them:

```bash
npm run test:emulator
```

## How a result is saved

1. The server simulation produces a `MatchResult`. No client message can contain one.
2. `validateMatchResult` rejects anything impossible, such as more kills than zombies or a match
   shorter than the nights survived. A rejected result is logged and not saved.
3. One transaction updates every participant and creates the history document.
4. The match ID makes this safe to repeat, so a retry after a network error cannot count twice.

A save normally takes under a second, but can take a few after a quiet period. The menu listens for
changes, so new numbers appear as soon as they are saved, even if the player is already back there.

Failed saves are retried three times with growing pauses. If all fail, the error is logged and that
result is lost.

Whoever deletes their account during a match has no profile any more when it is saved. The transaction reads the profiles for this reason, and saves such a player
as "Deleted player" and nothing else about them.

## Deleting an account

`AccountRepository.delete` removes everything stored about a player, and the login goes last:

1. `users`, `playerStats`, `campaignProgress`, `achievements` and `blocks` of this player
2. their name and UID in `matchHistory`, which belongs to the other players too
3. every report by them or about them
4. their UID in the `blocks` of others

**A new collection that holds anything about a player has to be added there,** and to `client/public/privacy.html`.

## Free plan usage

At the time of writing the Spark plan allows 20,000 writes and 50,000 reads a day; check the
[current quotas](https://firebase.google.com/docs/firestore/quotas).

| Event                       | Reads               | Writes               |
| --------------------------- | ------------------- | -------------------- |
| Opening the menu            | 4 + up to 5 matches | 0                    |
| Joining a room              | 5                   | 0 (3 the first time) |
| Match ending with 8 players | 33                  | 17 to 25             |
| Reporting or blocking       | 0                   | 1                    |

So a full match costs about 25 writes in total, however long it lasts.

Counting everything, eight players who open the menu, join, finish a match and return to the menu cause about
180 reads: 72 for the menu, 40 for joining, 33 for saving, and up to 32 when the new numbers reach menus that
are already open. That is roughly 280 full matches a day before the reads run out, and 800 before the
writes do. Reads are kept low in three ways:

- The menu listens to three documents and the last five matches, and stops listening when a match starts.
- Nothing is read or written during a match, including when a player reconnects.
- Security rules never look up other documents, which would count as extra reads.

When a quota runs out on the Spark plan, requests fail until it resets, at midnight Pacific time. There is no
bill. Running matches continue, but their results cannot be saved until then.

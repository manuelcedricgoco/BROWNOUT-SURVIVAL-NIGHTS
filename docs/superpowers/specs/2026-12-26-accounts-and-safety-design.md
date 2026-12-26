# Accounts and safety for Google Play

Step 2 of the way to Google Play. Step 1 was the Android app, step 3 is the store itself.

## Why

Google Play only takes a game with accounts, names and voice chat when players can

- delete their account in the game and from a web page, with everything stored about them,
- report and block other players from inside the game,
- read a privacy policy, and accept terms before they can write or say something others see.

## What players get

**Deleting the account.** "Delete account" in the profile panel of the menu. It says what goes, asks for the
password and deletes at once. `delete-account.html` explains the same without the app, and its button
opens the game on that screen after login.

**Players.** The match menu, which also opens from the lobby, lists the other players in the room. Each has two buttons with icons:
report, which asks for one of four reasons, and block. Whoever left in the meantime stays in the list, so that leaving
does not protect them.

**Blocking** ends voice chat between the two in both directions, in this match and every later one. The other side is not told.
The blocked player's name is hidden from whoever blocked them. They can still end up in the same room.

**Terms and privacy policy.** Creating an account needs a tick that the player is at least 13 and accepts both. Accounts
from before see the same tick on a screen of its own after their next login, once on every device. Both pages are linked from the login and the menu.

## How it works

- The **server** deletes: `POST /account/delete` with an ID token from a login at most five minutes old. The client
  logs in again with the password first. Rules for Firestore do not change: clients can still delete nothing.
- Order: the player's own documents, then their name and UID in the shared match history, their reports and
  blocks, and the login last. Whatever fails half-way can simply be repeated.
- A match that is still running would write new documents for a deleted player. `MatchRepository.save` therefore reads the
  profile in the same transaction, and stores a player without one as "Deleted player" without a UID.
- **Reports** are in `reports`, written by the server only: who, about whom, the name shown, the reason and the room. The owner
  reads them in the Firebase console and can disable an account there, which the server already respects.
  One report per player, about the same player, in the same room.
- **Blocks** are in `blocks/{uid}`, a list of UIDs that only the server reads and writes. It never leaves the server: a
  client only hears which session IDs in its room it has blocked, and with which it has no voice.
- Three new messages: `report` and `block` from the client, `reported` and `voiceLimits` from the server.
  `PROTOCOL_VERSION` becomes 15, so the site and the game server have to be released together.
- The pages are plain files in `client/public`, without scripts.

## Considered and left out

- **Deleting from the browser with security rules**: the match history is shared and only the server may write it, so it would
  keep names. Also half a deletion if the page closes.
- **Blocks only on the device**: gone after reinstalling, and the server would keep passing on signals with addresses.
- **Keeping blocked players out of the same room**: matchmaking knows no accounts. Voice and names are what can hurt.
- **Recording voices as proof**: against the promise that nothing is recorded.
- **Free text in reports**: more personal data to look after; four reasons and the number of reports say enough.

## Open

The contact address in the three pages. The owner creates one for the game; until then the pages show a gap.

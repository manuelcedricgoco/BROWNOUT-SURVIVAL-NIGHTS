# Voice chat with a microphone and speaker that stay on

Approved on 23 December 2026 with "ituloy mo yung WebRTC, diretso sa isa't isa".

**Problem.** The user asked that microphone and speaker stay on through the whole match, whatever happens in the game. The game had
no voice chat at all, so all of it had to be built.

**Goal.** Teammates hear each other from switching it on until switching it off. Only the player, the browser or the network
ends it, and the last two never silently.

## Approaches

1. **Browser to browser with WebRTC (chosen).** Free, quick, and the server carries no sound. Teammates can see each
   other's IP address, and some networks forbid it.
2. Sound through the game server. Works everywhere and hides addresses, but the free server has too little power and
   traffic for it, and it would slow down the game.
3. A voice service. Easiest and most reliable, but costs money or has a limit, and needs another account.

## How it works

- Microphone and speaker are separate, both off at first. `M` and `N` switch them and holding `V` talks without changing the
  choice. On a phone there are buttons. All of them work in every menu.
- The choice is kept in the browser and comes back after a reload, a lost connection and on the next visit. Sound is never stored.
- The first time, a notice says that others in the room could see the player's IP address. Nothing connects before the player agrees.
- Two buttons always show the state: off, on, talking, or on but not working. The names of teammates show who can be
  heard and who speaks.
- When something fails the choice stays on, and a warning says what is wrong, with a button to try again.

## Not included

- A relay for networks that forbid direct connections. It costs money.
- Volume for each teammate, muting one of them, and voices that get quieter with distance.

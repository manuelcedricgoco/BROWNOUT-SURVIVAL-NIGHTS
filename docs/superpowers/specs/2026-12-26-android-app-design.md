# An Android app around the site

Asked for on 24 December 2026: can the game become an app, and later be published on Google Play? This is the first of three steps: an app that can be
installed on one's own phone. Points marked **(call)** were not discussed and were settled while writing this down.

**Status:** approved on 24 December 2026, tools and licence on 26 December 2026. Built, but not tried on a real phone yet.

## Why

Players look for games in Google Play, and an app opens full screen and sideways at once, which no web page can do without a tap.

## Goals

- The app opens the live game full screen and sideways, without an address bar and without "Tap to turn".
- There is one game to look after: whatever goes live on the site is in the app too.
- It can be installed and tried before anybody pays for or signs up for anything.

**Not in this step:** account deletion, a privacy policy, terms, reporting and blocking players (step 2); the Play account, testers, the release key and a
game server that holds more than one room (step 3); an app for iPhones; playing without a connection.

**It would be a failure if** the app needed its own version of the game, or voice chat did not work in it.

## Approaches

1. **A Trusted Web Activity (chosen).** The app is a small shell that opens the site in the phone's own browser, without the browser's bars. It updates with
   the site and has almost no code. It needs Chrome or a browser like it, and proof on the site that both belong together.
2. **The game inside the app, with Capacitor.** It starts faster, but every change has to be uploaded and reviewed again, and login, the allowed
   addresses of the game server and the microphone would need work of their own.
3. **A new game in a game engine.** Everything would have to be written again.

## How it is built

- `android/` is a small Gradle project without any code of its own. It uses `LauncherActivity` from Google's `androidbrowserhelper`. **(call)**: Bubblewrap
  makes the same from a template, but its output is much longer and has to be made again for every change.
- The application ID is `com.brownoutnights.app` **(call)**. It can be changed until the first upload to Google Play, and never after that.
- Android 9 and later **(call)**: older versions stop an app that fixes its orientation this way. It targets Android 16 (API level 36), as Google Play demands.
- The site proves that the app belongs to it with `/.well-known/assetlinks.json`, which holds the fingerprint of the key that signs the app. Until that
  is live, the app shows the address bar. The key itself never goes into git.
- The first builds are signed with this computer's own debug key. The version from Google Play gets another one, so the test version has to be removed first.
- The bolt of the site is the icon. `npm run icons` draws it as PNG for the manifest; Android draws it from its own vector file.

## What has to be tried on a real phone

Whether it opens sideways and without an address bar, the microphone, logging in with the keyboard open, the back button in the middle of a match, and
coming back after a call.

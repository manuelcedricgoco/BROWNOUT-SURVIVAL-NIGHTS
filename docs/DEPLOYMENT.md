# Firebase setup and deployment

| Part              | Runs on                                  | Configuration                |
| ----------------- | ---------------------------------------- | ---------------------------- |
| Accounts and data | Firebase Authentication, Cloud Firestore | `firebase/`, free Spark plan |
| Client            | Vercel, as static files                  | `vercel.json`                |
| Game server       | Render, as a Node.js web service         | `render.yaml`                |

The game server is one long-running process with open WebSockets, so it cannot run as Vercel functions,
which stop after a few minutes. Cloud Functions and Cloud Run would need Firebase's paid Blaze plan.
Nothing here needs a billing account.

> **The free server plan is for testing and playing with friends, not for a public launch.** Read
> [its limits](#limits-of-the-free-server-plan) first.

Contents: [Firebase project](#1-create-the-firebase-project) ·
[Rules](#2-publish-the-rules-and-index) · [Local settings](#3-run-locally-against-the-real-project) ·
[GitHub](#4-put-the-code-on-github) · [Game server](#5-deploy-the-game-server) ·
[Client](#6-deploy-the-client-to-vercel) · [Check it](#7-check-the-deployment) ·
[Limits](#limits-of-the-free-server-plan) · [Troubleshooting](#troubleshooting)

## 1. Create the Firebase project

In the [Firebase Console](https://console.firebase.google.com):

1. **Create a project.** Google Analytics is not needed. Stay on the Spark plan.
2. **Authentication > Get started > Sign-in method > Email/Password > Enable.** Leave "Email link" off.
3. **Authentication > Settings:**
   - **Authorized domains:** add the domain the client will run on, such as `your-game.vercel.app`.
   - **Password policy:** require at least 8 characters, matching the sign-up form.
   - **User actions:** keep email enumeration protection enabled.
4. **Firestore Database > Create database.** Use the `(default)` database and choose **production mode**.
   Pick the region closest to your players, for example `asia-southeast1` (Singapore) for the
   Philippines. **The region cannot be changed later.**
5. **Project settings > General > Your apps > Web.** Register an app and keep the configuration shown.
6. **Project settings > Service accounts > Generate new private key.** The game server needs this file.

> **The service-account key gives full access to your project and ignores the security rules.** Store it
> outside this repository. Never put it in a `VITE_` variable, a commit, a chat or a screenshot. If it
> leaks, delete it immediately in Google Cloud Console under **IAM & Admin > Service Accounts > Keys**.

## 2. Publish the rules and index

```bash
npx firebase-tools@16.0.1 login
npx firebase-tools@16.0.1 use --add
npm run deploy:rules
```

`use --add` writes `.firebaserc`, which contains only the project ID and can be committed. See
[DATABASE.md](DATABASE.md#applying-the-rules-and-index) for details.

## 3. Run locally against the real project

This is optional: with the emulators from the [README](../README.md#run-it-locally) you need no Firebase
project at all.

`client/.env.local`:

```ini
VITE_SERVER_URL=ws://localhost:2567
VITE_USE_FIREBASE_EMULATORS=false
VITE_FIREBASE_API_KEY=...
VITE_FIREBASE_AUTH_DOMAIN=your-project.firebaseapp.com
VITE_FIREBASE_PROJECT_ID=your-project
VITE_FIREBASE_APP_ID=...
```

`server/.env`, without the two emulator lines:

```ini
NODE_ENV=development
PORT=2567
ALLOWED_ORIGINS=http://localhost:5173
FIREBASE_PROJECT_ID=your-project
GOOGLE_APPLICATION_CREDENTIALS=C:/secure/brownout-key.json
```

The `VITE_` values end up in the public JavaScript. That is how Firebase web apps work: they identify the
project but grant no access. Security rules and token checks do the protecting. As extra protection,
restrict the API key to your domains in **Google Cloud Console > APIs & Services > Credentials**.

## 4. Put the code on GitHub

Vercel and Render both deploy from a Git repository. A private one works.

```bash
git init
git add .
git status
```

Before you commit, check in that list that there is no `.env`, no `.env.local` and no key file. The
`.gitignore` excludes them, also by common key file names, but a renamed key would get through.

```bash
git commit -m "BROWNOUT: SURVIVAL NIGHTS"
```

Then create an empty repository on GitHub and push to it with the commands GitHub shows.

## 5. Deploy the game server

1. Encode the service-account key, because hosts store text and not files.

   PowerShell, copying to the clipboard:

   ```powershell
   [Convert]::ToBase64String([IO.File]::ReadAllBytes("C:\secure\brownout-key.json")) | Set-Clipboard
   ```

   Linux:

   ```bash
   base64 -w0 /secure/brownout-key.json
   ```

2. In the [Render Dashboard](https://dashboard.render.com), choose **New > Blueprint** and select the
   repository. Render reads `render.yaml`: a free Node.js service in Singapore.
3. Fill in the values it asks for:

   | Variable                          | Value                                                                        |
   | --------------------------------- | ---------------------------------------------------------------------------- |
   | `ALLOWED_ORIGINS`                 | The client's address, such as `https://your-game.vercel.app`, without a path |
   | `FIREBASE_PROJECT_ID`             | Your project ID                                                              |
   | `FIREBASE_SERVICE_ACCOUNT_BASE64` | The encoded key                                                              |

   You do not have the client's address yet. Enter the one you plan to use and correct it after step 6.
   Separate several addresses with commas.

4. When it is live, open `https://your-service.onrender.com/health`. It must show `{"status":"ok"}`.

Render sets `PORT` itself, and `render.yaml` sets `NODE_ENV=production`. In production the server refuses to
start with missing or malformed settings and says which one in the log.

`render.yaml` turns automatic deploys off, because a deploy ends running matches. Choose **Manual Deploy** when
nobody is playing. A stopping server saves matches that have reached nightfall.

### Limits of the free server plan

Checked in December 2026 in Render's documentation on
[free services](https://render.com/docs/free), [WebSockets](https://render.com/docs/websocket) and
[bandwidth](https://render.com/docs/outbound-bandwidth). Check them again before you rely on them.

| Limit                                                 | What it means for the game                                                                                |
| ----------------------------------------------------- | --------------------------------------------------------------------------------------------------------- |
| Sleeps after 15 minutes without traffic               | A match keeps it awake. The first visitor afterwards waits about a minute; the game says so               |
| "Render might restart a Free web service at any time" | A running match can end without warning. It is saved if it had reached nightfall, but cannot be continued |
| 0.1 CPU and 512 MB of memory                          | Enough for about one full room. See the measurements below                                                |
| 5 GB of outgoing traffic a month                      | About 25 hours of play with eight players. Then free services stop until the next month                   |
| 750 hours a month                                     | Enough for one service, all month                                                                         |
| "Do not use them for production applications"         | For a public launch, change `plan` in `render.yaml` to a paid one, or use another host                    |

Measured on a development PC with eight simulated players over several nights: 4 to 8% of one processor
core, 140 to 195 MB of memory, and about 55 KB/s of outgoing traffic for the whole room. On the free
Render plan in Singapore, a room with eight players kept its full 20 updates a second during the day (half a
minute, December 2026). A whole night has not been measured there.

### Other hosts

Any host works that offers Node.js 22.13 to 26, WebSockets, HTTPS, one always-running instance and a region
near your players. A small virtual server is the most dependable, and is not subject to the limits above.

```bash
npm ci --include=dev
npm run build:shared && npm run build:server
node server/dist/index.js
```

Set the variables from the table above plus `NODE_ENV=production` and `PORT`. On your own machine, put a reverse
proxy such as Caddy or nginx in front for HTTPS, and let a service manager restart the process. Start it with
`node` and not `npm start`, so it receives the stop signal and can save matches. Run only one instance: rooms
live in its memory.

## 6. Deploy the client to Vercel

1. In [Vercel](https://vercel.com/new), import the repository. Keep the **Root Directory** at the top of the
   repository. `vercel.json` sets the build command, output folder and headers.
2. Add the environment variables before the first deploy:

   | Variable                      | Value                                                          |
   | ----------------------------- | -------------------------------------------------------------- |
   | `VITE_SERVER_URL`             | `wss://your-service.onrender.com`. It must start with `wss://` |
   | `VITE_USE_FIREBASE_EMULATORS` | `false`                                                        |
   | `VITE_FIREBASE_API_KEY`       | From the Firebase web configuration                            |
   | `VITE_FIREBASE_AUTH_DOMAIN`   | `your-project.firebaseapp.com`                                 |
   | `VITE_FIREBASE_PROJECT_ID`    | Your project ID                                                |
   | `VITE_FIREBASE_APP_ID`        | From the Firebase web configuration                            |

   Never add the service-account key here. Everything that starts with `VITE_` becomes public.

3. Deploy, and note the address.
4. Set `ALLOWED_ORIGINS` on the game server to exactly that address, and add its domain to the authorized
   domains in Firebase.

Once the repository is connected, Vercel publishes every push to `main`, but the game server only changes when
you deploy it. After a change to `shared/` or `server/`, deploy the server too, or the two may not match. Players are then told to reload the page, which does not help until the server is updated.

The values are built into the files, so **redeploy after changing a variable**. Preview deployments get their
own addresses, which the game server refuses unless you add them to `ALLOWED_ORIGINS`.

Vercel's free Hobby plan is for personal, non-commercial use and includes 100 GB of traffic a month.

`firebase.json` also has settings for Firebase Hosting, as an alternative to Vercel: put the variables in
`client/.env.production.local`, run `npm run build`, then `npx firebase-tools@16.0.1 deploy --only hosting`.

## 7. Check the deployment

1. Open the client, create an account and choose a name.
2. Create a room. Join it from a second device with the code.
3. Survive a night, then leave. The match must appear under "Recent matches".

## What Firebase's free plan allows

Checked in December 2026: [Firestore quotas](https://firebase.google.com/docs/firestore/quotas),
[Authentication limits](https://firebase.google.com/docs/auth/limits).

| Limit                           | For this game                                                     |
| ------------------------------- | ----------------------------------------------------------------- |
| 50,000 reads a day              | About 280 matches with eight players. This is the first limit     |
| 20,000 writes a day             | About 800 matches with eight players                              |
| 1 GiB stored                    | Hundreds of thousands of matches                                  |
| 3,000 players signing in a day  | Far more than one free game server can hold                       |
| 100 new accounts an hour per IP | Can matter at a school or event where everyone shares one address |

On the Spark plan, going over a quota causes errors until it resets, never a bill. See
[DATABASE.md](DATABASE.md#free-plan-usage) for the numbers behind this.

## Testing on an Android phone

The emulators listen only on your computer, so a phone needs a real Firebase project (steps 1 to 3).
With the phone on the same network, and `192.168.1.10` replaced by your computer's address:

1. `client/.env.local`: `VITE_SERVER_URL=ws://192.168.1.10:2567`
2. `server/.env`: `ALLOWED_ORIGINS=http://localhost:5173,http://192.168.1.10:5173`
3. Start the server with `npm run dev:server` and the client with `npm run dev:client -- --host`.
4. Allow Node.js through Windows Firewall for private networks if asked.
5. Open `http://192.168.1.10:5173` on the phone.

## The Android app

`android/` holds a small app that opens the live site full screen and sideways, in the phone's own browser but without its bars (a
[Trusted Web Activity](https://developer.chrome.com/docs/android/trusted-web-activity)). It updates with the site, and only its test version has code of its own. The
[design](superpowers/specs/2026-12-26-android-app-design.md) says why.

- Building needs Java 17 or later and the Android SDK with `platforms;android-36` and `build-tools;36.0.0`. Its folder goes into `android/local.properties`,
  which is not committed: `sdk.dir=C:/Users/you/Android/Sdk`. Then, in `android/`, `./gradlew assembleDebug` puts the app into
  `app/build/outputs/apk/debug`.
- `assembleDebug` builds the test version. It writes down how the last starts went, step by step, and which browser opened the site. With the phone on USB and USB debugging
  on, `adb shell am start -n com.brownoutnights.app/.StartLogActivity` shows it, and `adb logcat -b crash` has the reason of a crash. The version for the store writes nothing down.
- The site has to name the key that signed the app, in `client/public/.well-known/assetlinks.json`. `./gradlew signingReport` shows its
  SHA-256 fingerprint. Until that file is live, the app shows an address bar.
- If the site moves to another address, change `strings.xml` and build again.
- Raise `versionCode` for every upload to Google Play. Never commit a key, and keep a copy of the one for uploads somewhere safe.
- `npm run icons` makes every icon of the site and of the app, and the app's first screen, out of `assets-src/icon/icon.webp`. It needs Blender. A tab shows only the
  face, because the whole picture cannot be recognised that small.
- **Sharing it without Google Play.** `./gradlew assembleShared` builds the small version, signed with this computer's debug key. Send
  `app/build/outputs/apk/shared/app-shared.apk` to friends as a file: the site offers no download. The app only opens the
  site, so it needs a new version only when something in `android/` changed. Raise `versionCode` for every one that is handed out. The one from Google Play will have another key, so whoever has this one
  must uninstall it first.

## Reports, contact and terms

- **Reading reports.** In the Firebase console, open **Firestore Database > Data > reports**. Nothing tells you when one arrives, so look there regularly. Google
  Play expects that something is done about them.
- **Banning.** Copy `reportedUid` and find it under **Authentication > Users**. **Disable account** keeps them out of every
  room from then on. A match they are already in goes on until they leave it. A name can be changed in `users/{uid}`.
- **Contact address.** `privacy.html`, `terms.html` and `delete-account.html` in `client/public` name an address for questions. Use one that belongs to the game,
  because everybody can read it.
- **Changing the terms or the privacy policy.** Change the date in the page and `TERMS_VERSION` in `client/src/game/terms.ts`. Then every player is asked again.
- **For Google Play:** the privacy policy is at `/privacy.html`, the page for deleting an account at `/delete-account.html`.

## Troubleshooting

### The client

| What you see                                             | Cause and fix                                                                                                                                     |
| -------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| "VITE\_... is not set"                                   | Add the variable to `client/.env.local`, or in Vercel, then redeploy                                                                              |
| "VITE_SERVER_URL must start with wss://"                 | Browsers block `ws://` from an HTTPS page. Correct it and redeploy                                                                                |
| "The game server is waking up"                           | Normal on a free plan after a quiet period. Wait about a minute                                                                                   |
| "Cannot reach the game server"                           | Open the server's `/health`. If that works, `ALLOWED_ORIGINS` does not match the client's address exactly; the browser console then mentions CORS |
| "Sign in to play", although you are signed in            | `FIREBASE_PROJECT_ID` on the server and `VITE_FIREBASE_PROJECT_ID` in the client differ, or one of them uses the emulators                        |
| "Your profile did not load" or `permission-denied`       | The security rules are not published. Run `npm run deploy:rules`                                                                                  |
| The menu works but "Recent matches" stays empty          | The Firestore index is missing or still being built. Run `npm run deploy:rules` and wait a few minutes                                            |
| "Email sign-in is not enabled for this Firebase project" | Email/Password is not enabled in Firebase Authentication                                                                                          |
| "The game could not start"                               | The browser has no WebGL. Update it, or turn on hardware acceleration                                                                             |
| The game is slow                                         | Choose Low graphics in the menu, and turn on "Show frame rate" to compare                                                                         |
| Something is blocked by "Content Security Policy"        | You added a service the page may not use yet. Extend the policy in `vercel.json` and `firebase.json`                                              |
| "No voice connection with ..."                           | One of the two networks forbids direct connections, often mobile data or an office. Try Wi-Fi. Only a TURN relay would solve it for everyone      |
| The microphone does not start                            | Browsers only allow it over HTTPS or on localhost, and when the site has permission                                                               |

### The game server

| What you see                                     | Cause and fix                                                                            |
| ------------------------------------------------ | ---------------------------------------------------------------------------------------- |
| It stops at once with a message about a variable | The message names the variable and the problem                                           |
| "is not a base64-encoded JSON key"               | The value was cut off or has quotes around it. Copy it again with the command in step 5  |
| Players see "Player services are unavailable"    | The key belongs to another project or was deleted, or there is no Firestore database yet |
| "Match ... was not saved"                        | The log line says why. Usually a Firestore quota or a deleted key                        |
| `tsc: not found` while building                  | Development packages were left out. Use `npm ci --include=dev`                           |
| "Port 2567 is in use"                            | Another `npm run dev` is still running                                                   |
| Emulator ports are taken                         | End the leftover `java` process in Task Manager                                          |

## Before going public

- [ ] `npm run typecheck`, `npm run lint`, `npm test` and `npm run test:emulator` pass
- [ ] Rules and index are deployed
- [ ] Password policy and authorized domains are set
- [ ] The API key is restricted to your domains
- [ ] `git log --all --name-only -- "*.json" "*.env*"` shows no key and no `.env`
- [ ] The game server runs on a plan that does not sleep or restart at will
- [ ] A match has been played to its end on a real Android phone
- [ ] The three pages name a contact address: `git grep "will be added here" client/public` finds nothing
- [ ] Somebody looks at the reports regularly

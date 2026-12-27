# Linger for iPhone

A private app that ties photos, videos and notes to the places they happened. They stay locked until you're back there. See [`../SPEC.md`](../SPEC.md) for how it should work.

## Run it

You need Node 22, an iPhone with **Expo Go**, and a free Expo account. The project uses Expo SDK 58, so Expo Go must support SDK 58.

From this folder:

```bash
npm install
```

```bash
npx expo login
```

```bash
npx expo start
```

Sign in to Expo Go with the same Expo account, keep the phone on the same Wi-Fi, and open the project from there. Away from Wi-Fi, use `npx expo start --tunnel`.

Everything works in Expo Go except arrival alerts and background scanning, which need a full build.

## Run it without a computer

`.github/workflows/publish.yml` publishes the app to Expo's servers whenever `mobile/` changes on `main`. Expo Go then opens it from anywhere. Expo receives the app's code, never photos or memories.

One-time setup, all in a browser:

1. On [expo.dev](https://expo.dev), create a project whose slug is exactly `dsbl`, and copy its ID.
2. In your Expo account settings, create an access token. Anyone holding it can act as you on Expo, so don't share or commit it.
3. On GitHub, open the repository's **Settings → Secrets and variables → Actions**. Add a **secret** named `EXPO_TOKEN` with the token, and a **variable** named `EXPO_PROJECT_ID` with the ID.
4. Under **Actions → Publish to Expo Go**, choose **Run workflow** on `main`. Until step 3 is done, the job is skipped.

Then sign in to Expo Go with the account that owns the project and open Linger (Expo may list it as `dsbl`). Each run's summary also has a link to paste into Safari on the iPhone. This version includes the developer screen. To get a newer version, close the project in Expo Go and open it again.

## Try it without going outside

**Settings → Developer** fakes your location. It shows the live distance to every place, with buttons to jump there, 90 m away or 500 m away. It is also in the version published for Expo Go, but not in released ones.

[`TESTING.md`](TESTING.md) lists what to check on a real iPhone.

## Full builds

On a Mac with Xcode and a free Apple ID, for a connected iPhone:

```bash
npx expo run:ios --device
```

Two Apple accounts can't share a bundle ID. If `com.dsbl.app.dev` is taken, set `DSBL_BUNDLE_ID` in your terminal to one of your own before building.

From any computer, with the paid Apple Developer Program (first replace `process.env.EXPO_PROJECT_ID` in `app.config.ts` with your project's ID in quotes):

```bash
npx eas-cli build --platform ios --profile development
```

It runs without the computer and includes the developer screen. `preview` is the same without it. Before the App Store, choose the final bundle ID in `app.config.ts`.

## Commands

| Command | What it does |
| --- | --- |
| `npm run check` | Types, lint and tests, as CI does |
| `npm test` | Tests only |
| `npm start` | Start the development server |

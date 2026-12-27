# DSBL for iPhone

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

## Try it without going outside

**Settings → Developer** fakes your location. It shows the live distance to every place, with buttons to jump there, 90 m away or 500 m away. It isn't in released versions.

[`TESTING.md`](TESTING.md) lists what to check on a real iPhone.

## Full builds

On a Mac with Xcode and a free Apple ID, for a connected iPhone:

```bash
npx expo run:ios --device
```

Two Apple accounts can't share a bundle ID. If `com.dsbl.app.dev` is taken, set `DSBL_BUNDLE_ID` in your terminal to one of your own before building.

From any computer, with the paid Apple Developer Program (run `npx eas-cli init` once first):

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

# Linger for iPhone

A private app that ties photos, videos and notes to the places they happened. They stay locked until you're back there. You can share chosen ones with friends, who can open them at the same place, and back all of them up. See [`../SPEC.md`](../SPEC.md) for how it should work.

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

## Friends, sharing and backup

These need a server, on [Supabase](https://supabase.com). There is one project for everyone who uses the app, and each person has an account in it. Until it is set up these stay switched off, and everything else works. All of this is done in a browser.

1. **Create a project** on Supabase. The free plan is enough to start. Keep the Data API switched on.
2. **Create the database.** Open **SQL Editor**, paste all of [`../supabase/schema.sql`](../supabase/schema.sql) and run it once. Then do the same with [`../supabase/profiles.sql`](../supabase/profiles.sql), then [`../supabase/doodles.sql`](../supabase/doodles.sql), and then [`../supabase/limits.sql`](../supabase/limits.sql). A project that is already set up needs only the ones it hasn’t had. Without `doodles.sql`, friends and the backup don’t get drawings, stickers or typed text. Without `limits.sql`, one person can fill the storage or work out where people using Nearby are, and reported photos can be deleted by their owner.
3. **Connect an email service**, under **Authentication → Emails → SMTP Settings**. Supabase's own only reaches members of your Supabase organisation, twice an hour, and doesn't allow step 4. Any service with SMTP details works. Without a domain, a separate Gmail account does: turn on 2-Step Verification, create an app password, then use host `smtp.gmail.com`, port `465`, and the Gmail address as both username and sender. The app password goes only into Supabase.
4. **Send codes instead of links.** Under **Authentication → Emails → Templates**, change both **Confirm signup** and **Magic link** so the body is:

   ```html
   <p>Your Linger code is <strong>{{ .Token }}</strong></p>
   ```

5. **Tell the app where it is.** On GitHub, under **Settings → Secrets and variables → Actions → Variables**, add `SUPABASE_URL` (like `https://abcd.supabase.co`) and `SUPABASE_KEY` (the **publishable** key, starting `sb_publishable_`, from **Settings → API Keys**). Both end up inside the app and are safe to be seen. Never use the secret key: it skips every rule.
6. Run **Actions → Publish to Expo Go** on `main`, then close and reopen Linger.

To use it with `npx expo start`, put the same two values in `mobile/.env.local`, which git ignores, as `EXPO_PUBLIC_SUPABASE_URL` and `EXPO_PUBLIC_SUPABASE_KEY`.

### An account for Apple's reviewer

App Review can't receive a code by email, so give it an account with a password. Apple needs both when the app is submitted.

1. In Supabase, open **Authentication → Users → Add user → Create new user**. Enter an email address and a long password of its own, and tick **Auto Confirm User**.
2. In Linger, open **Friends → Sign in with a password**, sign in and choose a username.
3. Add it as a friend from your own account and share a memory with it.

Good to know:

- Free projects pause after a week without use, and are started again from the Supabase dashboard. Free storage is 1 GB for everyone together, and 50 MB per file, so longer videos can't be shared or backed up. Each person can use 200 MB of it. To change that, change the number in `supabase/limits.sql` and run it again. Check **Storage** in the dashboard now and then.
- Reported memories are in the `linger.report` table. Look at it regularly, in the dashboard. A reported photo or video can't be deleted by its owner until its report is. When you're done with one, delete the file at its `media_path` under **Storage**, then the row.
- The server checks that a friend says they are at the place, but a modified app could lie about that. Only share with people you would show it to anyway.
- Whoever runs the Supabase project can see everything that was shared or backed up, and everyone's email address. Tell people before they turn backup on.
- Backup is for moving to a new phone, not for using two at once: a change on one doesn't reach the other.

## Try it without going outside

**Settings → Developer** fakes your location. It shows the live distance to every place, with buttons to jump there, 90 m away or 500 m away. It is also in the version published for Expo Go, but not in released ones.

[`TESTING.md`](TESTING.md) lists what to check on a real iPhone.

## Full builds

On a Mac with Xcode and a free Apple ID, for a connected iPhone:

```bash
npx expo run:ios --device
```

Two Apple accounts can't share a bundle ID. If `com.dsbl.app.dev` is taken, set `DSBL_BUNDLE_ID` in your terminal to one of your own before building.

From any computer, with the paid Apple Developer Program (with an Expo project of your own, put its ID in `app.config.ts` first):

```bash
npx eas-cli build --platform ios --profile development
```

It runs without the computer and includes the developer screen. `preview` is the same without it, and `production` is for TestFlight and the App Store.

These builds get the server's address from Expo, not from GitHub. Once, on [expo.dev](https://expo.dev), open the project's **Project settings → Environment variables** and choose **Add Variables**. Add `EXPO_PUBLIC_SUPABASE_URL` and `EXPO_PUBLIC_SUPABASE_KEY`, with the same values as `SUPABASE_URL` and `SUPABASE_KEY` on GitHub, as **Plain text** for all three environments. Without them a `production` build stops with an error, and the others have friends and backup switched off.

Before the App Store:

- Choose the final bundle ID in `app.config.ts`.
- Check `operator` there: the legal name, country and public email address of whoever runs Linger. They show in the privacy policy, the terms and Settings. A `production` build stops without them.
- App Store Connect asks for the address of the privacy policy: `https://github.com/Jwshin10/DSBL/blob/main/docs/privacy.md`.
- The licences in the app cover its JavaScript packages. A full build also has native libraries, such as SDWebImage. Add theirs from `Pods-…-acknowledgements` in `ios/Pods/Target Support Files` after the first full build.

## Commands

| Command | What it does |
| --- | --- |
| `npm run check` | Types, lint and tests, as CI does |
| `npm test` | The app's tests |
| `npm run test:server` | Tests of the server's rules, in a database inside Node |
| `npm run legal` | Write the public privacy policy and terms in `docs/` again, after changing `src/legal.ts` |
| `npm run licences` | Collect the licences shown in Settings again, after adding or removing a package |
| `npm start` | Start the development server |

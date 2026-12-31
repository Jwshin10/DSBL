# Linger mobile app

[`../SPEC.md`](../SPEC.md) is the source of truth. The Next.js notes in the root `AGENTS.md` don't apply in this folder.

- Run commands from `mobile/`. `npm run check` runs types, lint and all tests; run it before calling anything done.
- Add packages with `npx expo install <name>`. Don't add ones with native code that Expo Go lacks without asking.
- Layers, from the inside out: `core/` (pure logic, no imports from outside, time passed in), `db/` (SQL), `services/` (what the app does, written against the interfaces in `ports.ts`), `services/native/` (the phone), `services/app.ts` (wires it together), `features/` (screens), `app/` (routes only). ESLint enforces the important ones.
- Memory content reaches screens only through `services/unlockGate.ts`, friends' memories included. Never add content to `LockedPlace`.
- Nothing leaves the phone unless the user shared it or turned on backup. Only `services/native/backend.ts` talks to the server.
- The server's rules are in `../supabase/schema.sql`, `profiles.sql`, `doodles.sql` and `limits.sql`, run in that order and tested by `npm run test:server`. Once a server is running, change it with a new SQL file, not by editing those. The app never holds the secret key.
- Database changes are a new numbered migration in `db/migrations.ts`. Never edit a merged one.
- All text lives in `src/strings.ts`, except the privacy policy and terms in `src/legal.ts`. When what is sent, kept or shown to others changes, change the policy too and run `npm run legal`. After adding or removing a package, run `npm run licences`. All distances, times and limits live in `src/core/tuning.ts`.
- Commands must work in PowerShell and on a Mac. Don't commit `ios/`.
- The phone parts can't be tested here. Say what hasn't been tried on an iPhone, and keep [`TESTING.md`](TESTING.md) up to date.

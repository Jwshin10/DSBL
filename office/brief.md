Linger is a private iPhone app made with Expo and React Native. It ties your own photos, videos and notes to the places where they happened. A memory stays locked until you are physically back at that place; then you hold up the camera and see it there. It is still being built, by two people, one on Windows and one on a Mac.

## Rules that always hold

- Private unless shared. No feeds and no followers. Only friends can open a profile.
- Location is the only lock. Time and weather never affect whether a memory opens.
- No way around the lock: no preview, search, scrolling or payment reveals a locked memory.
- Nothing is saved without asking. The photo library is never changed.
- The app must keep opening in Expo Go, so no new packages with native code.

## How the code is laid out (`mobile/`, run its commands from that folder)

- `src/core/`: pure logic, time passed in, no imports from outside. `src/db/`: SQL. `src/services/`: what the app does, against the interfaces in `ports.ts`; `services/native/` is the phone. `src/features/`: screens. `src/app/`: routes only.
- Memory content reaches a screen only through `services/unlockGate.ts`. Only `services/native/backend.ts` talks to the server.
- All text lives in `src/strings.ts`. All distances, times and limits live in `src/core/tuning.ts`. Colours live in `src/ui/theme.ts`, icons in `src/ui/pixel/icons.ts`.
- Strict TypeScript. Tests sit in `__tests__` beside the code. Commands must work in PowerShell and on a Mac.
- The look is retro pixel art in creams, browns and faded pastels. Anything to tap is at least 44 points. Nothing is shown by colour alone.
- A merged change to the app reaches Expo Go by itself within minutes. To see it, the owner closes Linger fully in Expo Go and opens it again. Never send them to git pull or expo start.
- Nothing here can be tried on a real iPhone. Say what still needs that.

## Where SPEC.md says more

Read only the section your work touches: 5 data model, 6 the lock, 7 suggestions, 8 seeing a memory, 9 capture, 10 arrivals, 11 screens, look, backup and friends, 12 privacy. Find it with a search for its heading instead of reading the whole file.

The owner wants ideas that go beyond the spec. So these lines of its section 15 do not apply in the office: asking which person you work with, waiting for approval of a plan (the owner approves each idea before you get it), and not adding features the file doesn't ask for. Everything else in it does. A new feature adds a few lines to the matching section of SPEC.md.

# Speed and accuracy pass 3 (December 2026)

The office called this "polish pass 2". It runs on top of `OPTIMIZE-PASS-2.md`. Timings are from Jest or
Node on a Windows PC, not an iPhone: compare before with after, nothing else.

## Visible differences

- A photo whose own date can't exist (30 February, 25:00) is no longer moved to another day. The library's
  date is used, or you are asked (`core/exif.ts`).
- In a gallery, the oldest memory now behaves like the others once you are two or more pages away: its video
  starts over, and a drawing you hid shows again.
- During a large first scan, Suggestions may fill in steps of up to 2 seconds. During a restore, a place
  may appear up to 1 second later.
- VoiceOver now reads a pin's current distance and a friend's new username, not the ones it first had.

## Found and changed

| Where | What was wrong | Before → after |
| --- | --- | --- |
| `core/doodle`, `DoodleLayer` | Each finger step redid the whole line | 1,000 points: 11–76 → 0.3–1.6 ms |
| `doodle/DoodleButton` | The row of pictures to draw on built them all | 300 photos: 1,870 → 90 ms |
| `services/friends.ts` | Restore re-read every place after each memory | 2,000: 92 → 16 s, 2.6M → 376k rows |
| `services/friends.ts` | App open asked the server for the same thing twice | backup off, copies held: 2 → 1 |
| `friends/ProfileScreen` | A friend's profile redrew whole on each location fix | 1,000 places: 969 → 107 ms |
| `suggestions/` | Each letter of a note went through every photo | 300 photos: 102 → 26 ms, 75 → 16 ms |
| `services/scanner.ts` | Each later scan asked about photos one at a time | 1,000 calls → 6 |
| `services/app.ts` | A long scan re-sorted Suggestions for every page | at most once per 2 s |
| `db/places.ts` | Counting memories read every note and drawing | 5,000 memories: 16 → 7 ms |
| `look/Gallery` | The first page stayed loaded however far you swiped | 5 video players → 4 |
| `doodle/DoodleEditor` | A dragged sticker redrew within the same cell | only on a new cell |
| `map/useLiveMap.ts` | By the 180° meridian the pins might not appear | fixed against a fake map |

## Looked at, nothing worth changing

- **Start-up and bundle**: screens already load on demand. 4.8 MB Hermes bundle, our code about 9% of the
  script. `inlineRequires` might help, but it changes set-up order and needs a phone to judge.
- **The lock and arrivals**: about 2 ms per fix at 100 places, 20 ms at 1,000. Not worth touching lock code.

## Left undone

- "Show all" on a 300-photo suggestion still builds 300 tiles at once.
- From reading the code only: a Suggestions card scrolled far away may forget its ticks and note.
- Also unverified: a photo that iCloud delivers days late might be missed by a later scan.
- From reading the code only: the background scan doesn't wait for arrival regions to be registered.
- Turning backup off costs three server calls per memory. Fewer needs a new server function.
- A new phone with copies but backup off keeps asking the server, at most every few minutes.

## Needs an iPhone

- One very long scribble with each pen: the line keeps up; Undo, Done and reopening look the same.
- A large moment: Select all, swipe along the row of pictures to the end, draw on the last one.
- Delete a suggested photo in Photos with Linger closed, reopen: it is gone from Suggestions.
- With VoiceOver, walk and check that a pin reads the current distance.
- A friend's profile while walking: distances still change.
- A gallery whose oldest memory is a video: swipe three pages in and back.

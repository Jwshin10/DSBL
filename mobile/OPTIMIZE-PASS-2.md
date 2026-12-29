# Speed and accuracy pass 2 (December 2026)

All of `src/` was surveyed, changed by area, then each change was attacked by a second reader. Timings are
from Jest or Node on a Windows PC, not an iPhone: compare before with after, nothing else.

## Visible differences (all accuracy fixes)

- Edge glows on the map point to where the place lies on the flat map, not along the compass course.
  New York to London was drawn at 51° and is now 78°. Nearby places are the same (`core/hints.ts`).
- Distances and sizes no longer read "1000 m", "1000 ft", "10.0 km", "1024 KB" or "1000 MB" (`ui/format.ts`).
- A memory 730 days old says "2 years ago", not "1 year ago" (`core/dates.ts`).

## Found and changed

| Where | What was wrong | Before → after |
| --- | --- | --- |
| `services/scanner.ts` | Deleting photos during a scan skipped others | 5, 90, 300 deleted: as many missed → 0 |
| `services/scanner.ts` | Photos just listed were checked again for deletion | first scan of 600: 600 checks → 0 |
| `services/friends.ts`, `db/` | Every memory and share row read to compare a few | 5000 memories, 10 shared: 28 → 3 ms |
| `look/Gallery`, `Viewer` | Full pages redrawn on every location fix | 10 fixes: 10 redraws → 0 |
| `map/PlaceSheet` | Database query on every redraw | 10 fixes, older place: 10 → 0 |
| `look/CameraCards` | Hidden glows and cards updated on every frame | not timed |
| `capture/CaptureScreen` | Pinch gesture set up again on every zoom step | 20 steps: 20 → 0 |
| `core/doodle.ts` | Whole drawing written out again on every stroke step | 0.70 → 0.05 ms |
| `doodle/DoodleEditor`, `DoodleTray` | Tools redrawn while drawing | 20 moves: 160 sticker redraws → 0 |
| `doodle/DoodleButton` | Typing a note redrew every picture in the strip | 12 pictures, 5 letters: 60 → 0 |
| `suggestions/MomentCard` | Every card redrawn on every screen redraw | 6 cards: 18 → 0.5 ms |
| `ui/pixel/PixelBody` | Character rebuilt on every redraw | 1.4 → 0.3 ms, then cached |
| `ui/pixel/avatarParts` | Slow loops when building an avatar | 0.32 → 0.13 ms |
| `ui/pixel/Icon` | Empty shapes made native views | all icons: 159 → 136 |
| `friends/FriendsScreen` | Typing a name redrew the whole list | 20 friends, 5 letters: 100 rows → 0 |
| `friends/ProfileScreen` | Your profile redrew on every location fix | 10 fixes: 10 → 0 |
| `services/native/aim.ts` | Camera worked out its direction 30 times a second, used once | 30/s → 1 per shutter |

## Left alone, and why

- **The lock** (`unlockGate`): about 9 ms per fix at 1000 places. Distances really change, and it is not worth
  touching lock logic for.
- **Geofence restarts**: restarting repairs a missed exit. Skipping it could lose an arrival alert.
- **Place search, sending, restoring**: running these in parallel risks Apple's rate limit or races.
- **Uploads and thumbnails**: reading less into memory changes error handling or needs a phone to verify.
- **Full-size photos while zooming**: shrinking them would blur the zoom.
- **Live drawing line** (`strokeCells`): a rewrite was faster on a PC but mixed without its compiler.
- **Map redrawing behind other screens** (`freezeOnBlur`): could upset the return animation; try on a phone.
- **Video length** counts until the file is finished, so it likely reads a little long. Needs a phone.
- **Dates**: 360 to 364 days reads "12 months ago"; an impossible photo date such as 30 February rolls over;
  an hour entered during a clock change can shift by one. Each changes what people see, so yours to decide.
- **Backup on**: a save can still compare every memory again. Fixing it means more bookkeeping.

## Needs an iPhone

- Camera view: turn right round; edge glows and cards come back in the right places.
- Pinch zoom on the first camera launch, after allowing access and after flipping.
- A long drawing on a busy picture, then Undo, Clear and Cancel.
- Delete a few photos in Photos during a first scan; Suggestions shows none of them.
- Walk with a gallery or video open: smooth, and it still behaves when the place locks.

Pass 1 (`CHECK-PASS-1.md`) was not merged when this was made. A dry-run merge had no conflicts.

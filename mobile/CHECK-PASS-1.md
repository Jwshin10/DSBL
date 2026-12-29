# Full app check, pass 1 (December 2026)

Every area was read for errors, broken flows and dead code. Nothing was tried on an iPhone.

## Found and fixed

Lock and storage
- "Delete everything" left note text readable in the database's write-ahead log.
- The background photo scan could end before arrival areas had been chosen again.

Friends
- Nearby waited forever with location or Precise Location off.
- Sign-in and profile errors stayed on screen after moving to another step.
- Remove, block, hide or report looked failed or undone if the signal dropped just after; a slow answer could bring a hidden place back.
- A friend's content still downloading at sign-out was kept for the next account.
- A bio of only line breaks was saved.

Map and look around
- A glow's list reopened by itself after walking away again.
- Tapping your own dot over a glow did nothing.
- VoiceOver read a stale distance on pins.
- The gallery's last page went inactive after a delete or move.
- A video kept playing with sound under "Move memory".

Capture and saving
- "Skip this one" threw away a video, drawing or note without asking.
- Retaken or discarded photos and videos stayed in the camera cache.
- Retrying a failed save could copy the capture to Photos twice.
- The keyboard covered the save screens; VoiceOver reached Save and Retake behind them.
- "I'm here now" could fail silently; a slow place search could replace a newer one.
- A second finger could make a drawn line jump.

Suggestions, onboarding, settings
- Allowing Photos later in iPhone Settings never started a scan.
- Refusing Photos still asked how far back to look.
- Cards lost their choices and note when scrolled far away.
- "Change date" in Add from Photos had a doubled title bar, and the keyboard could cover Done.
- Leaving Add from Photos at once still opened the picker.
- Double taps could open Friends twice or add an ignored area twice.
- A crash if the 24 hours to correct a place ran out while choosing the spot.
- VoiceOver called permission and storage rows dimmed.

Style and dead code
- Dark screens had dark status bar text in light mode.
- Removed an unused icon and three unused types.

## Seen and left alone

- A second account on one phone can't back up memories the first left on the server (`saved_memory` is keyed by memory id alone). Needs a server change.
- A hidden or reported memory can come back if the sharer unshares and shares it again. Needs a server change.
- Tapping an arrival alert closes an unsaved capture without asking (only after leaving the app mid-capture).
- "Add where I am now" says the location isn't accurate enough even when location is off.
- Friends' places over 1000 rows would be cut off by the server's default limit.
- "Close while recording", then Discard, leaves the file in the cache.

## For the speed and accuracy pass

Paths are under `src/`.

- `services/unlockGate.ts`: every fix rebuilds and sorts all places and redraws every screen using it.
- `features/map/MapScreen.tsx` (`pins`, `hinted`), `MemoryHints.tsx`, `PlaceSheet.tsx` (`correctable()` queries on every render), `features/look/CameraCards.tsx`: work repeated on every fix or render.
- `services/arrivals.ts`: geofences restart on every save, even when unchanged.
- `services/scanner.ts`: up to 1000 pending photos are rechecked on every scan; offset paging can miss items.
- `services/native/geocoder.ts`: search results are named one after another.
- `services/native/media.ts`: the thumbnail re-reads the JPEG just written.
- `services/friends.ts`: restore and sending go one at a time; `publish` stringifies all state each time.
- `services/native/backend.ts`: uploads read the whole file into memory.
- `features/suggestions`: every visible card redraws on each render.
- `features/doodle/DoodleEditor.tsx`: the drawing is serialised twice on every stroke move; `features/capture` sets state on every pinch update.
- Accuracy: location is read once at the shutter; a short wait for a better fix could help. Very inaccurate fixes count toward relocking (changing that changes lock behaviour, so ask first).

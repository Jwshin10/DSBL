# Checks on a real iPhone

Tests cover the logic: distance, locking, grouping, geofence choice, card direction and notification rules. The parts below use the phone itself and can only be checked there. Tick them off in the pull request that changes them.

## In Expo Go

**The published version** (see "Run it without a computer" in the README)
- [ ] It opens on a real iPhone with no computer running, and again in flight mode afterwards.
- [ ] After a new version is published, closing and reopening the project shows it, and saved memories are still there.

**Photos**
- [ ] Onboarding asks for Photos, and suggestions appear for the chosen period.
- [ ] Hidden photos, screenshots, screen recordings, extra burst shots and **shared albums** are not suggested.
- [ ] With "Limited" access, only shared photos appear and "Share more" works.
- [ ] A photo that is only in iCloud saves. In flight mode, "Carry on without it" appears and works.
- [ ] A Live Photo saves as a photo. A long video and a slow-motion video save and play.
- [ ] "Add from Photos" works with Photos access denied, and finds the photo's date and location.

**Old photos** (with Photos access, and "The last 30 days" chosen in Settings)
- [ ] Photos older than that are not in Suggestions or its badge.
- [ ] The first scan of a big library finishes, and the app stays smooth meanwhile. Note how many photos and how long.
- [ ] Back where an old photo was taken (or with a faked location), the map shows "You've been here before". It goes away when you leave.
- [ ] A few photos are already chosen. Saving opens the place, and other visits are offered under "Look around".
- [ ] At home, "Are you here often?" appears instead. "Yes" stops it, and the place is listed in Settings. "No" shows the photos, and it isn't asked again.
- [ ] "Not now" hides the card until the app is restarted. The switch in Settings turns all of it off.

**Location and lock**
- [ ] A blue dot shows where you are, above the pins, and follows you as you walk. The arrow button moves the map to it.
- [ ] The eye button hides and shows every pin, and Settings has the same switch. Hidden, the card names no place, the choice survives a restart, and a memory still opens when you arrive.
- [ ] Standing at a place, tapping the dot opens that place.
- [ ] With Precise Location off, the phone's own shaded area shows instead of the dot.
- [ ] With a faked location: locked at 90 m, opens when you go there, locks at 500 m.
- [ ] Outside: walk away from a saved place and back. It opens at about 75 m and doesn't flicker.
- [ ] Turning Precise Location off shows the explanation and nothing opens.
- [ ] Locking and opening work in flight mode with GPS on.
- [ ] Putting the app in the background and returning checks the location again.

**Look around**
- [ ] Take photos in the app facing north, east, south and west. Each card appears in the direction it was taken.
- [ ] Tilting up and down moves the cards the right way, and turning past north doesn't make them jump.
- [ ] Cards move smoothly with 8 on screen.
- [ ] Next to a magnet or a car, cards fall back to an arc in front of you.
- [ ] Videos follow the silent switch.
- [ ] With the camera denied, the gallery opens instead.

**Capture**
- [ ] In Photo and Video, the switch-camera button sits just right of the shutter and is easy to reach. It dims while recording.
- [ ] A photo taken in the app shows up in Photos **with its location**, once, and is never suggested back.
- [ ] A video records with sound, and without it when the microphone is denied. It stops at 3 minutes.

**Screens closing onto each other** (iOS is strict about this)
- [ ] From the map: **+** then Photo, Video, Note and Add from Photos all open.
- [ ] Pin → "Wrong location?" and Pin → "Look around" both open.
- [ ] After saving, the seal plays and you land back on the map.
- [ ] While typing a note, Save stays visible above the keyboard.

**Accessibility**
- [ ] The whole app at the largest text size, and with VoiceOver.
- [ ] Reduce Motion: no expanding rings, the rest still works.
- [ ] Light and dark mode.

## In a full build

- [ ] "Tell me when I'm back" asks for notifications, then Always location.
- [ ] With the app closed, coming back to a place after 12 hours away notifies once: place name only.
- [ ] Saving a memory where you're standing doesn't notify.
- [ ] Tapping the notification opens the map at that place, and it opens only once location is precise.
- [ ] More than 20 places: walk far enough that the nearest 19 change, then check one of the new ones.
- [ ] App name, icon and permission messages are right.

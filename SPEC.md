# DSBL: build spec

DSBL is a working name. This file is the source of truth for the app. Where it says "decided", build it that way. Where it says "check", confirm against current Apple documentation before coding.

## 1. The app in short

A private iPhone app that ties your own photos, videos and notes to the places where they happened. A memory stays locked until you are physically back at that place. Then you hold up your camera and see it there.

It fills itself from your photo library: the app finds photos you've taken, reads the time and location already stored in them, and asks which ones you want to keep as memories.

### Rules that must always hold

1. **Private.** You only ever see your own memories. There are no accounts, feeds, sharing or followers, and no server.
2. **Location is the only lock.** Time and weather never affect whether a memory opens. The date is shown once it's open.
3. **No way around the lock.** No preview, search, scrolling or payment reveals a locked memory.
4. **Nothing is saved without asking.** The app suggests; the user chooses.
5. **The photo library is safe.** The app never edits or deletes anything in Photos.

### Not in version 1

Android, iPad layouts, a web version, accounts, sharing, AI captions, editing tools, payments, analytics, iCloud sync (see section 11).

## 2. Platform

| Choice | Decision |
| --- | --- |
| App type | Native iPhone app in Swift and SwiftUI |
| Minimum version | iOS 26 |
| Data | SwiftData for records, normal files for photos and videos |
| Photos | PhotoKit |
| Location | Core Location (`CLLocationUpdate`, `CLMonitor`) |
| Map and place names | MapKit (`CLGeocoder` is deprecated in iOS 26; use `MKReverseGeocodingRequest`) |
| Camera view | ARKit with RealityKit |
| In-app capture | AVFoundation |
| Third-party packages | None |

A website can't scan the photo library or notice arrivals in the background, so this can't be built with the Next.js starter in this repo.

**Needed to build it:**

- A Mac with a current version of Xcode.
- A real iPhone. The Simulator can fake a location but can't run the AR camera view.
- An Apple ID. A free one can install the app on your own phone, but it must be reinstalled every 7 days. TestFlight and the App Store need the paid Apple Developer Program.

### Repo layout

```
ios/
  project.yml              XcodeGen project definition
  DSBL/
    App/                   app entry, navigation, dependency setup
    Features/              Onboarding, Suggestions, Map, Reveal, Capture, Settings
    Services/              Photos, location, geofencing, notifications, media files
    Models/                SwiftData models
    Resources/             assets, strings, Info.plist, privacy manifest
  DSBLTests/
  Packages/MemoryCore/     pure logic, no Apple UI or device frameworks
```

- Generate the Xcode project with XcodeGen. Don't hand-edit `.pbxproj` files.
- Leave the existing Next.js files alone. They may later host the privacy policy and support pages the App Store requires.
- `MemoryCore` holds the logic that can be wrong in quiet ways: distance, place matching, unlocking, grouping, geofence selection and notification limits. It takes plain values and an injected clock, so it can be tested with `swift test`.

## 3. Constants

Keep these in one file, `MemoryCore/Tuning.swift`. They are starting values to adjust after walking around with the app.

| Name | Value | Meaning |
| --- | --- | --- |
| `placeMergeDistance` | 40 m | A new memory this close to an existing place joins it |
| `unlockRadius` | 75 m | How close you must be to open a place |
| `relockDistance` | 110 m | How far you must go before it locks again |
| `goodAccuracy` | 50 m | GPS accuracy needed to unlock right away |
| `fallbackAccuracy` | 100 m | Accuracy accepted after 15 seconds of trying |
| `arrivalRadius` | 150 m | Background geofence size |
| `momentGap` | 2 hours | A longer gap between photos starts a new moment |
| `momentDistance` | 150 m | A bigger move between photos starts a new moment |
| `placeNotifyCooldown` | 30 days | Minimum time between arrival notifications for one place |
| `dailyNotifyLimit` | 2 | Most arrival notifications per day, all places |

Why 75 m and not "the exact spot": phone GPS can be tens of metres off near buildings or indoors, and the location stored in the photo has its own error. A tighter radius would leave people standing in the right place with nothing opening.

## 4. Data model

**Place**: a spot with one or more memories.

- `id`, `latitude`, `longitude` (fixed when the place is created)
- `name` (from reverse geocoding, editable)
- `createdAt`, `firstReturnAt`, `lastOpenedAt`, `lastNotifiedAt`, `lastExitAt`
- `memories`

**Memory**: one photo, video or note.

- `id`, `kind` (`photo`, `video`, `note`)
- `capturedAt`, `timeZoneID` (time zone at the place if known, otherwise the phone's)
- `latitude`, `longitude`, `horizontalAccuracy` (optional)
- `locationSource` (`photoMetadata`, `currentLocation`, `userPicked`)
- `heading` (optional compass direction the camera faced, degrees from true north)
- `note` (optional text)
- `mediaFilename`, `thumbnailFilename` (optional)
- `sourceAssetID` (optional PhotoKit local identifier)
- `savedAt`
- `place`

**AssetDecision**: remembers the answer for a photo so the app never asks twice.

- `assetID`, `decision` (`saved`, `skipped`), `decidedAt`

**IgnoredArea**: a place the user doesn't want suggestions from, such as home.

- `id`, `name`, `latitude`, `longitude`, `radius` (default 150 m)

Give every property a default value or make it optional, and avoid unique constraints. That keeps the models compatible with CloudKit if sync is added.

### Media files

- **Copy, don't link.** Saving a memory copies the photo or video into the app's Application Support folder. If the original is later deleted from Photos, the memory survives.
- Photos: HEIC, longest side up to 2560 px. Videos: up to 1080p HEVC. Live Photos are saved as stills.
- Write the file first, then the record. On launch, delete files with no record.
- If the original is only in iCloud, download it with visible progress and a cancel button.
- If a batch needs more than 500 MB, show the size and ask before continuing.
- Set file protection to `completeUntilFirstUserAuthentication`.
- Leave these files in device backups, since there is no sync in version 1.

## 5. The lock

### Unlocking

A place unlocks when all of these are true:

1. The app has **precise** location. If only approximate location is allowed, explain why and request temporary full accuracy.
2. The latest location fix is less than 15 seconds old.
3. Its accuracy is 50 m or better, or 100 m or better after 15 seconds of trying.
4. The distance to the place is 75 m or less.

An open place locks again after two fixes in a row beyond 110 m. The gap between 75 m and 110 m stops it flickering when GPS drifts. Going to the background ends the open state; coming back checks location again.

If several places are in range, all of them open, nearest first.

### Enforcing it

- One type, `UnlockGate`, decides whether a place is open. It is the only code that hands out media, thumbnails, notes or dates to the interface.
- Views for locked places receive a `LockedPlace` value containing only `id`, name, coordinate and memory count. Content can't leak by accident because the view never has it.
- Logs, notifications and accessibility labels must not describe locked content.

This lock is part of the experience, not security. The originals are still in the user's Photos app, and the app shouldn't claim otherwise.

### What a locked place shows

A pin on the map with the place name, how many memories are there and how far away it is. No date, thumbnail, type or note.

### Edits and deletion

- A memory can be edited, moved or deleted while its place is open.
- For 24 hours after saving, its location can also be corrected from anywhere, in case the pin was wrong. This screen doesn't show the content.
- A locked place can be deleted from the map, with a confirmation stating how many memories will be removed. It is never previewed.
- Deleting a memory removes the app's copy only. Say so in the confirmation.
- A place with no memories left is removed.

## 6. Suggestions from Photos

### What iOS allows

Apps are not woken up when a photo is taken. So the app looks for new photos **when it is opened**, plus an occasional background check that iOS may or may not run. Don't promise instant prompts anywhere in the interface.

### Permission

| Access | Behaviour |
| --- | --- |
| Full | Scan for new photos and make suggestions |
| Limited | Suggest only from the photos the user shared, with a button to share more |
| Denied | No suggestions. "Add from Photos" still works through the system picker, which needs no permission |

### First scan

After permission is granted, ask how far back to look: **only new photos from now on**, **the last 30 days**, **the last year**, or **everything**. Default to 30 days. Scan in batches off the main thread and show results as they arrive.

### Later scans

Store a PhotoKit persistent change token and call `fetchPersistentChanges(since:)` on each launch and return to the foreground. If the token has expired, scan by creation date from the last successful scan. Save the new token only after the scan's results are stored.

### What to leave out

- Screenshots, hidden photos, and anything not in the user's own library (shared albums, synced items)
- Photos already saved or skipped
- Photos taken inside an ignored area
- Extra shots in a burst; use the one iOS picked

### Grouping into moments

Sort photos by time. Start a new moment when the gap is over 2 hours or the distance from the moment's first located photo is over 150 m. Photos without a location join a moment by time alone, but are marked as needing a location.

### The suggestion screen

One card per moment, newest first: place name, date and time, and a grid of its photos and videos.

- Nothing is preselected. Tap to choose, or "Select all".
- **Save** stores the chosen items and marks the rest of that moment as skipped.
- **Skip** marks the whole moment as skipped, with an undo for a few seconds.
- **Not now** leaves the moment for later.
- **Don't suggest from here** creates an ignored area. Offer it after the user skips two moments at the same place.
- An optional note can be added before saving.

Skipped photos can still be added through "Add from Photos".

After saving, a short animation shows the memories being sealed at the place. If the user is standing there now, the place stays open until they leave.

### When the location is missing

Ask **"Where was this?"** with these choices:

1. **A suggestion**, if another photo taken within 2 hours has a location: "You were at Riverside Park 20 minutes earlier. Was it here?" It must be confirmed, never applied silently.
2. **I'm here now**, using the current location.
3. **Search** for a place or address.
4. **Drop a pin** on the map.
5. **Skip this one.**

One answer can be applied to every photo in the moment that lacks a location. A photo can't become a memory without a location.

If the date is missing or clearly wrong (in the future, or before 1990), ask for that too. The user can also correct the date before saving.

### Reading metadata

- Time: `PHAsset.creationDate`. Location: `PHAsset.location`. Ignore invalid coordinates and exactly 0,0.
- Direction: when copying a photo, read `GPSImgDirection` and `GPSImgDirectionRef` from its EXIF data. Use it only if it refers to true north. Videos usually have no direction, and that's fine.
- For items from the system picker, read time and location from the file itself. The user may have stripped the location, so handle it as missing.

## 7. Seeing a memory

This is the heart of the app. When a place is open, the main button becomes **Look around**.

1. The camera opens in an AR view.
2. Memories float as cards about 2 m away, roughly at eye level.
3. A memory with a saved direction appears that way, so you face the same view as when you took it. Others are spread in an arc in front of you.
4. Small arrows at the screen edge point toward cards out of view.
5. Tap a card to bring it forward full screen, with its date, how long ago it was, and the note. Videos play with sound, following the silent switch.
6. Show at most 8 cards at once, with a control for the next set.

**Details**

- Use `ARWorldTrackingConfiguration` with `worldAlignment = .gravityAndHeading`. North should be -Z and east +X; confirm on a real phone.
- Don't use `ARGeoTrackingConfiguration`. It only works in certain cities.
- Position cards by direction, not by exact GPS point. GPS isn't accurate enough to pin a card to a doorstep, and a card that's 20 m off feels broken.
- If the compass is unreliable, use the arc for everything.
- Show thumbnails on cards and load full media only when tapped. Play one video at a time.
- Stop the AR session when the view closes, the app leaves the foreground, or the place locks. If the user is watching a memory when it locks, let them finish it.
- **Without the camera:** if permission is denied, AR is unavailable, or the user prefers it, show the open memories as a simple full-screen gallery. VoiceOver users get this by default.

## 8. Making a memory on the spot

The **+** button offers **Photo**, **Video**, **Note** and **Add from Photos**.

- New captures use the current time, location and camera direction.
- Videos can be up to 3 minutes.
- Photos and videos made in the app are also saved to the Photos library by default, so they aren't lost if the app is deleted. This can be turned off. Request add-only access if full access wasn't granted, and record the new asset as `saved` so it's never suggested back.
- If no accurate location is available, use the "Where was this?" screen.

## 9. Arriving at a place

If the user allows it, the phone notices when they return to a memory, even with the app closed.

- **Text:** "You left something here." with the place name. Never include the photo, date or note. Tapping it opens the app, which checks precise location before unlocking.
- **Background access:** this needs "Always" location permission. Without it the app works fully, just without arrival notifications.

### Working within the 20-geofence limit

iOS allows about 20 monitored areas per app. With 20 places or fewer, monitor them all. With more:

1. Monitor the 19 nearest places, each with a 150 m radius.
2. Use the last slot for a circle around the user. Its radius is the distance to the nearest *unmonitored* place, minus 150 m, with a floor of 200 m and a ceiling at the system maximum.
3. When the user leaves that circle, choose again.

Also choose again when places are added or removed and when the app opens. Check in the documentation how `CLMonitor` relaunches the app and what must be recreated at launch, then test it on a phone with the app closed.

### When to notify

Send only if **all** are true:

- The user has left this place since the memory was saved, and has been away at least 12 hours.
- This place hasn't notified in the last 30 days.
- Fewer than 2 arrival notifications have been sent today.
- The place isn't inside an ignored area.

Without these limits, a memory saved at home would notify every evening.

## 10. Screens

| Screen | Contents |
| --- | --- |
| **Onboarding** | Three short pages explaining the idea, then Photos permission and the look-back choice |
| **Map** (home) | Pins for all places, open ones glowing. A bottom card shows the nearest place and its distance, or **Look around** when one is open |
| **Suggestions** | Moments waiting for an answer, with a badge showing the count |
| **Look around** | The AR view, or the gallery |
| **Capture** | Photo, video or note |
| **Settings** | Permissions and their status, notifications, ignored areas, save captures to Photos, storage used, delete everything |

There is no search and no list of memories, by design.

### Asking for permission

Ask only at the moment it's needed, after one sentence explaining why:

| Permission | When |
| --- | --- |
| Photos | During onboarding |
| Location while using | First time the map opens |
| Precise location | When trying to unlock with approximate location |
| Camera | First "Look around" or capture |
| Microphone | First video |
| Notifications, then Always location | After the first memory is saved, as an optional "Tell me when I'm back" |

Every permission can be refused without a dead end. Show what still works and a link to iOS Settings.

### States to design

- No memories yet
- No photos to suggest
- Finding your location
- Location too inaccurate: "Try moving outside"
- Close but not there: show the distance remaining
- Offline: locking, unlocking and viewing must all work without internet. Place names and map tiles may be missing; fill in names later
- Phone storage full while saving: nothing half-saved, clear message

### Look and feel

Quiet and personal. Dark-friendly, large imagery, little text, no streaks or scores. Opening a place is the one moment that gets a real animation and a haptic. Support light and dark mode, Dynamic Type, VoiceOver and Reduce Motion. Use system fonts and SF Symbols. Keep all text in a string catalog.

## 11. Privacy

- Memories stay on the phone. The app has no backend, analytics or third-party code.
- The exception to disclose: Apple Maps receives coordinates and search text to draw maps and look up names. iOS device backups may also include the app's files.
- Info.plist needs plain-language reasons for: photo library access, photo library add, location while in use, location always, temporary full accuracy, camera and microphone.
- Include a privacy manifest and declare any "required reason" APIs used.
- **Delete everything** removes all records, files, geofences and pending notifications, and never touches Photos.

### Later: iCloud sync

Version 1 keeps memories on one phone, recovered only through a device backup. The natural next step is syncing through the user's own private iCloud database, which still needs no server but does need the paid Developer Program. Don't build it now; just keep the data model compatible.

## 12. Build order

Build one milestone at a time. Each ends with a working app, passing tests and a commit.

**1. Foundation.** Project, folder layout, models, media file storage, `MemoryCore` with tests.
*Done when:* the app launches, and tests cover distance, place matching, unlocking and relocking.

**2. Map and lock.** Location permission, live location, map pins, `UnlockGate`, photo and note capture, simple gallery.
*Done when:* a memory made at one simulated location is locked at another and opens on return.

**3. Photo suggestions.** Permission, scanning, grouping, suggestion cards, saving, skipping, "Where was this?", ignored areas, "Add from Photos".
*Done when:* a photo with a location can be saved in a few taps, one without a location asks for it, and nothing is ever suggested twice.

**4. Look around.** The AR view, card placement, video capture and playback, fallbacks.
*Done when:* on a real iPhone, a photo with a saved direction appears that way, and the feature still works with the camera denied.

**5. Arrival notifications.** Geofence selection, notification rules, relaunch handling.
*Done when:* on a real iPhone with the app closed, returning to a place notifies once and doesn't repeat.

**6. Polish.** Onboarding, empty and error states, accessibility, settings, app icon, privacy manifest.
*Done when:* every state in section 10 has been seen on screen and the app is usable with VoiceOver and the largest text size.

## 13. Tests that matter

**Automated, in `MemoryCore`:**

- Unlock at 74 m but not 76 m; poor accuracy doesn't unlock; an old fix doesn't unlock
- No flicker while moving between 75 m and 110 m; one stray fix doesn't relock
- Distance is right across the 180° meridian and near the poles
- A memory 39 m from a place joins it; one 41 m away creates a new place; the nearest place wins
- Grouping handles time gaps, movement, missing locations and an empty library
- Geofence selection with 0, 20, 21 and 500 places
- Every notification rule, including a daylight saving change

**Automated, in the app:**

- `LockedPlace` contains no content fields
- A failed or cancelled save leaves no record or file behind
- Rescanning never suggests an answered photo
- An expired change token falls back to a date scan

**By hand on a real iPhone:**

- Save a memory, walk away until it locks, walk back until it opens
- The same indoors, and between tall buildings
- An iCloud-only photo on a slow connection
- Full, limited and denied Photos access
- Arrival with the app closed, and after restarting the phone
- A library with more than 10,000 photos stays responsive

## 14. Instructions for Claude Code

- Read this whole file first. Then plan milestone 1 only, and wait for approval before starting each later milestone.
- Check current Apple documentation for PhotoKit, `CLMonitor`, MapKit geocoding and ARKit before using them. Don't rely on memory for API names.
- Use Swift 6 strict concurrency. Keep file and photo work off the main thread.
- Put services behind protocols so location, photos and time can be faked in tests and previews.
- Build and run the tests before calling a milestone done. If something needs a real iPhone, say it's untested and give the steps to try.
- Building iOS needs macOS and Xcode. If they aren't available, say so instead of claiming the app compiles.
- Don't add features, packages or a backend that this file doesn't ask for. If something here turns out to be impossible, stop and explain the options.

**Starting prompt:**

> Read SPEC.md in full. Then make a plan for milestone 1 only, list anything unclear or that conflicts with current Apple documentation, and wait for my go-ahead before writing code.

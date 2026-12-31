# Linger: build spec

The app was called DSBL while it was being planned, and the repository still is. This file is the source of truth for the app. Where it says "decided", build it that way. Where it says "check", confirm against the current Expo documentation, or on a real iPhone, before relying on it.

## 1. The app in short

A private iPhone app that ties your own photos, videos and notes to the places where they happened. A memory stays locked until you are physically back at that place. Then you hold up your camera and see it there.

It fills itself from your photo library: the app finds photos you've taken, reads the time and location already stored in them, and asks which ones you want to keep as memories.

### Rules that must always hold

1. **Private unless you share it.** A memory stays on the phone unless its owner picks friends to share it with or turns on backup. An account is needed only for those. There are no feeds or followers, and a profile can be opened only by friends.
2. **Location is the only lock.** Time and weather never affect whether a memory opens. The date is shown once it's open.
3. **No way around the lock.** No preview, search, scrolling or payment reveals a locked memory.
4. **Nothing is saved without asking.** The app suggests; the user chooses.
5. **The photo library is safe.** The app never edits or deletes anything in Photos.

### Not in version 1

Android, iPad layouts, a web version, AI captions, editing tools, payments, analytics, iCloud sync (see section 12).

## 2. Platform

The app is built by two people, one on Windows and one on a Mac. Everything here must be workable from both.

| Choice | Decision |
| --- | --- |
| App type | iPhone app in TypeScript with Expo and React Native |
| Expo version | SDK 58, unless Expo Go in the App Store supports only a newer one (see section 3) |
| Navigation | `expo-router` |
| Data | `expo-sqlite` for records, `expo-file-system` for photos and videos |
| Photo library | `expo-media-library`, plus `expo-image-picker` for manual adding |
| Location | `expo-location` |
| Map | `react-native-maps`, using Apple Maps |
| Camera view | `expo-camera` with `expo-sensors` (`DeviceMotion`) and compass heading |
| Media | `expo-image`, `expo-video`, `expo-image-manipulator` |
| Notifications | `expo-notifications`, local only |
| Background work | `expo-task-manager`, `expo-background-task` |
| Friends' server | Supabase: `supabase/schema.sql`, then `profiles.sql`, `doodles.sql` and `limits.sql`, called with `@supabase/supabase-js` |
| Animation | `react-native-reanimated`, `expo-haptics` |
| Tests | Jest with `jest-expo` |

Install packages with `npx expo install <name>` so their versions match the SDK. Don't add other packages with native code without asking: they stop the app from opening in Expo Go, which the Windows developer relies on. That is also why the map isn't `expo-maps` and location isn't `expo-location/next`, neither of which is listed as working in Expo Go.

A website can't scan the photo library or notice arrivals in the background, so the Next.js starter in this repo can't be the app.

### Repo layout

```
SPEC.md
src/, package.json, ...      existing Next.js starter, left alone
mobile/                      the app
  app.config.ts              name, bundle ID, permission text, plugins
  eas.json                   cloud build profiles
  src/
    app/                     screens and routes only
    features/                onboarding, suggestions, map, reveal, capture, settings
    services/                photos, location, geofencing, notifications, media files
    db/                      schema, migrations, queries
    core/                    pure logic with its tests
```

- `mobile/` has its own `package.json` and lockfile. Run its commands from inside that folder.
- `src/core/` holds the logic that can be wrong in quiet ways: distance, place matching, unlocking, grouping, geofence selection, card direction and notification limits. It imports nothing from React Native or Expo and takes the time as an argument, so its tests run on any computer.
- The root `tsconfig.json` and ESLint config currently cover every folder. Exclude `mobile/` from both, or the website's checks will fail on app code.
- The root `AGENTS.md` is about Next.js. Give `mobile/` its own `AGENTS.md` pointing to this spec and saying the Next.js notes don't apply there.
- The website may later host the privacy policy and support pages the App Store requires.

## 3. Working on it together

### What each computer can do

| | Windows | Mac |
| --- | --- | --- |
| Write code, run tests | Yes | Yes |
| Run on an iPhone with Expo Go | Yes | Yes |
| iPhone simulator | No | Yes, with Xcode |
| Full build on your own iPhone | Expo cloud build, needs the paid Apple Developer Program | Xcode with a free Apple ID, reinstall every 7 days |

Each person needs an iPhone. The simulator can't stand in for real photos, GPS, the compass or the camera.

### Setup on both computers

1. Install Git, Node 22 and Claude Code, and clone this repo.
2. Create a free Expo account and install **Expo Go** from the App Store.
3. In `mobile/`, run `npm install`, then `npx expo login`, then `npx expo start`.
4. Sign in to Expo Go with the **same Expo account** used on that computer. On an iPhone, the project won't open otherwise.
5. Open the project from Expo Go. The phone and computer should be on the same Wi-Fi.

On the Mac, also install Xcode. `npx expo run:ios --device` then builds the full app onto a connected iPhone.

**Check the Expo version first.** Expo Go on an iPhone runs only one SDK version. Before creating the project, look up which one the App Store version supports and create the project with it, for example `npx create-expo-app@latest mobile --template default@sdk-58`. Upgrade together, in a pull request of its own.

### What works in Expo Go

| Works | Needs a full build |
| --- | --- |
| Photo library, map, location while open, camera view, capture, saving | Arrival alerts with the app closed |
| All of `core/` and its tests | The app's own name, icon and permission messages |

So milestones 1 to 4 can be done by both people without paying for anything. When a screen depends on something missing from Expo Go, show a short "needs a full build" message there instead of crashing.

### Testing out in the world

- Away from home Wi-Fi, run `npx expo start --tunnel` and leave the computer on. A full build that doesn't depend on the computer is better for long walks.
- Build a **developer screen**, hidden in released versions, that can fake the current location and its accuracy and shows live distance to each place. Without it, the Windows developer would have to go outside to test every change.

### Full builds

- **Free, on the Mac:** use a bundle ID of its own, such as one ending in `.dev`, because two Apple accounts can't share one. Set `enableRemoteNotifications: false` for `expo-notifications`: free accounts can't sign apps that use remote push, and this app needs only local notifications.
- **Cloud, from either computer:** `eas build --platform ios --profile development`. This needs one paid Apple Developer membership ($99 a year), and both phones can be registered under it. Expo's free plan has a monthly limit on iOS builds, so make one only when native settings or packages change.
- TestFlight and the App Store need the same membership.

### Sharing the code

- Never work directly on `main`. One branch and one pull request per piece of work, reviewed by the other person.
- Pull `main` before starting and merge often, at least every couple of days.
- Agree before changing shared things: `db/` schema, `core/` types, `app.config.ts` and packages. Make those changes in small pull requests of their own.
- Database changes are always a new numbered migration. Never edit one that has been merged.
- Add a CI job for `mobile/` that runs type checking, lint and tests. It needs no Mac.
- Commit an `.editorconfig` and `.gitattributes` with `* text=auto eol=lf`, so Windows and Mac line endings don't create false changes.
- Never commit Apple credentials, Expo tokens or `.env` files.

## 4. Constants

Keep these in one file, `mobile/src/core/tuning.ts`. They are starting values to adjust after walking around with the app.

| Name | Value | Meaning |
| --- | --- | --- |
| `placeMergeDistance` | 7 m | A new memory this close to an existing place joins it |
| `unlockRadius` | 10 m | How close you must be to open a place |
| `viewRadius` | 100 m | How close you must be to see that something is there |
| `relockDistance` | 15 m | How far you must go before it locks again |
| `awayDistance` | 110 m | How far you must have been for opening it to count as coming back |
| `goodAccuracy` | 10 m | GPS accuracy needed to unlock right away |
| `fallbackAccuracy` | 25 m | Accuracy accepted after 15 seconds of trying |
| `arrivalRadius` | 100 m | Background geofence size. iOS doesn't notice smaller ones reliably |
| `momentGap` | 2 hours | A longer gap between photos starts a new moment |
| `momentDistance` | 150 m | A bigger move between photos starts a new moment |
| `placeNotifyCooldown` | 30 days | Minimum time between arrival notifications for one place |
| `dailyNotifyLimit` | 2 | Most arrival notifications per day, all places |

Finding the spot is part of the experience, so a place opens only within a few steps. The cost: phone GPS can be tens of metres off near buildings or indoors, and the location stored in the photo has its own error, so sometimes nothing opens in the right place. The orbs seen from 100 m help people search. Raise `unlockRadius` first if that happens too often.

## 5. Data model

Stored in SQLite. Turn on foreign keys. Store times as UTC milliseconds and IDs as UUIDs made in the app.

**Place**: a spot with one or more memories.

- `id`, `latitude`, `longitude` (fixed when the place is created)
- `name` (from reverse geocoding, editable)
- `createdAt`, `firstReturnAt`, `lastOpenedAt`, `lastNotifiedAt`, `lastExitAt`
- `seal` (optional: heart, star, cat, leaf, cup, music note, house or sun). The user's own symbol, not memory content, so a locked place may show it. It moves along when the whole place is moved. It stays on this phone: it is not sent to friends or backed up.

**Memory**: one photo, video or note.

- `id`, `kind` (`photo`, `video`, `note`)
- `capturedAt`, `timeZoneID` (time zone at the place if known, otherwise the phone's)
- `latitude`, `longitude`, `horizontalAccuracy` (optional)
- `locationSource` (`photoMetadata`, `currentLocation`, `userPicked`)
- `heading` (optional compass direction the camera faced, degrees from true north)
- `note` (optional text)
- `doodle` (optional): what was drawn, typed or stuck on it, as a short text (`core/doodle.ts`) of pixel strokes, stickers and captions on a grid shaped like the picture, at most 16,000 characters. The media file is never changed. It is content, so it reaches screens only through the lock. With `supabase/doodles.sql` on the server it is shared, backed up and kept with reports.
- `mediaFilename`, `thumbnailFilename` (optional)
- `sourceAssetID` (optional ID of the photo in the library)
- `savedAt`
- `placeID`

**AssetDecision**: tracks each photo the scan found, so the app never asks twice and "Not now" isn't lost.

- `assetID`, `decision` (`pending`, `saved`, `skipped`), `decidedAt`
- `capturedAt`, `latitude`, `longitude` (optional, used to group pending photos)

**IgnoredArea**: a place the user doesn't want suggestions from, such as home.

- `id`, `name`, `latitude`, `longitude`, `radius` (default 150 m)

**Setting**: `key` and `value`, including the time of the last successful photo scan and the monitored geofences.

**FriendPlace**: a copy of what the server says about a place a friend shared: who, where, its name and how many memories. Never what they are.

**Share**: a memory the server has or should have: `memoryID`, `accountID`, the chosen `people` (none if it is only backed up), and what was last `sent`, so sharing and backup catch up after being offline.

### Media files

- **Copy, don't link.** Saving a memory copies the photo or video into the app's document folder. If the original is later deleted from Photos, the memory survives.
- Store only filenames in the database. The full folder path can change when the app is updated.
- Photos: JPEG at high quality, longest side up to 2560 px, never enlarged. Videos: copied as they are, because Expo has no built-in video compression. Live Photos are saved as stills.
- Write the file first, then the record. On launch, delete files with no record.
- If the original is only in iCloud, asking for its file downloads it, which can take a while. Show that it is working and let the user carry on without it. Discard the result if they do.
- If a batch needs more than 500 MB, show the size and ask before continuing.
- Leave these files in device backups, since there is no sync in version 1.

## 6. The lock

### Unlocking

A place unlocks when all of these are true:

1. The app has **precise** location. If the permission reports `reduced` accuracy, explain why it matters and link to iOS Settings to turn on Precise Location.
2. The latest location fix is less than 15 seconds old.
3. Its accuracy is 10 m or better, or 25 m or better after 15 seconds of trying.
4. The distance to the place is 10 m or less.

An open place locks again after three fixes in a row beyond 15 m. The gap between 10 m and 15 m stops it flickering when GPS drifts. Going to the background ends the open state; coming back checks location again.

If several places are in range, all of them open, nearest first.

From 10 m to 100 m a place stays locked but can be seen: Look around shows one orb in its direction, with its owner's name and how much closer to get. It dims with distance and can't be opened. This needs a fix accurate to 25 m.

Within 10 m of a place that hasn't opened yet, because the GPS is still settling, the app says it is checking your location instead of how much closer to get.

### Enforcing it

- One module, `unlockGate`, decides whether a place is open. It is the only code that hands out media, thumbnails, notes or dates to the interface. Screens never query memories directly.
- Screens for locked places receive a `LockedPlace` object containing only `id`, name, coordinate and memory count. Content can't leak by accident because the screen never has it.
- Logs, notifications and accessibility labels must not describe locked content.

This lock is part of the experience, not security. The originals are still in the user's Photos app, and the app shouldn't claim otherwise.

### What a locked place shows

A pin on the map with the place name, how many memories are there and how far away it is. Within 100 m, also an orb in the camera. No date, thumbnail, type or note.

**Show far memories as a glow** in Settings, off by default, replaces the pins of locked places more than 100 m away. A soft light with a spark in the middle marks an area of about 70 m that the place is somewhere in, brighter the more memories the area holds. It is placed from the area, never from the place, and shrinks as the map is zoomed out, as pins do. Nearby glows join when zoomed out. Tapping one opens its place, or a list if there are several, so they can still be renamed or deleted. The pin appears within 100 m.

### Edits and deletion

- A memory can be edited, moved or deleted while its place is open.
- The screen shown right after saving can also edit what was just saved (note and drawing), open or not, for 10 minutes. It was just in the user's hands, so this previews nothing old. Once that screen is closed, it is locked like any other.
- For 24 hours after saving, its location can also be corrected from anywhere, in case the pin was wrong. This screen doesn't show the content. A name the user typed stays when the whole place moves.
- A locked place can be deleted from the map, with a confirmation stating how many memories will be removed. It is never previewed.
- Deleting a memory removes the app's copy only. Say so in the confirmation.
- A place with no memories left is removed.

## 7. Suggestions from Photos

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

Each time the app opens or returns to the foreground, ask the library for photos **modified** since the last successful scan, minus one day of overlap. While access is limited, and the first time it is full, go through everything since the look-back date instead, because allowing the app to see a photo doesn't change the photo. Skip any that are already recorded, and any taken before the look-back date the user chose. Store new finds as `pending`, then save the new scan time. Suggestions are built from pending photos, so a moment left for later is still there next time. Drop pending photos that have since been deleted from the library.

While the app is open, also listen for library changes and scan again shortly after one.

### What to leave out

- Screenshots, hidden photos, and anything not in the user's own library (shared albums, synced items). Check which of these `expo-media-library` already leaves out
- Photos already saved or skipped
- Photos taken inside an ignored area. They are recorded but hidden, so removing the area brings them back. The same goes for photos from before the look-back date when it is made later
- Screen recordings
- Extra shots in a burst; use the one iOS picked

### Grouping into moments

Sort photos by time. Start a new moment when the gap is over 2 hours or the distance from the moment's first located photo is over 150 m. Photos without a location join a moment by time alone, but are marked as needing a location.

### The suggestion screen

One card per moment, newest first: place name, date and time, and a grid of its photos and videos.

- Nothing is preselected. Tap to choose, or "Select all".
- Press and hold a picture, here or in "Add from Photos", to see it large or play the video before choosing. VoiceOver has a "View larger" action. A video's original is fetched only when held. Never used for saved memories.
- **Save** stores the chosen items and marks the rest of that moment as skipped.
- **Skip** marks the whole moment as skipped, with an undo for a few seconds.
- **Not now** leaves the moment for later, until the app restarts. It says so, with an undo like Skip's.
- A pencil beside the card's date shows that tapping the date changes it.
- The buttons read "Never suggest" (Skip) and "Ask later" (Not now). With only some of a moment picked, the card says how many won't be suggested again. With VoiceOver on, the undo stays until the next skip.
- **Don't suggest from here** creates an ignored area. Offer it after the user skips two moments at the same place.
- Notes and drawings are added after saving, with the edit button.
- The small pictures of library items are kept in the cache for 7 days, so the grid is filled in when the app is opened again. "Delete everything" removes them.

Skipped photos can still be added through "Add from Photos". If the picked items can't be fetched, the screen says some may be only in iCloud and offers "Choose again" and "Cancel". It never claims the phone is offline.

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

- Use `Query` from `expo-media-library`, in pages. `exeForMetadata()` returns times and types in one call but not locations; read those with `getLocation()` after filtering, a few at a time. If that is too slow on a big library, `getAssetsAsync` from `expo-media-library/legacy` returns locations in bulk on iPhone.
- Ignore invalid coordinates and exactly 0,0.
- Direction: only when saving a photo, read `GPSImgDirection` and `GPSImgDirectionRef` from its EXIF data. Doing this during a scan could download every photo from iCloud. Use the direction only if it refers to true north. Check the exact key names on a real photo. Videos usually have no direction, and that's fine.
- For items from the system picker, request EXIF data and read time and location from it. Treat either as missing if it isn't there, which will be common for videos.

## 8. Seeing a memory

Full screen, a photo or video shows two lines of its note, on a soft dark label with the date so both can be read over a bright picture. A longer one has "Read more", which opens it in a scrolling panel; "Show less" or swiping away closes it.

Pinch a photo, or double-tap it, to look closer (up to 4×). While zoomed, its note, date and buttons are hidden and dragging moves around the photo. The larger preview zooms the same way.

This is the heart of the app. When a place is open or within 100 m, the main button becomes **Look around**.

1. The camera opens full screen.
2. Memories float over the view, roughly at eye level, each as a glowing yellow orb with its owner's avatar in it and their name underneath. Without an account there is no avatar, and the orb is plain. Tapping an orb turns it into the memory's card for the rest of the visit.
3. A memory with a saved direction appears that way, so you face the same view as when you took it. Others are spread in an arc in front of you the first time, and stay there from then on.
4. Small arrows and a faint glow at the screen edge point toward memories out of view.
5. Tap a card to bring it forward full screen, with its date, how long ago it was, and the note. Videos play with sound, following the silent switch.
6. Show at most 8 cards at once, with a control for the next set.
7. Opening the orb of a friend's memory makes a little pixel character of them, drawn from their avatar from head to toe, crouch for a moment, hop out of it and land beside the card with their name (on the left if there is only room there). It squashes briefly on landing and stands up, and the card unfolds as it lands. The crouch and squash are poses drawn in pixels, never a stretched picture. It waves once it has stood up and whenever it comes back into view, then bobs gently. With Reduce Motion on it stands there still. Until the orb is opened, the avatar on it is all there is of them. Tapping the character makes it hop and opens the memory. This isn't where they are now: nothing about their position is sent or stored.

**Details**

- This is the live camera with cards drawn over it, not Apple's ARKit. Cards are placed by direction only, so they turn with the phone but don't stay fixed as you walk. That suits the idea: GPS isn't accurate enough to pin a card to a doorstep, and a card that's 20 m off feels broken.
- Work out where the camera points from `DeviceMotion` rotation, which on iPhone is measured from magnetic north. Correct it to true north using the difference between `trueHeading` and `magHeading` from `watchHeadingAsync`. Don't use compass heading alone: it becomes unreliable when the phone is held upright, which is exactly how it's held here.
- Put that maths in `core/` as a plain function from rotation to direction and tilt, and from there to a screen position. Test it with recorded readings. Check on a phone facing north, east, south and west, tilted up and down, and across the 359° to 0° change.
- Smooth the movement, and animate it off the JavaScript thread with Reanimated so cards don't stutter.
- If the compass is poor when the view opens, use the arc for everything and say how to improve it. Move cards to their own places once it gets better, but never back: the gyroscope holds the view steady.
- Show thumbnails on cards and load full media only when tapped. Play one video at a time.
- Stop the camera and sensors when the view closes or the app leaves the foreground. The camera stays on when a place locks, so people can walk on to the next. If the user is watching a memory when it locks, let them finish it.
- **Without the camera:** if permission is denied, sensors are unavailable, or the user prefers it, show the open memories as a simple full-screen gallery, oldest to newest by capture date. VoiceOver users get this by default. If the camera was refused, the gallery says it is off for Linger, with an Open Settings button (not for those who prefer the gallery or use VoiceOver).

True AR, where cards stay fixed as you walk around them, could come later. It needs a package that doesn't run in Expo Go.

## 9. Making a memory on the spot

The **+** button offers **Photo**, **Video**, **Note** and **Add from Photos**.

- New captures use the current time, location and camera direction.
- The photo camera is framed at 3:4 upright, the sensor's own shape, so the saved photo is exactly what was framed and isn't cropped to the screen's. A photo taken with the phone sideways is saved and reviewed wide, at 4:3.
- A **Photo | Video** switch above the shutter changes between the two without leaving the camera. It keeps the front or back camera and turns the flash or light off. It is hidden while a photo is being taken or a video recorded.
- Videos can be up to 3 minutes.
- A note memory is made by writing its words; a video is kept or retaken. A photo can also be edited before it is saved, with **Edit Photo** beside Save and Retake (see **Editing** in section 11). Retaking an edited photo asks first.
- Pinch the camera to zoom in, up to a few times. While zoomed a label says how far and a tap on it resets. VoiceOver adjusts the zoom on the picture. Switching cameras resets it.
- On the back camera a button gives flash Off, Auto or On for photos, and a light On or Off for video, also while recording. The front camera has no button. Neither zoom nor flash is remembered after the screen is closed.
- A video just recorded can be watched before saving or retaking it. It doesn't play until asked.
- Cancel, Retake and close ask "Discard?" before throwing away a typed note or a video, including one still recording. A photo is retaken at once.
- Photos and videos made in the app are also saved to the Photos library by default, so they aren't lost if the app is deleted. This can be turned off. Ask for write-only access if full access wasn't granted, and record the new asset as `saved` so it's never suggested back. For photos, include the location in the EXIF data. Videos saved this way may have no location in Photos.
- If no accurate location is available, use the "Where was this?" screen. There, **I'm here now** waits up to 10 seconds for one. If location or Precise Location is off, it says so and offers iPhone Settings. Choosing anything else stops the wait, so a late location is never applied.
- If the location is usable but rougher than 25 m, say before saving about how far off the memory may be, and again after saving, with how to move it within 24 hours. This never stops or delays the save.

## 10. Arriving at a place

If the user allows it, the phone notices when they return to a memory, even with the app closed.

- **Text:** "You left something near here." with the place name. Never include the photo, date or note. Tapping it opens the app, which checks precise location before unlocking.
- **Background access:** this needs "Always" location permission. Without it the app works fully, just without arrival notifications.

### Working within the 20-geofence limit

iOS allows about 20 monitored areas per app. With 20 places or fewer, monitor them all. With more:

1. Monitor the 19 nearest places, each with a 100 m radius.
2. Use the last slot for a circle around the user. Its radius is the distance to the nearest *unmonitored* place, minus 100 m, but at least 200 m and at most 50 km.
3. When the user leaves that circle, choose again.

Also choose again when places are added or removed and when the app opens.

**Details**

- Use `startGeofencingAsync` with a task defined through `TaskManager.defineTask` at the top level of a file loaded at startup, not inside a component. iOS can start the app in the background just to run it.
- Each call replaces the full list of monitored areas, so always pass all of them.
- iOS reports the current state of every area when monitoring starts. Don't treat "already inside" as an arrival.
- The task must work with no screen open: read the database, apply the rules below, send a local notification and finish quickly.
- This doesn't work in Expo Go. Test it in a full build with the app closed.

### When to notify

Send only if **all** are true:

- The user has left this place since the memory was saved, and has been away at least 12 hours.
- This place hasn't notified in the last 30 days.
- Fewer than 2 arrival notifications have been sent today.
- The place isn't inside an ignored area.

Without these limits, a memory saved at home would notify every evening.

## 11. Screens

| Screen | Contents |
| --- | --- |
| **Onboarding** | Three short pages explaining the idea, then Photos permission and the look-back choice |
| **Tutorial** | A tour of every page for new users, one part at a time, with Skip on every step |
| **Map** (home) | Pins for all places, open ones glowing, or glows for far ones if chosen in Settings. A bottom card shows the nearest place and its distance (tap it to centre the map there), or **Look around** when one is open. Tapping a place more than 100 m away also zooms in on it, as closely as the arrow button does on the user; a glow zooms to its rough area, or to fit every place it stands for. An eye button chooses which pins show: all, only mine, only friends' or none; hidden memories still open on arrival. Clouds drift slowly around the edges, thickest at the very edge, never reaching far into the map, and still with Reduce Motion on, and a faint glow there points toward the nearest shown places out of view. Two dashed, see-through rings around the user show how near a place must be to open and to be seen. A beam on the user's dot shows which way the phone points, wider when the compass is less sure and absent when it doesn't know. Pins and the user's dot have one size close up and shrink with the map when it is zoomed out, down to small dots, with the glow around open pins drawn in to a narrow rim. Open pins with their glow keep to just under half the width of the 10 m ring, so they don't hide it, and stay small dots once the ring is too small to draw. The app draws them on top of the map, because the map's own markers can't do that. The map can't be turned or tilted. A Friends button shows waiting requests |
| **Suggestions** | Moments waiting for an answer, with a badge showing the count |
| **Look around** | The camera view, or the gallery |
| **Capture** | Photo, video or note |
| **Settings** | Tutorial (starts it again from the beginning), light, dark or automatic appearance, permissions and their status, notifications, which memories the map shows, whether far ones show as pins or a glow, backup, ignored areas, save captures to Photos, storage used, the privacy policy, terms, contact and licences, delete everything |
| **Friends** | Sign in, username, the first avatar, adding by username, requests, friends with their avatars, blocked people, account |
| **Profile** | The user's own: avatar, username, a short bio, and how many memories and friends they have. A friend's: avatar, username, bio, since when they are friends, the places they shared, removing and blocking |
| **Nearby** | People within about 150 m who have this screen open |
| **Developer** | Fake location and live distances. Development only |

Tapping a place that is locked and not nearby offers **Directions**, which opens a route in Apple Maps. Only a coordinate is sent: no names and nothing about the memory. With far places shown as glows it is the rough area, and the button says **Directions to the area**.

After saving, the screen shows what was saved, each with an edit button beside it, and stays until Done is tapped. Beside Done, **Discard** asks "Are you sure you want to discard this memory?" and, if confirmed, deletes what was just saved (all of it, after a batch). A copy in Photos stays, and a discarded library photo isn't suggested again. After saving to one place, a seal can be stamped on it; choosing is optional. The user's own places can change or remove theirs with **Change seal**. A pin shows its seal as a small badge on the corner, told apart by shape. Friends' pins have none.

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

### Editing

One full-screen editor, laid out like Snapchat's, does all of it: from Edit Photo right after taking a photo, from the edit button after saving, or on the user's own memory while its place is open. The buttons sit over the picture and get out of the way while a finger is at work.

- **Text:** tap the picture, or the **T** button. While typing, the box stays between the buttons and the keyboard and scrolls, and enlarged text is typed at normal size. Three styles (a strip across the picture, large words, words on a box of colour) and eight colours, at most 200 characters.
- **Draw:** pixel strokes in the same eight colours and three sizes.
- **Stickers:** the eight pixel stickers.
- Text and stickers are dragged to move, pinched to resize and turn, and dragged onto the bin to delete. A strip only moves up and down. VoiceOver has actions for the same.
- **Note:** the memory's note is changed here too. A note memory can't lose its words. Its drawing goes on a sheet of brown paper of its own.
- Undo takes back one step at a time, including earlier ones. Closing asks before throwing changes away.

The media file is never changed, and a video is edited over its still. An open memory shows the result over the photo, where it grows with a zoomed one, over the video, or under the note's words. A button hides or shows it. Cards and thumbnails stay plain. Place names are not part of the editor.

### Look and feel

Quiet and personal. Dark-friendly, large imagery, little text, no streaks or scores. Opening a place is the one moment that gets a real animation and a haptic. Support light and dark mode, following the phone unless the user picks one in Settings, Dynamic Type, VoiceOver and Reduce Motion. Keep all text in one strings file.

**Style.** Retro pixel art in faded pastels: creams and browns, with caramel for the main action, and a little blush and sage. It should feel like finding old photos.

- Colours are in `src/ui/theme.ts`. Screens use those, not their own. Text needs a contrast of 4.5 to 1 against what is behind it, outlines 3 to 1. Words over the camera or a picture sit on a dark label.
- Icons are drawn as text in `src/ui/pixel/icons.ts`, 16 by 16. Add new ones there.
- Buttons, cards and fields have stepped corners and an outline of one pixel, which is 2 points (`PixelFrame`, `PixelDisc`). A button has a darker lower edge and moves down when pressed.
- Headings and buttons use the pixel font, Jersey 10. Anything longer uses the system font, which is easier to read.
- Memories in the camera look like printed photos and slips of paper.
- The map is Apple's muted one under a thin layer of paper colour. Glows and clouds stay soft, so they stand out as light and weather. Orbs in the camera are pixels too, with pixels of 4 points so they show over a busy picture.
- Avatars are 16 by 16 pixels in the same faded colours, in a round frame, with an outline the app adds. They look the same in light and dark mode.
- Nothing is shown by colour alone: what is chosen also has a tick or a filled mark. Anything to tap is at least 44 points high, or reacts that far around it.

### Backup

- Off by default, in Settings, for people who are signed in. Turning it on asks first and says who could see the copies.
- Every memory is copied to the server, except videos over 50 MB. One that is also shared is stored once.
- New memories, edits and deletions follow while the app is open, and catch up after being offline.
- What takes access away (stopping sharing) is sent first, then deletions, then new shares, then backup, each after whatever is already being sent; during a restore too.
- While the app is open, whatever is waiting for signal (sharing, backup, friends and their pins, or a friend's memory that failed to load) is tried again by itself, after half a minute and then less often, up to every few minutes. Nothing is sent while the app is closed.
- On a new phone, signing in offers to bring the backup back. Restored memories are locked like any others.
- Turning it off removes the copies, except shared memories and any that haven't come back to this phone yet.
- It is not a way to use two phones at once.

### Friends and sharing

- Before signing in, people switch on that they are 14 or older and agree to the terms and the privacy policy, which can be read right there. It is never switched on for them. Both texts are in `mobile/src/legal.ts` and in Settings.
- People sign in with a code sent by email and choose a username. They add each other by exact username or through **Nearby**, and a request must be accepted.
- Leaving the sign-in screen or closing the app after a code was sent comes back to typing it, for an hour (`signInCodeLife`). If the server says too many were sent, **I already have a code** opens that step too.
- Someone who isn't a friend can be blocked straight from their request or from Nearby, after a confirmation, without seeing anything more of the user.
- Everyone with an account has a pixel avatar. After choosing a username they get one made for them, to keep, shuffle or change part by part, and they can change it later. Until they choose, it is worked out from their account's ID, so it is the same on every phone. The choice is saved as a short code (`core/avatar.ts`) and drawn by the app (`ui/pixel/avatarParts.ts`); no pictures are uploaded.
- Friends also see each other's bio (160 characters) and since when they are friends. People with an open request, or in Nearby, see only the avatar and username. How many memories someone has is shown to nobody else.
- **Nearby** works only while both people have it open. It shows usernames and avatars, never distances or positions, and the server forgets a position after 30 seconds. The server rounds positions to areas of about 80 m, and each person can look from 60 spots a day, so nobody can work out where someone is more closely than that.
- When saving, someone with friends chooses who to share with. "Keep to myself" is the default. It can be changed later, while the place is open.
- The same screen shows the place's name and offers to change it, whether or not a friend is chosen. Once one is, it says that friends will see it. There is one name, for the owner and friends alike. Your own places can also be renamed from any open memory, or from the map at any time. A place saved offline says its name will be added later, and can be named there and then.
- A friend sees a pin with the sender's name, the place's name and the number of memories. The content follows the same lock: the server sends it only for a position at the place, and it is fetched on arrival, so it needs a connection.
- A friend's profile lists what is shared with them by you: place name, number of memories and a map button, never the content. Sharing can be stopped there, per place or all at once, from anywhere. The friendship and what they shared stay. Until the server has been told, the place says it is still stopping.
- An open memory of the user's own says under its date who can open it ("Only you", "Shared with mina"), and if that hasn't reached the server yet or can't. Tapping the line changes it. Signed out, or with no friends and nothing shared, there is no line.
- Edits, moves and deletions reach friends. Removing or blocking a friend ends sharing both ways.
- A friend can remove a place from their map or report a memory. A reported photo or video stays on the server until the report has been dealt with, even if its owner deletes it.
- Each person can keep 200 MB on the server (`supabase/limits.sql`). What doesn't fit stays on the phone, the app says so, and it is sent once there is room.
- A username or bio with an offensive word is refused. In what a friend shares, such words in notes, place names and text typed on pictures are starred out on the phone that receives them, because the server's copy can also be the owner's backup. The user's own memories are never changed. The list is short and errs toward leaving words alone (`core/words.ts`). Pictures and hand drawings aren't checked: reporting and blocking are for those.
- There is also a sign-in with a password, for accounts given one by hand in Supabase, such as the one for Apple's reviewer, who can't receive a code.
- **Sign out my other phones**, under Account, is for a lost or sold phone. The server stops renewing every other sign-in, so those phones lose the account within about an hour. Memories saved on them stay.
- Account also shows **Signed in as** and the email address, as does the step where a username is first chosen. It is read from the phone, never shown to friends and not stored in our database.
- Arrival alerts cover only the user's own places.

### Tutorial

- Shown once, right after onboarding. Someone who chose **Add friends** there sees it when they come back from the Friends screen.
- It goes through every page with one part lit at a time and a few words about it. The pages are made up, so no permission is asked and no real memory is shown.
- It can be skipped at any step. Finished or skipped, it counts as done and doesn't come back by itself. Closing the app halfway doesn't count, so it starts again next time.
- People who already used the app before it was added don't get it by themselves. Anyone can open it again from Settings, and it returns there.

## 12. Privacy

- Memories stay on the phone, except those the user shares, or all of them if they turn on backup: these go to the app's Supabase project with their place. Only the chosen friends can open a shared memory, and only its owner can restore a backup, but whoever runs the project can see both. The server also holds email addresses, usernames, avatars, profile bios and friendships. The location is sent only while Nearby is open and when a friend's place opens. There are no analytics or crash reporting services. Expo is used to build the app and never receives memories.
- The exception to disclose: Apple Maps receives coordinates and search text to draw maps and look up names. iOS device backups may also include the app's files.
- Set plain-language permission reasons through the package plugins in `app.config.ts`: photo library access, saving to the library, location while in use, location always, camera, microphone and motion.
- Declare the "required reason" APIs the app and its packages use under `ios.privacyManifests` in `app.config.ts`.
- The app switcher shows a blurred card, not what was on screen. The blur also appears behind Control Centre and permission prompts, which still lock nothing. Your own memories can be screenshotted.
- While something a friend shared is on screen (an opened card in the camera, a gallery page or the large view), screenshots and screen recordings come out blank, and the page says screenshots are off. This can't stop a photo taken with another phone, so the app never promises that.
- **Delete everything** removes all records, files, geofences and pending notifications, removes everything from the server except reported files, and never touches Photos. Signed out, it can only clear the phone: it says so and offers to sign in first.

### Later: iCloud sync

Memories live on one phone, recovered through the optional backup or a device backup. A natural next step for several phones is syncing through the user's own private iCloud database, which doesn't use the friends' server but does need the paid Apple membership and native code. Don't build it now.

## 13. Build order

Each milestone ends with a working app, passing tests and merged pull requests. Milestones 2 and 3 are built at the same time by different people.

**1. Foundation, together.** Create `mobile/`, the folder layout, CI, database and first migration, media file storage, the shared types, the developer screen, and `core/` with distance, place matching and unlocking. One person drives and the other reviews.
*Done when:* the same code opens in Expo Go on both people's iPhones, and tests pass on Windows, on the Mac and in CI.

**2. Map and lock (person A).** Location permission, live location, map pins, `unlockGate`, photo and note capture, simple gallery.
*Done when:* a memory made at one faked location is locked at another and opens on return.

**3. Photo suggestions (person B).** Permission, scanning, grouping, suggestion cards, saving, skipping, "Where was this?", ignored areas, "Add from Photos".
*Done when:* a photo with a location can be saved in a few taps, one without a location asks for it, and nothing is ever suggested twice.

Both meet at one function, `saveMemory`, which stores a memory and places it. Agree its inputs in milestone 1, so neither person waits for the other.

**4. Look around (person A).** The camera view, card placement, video capture and playback, fallbacks.
*Done when:* on a real iPhone, a photo with a saved direction appears that way, and the feature still works with the camera denied.

**5. Arrival alerts (whoever has the Mac).** Geofence selection, notification rules, background task. The Mac can make the full build for free. The other person can start on milestone 6.
*Done when:* in a full build with the app closed, returning to a place notifies once and doesn't repeat.

**6. Polish, together.** Onboarding, empty and error states, accessibility, settings, app icon, privacy details.
*Done when:* every state in section 11 has been seen on screen and the app is usable with VoiceOver and the largest text size.

## 14. Tests that matter

**Automated, in `core/`:**

- Unlock at 9 m but not 11 m; poor accuracy doesn't unlock; an old fix doesn't unlock
- No flicker while moving between 10 m and 15 m; two stray fixes don't relock
- Distance is right across the 180° meridian and near the poles
- A memory 6 m from a place joins it; one 8 m away creates a new place; the nearest place wins
- Grouping handles time gaps, movement, missing locations and an empty library
- Geofence selection with 0, 20, 21 and 500 places
- Card direction for each compass point, tilted up and down, and across 359° to 0°
- Every notification rule, including a daylight saving change

**Automated, elsewhere:**

- `LockedPlace` contains no content fields
- A failed or cancelled save leaves no record or file behind
- Rescanning never suggests an answered photo
- Migrations run on an empty database and on one from the previous version

**By hand on a real iPhone:**

- Save a memory, walk away until it locks, walk back until it opens
- The same indoors, and between tall buildings
- An iCloud-only photo on a slow connection
- Full, limited and denied Photos access
- Arrival with the app closed, after swiping it away, and after restarting the phone (full build)
- A library with more than 10,000 photos stays responsive

## 15. Instructions for Claude Code

- Read this whole file first. Ask which person you're working with, which computer they're on and which milestone they own. Plan only that milestone and wait for approval.
- Work in `mobile/`. Touch the Next.js files only for the `mobile/` exclusions in section 2.
- Check the documentation for the project's exact Expo version, and the installed package's types, before using an API. Don't rely on memory for names: `expo-media-library` in particular has a new API and a legacy one.
- Use strict TypeScript. Give commands that work in both PowerShell and the Mac terminal, and don't add shell scripts that only run on one.
- Don't commit the generated `ios/` folder. Native settings belong in `app.config.ts`.
- Put photos, location and time behind small interfaces so tests and the developer screen can fake them.
- Run type checking, lint and tests before calling work done. If something needs a real iPhone or a full build, say it's untested and give the steps to try.
- Work on a branch. Don't change another person's milestone without saying so.
- Don't add features, packages with native code or a backend that this file doesn't ask for. If something here turns out to be impossible, stop and explain the options.

**Starting prompt, for milestone 1:**

> Read SPEC.md in full. Then make a plan for milestone 1 only, list anything unclear or that conflicts with the current Expo documentation, and wait for my go-ahead before writing code.

**Starting prompt, after milestone 1:**

> Read SPEC.md in full. I'm person [A or B], on [Windows or Mac], working on milestone [number]. Look at what's already built, make a plan for that milestone only, and wait for my go-ahead before writing code.

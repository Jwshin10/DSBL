# Checks on a real iPhone

Tests cover the logic: distance, locking, grouping, geofence choice, card direction and notification rules. The parts below use the phone itself and can only be checked there. Tick them off in the pull request that changes them.

## In Expo Go

**The published version** (see "Run it without a computer" in the README)
- [ ] It opens on a real iPhone with no computer running, and again in flight mode afterwards.
- [ ] After a new version is published, closing and reopening the project shows it, and saved memories are still there.

**Photos**
- [ ] Onboarding asks for Photos, and suggestions appear for the chosen period.
- [ ] Saving twenty photos and a few videos in one go works, and all of them show their picture.
- [ ] Every suggestion shows its pictures, videos included, also for items that are only in iCloud. Scrolling a long list stays smooth.
- [ ] Videos chosen with "Add from Photos" show a picture.
- [ ] Holding a picture in Suggestions and in "Add from Photos" shows it large without choosing it. Try a photo, a video, and one of each that is only in iCloud; close while one is still loading. Close must not cover the video controls. With VoiceOver, "View larger" is offered and Close works.
- [ ] Hidden photos, screenshots, screen recordings, extra burst shots and **shared albums** are not suggested.
- [ ] After refusing Photos in onboarding and allowing it in iPhone Settings, Suggestions asks how far to look back and then finds photos.
- [ ] With "Limited" access, only shared photos appear and "Share more" works.
- [ ] After sharing more photos in "Limited", or changing to full access, older photos within the chosen period are suggested too.
- [ ] Removing an ignored area brings the photos taken there back. Choosing a shorter period in Settings hides older suggestions, and a longer one shows them again.
- [ ] After "Delete everything" and choosing photos again, without closing Linger, every suggestion shows its picture.
- [ ] A photo that is only in iCloud saves. In flight mode, "Carry on without it" appears and works.
- [ ] A Live Photo saves as a photo. A long video and a slow-motion video save and play.
- [ ] "Add from Photos" works with Photos access denied, and finds the photo's date and location.

**Location and lock**
- [ ] A blue dot shows where you are, above the pins, and follows you as you walk. The arrow button moves the map to it.
- [ ] The eye button offers all, only mine, only friends' and none, and so does Settings. The pins and the card follow the choice, it survives a restart, and a hidden memory still opens when you arrive.
- [ ] Standing at a place, tapping the dot opens that place.
- [ ] With Precise Location off, the phone's own shaded area shows instead of the dot.
- [ ] With a faked location: at 30 m the card says a memory is close and the camera shows a dim orb, it opens when you go there, and it locks at 500 m.
- [ ] Outside, walk away from a saved place and back. From about 100 m the phone taps lightly and a dim orb shows in the right direction in the camera, brightening with every step. It opens within about 10 m of the spot, not from further away, and doesn't flicker while you stand there.
- [ ] Do that next to tall buildings and indoors too. Note how often the location isn't accurate enough to open anything.
- [ ] "You're back" plays once per visit, not each time you step out and in, and not when you leave the app or close it and open it again while still there.
- [ ] The camera stays on while you walk from one place to another, and tapping a dim orb never opens it.
- [ ] Turning Precise Location off shows the explanation and nothing opens.
- [ ] Locking and opening work in flight mode with GPS on.
- [ ] Putting the app in the background and returning checks the location again.

**Map**
- [ ] Clouds lie around the edges of the map, thickest at the very edge, under every button and card. They keep drifting without ever pushing far into the map, and the map can still be dragged and pinched there, in light and dark mode.
- [ ] Dragging and zooming the map stays as smooth as before with the clouds moving, and the phone doesn't get warm after a few minutes on the map.
- [ ] After opening another screen or leaving the app and coming back, the clouds carry on without a jump.
- [ ] With a pin out of view, a faint glow at the edge points to it. Hidden pins never glow.
- [ ] Two dashed rings follow you, one at 10 m and one at 100 m. The arrow button zooms in far enough to see both, in light and dark mode. With Precise Location off they're gone.
- [ ] A blue beam on the blue dot points where the top of the phone points. Turn around once, also through north: it follows smoothly and never spins the long way round. Compare with Apple Maps. It widens when the compass is unsure and is gone when it doesn't know.
- [ ] After opening another screen or leaving the app and coming back, the beam shows the right direction again.
- [ ] Zooming in and out slowly, the rings grow and shrink with the map but every dash keeps its size. New dashes appear in the gaps. The rings stay round and centred on the dot. The map doesn't turn or tilt.
- [ ] Pinching and dragging that starts on a pin or a ring still moves the map.
- [ ] Memories further than 100 m away also show a pin, exactly where they are.
- [ ] With **Show far memories as a glow** on in Settings, they show a soft light over the area and no pin, not centred on the memory however far you zoom in. Areas with more memories are brighter, in light and dark mode. Walking within 100 m swaps the glow for the pin. Turning it off brings the pins back at once.
- [ ] Glows shrink when zooming out, as pins do, and stay on their spot. Nearby ones join; zoomed in, they part again. All of them can still be told apart from the map on a view of the whole city.
- [ ] Tapping a pin more than 100 m away opens its card and zooms in on it, like the arrow button does on you. The pin stays in view above the card. Within 100 m the map doesn't move. A glow zooms to its area, one seen from far out to where all its places are in view, and choosing one from the list zooms further in.
- [ ] Tapping a glow opens its place, or a list if there are several, and places can still be renamed and deleted from there. VoiceOver reads glows out and can open them.
- [ ] Zoomed in, pins and the blue dot have their full size. Zooming out from about where the 100 m ring is half as wide as the screen, they shrink with the map. The glow around open pins shrinks faster, to a narrow rim. On a map of the whole city they are small dots that can still be seen and tapped, open ones hardly larger than locked ones.
- [ ] An open pin with its glow is just under half as wide as the 10 m ring at every zoom where the ring shows, and never covers the ring when you stand at the memory. Zoomed further out it is a small dot, no larger than locked ones.
- [ ] Zooming in as close as the map goes, in several places, and letting go or dragging there never makes the map zoom out by itself. The same on the map for dropping a pin. Tapping a far memory from closer than the arrow button's zoom moves to it without zooming out.
- [ ] Dragging or pinching the map right after opening Linger, before the blue dot shows, isn't interrupted when the location is found. Left alone, the map still moves to you once.
- [ ] Pins and the dot stay on their spot while dragging, pinching, letting go with a flick and double-tapping to zoom. They don't trail behind or slide.
- [ ] Opening the map, or tapping the arrow button, fades the icons out while the map moves by itself and back in where it stops. They always come back.
- [ ] Tapping a pin opens it, also with other pins close by. With VoiceOver, pins and the dot are read out, and pins can be opened.
- [ ] When dropping a pin for a memory, the blue dot shrinks in the same way and stays on its spot.
- [ ] Zoom from the whole city down to the rings and back a few times, and drag far away and back. Every pin, ring and dash comes back in the right spot, none missing or left behind.

**Look around**
- [ ] Take photos in the app facing north, east, south and west. Each card appears in the direction it was taken.
- [ ] Tilting up and down moves the cards the right way, and turning past north doesn't make them jump.
- [ ] Cards move smoothly with 8 on screen.
- [ ] Close and reopen the camera, starting in a different direction each time: every card is roughly where it was, notes and videos included.
- [ ] Open a memory, turn around and close it: no card has moved.
- [ ] Opened next to a magnet or a car, cards are in an arc in front of you with a message about the compass. After walking away and a figure of eight, they move once to their own places.
- [ ] Each memory starts as a yellow orb with its owner's avatar in it and their name underneath, or a plain one without an account. One tap turns it into its card, a second opens it full screen. Closing the camera brings the orbs back.
- [ ] A faint glow sits at the edge of the screen toward each memory out of view, on the way that's shorter to turn. It brightens as you turn closer and fades once the memory is in view.
- [ ] Videos follow the silent switch.
- [ ] With the camera denied, the gallery opens instead.

**Friends** (two iPhones, once the server is set up)
- [ ] Signing in, by code or password, can't go on until the switch about age and the terms is on. It starts switched off. The terms and the privacy policy open from there, and going back keeps the address and the switch.
- [ ] Signed in without a username yet, the account can be signed out or deleted from that screen.
- [ ] Settings shows the privacy policy, terms and licences, readable with the largest text and with VoiceOver. "Contact us" starts an email.
- [ ] A code arrives by email for a new and a returning address, and signs in. A wrong code says so.
- [ ] An account with a password (see the README) signs in with **Sign in with a password**. A wrong one says so, and the iPhone's saved passwords are offered.
- [ ] A rude username or bio is refused with a reason. A rude word in a shared note or place name shows as stars on the friend's phone, and unchanged on yours.
- [ ] Adding by username: the request shows on the other phone, and Accept makes both friends.
- [ ] After choosing a username, a new account gets an avatar and can shuffle it, change each part or leave it for later. An account from before is offered the same once.
- [ ] Avatars show in Friends, on requests and in Nearby, and are the same on both phones. A changed one reaches the friend within about 15 seconds with Friends open.
- [ ] Tapping a friend opens their profile with their bio and the places they shared. The pin button there goes to the place on the map. Tapping yourself opens your own.
- [ ] Nearby: with the screen open on both phones, each sees the other within about 10 seconds. Leaving it removes you within 30.
- [ ] Saving asks who to share with, once per batch. The friend gets a pin with your name and nothing else.
- [ ] At the place, the friend's photo, video and note open, also in Look around. Away from it they lock.
- [ ] Shared in flight mode, a memory arrives within about 4 minutes of turning flight mode off, with Linger left open.
- [ ] Open Linger in flight mode after a friend shared something new, then turn flight mode off and leave Linger open: the new pin appears within about 4 minutes.
- [ ] While saving, the place name shows and can be changed, with a friend ticked or with "Keep to myself". Your map has the new name, and so does the friend's pin if you shared it.
- [ ] In flight mode at a new place, "Name it now" works while saving. The name you typed is still there after turning flight mode off and reopening Linger.
- [ ] The pin button on an open memory of yours renames its place, or moves the memory. The move map opens after the sheet has closed.
- [ ] After renaming a place with one memory, moving that memory, also with "Fix a recent location", keeps the name.
- [ ] After one removes the other and they become friends again, nothing shared before comes back until it is shared again.
- [ ] Sharing an existing memory shows the place name too, and "Use this name" renames the place right away.
- [ ] Editing the note, moving, unsharing and deleting reach the friend after they reopen Linger.
- [ ] A video over 50 MB saves, and Friends says it couldn't be shared.
- [ ] Remove friend and Block take the pins off both maps. Report removes the memory and adds a row in Supabase.
- [ ] Still signed in after a day and a restart. Delete account works.

**Backup** (once the server is set up)
- [ ] Settings asks before turning it on, then counts up to all memories. A new memory is added by itself.
- [ ] Interrupted by closing Linger or by flight mode, it carries on when reopened, or within about 4 minutes if Linger stayed open.
- [ ] Delete Linger, install it again and sign in: Friends offers the backup. Photos, videos and notes come back, locked, at the right places, and saved photos aren't suggested again.
- [ ] Turning it off removes the files from **Storage** in Supabase, except shared ones.
- [ ] "Delete everything" leaves nothing of yours in Supabase. In flight mode it deletes nothing and says why. Signed out after sharing something, it offers to sign in first or to clear only this iPhone.

**Capture**
- [ ] In Photo and Video, the switch-camera button sits just right of the shutter and is easy to reach. It dims while recording.
- [ ] A photo taken in the app shows up in Photos **with its location**, once, and is never suggested back.
- [ ] Indoors or between tall buildings, a photo, video or note says that GPS is weak and about how far off it may be. Save still works. The seal then says it can be moved within 24 hours, and stays long enough to read; a tap closes it. Outside with good GPS, neither shows.
- [ ] A video records with sound, and without it when the microphone is denied. It stops at 3 minutes.

**Screens closing onto each other** (iOS is strict about this)
- [ ] From the map: **+** then Photo, Video, Note and Add from Photos all open.
- [ ] Pin → "Wrong location?" and Pin → "Look around" both open.
- [ ] With a very slow connection, saving a photo you just took finishes within a few seconds. After "Carry on without it", the photo is still there and Save works.
- [ ] After saving, the seal plays and you land back on the map.
- [ ] While typing a note, Save stays visible above the keyboard.

**Editing**
- [ ] After saving a photo, the saved screen shows it with a pencil beside it and waits until Done. After several at once, each has its own pencil and the row scrolls.
- [ ] Draw with a finger up to every edge; the lines stay under the finger. After Done, they sit in the same places on the saved screen and when the memory is opened, also zoomed in.
- [ ] Tap the picture and type: the words stay above the keyboard, in all three styles and in Korean, and look the same size and line breaks after Done.
- [ ] Drag text and a sticker, pinch and turn them with two fingers, and drag one onto the bin.
- [ ] A video is edited over its still, and the player's controls still work with the edits on top.
- [ ] A note's words can be changed and drawn under. The keyboard doesn't cover "Keep note".
- [ ] On the smallest iPhone to hand, every button and all eight colours can be reached.
- [ ] With VoiceOver, text and stickers can be found, moved, resized and deleted.

**Top bar**
- [ ] On Settings, Friends, Profile, Your avatar, Find people nearby, Suggestions, Add from Photos and Fix a recent location, everything starts below the bar without scrolling, and nothing shows through it.

**Look**
- [ ] Headings and buttons use the pixel font from the first screen on, also in flight mode after a restart. Names in other alphabets, such as Korean, still show and aren't cut off.
- [ ] Icons, corners and round buttons have sharp edges, not blurred ones, also while the map moves.
- [ ] Buttons move down when pressed. Switches in Settings change with one tap anywhere on their row, and VoiceOver reads them as switches that are on or off.
- [ ] The map has muted, paper-like colours in light and dark mode, and street names can still be read. Pins, glows and the blue dot keep their own colours.
- [ ] Sheets slide up with stepped corners at the top, and long ones scroll.
- [ ] In the camera, photos and videos look like prints and notes like paper. Orbs are drawn in large pixels, their light in steps, and can be seen against a bright sky as well as in the dark.

**Tutorial**
- [ ] On a new install, or after deleting Expo Go's data, the tutorial starts right after onboarding. Finishing it shows the map, and it doesn't come back after closing and reopening Linger.
- [ ] Skip works from the first step and from one in the middle, and shows the map at once. Closing Linger halfway shows the tutorial again next time.
- [ ] Choosing "Add friends" at the end of onboarding opens Friends first. Going back from there starts the tutorial.
- [ ] The frame sits exactly around each lit part, on a small and a large iPhone, and the words never cover it.
- [ ] At the largest text size every step can still be read, and Skip and Next can be reached. Light and dark mode both look right.
- [ ] With Reduce Motion on, nothing slides or pulses, and every step still works.
- [ ] VoiceOver reads each step when it appears, and can reach Back, Next and Skip.
- [ ] Opened from Settings, finishing and skipping both return to Settings, also with a quick double tap.

**Accessibility**
- [ ] The whole app at the largest text size, and with VoiceOver.
- [ ] Reduce Motion: no expanding rings, orbs don't pulse, clouds hang still, the rest still works.
- [ ] Light and dark mode.
- [ ] **Appearance** in Settings: Light and Dark change every screen at once, with the map, status bar, top bar, keyboard and alerts, whatever the iPhone is set to. The choice is still there after closing and reopening Linger, with no flash of the other mode after the launch screen, which always follows the iPhone.
- [ ] Automatic goes back to the iPhone's mode at once, and follows when that changes with Linger open.

## In a full build

- [ ] "Tell me when I'm back" asks for notifications, then Always location.
- [ ] With the app closed, coming back to a place after 12 hours away notifies once: place name only.
- [ ] Saving a memory where you're standing doesn't notify.
- [ ] Tapping the notification opens the map at that place, and it opens only once location is precise.
- [ ] More than 20 places: walk far enough that the nearest 19 change, then check one of the new ones.
- [ ] App name, icon and permission messages are right.

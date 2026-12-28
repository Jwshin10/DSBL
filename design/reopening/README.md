# Reopening a memory: three directions

A proposal for the owner. Nothing in the app has changed.

To try them, open `mockup.html` in a browser, choose A, B or C, and tap the orb. It is drawn at
375 by 667 points, a small iPhone. It is a web sketch: the photo is a stand-in, the tape and paper
are rough, and B's handwriting is whatever font the computer has.

## Today

Coming back plays a 2.6 second overlay on the map (rings, sparkles, an open lock). In **Look
around**, each memory is a pixel orb. Tapping it gives a light knock and zooms in a 156 by 208
card. Tapping the card shows it full screen on black.

The directions below change what happens from the orb onward. None changes the lock, what is
saved, or any of the 40 icons or the avatar parts. None needs a new native package or Liquid Glass.

## A. The print develops (pixel art on paper)

**In words:** the orb becomes a printed photo that starts blank and develops in four steps, like an
instant photo. A strip of tape lands on it. The paper has a fine speckle.

```
   ( orb )   ->   [       ]   ->   [ ░▒▓ ]   ->   ▄▄
                  [ blank ]        [ ░▒▓ ]        [ photo ]
```

- **Keeps pixel icons and frames:** the same frames and icons. Speckle and tape are drawn on the
  same pixel grid.
- **Assets:** 2 new small drawings (speckle, tape), 0 redrawn. Mostly `CardFace.tsx`.
- **On a small screen:** about 1.2 seconds. The card appears at its real size and never scales, so
  pixels stay sharp. It takes no more room than today.
- **Reduce Motion:** the finished print appears at once.
- **Tap targets:** orb 144 points, card 156 by 208, close 44.
- **Risk:** a quiet change. Speckle may be hard to see over a bright camera view.

## B. The album page

**In words:** the camera view stays as it is. Opening a card lays the memory on a cream album
page: the photo slides down, four photo corners hold it, and the date sits underneath by hand.

```
   [card] tap  ->   ◤ ───────── ◥
                    │   photo   │
                    ◣ ───────── ◢
                      3 June, two years ago
```

- **Keeps pixel icons and frames:** one rule to hold: anything you tap stays pixel, and only what
  you look at is paper. Smooth paper beside pixel buttons is the main thing to judge.
- **Assets:** a page texture (light and dark), a photo corner and possibly a handwriting font: 3 or
  4 new, 0 redrawn. Changes `MemoryPage.tsx`, `Viewer.tsx` and `Gallery.tsx`.
- **On a small screen:** about 0.7 seconds. The margins make the photo 327 points wide instead of
  375, about 13% narrower. The spec asks for large imagery.
- **Reduce Motion:** the page appears with the photo in place.
- **Tap targets:** card 156 by 208, close 44, the existing buttons under the photo.
- **Risk:** two styles to keep looking right from now on.

## C. Break the seal

**In words:** the opposite of the sealing you see after saving. The orb turns into a sealed
envelope, the seal cracks, the flap opens and the print rises out.

```
   ( orb )  ->  [\  ●  /]  ->  [\ ◖ ◗ /]  ->   [photo]
                [_______]      [_______]        [_____]
```

- **Keeps pixel icons and frames:** all of it is drawn in pixels, moving in steps.
- **Assets:** about 5 new drawings (3 envelope frames, 2 seal halves), 0 redrawn.
- **On a small screen:** about 1.2 seconds, inside the card's own space.
- **Reduce Motion:** the print appears at once.
- **Tap targets:** orb 144 points, card 156 by 208, close 44.
- **Risk:** the best story, but tiring by the eighth orb. It also competes with the spec's line
  that opening a place is the one moment with a real animation.

## Recommendation

**A.** It adds the old-photo feeling without a second style, costs the least, and keeps the camera
view as light as it is now. If C's story appeals, use the cracking seal once, in the arrival
overlay, not on every orb. That overlay's rings are also smooth circles, unlike the rest of the
app, and could become pixel rings at the same time.

Before settling, try the chosen motion in Expo Go on a small iPhone. Nothing here has been.

## Talk with Theo and the board

**It did not happen.** From the designer's desk there is no way to message Theo or the board or to
use the conference room, so there are no meeting notes. The tool for filing ideas was also refused for
this assignment, so A, B and C are not listed under Ideas and the board has not voted on them.

Views already on record, as passed on with this assignment:

| Who | View |
| --- | --- |
| Felix (j215) | Keep the current parts and add a paper photo album look beside pixel art (close to B) |
| Iris | Keep pixel style and add paper textures to it (A) |
| Pip | Icons, avatars, frames and orbs are pixel-drawn, so dropping pixels means much redrawing. Test motion on a small screen for every option before choosing |

The disagreement is Felix's album beside pixel art against Iris's paper inside it. The reports for
j215 and Noor's j208 were not opened for this; only the summary above was used.

## Questions for the owner

1. Paper inside the pixel style (A), or an album page beside it (B)?
2. Is about a second per orb all right, or should each memory only animate the first time?
3. Do you want handwriting anywhere? It reads worse than the system font at large text sizes.
4. Should all three be built as a trial in the Developer screen, so you can compare them on your
   iPhone before choosing?

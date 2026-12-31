# Speed and clean-up pass 4 (December 2026)

It runs on top of `OPTIMIZE-PASS-3.md` and looks mostly at what was merged after it: the photo editor, the
tutorial, the saved screen, the photo and video switch, and the sending queue. Timings are from Jest or Node
on a Windows PC, not an iPhone: compare before with after, nothing else.

## Differences someone could notice in principle

- "Where was this?" with many photos: pictures further along load as you swipe to them, not all in advance.
- With backup on, memories already sent that get new people while others are uploading now go out in the
  order you changed them. Taking access away still goes first.

## Found and changed

| Where | What was wrong | Before → after |
| --- | --- | --- |
| `editor/` | Every finger step redrew all the tools | 4.9 → 2.6 ms per step |
| `editor/` | A dragged sticker redrew within the same cell | 100 steps: 100 → 0 redraws |
| `editor/EditorWriting` | Each letter redrew the picture and tools | caption 8.5 → 1.9 ms, note 5.7 → 1.6 ms |
| `DoodleLayer` | Text on a picture redrew at every finger step | 10 steps: 10 → 0 |
| `capture/CaptureScreen` | Each zoom step redrew every button | 6.3 → 2.4 ms |
| `saving/SaveFlow` | "Where was this?" built every picture at once | 300 photos: 110 → 35 ms |
| `saving/Sealed` | Saved pictures redrew on every location fix | 3 pictures: 9.1 → 4.4 ms |
| `look/Gallery` | Zooming redrew every loaded page | 4 → 0 page redraws |
| `tutorial/` | The page behind the light was redrawn at every step | whole tour: 27 → 12 draws |
| `tutorial/Cover` | Two hills were drawn pixel by pixel | 1,527 → 49 blocks, same cells painted |
| `services/friends.ts` | Choosing who a memory is for re-read everything | backup on, 1,000 memories: 39 → under 1 ms |
| `services/friends.ts` | The same two settings were parsed over and over | sending 1,000: 18,011 → 11,002 queries |
| `db/friends.ts` | Unchanged friends' places were written again | 300 places: 15 → 1 ms |
| `db/friends.ts` | Unsharing read every backed-up memory | 1,000 backed up: 91 → 39 ms |
| `services/unlockGate.ts` | Places already noted as "away" were measured again | 1,000 places: 15 → 10 ms per fix |

The rules of the lock are the same.

## Removed or merged

- Never used: the icon `more`, two texts of the old drawing screen, `LockStep.closed`, `placedSharesOf`, three
  types, and `export` on 19 names used only in their own file.
- Now in one place: the map pin and its copy in the tutorial (`map/PinFace`), block and colour paths
  (`ui/pixel/shapes`), the tutorial's scenery (`tutorial/scenery`), the sign-in email field, and the check for
  a refused sign-in.
- `useSteady` moved from `suggestions/` to `features/`, as four parts of the app use it.

There was little dead code left. The app's own code is about 220 lines longer after this pass, because
splitting screens into parts that redraw separately takes more lines than the clean-up saved.

## Left alone

- "Show all" on a 300-photo suggestion still builds 300 tiles at once.
- With backup on, each save still compares every memory once.
- Turning backup off still takes three server calls per memory. Fewer needs a new server function.
- `expo-constants`, `expo-linking`, `react-dom` and similar are never imported by us, but Expo needs them.

## Needs an iPhone

- Editor: draw, drag, pinch and bin a sticker; type a caption and a note; the keyboard stays up.
- Pinch zoom in the camera, then shutter, flip and light.
- Gallery: pinch in and out, then swipe; the buttons and "3 days ago" are still right.
- Tutorial: the first and last pictures, and the light around the open pin.
- Stay on the saved screen while walking, with and without the editor open.
- With backup on: share a memory, change who it is for, stop sharing.

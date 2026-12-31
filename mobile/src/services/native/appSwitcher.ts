/**
 * Blurs the app's card in the app switcher, so a memory on screen can't be read there.
 * iOS covers the app whenever it stops being active, so Control Centre and permission
 * prompts show the blur too. This alone doesn't block screenshots.
 */
export async function coverInAppSwitcher() {
  try {
    // Loaded here: a full build made before this package was added lacks it, and must still open.
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const capture = require('expo-screen-capture') as typeof import('expo-screen-capture');
    // 1 is the strongest blur.
    await capture.enableAppSwitcherProtectionAsync(1);
  } catch {
    // The app works the same, only without the cover.
  }
}

/** How many things on screen want screenshots and recordings to come out blank. */
let holders = 0;
let blocked = false;

/**
 * Makes screenshots and screen recordings come out blank until the returned function is called.
 * Callers may overlap: capture is allowed again once all of them have let go.
 */
export function blockCapture(): () => void {
  holders += 1;
  applyBlock();
  let held = true;
  return () => {
    if (!held) return;
    held = false;
    holders -= 1;
    // A moment later, so one screen handing over to another doesn't allow capture in between.
    queueMicrotask(applyBlock);
  };
}

function applyBlock() {
  const block = holders > 0;
  if (block === blocked) return;
  blocked = block;
  // So a refusal is asked again at the next change.
  const failed = () => {
    blocked = !block;
  };
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const capture = require('expo-screen-capture') as typeof import('expo-screen-capture');
    const done = block ? capture.preventScreenCaptureAsync('friend') : capture.allowScreenCaptureAsync('friend');
    done.catch(failed);
  } catch {
    failed();
  }
}

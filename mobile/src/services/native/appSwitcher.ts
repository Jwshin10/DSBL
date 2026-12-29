/**
 * Blurs the app's card in the app switcher, so a memory on screen can't be read there.
 * iOS covers the app whenever it stops being active, so Control Centre and permission
 * prompts show the blur too. Screenshots are not blocked.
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

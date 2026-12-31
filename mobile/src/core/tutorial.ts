/** The pages the tutorial shows, in the order it goes through them. */
export const tutorialPages = [
  'welcome', 'map', 'add', 'capture', 'saved', 'editor', 'place', 'look', 'memory', 'suggestions', 'friends',
  'profile', 'settings', 'finish',
] as const;
export type TutorialPage = (typeof tutorialPages)[number];

/**
 * Every step: what it explains, and the page it is on. A step's name is also the name of the part
 * of the page that lights up; `welcome` and `finish` light up nothing. `friends` limits a step to
 * versions of the app that are connected to a server (true) or are not (false).
 */
const STEPS = [
  { id: 'welcome', page: 'welcome' },
  { id: 'pins', page: 'map' },
  { id: 'rings', page: 'map' },
  { id: 'card', page: 'map' },
  { id: 'tools', page: 'map' },
  { id: 'top', page: 'map', friends: true },
  { id: 'topAlone', page: 'map', friends: false },
  { id: 'plus', page: 'map' },
  { id: 'choices', page: 'add' },
  { id: 'shutter', page: 'capture' },
  { id: 'flash', page: 'capture' },
  { id: 'seal', page: 'saved' },
  { id: 'pencil', page: 'saved' },
  { id: 'done', page: 'saved' },
  { id: 'draw', page: 'editor' },
  { id: 'directions', page: 'place' },
  { id: 'change', page: 'place' },
  { id: 'lockedOrb', page: 'look' },
  { id: 'openOrb', page: 'look' },
  { id: 'gallery', page: 'look' },
  { id: 'actions', page: 'memory' },
  { id: 'pick', page: 'suggestions' },
  { id: 'answer', page: 'suggestions' },
  { id: 'addFriend', page: 'friends', friends: true },
  { id: 'people', page: 'friends', friends: true },
  { id: 'you', page: 'profile', friends: true },
  { id: 'arrivals', page: 'settings' },
  { id: 'memories', page: 'settings' },
  { id: 'backup', page: 'settings', friends: true },
  { id: 'finish', page: 'finish' },
] as const satisfies readonly { id: string; page: TutorialPage; friends?: boolean }[];

export type TutorialStepID = (typeof STEPS)[number]['id'];
export type TutorialStep = { id: TutorialStepID; page: TutorialPage; friends?: boolean };

/** The steps for this version of the app. Without a server there are no friends to explain. */
export const tutorialSteps = (friends: boolean): TutorialStep[] =>
  (STEPS as readonly TutorialStep[]).filter((step) => step.friends === undefined || step.friends === friends);

/** How much of each page has been seen, from 0 to 1, with step number `at` on the screen. */
export function tutorialProgress(steps: readonly TutorialStep[], at: number): { page: TutorialPage; seen: number }[] {
  return tutorialPages.flatMap((page) => {
    const first = steps.findIndex((step) => step.page === page);
    if (first < 0) return [];
    const count = steps.filter((step) => step.page === page).length;
    return [{ page, seen: Math.min(1, Math.max(0, (at + 1 - first) / count)) }];
  });
}

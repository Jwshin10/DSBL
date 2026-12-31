import { tutorialPages, tutorialProgress, tutorialSteps } from '../tutorial';

const ids = (friends: boolean) => tutorialSteps(friends).map((s) => s.id);

test('goes through every page once, in order', () => {
  const pages = tutorialSteps(true).map((s) => s.page);
  expect(pages.filter((page, i) => page !== pages[i - 1])).toEqual([...tutorialPages]);
});

test('names every step once', () => {
  for (const friends of [true, false]) expect(new Set(ids(friends)).size).toBe(ids(friends).length);
});

test('leaves out friends, profiles and backup without a server', () => {
  const alone = tutorialSteps(false);
  expect(alone.map((s) => s.page)).not.toEqual(expect.arrayContaining(['friends']));
  expect(alone.map((s) => s.page)).not.toEqual(expect.arrayContaining(['profile']));
  expect(ids(false)).not.toContain('backup');
  expect(ids(false)).toContain('topAlone');
  expect(ids(true)).not.toContain('topAlone');
});

test('fills the bar page by page', () => {
  const steps = tutorialSteps(true);
  const at = (id: string) => tutorialProgress(steps, steps.findIndex((s) => s.id === id));
  const seen = (id: string, page: string) => at(id).find((p) => p.page === page)!.seen;
  expect(seen('welcome', 'welcome')).toBe(1);
  expect(seen('welcome', 'map')).toBe(0);
  expect(seen('card', 'map')).toBe(0.5);
  expect(seen('choices', 'map')).toBe(1);
  expect(at('finish').every((p) => p.seen === 1)).toBe(true);
});

test('has no part of the bar for a page that is left out', () => {
  expect(tutorialProgress(tutorialSteps(false), 0).map((p) => p.page)).not.toContain('friends');
});

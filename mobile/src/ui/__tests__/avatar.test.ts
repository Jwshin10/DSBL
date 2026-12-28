import { avatarOf, avatarParts, choicesOf, readAvatar } from '@/core/avatar';
import { avatarChoices, avatarPaths } from '@/ui/pixel/avatarParts';

const FIRST = readAvatar('0')!;

test.each(avatarParts)('every choice of %s is drawn, and shows', (part) => {
  expect(avatarChoices[part]).toHaveLength(choicesOf(part));
  // With long hair, so its colour can be told apart too.
  const looks = avatarChoices[part].map((_, i) => JSON.stringify(avatarPaths({ ...FIRST, hair: 3, topColor: 1, [part]: i })));
  expect(new Set(looks).size).toBe(looks.length);
});

test('drawings fit their square and use only known colours', () => {
  const { hair, mood, face, hat, top } = avatarChoices;
  const drawings = [...hair.flatMap((h) => [h.back, h.front]), ...mood, ...face, ...hat.map((h) => h?.drawing), ...top];
  for (const drawing of drawings) {
    if (!drawing) continue;
    const [from, ...rows] = drawing;
    expect(from + rows.length).toBeLessThanOrEqual(16);
    for (const row of rows) expect(row).toMatch(/^[.sShHtTaAegrwmbf]{16}$/);
  }
});

test('covers its whole round shape once', () => {
  const area = avatarPaths(avatarOf({ id: 'ana' }))
    .flatMap(({ path }) => [...path.matchAll(/h(\d+)v/g)])
    .reduce((sum, [, width]) => sum + Number(width), 0);
  const full = avatarPaths(FIRST).flatMap(({ path }) => [...path.matchAll(/h(\d+)v/g)]).reduce((sum, [, w]) => sum + Number(w), 0);
  expect(area).toBe(full);
});

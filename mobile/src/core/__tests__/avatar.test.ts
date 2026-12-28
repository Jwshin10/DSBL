import { avatarCode, avatarOf, avatarParts, choicesOf, randomAvatar, readAvatar } from '../avatar';

test('comes back the same from its code', () => {
  for (const id of ['a', 'b', 'c']) {
    const avatar = avatarOf({ id });
    expect(readAvatar(avatarCode(avatar))).toEqual(avatar);
  }
});

test('someone who hasn’t chosen always looks the same, and not like everyone else', () => {
  expect(avatarOf({ id: 'ana', avatar: null })).toEqual(avatarOf({ id: 'ana' }));
  const looks = new Set(Array.from({ length: 50 }, (_, i) => avatarCode(avatarOf({ id: `user-${i}` }))));
  expect(looks.size).toBe(50);
});

test('what they chose comes first, unless it can’t be read', () => {
  const chosen = randomAvatar(() => 0.99);
  expect(avatarOf({ id: 'ana', avatar: avatarCode(chosen) })).toEqual(chosen);
  expect(avatarOf({ id: 'ana', avatar: '<b>' })).toEqual(avatarOf({ id: 'ana' }));
});

test('a code from a newer or older version still gives choices that exist', () => {
  for (const code of ['zzzzzzzzzzzz', '1']) {
    const avatar = readAvatar(code)!;
    for (const part of avatarParts) expect(avatar[part]).toBeLessThan(choicesOf(part));
  }
});

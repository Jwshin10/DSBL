import { groupByPlace } from '../places';

const pier = { latitude: 51, longitude: 0 };
const far = { latitude: 52, longitude: 0 };

test('groups drafts by the existing or new place they will join', () => {
  const groups = groupByPlace(
    [pier, { latitude: 40, longitude: 0 }],
    [{ at: far }, { at: pier }, { at: far }, { at: null }],
  );
  expect(groups.map((g) => [g.place, g.at, g.drafts.length])).toEqual([
    [pier, pier, 1],
    [null, far, 2],
  ]);
});

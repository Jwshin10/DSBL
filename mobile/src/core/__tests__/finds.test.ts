import { findKey, foundBy, unseenFinds, type Find } from '../friends';

const find = (friend: string, placeID: string, foundAt: number): Find => ({
  friend: { id: `id-${friend}`, username: friend }, placeID, placeName: 'Pier', foundAt,
});

describe('finds', () => {
  const later = find('sam', 'pier', 2000);
  const earlier = find('ana', 'pier', 1000);
  const elsewhere = find('sam', 'park', 3000);

  test('tells what hasn’t been told, oldest first', () => {
    expect(unseenFinds([elsewhere, later, earlier], [])).toEqual([earlier, later, elsewhere]);
    expect(unseenFinds([later, earlier], [findKey(earlier)])).toEqual([later]);
  });

  test('tells again when something new is found at the same place', () => {
    expect(unseenFinds([find('sam', 'pier', 5000)], [findKey(later)])).toHaveLength(1);
  });

  test('names who has been to a place', () => {
    expect(foundBy([later, earlier, elsewhere], 'pier')).toEqual(['ana', 'sam']);
    expect(foundBy([later], 'park')).toEqual([]);
  });
});

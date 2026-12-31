import type { FriendPin } from '@/core/friends';

import { friendPlaces, setFriendPins, setFriendPlaceOpened } from '../friends';
import { memoryDb } from '../testing';

const pin = (placeID: string, extra: Partial<FriendPin> = {}): FriendPin => ({
  owner: { id: 'ana', username: 'ana' }, placeID, latitude: 51.5, longitude: -0.1, name: null, memoryCount: 1, ...extra,
});
const PINS = [pin('b'), pin('a', { name: 'Pier' })];

function known() {
  const db = memoryDb();
  setFriendPins(db, PINS);
  setFriendPlaceOpened(db, 'friend:ana:a', 5);
  return { db, before: friendPlaces(db), writes: db.writes(['friendPlace']) };
}

test('the same friends’ places again write nothing', () => {
  const { db, before, writes } = known();
  setFriendPins(db, PINS.map((p) => ({ ...p })));
  expect(db.writes(['friendPlace'])).toBe(writes);
  expect(friendPlaces(db)).toEqual(before);
});

test.each<[string, FriendPin[]]>([
  ['a name', [PINS[0]!, pin('a', { name: 'Quay' })]],
  ['no name', [PINS[0]!, pin('a')]],
  ['a username', [PINS[0]!, { ...PINS[1]!, owner: { id: 'ana', username: 'anna' } }]],
  ['an owner', [PINS[0]!, { ...PINS[1]!, owner: { id: 'ben', username: 'ana' } }]],
  ['a count', [PINS[0]!, { ...PINS[1]!, memoryCount: 2 }]],
  ['a spot', [PINS[0]!, { ...PINS[1]!, latitude: 51.6 }]],
  ['the other half of a spot', [PINS[0]!, { ...PINS[1]!, longitude: -0.2 }]],
  ['another place', [PINS[0]!, pin('c', { name: 'Pier' })]],
  ['the order', [PINS[1]!, PINS[0]!]],
  ['one less', [PINS[1]!]],
  ['one more', [...PINS, pin('c')]],
  ['none', []],
])('a change is kept, and so is what was opened before: %s', (_, pins) => {
  const { db } = known();
  setFriendPins(db, pins);
  expect(friendPlaces(db)).toEqual(pins.map((p) => ({
    id: `friend:${p.owner.id}:${p.placeID}`, ownerID: p.owner.id, ownerName: p.owner.username, placeID: p.placeID,
    latitude: p.latitude, longitude: p.longitude, name: p.name, memoryCount: p.memoryCount,
    openedAt: p.owner.id === 'ana' && p.placeID === 'a' ? 5 : null,
  })));
});

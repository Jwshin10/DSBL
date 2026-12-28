import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { AccessibilityInfo } from 'react-native';

import { findKey, type Find } from '@/core/friends';
import type { PlaceView } from '@/services/unlockGate';

import { FoundCard } from '../FoundCard';
import { PlaceSheet } from '../PlaceSheet';

const SAM = { id: 'sam', username: 'sam' };
const ANA = { id: 'ana', username: 'ana' };
const PIER: Find = { friend: SAM, placeID: 'p1', placeName: 'the pier', foundAt: 1 };
const PARK: Find = { friend: ANA, placeID: 'p2', placeName: null, foundAt: 2 };

let mockFinds: Find[] = [];
let mockPlaces: Partial<PlaceView>[] = [];
let mockSeen: string[] = [];
const mockListeners = new Set<() => void>();
let mockVersion = 0;
jest.mock('@/services/app', () => {
  const state = { get finds() { return mockFinds; } };
  const snapshot = { get places() { return mockPlaces; } };
  return {
    friends: { getSnapshot: () => state, subscribe: () => () => undefined },
    gate: { getSnapshot: () => snapshot, subscribe: () => () => undefined, correctable: () => [] },
    settings: {
      get: () => mockSeen,
      set: (_: string, value: string[]) => {
        mockSeen = value;
        mockVersion++;
        mockListeners.forEach((listener) => listener());
      },
    },
    dataChanged: {
      subscribe: (listener: () => void) => {
        mockListeners.add(listener);
        return () => mockListeners.delete(listener);
      },
    },
    dataVersion: () => mockVersion,
    geocoder: {}, refreshArrivals: () => undefined, placesChanged: () => undefined,
  };
});
jest.mock('@/services/native/location', () => ({ location: {} }));
jest.mock('expo-router', () => ({ useRouter: () => ({ push: jest.fn() }) }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));

const announce = jest.spyOn(AccessibilityInfo, 'announceForAccessibility').mockImplementation(() => undefined);
const close = () => act(async () => void fireEvent.press(screen.getByRole('button', { name: 'Close' })));

beforeEach(() => {
  mockFinds = [PARK, PIER];
  mockPlaces = [];
  mockSeen = [];
  announce.mockClear();
});

test('tells of one find at a time, oldest first, each until it is closed', async () => {
  await render(<FoundCard top={0} />);
  expect(screen.getByText('sam found what you left at the pier.')).toBeTruthy();
  expect(screen.queryByText(/ana found/)).toBeNull();
  expect(announce).toHaveBeenLastCalledWith('sam found what you left at the pier.');
  await close();
  expect(screen.getByText('ana found what you left for them.')).toBeTruthy();
  await close();
  expect(screen.queryByText(/found/)).toBeNull();
  expect(mockSeen).toEqual([findKey(PIER), findKey(PARK)]);
});

test('uses the user’s own name for the place', async () => {
  mockPlaces = [{ id: 'p1', name: 'Our bench', friend: null }];
  await render(<FoundCard top={0} />);
  expect(screen.getByText('sam found what you left at Our bench.')).toBeTruthy();
});

test('one’s own place says who found it, and a friend’s locked one that they will know', async () => {
  const place = { id: 'p1', name: 'the pier', memoryCount: 1, distance: null, open: false, near: false };
  mockFinds = [PIER, { ...PIER, friend: ANA }];
  const view = await render(<PlaceSheet place={{ ...place, friend: null } as PlaceView} onClose={() => undefined} />);
  expect(screen.getByText('Found by ana, sam')).toBeTruthy();
  await view.rerender(<PlaceSheet place={{ ...place, id: 'f', friend: SAM } as PlaceView} onClose={() => undefined} />);
  expect(screen.getByText('sam will know you got there.')).toBeTruthy();
  expect(screen.queryByText(/Found by/)).toBeNull();
});

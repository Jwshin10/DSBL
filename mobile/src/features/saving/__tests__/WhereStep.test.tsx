import { act, fireEvent, render, screen } from '@testing-library/react-native';

import { tuning } from '@/core/tuning';
import type { Fix } from '@/core/types';
import { openPhoneSettings } from '@/services/native/system';
import { strings } from '@/strings';

import { WhereStep } from '../WhereStep';

const mockGranted = { permission: 'granted', precise: true, background: false, servicesOn: true, fake: null as object | null };
let mockState = mockGranted;
let mockAnswer = mockGranted;
let mockFix: Fix | null = null;
const mockListeners = new Set<() => void>();
const mockStart = jest.fn(async () => undefined);
jest.mock('@/services/native/location', () => ({
  location: {
    getSnapshot: () => mockState,
    usable: () => mockState.fake !== null || mockState.permission === 'granted',
    request: async () => void (mockState = mockAnswer),
    start: () => mockStart(),
    currentFix: () => mockFix,
    onFix: (listener: () => void) => {
      mockListeners.add(listener);
      return () => void mockListeners.delete(listener);
    },
  },
}));
jest.mock('@/services/native/system', () => ({ openPhoneSettings: jest.fn() }));
jest.mock('@/services/app', () => ({ geocoder: { search: async () => [] }, suggestions: { near: () => [] } }));
jest.mock('@/features/hooks', () => ({ useAreaName: () => null, useLocationState: () => mockState }));
jest.mock('@/features/map/MapIcons', () => ({
  LiveMap: () => null, MapIcons: () => null, MapTint: () => null, NO_ZOOM_LIMIT: 0,
}));
jest.mock('@/features/map/useLiveMap', () => ({ useLiveMap: () => ({ events: {} }) }));
jest.mock('@/features/map/YouAreHere', () => ({ usePhoneMarker: () => false, YouAreHere: () => null }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));

const fix: Fix = { latitude: 1, longitude: 2, accuracy: 12, timestamp: 0 };
const spot = { at: { latitude: 1, longitude: 2 }, source: 'currentLocation', accuracy: 12, name: null };
const onPick = jest.fn();
const onSkip = jest.fn();
const onClose = jest.fn();
const step = (pick = onPick) => <WhereStep onPick={pick} onSkip={onSkip} onClose={onClose} />;
const press = (name: string) => act(async () => void fireEvent.press(screen.getByRole('button', { name })));
const arrive = (next: Fix | null) =>
  act(async () => {
    mockFix = next;
    [...mockListeners].forEach((listener) => listener());
  });
const pass = (ms: number) => act(async () => void jest.advanceTimersByTime(ms));

beforeEach(() => {
  jest.useFakeTimers();
  jest.clearAllMocks();
  mockListeners.clear();
  mockState = mockAnswer = mockGranted;
  mockFix = null;
});
afterEach(() => jest.useRealTimers());

test('uses a good location at once', async () => {
  mockFix = fix;
  await render(step());
  await press(strings.where.hereNow);
  expect(onPick).toHaveBeenCalledWith(spot);
  expect(mockListeners.size).toBe(0);
});

test('waits for a late fix, ignoring ones that are not good enough, and applies it once', async () => {
  await render(step());
  await press(strings.where.hereNow);
  expect(screen.getByRole('button', { name: strings.map.findingTitle })).toBeBusy();
  await arrive(null);
  expect(onPick).not.toHaveBeenCalled();
  await arrive(fix);
  await arrive(fix);
  expect(onPick).toHaveBeenCalledTimes(1);
  expect(onPick).toHaveBeenCalledWith(spot);
  await pass(tuning.hereWait);
  expect(screen.queryByText(strings.where.hereUnavailable)).toBeNull();
});

test('gives a late fix to what is being asked about now', async () => {
  const newer = jest.fn();
  await render(step());
  await press(strings.where.hereNow);
  await screen.rerender(step(newer));
  await arrive(fix);
  expect(onPick).not.toHaveBeenCalled();
  expect(newer).toHaveBeenCalledWith(spot);
});

test('gives up after a while, and tapping again retries', async () => {
  await render(step());
  await press(strings.where.hereNow);
  await pass(tuning.hereWait);
  expect(screen.getByText(strings.where.hereUnavailable)).toBeTruthy();
  await arrive(fix);
  expect(onPick).not.toHaveBeenCalled();
  mockFix = null;
  await press(strings.where.hereNow);
  expect(screen.queryByText(strings.where.hereUnavailable)).toBeNull();
  await arrive(fix);
  expect(onPick).toHaveBeenCalledTimes(1);
});

test('asks for permission, then starts looking and waits', async () => {
  mockState = { ...mockGranted, permission: 'undetermined' };
  await render(step());
  await press(strings.where.hereNow);
  expect(mockStart).toHaveBeenCalledTimes(1);
  await arrive(fix);
  expect(onPick).toHaveBeenCalledWith(spot);
});

test.each([
  ['permission is denied', { permission: 'denied' }, strings.map.deniedTitle],
  ['Location Services are off', { servicesOn: false }, strings.map.deniedTitle],
  ['Precise Location is off', { precise: false }, strings.map.approximateTitle],
])('says so and opens Settings when %s', async (_, over, title) => {
  mockState = mockAnswer = { ...mockGranted, ...over };
  await render(step());
  expect(screen.queryByText(title)).toBeNull();
  await press(strings.where.hereNow);
  expect(screen.getByText(title)).toBeTruthy();
  expect(mockListeners.size).toBe(0);
  await press(strings.common.openSettings);
  expect(openPhoneSettings).toHaveBeenCalledTimes(1);

  // Back from Settings with it switched on.
  mockState = mockGranted;
  await screen.rerender(step());
  expect(screen.queryByText(title)).toBeNull();
});

test('a faked developer location needs no settings', async () => {
  mockState = { ...mockGranted, permission: 'denied', precise: false, servicesOn: false, fake: {} };
  mockFix = fix;
  await render(step());
  await press(strings.where.hereNow);
  expect(onPick).toHaveBeenCalledWith(spot);
});

test.each([
  ['the pin map opens', () => press(strings.where.dropPin)],
  ['this one is skipped', () => press(strings.where.skip)],
  ['the step is asked to close', () => press(strings.common.close)],
  ['a search is typed', () =>
    act(async () => void fireEvent.changeText(screen.getByLabelText(strings.where.search), 'park'))],
  ['the step is gone', async () => void (await screen.unmount())],
])('stops waiting when %s', async (_, leave) => {
  await render(step());
  await press(strings.where.hereNow);
  expect(mockListeners.size).toBe(1);
  await leave();
  expect(mockListeners.size).toBe(0);
  await pass(tuning.hereWait);
  expect(screen.queryByText(strings.where.hereUnavailable)).toBeNull();
  await arrive(fix);
  expect(onPick).not.toHaveBeenCalled();
});

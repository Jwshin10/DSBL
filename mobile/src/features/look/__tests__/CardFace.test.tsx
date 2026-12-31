import { fireEvent, render, screen } from '@testing-library/react-native';
import { useState } from 'react';

import { avatarOf } from '@/core/avatar';
import type { OpenMemory } from '@/services/unlockGate';
import { strings } from '@/strings';

import { CardFace, LockedOrb } from '../CardFace';

// Reanimated's own mock needs its native part. Nothing here depends on the movement.
jest.mock('react-native-reanimated', () => {
  const { View } = jest.requireActual<typeof import('react-native')>('react-native');
  const effect = { duration: () => effect, delay: () => effect };
  return {
    __esModule: true,
    default: { View },
    Easing: { inOut: () => undefined },
    FadeOut: effect,
    ZoomIn: effect,
    useAnimatedStyle: () => ({}),
    // Opens at once. Waiting for a friend to land is in CardWait.test.tsx.
    useReducedMotion: () => true,
    useSharedValue: (value: number) => ({ get: () => value, set: () => undefined }),
    withRepeat: () => 0,
    withTiming: () => 0,
  };
});
jest.mock('expo-haptics', () => ({
  impactAsync: jest.fn(async () => undefined), ImpactFeedbackStyle: {},
  notificationAsync: jest.fn(async () => undefined), NotificationFeedbackType: {},
}));

const memory: OpenMemory = {
  id: 'm', placeID: 'p', kind: 'note', capturedAt: 0, timeZoneID: 'UTC', heading: null,
  note: 'secret', mediaUri: null, thumbnailUri: null, from: { id: 'f', username: 'sam' }, doodle: null,
};

test('an orb says only whose it is, the first tap shows the card, the second opens it', async () => {
  const onOpen = jest.fn();
  function Host() {
    const [revealed, setRevealed] = useState(false);
    return <CardFace memory={memory} owner="sam" avatar={avatarOf({ id: 'f' })} revealed={revealed} onReveal={() => setRevealed(true)} onOpen={onOpen} />;
  }
  await render(<Host />);
  expect(screen.getByText('sam')).toBeTruthy();
  expect(screen.queryByText('secret')).toBeNull();
  await fireEvent.press(screen.getByLabelText(strings.look.orb('sam')));
  expect(screen.getByText('secret')).toBeTruthy();
  expect(onOpen).not.toHaveBeenCalled();
  await fireEvent.press(screen.getByLabelText(strings.look.note));
  expect(onOpen).toHaveBeenCalledTimes(1);
});

test('an orb too far away says how far to go and stays an orb', async () => {
  await render(<LockedOrb owner="sam" togo="8 m" light={0.5} />);
  expect(screen.getByText(strings.look.closer('8 m'))).toBeTruthy();
  await fireEvent.press(screen.getByLabelText(strings.look.lockedOrb('sam', '8 m')));
  expect(screen.getByText('sam')).toBeTruthy();
});

test('an orb at the spot says the location is being checked, not how far to go', async () => {
  await render(<LockedOrb owner="sam" togo="1 m" checking light={1} />);
  expect(screen.getByText(strings.look.checking)).toBeTruthy();
  expect(screen.getByLabelText(strings.look.checkingOrb('sam'))).toBeTruthy();
  expect(screen.queryByText(strings.look.closer('1 m'))).toBeNull();
});

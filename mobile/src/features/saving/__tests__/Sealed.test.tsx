import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { AccessibilityInfo } from 'react-native';

import { strings } from '@/strings';
import { formatDistance } from '@/ui/format';

import { Sealed } from '../Sealed';

jest.mock('expo-haptics', () => ({ impactAsync: jest.fn(), ImpactFeedbackStyle: {} }));
jest.mock('react-native-reanimated', () => {
  const { View } = jest.requireActual<typeof import('react-native')>('react-native');
  const value = (v: number) => ({ get: () => v, set: () => undefined });
  return {
    __esModule: true, default: { View }, FadeIn: { delay: () => undefined },
    useAnimatedStyle: () => ({}), useReducedMotion: () => true, useSharedValue: value, withSequence: jest.fn(),
  };
});
const mockSetSeal = jest.fn();
jest.mock('@/services/app', () => ({
  gate: {
    getSnapshot: () => ({ places: [{ id: 'p', name: 'Pier', open: false, seal: null }, { id: 'q', open: false, seal: null }] }),
    setSeal: (...args: unknown[]) => mockSetSeal(...args),
  },
}));
jest.mock('@/ui', () => {
  const { Text } = jest.requireActual<typeof import('react-native')>('react-native');
  const Button = ({ label, onPress }: { label: string; onPress: () => void }) => <Text onPress={onPress}>{label}</Text>;
  return { Button, Icon: () => null, PixelDisc: () => null, PixelFrame: () => null, space: {}, T: Text, useTheme: () => ({}) };
});

const announce = jest.spyOn(AccessibilityInfo, 'announceForAccessibility').mockImplementation(() => undefined);
beforeEach(() => jest.useFakeTimers());
afterEach(() => jest.useRealTimers());

test('closes by itself, later when there is a warning to read', async () => {
  const onDone = jest.fn();
  const shown = await render(<Sealed placeIDs={['p']} rough={null} onDone={onDone} />);
  expect(screen.queryByText(/GPS was weak/)).toBeNull();
  await act(async () => jest.advanceTimersByTime(3000));
  expect(onDone).toHaveBeenCalledTimes(1);
  await shown.unmount();

  onDone.mockClear();
  await render(<Sealed placeIDs={['p']} rough={60} onDone={onDone} />);
  const warning = strings.saving.sealedRough(formatDistance(60));
  expect(screen.getByText(warning)).toBeTruthy();
  expect(announce).toHaveBeenLastCalledWith(expect.stringContaining(warning));
  await act(async () => jest.advanceTimersByTime(3000));
  expect(onDone).not.toHaveBeenCalled();
  await act(async () => jest.advanceTimersByTime(5000));
  expect(onDone).toHaveBeenCalledTimes(1);
});

test('waits once a seal is picked', async () => {
  const onDone = jest.fn();
  await render(<Sealed placeIDs={['p']} rough={null} onDone={onDone} />);
  const cat = screen.getByRole('button', { name: strings.seal.names.cat });
  await fireEvent(cat, 'touchStart');
  await fireEvent.press(cat);
  expect(mockSetSeal).toHaveBeenCalledWith('p', 'cat');
  await act(async () => jest.advanceTimersByTime(10_000));
  expect(onDone).not.toHaveBeenCalled();
  await fireEvent.press(screen.getByText(strings.common.done));
  expect(onDone).toHaveBeenCalledTimes(1);
});

test('offers no seals when several places were saved to', async () => {
  await render(<Sealed placeIDs={['p', 'q']} rough={null} onDone={jest.fn()} />);
  expect(screen.queryByRole('button', { name: strings.seal.names.cat })).toBeNull();
});

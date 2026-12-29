import { render, screen } from '@testing-library/react-native';

import type { PlaceView } from '@/services/unlockGate';

import { Pin } from '../Pin';

jest.mock('react-native-reanimated', () => {
  const { View } = jest.requireActual<typeof import('react-native')>('react-native');
  return { __esModule: true, default: { View }, useAnimatedStyle: (style: () => object) => style() };
});
jest.mock('../MapIcons', () => {
  const { View } = jest.requireActual<typeof import('react-native')>('react-native');
  return {
    At: ({ label }: { label: string }) => <View accessible accessibilityLabel={label} />,
    useMapState: () => ({}),
  };
});

const place = {
  id: 'p', name: 'Pier', coordinate: { latitude: 40, longitude: -73 }, friend: null, seal: null,
  memoryCount: 1, open: false, near: false, fetched: null, distance: null,
} as PlaceView;

const press = jest.fn();
const pin = (distance: number | null) => <Pin place={{ ...place, distance }} selected={false} onPress={press} />;

test('VoiceOver hears the distance as it is now, not as it was first drawn', async () => {
  const { rerender } = await render(pin(null));
  expect(screen.queryByLabelText(/\d+ (m|ft)\b/)).toBeNull();
  await rerender(pin(40));
  const near = screen.getByLabelText(/\d+ (m|ft)\b/).props.accessibilityLabel;
  await rerender(pin(80));
  expect(screen.getByLabelText(/\d+ (m|ft)\b/).props.accessibilityLabel).not.toBe(near);
}, 20_000);

import { act, fireEvent, render, screen } from '@testing-library/react-native';

import { photos } from '@/services/app';
import { strings } from '@/strings';

import { LargeView } from '../LargeView';

jest.mock('@/services/app', () => ({ photos: { file: jest.fn() } }));
jest.mock('@/services/native/previews', () => ({ previews: { ready: () => null } }));
jest.mock('@/features/hooks', () => ({ useAppActive: () => true }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0 }) }));
jest.mock('expo-image', () => ({ Image: jest.requireActual('react-native').View }));

const file = jest.mocked(photos.file);
const picture = () => screen.getByLabelText('Picture');
const zoom = () => act(() => fireEvent.scroll(screen.getByTestId('zoom'), { nativeEvent: { zoomScale: 2 } }));
const open = () => render(<LargeView uri="ph://a" kind="photo" label="Picture" onClose={() => undefined} />);

beforeEach(() => file.mockReset());

test('the photo keeps its full size', async () => {
  await open();
  expect(picture().props.allowDownscaling).toBe(false);
});

test('the first zoom swaps in the file without starting the view again', async () => {
  file.mockResolvedValue('file:///a.jpg');
  await open();
  const before = picture();
  expect(file).not.toHaveBeenCalled();

  await zoom();
  expect(picture().props.source).toBe('file:///a.jpg');
  expect(picture()).toBe(before);
  expect(file).toHaveBeenCalledTimes(1);
});

test('a file that cannot be fetched leaves the picture as it was', async () => {
  file.mockRejectedValue(new Error('offline'));
  await open();
  await zoom();

  expect(picture().props.source).toBe('ph://a');
  expect(screen.queryByText(strings.suggestions.largeFailed)).toBeNull();
});

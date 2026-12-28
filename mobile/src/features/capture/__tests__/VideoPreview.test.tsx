import { render, screen } from '@testing-library/react-native';

import { strings } from '@/strings';

import { VideoPreview } from '../VideoPreview';

const mockPlayer = { status: 'readyToPlay', loop: true, play: jest.fn(), pause: jest.fn() };

jest.mock('@/features/hooks', () => ({ useAppActive: () => true }));
jest.mock('expo', () => ({
  ...jest.requireActual('expo'),
  useEvent: () => ({ status: mockPlayer.status }),
}));
jest.mock('expo-video', () => {
  const { View } = jest.requireActual('react-native');
  return { useVideoPlayer: () => mockPlayer, VideoView: View };
});

const preview = (covered: boolean) => <VideoPreview uri="file:///clip.mov" durationMs={65_000} covered={covered} />;

beforeEach(() => {
  jest.clearAllMocks();
  mockPlayer.status = 'readyToPlay';
});

test('shows a player that waits to be played, and pauses it when covered', async () => {
  await render(preview(false));
  expect(screen.getByLabelText(strings.look.video)).toBeTruthy();
  expect(mockPlayer.play).not.toHaveBeenCalled();
  await screen.rerender(preview(true));
  expect(mockPlayer.pause).toHaveBeenCalled();
});

test('falls back to the length when the video cannot be played', async () => {
  mockPlayer.status = 'error';
  await render(preview(false));
  expect(screen.getByText('1:05')).toBeTruthy();
});

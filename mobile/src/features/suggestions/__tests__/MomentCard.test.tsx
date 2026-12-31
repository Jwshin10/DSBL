import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';

import type { Moment } from '@/core/moments';
import type { FoundAsset } from '@/core/types';
import { strings } from '@/strings';

import { MomentCard, Tile } from '../MomentCard';

const mockMake = jest.fn(async (uri: string) => `file:///small/${uri.slice(5)}.jpg`);
jest.mock('@/services/native/previews', () => {
  const { createPreviews } = jest.requireActual<typeof import('@/services/previews')>('@/services/previews');
  return { previews: createPreviews((uri) => mockMake(uri)) };
});
jest.mock('@/features/hooks', () => ({ useAreaName: () => 'Pier', useAppActive: () => true }));
const mockFile = jest.fn<Promise<string>, [string]>();
jest.mock('@/services/app', () => ({ photos: { file: (id: string) => mockFile(id) } }));
const mockPlayer = { status: 'readyToPlay', loop: true, play: jest.fn(), pause: jest.fn() };
jest.mock('expo', () => ({ ...jest.requireActual('expo'), useEvent: (player: { status: string }) => ({ status: player.status }) }));
const mockUseVideoPlayer = jest.fn((_uri: string) => mockPlayer);
jest.mock('expo-video', () => {
  const { View } = jest.requireActual<typeof import('react-native')>('react-native');
  return { useVideoPlayer: (uri: string) => mockUseVideoPlayer(uri), VideoView: View };
});
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
jest.mock('expo-image', () => {
  const { View } = jest.requireActual<typeof import('react-native')>('react-native');
  return {
    Image: ({ source, onError }: { source: string; onError?: () => void }) => (
      <View testID="picture" accessibilityLabel={source} {...{ onError }} />
    ),
  };
});

const asset = (id: string, kind: 'photo' | 'video'): FoundAsset => ({
  assetID: `ph://${id}`, kind, capturedAt: 1_750_000_000_000, latitude: 51, longitude: 0,
  durationMs: kind === 'video' ? 4000 : null, pixelWidth: 100, pixelHeight: 100,
});

test('shows a picture of every photo and video, never the library address itself', async () => {
  const assets = [asset('one', 'photo'), asset('two', 'video')];
  const moment: Moment = {
    key: 'k', assets, coordinate: { latitude: 51, longitude: 0 }, startsAt: 1_750_000_000_000, missingLocation: [],
  } as unknown as Moment;
  const nothing = () => undefined;
  await render(<MomentCard moment={moment} onSave={nothing} onSkip={nothing} onNotNow={nothing} onChangeDate={nothing} />);
  await act(async () => undefined);
  const shown = screen.getAllByTestId('picture', { includeHiddenElements: true }).map((p) => p.props.accessibilityLabel as string);
  expect(shown).toEqual(['file:///small/one.jpg', 'file:///small/two.jpg']);
});

// Layout doesn't run in tests, so this only guards the style that keeps tiles from being 0 high.
test('tiles are not stretched by the row they wrap in', async () => {
  await render(<Tile asset={asset('one', 'photo')} selected={false} missing={false} label="Photo" onPress={() => undefined} />);
  await act(async () => undefined);
  expect(StyleSheet.flatten(screen.getByRole('checkbox').props.style)).toMatchObject({ aspectRatio: 1, alignSelf: 'flex-start' });
});

test('saves what was chosen, with nothing to write or draw on first', async () => {
  const assets = [asset('one', 'photo'), asset('two', 'photo')];
  const moment = { key: 'k', assets, coordinate: null, startsAt: null, missingLocation: [] } as unknown as Moment;
  const onSave = jest.fn();
  const nothing = () => undefined;
  await render(<MomentCard moment={moment} onSave={onSave} onSkip={nothing} onNotNow={nothing} onChangeDate={nothing} />);
  await fireEvent.press(screen.getAllByRole('checkbox')[1]!);
  expect(screen.queryByLabelText(/note|draw/i)).toBeNull();
  await fireEvent.press(screen.getByRole('button', { name: strings.suggestions.save(1) }));
  expect(onSave.mock.lastCall).toEqual([[assets[1]]]);
});

describe('holding a tile', () => {
  const press = jest.fn();
  const tile = (kind: 'photo' | 'video', id = 'held') => (
    <Tile asset={asset(id, kind)} selected={false} missing={false} label="Item" onPress={press} />
  );
  const shown = () => screen.queryAllByTestId('picture', { includeHiddenElements: true }).map((p) => p.props.accessibilityLabel as string);
  const close = () => screen.queryByRole('button', { name: strings.common.close });

  beforeEach(() => {
    jest.clearAllMocks();
    mockFile.mockResolvedValue('file:///original.mov');
  });

  test('opens a photo large without choosing it, and closes', async () => {
    await render(tile('photo'));
    expect(close()).toBeNull();
    await fireEvent(screen.getByRole('checkbox'), 'longPress');
    expect(press).not.toHaveBeenCalled();
    expect(shown()).toContain('ph://held');
    expect(mockFile).not.toHaveBeenCalled();
    await fireEvent.press(close()!);
    expect(close()).toBeNull();
  });

  test('opens from the VoiceOver action', async () => {
    await render(tile('photo'));
    await fireEvent(screen.getByRole('checkbox'), 'accessibilityAction', { nativeEvent: { actionName: 'viewLarger' } });
    expect(close()).toBeTruthy();
    expect(press).not.toHaveBeenCalled();
  });

  test('tries the file when the library address will not show, then says it failed', async () => {
    mockFile.mockResolvedValue('file:///original.jpg');
    await render(tile('photo', 'odd'));
    await fireEvent(screen.getByRole('checkbox'), 'longPress');
    await fireEvent(screen.getByLabelText('ph://odd'), 'error');
    expect(mockFile).toHaveBeenCalledWith('ph://odd');
    await fireEvent(screen.getByLabelText('file:///original.jpg'), 'error');
    expect(screen.getByText(strings.suggestions.largeFailed)).toBeTruthy();
    expect(shown()).toContain('file:///small/odd.jpg');
  });

  test('plays a video straight from the library', async () => {
    await render(tile('video'));
    expect(mockUseVideoPlayer).not.toHaveBeenCalled();
    await fireEvent(screen.getByRole('checkbox'), 'longPress');
    expect(screen.getByLabelText(strings.look.video)).toBeTruthy();
    expect(mockUseVideoPlayer).toHaveBeenLastCalledWith('ph://held');
    expect(mockPlayer.play).toHaveBeenCalled();
    expect(mockFile).not.toHaveBeenCalled();
  });

  describe('a video the player cannot open from the library', () => {
    beforeEach(() => {
      mockUseVideoPlayer.mockImplementation((uri) => ({
        ...mockPlayer, status: uri.startsWith('ph://') ? 'error' : 'readyToPlay',
      }));
    });
    afterEach(() => mockUseVideoPlayer.mockImplementation(() => mockPlayer));

    test('is played from its file', async () => {
      await render(tile('video'));
      await fireEvent(screen.getByRole('checkbox'), 'longPress');
      expect(mockFile).toHaveBeenCalledTimes(1);
      expect(mockUseVideoPlayer).toHaveBeenLastCalledWith('file:///original.mov');
      expect(screen.queryByText(strings.suggestions.largeFailed)).toBeNull();
    });

    test('says so when the file cannot be fetched', async () => {
      mockFile.mockRejectedValue(new Error('offline'));
      await render(tile('video'));
      await fireEvent(screen.getByRole('checkbox'), 'longPress');
      expect(screen.getByText(strings.suggestions.largeFailed)).toBeTruthy();
    });

    test('ignores a file that arrives after closing', async () => {
      let arrive: (file: string) => void = () => undefined;
      mockFile.mockReturnValue(new Promise((resolve) => (arrive = resolve)));
      await render(tile('video'));
      await fireEvent(screen.getByRole('checkbox'), 'longPress');
      expect(screen.getByLabelText(strings.suggestions.largeLoading)).toBeTruthy();
      await fireEvent.press(close()!);
      await act(async () => arrive('file:///late.mov'));
      expect(mockUseVideoPlayer).not.toHaveBeenCalledWith('file:///late.mov');
    });
  });
});

test('says how many will be left out, only when some are picked', async () => {
  const assets = [asset('one', 'photo'), asset('two', 'photo'), asset('three', 'photo')];
  const moment = { key: 'k', assets, coordinate: null, startsAt: null, missingLocation: [] } as unknown as Moment;
  const nothing = () => undefined;
  await render(<MomentCard moment={moment} onSave={nothing} onSkip={nothing} onNotNow={nothing} onChangeDate={nothing} />);
  const line = () => screen.queryByText(/you didn’t pick/);
  expect(line()).toBeNull();
  await fireEvent.press(screen.getAllByRole('checkbox')[0]!);
  expect(screen.getByText(strings.suggestions.leftOut(2))).toBeTruthy();
  await fireEvent.press(screen.getAllByRole('checkbox')[1]!);
  expect(screen.getByText(strings.suggestions.leftOut(1))).toBeTruthy();
  await fireEvent.press(screen.getAllByRole('checkbox')[2]!);
  expect(line()).toBeNull();
});

test('changes the date from the date row', async () => {
  const moment = { key: 'k', assets: [asset('one', 'photo')], coordinate: null, startsAt: null, missingLocation: [] } as unknown as Moment;
  const onChangeDate = jest.fn();
  const nothing = () => undefined;
  await render(<MomentCard moment={moment} onSave={nothing} onSkip={nothing} onNotNow={nothing} onChangeDate={onChangeDate} />);
  await fireEvent.press(screen.getByText(strings.suggestions.unknownDate));
  expect(onChangeDate).toHaveBeenCalledTimes(1);
});

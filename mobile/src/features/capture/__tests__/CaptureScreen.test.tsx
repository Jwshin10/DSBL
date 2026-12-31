import 'react-native-gesture-handler/jestSetup';

import { act, fireEvent, render, screen, within } from '@testing-library/react-native';
import { Alert, StyleSheet, type AlertButton } from 'react-native';
import { State } from 'react-native-gesture-handler';
import { fireGestureHandler, getByGestureTestId } from 'react-native-gesture-handler/jest-utils';

import { zoomLimit } from '@/core/camera';
import type { MemoryEditorProps } from '@/features/editor/MemoryEditor';
import { tuning } from '@/core/tuning';
import { strings } from '@/strings';
import { formatDistance } from '@/ui/format';

import { CaptureScreen } from '../CaptureScreen';

let mockMode = 'note';
let mockAccuracy: number | null = null;
let mockFixArrived: () => void = () => undefined;
const mockBack = jest.fn();
jest.mock('expo-router', () => ({
  useLocalSearchParams: () => ({ mode: mockMode }),
  useRouter: () => ({
    back: mockBack,
    setParams: ({ mode }: { mode: string }) => (mockMode = mode),
  }),
}));
let mockActive = true;
let mockMicrophone = true;
let mockCamera: { zoom: number; flash: string; enableTorch: boolean; onMountError: () => void };
let mockShot = { width: 3, height: 4 };
let mockFinishRecording: (video: { uri: string }) => void;
jest.mock('expo-camera', () => {
  const { useImperativeHandle, useEffect } = jest.requireActual<typeof import('react')>('react');
  const granted = () => [{ granted: true, status: 'granted' }, jest.fn()];
  return {
    useCameraPermissions: granted,
    useMicrophonePermissions: () =>
      [{ granted: mockMicrophone, status: mockMicrophone ? 'granted' : 'denied' }, jest.fn()],
    CameraView: (props: { ref: import('react').Ref<object>; onCameraReady: () => void; onMountError: () => void } & typeof mockCamera) => {
      const { ref, onCameraReady } = props;
      mockCamera = props;
      useImperativeHandle(ref, () => ({
        takePictureAsync: async () => ({ uri: 'file:///a.jpg', ...mockShot }),
        recordAsync: () => new Promise((resolve) => (mockFinishRecording = resolve)),
        stopRecording: jest.fn(),
      }));
      useEffect(() => onCameraReady(), [onCameraReady]);
      return null;
    },
  };
});
jest.mock('expo-haptics', () => ({ impactAsync: jest.fn() }));
jest.mock('expo-image', () => ({ Image: () => null }));
jest.mock('react-native-safe-area-context', () => ({
  ...jest.requireActual('react-native-safe-area-context'),
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));
let mockEditor: MemoryEditorProps | null = null;
jest.mock('@/features/editor/MemoryEditor', () => ({
  MemoryEditor: (props: MemoryEditorProps) => ((mockEditor = props), null),
}));
jest.mock('@/ui/pixel/DoodleLayer', () => ({ DoodleLayer: () => null }));
jest.mock('@/features/hooks', () => ({ useAppActive: () => mockActive, useAskForLocation: () => undefined }));
const mockSaving = jest.fn();
jest.mock('@/features/saving/SaveFlow', () => ({ SaveFlow: (props: object) => (mockSaving(props), null) }));
jest.mock('@/services/app', () => ({ clock: { now: () => 0 } }));
jest.mock('@/services/native/aim', () => ({ aimAvailable: async () => false, trueHeading: () => null, watchAim: jest.fn() }));
jest.mock('@/services/native/location', () => ({
  location: {
    currentFix: () => (mockAccuracy === null ? null : { latitude: 1, longitude: 2, accuracy: mockAccuracy, timestamp: 0 }),
    onFix: (listener: () => void) => {
      mockFixArrived = listener;
      return () => undefined;
    },
  },
}));
jest.mock('@/services/native/system', () => ({ makeID: () => 'id', openPhoneSettings: jest.fn() }));
jest.mock('../VideoPreview', () => ({ VideoPreview: () => null }));
let mockButtons = 0;
jest.mock('@/ui', () => {
  const { Pressable, TextInput, View, Text } = jest.requireActual<typeof import('react-native')>('react-native');
  const button = ({ label, onPress }: { label: string; onPress: () => void }) => (
    mockButtons++, <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} />
  );
  return {
    Button: button,
    RoundButton: button,
    Input: TextInput,
    Screen: ({ children, footer }: { children: React.ReactNode; footer: React.ReactNode }) => <View>{children}{footer}</View>,
    PixelBox: View, PixelDisc: () => null, PixelFrame: () => null, Message: View, T: Text,
    captionBacking: {}, darkTheme: {}, paperTheme: {}, space: {}, useTheme: () => ({}),
  };
});

const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
const tap = (name: string) => fireEvent.press(screen.getByRole('button', { name }));
const answer = (text: string) =>
  act(async () => (alert.mock.lastCall![2] as AlertButton[]).find((b) => b.text === text)!.onPress?.());
const type = (label: string, text: string) => fireEvent.changeText(screen.getByLabelText(label), text);

const wait = () => act(async () => void jest.advanceTimersByTime(tuning.torchDelay));

beforeEach(() => {
  mockActive = true;
  mockMicrophone = true;
  jest.clearAllMocks();
  mockAccuracy = null;
});

describe('with a rough location', () => {
  const warning = /GPS is weak here/;

  test('a note says so while it is rough, and can be saved anyway', async () => {
    mockMode = 'note';
    mockAccuracy = 60;
    await render(<CaptureScreen />);
    expect(screen.getByText(strings.capture.rough(formatDistance(60)))).toBeTruthy();
    await act(async () => {
      mockAccuracy = 8;
      mockFixArrived();
    });
    expect(screen.queryByText(warning)).toBeNull();
    await act(async () => {
      mockAccuracy = 40;
      mockFixArrived();
    });
    expect(screen.getByText(warning)).toBeTruthy();
    await type(strings.capture.noteTitle, 'hello');
    await tap(strings.common.save);
    expect(mockSaving.mock.lastCall![0].drafts).toMatchObject([{ note: 'hello', accuracy: 40 }]);
  });

  test('a photo says so from when it was taken', async () => {
    mockMode = 'photo';
    mockAccuracy = 60;
    await render(<CaptureScreen />);
    await tap(strings.capture.takePhoto);
    mockAccuracy = 5;
    expect(screen.getByText(warning)).toBeTruthy();
    await tap(strings.capture.retake);
    await tap(strings.capture.takePhoto);
    expect(screen.queryByText(warning)).toBeNull();
  });
});

describe('a written note', () => {
  beforeEach(() => (mockMode = 'note'));

  test('cancels at once when there is nothing but spaces', async () => {
    await render(<CaptureScreen />);
    await type(strings.capture.noteTitle, '  ');
    await tap(strings.common.cancel);
    expect(alert).not.toHaveBeenCalled();
    expect(mockBack).toHaveBeenCalled();
  });

  test('asks before cancelling, and keeps or discards', async () => {
    await render(<CaptureScreen />);
    await type(strings.capture.noteTitle, 'hello');
    await tap(strings.common.cancel);
    await answer(strings.capture.keep);
    expect(mockBack).not.toHaveBeenCalled();
    await answer(strings.capture.discard);
    expect(mockBack).toHaveBeenCalled();
  });
});

describe('a photo', () => {
  beforeEach(() => (mockMode = 'photo'));

  test('is saved as taken when not edited', async () => {
    await render(<CaptureScreen />);
    await tap(strings.capture.takePhoto);
    expect(screen.getAllByRole('button').map((b) => b.props.accessibilityLabel)).toEqual(
      [strings.common.save, strings.capture.editPhoto, strings.capture.retake],
    );
    await tap(strings.common.save);
    expect(mockSaving.mock.lastCall![0].drafts).toMatchObject([{ kind: 'photo', fileUri: 'file:///a.jpg', note: null }]);
  });

  test('can be edited before saving, and the edit is saved with it', async () => {
    await render(<CaptureScreen />);
    await tap(strings.capture.takePhoto);
    await tap(strings.capture.editPhoto);
    expect(mockEditor!.memory).toMatchObject({ kind: 'photo', mediaUri: 'file:///a.jpg', note: null, doodle: null });
    await act(async () => mockEditor!.onDone({ note: 'Hello', doodle: 'drawn' }));
    expect(screen.getByText('Hello')).toBeTruthy();
    // Opened again, it carries on from what was made.
    await tap(strings.capture.editPhoto);
    expect(mockEditor!.memory).toMatchObject({ note: 'Hello', doodle: 'drawn' });
    await act(async () => mockEditor!.onCancel());
    await tap(strings.common.save);
    expect(mockSaving.mock.lastCall![0].drafts).toMatchObject([{ note: 'Hello', doodle: 'drawn' }]);
  });

  test('asks before retaking once it has been edited', async () => {
    await render(<CaptureScreen />);
    await tap(strings.capture.takePhoto);
    await tap(strings.capture.editPhoto);
    await act(async () => mockEditor!.onDone({ note: null, doodle: 'drawn' }));
    await tap(strings.capture.retake);
    expect(alert.mock.lastCall![0]).toBe(strings.doodle.discard);
    await answer(strings.capture.discard);
    expect(screen.getByRole('button', { name: strings.capture.takePhoto })).toBeTruthy();
  });

  test('is retaken at once', async () => {
    await render(<CaptureScreen />);
    await tap(strings.capture.takePhoto);
    await tap(strings.capture.retake);
    expect(alert).not.toHaveBeenCalled();
    expect(screen.getByRole('button', { name: strings.capture.takePhoto })).toBeTruthy();
  });
});

describe('a video', () => {
  beforeEach(() => (mockMode = 'video'));

  test('closes at once when not recording', async () => {
    await render(<CaptureScreen />);
    await tap(strings.common.close);
    expect(alert).not.toHaveBeenCalled();
    expect(mockBack).toHaveBeenCalled();
  });

  test('asks before retaking, and keeps or discards', async () => {
    await render(<CaptureScreen />);
    await tap(strings.capture.record);
    await act(async () => mockFinishRecording({ uri: 'file:///a.mov' }));
    expect(screen.queryByRole('button', { name: strings.capture.editPhoto })).toBeNull();
    await tap(strings.capture.retake);
    expect(alert.mock.lastCall![0]).toBe(strings.capture.discardVideo);
    await answer(strings.capture.keep);
    expect(screen.queryByRole('button', { name: strings.capture.record })).toBeNull();
    await answer(strings.capture.discard);
    expect(screen.getByRole('button', { name: strings.capture.record })).toBeTruthy();
  });

  test('asks before closing while recording, even if the recording ends meanwhile', async () => {
    await render(<CaptureScreen />);
    await tap(strings.capture.record);
    await tap(strings.common.close);
    expect(mockBack).not.toHaveBeenCalled();
    await act(async () => mockFinishRecording({ uri: 'file:///a.mov' }));
    expect(screen.getByRole('button', { name: strings.capture.retake })).toBeTruthy();
    await answer(strings.capture.discard);
    expect(mockBack).toHaveBeenCalled();
  });
});

const pinch = (scale: number) =>
  act(async () =>
    fireGestureHandler(getByGestureTestId('camera-pinch'), [
      { state: State.BEGAN, scale: 1 },
      { state: State.ACTIVE, scale: 1 },
      { state: State.ACTIVE, scale },
      { state: State.END, scale },
    ]),
  );

describe('zoom', () => {
  beforeEach(() => (mockMode = 'photo'));

  test('a pinch zooms up to the limit, and the label resets it', async () => {
    await render(<CaptureScreen />);
    expect(screen.queryByText(/^Zoom/)).toBeNull();
    await pinch(2);
    expect(mockCamera.zoom).toBeGreaterThan(0);
    expect(mockCamera.zoom).toBeLessThan(zoomLimit);
    await pinch(100);
    expect(mockCamera.zoom).toBe(zoomLimit);
    await tap(strings.capture.zoomed(100));
    expect(mockCamera.zoom).toBe(0);
  });

  test('can be adjusted with VoiceOver, and goes back when the camera is switched', async () => {
    await render(<CaptureScreen />);
    await fireEvent(screen.getByLabelText(strings.capture.zoom), 'accessibilityAction', {
      nativeEvent: { actionName: 'increment' },
    });
    expect(screen.getByText(strings.capture.zoomed(20))).toBeTruthy();
    await tap(strings.capture.flip);
    expect(mockCamera.zoom).toBe(0);
  });

  // A new config is sent to the native side again, which a pinch would do on every step.
  test('keeps one gesture config while zooming', async () => {
    await render(<CaptureScreen />);
    const config = () => (getByGestureTestId('camera-pinch') as unknown as { config: object }).config;
    const first = config();
    await pinch(2);
    expect(mockCamera.zoom).toBeGreaterThan(0);
    expect(config()).toBe(first);
  });

  test('doesn’t draw the buttons again', async () => {
    await render(<CaptureScreen />);
    mockButtons = 0;
    await pinch(2);
    expect(mockCamera.zoom).toBeGreaterThan(0);
    expect(mockButtons).toBe(0);
  });
});

describe('the flash', () => {
  test('cycles for a photo, is kept for a retake, and is not offered in front', async () => {
    mockMode = 'photo';
    await render(<CaptureScreen />);
    expect(mockCamera.flash).toBe('off');
    await tap(strings.capture.flash.off);
    expect(mockCamera.flash).toBe('auto');
    await tap(strings.capture.flash.auto);
    expect(mockCamera).toMatchObject({ flash: 'on', enableTorch: false });
    await tap(strings.capture.takePhoto);
    await tap(strings.capture.retake);
    expect(mockCamera.flash).toBe('on');
    await tap(strings.capture.flip);
    expect(mockCamera.flash).toBe('off');
    expect(screen.queryByRole('button', { name: /^Flash/ })).toBeNull();
  });

});

describe('the video light', () => {
  beforeEach(() => {
    mockMode = 'video';
    jest.useFakeTimers();
  });
  afterEach(() => jest.useRealTimers());

  async function turnOn() {
    const view = await render(<CaptureScreen />);
    await tap(strings.capture.light.off);
    await wait();
    expect(mockCamera.enableTorch).toBe(true);
    return view;
  }

  /** Off first, so the camera sees a change, then on again. */
  async function relights() {
    expect(mockCamera.enableTorch).toBe(false);
    await wait();
    expect(mockCamera.enableTorch).toBe(true);
  }

  test('can be switched while recording', async () => {
    await turnOn();
    await tap(strings.capture.record);
    await tap(strings.capture.light.on);
    expect(mockCamera.enableTorch).toBe(false);
    await wait();
    expect(mockCamera.enableTorch).toBe(false);
  });

  test('is asked for again after switching to the front and back', async () => {
    await turnOn();
    await tap(strings.capture.flip);
    await wait();
    expect(mockCamera.enableTorch).toBe(false);
    await tap(strings.capture.flip);
    await relights();
  });

  test('is asked for again on coming back to the app', async () => {
    const view = await turnOn();
    mockActive = false;
    await view.rerender(<CaptureScreen />);
    await wait();
    expect(mockCamera.enableTorch).toBe(false);
    mockActive = true;
    await view.rerender(<CaptureScreen />);
    await relights();
  });

  test('is asked for again after a retake', async () => {
    await turnOn();
    await tap(strings.capture.record);
    await act(async () => mockFinishRecording({ uri: 'file:///a.mov' }));
    await tap(strings.capture.retake);
    await answer(strings.capture.discard);
    await relights();
  });
});

describe('the Photo / Video switch', () => {
  beforeEach(() => {
    mockMode = 'photo';
    jest.useFakeTimers();
  });
  afterEach(() => jest.useRealTimers());

  test('changes what the shutter does, keeping the camera and turning the light off', async () => {
    await render(<CaptureScreen />);
    await tap(strings.capture.flip);
    await tap(strings.capture.flip);
    await tap(strings.capture.flash.off);
    await tap(strings.capture.flip);
    await tap(strings.capture.modes.video);
    await screen.rerender(<CaptureScreen />);
    expect(screen.getByRole('button', { name: strings.capture.record })).toBeTruthy();
    expect(mockCamera).toMatchObject({ facing: 'front' });
    await tap(strings.capture.flip);
    await wait();
    expect(screen.getByRole('button', { name: strings.capture.light.off })).toBeTruthy();
    expect(mockCamera.enableTorch).toBe(false);
  });

  test('is hidden while recording', async () => {
    mockMode = 'video';
    await render(<CaptureScreen />);
    await tap(strings.capture.record);
    expect(screen.queryByRole('button', { name: strings.capture.modes.photo })).toBeNull();
  });
});

test('a photo is framed in the sensor\'s shape, so it is not cropped to the tall screen', async () => {
  mockMode = 'photo';
  await render(<CaptureScreen />);
  expect(StyleSheet.flatten((mockCamera as unknown as { style: object }).style)).toMatchObject({ aspectRatio: 3 / 4 });
});

test('a photo follows how the phone is held, though the app stays upright', async () => {
  mockMode = 'photo';
  await render(<CaptureScreen />);
  expect(mockCamera).toMatchObject({ responsiveOrientationWhenOrientationLocked: true });
});

test('a sideways photo is reviewed in its own wide shape', async () => {
  mockMode = 'photo';
  mockShot = { width: 4, height: 3 };
  await render(<CaptureScreen />);
  await tap(strings.capture.takePhoto);
  expect(StyleSheet.flatten(screen.getByTestId('review-photo').props.style)).toMatchObject({ aspectRatio: 4 / 3 });
  mockShot = { width: 3, height: 4 };
});

test('warnings over the camera sit on a dark label that pinches pass through', async () => {
  mockMode = 'video';
  await render(<CaptureScreen />);
  expect(screen.queryByTestId('caption-backing')).toBeNull();
  await screen.unmount();

  mockMicrophone = false;
  await render(<CaptureScreen />);
  await act(async () => mockCamera.onMountError());
  const label = screen.getByTestId('caption-backing');
  expect(within(label).getByText(strings.capture.microphoneDenied)).toHaveProp('accessibilityLiveRegion', 'polite');
  expect(within(label).getByText(strings.capture.failed)).toBeTruthy();
  expect(label.parent).toHaveProp('pointerEvents', 'none');
});

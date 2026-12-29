import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { Alert, type AlertButton } from 'react-native';

import { strings } from '@/strings';
import { formatDistance } from '@/ui/format';

import { CaptureScreen } from '../CaptureScreen';

let mockMode = 'note';
let mockAccuracy: number | null = null;
let mockFixArrived: () => void = () => undefined;
const mockBack = jest.fn();
jest.mock('expo-router', () => ({
  useLocalSearchParams: () => ({ mode: mockMode }),
  useRouter: () => ({ back: mockBack }),
}));
let mockFinishRecording: (video: { uri: string }) => void;
jest.mock('expo-camera', () => {
  const { useImperativeHandle, useEffect } = jest.requireActual<typeof import('react')>('react');
  const granted = () => [{ granted: true, status: 'granted' }, jest.fn()];
  return {
    useCameraPermissions: granted,
    useMicrophonePermissions: granted,
    CameraView: ({ ref, onCameraReady }: { ref: import('react').Ref<object>; onCameraReady: () => void }) => {
      useImperativeHandle(ref, () => ({
        takePictureAsync: async () => ({ uri: 'file:///a.jpg', width: 3, height: 4 }),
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
jest.mock('@/features/hooks', () => ({ useAppActive: () => true, useAskForLocation: () => undefined }));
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
jest.mock('@/ui', () => {
  const { Pressable, TextInput, View, Text } = jest.requireActual<typeof import('react-native')>('react-native');
  const button = ({ label, onPress }: { label: string; onPress: () => void }) => (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} />
  );
  return {
    Button: button,
    RoundButton: button,
    Input: TextInput,
    Screen: ({ children, footer }: { children: React.ReactNode; footer: React.ReactNode }) => <View>{children}{footer}</View>,
    PixelBox: View, PixelDisc: () => null, PixelFrame: () => null, Message: View, T: Text,
    darkTheme: {}, paperTheme: {}, space: {}, useTheme: () => ({}),
  };
});

const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
const tap = (name: string) => fireEvent.press(screen.getByRole('button', { name }));
const answer = (text: string) =>
  act(async () => (alert.mock.lastCall![2] as AlertButton[]).find((b) => b.text === text)!.onPress?.());
const type = (label: string, text: string) => fireEvent.changeText(screen.getByLabelText(label), text);

beforeEach(() => {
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

  test('is retaken at once without a note, and asks with one', async () => {
    await render(<CaptureScreen />);
    await tap(strings.capture.takePhoto);
    await tap(strings.capture.retake);
    expect(alert).not.toHaveBeenCalled();
    await tap(strings.capture.takePhoto);
    await type(strings.capture.noteOptional, 'hello');
    await tap(strings.capture.retake);
    expect(screen.queryByRole('button', { name: strings.capture.takePhoto })).toBeNull();
    await answer(strings.capture.discard);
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

  test('asks before retaking', async () => {
    await render(<CaptureScreen />);
    await tap(strings.capture.record);
    await act(async () => mockFinishRecording({ uri: 'file:///a.mov' }));
    await tap(strings.capture.retake);
    expect(alert).toHaveBeenCalled();
    expect(screen.queryByRole('button', { name: strings.capture.record })).toBeNull();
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

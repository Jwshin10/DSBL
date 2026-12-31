import { blockCapture, coverInAppSwitcher } from '../appSwitcher';

const mockEnable = jest.fn();
const mockPrevent = jest.fn(async (_key: string) => undefined);
const mockAllow = jest.fn(async (_key: string) => undefined);
let mockMissing = false;
jest.mock('expo-screen-capture', () => {
  if (mockMissing) throw new Error("Cannot find native module 'ExpoScreenCapture'");
  return {
    enableAppSwitcherProtectionAsync: mockEnable,
    preventScreenCaptureAsync: mockPrevent,
    allowScreenCaptureAsync: mockAllow,
  };
});

beforeEach(() => {
  jest.resetModules();
  mockEnable.mockReset().mockResolvedValue(undefined);
  mockMissing = false;
});

test('asks for the strongest blur', async () => {
  await coverInAppSwitcher();
  expect(mockEnable).toHaveBeenCalledWith(1);
});

test('a refusal from the phone is ignored', async () => {
  mockEnable.mockRejectedValue(new Error('unavailable'));
  await expect(coverInAppSwitcher()).resolves.toBeUndefined();
});

test('a build without the native module still opens', async () => {
  mockMissing = true;
  await expect(coverInAppSwitcher()).resolves.toBeUndefined();
  expect(mockEnable).not.toHaveBeenCalled();
});

const settle = () => new Promise<void>((resolve) => setTimeout(resolve, 0));

test('capture is blocked until everyone has let go', async () => {
  const one = blockCapture();
  const two = blockCapture();
  expect(mockPrevent.mock.calls).toEqual([['friend']]);
  one();
  one();
  await settle();
  expect(mockAllow).not.toHaveBeenCalled();
  two();
  await settle();
  expect(mockAllow.mock.calls).toEqual([['friend']]);
});

test('handing over from one screen to another never allows capture in between', async () => {
  mockPrevent.mockClear();
  mockAllow.mockClear();
  const one = blockCapture();
  one();
  const two = blockCapture();
  await settle();
  expect(mockPrevent).toHaveBeenCalledTimes(1);
  expect(mockAllow).not.toHaveBeenCalled();
  two();
  await settle();
});

test('a refusal to block is asked again next time', async () => {
  mockPrevent.mockClear();
  mockPrevent.mockRejectedValueOnce(new Error('no window'));
  const one = blockCapture();
  await settle();
  const two = blockCapture();
  expect(mockPrevent).toHaveBeenCalledTimes(2);
  one();
  two();
  await settle();
});

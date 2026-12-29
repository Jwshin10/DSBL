import { coverInAppSwitcher } from '../appSwitcher';

const mockEnable = jest.fn();
let mockMissing = false;
jest.mock('expo-screen-capture', () => {
  if (mockMissing) throw new Error("Cannot find native module 'ExpoScreenCapture'");
  return { enableAppSwitcherProtectionAsync: mockEnable };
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

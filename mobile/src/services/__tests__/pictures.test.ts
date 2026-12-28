import type { File } from 'expo-file-system';

import { writeJpeg } from '../native/pictures';

const mockImage = { saveAsync: jest.fn(async () => ({ uri: 'file:///tmp.jpg' })), release: jest.fn() };
const mockContext = { renderAsync: jest.fn(async () => mockImage), release: jest.fn() };
jest.mock('expo-image-manipulator', () => ({
  ImageManipulator: { manipulate: () => mockContext }, SaveFormat: { JPEG: 'jpeg' },
}));
jest.mock('expo-file-system', () => ({ File: class { move = async () => undefined; } }));

beforeEach(() => jest.clearAllMocks());
const write = () => writeJpeg('file:///photo.heic', {} as File, 640, 0.8);

test('lets go of the picture once it is written', async () => {
  await write();
  expect(mockImage.release).toHaveBeenCalledTimes(1);
  expect(mockContext.release).toHaveBeenCalledTimes(1);
});

test('lets go of it when writing fails, too', async () => {
  mockImage.saveAsync.mockRejectedValueOnce(new Error('full'));
  await expect(write()).rejects.toThrow('full');
  expect(mockImage.release).toHaveBeenCalledTimes(1);
  mockContext.renderAsync.mockRejectedValueOnce(new Error('broken'));
  await expect(write()).rejects.toThrow('broken');
  expect(mockContext.release).toHaveBeenCalledTimes(2);
});

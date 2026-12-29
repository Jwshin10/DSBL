import { saveDraft, type Draft } from '../drafts';

const mockRename = jest.fn();
const mockChanged = jest.fn();
const mockSave = jest.fn(async (_input: object) => ({ memoryID: 'm1', placeID: 'p1' }));
jest.mock('@/services/app', () => ({
  clock: { now: () => 1_750_000_000_000 },
  gate: { renamePlace: (...args: unknown[]) => mockRename(...args) },
  geocoder: { describe: async () => null },
  placesChanged: () => mockChanged(),
  save: (input: object) => mockSave(input),
  photos: {}, settings: { get: () => false }, suggestions: {},
}));

const draft = {
  key: 'a', kind: 'note', note: 'hi', at: { latitude: 51, longitude: 0 }, capturedAt: 1_700_000_000_000,
  fileUri: null, assetID: null, isCapture: false,
} as Draft;
const signal = new AbortController().signal;

beforeEach(() => jest.clearAllMocks());

test('gives the place the chosen name once it is saved', async () => {
  await saveDraft({ ...draft, placeName: 'Home' }, signal);
  expect(mockRename).toHaveBeenCalledWith('p1', 'Home');
  expect(mockChanged).toHaveBeenCalled();
});

test('leaves the name alone if none was chosen', async () => {
  await saveDraft(draft, signal);
  expect(mockRename).not.toHaveBeenCalled();
});

test('saves the drawing with the memory, shared or not', async () => {
  await saveDraft({ ...draft, doodle: '1.1c.1c;s000000' }, signal);
  expect(mockSave.mock.lastCall![0]).toMatchObject({ doodle: '1.1c.1c;s000000' });
});

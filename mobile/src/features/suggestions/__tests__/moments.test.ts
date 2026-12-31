import type { Moment } from '@/core/moments';
import type { FoundAsset } from '@/core/types';

import { putOff, useMoments } from '../moments';

const asset = (id: string, capturedAt: number): FoundAsset => ({
  assetID: id, kind: 'photo', capturedAt, latitude: 51, longitude: 0,
  durationMs: null, pixelWidth: 100, pixelHeight: 100,
});
const mockPending = [asset('old', 1_700_000_000_000), asset('new', 1_750_000_000_000)];
jest.mock('@/features/hooks', () => ({ useData: (read: () => unknown) => read() }));
jest.mock('@/services/app', () => ({ dataChanged: { emit: jest.fn() }, suggestions: { pending: () => mockPending } }));

const useShown = () => useMoments().map((m: Moment) => m.assets[0]!.assetID);

test('undo brings back only the last moment put off', () => {
  const [first, second] = useMoments();
  putOff(first!);
  const undo = putOff(second!);
  expect(useShown()).toEqual([]);
  undo();
  expect(useShown()).toEqual(['old']);
});

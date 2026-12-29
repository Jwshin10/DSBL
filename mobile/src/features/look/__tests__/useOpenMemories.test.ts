import { renderHook } from '@testing-library/react-native';

import type { OpenMemory } from '@/services/unlockGate';

import { useOpenMemories } from '../useOpenMemories';

let mockSnapshot = { places: [{ id: 'p', open: true }] };
let mockMemories: OpenMemory[] = [];
jest.mock('@/features/hooks', () => ({ useGate: () => mockSnapshot }));
jest.mock('@/services/app', () => ({ gate: { isOpen: () => true, memories: () => mockMemories } }));

test('a drawing made or changed shows', async () => {
  const memory = { id: 'm', placeID: 'p', note: null, doodle: null } as OpenMemory;
  mockMemories = [memory];
  const { result, rerender } = await renderHook(() => useOpenMemories());
  mockMemories = [{ ...memory, doodle: '1.1c.1c;s000000' }];
  mockSnapshot = { places: [...mockSnapshot.places] };
  await rerender(undefined);
  expect(result.current[0]!.doodle).toBe('1.1c.1c;s000000');
});

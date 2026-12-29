import { fireEvent, render, screen } from '@testing-library/react-native';
import { Alert } from 'react-native';

import { strings } from '@/strings';

import { CorrectScreen } from '../CorrectScreen';

jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
jest.mock('@/features/hooks', () => ({ useGate: () => undefined }));
// Stands in for the map and search: picks a spot.
jest.mock('@/features/saving/WhereStep', () => {
  const { Pressable } = jest.requireActual<typeof import('react-native')>('react-native');
  return {
    WhereStep: ({ onPick }: { onPick: (spot: object) => void }) => (
      <Pressable accessibilityRole="button" accessibilityLabel="spot" onPress={() => onPick({})} />
    ),
  };
});
jest.mock('@/services/app', () => ({
  gate: { correctable: () => [{ ids: ['a'], placeID: 'p', savedAt: 0, placeName: 'Pier', coordinate: {} }] },
  moveMemories: () => {
    const { LockedError: Locked } = jest.requireActual<typeof import('@/services/unlockGate')>('@/services/unlockGate');
    throw new Locked();
  },
}));

test('says why when the 24 hours ran out while choosing the spot', async () => {
  const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
  await render(<CorrectScreen />);
  await fireEvent.press(screen.getByRole('button', { name: /Pier/ }));
  await fireEvent.press(screen.getByRole('button', { name: 'spot' }));
  expect(alert).toHaveBeenCalledWith(strings.common.somethingWrong, strings.correct.body);
  expect(screen.queryByRole('button', { name: 'spot' })).toBeNull();
});

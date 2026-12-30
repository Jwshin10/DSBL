import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { Alert } from 'react-native';

import { strings } from '@/strings';

import { CorrectScreen } from '../CorrectScreen';

let mockPick: (spot: object) => void;
jest.mock('@/features/hooks', () => ({ useGate: () => ({}) }));
jest.mock('@/features/look/MemoryActions', () => {
  const { Alert } = jest.requireActual<typeof import('react-native')>('react-native');
  return {
    whileOpen: (change: () => void, title: string, body: string) => {
      try {
        change();
      } catch {
        Alert.alert(title, body);
      }
    },
  };
});
jest.mock('@/features/saving/WhereStep', () => ({
  WhereStep: ({ onPick }: { onPick: (spot: object) => void }) => ((mockPick = onPick), null),
}));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
jest.mock('@/services/app', () => ({
  gate: {
    correctable: () => [
      { ids: ['m'], placeID: 'p', savedAt: 0, placeName: 'Park', coordinate: { latitude: 1, longitude: 1 } },
    ],
  },
  moveMemories: () => {
    throw new Error('locked');
  },
}));

test('says so if the 24 hours end while the spot is being picked', async () => {
  const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
  await render(<CorrectScreen />);
  await act(async () => void fireEvent.press(screen.getAllByRole('button')[0]!));
  await act(async () => mockPick({}));
  expect(alert).toHaveBeenCalledWith(strings.correct.tooLateTitle, strings.correct.tooLate);
});

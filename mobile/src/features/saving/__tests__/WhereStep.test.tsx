import { act, fireEvent, render, screen } from '@testing-library/react-native';

import { strings } from '@/strings';

import { WhereStep } from '../WhereStep';

const mockSearch = jest.fn();
jest.mock('@/services/app', () => ({
  geocoder: { search: (text: string) => mockSearch(text) },
  suggestions: { near: () => [] },
}));
jest.mock('@/services/native/location', () => ({ location: {} }));
jest.mock('@/features/hooks', () => ({ useAreaName: () => null, useLocationState: () => undefined }));
jest.mock('@/features/map/MapIcons', () => ({}));
jest.mock('@/features/map/useLiveMap', () => ({}));
jest.mock('@/features/map/YouAreHere', () => ({}));
jest.mock('react-native-maps', () => ({}));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));

const place = (label: string) => [{ latitude: 1, longitude: 2, label }];

test('a slow earlier search doesn’t replace a later one', async () => {
  const answers: ((results: object[]) => void)[] = [];
  mockSearch.mockImplementation(() => new Promise((resolve) => answers.push(resolve)));
  await render(<WhereStep title="Where" onPick={jest.fn()} onClose={jest.fn()} />);
  const search = async (text: string) => {
    const box = screen.getByLabelText(strings.where.search);
    await act(async () => void fireEvent.changeText(box, text));
    await act(async () => void fireEvent(box, 'submitEditing'));
  };
  await search('old');
  await search('new');
  await act(async () => answers[1]!(place('New Pier')));
  await act(async () => answers[0]!(place('Old Mill')));
  expect(screen.getByText('New Pier')).toBeTruthy();
  expect(screen.queryByText('Old Mill')).toBeNull();
});

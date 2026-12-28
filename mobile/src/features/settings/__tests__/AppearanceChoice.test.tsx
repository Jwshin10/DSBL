import { act, fireEvent, render, screen } from '@testing-library/react-native';

import { AppearanceChoice } from '../AppearanceChoice';

let mockMode: 'auto' | 'light' | 'dark';
const mockSetAppearance = jest.fn();
jest.mock('@/services/app', () => ({
  settings: { get: () => mockMode },
  setAppearance: (mode: string) => mockSetAppearance(mode),
  dataChanged: { subscribe: () => () => undefined },
  dataVersion: () => 0,
}));
jest.mock('@/services/native/location', () => ({ location: {} }));

test.each([['auto', 'Automatic'], ['light', 'Light'], ['dark', 'Dark']] as const)('marks %s as chosen', async (mode, name) => {
  mockMode = mode;
  await render(<AppearanceChoice />);
  const chosen = screen.getAllByRole('button').filter((b) => b.props.accessibilityState.selected);
  expect(chosen.map((b) => b.props.accessibilityLabel)).toEqual([name]);
});

test('changes the mode when tapped', async () => {
  mockMode = 'auto';
  await render(<AppearanceChoice />);
  await act(async () => void fireEvent.press(screen.getByRole('button', { name: 'Light' })));
  expect(mockSetAppearance).toHaveBeenCalledWith('light');
});

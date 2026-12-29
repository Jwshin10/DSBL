import { fireEvent, render, screen } from '@testing-library/react-native';

import { Button, Toggle } from '@/ui';
import { icons } from '@/ui/pixel/icons';
import { BODY_POSES, bodyRows } from '@/ui/pixel/PixelBody';
import { cellsToPath, discRows, isDarkColor } from '@/ui/pixel/shapes';

test.each(Object.entries(icons))('the drawing of %s fits its square and has straight sides', (_, { rows }) => {
  expect(rows.length).toBeLessThanOrEqual(16);
  expect(new Set(rows.map((r) => r.length)).size).toBe(1);
  expect(rows[0]!.length).toBeLessThanOrEqual(16);
  expect(rows.join('')).toMatch(/^[#o.-]+$/);
});

test('joins cells next to each other and centres the drawing', () => {
  expect(cellsToPath(['##.#'], '#', 6)).toBe('M1 2h2v1h-2zM4 2h1v1h-1z');
});

test('round shapes are the same upside down', () => {
  for (const size of [22, 23, 40]) expect(discRows(size)).toEqual([...discRows(size)].reverse());
});

test('tells dark lines from light ones', () => {
  expect([isDarkColor('#4A2F27'), isDarkColor('#fff')]).toEqual([true, false]);
});

test('a switch says whether it is on, and asks for the opposite', async () => {
  const onChange = jest.fn();
  await render(<Toggle label="Glow" value onChange={onChange} />);
  const row = screen.getByRole('switch', { name: 'Glow' });
  expect(row.props.accessibilityState.checked).toBe(true);
  await fireEvent.press(row);
  expect(onChange).toHaveBeenCalledWith(false);
});

test('a disabled button does nothing', async () => {
  const onPress = jest.fn();
  await render(<Button label="Save" disabled onPress={onPress} />);
  await fireEvent.press(screen.getByRole('button', { name: 'Save' }));
  expect(onPress).not.toHaveBeenCalled();
});

test('each pose of the body keeps to its grid, and only the waving arm moves', () => {
  const [rest, out, waveIn] = BODY_POSES.map(bodyRows);
  for (const rows of [rest!, out!, waveIn!]) expect(new Set(rows.map((r) => r.length))).toEqual(new Set([24]));
  expect(out).not.toEqual(waveIn);
  const feet = (rows: string[]) => rows.slice(-5);
  expect(feet(out!)).toEqual(feet(rest!));
});

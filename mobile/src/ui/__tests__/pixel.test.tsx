import { fireEvent, render, screen } from '@testing-library/react-native';

import { avatarOf, choicesOf } from '@/core/avatar';
import { Button, Toggle } from '@/ui';
import { icons } from '@/ui/pixel/icons';
import { LINE, outline } from '@/ui/pixel/avatarParts';
import { bodyCells, bodyPaths, BODY_POSES } from '@/ui/pixel/PixelBody';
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

test.each(Array.from({ length: choicesOf('top') }, (_, top) => top))(
  'top %i: the figure keeps to its grid, and only the waving arm moves',
  (top) => {
    for (let hair = 0; hair < choicesOf('hair'); hair++) {
      const [rest, out, waveIn] = BODY_POSES.map((pose) => bodyCells({ ...avatarOf({ id: 'a' }), top, hair }, pose));
      for (const cells of [rest!, out!, waveIn!]) {
        expect(new Set(cells.map((r) => r.length))).toEqual(new Set([24]));
        expect(cells.flat()).not.toContain(undefined);
      }
      expect(out).not.toEqual(waveIn);
      const legs = (cells: (string | null)[][]) => cells.slice(-6);
      expect(legs(out!)).toEqual(legs(rest!));
    }
  },
);

test('outlines what is drawn, up to the edges of the grid', () => {
  const cells = [['a', null, null], [null, null, null], [null, null, 'b']];
  outline(cells);
  expect(cells).toEqual([['a', LINE, null], [LINE, null, LINE], [null, LINE, 'b']]);
});

test.each(BODY_POSES)('the paths of the figure paint its pixels and no others (%s)', (pose) => {
  const avatar = avatarOf({ id: 'a' });
  const painted = bodyCells(avatar, pose).map((row) => row.map((): string | null => null));
  for (const { color, path } of bodyPaths(avatar, pose)) {
    for (const [, x, y, width] of path.matchAll(/M(\d+) (\d+)h(\d+)/g)) {
      // The figure starts one pixel in, to sit in the middle of its square.
      for (let i = 0; i < Number(width); i++) painted[Number(y)]![Number(x) - 1 + i] = color;
    }
  }
  expect(painted).toEqual(bodyCells(avatar, pose));
});

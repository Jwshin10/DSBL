import { fireEvent, render, screen } from '@testing-library/react-native';

import { avatarOf, choicesOf } from '@/core/avatar';
import { Button, T, Toggle } from '@/ui';
import { icons } from '@/ui/pixel/icons';
import { LINE, outline } from '@/ui/pixel/avatarParts';
import { bodyCells, bodyPaths, BODY_POSES } from '@/ui/pixel/PixelBody';
import { cellsToPath, colorPaths, discRows, isDarkColor } from '@/ui/pixel/shapes';

test.each(Object.entries(icons))('the drawing of %s fits its square and has straight sides', (_, { rows }) => {
  expect(rows.length).toBeLessThanOrEqual(16);
  expect(new Set(rows.map((r) => r.length)).size).toBe(1);
  expect(rows[0]!.length).toBeLessThanOrEqual(16);
  expect(rows.join('')).toMatch(/^[#o.-]+$/);
});

test('joins cells next to each other and centres the drawing', () => {
  expect(cellsToPath(['##.#'], '#', 6)).toBe('M1 2h2v1h-2zM4 2h1v1h-1z');
});

test('makes one path for each colour, and none for empty cells', () => {
  expect(colorPaths([['a', 'a', 'b'], [null, 'a', null]], 1)).toEqual([
    { color: 'a', path: 'M1 0h2v1h-2zM2 1h1v1h-1z' },
    { color: 'b', path: 'M3 0h1v1h-1z' },
  ]);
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

test('a crouch brings the figure down two pixels and leaves the shoes where they are', () => {
  for (let top = 0; top < choicesOf('top'); top++) {
    for (let hair = 0; hair < choicesOf('hair'); hair++) {
      for (let hat = 0; hat < choicesOf('hat'); hat++) {
        const avatar = { ...avatarOf({ id: 'a' }), top, hair, hat };
        const rest = bodyCells(avatar, 'rest');
        const crouch = bodyCells(avatar, 'crouch');
        expect(crouch.map((r) => r.length)).toEqual(rest.map((r) => r.length));
        expect(crouch.flat()).not.toContain(undefined);
        // The shoes and the line under them.
        expect(crouch.slice(-2)).toEqual(rest.slice(-2));
        // Head and body, with nothing lost off the top.
        expect(crouch.slice(2, 23)).toEqual(rest.slice(0, 21));
      }
    }
  }
});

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

test('large text enlarges the pixel font only so far, and other text freely', async () => {
  await render(
    <>
      <T variant="heading">Heading</T>
      <T>Body</T>
      <T variant="label" maxFontSizeMultiplier={1.4}>Label</T>
    </>,
  );
  expect(screen.getByText('Heading').props.maxFontSizeMultiplier).toBe(1.6);
  expect(screen.getByText('Body').props.maxFontSizeMultiplier).toBeUndefined();
  expect(screen.getByText('Label').props.maxFontSizeMultiplier).toBe(1.4);
});

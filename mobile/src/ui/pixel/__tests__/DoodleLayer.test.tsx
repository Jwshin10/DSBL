import { act, fireEvent, render, screen } from '@testing-library/react-native';

import type { Doodle } from '@/core/doodle';

import { DoodleLayer } from '../DoodleLayer';

/** The outlines drawn, shadows included. */
async function paths(code: string) {
  await render(<DoodleLayer doodle={code} />);
  return JSON.stringify(screen.toJSON());
}

test('the small pen draws half a cell wide, without gaps', async () => {
  // From (1,1) to (3,1): five half cells in one run.
  expect(await paths('1.a.a;s0201010301')).toContain('M1.25 1.25h2.5v0.5h-2.5z');
});

test('the medium pen is still a cell wide', async () => {
  expect(await paths('1.a.a;s0001010301')).toContain('M1 1h3v1h-3z');
});

test('a small sticker is half the size of a medium one', async () => {
  expect(await paths('1.3k.3k;t0021e1e')).toContain('h-');
  expect(await paths('1.3k.3k;t0021e1e')).toContain('v0.5');
});

test.each([0, 1, 2] as const)('a line that grows looks as one drawn at once (brush %i)', async (brush) => {
  const way = [{ x: 1, y: 1 }, { x: 9, y: 4 }, { x: 3, y: 12 }, { x: 14, y: 12 }, { x: 2, y: 2 }];
  const drawing = (n: number): Doodle => ({
    width: 16, height: 16, marks: [{ kind: 'stroke', colour: 1, brush, points: way.slice(0, n) }],
  });
  const growing = await render(<DoodleLayer doodle={drawing(1)} />);
  for (let n = 2; n <= way.length; n++) await growing.rerender(<DoodleLayer doodle={drawing(n)} />);
  const grown = JSON.stringify(screen.toJSON());
  await growing.unmount();
  await render(<DoodleLayer doodle={drawing(way.length)} />);
  expect(grown).toBe(JSON.stringify(screen.toJSON()));
});

const lay = (width: number, height: number) =>
  act(async () => void fireEvent(screen.getByTestId('doodle', { includeHiddenElements: true }), 'layout', { nativeEvent: { layout: { width, height } } }));

test('text is as large as the picture makes it, whatever the phone’s text size', async () => {
  // A square grid of 128, with a bar of text in its middle.
  await render(<DoodleLayer doodle="1.3k.3k;x001s1s2s00:hello" />);
  await lay(200, 400);
  const small = screen.getByText('hello');
  expect(small.props.allowFontScaling).toBe(false);
  expect(small).toHaveStyle({ fontSize: 200 * 0.047 });
  await lay(400, 400);
  expect(screen.getByText('hello')).toHaveStyle({ fontSize: 400 * 0.047 });
});

test('a sticker that was sized and turned is drawn that way, about its middle', async () => {
  // Twice the size and a quarter turn, with (50, 50) staying where it is.
  expect(await paths('1.3k.3k;t0001e1e5k2i')).toContain(',2,-2,1.2246467991473532e-16,150,-50]');
});

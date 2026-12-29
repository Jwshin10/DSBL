import { render, screen } from '@testing-library/react-native';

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

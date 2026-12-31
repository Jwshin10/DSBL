import { JUMP_MS, jumpAt, LANDING_MS } from '../jump';

test('a friend crouches on the orb, hops, squashes on landing and then stands', () => {
  expect(jumpAt(0)).toEqual({ hop: 0, crouched: true, over: false });
  expect(jumpAt(100)).toEqual({ hop: 0, crouched: true, over: false });
  const flying = jumpAt(LANDING_MS / 2);
  expect(flying.crouched).toBe(false);
  expect(flying.hop).toBeGreaterThan(0);
  expect(flying.hop).toBeLessThan(1);
  expect(jumpAt(LANDING_MS)).toEqual({ hop: 1, crouched: true, over: false });
  // The wave waits for this.
  expect(jumpAt(JUMP_MS - 1).over).toBe(false);
  expect(jumpAt(JUMP_MS)).toEqual({ hop: 1, crouched: false, over: true });
});

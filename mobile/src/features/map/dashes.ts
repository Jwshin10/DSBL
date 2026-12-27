/** Dashes of a ring always have the same size. Only how many there are depends on the ring's. */
export const DASH = { length: 9, thickness: 2.5 };
/** Least room for a dash and the gap after it (points). */
const ROOM = 15;

/**
 * How many dashes the ring has at the zoom where dash `index` first appears. Each step doubles
 * them, putting a new one in every gap, so those already there stay where they are.
 */
export function appearsAt(index: number, most: number, fewest: number): number {
  let count = most;
  while (count > fewest && index % ((2 * most) / count) === 0) count /= 2;
  return count;
}

/** From 0 to 1, whether a ring this large (points) has room for `count` dashes. */
export function roomFor(count: number, radius: number): number {
  'worklet';
  const each = (2 * Math.PI * radius) / count;
  return Math.max(0, Math.min(1, (each - ROOM) / 0.4));
}

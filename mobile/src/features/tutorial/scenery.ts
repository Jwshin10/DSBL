import { bar, box } from '@/ui/pixel/shapes';

/** Lines of a few pixels, such as light on water or grass: x, y and width of each. */
export const lines = (...all: [number, number, number][]) => all.map(([x, y, width]) => bar(x, y, width)).join('');

/** What the tutorial's rectangular pictures are painted with, for one this many pixels across and down. */
export function scenery(across: number, down: number) {
  const columns = Array.from({ length: across / 2 }, (_, i) => 2 * i);
  return {
    band: (y: number, height: number) => box(0, y, across, height),
    /** Every other pixel of a row, to blend two colours. */
    dots: (y: number, from = 0) => columns.map((x) => bar(x + from, y, 1)).join(''),
    /** Land up to a wavy edge around row `top`. */
    land: (top: number, height: number, length: number, shift: number) =>
      columns.map((x) => {
        const y = Math.round(top - height * Math.sin(((x + shift) / length) * 2 * Math.PI));
        return box(x, y, 2, down - y);
      }).join(''),
  };
}

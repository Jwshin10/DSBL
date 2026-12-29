/**
 * A drawing on a memory, kept as a short text beside it: the picture itself is never changed. It is
 * made of pixel strokes and stickers on a grid shaped like the picture.
 *
 * `1.<width>.<height>;s<colour><brush><xy><xy>…;t<sticker><colour><brush><xy>`, where every number
 * is in base 36 and `xy` is two characters each. It is stored and sent to friends, so only ever add
 * to this format and to the end of `stickers`.
 */
import { tuning } from './tuning';

export const stickers = ['heart', 'star', 'arrow', 'circle', 'smile', 'moustache', 'crown', 'flower'] as const;
export type StickerName = (typeof stickers)[number];
/** How many colours there are. `ui/theme.ts` says what they look like. */
export const DOODLE_COLOURS = 6;

/**
 * The pen's width, or a sticker's size: 0 medium, 1 big, 2 small. Small came last, and drawings
 * already kept use the other two, so the numbers aren't in order of size.
 */
export type Brush = 0 | 1 | 2;
export type Cell = { x: number; y: number };
/** A line through these cells, in order. */
export type Stroke = { kind: 'stroke'; colour: number; brush: Brush; points: readonly Cell[] };
/** A sticker with its middle on `at`. */
export type Stamp = { kind: 'sticker'; sticker: StickerName; colour: number; brush: Brush; at: Cell };
export type Mark = Stroke | Stamp;
export type Grid = { width: number; height: number };
export type Doodle = Grid & { marks: readonly Mark[] };

/** The grid for a picture of this shape: its longer side has `tuning.doodleGrid` cells. */
export function gridFor(width: number, height: number): Grid {
  const long = tuning.doodleGrid;
  if (!(width > 0 && height > 0)) return { width: long, height: long };
  const short = Math.max(1, Math.round((long * Math.min(width, height)) / Math.max(width, height)));
  return width >= height ? { width: long, height: short } : { width: short, height: long };
}

/**
 * The stroke's points with one more. Returns the same list if the finger hasn't left its cell, and
 * drops the last point if it only lies on the way to the new one.
 */
export function addPoint(points: readonly Cell[], next: Cell): readonly Cell[] {
  const last = points[points.length - 1];
  if (!last) return [next];
  if (last.x === next.x && last.y === next.y) return points;
  const before = points[points.length - 2];
  if (before) {
    const a = { x: last.x - before.x, y: last.y - before.y };
    const b = { x: next.x - last.x, y: next.y - last.y };
    if (a.x * b.y === a.y * b.x && a.x * b.x + a.y * b.y > 0) return [...points.slice(0, -1), next];
  }
  return [...points, next];
}

/**
 * The big brush is a small plus, so lines look round rather than blocky. The small one is a single
 * cell too, on a grid twice as fine (`ui/pixel/DoodleLayer.tsx`).
 */
const TIPS: readonly (readonly (readonly [number, number])[])[] = [
  [[0, 0]],
  [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]],
  [[0, 0]],
];

/** The cells a stroke covers, each as `y * width + x`, in order and without repeats. */
export function strokeCells(stroke: Pick<Stroke, 'points' | 'brush'>, grid: Grid): number[] {
  const cells = new Set<number>();
  const paint = (x: number, y: number) => {
    for (const [dx, dy] of TIPS[stroke.brush]!) {
      const px = x + dx;
      const py = y + dy;
      if (px >= 0 && py >= 0 && px < grid.width && py < grid.height) cells.add(py * grid.width + px);
    }
  };
  stroke.points.forEach((to, i) => {
    let { x, y } = stroke.points[i - 1] ?? to;
    const dx = Math.abs(to.x - x);
    const dy = -Math.abs(to.y - y);
    const stepX = x < to.x ? 1 : -1;
    const stepY = y < to.y ? 1 : -1;
    let error = dx + dy;
    paint(x, y);
    while (x !== to.x || y !== to.y) {
      const twice = 2 * error;
      if (twice >= dy) {
        error += dy;
        x += stepX;
      }
      if (twice <= dx) {
        error += dx;
        y += stepY;
      }
      paint(x, y);
    }
  });
  return [...cells].sort((a, b) => a - b);
}

const pair = (n: number) => n.toString(36).padStart(2, '0');
const cell = (c: Cell) => pair(c.x) + pair(c.y);

/**
 * A mark is never changed once made, so each is written out only once: while drawing, the length is
 * checked on every step, and there can be thousands of points already down.
 */
const written = new WeakMap<Mark, string>();

function writeMark(mark: Mark): string {
  let text = written.get(mark);
  if (text === undefined) {
    text = mark.kind === 'stroke'
      ? `s${mark.colour}${mark.brush}${mark.points.map(cell).join('')}`
      : `t${stickers.indexOf(mark.sticker).toString(36)}${mark.colour}${mark.brush}${cell(mark.at)}`;
    written.set(mark, text);
  }
  return text;
}

const write = (doodle: Doodle) =>
  [`1.${doodle.width.toString(36)}.${doodle.height.toString(36)}`, ...doodle.marks.map(writeMark)].join(';');

/** Whether it is short enough to be kept. */
export const fits = (doodle: Doodle): boolean => write(doodle).length <= tuning.doodleMaxLength;

/** The text to store, or null if there is nothing drawn. */
export const writeDoodle = (doodle: Doodle): string | null => (doodle.marks.length > 0 ? write(doodle) : null);

/**
 * Null if there is nothing that can be drawn: no text, too long, or a kind of text this version
 * doesn't know. A part of it that makes no sense is left out.
 */
export function readDoodle(code: string | null | undefined): Doodle | null {
  if (!code || code.length > tuning.doodleMaxLength) return null;
  const [header, ...items] = code.split(';');
  const size = /^1\.([0-9a-z]{1,2})\.([0-9a-z]{1,2})$/.exec(header!);
  if (!size) return null;
  const grid = { width: parseInt(size[1]!, 36), height: parseInt(size[2]!, 36) };
  const { doodleGrid } = tuning;
  if (!grid.width || !grid.height || grid.width > doodleGrid || grid.height > doodleGrid) return null;
  const marks = items.map((item) => readMark(item, grid)).filter((mark) => mark !== null);
  return marks.length > 0 ? { ...grid, marks } : null;
}

function readCell(text: string, grid: Grid): Cell | null {
  const x = parseInt(text.slice(0, 2), 36);
  const y = parseInt(text.slice(2), 36);
  return x < grid.width && y < grid.height ? { x, y } : null;
}

function readMark(item: string, grid: Grid): Mark | null {
  const colourOf = (digit: string) => (Number(digit) < DOODLE_COLOURS ? Number(digit) : 0);
  const brushOf = (digit: string): Brush => (digit === '1' ? 1 : digit === '2' ? 2 : 0);
  const stroke = /^s(\d)(\d)((?:[0-9a-z]{4})+)$/.exec(item);
  if (stroke) {
    const points = stroke[3]!.match(/.{4}/g)!.map((text) => readCell(text, grid)).filter((p) => p !== null);
    if (points.length === 0) return null;
    return { kind: 'stroke', colour: colourOf(stroke[1]!), brush: brushOf(stroke[2]!), points };
  }
  const stamp = /^t([0-9a-z])(\d)(\d)([0-9a-z]{4})$/.exec(item);
  if (!stamp) return null;
  const sticker = stickers[parseInt(stamp[1]!, 36)];
  const at = readCell(stamp[4]!, grid);
  if (!sticker || !at) return null;
  return { kind: 'sticker', sticker, colour: colourOf(stamp[2]!), brush: brushOf(stamp[3]!), at };
}

/**
 * What was added on top of a memory, kept as a short text beside it: the picture itself is never
 * changed. It is made of pixel strokes, stickers and typed text on a grid shaped like the picture.
 *
 * `1.<width>.<height>;s<colour><brush><xy><xy>…;t<sticker><colour><brush><xy>[<size><turn>]`
 * `;x<colour><style><xy><size><turn>:<text>`, where every number is in base 36, and `xy`, `size` and
 * `turn` are two characters each (both of `xy`). In the text, `%` is written `%25` and `;` `%3B`.
 * It is stored and sent to friends, so only ever add to this format and to the end of `stickers` and
 * `textStyles`. A version that doesn't know a part of it leaves that part out.
 */
import { tuning } from './tuning';

export const stickers = ['heart', 'star', 'arrow', 'circle', 'smile', 'moustache', 'crown', 'flower'] as const;
export type StickerName = (typeof stickers)[number];
/** How many colours there are. `ui/theme.ts` says what they look like. */
const DOODLE_COLOURS = 8;
/** A strip across the whole picture, large words on their own, or words on a box of colour. */
export const textStyles = ['bar', 'big', 'label'] as const;
export type TextStyle = (typeof textStyles)[number];

/**
 * The pen's width, or a sticker's size: 0 medium, 1 big, 2 small. Small came last, and drawings
 * already kept use the other two, so the numbers aren't in order of size.
 */
export type Brush = 0 | 1 | 2;
export type Cell = { x: number; y: number };
/** A line through these cells, in order. */
export type Stroke = { kind: 'stroke'; colour: number; brush: Brush; points: readonly Cell[] };
/**
 * A sticker with its middle on `at`. `size` is in percent of what its brush gives, and `turn` in
 * degrees clockwise. Both are left out while it is as it came.
 */
export type Stamp = {
  kind: 'sticker'; sticker: StickerName; colour: number; brush: Brush; at: Cell; size?: number; turn?: number;
};
/** Typed words with their middle on `at`. A bar is as wide as the picture, so only its height counts. */
export type Caption = {
  kind: 'text'; text: string; style: TextStyle; colour: number; at: Cell; size: number; turn: number;
};
export type Mark = Stroke | Stamp | Caption;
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

/** Every cell on the straight way from one to the other, both ends included. */
function walk(x: number, y: number, endX: number, endY: number, paint: (x: number, y: number) => void) {
  const dx = Math.abs(endX - x);
  const dy = -Math.abs(endY - y);
  const stepX = x < endX ? 1 : -1;
  const stepY = y < endY ? 1 : -1;
  let error = dx + dy;
  paint(x, y);
  while (x !== endX || y !== endY) {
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
}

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
    const from = stroke.points[i - 1] ?? to;
    walk(from.x, from.y, to.x, to.y, paint);
  });
  return [...cells].sort((a, b) => a - b);
}

/**
 * `strokeCells` for a line that is still growing: each call walks only what is new since the last one,
 * so a long line is as quick to add to as a short one. `row` turns one row's cells, left to right,
 * into whatever is wanted, and is asked again only about rows that changed. Returns those from the
 * top, with a gap for a row never reached. `scale` spreads the points over a finer grid.
 */
export function strokeTracer<T>(brush: Brush, grid: Grid, row: (cells: number[]) => T, scale = 1) {
  const { width, height } = grid;
  const tip = TIPS[brush]!;
  const painted: Uint8Array[] = [];
  const rows: T[] = [];
  const changed = new Set<number>();
  /** Points whose way there is painted for good. */
  const settled: Cell[] = [];
  /** What only the way to the last point covers, as a longer way may take its place. */
  let tail: number[] = [];
  let onTail = false;

  const paint = (x: number, y: number) => {
    for (let i = 0; i < tip.length; i++) {
      const px = x + tip[i]![0];
      const py = y + tip[i]![1];
      if (px < 0 || py < 0 || px >= width || py >= height) continue;
      const line = (painted[py] ??= new Uint8Array(width));
      if (line[px]) continue;
      line[px] = 1;
      changed.add(py);
      if (onTail) tail.push(py * width + px);
    }
  };
  const step = (from: Cell, to: Cell) => walk(from.x * scale, from.y * scale, to.x * scale, to.y * scale, paint);

  return (points: readonly Cell[]): readonly T[] => {
    for (const at of tail) {
      const y = Math.floor(at / width);
      painted[y]![at % width] = 0;
      changed.add(y);
    }
    tail = [];
    let same = 0;
    while (same < settled.length && settled[same] === points[same]) same++;
    // Not the line as it was, grown: start again.
    if (same < settled.length || (same > 0 && same === points.length)) {
      painted.length = rows.length = settled.length = 0;
      changed.clear();
    }
    onTail = false;
    for (let i = settled.length; i < points.length - 1; i++) {
      step(points[i - 1] ?? points[i]!, points[i]!);
      settled.push(points[i]!);
    }
    const end = points[points.length - 1];
    onTail = true;
    if (end) step(points[points.length - 2] ?? end, end);
    for (const y of changed) {
      const cells: number[] = [];
      for (let x = 0; x < width; x++) if (painted[y]![x]) cells.push(y * width + x);
      rows[y] = row(cells);
    }
    changed.clear();
    return rows;
  };
}

const pair = (n: number) => n.toString(36).padStart(2, '0');
const cell = (c: Cell) => pair(c.x) + pair(c.y);

/** A size or a turn kept to what can be written and shown. */
export const clampSize = (size: number) => Math.round(Math.min(tuning.itemMaxSize, Math.max(tuning.itemMinSize, size)));
export const wrapTurn = (turn: number) => ((Math.round(turn) % 360) + 360) % 360;

const escapeText = (text: string) => text.replace(/%/g, '%25').replace(/;/g, '%3B');
const unescapeText = (text: string) => text.replace(/%3B/g, ';').replace(/%25/g, '%');
const placement = (size: number, turn: number) => pair(clampSize(size)) + pair(wrapTurn(turn));

function writeMark(mark: Mark): string {
  if (mark.kind === 'stroke') return `s${mark.colour}${mark.brush}${mark.points.map(cell).join('')}`;
  if (mark.kind === 'text') {
    const style = textStyles.indexOf(mark.style);
    return `x${mark.colour}${style}${cell(mark.at)}${placement(mark.size, mark.turn)}:${escapeText(mark.text)}`;
  }
  const { size = 100, turn = 0 } = mark;
  const changed = size !== 100 || turn !== 0;
  return `t${stickers.indexOf(mark.sticker).toString(36)}${mark.colour}${mark.brush}${cell(mark.at)}${changed ? placement(size, turn) : ''}`;
}

const header = (grid: Grid) => `1.${grid.width.toString(36)}.${grid.height.toString(36)}`;

const write = (doodle: Doodle) => [header(doodle), ...doodle.marks.map(writeMark)].join(';');

/**
 * Whether it is short enough to be kept. A line is counted, not written out, as this is asked on
 * every step of a finger: three characters and four to a point, and each mark follows a `;`.
 */
export const fits = (doodle: Doodle): boolean =>
  doodle.marks.reduce(
    (length, mark) => length + 1 + (mark.kind === 'stroke' ? 3 + 4 * mark.points.length : writeMark(mark).length),
    header(doodle).length,
  ) <= tuning.doodleMaxLength;

/** The same text with each caption's words changed. Everything else is left exactly as it was. */
export function mapCaptions(code: string, change: (text: string) => string): string {
  return code
    .split(';')
    .map((item) => {
      const caption = /^(x[^:]*:)([\s\S]*)$/.exec(item);
      return caption ? caption[1]! + escapeText(change(unescapeText(caption[2]!))) : item;
    })
    .join(';');
}

/** The words typed on a drawing, top to bottom, for reading aloud. */
export const captionWords = (doodle: Doodle | null): string[] =>
  (doodle?.marks ?? [])
    .filter((mark) => mark.kind === 'text')
    .sort((a, b) => a.at.y - b.at.y || a.at.x - b.at.x)
    .map((mark) => mark.text.trim())
    .filter(Boolean);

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
  const caption = /^x(\d)(\d)([0-9a-z]{4})([0-9a-z]{2})([0-9a-z]{2}):([\s\S]+)$/.exec(item);
  if (caption) {
    const style = textStyles[Number(caption[2])];
    const at = readCell(caption[3]!, grid);
    const text = unescapeText(caption[6]!).slice(0, tuning.captionMaxLength);
    if (!style || !at) return null;
    return {
      kind: 'text', text, style, colour: colourOf(caption[1]!), at,
      size: clampSize(parseInt(caption[4]!, 36)), turn: wrapTurn(parseInt(caption[5]!, 36)),
    };
  }
  const stamp = /^t([0-9a-z])(\d)(\d)([0-9a-z]{4})(?:([0-9a-z]{2})([0-9a-z]{2}))?$/.exec(item);
  if (!stamp) return null;
  const sticker = stickers[parseInt(stamp[1]!, 36)];
  const at = readCell(stamp[4]!, grid);
  if (!sticker || !at) return null;
  const placed = stamp[5] ? { size: clampSize(parseInt(stamp[5], 36)), turn: wrapTurn(parseInt(stamp[6]!, 36)) } : null;
  return { kind: 'sticker', sticker, colour: colourOf(stamp[2]!), brush: brushOf(stamp[3]!), at, ...placed };
}

import {
  addPoint, captionWords, fits, gridFor, mapCaptions, readDoodle, stickers, strokeCells, strokeTracer, writeDoodle,
  type Brush, type Cell, type Doodle, type Stamp,
} from '../doodle';
import { tuning } from '../tuning';

const drawing: Doodle = {
  width: 96,
  height: 128,
  marks: [
    { kind: 'stroke', colour: 2, brush: 1, points: [{ x: 0, y: 0 }, { x: 95, y: 127 }, { x: 40, y: 3 }] },
    { kind: 'sticker', sticker: 'flower', colour: 5, brush: 0, at: { x: 50, y: 60 } },
  ],
};

test('the grid has the shape of the picture', () => {
  expect(gridFor(3000, 4000)).toEqual({ width: 96, height: 128 });
  expect(gridFor(4000, 3000)).toEqual({ width: 128, height: 96 });
  expect(gridFor(1, 1)).toEqual({ width: 128, height: 128 });
  expect(gridFor(0, 0)).toEqual({ width: 128, height: 128 });
});

test('a drawing comes back from its text as it was', () => {
  expect(readDoodle(writeDoodle(drawing))).toEqual(drawing);
});

test('the small brush is kept, and is one cell wide like the medium one', () => {
  const small: Doodle = { width: 96, height: 128, marks: [{ kind: 'stroke', colour: 0, brush: 2, points: [{ x: 1, y: 1 }] }] };
  expect(readDoodle(writeDoodle(small))).toEqual(small);
  expect(strokeCells({ points: [{ x: 0, y: 0 }, { x: 3, y: 0 }], brush: 2 }, { width: 10, height: 10 })).toEqual([0, 1, 2, 3]);
});

test('every sticker can be written and read', () => {
  const all: Doodle = {
    width: 128,
    height: 128,
    marks: stickers.map((sticker) => ({ kind: 'sticker', sticker, colour: 0, brush: 1, at: { x: 1, y: 2 } })),
  };
  expect(readDoodle(writeDoodle(all))).toEqual(all);
});

test('nothing drawn is no text at all', () => {
  expect(writeDoodle({ width: 96, height: 128, marks: [] })).toBeNull();
  expect(readDoodle(null)).toBeNull();
});

test('text that isn’t a drawing is nothing, and a bad part is left out', () => {
  expect(readDoodle('hello')).toBeNull();
  expect(readDoodle('2.20.20;s000101')).toBeNull();
  expect(readDoodle('1.zz.zz;s000101')).toBeNull();
  expect(readDoodle('1.20.20')).toBeNull();
  // Outside the grid, an unknown sticker and an unknown mark, then a good stroke in an unknown colour.
  expect(readDoodle('1.20.20;s00zzzz;tz000101;q12;s900101')).toEqual({
    width: 72,
    height: 72,
    marks: [{ kind: 'stroke', colour: 0, brush: 0, points: [{ x: 1, y: 1 }] }],
  });
});

test('there is a limit to how much can be drawn', () => {
  const points = Array.from({ length: tuning.doodleMaxLength / 4 }, (_, i) => ({ x: i % 90, y: (i * 7) % 90 }));
  const long: Doodle = { width: 96, height: 128, marks: [{ kind: 'stroke', colour: 0, brush: 0, points }] };
  expect(fits(long)).toBe(false);
  expect(readDoodle(writeDoodle(long))).toBeNull();
  expect(fits(drawing)).toBe(true);
});

test('a finger resting or moving straight adds no points', () => {
  let points = addPoint([], { x: 1, y: 1 });
  expect(addPoint(points, { x: 1, y: 1 })).toBe(points);
  points = addPoint(addPoint(points, { x: 2, y: 2 }), { x: 4, y: 4 });
  expect(points).toEqual([{ x: 1, y: 1 }, { x: 4, y: 4 }]);
  // Back the way it came is a new point.
  expect(addPoint(points, { x: 3, y: 3 })).toHaveLength(3);
});

test('a stroke leaves no gaps, is wider with the big brush and stays on the grid', () => {
  const grid = { width: 10, height: 10 };
  const points = [{ x: 0, y: 0 }, { x: 3, y: 0 }];
  expect(strokeCells({ points, brush: 0 }, grid)).toEqual([0, 1, 2, 3]);
  expect(strokeCells({ points, brush: 1 }, grid)).toEqual([0, 1, 2, 3, 4, 10, 11, 12, 13]);
});

// Each mark's text is kept once written, so a changed copy must not get the old one.
test('a moved copy of a mark is written where it now is', () => {
  const before = writeDoodle(drawing);
  const [line, flower] = drawing.marks;
  const moved: Doodle = { ...drawing, marks: [line!, { ...(flower as Stamp), at: { x: 1, y: 2 } }] };
  expect(readDoodle(writeDoodle(moved))).toEqual(moved);
  expect(writeDoodle(drawing)).toBe(before);
});

/** The same numbers on every run. */
function numbers(seed: number) {
  return (below: number) => (seed = (seed * 16807) % 2147483647) % below;
}

test('a line grown a step at a time covers the same cells as one worked out at once', () => {
  const random = numbers(11);
  const grid = { width: 23, height: 31 };
  for (let line = 0; line < 120; line++) {
    const brush = (line % 3) as Brush;
    const scale = brush === 2 ? 2 : 1;
    const fine = { width: grid.width * scale, height: grid.height * scale };
    const trace = strokeTracer(brush, fine, (cells) => cells, scale);
    let points: readonly Cell[] = [];
    for (let move = 0; move < 40; move++) {
      // Mostly short steps, some straight on so that the last point is replaced, some long, and now
      // and then a shorter or different line altogether.
      const last = points[points.length - 1] ?? { x: random(grid.width), y: random(grid.height) };
      const before = points[points.length - 2] ?? last;
      const near = (at: number, size: number) => Math.min(size - 1, Math.max(0, at));
      const kind = random(20);
      const next =
        kind < 5 ? { x: near(2 * last.x - before.x, grid.width), y: near(2 * last.y - before.y, grid.height) }
        : kind < 7 ? { x: random(grid.width), y: random(grid.height) }
        : { x: near(last.x + random(5) - 2, grid.width), y: near(last.y + random(5) - 2, grid.height) };
      points =
        kind === 19 ? points.slice(0, random(points.length + 1))
        : kind === 18 ? [...points.slice(0, 2), next]
        : addPoint(points, next);
      const doubled = points.map(({ x, y }) => ({ x: x * scale, y: y * scale }));
      expect(trace(points).flat()).toEqual(strokeCells({ points: doubled, brush }, fine));
    }
  }
});

test('the length counted to limit a drawing is the length it is written at', () => {
  const stamp: Stamp = { kind: 'sticker', sticker: 'flower', colour: 5, brush: 2, at: { x: 127, y: 127 } };
  for (const extra of [0, 1, 2, 3, 4, 5]) {
    // Lines and stickers, each sticker nine characters with its separator, up to about the limit.
    const points = Array.from({ length: 3960 + extra }, () => ({ x: 127, y: 0 }));
    const doodle: Doodle = {
      width: 128,
      height: 36,
      marks: [{ kind: 'stroke', colour: 0, brush: 1, points }, ...Array<Stamp>(14 + extra).fill(stamp)],
    };
    expect(fits(doodle)).toBe(writeDoodle(doodle)!.length <= tuning.doodleMaxLength);
  }
  const longest = (n: number): Doodle => ({
    width: 96,
    height: 128,
    marks: [{ kind: 'stroke', colour: 0, brush: 0, points: Array.from({ length: n }, () => ({ x: 1, y: 1 })) }],
  });
  const most = Math.floor((tuning.doodleMaxLength - '1.2o.3k;s00'.length) / 4);
  expect([fits(longest(most)), fits(longest(most + 1))]).toEqual([true, false]);
  expect(writeDoodle(longest(most))!.length).toBeLessThanOrEqual(tuning.doodleMaxLength);
});

test('typed text comes back as it was, whatever is in it', () => {
  const typed: Doodle = {
    width: 96, height: 128,
    marks: [
      { kind: 'text', text: 'a; b % c %3B\nzweite 안녕 🎈', style: 'label', colour: 7, at: { x: 48, y: 100 }, size: 250, turn: 345 },
      { kind: 'sticker', sticker: 'star', colour: 6, brush: 1, at: { x: 3, y: 4 }, size: 60, turn: 90 },
    ],
  };
  expect(readDoodle(writeDoodle(typed))).toEqual(typed);
});

test('a sticker left as it came is written as before, so earlier versions still show it', () => {
  const plain = { kind: 'sticker' as const, sticker: 'heart' as const, colour: 0, brush: 1 as const, at: { x: 1, y: 2 } };
  expect(writeDoodle({ width: 96, height: 128, marks: [{ ...plain, size: 100, turn: 0 }] })).toBe('1.2o.3k;t0010102');
});

test('text of a style this version doesn’t know is left out, and so are sizes that can’t be', () => {
  const read = readDoodle('1.3k.3k;x090101002s00:odd;x000101zz00:vast;s000101')!;
  expect(read.marks).toEqual([
    { kind: 'text', text: 'vast', style: 'bar', colour: 0, at: { x: 1, y: 1 }, size: 400, turn: 0 },
    { kind: 'stroke', colour: 0, brush: 0, points: [{ x: 1, y: 1 }] },
  ]);
});

test('text counts towards how much fits', () => {
  const caption = { kind: 'text' as const, text: '%'.repeat(200), style: 'big' as const, colour: 0, at: { x: 1, y: 1 }, size: 100, turn: 0 };
  const marks = Array.from({ length: 27 }, () => caption);
  expect(fits({ width: 96, height: 128, marks: marks.slice(0, 26) })).toBe(true);
  expect(fits({ width: 96, height: 128, marks })).toBe(false);
});

test('only the words of typed text are changed', () => {
  const code = '1.3k.3k;s000101;x000101002s00:one%3B two;z-unknown';
  expect(mapCaptions(code, (text) => text.toUpperCase())).toBe('1.3k.3k;s000101;x000101002s00:ONE%3B TWO;z-unknown');
});

test('the words on a drawing are read top to bottom', () => {
  const words = (text: string, x: number, y: number) =>
    ({ kind: 'text', text, style: 'big', colour: 0, at: { x, y }, size: 100, turn: 0 }) as const;
  const marks = [words('below', 1, 90), words('right', 50, 10), words('  ', 0, 0), words('left', 2, 10)];
  expect(captionWords({ ...drawing, marks: [...drawing.marks, ...marks] })).toEqual(['left', 'right', 'below']);
  expect(captionWords(drawing)).toEqual([]);
  expect(captionWords(null)).toEqual([]);
});

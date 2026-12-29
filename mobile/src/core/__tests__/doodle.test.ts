import { addPoint, fits, gridFor, readDoodle, stickers, strokeCells, writeDoodle, type Doodle, type Stamp } from '../doodle';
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

import {
  cameraDirection, declinationFrom, directionVector, easeMatrix, focalLength, layoutCards,
  projectToScreen, rotationMatrix, standingSpots, turnBetween, wayTo, type Matrix,
} from '../aim';

const RAD = Math.PI / 180;
/** An upright phone facing `heading` (magnetic), tilted up by `tilt`. */
const facing = (heading: number, tilt = 0): Matrix =>
  // Yaw 0 with the phone upright faces west, and yaw grows anticlockwise.
  rotationMatrix({ alpha: (270 - heading) * RAD, beta: (90 + tilt) * RAD, gamma: 0 });
const W = 390;
const H = 844;
const focal = focalLength(H, 65);
const project = (m: Matrix, heading: number, tilt = 0, declination = 0) =>
  projectToScreen(m, directionVector({ heading, tilt }, declination), focal, W, H);

describe('camera direction', () => {
  test.each([0, 90, 180, 270, 359, 45])('facing %i°', (heading) => {
    const d = cameraDirection(facing(heading));
    expect(turnBetween(d.heading, heading)).toBeCloseTo(0, 6);
    expect(d.tilt).toBeCloseTo(0, 6);
  });
  test.each([30, -30, 60])('tilted %i°', (tilt) => {
    const d = cameraDirection(facing(90, tilt));
    expect(d.heading).toBeCloseTo(90, 6);
    expect(d.tilt).toBeCloseTo(tilt, 6);
  });
  test('tilt past upright as iOS reports it: pitch folded back, yaw and roll flipped', () => {
    // CoreMotion keeps pitch within ±90°, so tilting up 30° arrives as pitch 60°, roll 180°.
    const a = facing(40, 30);
    const b = rotationMatrix({ alpha: (270 - 40 + 180) * RAD, beta: 60 * RAD, gamma: Math.PI });
    a.forEach((value, i) => expect(b[i]).toBeCloseTo(value, 9));
  });
  test('upright, yaw and roll trade places without changing the direction', () => {
    // At exactly 90° pitch only yaw + roll matters; readings jump between the two.
    const a = cameraDirection(rotationMatrix({ alpha: 1, beta: Math.PI / 2, gamma: 0 }));
    const b = cameraDirection(rotationMatrix({ alpha: 0.4, beta: Math.PI / 2, gamma: 0.6 }));
    expect(turnBetween(a.heading, b.heading)).toBeCloseTo(0, 6);
  });
  test('flat on a table looks straight down', () => {
    expect(cameraDirection(rotationMatrix({ alpha: 0, beta: 0, gamma: 0 })).tilt).toBeCloseTo(-90);
  });
  test('corrects magnetic to true north', () => {
    expect(declinationFrom(2, 350)).toBe(12);
    expect(declinationFrom(350, 2)).toBe(-12);
    expect(declinationFrom(-1, 2)).toBeNull();
    expect(cameraDirection(facing(355), 12).heading).toBeCloseTo(7, 6);
  });
});

describe('card position', () => {
  test.each([0, 90, 180, 270])('a card straight ahead at %i° is centred', (heading) => {
    const p = project(facing(heading), heading);
    expect(p.inFront).toBe(true);
    expect(p.x).toBeCloseTo(W / 2, 3);
    expect(p.y).toBeCloseTo(H / 2, 3);
  });
  test('cards to the right are right of centre, higher cards are higher', () => {
    expect(project(facing(90), 100).x).toBeGreaterThan(W / 2);
    expect(project(facing(90), 80).x).toBeLessThan(W / 2);
    expect(project(facing(90), 90, 10).y).toBeLessThan(H / 2);
    expect(project(facing(90, 10), 90).y).toBeGreaterThan(H / 2);
  });
  test('moves smoothly across 359° to 0°', () => {
    const xs = [357, 358, 359, 0, 1, 2].map((h) => project(facing(h), 0).x);
    for (let i = 1; i < xs.length; i++) {
      expect(xs[i]!).toBeLessThan(xs[i - 1]!);
      expect(xs[i - 1]! - xs[i]!).toBeLessThan(20);
    }
  });
  test('a card behind is not in front', () => {
    expect(project(facing(0), 180).inFront).toBe(false);
  });
  test('declination shifts true-north cards into the magnetic frame', () => {
    expect(project(facing(78), 90, 0, 12).x).toBeCloseTo(W / 2, 3);
  });
});

test('easing stays a rotation and reaches its target', () => {
  let m = facing(350);
  const target = facing(20, 15);
  for (let i = 0; i < 60; i++) {
    m = easeMatrix(m, target, 0.2);
    expect(Math.hypot(m[0], m[1], m[2])).toBeCloseTo(1, 6);
    expect(m[0] * m[3] + m[1] * m[4] + m[2] * m[5]).toBeCloseTo(0, 6);
  }
  m.forEach((value, i) => expect(value).toBeCloseTo(target[i]!, 3));
});

describe('laying out cards', () => {
  const card = (id: string, heading: number | null = null) => ({ id, heading });
  test('saved directions are kept, the rest fan out in front', () => {
    const layout = layoutCards([card('n', 5), card('x'), card('y'), card('z')], 180, true);
    expect(layout.get('n')).toEqual({ heading: 5, tilt: 0 });
    expect(['x', 'y', 'z'].map((id) => layout.get(id)!.heading)).toEqual([180, 208, 152]);
  });
  test('cards sharing a direction go to different rows', () => {
    const layout = layoutCards([card('a', 90), card('b', 92), card('c', 88)], 0, true);
    expect(new Set([...layout.values()].map((d) => d.tilt)).size).toBe(3);
  });
  test('an unreliable compass puts everything in the arc', () => {
    const layout = layoutCards([card('a', 90), card('b', 270)], 10, false);
    expect(layout.get('a')!.heading).toBe(10);
    expect(layout.get('b')!.heading).toBe(38);
  });
  test('cards return to their spots wherever the user faces and whatever order they come in', () => {
    const cards = [card('a'), card('b', 90), card('c', 92), card('d')];
    const first = layoutCards(cards, 10, true);
    const again = [...cards].reverse().map((c) => ({ ...c, spot: first.get(c.id) }));
    const second = layoutCards(again, 200, true);
    for (const c of cards) expect(second.get(c.id)).toEqual(first.get(c.id));
  });
  test('a new card never takes a spot, and two with the same spot are separated', () => {
    const spot = { heading: 50, tilt: 0 };
    const layout = layoutCards([card('new'), { ...card('a'), spot }, { ...card('b'), spot }], 50, true);
    expect(layout.get('a')).toEqual(spot);
    expect(layout.get('b')).toEqual({ heading: 50, tilt: 24 });
    expect(layout.get('new')!.heading).toBe(78);
  });
  test('spots are not used without the compass', () => {
    const layout = layoutCards([{ ...card('a'), spot: { heading: 200, tilt: 0 } }], 10, false);
    expect(layout.get('a')!.heading).toBe(10);
  });
  test('a full set never overlaps', () => {
    const cards = Array.from({ length: 8 }, (_, i) => card(`${i}`, i % 2 ? null : 100));
    const spots = [...layoutCards(cards, 100, true).values()].map((d) => `${d.heading}/${d.tilt}`);
    expect(new Set(spots).size).toBe(8);
  });
});

describe('the way to a card out of view', () => {
  const to = (m: Matrix, heading: number, tilt = 0) => wayTo(m, directionVector({ heading, tilt }));
  test('right, left, up and down, the shorter way round', () => {
    expect(to(facing(350), 80).angle).toBeCloseTo(90, 6);
    expect(to(facing(350), 80).away).toBeCloseTo(90, 6);
    expect(to(facing(10), 300).angle).toBeCloseTo(270, 6);
    expect(turnBetween(to(facing(90), 90, 60).angle, 0)).toBeCloseTo(0, 6);
    expect(to(facing(90), 90, -60).angle).toBeCloseTo(180, 6);
  });
  test('behind means turning round, even with the phone tilted up', () => {
    expect(to(facing(0, 20), 170).angle).toBeGreaterThan(80);
    expect(to(facing(0, 20), 170).angle).toBeLessThan(110);
  });
  test('follows a phone held on its side', () => {
    // Turned a quarter clockwise, the phone's top points right, so a card to the right is that way.
    const m = facing(0);
    const side = [-m[1], m[0], m[2], -m[4], m[3], m[5], -m[7], m[6], m[8]] as const;
    const angle = to(side, 80).angle;
    const p = projectToScreen(side, directionVector({ heading: 20, tilt: 0 }), focal, W, H);
    expect(Math.abs(turnBetween(angle, p.y < H / 2 ? 0 : 180))).toBeLessThan(1e-6);
  });
});

describe('standing under cards', () => {
  const cards = (...list: [string, number, number][]) =>
    new Map(list.map(([id, heading, tilt]) => [id, { heading, tilt }]));
  const at = (heading: number, tilt: number, place = 0) => ({ direction: { heading, tilt }, place });

  test('under their own card, or a lower one only if it would cover them', () => {
    const layout = cards(['a', 100, 24], ['b', 110, 0], ['c', 200, 24], ['d', 212, 0]);
    expect(standingSpots(layout, ['a']).get('a')).toEqual(at(100, 0));
    expect(standingSpots(layout, ['c']).get('c')).toEqual(at(200, 24));
  });

  test('cards 20° apart each keep their own friend', () => {
    const spots = standingSpots(cards(['a', 350, 0], ['c', 10, -24]), ['a', 'c']);
    expect(spots.get('a')).toEqual(at(350, 0));
    expect(spots.get('c')).toEqual(at(10, -24));
  });

  test('those who would overlap stand side by side between their cards, across north too', () => {
    const spots = standingSpots(cards(['a', 357, 0], ['b', 3, 24]), ['a', 'b']);
    expect(spots.get('a')).toEqual(at(0, 0, -0.5));
    expect(spots.get('b')).toEqual(at(0, 0, 0.5));
  });

  test('a second friend whose card is to the left stands on the left', () => {
    const spots = standingSpots(cards(['a', 40, 0], ['b', 36, 24]), ['a', 'b']);
    expect(spots.get('b')).toEqual(at(38, 0, -0.5));
    expect(spots.get('a')).toEqual(at(38, 0, 0.5));
  });

  test('a line that grows takes in whoever it would now reach', () => {
    // 'c' is clear of each of the others, but not of the two side by side.
    const layout = cards(['a', 100, 0], ['b', 100, 24], ['c', 111, 0]);
    const spots = standingSpots(layout, ['c', 'a', 'b']);
    expect([...spots.values()].map((s) => s.place).sort()).toEqual([-1, 0, 1]);
    expect(spots.get('c')!.place).toBe(1);
  });
});
